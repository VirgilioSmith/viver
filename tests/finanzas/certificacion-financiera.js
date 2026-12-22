/* Certificación financiera: recálculo INDEPENDIENTE (centavos enteros, fuera de la app) contra los resultados de la app
   y trazabilidad de modificaciones por los formularios reales. Chromium o WebKit (ARRANQUE_BROWSER). Uso: node tests/finanzas/certificacion-financiera.js */
const assert=require('assert');const {chromium,webkit}=require('playwright');
process.env.EXTRA_T="stx:(v,id)=>saveTx(v,id),bal:id=>getAccountBalance(account(id)),liq:()=>totalLiquid(),aud:()=>db.auditLog,rev:()=>db.txRevisions,rules:()=>db.ruleVersions,ruleAdd:(k,s,v,f)=>financeRuleAdd(k,s,v,f),ruleAt:(k,s,d)=>financeRuleAt(k,s,d)";
const open=require('../harness.js');
const C=x=>Math.round(x*100);               // a centavos enteros
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};const eq=(a,b,m)=>{assert.strictEqual(a,b,m+' · obtenido '+a+' esperado '+b);n++};
(async()=>{
 const engine=process.env.ARRANQUE_BROWSER==='webkit'?webkit:chromium;
 const b=await engine.launch();const {p}=await open(b,1440,900);const errs=[];p.on('pageerror',e=>errs.push(e.message));

 /* ---------- 1. Libro mayor: cuentas DOP y USD, impuestos, comisiones, transferencia con tasa, ajuste y 300 centavos sueltos ---------- */
 const L=await p.evaluate(()=>{
  const T=window.__T,d=T.dbg(),td=T.fn.today(),ym=td.slice(0,7),bk=d.banks[0]?.id;
  d.accounts=[{id:'A',name:'A',bankId:bk,kind:'checking',currency:'DOP',opening:1000.10,opened:ym+'-01'},{id:'B',name:'B',bankId:bk,kind:'checking',currency:'USD',opening:50.05,opened:ym+'-01'}];
  d.cards=[];d.loans=[];d.certificates=[];d.personalLoans=[];d.recurring=[];d.budgets=[];d.settings.fx=60;
  const tx=(id,type,o)=>({id,type,date:ym+'-02',created:ym+'-02T12:00:00Z',currency:'DOP',amount:0,category:'Otros gastos',...o});
  d.transactions=[tx('t1','income',{accountId:'A',amount:2500.35,category:'Salario'}),tx('t2','expense',{accountId:'A',amount:1234.56}),
   tx('t3','expense',{accountId:'A',amount:0.07,paymentTax:0.01,paymentFee:0.02}),
   tx('t4','transfer',{accountId:'A',toAccountId:'B',amount:600,targetAmount:10,transferFee:1.5,fxRate:60,fxRateSnapshot:60}),
   tx('t5','income',{accountId:'B',currency:'USD',amount:20.20,fxRateSnapshot:58,category:'Salario'}),
   tx('t6','expense',{accountId:'B',currency:'USD',amount:5.15,fxRateSnapshot:58}),tx('t7','adjustment',{accountId:'A',amount:-0.5}),
   /* futuro: no debe afectar el saldo de hoy */
   {id:'tf',type:'expense',date:ym+'-28',created:ym+'-02T12:00:00Z',currency:'DOP',amount:999,accountId:'A',category:'Otros gastos'}];
  d.transactions=d.transactions.filter(t=>t.id!=='tf'||td<ym+'-28');
  for(let i=0;i<300;i++)d.transactions.push(tx('s'+i,'income',{accountId:'A',amount:0.10,category:'Salario'}));
  T.inv();const mt=T.fn.monthlyTotals(+ym.slice(0,4),+ym.slice(5));
  return {A:T.bal('A'),B:T.bal('B'),liq:T.liq(),income:mt.income,expense:mt.expense,ending:mt.ending,future:td<ym+'-28'};
 });
 /* Cálculo independiente en centavos */
 const A=C(1000.10)+C(2500.35)-C(1234.56)-(C(0.07)+C(0.01)+C(0.02))-(C(600)+C(1.5))-C(0.5)+300*C(0.10);
 const B=C(50.05)+C(10)+C(20.20)-C(5.15);
 eq(C(L.A),A,'Saldo cuenta DOP (recálculo en centavos)');
 eq(C(L.B),B,'Saldo cuenta USD (recálculo en centavos)');
 eq(C(L.liq),A+Math.round(B*60),'Fondos disponibles = DOP + USD × tasa vigente');
 eq(C(L.ending),C(L.liq)-(L.future?C(999):0),'Cierre del período = fondos de hoy menos lo programado dentro del mes (999.00), sin duplicar ni omitir');
 eq(C(L.income),C(2500.35)+300*C(0.10)+Math.round(C(20.20)*58),'Ingresos del mes: USD con la tasa de SU operación (58), no la vigente');
 eq(C(L.expense),C(1234.56)+C(0.07)+C(0.01)+C(0.02)+C(1.5)+Math.round(C(5.15)*58)+(L.future?C(999):0),'Egresos del mes (incluye lo programado dentro del mes): gastos + impuestos + comisiones + costo de transferencia');

 /* ---------- 2. Tasa de cambio: cambiar la vigente no altera operaciones pasadas ---------- */
 const R=await p.evaluate(()=>{const T=window.__T,d=T.dbg(),ym=T.fn.today().slice(0,7);d.settings.fx=65;T.inv();const mt=T.fn.monthlyTotals(+ym.slice(0,4),+ym.slice(5));return {income:mt.income,expense:mt.expense,liq:T.liq(),B:T.bal('B')}});
 eq(C(R.income),C(L.income),'Cambiar la tasa vigente NO altera ingresos históricos');
 eq(C(R.expense),C(L.expense),'Cambiar la tasa vigente NO altera egresos históricos');
 eq(C(R.B),C(L.B),'El saldo en USD no depende de la tasa (DOP y USD independientes)');
 eq(C(R.liq),A+Math.round(B*65),'Solo los fondos totales se revalúan con la tasa vigente');
 await p.evaluate(()=>{window.__T.dbg().settings.fx=60;window.__T.inv()});

 /* ---------- 3. Movimiento: editar conserva versión anterior y nueva; sin duplicar el libro ---------- */
 const E=await p.evaluate(()=>{
  const T=window.__T,d=T.dbg(),t=d.transactions.find(x=>x.id==='t2'),n0=d.transactions.length,antes=T.bal('A');
  T.stx({...t,amount:1000,flowMode:'spend',paymentSource:'account'},'t2');T.inv();
  const r=T.rev().filter(x=>x.transactionId==='t2');
  return {n0,n1:T.dbg().transactions.length,antes,despues:T.bal('A'),revs:r.length,before:r[0]?.before.amount,after:r[0]?.after.amount,at:r[0]?.at,op:r[0]?.operacion};
 });
 eq(E.n1,E.n0,'Editar no duplica el movimiento');
 eq(C(E.despues)-C(E.antes),C(1234.56)-C(1000),'El saldo se recalcula exactamente con la diferencia');
 eq(E.revs,1,'Existe una revisión del movimiento editado');
 eq(E.before,1234.56,'Revisión: valor anterior conservado');eq(E.after,1000,'Revisión: valor nuevo');
 ok(/^\d{4}-\d{2}-\d{2}T/.test(E.at||''),'Revisión con fecha y hora UTC');eq(E.op,'modificación','Revisión con tipo de operación');

 /* El historial no se trunca: 450 ediciones consecutivas conservan 450 revisiones */
 const H=await p.evaluate(()=>{const T=window.__T;const t=()=>T.dbg().transactions.find(x=>x.id==='t1');
  for(let i=0;i<450;i++)T.stx({...t(),amount:2500.35+i/100,flowMode:'income'},'t1');
  return {revs:T.rev().filter(x=>x.transactionId==='t1').length,tx:T.dbg().transactions.filter(x=>x.id==='t1').length}});
 eq(H.revs,450,'Historial sin tope: 450 ediciones = 450 revisiones');eq(H.tx,1,'Sin duplicidades en el libro tras 450 ediciones');

 /* ---------- 4. Cuenta: editar el saldo inicial conserva el valor anterior (formulario real) ---------- */
 const F=await p.evaluate(()=>{
  const T=window.__T,d=T.dbg(),a=d.accounts.find(x=>x.id==='A'),before=T.bal('A');
  const f=document.createElement('form');f.id='accountForm';f.dataset.id='A';
  const fields={name:a.name,bankId:a.bankId,kind:a.kind,currency:a.currency,opening:'1500.10',opened:a.opened,last4:'',annualRate:'0',acquiredOn:''};
  for(const [k,v] of Object.entries(fields)){const i=document.createElement('input');i.name=k;i.value=v;f.appendChild(i)}
  document.body.appendChild(f);f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));f.remove();
  const log=T.aud().filter(x=>x.entidad==='cuenta'&&x.idRegistro==='A');
  return {before,after:T.bal('A'),log:log.map(x=>({a:x.antes,d:x.despues,en:x.en,u:x.usuario,acc:x.accion}))};
 });
 eq(C(F.after)-C(F.before),C(500),'Subir el saldo inicial 500 mueve el saldo exactamente 500.00');
 ok(F.log.length===1&&F.log[0].a.opening===1000.10&&F.log[0].d.opening===1500.10,'Auditoría de cuenta: saldo inicial anterior y nuevo '+JSON.stringify(F.log));
 ok(/^\d{4}-\d{2}-\d{2}T/.test(F.log[0].en),'Auditoría con fecha y hora UTC');

 /* ---------- 5. Tasa de cambio editada por el formulario real queda auditada ---------- */
 const X=await p.evaluate(()=>{
  const T=window.__T;const f=document.createElement('form');f.id='settingsForm';
  for(const [k,v] of Object.entries({fx:'61.25',transferTaxPct:'0.15',transferFeeDOP:'0',transferFeeUSD:'0'})){const i=document.createElement('input');i.name=k;i.value=v;f.appendChild(i)}
  document.body.appendChild(f);f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));f.remove();
  return {fx:T.dbg().settings.fx,log:T.aud().filter(x=>x.entidad==='configuración'&&x.idRegistro==='tasa de cambio').map(x=>({a:x.antes.fx,d:x.despues.fx}))};
 });
 eq(X.fx,61.25,'Tasa vigente actualizada');ok(X.log.length===1&&X.log[0].a===60&&X.log[0].d===61.25,'Auditoría de tasa: anterior 60 → nueva 61.25 '+JSON.stringify(X.log));
 await p.evaluate(()=>{window.__T.dbg().settings.fx=60;window.__T.inv()});

 /* ---------- 6. Límites: versiones con vigencia, sin sobrescribir las anteriores ---------- */
 const V=await p.evaluate(()=>{const T=window.__T,y=T.fn.today().slice(0,4);
  T.ruleAdd('tarjeta.limiteDOP','C1',80000,y+'-01-01');T.ruleAdd('tarjeta.limiteDOP','C1',120000,y+'-06-01');
  return {viejo:T.ruleAt('tarjeta.limiteDOP','C1',y+'-03-15'),nuevo:T.ruleAt('tarjeta.limiteDOP','C1',y+'-07-01'),total:T.rules().filter(r=>r.clave==='tarjeta.limiteDOP'&&r.sujeto==='C1').length}});
 eq(V.viejo,80000,'Límite vigente en fecha anterior = versión anterior');eq(V.nuevo,120000,'Límite vigente posterior = versión nueva');eq(V.total,2,'Ambas versiones del límite conservadas');

 /* ---------- 7. Eliminación definitiva: queda traza con el registro completo ---------- */
 const D=await p.evaluate(()=>{const T=window.__T,d=T.dbg();const t=d.transactions.find(x=>x.id==='t6');const copia=JSON.parse(JSON.stringify(t));
  const btn=document.createElement('button');btn.dataset.act='v54ConfirmPermanent';btn.dataset.id='t6';btn.hidden=true;document.body.appendChild(btn);
  const c=window.confirm;window.confirm=()=>true;btn.click();window.confirm=c;btn.remove();
  const log=T.aud().filter(x=>x.entidad==='movimiento'&&x.idRegistro==='t6');
  return {existe:!!T.dbg().transactions.find(x=>x.id==='t6'),log:log.length,antes:log[0]?.antes?.amount,accion:log[0]?.accion,orig:copia.amount}});
 ok(!D.existe,'Movimiento eliminado del libro');eq(D.log,1,'Eliminación auditada');eq(D.antes,D.orig,'Auditoría conserva el importe eliminado');
 ok(errs.length===0,'Sin errores JS: '+errs.join('|'));
 await b.close();
 console.log('OK certificacion-financiera ('+(process.env.ARRANQUE_BROWSER||'chromium')+') — '+n+' comprobaciones');
})().catch(e=>{console.error(e);process.exit(1)});
