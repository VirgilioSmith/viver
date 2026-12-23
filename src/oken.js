/* viver ← öken: trae los movimientos del negocio registrados en öken.
   Los dos viven en virgiliosmith.github.io, así que se leen del mismo navegador: sin contraseñas ni otra base de datos.
   Solo AÑADE movimientos en viver (nunca edita ni borra) y solo desde las cuentas que el titular enlaza. */
(()=>{
const REGISTRO='oken_negocios_v1';
const leer=k=>{try{return JSON.parse(localStorage.getItem(k));}catch(_){return null;}};
/* viver ya cargó la cuenta del titular y puede guardar. */
const listo=()=>typeof db==='object'&&!!db&&!!window.__f360CloudUid&&typeof window.__f360CloudPersist==='function';
/* Monedas habilitadas de una tarjeta (la misma regla que usa viver para sus ajustes). */
const monedas=c=>{const h=['DOP','USD'].filter(k=>num(c['limit'+k])||num(c['opening'+k])||db.transactions.some(t=>t.cardId===c.id&&t.currency===k));return h.length?h:['DOP'];};
const negocios=()=>(leer(REGISTRO)?.lista||[]).filter(n=>!n.demo&&leer(n.clave)?.balance);
const ajuste=()=>db.settings.oken||null;
const moneda=x=>x?.moneda==='USD'?'USD':'DOP';
const esTarjeta=d=>d.tipo==='Tarjeta de crédito';
function origen(){
    const a=ajuste(),n=negocios().find(x=>x.id===(a?.negocio))||negocios()[0];
    if(!n)return null;
    const b=leer(n.clave).balance;
    return {id:n.id,nombre:n.nombre,cuentas:b.cuentas||[],tarjetas:(b.pasivos||[]).filter(esTarjeta)};
}
/* Destinos válidos: activos y de la misma moneda (las tarjetas admiten las monedas que tengan habilitadas). */
const cuentasViver=m=>db.accounts.filter(a=>!a.archived&&(a.currency||'DOP')===m);
const tarjetasViver=m=>db.cards.filter(c=>!c.archived&&monedas(c).includes(m));

/* Movimientos de öken convertidos a viver. No escribe nada. */
function pendientes(){
    const a=ajuste(),o=origen();
    if(!a?.activo||!o||o.id!==a.negocio)return [];
    const nuevos=[],usados=new Set(),destinoCuenta=c=>{const d=account(a.cuentas?.[c.id]);return d&&!d.archived&&(d.currency||'DOP')===moneda(c)?d:null;};
    const poner=(clave,fecha,tx)=>{
        if(!(fecha>=a.desde&&fecha<=today())||!(Math.abs(tx.amount)>0))return;
        nuevos.push({clave:o.id+':'+clave,tx:{...tx,amount:rnd(tx.amount),date:fecha}});
    };
    const valor=(m,cur)=>cur==='USD'?num(m.usd):num(m.monto??m.capital);
    const tasa=(m,cur)=>cur==='USD'&&num(m.tasaCambio)>0?{fxRateSnapshot:num(m.tasaCambio)}:{};
    const nota=m=>('öken · '+(m.concepto||'Movimiento')).slice(0,160);

    for(const t of o.tarjetas){
        const cur=moneda(t),destino=card(a.tarjetas?.[t.id]);
        if(!destino||destino.archived||!monedas(destino).includes(cur))continue;
        for(const m of t.movimientos||[]){
            if(m.tipo==='CARGO'){
                poner(m.id,m.fecha,{type:'card_charge',cardId:destino.id,currency:cur,amount:valor(m,cur),category:'Otros gastos',subcategory:'',note:nota(m),...tasa(m,cur)});
            }else if(m.tipo==='PAGO'){
                /* El pago sale de una cuenta: se registra una sola vez, como pago de tarjeta y no además como gasto. */
                const c=o.cuentas.find(x=>x.id===m.cuentaId),d=c&&destinoCuenta(c);
                const salida=d&&(c.movimientos||[]).find(x=>!usados.has(x.id)&&x.tipo==='EGRESO'&&x.refTipo==='pasivo'&&x.refId===t.id&&x.fecha===m.fecha);
                if(!salida)continue;
                usados.add(salida.id);
                const monto=cur==='USD'?num(m.usd):num(salida.monto),sale=valor(salida,moneda(c));
                poner(m.id,m.fecha,{type:'card_payment',cardId:destino.id,accountId:d.id,currency:cur,amount:monto,sourceAmount:rnd(sale),cardPaymentMode:'custom',
                    paymentFxRate:cur!==moneda(c)&&num(m.tasaCambio)>0?num(m.tasaCambio):null,paymentTax:0,paymentFee:0,category:'Pago de tarjeta',subcategory:'',note:nota(salida),...tasa(m,cur)});
            }
        }
    }
    /* Transferencias entre dos cuentas enlazadas: una sola transferencia en viver. */
    const entradas=new Map();
    for(const c of o.cuentas)if(destinoCuenta(c))for(const m of c.movimientos||[])if(m.tipo==='TRANSF_IN'&&m.transferId)entradas.set(m.transferId,{c,m});
    for(const c of o.cuentas){
        const d=destinoCuenta(c);if(!d)continue;
        for(const m of c.movimientos||[]){
            const par=m.tipo==='TRANSF_OUT'&&entradas.get(m.transferId);
            if(!par||moneda(par.c)!==moneda(c))continue;
            usados.add(m.id);usados.add(par.m.id);
            const dest=destinoCuenta(par.c);
            if(dest.id!==d.id)poner(m.id,m.fecha,{type:'transfer',accountId:d.id,toAccountId:dest.id,currency:moneda(c),amount:valor(m,moneda(c)),targetAmount:rnd(valor(m,moneda(c))),category:'Transferencia',subcategory:'',transferTaxPct:0,note:nota(m)});
        }
    }
    for(const c of o.cuentas){
        const d=destinoCuenta(c),cur=moneda(c);if(!d)continue;
        for(const m of c.movimientos||[]){
            if(usados.has(m.id))continue;
            const entra=['INGRESO','AJUSTE_IN','TRANSF_IN'].includes(m.tipo),monto=valor(m,cur);
            if(m.tipo.startsWith('AJUSTE'))poner(m.id,m.fecha,{type:'adjustment',accountId:d.id,currency:cur,amount:entra?monto:-monto,category:'Ajuste de saldo',subcategory:'',note:nota(m),...tasa(m,cur)});
            else poner(m.id,m.fecha,{type:entra?'income':'expense',accountId:d.id,currency:cur,amount:monto,category:entra?'Otros ingresos':'Otros gastos',subcategory:'',paymentTax:0,paymentFee:0,note:nota(m),...tasa(m,cur)});
        }
    }
    return nuevos;
}
/* Añade lo que aún no se ha traído. La lista «vistos» impide repetirlo, aunque se borre después en viver. */
function traer(avisar){
    if(!listo())return 0;
    const a=ajuste();if(!a?.activo)return 0;
    const vistos=new Set(a.vistos||[]),ya=new Set((db.transactions||[]).map(t=>t.okenId).filter(Boolean));
    const lote=pendientes().filter(x=>!vistos.has(x.clave)&&!ya.has(x.clave));
    if(!lote.length){if(avisar)toast('viver ya está al día con öken.');return 0;}
    const largo=db.transactions.length,antes=a.vistos;
    for(const x of lote)db.transactions.push({id:uuid(),created:new Date().toISOString(),...x.tx,okenId:x.clave});
    a.vistos=[...vistos,...lote.map(x=>x.clave)];a.ultima=new Date().toISOString();
    if(!persist()){db.transactions.length=largo;a.vistos=antes;return 0;}
    render();toast(lote.length===1?'1 movimiento traído de öken.':lote.length+' movimientos traídos de öken.');
    return lote.length;
}
const opciones=(xs,elegida)=>'<option value="">No pasar</option>'+xs.map(x=>'<option value="'+sanitize(x.id)+'"'+(x.id===elegida?' selected':'')+'>'+sanitize(x.name)+'</option>').join('');
const fila=(tipo,x,xs,elegida)=>'<label class="field"><span class="filter-label">'+sanitize(x.nombre)+' · '+(moneda(x)==='USD'?'US$':'RD$')+'</span><select data-oken-'+tipo+'="'+sanitize(x.id)+'">'+opciones(xs,elegida)+'</select></label>';
function panel(){
    const o=origen(),a=ajuste()||{};
    const cabeza='<div class="settings-group-title"><div><span class="summary-tag">NEGOCIO</span><h3>Traer movimientos de öken</h3></div></div>';
    if(!o)return cabeza+'<div class="panel"><p>Abre öken en este mismo navegador, inicia sesión y vuelve aquí.</p></div>';
    return cabeza+'<div class="panel" data-oken-panel><p>'+sanitize(o.nombre)+(a.activo?' · conectado desde '+sanitize(a.desde):'')+'. Elige a qué cuenta o tarjeta de viver va cada una.</p><div class="form-grid">'
        +o.cuentas.map(c=>fila('cuenta',c,cuentasViver(moneda(c)),a.cuentas?.[c.id])).join('')
        +o.tarjetas.map(t=>fila('tarjeta',t,tarjetasViver(moneda(t)),a.tarjetas?.[t.id])).join('')
        +'<label class="field"><span class="filter-label">Pasar lo registrado desde</span><input type="date" data-oken-desde max="'+today()+'" value="'+sanitize(a.desde||today())+'"></label></div>'
        +'<p><button type="button" class="btn primary" data-oken="guardar">'+(a.activo?'Guardar y traer':'Conectar')+'</button>'+(a.activo?' <button type="button" class="btn soft" data-oken="apagar">Desconectar</button>':'')+'</p></div>';
}
function guardar(caja){
    const o=origen();if(!o||!listo())return toast('Espera a que viver termine de cargar.');
    const elegir=tipo=>Object.fromEntries([...caja.querySelectorAll('[data-oken-'+tipo+']')].filter(s=>s.value).map(s=>[s.getAttribute('data-oken-'+tipo),s.value]));
    const cuentas=elegir('cuenta'),tarjetas=elegir('tarjeta'),desde=caja.querySelector('[data-oken-desde]').value;
    if(!Object.keys(cuentas).length&&!Object.keys(tarjetas).length)return toast('Elige al menos una cuenta o tarjeta.');
    if(!desde)return toast('Indica desde qué fecha.');
    const antes=db.settings.oken;
    db.settings.oken={activo:true,negocio:o.id,desde,cuentas,tarjetas,vistos:antes?.vistos||[],ultima:antes?.ultima||''};
    if(!persist()){db.settings.oken=antes;return;}
    if(!traer(false)){render();toast('Conectado. Lo que registres en öken aparecerá aquí.');}
}
document.addEventListener('click',e=>{
    const b=e.target.closest('[data-oken]');if(!b)return;
    if(b.dataset.oken==='guardar')guardar(b.closest('[data-oken-panel]'));
    else if(listo()&&ajuste()){ajuste().activo=false;persist();render();toast('Desconectado. Lo ya traído se queda.');}
});
window.VivOken={panel,pendientes,traer};
/* Al abrir viver, al volver a la pestaña y cuando öken guarda en otra pestaña. */
let espera=0;const pronto=()=>{clearTimeout(espera);espera=setTimeout(()=>{try{traer(false);}catch(e){console.warn('[viver] öken:',e?.message);}},1500);};
window.addEventListener('storage',e=>{if(e.key&&/^(oken_|elbien_|empeiria_)/.test(e.key))pronto();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pronto();});
let intentos=0;const arranque=setInterval(()=>{if(listo()){clearInterval(arranque);pronto();}else if(++intentos>120)clearInterval(arranque);},1000);
})();
