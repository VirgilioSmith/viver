/* Metas de soma en Vive: se leen, se enlazan con una cuenta o certificado y lo ahorrado vuelve a soma. Datos simulados.
   Uso: node tests/finanzas/metas-soma.js  ·  ARRANQUE_BROWSER=webkit node tests/finanzas/metas-soma.js */
process.env.FREEZE=process.env.FREEZE||'2026-12-20T12:00:00';
process.env.EXTRA_T=`lugares:()=>metasSomaLugares(),fase:f=>{f33Phase=f},guarda:()=>JSON.parse(JSON.stringify(migrateData(JSON.parse(JSON.stringify(db))))),releer:async()=>{metasSoma.hasta=0;await metasSomaLeer()},conSoma:async(filas,uid='u1')=>{window.__soma=filas;window.__envios=[];f33User={id:uid};f33Api={from:()=>{const f=[];const q={select:()=>q,eq:(k,v)=>(f.push(x=>x[k]===v),q),gte:()=>q,lte:()=>q,upsert:async l=>{window.__envios.push(l);if(window.__falla)return {error:{message:'x'}};for(const r of l){const i=window.__soma.findIndex(x=>x.tipo===r.tipo&&x.id===r.id&&x.user_id===r.user_id);i<0?window.__soma.push(r):window.__soma[i]=r}return {}},then:(a,b)=>Promise.resolve({data:window.__soma.filter(x=>f.every(g=>g(x)))}).then(a,b)};return q}};metasSoma.uid='';await metasSomaLeer()}`;
const pw=require('playwright');const open=require('../harness');
(async()=>{
 const b=await pw[process.env.ARRANQUE_BROWSER==='webkit'?'webkit':'chromium'].launch();
 let ok=0;const fail=[];const check=(c,m)=>{c?ok++:fail.push(m)};
 const G=(id,title,target,saved=0,x={})=>({user_id:'u1',tipo:'goals',id:String(id),borrado:false,datos:{id,title,target,saved,status:'explorando'},...x});
 const filas=()=>[G(1,'Viaje a <b>Japón</b>',200000,5000),G(2,'Casa',4000000),{...G(3,'Pausada',9000),datos:{id:3,title:'Pausada',target:9000,saved:0,status:'pausada'}},G(4,'Borrada',100,0,{borrado:true}),G(5,'De otra cuenta',100,0,{user_id:'otro'})];
 await Promise.all([[390,844],[1440,900]].map(async([w,h])=>{
  const {p,ctx}=await open(b,w,h);const errs=[];p.on('pageerror',e=>errs.push(e.message));const t=n=>w+': '+n;
  const linea=()=>p.locator('.v-soma-aviso[data-soma-metas]:visible'),envios=()=>p.evaluate(()=>window.__envios.length),en=id=>p.evaluate(id=>window.__soma.find(x=>x.id==='ahorro-'+id),id),foto=async n=>{if(process.env.SHOT){await p.waitForTimeout(400);await p.screenshot({path:process.env.SHOT+w+n+'.png'})}};
  await p.addStyleTag({content:'#v10-sync-veil{display:none!important}'});
  await p.evaluate(()=>{window.__T.fase('ready');window.__T.go('overview')});check(await linea().count()===0,t('sin metas no hay línea'));
  const n0=await p.evaluate(()=>window.__T.dbg().transactions.length);
  await p.evaluate(f=>window.__T.conSoma(f),filas());await p.waitForTimeout(500);
  check(/2 metas/.test(await linea().innerText())&&/5,000/.test(await linea().innerText()),t('una línea con las activas: '+await linea().innerText()));await foto('a');
  check(await envios()===0,t('leer no escribe'));
  await linea().click();check(await p.locator('.v-soma-modal .v-soma-fila').count()===3&&/Viaje a <b>Japón<\/b>/.test(await p.locator('.v-soma-modal').innerText()),t('lista propia y con el nombre como texto'));await foto('b');
  await p.locator('[data-soma-metas=ver][data-id="1"]').click();await foto('c');
  const L=await p.evaluate(()=>window.__T.lugares());check(L.length>1&&await p.locator('[data-soma-metas=enlazar]').count()===L.length,t('ofrece cuentas y certificados'));
  const cta=L.find(l=>l.monto>0);await p.locator(`[data-soma-metas=enlazar][data-lugar="${cta.id}"]`).click();await p.waitForTimeout(500);
  check((await en(1))?.datos.v===cta.monto&&await envios()===1,t('lo ahorrado llega a soma'));check((await p.evaluate(()=>window.__soma.find(x=>x.id==='1').datos.saved))===5000,t('la meta de soma no se toca'));
  await p.evaluate(()=>window.__T.releer());check(await envios()===1,t('sin cambios no vuelve a escribir'));
  /* Una cuenta no cuenta para dos metas */
  await linea().click();await p.locator('[data-soma-metas=ver][data-id="2"]').click();check(await p.locator(`[data-lugar="${cta.id}"]`).isDisabled()&&/Ya es de/.test(await p.locator(`[data-lugar="${cta.id}"]`).innerText()),t('no se reparte dos veces'));await foto('d');
  await p.locator('.v-soma-modal .close').click();
  /* Si el saldo cambia, soma se entera; con la base a medias, no */
  if(cta.id.startsWith('cuenta:')){
   await p.evaluate(id=>{const d=window.__T.dbg();d.transactions.push({id:'dep',type:'income',accountId:id,date:'2026-12-20',amount:1000,currency:d.accounts.find(a=>a.id===id).currency,category:'Otros',created:'2026-12-20T10:00:00Z'});window.__T.inv()},cta.id.slice(7));
   await p.evaluate(()=>{window.__T.fase('loading');return window.__T.releer()});check(await envios()===1,t('sin terminar de cargar no escribe'));
   await p.evaluate(()=>{window.__T.fase('ready');return window.__T.releer()});await p.waitForTimeout(200);check((await en(1)).datos.v>cta.monto,t('el saldo nuevo llega'));
   await p.evaluate(()=>{const d=window.__T.dbg();d.transactions=d.transactions.filter(x=>x.id!=='dep');window.__T.inv()});
  }
  check(await p.evaluate(()=>window.__T.guarda().settings.somaMetas?.['1'])===cta.id,t('el enlace se conserva'));
  /* Un envío fallido se reintenta */
  await p.evaluate(()=>{window.__falla=true});await linea().click();await p.locator('[data-soma-metas=ver][data-id="1"]').click();await p.locator('[data-soma-metas=soltar]').click();await p.waitForTimeout(400);check((await en(1)).borrado===false,t('falla simulada'));
  await p.evaluate(()=>{window.__falla=false;return window.__T.releer()});await p.waitForTimeout(200);check((await en(1)).borrado===true&&/5,000/.test(await linea().innerText()),t('al soltarla vuelve lo anotado en soma'));
  check(await p.evaluate(()=>window.__T.dbg().transactions.length)===n0,t('no crea movimientos'));check(!errs.length,t('sin errores '+errs.join('|')));await ctx.close();
 }));
 console.log(fail.map(x=>' ✕ '+x).join('\n'));console.log(`${ok} comprobaciones correctas, ${fail.length} fallos`);await b.close();process.exit(fail.length?1:0);
})().catch(e=>{console.error(e);process.exit(2)});
