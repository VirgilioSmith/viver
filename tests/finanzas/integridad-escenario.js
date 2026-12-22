'use strict';
/* Escenario financiero controlado (datos simulados, fecha fija 2-dic-2026): resultados esperados calculados a mano, sin las funciones auditadas.
   Saldo inicial 100.000 · ingreso 50.000 · gasto 10.000 · compra con tarjeta 15.000 · pago de tarjeta 5.000 · transferencia propia 20.000 ·
   préstamo recibido 30.000 (efectivo + deuda) · capital 3.000 · intereses 1.000 · devolución a tarjeta 2.000.
   Esperado: ingresos 50.000 · egresos netos 24.000 · resultado 26.000 · líquido 161.000 · tarjeta 8.000 · préstamo 27.000 · pasivos 35.000 · patrimonio 126.000.
   Además: propiedades (idempotencia del orden, transferencia neutra, crear+revertir, reconstrucción histórica). Uso: node tests/finanzas/integridad-escenario.js (CRUZ_BROWSER=webkit) */
const {chromium,webkit}=require('playwright');const open=require('../harness.js');
process.env.EXTRA_T="x:{fx,v134WealthSnapshot,getAccountBalance,cardStatus,monthlyTotals,v99Invalidate,loanAccounting,loanStatus,v99DebtMonth,v290BudgetSnapshot,vsSnap,uuid,today}";
const CLOCK=async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})};
let n=0;const fails=[];const eq=(a,e,m)=>{n++;if(Math.abs(a-e)>.005)fails.push(`${m}: motor ${a} ≠ esperado ${e}`)};const ok=(c,m)=>{n++;if(!c)fails.push(m)};
const D='2026-12-01';
const SETUP=()=>{const db=window.__T.dbg();const x=window.__T.x;
 db.accounts.length=0;db.cards.length=0;db.loans.length=0;db.transactions.length=0;db.recurring.length=0;db.personalLoans.length=0;db.certificates.length=0;db.budgets.length=0;
 db.accounts.push({id:'A',name:'Cuenta A',bank:'Banco X',currency:'DOP',kind:'checking',opening:100000,opened:'2026-01-01'},{id:'B',name:'Cuenta B',bank:'Banco X',currency:'DOP',kind:'savings',opening:0,opened:'2026-01-01'});
 db.cards.push({id:'C',name:'Tarjeta C',bank:'Banco X',limitDOP:100000,limitUSD:0,openingDOP:0,openingUSD:0,cutDay:25,dueDay:10,minPct:5,opened:'2026-01-01'});
 db.loans.push({id:'L',name:'Préstamo L',bank:'Banco X',currency:'DOP',principal:30000,rate:0,months:10,startDate:'2026-12-01',opened:'2026-12-01',accountId:'A'});
 const T=(o)=>db.transactions.push({id:x.uuid(),created:'2026-12-01T12:00:00Z',date:'2026-12-01',currency:'DOP',note:'esc',...o});
 T({type:'income',accountId:'A',amount:50000,category:'Salario y nómina'});
 T({type:'expense',accountId:'A',amount:10000,category:'Alimentación'});
 T({type:'card_charge',cardId:'C',amount:15000,category:'Alimentación'});
 T({type:'card_payment',cardId:'C',accountId:'A',amount:5000,sourceAmount:5000});
 T({type:'transfer',accountId:'A',toAccountId:'B',amount:20000,targetAmount:20000});
 T({type:'adjustment',accountId:'A',amount:30000,category:'Préstamo recibido',note:'Desembolso préstamo L'});
 T({type:'loan_payment',loanId:'L',accountId:'A',amount:4000,sourceAmount:4000,principal:3000,interest:1000,insurance:0,fee:0,paymentKind:'regular',category:'Deudas e intereses'});
 T({type:'card_refund',cardId:'C',amount:2000,category:'Alimentación'});
 x.v99Invalidate();};
const READ=()=>{const x=window.__T.x,db=window.__T.dbg(),today=x.today();const mt=x.monthlyTotals(2026,12),w=x.v134WealthSnapshot(today),st=x.cardStatus(db.cards[0],'DOP'),ln=x.loanAccounting(db.loans[0]);
 return {mt:{income:mt.income,expense:mt.expense,net:mt.net,interest:mt.interest},w:{assets:w.assets,liabilities:w.liabilities,net:w.net,liquid:w.liquid,cards:w.cards,loans:w.loans},card:{debt:st.debt,available:st.available},loan:ln.balance,
  A:x.getAccountBalance(db.accounts[0]),B:x.getAccountBalance(db.accounts[1]),snap:x.vsSnap()}};
