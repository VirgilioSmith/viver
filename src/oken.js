/* viver ← öken: trae los movimientos del negocio registrados en öken.
   Los dos viven en virgiliosmith.github.io, así que se leen del mismo navegador: sin contraseñas ni otra base de datos.
   Solo AÑADE movimientos en viver (nunca edita ni borra) y solo desde las cuentas que el titular enlaza. */
(()=>{
const REGISTRO='oken_negocios_v1';
/* «Puente»: öken abre viver oculto para que lo registrado pase al momento. Si hay un viver a la vista, lo hace ese. */
const PUENTE=window.top!==window.self&&/[?&]puente=1/.test(location.search);
if(!PUENTE&&navigator.locks)navigator.locks.request('viver-abierto',{mode:'shared'},()=>new Promise(()=>{}));
const hayOtro=async()=>PUENTE&&!!navigator.locks&&(await navigator.locks.query()).held.some(l=>l.name==='viver-abierto');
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

/* Qué producto de viver recibe cada uno de öken:
   1) lo que el titular eligió a mano ('-' = no pasar);
   2) si enlazó el banco completo, su equivalente en ese banco: el que se llame igual o, si solo hay uno de cada lado, ese;
   3) si no, no pasa. Ante la duda tampoco pasa: queda «sin equivalente» para elegirlo. */
const limpio=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
function equivalente(tipo,x,o,bancoViver){
    if(!bancoViver)return null;
    const m=moneda(x),destinos=(tipo==='cuenta'?cuentasViver(m):tarjetasViver(m)).filter(d=>d.bankId===bancoViver);
    const digitos=x.ultimos4||x.tarjeta?.ultimos4,igual=destinos.filter(d=>limpio(d.name)===limpio(x.nombre)||(digitos&&String(d.name).includes(digitos)));
    if(igual.length===1)return igual[0];
    const hermanos=(tipo==='cuenta'?o.cuentas:o.tarjetas).filter(h=>limpio(h.entidad)===limpio(x.entidad)&&moneda(h)===m);
    return destinos.length===1&&hermanos.length===1?destinos[0]:null;
}
function destino(tipo,x,o,a){
    const elegido=(tipo==='cuenta'?a.cuentas:a.tarjetas)?.[x.id];
    if(elegido==='-')return null;
    const d=elegido?(tipo==='cuenta'?account(elegido):card(elegido)):equivalente(tipo,x,o,a.bancos?.[limpio(x.entidad)]);
    if(!d||d.archived)return null;
    return (tipo==='cuenta'?(d.currency||'DOP')===moneda(x):monedas(d).includes(moneda(x)))?d:null;
}
/* Movimientos de öken convertidos a viver. No escribe nada. */
function pendientes(){
    const a=ajuste(),o=origen();
    if(!a?.activo||!o||o.id!==a.negocio)return [];
    const nuevos=[],usados=new Set(),destinoCuenta=c=>destino('cuenta',c,o,a);
    const poner=(clave,fecha,tx,otros=[])=>{
        if(!(fecha>=a.desde&&fecha<=today())||!(Math.abs(tx.amount)>0))return;
        nuevos.push({clave:o.id+':'+clave,cubre:[clave,...otros],tx:{...tx,amount:rnd(tx.amount),date:fecha}});
    };
    const valor=(m,cur)=>cur==='USD'?num(m.usd):num(m.monto??m.capital);
    const tasa=(m,cur)=>cur==='USD'&&num(m.tasaCambio)>0?{fxRateSnapshot:num(m.tasaCambio)}:{};
    const nota=m=>('öken · '+(m.concepto||'Movimiento')).slice(0,160);

    for(const t of o.tarjetas){
        const cur=moneda(t),tarjeta=destino('tarjeta',t,o,a);
        if(!tarjeta)continue;
        for(const m of t.movimientos||[]){
            if(m.tipo==='CARGO'){
                poner(m.id,m.fecha,{type:'card_charge',cardId:tarjeta.id,currency:cur,amount:valor(m,cur),category:'Otros gastos',subcategory:'',note:nota(m),...tasa(m,cur)});
            }else if(m.tipo==='PAGO'){
                /* El pago sale de una cuenta: se registra una sola vez, como pago de tarjeta y no además como gasto. */
                const c=o.cuentas.find(x=>x.id===m.cuentaId),d=c&&destinoCuenta(c);
                const salida=d&&(c.movimientos||[]).find(x=>!usados.has(x.id)&&x.tipo==='EGRESO'&&x.refTipo==='pasivo'&&x.refId===t.id&&x.fecha===m.fecha);
                if(!salida)continue;
                usados.add(salida.id);
                const monto=cur==='USD'?num(m.usd):num(salida.monto),sale=valor(salida,moneda(c));
                poner(m.id,m.fecha,{type:'card_payment',cardId:tarjeta.id,accountId:d.id,currency:cur,amount:monto,sourceAmount:rnd(sale),cardPaymentMode:'custom',
                    paymentFxRate:cur!==moneda(c)&&num(m.tasaCambio)>0?num(m.tasaCambio):null,paymentTax:0,paymentFee:0,category:'Pago de tarjeta',subcategory:'',note:nota(salida),...tasa(m,cur)},[salida.id]);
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
            if(dest.id!==d.id)poner(m.id,m.fecha,{type:'transfer',accountId:d.id,toAccountId:dest.id,currency:moneda(c),amount:valor(m,moneda(c)),targetAmount:rnd(valor(m,moneda(c))),category:'Transferencia',subcategory:'',transferTaxPct:0,note:nota(m)},[par.m.id]);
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
    if(!lote.length){estado();if(avisar)toast('viver ya está al día con öken.');return 0;}
    const largo=db.transactions.length,antes=a.vistos;
    for(const x of lote)db.transactions.push({id:'oken-'+x.clave,created:new Date().toISOString(),...x.tx,okenId:x.clave});
    a.vistos=[...vistos,...lote.map(x=>x.clave)];a.ultima=new Date().toISOString();
    if(!persist()){db.transactions.length=largo;a.vistos=antes;return 0;}
    estado(lote.length);render();toast(lote.length===1?'1 movimiento traído de öken.':lote.length+' movimientos traídos de öken.');
    return lote.length;
}
/* Un bloque por banco de öken (el efectivo va en «Sin banco»). */
function grupos(o){
    const m=new Map();
    for(const [tipo,xs] of [['cuenta',o.cuentas],['tarjeta',o.tarjetas]])for(const x of xs){
        const k=limpio(x.entidad);
        if(!m.has(k))m.set(k,{clave:k,nombre:x.entidad||'Sin banco',productos:[]});
        m.get(k).productos.push({tipo,x});
    }
    return [...m.values()].sort((p,q)=>(!p.clave)-(!q.clave)||p.nombre.localeCompare(q.nombre));
}
const textoAuto=(tipo,x,o,banco)=>{if(!banco)return 'No pasar';const d=equivalente(tipo,x,o,banco);return d?'Automático: '+d.name:'Sin equivalente: elige uno';};
/* Resumen para que öken muestre si está conectado y qué falta. Sin importes. */
function estado(pasaron=0){
    try{
        const a=ajuste(),o=origen();
        if(!a?.activo||!o){localStorage.setItem('viver_oken',JSON.stringify({activo:false,en:Date.now()}));return;}
        const vistos=new Set(a.vistos||[]),antes=leer('viver_oken');
        const enlazados=[...o.cuentas.filter(c=>destino('cuenta',c,o,a)),...o.tarjetas.filter(t=>destino('tarjeta',t,o,a))].map(x=>x.id);
        localStorage.setItem('viver_oken',JSON.stringify({activo:true,negocio:a.negocio,desde:a.desde,enlazados,cubiertos:pendientes().filter(x=>vistos.has(x.clave)).flatMap(x=>x.cubre),
            ultima:a.ultima||'',pasaron:pasaron||antes?.pasaron||0,serie:(antes?.serie||0)+(pasaron?1:0),en:Date.now()}));
    }catch(e){console.warn('[viver] öken:',e?.message);}
}
const opcion=(v,t,elegida)=>'<option value="'+sanitize(v)+'"'+(v===elegida?' selected':'')+'>'+sanitize(t)+'</option>';
function bloque(g,o,a){
    const banco=a.bancos?.[g.clave]||'';
    const cabeza=g.clave?'<label class="field"><span class="filter-label">Todo '+sanitize(g.nombre)+'</span><select data-oken-banco="'+sanitize(g.clave)+'">'+opcion('','Elegir uno por uno',banco)
        +db.banks.filter(b=>!b.archived).map(b=>opcion(b.id,'Enlazar el banco completo con '+b.name,banco)).join('')+'</select></label>':'';
    return '<h4>'+sanitize(g.nombre)+'</h4><div class="form-grid">'+cabeza+g.productos.map(({tipo,x})=>{
        const m=moneda(x),xs=tipo==='cuenta'?cuentasViver(m):tarjetasViver(m),elegido=(tipo==='cuenta'?a.cuentas:a.tarjetas)?.[x.id]||'';
        return '<label class="field"><span class="filter-label">'+sanitize(x.nombre)+' · '+(tipo==='tarjeta'?'Tarjeta ':'')+(m==='USD'?'US$':'RD$')+'</span><select data-oken-'+tipo+'="'+sanitize(x.id)+'">'
            +opcion('',textoAuto(tipo,x,o,banco),elegido)+(g.clave?opcion('-','No pasar esta',elegido):'')+xs.map(d=>opcion(d.id,d.name,elegido)).join('')+'</select></label>';
    }).join('')+'</div>';
}
function panel(){
    const o=origen(),a=ajuste()||{};
    const cabeza='<div class="settings-group-title"><div><span class="summary-tag">NEGOCIO</span><h3>Traer movimientos de öken</h3></div></div>';
    if(!o)return cabeza+'<div class="panel"><p>Abre öken en este mismo navegador, inicia sesión y vuelve aquí.</p></div>';
    return cabeza+'<div class="panel" data-oken-panel><p>'+sanitize(o.nombre)+(a.activo?' · conectado desde '+sanitize(a.desde):'')+'. Solo pasa lo que enlaces: un banco completo o producto por producto.</p>'
        +grupos(o).map(g=>bloque(g,o,a)).join('')
        +'<div class="form-grid"><label class="field"><span class="filter-label">Pasar lo registrado desde</span><input type="date" data-oken-desde max="'+today()+'" value="'+sanitize(a.desde||today())+'"></label></div>'
        +'<p><button type="button" class="btn primary" data-oken="guardar">'+(a.activo?'Guardar y traer':'Conectar')+'</button>'+(a.activo?' <button type="button" class="btn soft" data-oken="apagar">Desconectar</button>':'')+'</p></div>';
}
function guardar(caja){
    const o=origen();if(!o||!listo())return toast('Espera a que viver termine de cargar.');
    const elegir=tipo=>Object.fromEntries([...caja.querySelectorAll('[data-oken-'+tipo+']')].filter(s=>s.value).map(s=>[s.getAttribute('data-oken-'+tipo),s.value]));
    const bancos=elegir('banco'),cuentas=elegir('cuenta'),tarjetas=elegir('tarjeta'),desde=caja.querySelector('[data-oken-desde]').value;
    if(!Object.keys(bancos).length&&![...Object.values(cuentas),...Object.values(tarjetas)].some(v=>v!=='-'))return toast('Enlaza al menos un banco, cuenta o tarjeta.');
    if(!desde)return toast('Indica desde qué fecha.');
    const antes=db.settings.oken;
    db.settings.oken={activo:true,negocio:o.id,desde,bancos,cuentas,tarjetas,vistos:antes?.vistos||[],ultima:antes?.ultima||''};
    if(!persist()){db.settings.oken=antes;return;}
    if(!traer(false)){estado();render();toast('Conectado. Lo que registres en öken aparecerá aquí.');}
}
/* Al enlazar un banco completo se ve enseguida a dónde irá cada producto. */
document.addEventListener('change',e=>{
    const s=e.target.closest?.('[data-oken-banco]');if(!s)return;
    const o=origen();if(!o)return;
    for(const {tipo,x} of grupos(o).find(g=>g.clave===s.dataset.okenBanco)?.productos||[]){
        const fila=[...s.closest('[data-oken-panel]').querySelectorAll('[data-oken-'+tipo+']')].find(f=>f.getAttribute('data-oken-'+tipo)===x.id);
        if(fila)fila.options[0].textContent=textoAuto(tipo,x,o,s.value);
    }
});
document.addEventListener('click',e=>{
    const b=e.target.closest('[data-oken]');if(!b)return;
    if(b.dataset.oken==='guardar')guardar(b.closest('[data-oken-panel]'));
    else if(listo()&&ajuste()){ajuste().activo=false;persist();estado();render();toast('Desconectado. Lo ya traído se queda.');}
});
window.VivOken={panel,pendientes,traer};
/* Al abrir viver, al volver a la pestaña y cuando öken guarda en otra pestaña. */
let espera=0;const pronto=()=>{clearTimeout(espera);espera=setTimeout(async()=>{try{if(!await hayOtro())traer(false);}catch(e){console.warn('[viver] öken:',e?.message);}},PUENTE?600:1500);};
window.addEventListener('storage',e=>{if(e.key&&/^(oken_|elbien_|empeiria_)/.test(e.key))pronto();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pronto();});
let intentos=0;const arranque=setInterval(()=>{if(listo()){clearInterval(arranque);pronto();}else if(++intentos>120)clearInterval(arranque);},1000);
})();
