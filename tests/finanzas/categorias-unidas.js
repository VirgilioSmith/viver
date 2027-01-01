/* Categorías unificadas: una cuenta guardada con los nombres anteriores se ve con los nuevos SIN escribir nada en la base; al editar un movimiento
   solo cambia ese. Cliente real de Supabase contra un servidor simulado; datos inventados.
   Uso: node tests/finanzas/categorias-unidas.js  ·  ARRANQUE_BROWSER=webkit node tests/finanzas/categorias-unidas.js */
process.env.REALSB='1';process.env.NOBOOT='1';
process.env.EXTRA_T="guardar:()=>persist(),leer:t=>vExpMonth(t),fijo:t=>{const e=vExpMonth(t);return vExpFixedPart(e,'Hogar',e.by.Hogar)},deuda:t=>esCostoDeuda(t),mapa:()=>categoryMap('gasto'),dia:d=>categoriasAlDia(d),fase:()=>f33Phase";
const pw=require('playwright')[process.env.ARRANQUE_BROWSER||'chromium'],open=require('../harness.js'),{Servidor}=require('../lib-servidor.js');
const KEY='sb-sghlpmhiihmnaulibcja-auth-token',USER={id:'00000000-0000-0000-0000-000000000001',aud:'authenticated',role:'authenticated',email:'demo@example.com',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
let n=0,fails=0;const check=(m,ok,x)=>{n++;if(!ok)fails++;console.log((ok?'✓ ':'✕ ')+m+(ok||x===undefined?'':' — '+JSON.stringify(x).slice(0,400)))},wait=ms=>new Promise(r=>setTimeout(r,ms));
const db=new Servidor(),enviado=[],cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
open.apiHandler=async route=>{const q=route.request(),u=new URL(q.url()),json=(b,status=200)=>route.fulfill({status,headers:{...cors,'content-type':'application/json'},body:JSON.stringify(b)});
 if(q.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
 if(u.pathname==='/auth/v1/user')return json(USER);
 if(u.pathname.endsWith('/finance_apply_changes')){const a=JSON.parse(q.postData());enviado.push(...a.p_changes);const r=await db.rpc(a,'A');return r.error?json(r.error,409):json(r.data)}
 if(u.pathname.endsWith('/finance_read_all'))return json(db.readAll().data);
 if(u.pathname.startsWith('/rest/v1/')){const r=db.read({table:u.pathname.split('/').pop(),single:/pgrst\.object/.test(q.headers().accept||''),maybe:true});return r.error?json(r.error,406):json(r.data)}
 return json({},404)};
const sesion=JSON.stringify({access_token:'at-0',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'rt-0',user:USER});
const pone=(collection,record_id,position,data)=>db.items.set(collection+'\u0000'+record_id,{collection,record_id,position,data});
(async()=>{
 const b=await pw.launch(),{p}=await open(b,1440,900,async c=>{await c.addInitScript(([k,v])=>{if(!localStorage.getItem(k))localStorage.setItem(k,v)},[KEY,sesion])}),errs=[];p.on('pageerror',e=>errs.push(e.message));
 const lista=async()=>{for(let i=0;i<60;i++){if(await p.evaluate(()=>window.__T?.fase?.()==='ready').catch(()=>false))break;await wait(250)}await wait(1800)};
 await lista();const acc=await p.evaluate(()=>window.__T.dbg().accounts[0]?.id),hoy=await p.evaluate(()=>window.__T.fn.today()),mes=hoy.slice(0,7);
 await p.reload();await lista();
 /* La cuenta tal como se guardó antes: nombres viejos, repetidos y listas propias por posición. */
 const viejos=[['Hogar','Father',900],['Vivienda','Alquiler',5000],['Salud','Farmacia',300],['Regalos y donaciones','Propina',50],['Entretenimiento','Festivales',700],['Entretenimiento','Streaming',400],['Entretenimiento','',60],['Suscripciones','Streaming',410],['Viajes','Excursiones',800],['Tecnología','Software y aplicaciones',200],['Tecnología','Celulares',9000],['Cuidado Personal','Barberia',350],['Cuidado Personal','',150],['Compras personales','Ropa',1200],['Mascotas','Alimento',90],['Alimentación','Snacks',70],['Suscripciones','Aplicaciones',30],['Vivienda','',100],['Hogar','',40]];
 viejos.forEach(([category,subcategory,amount],i)=>pone('transactions','t'+i,i,{id:'t'+i,type:'expense',date:mes+'-01',created:mes+'-01T10:00:00Z',amount,currency:'DOP',accountId:acc,category,subcategory,note:'n'+i,reviewed:true}));
 const propias=[['Hogar',['Father','Mother']],['Compras personales',['Fragancias']],['Cuidado Personal',['Barberia']],['Alimentación',['Comida en Coro','Snacks']],['Apple Pay',[]],['Regalos y donaciones',['Propina']],['Entretenimiento',['Festivales']]];
 propias.forEach(([name,subcategories],i)=>pone('customCategories','__index_'+i,i,{kind:'gasto',name,subcategories}));
 pone('hiddenTaxonomy','__root__',0,{categories:[{kind:'gasto',name:'Mascotas'},{kind:'gasto',name:'Familia e hijos'}],subcategories:[{kind:'gasto',category:'Compras personales',name:'Cuidado personal'},{kind:'gasto',category:'Alimentación',name:'Delivery'}]});
 pone('categoryEmoji','__root__',0,{'gasto||Salud':'💚'});db.rev++;
 const foto=JSON.stringify([...db.items.values()].filter(x=>['transactions','customCategories','hiddenTaxonomy','categoryEmoji'].includes(x.collection)));
 enviado.length=0;await p.reload();await lista();await p.evaluate(()=>window.__T.guardar());await wait(2500);
 const toca=()=>enviado.filter(c=>['transactions','customCategories','hiddenTaxonomy','categoryEmoji'].includes(c.collection));
 check('Abrir y guardar no reescribe ningún registro con nombre anterior',toca().length===0,toca());
 check('La base conserva exactamente lo que tenía',foto===JSON.stringify([...db.items.values()].filter(x=>['transactions','customCategories','hiddenTaxonomy','categoryEmoji'].includes(x.collection))));
 const v=await p.evaluate(m=>{const d=window.__T.dbg();return {tx:d.transactions.filter(t=>/^t\d+$/.test(t.id)).map(t=>[t.category,t.subcategory]),mapa:window.__T.mapa(),e:window.__T.leer(m),emoji:d.categoryEmoji}},mes);
 const esp=[['Hogar','Father'],['Hogar','Alquiler'],['Mi salud','Farmacia'],['Ayudar al prójimo','Propina'],['Vivir la experiencia','Festivales'],['Suscripciones y digital','Streaming'],['Vivir la experiencia',''],['Suscripciones y digital','Streaming'],['Vivir la experiencia','Excursiones'],['Suscripciones y digital','Software y aplicaciones'],['Tecnología','Celulares'],['Invertir en mí','Barberia'],['Invertir en mí','Cuidado personal'],['Compras personales','Ropa'],['Hogar','Mascotas'],['Alimentación','Snacks'],['Suscripciones y digital','Software y aplicaciones'],['Hogar','Vivienda'],['Hogar','']];
 check('Cada movimiento se ve con su categoría nueva',JSON.stringify(v.tx)===JSON.stringify(esp),v.tx);
 const nombres=Object.keys(v.mapa);check('16 categorías, sin repetidas ni nombres anteriores',nombres.length===16&&!nombres.some(x=>['Vivienda','Salud','Viajes','Entretenimiento','Mascotas','Familia e hijos','Cuidado Personal','Apple Pay','Suscripciones','Educación','Compras y cuidado personal','Deudas e intereses','Impuestos y comisiones'].includes(x)),nombres);
 const subs=Object.values(v.mapa);check('Ninguna subcategoría repetida dentro de su categoría',subs.every(s=>new Set(s.map(x=>x.toLowerCase())).size===s.length));
 check('Sus subcategorías propias siguen disponibles',v.mapa.Hogar.includes('Father')&&v.mapa.Hogar.includes('Mother')&&v.mapa['Invertir en mí'].includes('Barberia')&&v.mapa['Compras personales'].includes('Fragancias')&&v.mapa['Invertir en mí'].includes('Cuidado personal')&&v.mapa['Ayudar al prójimo'].includes('Propina')&&v.mapa['Vivir la experiencia'].includes('Festivales'),v.mapa);
 check('Lo que ocultó sigue oculto',!v.mapa.Alimentación.includes('Delivery'));check('Los emojis acompañan a su categoría',v.emoji['gasto||Mi salud']==='💚',v.emoji);
 const suma=Object.values(v.e.by).reduce((a,x)=>a+x,0),total=viejos.reduce((a,x)=>a+x[2],0);check('El total gastado no cambia ni un peso',Math.abs(suma-total)<.005,[suma,total]);
 check('Cada categoría suma lo que reúne',v.e.by['Vivir la experiencia']===1560&&v.e.by['Suscripciones y digital']===1040&&v.e.by['Invertir en mí']===500&&v.e.by['Compras personales']===1200&&v.e.by.Hogar===6130&&v.e.by['Tecnología']===9000,v.e.by);
 check('El gasto fijo es el mismo que antes: solo lo que era «Vivienda»',await p.evaluate(m=>window.__T.fijo(m),mes)===5100);
 check('Un presupuesto de toda la categoría sigue siendo de toda la categoría',await p.evaluate(()=>{const d=window.__T.dia({budgetVersions:[{category:'Vivienda',subcategory:'',amount:1}]}).budgetVersions[0];return d.category==='Hogar'&&d.subcategory===''}));
 check('«Invertir en mí» reúne estudios y cuidado personal, y repetirlo no cambia nada',await p.evaluate(()=>{const f=(category,subcategory='')=>{const d={transactions:[{category,subcategory}]};window.__T.dia(d);const una=JSON.stringify(d);window.__T.dia(d);return una===JSON.stringify(d)?d.transactions[0].category+'/'+d.transactions[0].subcategory:'cambia'};
  return [f('Educación','Cursos'),f('Educación'),f('Compras y cuidado personal','Barberia'),f('Compras y cuidado personal','Cuidado personal'),f('Compras y cuidado personal','Ropa'),f('Compras y cuidado personal'),f('Compras personales','Cuidado personal'),f('Compras personales')].join()==='Invertir en mí/Cursos,Invertir en mí/Educación,Invertir en mí/Barberia,Invertir en mí/Cuidado personal,Compras personales/Ropa,Compras personales/,Invertir en mí/Cuidado personal,Compras personales/'}));
 check('Ocultar una subcategoría nueva la mantiene oculta',await p.evaluate(()=>window.__T.dia({hiddenTaxonomy:{categories:[],subcategories:[{kind:'gasto',category:'Invertir en mí',name:'Cuidado personal'}]}}).hiddenTaxonomy.subcategories.length===1));
 check('Deudas e impuestos van juntos y por dentro se siguen distinguiendo',await p.evaluate(()=>{const f=(category,subcategory='')=>{const d={transactions:[{category,subcategory}]};window.__T.dia(d);window.__T.dia(d);return d.transactions[0].category+'/'+d.transactions[0].subcategory+'/'+window.__T.deuda(d.transactions[0])};
  return [f('Deudas e intereses','Intereses de tarjeta'),f('Deudas e intereses'),f('Impuestos y comisiones','Comisión bancaria'),f('Impuestos y comisiones'),f('Deudas e intereses','Comisiones bancarias')].join()==='Deudas e impuestos/Intereses de tarjeta/true,Deudas e impuestos//true,Deudas e impuestos/Comisión bancaria/false,Deudas e impuestos/Impuestos y comisiones/false,Deudas e impuestos/Comisiones bancarias/true'}));
 check('«Bebidas y alcohol» está para elegir',v.mapa['Bebidas y alcohol']?.includes('Cerveza')&&v.mapa['Deudas e impuestos'].includes('Mora')&&v.mapa['Deudas e impuestos'].includes('Impuestos'));
 /* Editar uno */
 enviado.length=0;await p.evaluate(()=>{window.__T.dbg().transactions.find(t=>t.id==='t2').note='editado';window.__T.guardar()});await wait(3000);
 check('Editar un movimiento guarda solo ese, con el nombre nuevo',toca().length===1&&toca()[0].id==='t2'&&toca()[0].data.category==='Mi salud',toca());
 /* Añadir una categoría propia no pisa las que ya estaban */
 enviado.length=0;await p.evaluate(()=>{window.__T.dbg().customCategories.push({kind:'gasto',name:'Deportes',subcategories:['Pádel']});window.__T.guardar()});await wait(3000);
 check('Una categoría propia nueva no pisa las anteriores',toca().length===1&&toca()[0].id==='__index_7',toca());
 await p.reload();await lista();const m2=await p.evaluate(()=>window.__T.mapa());check('Al reabrir está todo: la nueva y las de antes',!!m2.Deportes&&m2['Ayudar al prójimo'].includes('Propina')&&m2.Hogar.includes('Mother'),m2);
 check('Traducir dos veces da lo mismo',await p.evaluate(()=>{const a=JSON.stringify(window.__T.dbg());return JSON.stringify(window.__T.dia(JSON.parse(a)))===a}));
 check('Sin errores de página',!errs.length,errs);await b.close();console.log(fails?`FALLAN: ${fails} de ${n}`:`OK: ${n} comprobaciones superadas`);process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(2)});