(async()=>{const b=await (process.env.CRUZ_BROWSER==='webkit'?webkit:chromium).launch();
 try{delete process.env.TOUCH;process.env.THEME='light';
  const {p}=await open(b,1440,900,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.evaluate(SETUP);const r=await p.evaluate(READ);
  eq(r.mt.income,50000,'ingresos');eq(r.mt.expense,24000,'egresos netos (gasto 10.000 + compra 15.000 − devolución 2.000 + intereses 1.000)');eq(r.mt.net,26000,'resultado financiero');
  eq(r.A,100000+50000-10000-5000-20000+30000-4000,'saldo cuenta A (=141.000)');eq(r.B,20000,'saldo cuenta B (transferencia propia)');
  eq(r.w.liquid,161000,'activos líquidos consolidados');eq(r.card.debt,8000,'deuda de tarjeta');eq(r.loan,27000,'capital pendiente del préstamo');
  eq(r.w.cards,8000,'patrimonio: tarjetas');eq(r.w.loans,27000,'patrimonio: préstamos');eq(r.w.liabilities,35000,'pasivos totales');eq(r.w.net,126000,'patrimonio neto');eq(r.w.assets-r.w.liabilities,r.w.net,'identidad activos − pasivos');
  eq(r.card.available,100000-8000,'crédito disponible = límite − utilizado');
  /* invariantes: transferencia interna, desembolso, capital y pago de tarjeta no alteran el resultado */
  for(const [label,add,dIncome,dExpense,dNet,dLiq] of [
   ['transferencia interna sin costo',{type:'transfer',accountId:'A',toAccountId:'B',amount:7777,targetAmount:7777},0,0,0,0],
   ['pago de tarjeta (efectivo ↓ y deuda ↓, sin gasto)',{type:'card_payment',cardId:'C',accountId:'A',amount:1234,sourceAmount:1234},0,0,0,-1234],
   ['pago de capital de préstamo (sin gasto)',{type:'loan_payment',loanId:'L',accountId:'A',amount:500,sourceAmount:500,principal:500,interest:0,insurance:0,fee:0,paymentKind:'extra'},0,0,0,-500]]){
   await p.evaluate(SETUP);const a=await p.evaluate(READ);
   await p.evaluate(o=>{const x=window.__T.x,db=window.__T.dbg();db.transactions.push({id:x.uuid(),created:'2026-12-01T13:00:00Z',date:'2026-12-01',currency:'DOP',note:'inv',...o});x.v99Invalidate()},add);const c=await p.evaluate(READ);
   eq(c.mt.income-a.mt.income,dIncome,`${label}: ingresos`);eq(c.mt.expense-a.mt.expense,dExpense,`${label}: egresos`);eq(c.mt.net-a.mt.net,dNet,`${label}: resultado`);eq(c.w.liquid-a.w.liquid,dLiq,`${label}: líquido`);
   eq(c.w.net-a.w.net,0,`${label}: el patrimonio no cambia (se mueve igual activo y pasivo)`)}
  /* idempotencia de orden: invertir el orden de los movimientos no cambia nada */
  await p.evaluate(SETUP);const base=await p.evaluate(READ);
  await p.evaluate(()=>{const db=window.__T.dbg();db.transactions.reverse();window.__T.x.v99Invalidate()});const rev=await p.evaluate(READ);
  for(const k of ['A','B','loan'])eq(rev[k],base[k],`orden invertido: ${k}`);eq(rev.w.net,base.w.net,'orden invertido: patrimonio');eq(rev.mt.net,base.mt.net,'orden invertido: resultado');eq(rev.card.debt,base.card.debt,'orden invertido: tarjeta');
  /* crear y revertir: añadir y quitar un gasto restaura el estado */
  await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();db.transactions.push({id:'tmp',created:'2026-12-01T14:00:00Z',date:'2026-12-01',currency:'DOP',note:'tmp',type:'expense',accountId:'A',amount:333.33,category:'Alimentación'});x.v99Invalidate()});
  const mid=await p.evaluate(READ);eq(mid.A,base.A-333.33,'gasto de prueba: baja el saldo exactamente');
  await p.evaluate(()=>{const db=window.__T.dbg();db.transactions.splice(db.transactions.findIndex(t=>t.id==='tmp'),1);window.__T.x.v99Invalidate()});const back=await p.evaluate(READ);
  eq(back.A,base.A,'crear + revertir restaura saldo');eq(back.w.net,base.w.net,'crear + revertir restaura patrimonio');eq(back.mt.expense,base.mt.expense,'crear + revertir restaura egresos');
  /* reconstrucción histórica: saldo a cada fecha = apertura + movimientos hasta esa fecha */
  {const h=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();return {a:x.getAccountBalance(db.accounts[0],'2026-11-30'),b:x.getAccountBalance(db.accounts[0],'2026-12-01'),c:x.getAccountBalance(db.accounts[0],'2026-12-31'),w0:x.v134WealthSnapshot('2026-11-30').net,w1:x.v134WealthSnapshot('2026-12-01').net}});
   eq(h.a,100000,'histórico: saldo al 30-nov = saldo inicial');eq(h.b,141000,'histórico: saldo al 1-dic');eq(h.c,141000,'histórico: saldo al 31-dic (sin movimientos posteriores)');eq(h.w0,100000,'histórico: patrimonio al 30-nov');eq(h.w1,126000,'histórico: patrimonio al 1-dic')}
  /* centavos: 1.000 gastos de 0,01 suman exactamente 10,00 y 3 × 33,33 + residuo conserva el total */
  await p.evaluate(SETUP);
  await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();for(let i=0;i<1000;i++)db.transactions.push({id:x.uuid(),created:'2026-12-01T15:00:00Z',date:'2026-12-01',currency:'DOP',note:'c',type:'expense',accountId:'B',amount:.01,category:'Alimentación'});x.v99Invalidate()});
  const cts=await p.evaluate(READ);eq(cts.B,20000-10,'1.000 × RD$0,01 = RD$10,00 exactos en el saldo');eq(cts.mt.expense,24010,'1.000 × RD$0,01 = RD$10,00 exactos en egresos');
  /* multimoneda: nunca se suman divisas sin convertir; una transferencia DOP→USD sin costo conserva el patrimonio, con comisión baja exactamente la comisión */
  {await p.evaluate(SETUP);const r0=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();db.settings.fx=60;db.accounts.push({id:'U',name:'Cuenta USD',bank:'Banco X',currency:'USD',kind:'savings',opening:1000,opened:'2026-01-01'});x.v99Invalidate();
    const w=x.v134WealthSnapshot(x.today());return {liquid:w.liquid,net:w.net,U:x.getAccountBalance(db.accounts[2]),fx:x.fx(1,'USD')}});
   eq(r0.fx,60,'tasa de cambio aplicada');eq(r0.U,1000,'saldo USD conserva su divisa original');eq(r0.liquid,161000+1000*60,'líquido = DOP + USD × tasa (no se suman importes de distinta moneda)');
   const r1=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();db.transactions.push({id:'fx1',created:'2026-12-01T16:00:00Z',date:'2026-12-01',currency:'DOP',note:'cambio',type:'transfer',accountId:'A',toAccountId:'U',amount:6000,targetAmount:100});x.v99Invalidate();
    const w=x.v134WealthSnapshot(x.today());return {net:w.net,A:x.getAccountBalance(db.accounts[0]),U:x.getAccountBalance(db.accounts[2]),exp:x.monthlyTotals(2026,12).expense}});
   eq(r1.A,141000-6000,'transferencia a USD: sale el importe en DOP');eq(r1.U,1100,'transferencia a USD: entra el importe destino en USD');eq(r1.net,126000+60000,'patrimonio no cambia por convertir a la tasa vigente');eq(r1.exp,24000,'convertir moneda no es un gasto')
   const r2=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();db.transactions.push({id:'fx2',created:'2026-12-01T17:00:00Z',date:'2026-12-01',currency:'DOP',note:'cambio con comisión',type:'transfer',accountId:'A',toAccountId:'U',amount:6000,targetAmount:100,transferFee:150});x.v99Invalidate();
    const w=x.v134WealthSnapshot(x.today());return {net:w.net,exp:x.monthlyTotals(2026,12).expense}});
   eq(r2.net,126000+60000-150,'comisión de transferencia: el patrimonio baja exactamente la comisión');eq(r2.exp,24150,'comisión de transferencia: se reconoce como gasto una sola vez')}
  /* capacidad de endeudamiento: obligaciones del período ÷ ingreso (sin tope en 100 %), coherente consigo misma y con sus componentes */
  {await p.evaluate(SETUP);
   const r=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();db.transactions.push({id:'inov',created:'2026-11-10T12:00:00Z',date:'2026-11-10',currency:'DOP',note:'esc',type:'income',accountId:'A',amount:50000,category:'Salario y nómina'});x.v99Invalidate();const dm=x.v99DebtMonth('2026-11');
    db.recurring.push({id:'RC',name:'Obligación fija de prueba',amount:200000,currency:'DOP',frequency:'monthly',nextDue:'2026-11-05',active:true,accountId:'A',category:'Servicios'});x.v99Invalidate();
    const hi=x.v99DebtMonth('2026-11');const cur=x.v99DebtMonth('2026-12');
    return {dm:{monthly:dm.monthly,income:dm.income,ratio:dm.ratio,balance:dm.balance,risk:dm.risk,sum:dm.a.loans+dm.a.recurring+dm.a.cards+dm.a.personal},hi:{monthly:hi.monthly,income:hi.income,ratio:hi.ratio,balance:hi.balance,risk:hi.risk},
     cur:{ratio:cur.ratio,monthly:cur.monthly,income:cur.income,balance:cur.balance,basis:cur.basis}}});
   eq(r.dm.monthly,r.dm.sum,'capacidad: obligaciones del mes = préstamos + recurrentes + tarjetas + personas');
   if(r.dm.income>0){eq(r.dm.ratio,Math.round(r.dm.monthly/r.dm.income*10000)/100,'capacidad: razón = obligaciones ÷ ingreso × 100');eq(r.dm.balance,Math.round((r.dm.income-r.dm.monthly)*100)/100,'capacidad: saldo = ingreso − obligaciones')}else ok(r.dm.ratio===null,'capacidad: sin ingreso la razón es nula, no un porcentaje inventado');
   if(r.hi.income>0){ok(r.hi.ratio>100,'capacidad: una obligación mayor que el ingreso supera 100 % (sin tope): '+r.hi.ratio);ok(r.hi.risk==='over','capacidad: riesgo «over» por encima del 100 %');eq(r.hi.ratio,Math.round(r.hi.monthly/r.hi.income*10000)/100,'capacidad (>100 %): razón exacta')}
   else ok(r.hi.ratio===null,'capacidad: sin ingreso → razón nula');
   ok(r.cur.basis==='remaining'||r.cur.basis===undefined,'capacidad del mes en curso usa la base dinámica declarada')}
  /* períodos: bisiesto, fin/inicio de mes y cambio de año sin que un movimiento caiga en dos períodos */
  {await p.evaluate(SETUP);
   const dates=['2027-12-31','2028-01-01','2028-01-31','2028-02-01','2028-02-28','2028-02-29','2028-03-01','2029-02-28','2029-03-01'];
   const r=await p.evaluate(ds=>{const x=window.__T.x,db=window.__T.dbg();db.transactions.length=0;ds.forEach((d,i)=>db.transactions.push({id:'p'+i,created:d+'T12:00:00Z',date:d,currency:'DOP',note:'p',type:'expense',accountId:'A',amount:100*(i+1),category:'Alimentación'}));x.v99Invalidate();
    const per={};for(const [y,m] of [[2027,12],[2028,1],[2028,2],[2028,3],[2029,2],[2029,3]])per[y+'-'+m]=x.monthlyTotals(y,m).expense;return per},dates);
   eq(r['2027-12'],100,'31-dic-2027 solo en diciembre');eq(r['2028-1'],200+300,'1-ene y 31-ene-2028 solo en enero');eq(r['2028-2'],400+500+600,'1, 28 y 29-feb-2028 (bisiesto) solo en febrero');eq(r['2028-3'],700,'1-mar-2028 solo en marzo');
   eq(r['2029-2'],800,'28-feb-2029 (no bisiesto) en febrero');eq(r['2029-3'],900,'1-mar-2029 en marzo');
   eq(Object.values(r).reduce((a,v)=>a+v,0),4500,'Σ de períodos = Σ de movimientos (ninguno en dos períodos ni en ninguno)')}
  /* «hoy» local: 23:30 en Santo Domingo (UTC−4) sigue siendo el mismo día aunque en UTC ya sea el siguiente */
  {const q=await open(b,1440,900,async c=>{await c.clock.install({time:new Date('2026-12-02T23:30:00-04:00')})});const t1=await q.p.evaluate(()=>window.__T.x.today());ok(t1==='2026-12-02','hoy a las 23:30 locales = 2026-12-02 (obtuvo '+t1+')');
   await q.p.clock.setFixedTime(new Date('2026-12-03T00:05:00-04:00'));await q.p.waitForTimeout(1200);const t2=await q.p.evaluate(()=>window.__T.x.today());ok(t2==='2026-12-03','hoy a las 00:05 locales = 2026-12-03 (obtuvo '+t2+')')}
  ok(!errs.length,'sin errores de consola: '+errs.join('|'))
 }finally{await b.close()}
 if(fails.length){console.log('FALLAN',fails.length,'de',n);fails.forEach(f=>console.log(' ✕',f));process.exit(1)}console.log(`OK: Escenario controlado e invariantes — ${n} comprobaciones`)})().catch(e=>{console.error(e);process.exit(1)});
