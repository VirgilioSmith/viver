'use strict';
/* Ingresos anticipados · Bonificación y Doble sueldo: cálculo (ISR = bruto − neto; doble sueldo exento), ciclo completo
   (previsión → proyección → confirmación idempotente → movimiento único → balance por el NETO), edición/reversión, historial e impuestos,
   capacidad sostenible, persistencia tras recarga, móvil/PC y Chromium/WebKit. Datos simulados. Uso: node tests/finanzas/bonificacion-doble-sueldo.js (XI_BROWSER=webkit) */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('../harness.js');
process.env.EXTRA_T="xi:{calc:(k,g,n)=>vXiCalc(k,g,n),save:(v,id)=>JSON.parse(JSON.stringify(vXiSave(v,id))),confirm:(id,v)=>{const r=vXiConfirm(id,v);v99Invalidate();return {already:r.already,tx:JSON.parse(JSON.stringify(r.tx))}},editRec:(id,v)=>JSON.parse(JSON.stringify(vXiEditReceived(id,v))),cancel:id=>vXiCancel(id),state:id=>vXiState(vXiPlans().find(p=>p.id===id)),plans:()=>JSON.parse(JSON.stringify(vXiPlans())),hist:(y,s)=>vXiHistory(y,s),bal:id=>getAccountBalance(account(id)),fc:()=>JSON.parse(JSON.stringify(v82ForecastMonth())),events:()=>v119ForecastEvents(60).filter(e=>/^extra:/.test(e.key)),cap:()=>{v99Invalidate();const c=v89DebtCapacity(today().slice(0,7));return {income:c.income,toCollect:c.toCollect,fullIncome:c.fullIncome}},inv:()=>v99Invalidate(),setup:()=>{const d=db;d.incomeSchedules=[{id:'s1',name:'Empresa Demo',kind:'formal',currency:'DOP',active:true,frequency:'monthly',grossMonthly:100000,nextDue:'2026-12-30',accountId:d.accounts.find(a=>a.currency==='DOP').id,postingMode:'manual'}];d.extraIncomes=[];return d.incomeSchedules[0].accountId},txs:()=>JSON.parse(JSON.stringify(db.transactions.filter(t=>t.extraIncomeId))),all:()=>db.transactions.length,del:id=>{db.transactions=db.transactions.filter(t=>t.id!==id);v99Invalidate()},persist:()=>persist(),openEdit:id=>openTransactionEditor(id),coll:()=>v405ArrayCollections.has('extraIncomes'),mig:()=>migrateData(JSON.parse(JSON.stringify(db))).extraIncomes.length,inc:()=>monthlyTotals(2026,12).income,wealth:()=>v134WealthSnapshot(today()).assets},xr:()=>render()";
const CLOCK=async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})};
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};const eq=(a,b,m)=>{assert.equal(a,b,m);n++};const near=(a,b,m)=>{assert.ok(Math.abs(a-b)<=.005,m+` (${a} vs ${b})`);n++};
(async()=>{const b=await (process.env.XI_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  delete process.env.TOUCH;process.env.THEME='light';
  const {p,ctx}=await open(b,1440,900,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));
  const X=(fn,...a)=>p.evaluate(([f,args])=>window.__T.xi[f](...args),[fn,a]);
  /* 1 · Cálculo (Gross-to-Net / ISR / Doble sueldo exento) */
  let c=await X('calc','bonus',250000,200000);eq(c.isr,50000,'ISR = bruto − neto');eq(c.net,200000,'neto');eq(c.rate,20,'tasa efectiva 20 %');
  c=await X('calc','bonus',123456.78,100000.11);near(c.isr,23456.67,'ISR con decimales');near(c.rate,19,'tasa 19,00 %');
  c=await X('calc','bonus',100000,100000);eq(c.isr,0,'bonificación sin retención');eq(c.rate,0,'tasa 0');
  c=await X('calc','christmas',87654.32,1);eq(c.net,87654.32,'doble sueldo: neto = bruto');eq(c.isr,0,'doble sueldo: ISR 0');eq(c.rate,0,'doble sueldo: tasa 0');
  const acc=await X('setup');
  /* 2 · Registro anticipado y validaciones */
  const base={kind:'bonus',sourceId:'s1',year:2026,expectedDate:'2026-12-20',gross:250000,net:200000,accountId:acc,note:'prueba'};
  for(const [bad,msg] of [[{gross:0},'bruto 0'],[{net:300000},'neto > bruto'],[{net:0},'neto 0'],[{sourceId:'zz'},'fuente'],[{year:1999},'ejercicio'],[{expectedDate:'2026-13-40'},'fecha'],[{accountId:'zz'},'cuenta']]){
   let threw=false;try{await X('save',{...base,...bad})}catch(e){threw=true}ok(threw,'rechaza '+msg)}
  eq((await X('plans')).length,0,'las validaciones no dejan registros');
  const balBefore=await X('bal',acc);const nTxBefore=await X('all');
  const plan=await X('save',base);eq(plan.status,'pending','estado pendiente');eq(plan.isr,50000,'ISR guardado');eq(plan.net,200000,'neto guardado');eq(plan.employer,'Empresa Demo','empresa vinculada');
  eq(await X('bal',acc),balBefore,'registrar previsión NO mueve el balance');eq(await X('all'),nTxBefore,'registrar previsión NO crea movimientos');
  /* 3 · Proyección: neto esperado, separado de lo recibido */
  const fc=await X('fc');near(fc.expectedExtra,200000,'proyección mensual incluye el NETO esperado');ok(fc.details.income.some(i=>i.extra&&i.amount===200000),'detalle del calendario/flujo');
  const ev=await X('events');eq(ev.length,1,'flujo de caja: un evento');near(ev[0].amount,200000,'evento por el neto');
  const cap0=await X('cap');
  /* 4 · Doble sueldo: ISR 0, exento */
  const dbl=await X('save',{kind:'christmas',sourceId:'s1',year:2026,expectedDate:'2026-12-15',gross:90000,net:1,accountId:acc});eq(dbl.net,90000,'doble sueldo: neto = bruto');eq(dbl.isr,0,'ISR 0');
  /* 5 · Edición antes de recibir y cancelación */
  const ed=await X('save',{...base,gross:260000,net:205000},plan.id);eq(ed.id,plan.id,'edita la misma previsión');eq(ed.isr,55000,'ISR recalculado');
  const tmp=await X('save',{...base,kind:'bonus',expectedDate:'2026-12-25',gross:1000,net:900});await X('cancel',tmp.id);eq(await X('state',tmp.id),'cancelled','cancelada');
  eq((await X('fc')).expectedExtra,205000+90000,'cancelada no se proyecta; las demás sí');
  let threwCancelled=false;try{await X('confirm',tmp.id,{date:'2026-12-02',gross:1000,net:900,accountId:acc})}catch(e){threwCancelled=true}ok(threwCancelled,'no se confirma una previsión cancelada');
  /* 6 · Confirmación: movimiento único, balance por el NETO, idempotente */
  let bad=false;try{await X('confirm',plan.id,{date:'2026-12-30',gross:250000,net:200000,accountId:acc})}catch(e){bad=true}ok(bad,'fecha futura rechazada');
  const incBefore=await X('inc'),wealthBefore=await X('wealth');
  const r1=await X('confirm',plan.id,{date:'2026-12-02',gross:250000,net:200000,accountId:acc,note:'comprobante'});
  eq(r1.already,false,'primera confirmación crea el movimiento');eq(r1.tx.amount,200000,'movimiento por el neto');eq(r1.tx.grossAmount,250000,'bruto conservado');eq(r1.tx.isrWithheld,50000,'ISR retenido conservado');
  eq(r1.tx.category,'Salario y nómina','categoría laboral');eq(r1.tx.subcategory,'Bonificación','clasificado como Bonificación');eq(r1.tx.extraIncomeId,plan.id,'referencia del ingreso anticipado');eq(r1.tx.incomeScheduleId,'s1','vinculado a la fuente salarial');
  eq(r1.tx.payrollSnapshot.afp,0,'AFP 0');eq(r1.tx.payrollSnapshot.sfs,0,'ARS/SFS 0');eq(r1.tx.payrollSnapshot.expectedNet,205000,'estimación original conservada');
  near((await X('bal',acc))-balBefore,200000,'el balance sube exactamente el NETO (no el bruto)');
  near((await X('inc'))-incBefore,200000,'Resumen/Analítica: el ingreso del mes sube por el NETO una sola vez');near((await X('wealth'))-wealthBefore,200000,'Patrimonio: los activos suben por el NETO una sola vez');
  const r2=await X('confirm',plan.id,{date:'2026-12-02',gross:250000,net:200000,accountId:acc});eq(r2.already,true,'idempotente: segunda confirmación no duplica');eq((await X('txs')).filter(t=>t.extraIncomeId===plan.id).length,1,'un solo movimiento');
  near((await X('bal',acc))-balBefore,200000,'sin doble acreditación');eq(await X('state',plan.id),'received','estado recibido');
  const pl=(await X('plans')).find(x=>x.id===plan.id);eq(pl.received.diffNet,-5000,'diferencia recibido − esperado');eq(pl.net,205000,'estimación original intacta');
  const fc2=await X('fc');near(fc2.expectedExtra,90000,'lo recibido sale de las proyecciones (no es proyectado y recibido a la vez)');
  /* 7 · Doble sueldo confirmado: neto = bruto y exento */
  const r3=await X('confirm',dbl.id,{date:'2026-12-02',gross:90000,net:5,accountId:acc});eq(r3.tx.amount,90000,'doble sueldo: acredita el bruto íntegro');eq(r3.tx.isrWithheld,0,'ISR 0');eq(r3.tx.subcategory,'Doble sueldo','clasificado como Doble sueldo');ok(r3.tx.payrollSnapshot.exempt===true,'registrado como ingreso exento');
  /* 8 · Historial e impuestos (sin doble conteo) */
  const h=await X('hist',2026,'');near(h.rows.bonus.gross,250000,'historial: bruto bonificaciones');near(h.rows.bonus.net,200000,'historial: neto');near(h.rows.bonus.isr,50000,'historial: ISR bonificaciones');near(h.rows.bonus.rate,20,'tasa efectiva bonificaciones');
  near(h.rows.christmas.gross,90000,'doble sueldo bruto');near(h.rows.christmas.isr,0,'doble sueldo ISR 0');near(h.totalIsr,h.rows.ordinary.isr+50000,'ISR total = ordinario + bonificaciones (sin duplicar)');near(h.isrMonth,h.rows.ordinary.isr+50000,'ISR del mes');
  /* 9 · Capacidad sostenible: los extraordinarios no son salario recurrente */
  const cap1=await X('cap');near(cap1.toCollect,cap0.toCollect,'por cobrar de capacidad no cambia por previsiones extraordinarias pendientes (no son salario recurrente)');
  /* 10 · Ajuste de lo recibido y reversión */
  const ed2=await X('editRec',plan.id,{date:'2026-12-02',gross:250000,net:195000,accountId:acc});eq(ed2.amount,195000,'movimiento ajustado');eq(ed2.payrollSnapshot.isr,55000,'ISR recalculado por diferencia');
  near((await X('bal',acc))-balBefore,195000+90000,'el balance se recalcula con lo recibido');
  const plans2=await X('plans');eq(plans2.find(x=>x.id===plan.id).received.net,195000,'previsión refleja lo recibido');
  await X('del',ed2.id);eq(await X('state',plan.id),'pending','al eliminar el movimiento, la previsión vuelve a pendiente (sin huérfanos)');
  near((await X('bal',acc))-balBefore,90000,'balance sin el ingreso eliminado');
  const r4=await X('confirm',plan.id,{date:'2026-12-02',gross:250000,net:200000,accountId:acc});eq(r4.already,false,'se puede volver a confirmar tras la reversión');eq((await X('txs')).filter(t=>t.extraIncomeId===plan.id).length,1,'sigue siendo un único movimiento');
  /* 10b · El editor de Movimientos reenvía este ingreso al ajuste vinculado (no se pierde el vínculo ni se duplica) */
  {const tx=(await X('txs')).find(t=>t.extraIncomeId===plan.id);await X('openEdit',tx.id);await p.waitForSelector('#vXiConfirmForm');ok(true,'editar el movimiento abre el ajuste vinculado');await p.evaluate(()=>closeModal())}
  /* 11 · Interfaz: panel, formularios y lista (PC) */
  await p.evaluate(()=>{window.__T.go('income')});await p.waitForSelector('.vxi');
  ok(await p.locator('.vxi-fold').count()===2&&await p.locator('.vxi-fold[open]').count()===0&&await p.locator('[data-vxi-filter]').count()===0,'anticipados e historial plegados y sin filtros');
  await p.evaluate(()=>document.querySelectorAll('.vxi-fold>summary').forEach(x=>x.click()));
  const txt=await p.evaluate(()=>[...document.querySelectorAll('.vxi')].map(x=>x.innerText).join(' ').replace(/\s+/g,' '));
  ok(/Ingresos anticipados/.test(txt)&&/Bonificación/.test(txt)&&/Doble sueldo/.test(txt),'panel «Ingresos anticipados» visible');ok(/Salario ordinario/.test(txt)&&/ISR retenido/.test(txt)&&/Tasa efectiva anual/.test(txt),'historial anual e impuestos');
  ok(!/NaN|undefined|Infinity/.test(txt),'sin NaN/undefined');
  await p.click('[data-vxi="new"]');await p.waitForSelector('#vXiForm');
  await p.fill('#vXiForm [name=gross]','100000');await p.fill('#vXiForm [name=net]','82000');
  const calc=await p.locator('#vXiForm .vxi-calc').innerText();ok(/18\.00 %/.test(calc)&&/18,000\.00/.test(calc),'cálculo en vivo: ISR RD$18,000 · 18,00 %');
  await p.selectOption('#vXiForm [name=kind]','christmas');await p.waitForSelector('#vXiForm');
  ok(await p.locator('#vXiForm .vxi-netwrap').isHidden(),'doble sueldo oculta el neto');ok(/Exento|exento/.test(await p.locator('#vXiForm .vxi-calc').innerText()),'doble sueldo: exento');
  await p.fill('#vXiForm [name=gross]','50000');await p.click('#vXiForm button[type=submit]');await p.waitForSelector('#vXiForm',{state:'detached'});
  eq((await X('plans')).length,4,'previsión creada desde la interfaz');
  /* confirmar desde la interfaz */
  await p.waitForSelector('[data-vxi="confirm"]');await p.click('[data-vxi="confirm"]');await p.waitForSelector('#vXiConfirmForm');
  ok(/Fecha estimada/.test(await p.locator('#vXiConfirmForm .vxi-est').innerText()),'confirmación muestra la información previa');
  await p.click('#vXiConfirmForm button[type=submit]');await p.waitForSelector('#vXiConfirmForm',{state:'detached'});
  eq((await X('txs')).length,3,'confirmar desde la interfaz crea un movimiento (3 en total)');
  /* 11b · Intelligence: mismo motor, cifras reales de las previsiones */
  await p.evaluate(()=>window.__T.go('income'));await p.waitForFunction(()=>window.ViveIntelligence&&window.__viveIntel,null,{timeout:20000});
  const intel=await p.evaluate(()=>{const sc=window.__viveIntel.extra();return sc?{scope:sc,facts:window.ViveIntelligence.statementFindings(sc).map(f=>({key:f.key,title:f.title,ev:f.evidence.map(e=>e.value)}))}:null});
  ok(intel&&intel.scope.page==='income-extra','Intelligence recibe el contexto de ingresos extraordinarios');
  ok(intel.facts.some(f=>f.key==='xi-isr'&&/250,000|50,000/.test(f.ev.join(' '))),'Intelligence: ISR retenido de bonificaciones con cifras reales');
  ok(intel.facts.every(f=>!/NaN|undefined/.test(f.title)),'Intelligence: sin NaN/undefined');
  /* 12 · Persistencia y recarga: sigue consistente */
  ok(await X('persist'),'persist() preparó el guardado');ok(await X('coll'),'extraIncomes viaja por el motor único de sincronización (v405)');ok((await X('mig'))>=3,'las previsiones sobreviven a recargar (migrateData)');
  ok(errs.length===0,'sin errores de consola: '+errs[0]);
  await ctx.close();
  /* 13 · Móvil */
  process.env.TOUCH='1';{const {p:m,ctx:cm}=await open(b,390,844,CLOCK);const e2=[];m.on('pageerror',e=>e2.push(e.message));
   await m.evaluate(()=>window.__T.xi.setup());await m.evaluate(()=>window.__T.go('income'));await m.waitForSelector('.vxi');
   const w=await m.evaluate(()=>({ov:document.documentElement.scrollWidth-innerWidth}));ok(w.ov<=2,'móvil: sin desborde horizontal ('+w.ov+')');
   await m.click('.vxi-fold>summary');await m.click('[data-vxi="new"]');await m.waitForSelector('#vXiForm');
   const fit=await m.evaluate(()=>{const mo=document.querySelector('#modal-root .modal').getBoundingClientRect();return mo.right<=innerWidth+1&&mo.left>=-1});ok(fit,'móvil: formulario dentro de la pantalla');
   ok(e2.length===0,'móvil: sin errores');await cm.close();}
  delete process.env.TOUCH;
  console.log(`OK: Bonificación y Doble sueldo — ${n} comprobaciones`);
 }finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
