/* Gastos de soma por confirmar: Vive los lee, nunca los registra solo, y evita duplicarlos con Apple Pay. Datos simulados.
   Uso: node tests/finanzas/gastos-soma.js  ·  ARRANQUE_BROWSER=webkit node tests/finanzas/gastos-soma.js */
process.env.FREEZE=process.env.FREEZE||'2026-12-20T12:00:00';
process.env.EXTRA_T=`captura:()=>ui.mobileQuickRegister,guardarTx:(v,id)=>saveTx(v,id),pend:()=>gastosSomaPendientes(),guarda:()=>JSON.parse(JSON.stringify(migrateData(JSON.parse(JSON.stringify(db))))),conSoma:async(datos,uid='u1')=>{f33User={id:uid};f33Api={from:()=>{const f=[];const q={select:()=>q,eq:(k,v)=>(f.push(x=>x[k]===v),q),gte:(k,v)=>(f.push(x=>x.datos.date>=v),q),lte:(k,v)=>(f.push(x=>x.datos.date<=v),q),then:(a,b)=>Promise.resolve(datos.falla?{error:{message:'x'}}:{data:datos.filas.filter(x=>f.every(g=>g(x)))}).then(a,b)};return q}};gastosSoma.hasta=0;await gastosSomaLeer();f33Api=null;render()}`;
const pw=require('playwright');const open=require('../harness');
(async()=>{
 const b=await pw[process.env.ARRANQUE_BROWSER==='webkit'?'webkit':'chromium'].launch();
 let ok=0;const fail=[];const check=(c,m)=>{c?ok++:fail.push(m)};
 const M=(id,cat,name,amount,date,x={})=>({user_id:'u1',tipo:'movements',id:String(id),borrado:false,datos:{id,cat,name,amount,date},...x});
 const filas=[M(1,'health','Consulta <b>dental</b>',2200,'2026-12-18'),M(2,'give','Ayuda a una familia',1500,'2026-12-15'),M(3,'live','Cena en familia',900,'2026-12-14'),M(4,'live','Paseo gratis',0,'2026-12-13'),M(5,'health','Borrado',500,'2026-12-12',{borrado:true}),M(6,'health','De otra cuenta',500,'2026-12-12',{user_id:'otro'}),M(7,'health','Muy viejo',500,'2026-08-01'),{...M(8,'health','Una agenda',700,'2026-12-19'),tipo:'events'}];
 for(const [w,h] of [[390,844],[1440,900]]){
  const {p,ctx}=await open(b,w,h);const errs=[];p.on('pageerror',e=>errs.push(e.message));const t=n=>w+': '+n;
  const total=()=>p.evaluate(()=>window.__T.dbg().transactions.length),pend=()=>p.evaluate(()=>window.__T.pend().map(x=>x.id).join());
  await p.evaluate(()=>window.__T.go('overview'));const n0=await total();check(await p.locator('.v-soma-aviso').count()===0,t('sin gastos no hay línea'));
  await p.evaluate(f=>window.__T.conSoma({filas:f}),filas);await p.addStyleTag({content:'#v10-sync-veil{display:none!important}'});await p.waitForTimeout(500);
  check(await pend()==='1,2,3',t('solo gastos propios, vigentes, con monto y recientes: '+await pend()));
  check(await total()===n0,t('leer no registra nada'));
  const aviso=p.locator('.v-soma-aviso:visible');check(await aviso.count()===1&&/3 por confirmar/.test(await aviso.innerText())&&/4,600/.test(await aviso.innerText()),t('línea en Inicio'));
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+w+'a.png'});
  await aviso.click();check(await p.locator('.v-soma-modal .v-soma-fila').count()===3,t('lista'));
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+w+'b.png'});
  /* Registrar con el formulario de siempre */
  await p.locator('[data-soma-gastos=ver][data-id="1"]').click();check(/Consulta <b>dental<\/b>/.test(await p.locator('.v-soma-modal').innerText()),t('el nombre se muestra como texto'));
  await p.locator('[data-soma-gastos=registrar]').click();await p.waitForTimeout(500);
  if(w<700){
   /* Teléfono: la captura rápida de siempre, ya rellena */
   const e=await p.evaluate(()=>document.querySelector('.v749-layer[data-v749-stage=entry]')?.innerText||'');check(/Mi salud/.test(e)&&await p.evaluate(()=>window.__T.captura().v749Date)==='2026-12-18',t('captura rellena'));
   check(Number(await p.evaluate(()=>window.__T.captura().amount))===2200,t('monto en la captura'));check(await p.evaluate(()=>{const s=window.__T.captura();return window.__T.dbg().accounts.find(a=>a.id===s.v749Account).currency})==='DOP',t('propone cuenta en pesos'));
   if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+w+'d.png'});
   check(await total()===n0,t('abrir la captura no registra'));
   await p.evaluate(()=>{window.__T.captura().v749Source='card'});await p.locator('[data-v749=continue]').click();await p.waitForTimeout(500);if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+w+'e.png'});await p.locator('[data-v749=confirm]').click();await p.waitForTimeout(900);
  }else{
   const f=await p.evaluate(()=>{const f=document.getElementById('transactionForm'),v=Object.fromEntries(new FormData(f));return {v,cuentas:[...f.elements.accountId.options].map(o=>window.__T.dbg().accounts.find(a=>a.id===o.value)?.currency),mon:[...f.elements.currency.options].map(o=>o.value)}});
   check(Number(String(f.v.amount).replace(/,/g,''))===2200&&f.v.date==='2026-12-18'&&f.v.category==='Mi salud'&&f.v.somaId==='1'&&/dental/.test(f.v.note),t('formulario prellenado '+JSON.stringify(f.v)));
   check(f.cuentas.every(c=>c==='DOP')&&f.mon.join()==='DOP',t('solo pesos '+f.cuentas+f.mon));
   check(/Mi salud/.test(await p.locator('.fastx-cat.active,.fastx-cat[aria-pressed=true]').first().innerText().catch(()=>'')),t('categoría marcada a la vista'));
   if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+w+'d.png'});
   check(await total()===n0,t('abrir el formulario no registra'));
   await p.evaluate(()=>{const f=document.getElementById('transactionForm');f.elements.paymentSource.value='card';f.elements.paymentSource.dispatchEvent(new Event('change',{bubbles:true}))});await p.waitForTimeout(300);
   await p.evaluate(()=>document.getElementById('transactionForm').requestSubmit());await p.waitForTimeout(900);
  }
  const g=await p.evaluate(()=>window.__T.dbg().transactions.find(x=>x.somaId==='1'));
  check(await total()===n0+1&&g?.type==='card_charge'&&g.amount===2200&&g.currency==='DOP'&&g.date==='2026-12-18'&&g.category==='Mi salud',t('se registra una vez, con la tarjeta elegida '+JSON.stringify(g)));
  check(await pend()==='2,3',t('sale de pendientes'));
  /* Enlazar con Apple Pay */
  await p.evaluate(()=>{const d=window.__T.dbg();document.getElementById('modal-root').innerHTML='';d.transactions.push({id:'ap',type:'card_charge',cardId:d.cards[0].id,date:'2026-12-16',amount:900,currency:'DOP',category:'Apple Pay',subcategory:'',payee:'Restaurante Uno',applePaySource:'wallet-shortcuts',created:'2026-12-16T10:00:00Z'},{id:'lejos',type:'expense',accountId:d.accounts[0].id,date:'2026-11-20',amount:900,currency:'DOP',category:'Hogar',created:'2026-11-20T10:00:00Z'});window.__T.go('overview')});await p.waitForTimeout(400);
  const n1=await total();await p.locator('.v-soma-aviso:visible').click();await p.locator('[data-soma-gastos=ver][data-id="3"]').click();if(process.env.SHOT)await p.waitForTimeout(3500);
  check(await p.locator('[data-soma-gastos=enlazar]').count()===1&&/Restaurante Uno/.test(await p.locator('[data-soma-gastos=enlazar]').innerText()),t('propone solo el parecido y cercano'));
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+w+'c.png'});
  await p.locator('[data-soma-gastos=enlazar]').click();await p.waitForTimeout(500);
  const ap=await p.evaluate(()=>window.__T.dbg().transactions.find(x=>x.id==='ap'));check(await total()===n1&&ap.somaId==='3'&&ap.category==='Vivir la experiencia'&&ap.amount===900,t('enlaza sin duplicar y clasifica Apple Pay'));
  check(await pend()==='2',t('queda uno'));
  /* No registrar */
  await p.locator('[data-soma-gastos=omitir]').click();await p.locator('.v1011-cancel').click();check(await pend()==='2',t('cancelar no omite'));
  await p.locator('[data-soma-gastos=omitir]').click();await p.locator('.v1011-ok').click();await p.waitForTimeout(500);
  check(await pend()===''&&await total()===n1&&await p.locator('.v-soma-aviso').count()===0,t('omitir lo retira sin registrar'));
  /* Lo decidido se conserva; editar mantiene el enlace; borrar el gasto lo devuelve a pendientes */
  const cop=await p.evaluate(()=>{const d=window.__T.guarda();return [d.settings.somaOmitidos,d.transactions.filter(x=>x.somaId).length]});check(JSON.stringify(cop)==='[["2"],2]',t('persistente '+JSON.stringify(cop)));
  await p.evaluate(()=>{const x=window.__T.dbg().transactions.find(x=>x.somaId==='1');window.__T.guardarTx({...x,flowMode:'spend',paymentSource:'card',somaId:undefined,note:'editado'},x.id)});await p.waitForTimeout(500);check(await pend()===''&&await p.evaluate(()=>window.__T.dbg().transactions.filter(x=>x.somaId==='1'&&x.note==='editado').length)===1,t('editar conserva el enlace'));
  const doble=await p.evaluate(()=>{const x=window.__T.dbg().transactions.find(x=>x.somaId==='1');try{window.__T.guardarTx({...x,flowMode:'spend',paymentSource:'card'});return 'pasó'}catch(e){return e.message}});check(/ya está registrado/.test(doble),t('no se registra dos veces: '+doble));
  await p.evaluate(()=>{const d=window.__T.dbg();d.transactions=d.transactions.filter(x=>x.somaId!=='1')});check(await pend()==='1',t('si borras el gasto vuelve a pendientes'));
  await p.evaluate(f=>window.__T.conSoma({falla:true,filas:[]},'u2'),filas);check(await pend()===''&&await p.locator('main,#app').first().isVisible(),t('si soma falla u otra cuenta entra, Vive sigue sin pendientes ajenos'));
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),t('sin desborde'));check(!errs.length,t(errs.join()));await ctx.close();
 }
 await b.close();console.log(`${ok} comprobaciones correctas, ${fail.length} fallos`);fail.forEach(x=>console.log(' ✕ '+x));process.exit(fail.length?1:0);
})();
