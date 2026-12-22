/* Certificación fase 2 y 3: tarjetas, préstamos, certificados y patrimonio. Recálculo INDEPENDIENTE en centavos enteros (fuera de la app)
   contra cardStatus, loanAccounting/loanStatus, certProjection, totalCardDebt/totalLoanDebt/totalCertificates e historicalPosition.
   Datos simulados. Chromium o WebKit (ARRANQUE_BROWSER). Uso: node tests/finanzas/certificacion-productos.js */
const assert=require('assert');const {chromium,webkit}=require('playwright');
process.env.EXTRA_T="cst:(c,k)=>cardStatus(c,k),ls:l=>loanStatus(l),la:l=>loanAccounting(l),cp:c=>certProjection(c),cc:c=>certificateCapital(c),tl:()=>totalLoanDebt(),tcd:()=>totalCardDebt(),tcc:()=>totalCardCredit(),tcert:()=>totalCertificates(),hp:d=>historicalPosition(d),liq:()=>totalLiquid(),add:d=>addDays(today(),d)";
const open=require('../harness.js');
const C=x=>Math.round(x*100);let n=0;
const ok=(c,m)=>{assert.ok(c,m);n++};const eq=(a,b,m)=>{assert.strictEqual(a,b,m+' · obtenido '+a+' esperado '+b);n++};
(async()=>{
 const engine=process.env.ARRANQUE_BROWSER==='webkit'?webkit:chromium;
 const b=await engine.launch();const {p}=await open(b,1440,900);const errs=[];p.on('pageerror',e=>errs.push(e.message));
 const R=await p.evaluate(()=>{
  const T=window.__T,d=T.dbg(),td=T.fn.today(),ad=T.add,bk=d.banks[0].id;
  d.accounts=[{id:'A',name:'A',bankId:bk,kind:'checking',currency:'DOP',opening:100000,opened:ad(-200)}];
  d.cards=[{id:'X',name:'X',bankId:bk,limitDOP:100000,limitUSD:2000,cutDay:15,dueDay:5,openingDOP:5000,opened:ad(-150),last4:'1111'},
           {id:'Y',name:'Y',bankId:bk,limitDOP:50000,limitUSD:1000,cutDay:20,dueDay:10,opened:ad(-150),last4:'2222'}];
  d.loans=[{id:'L',name:'L',bankId:bk,currency:'DOP',principal:120000,rate:12,months:12,firstDue:ad(40),originationDate:ad(-20)},
           {id:'M',name:'M',bankId:bk,currency:'USD',principal:1000,rate:10,months:10,firstDue:ad(40),originationDate:ad(-20)}];
  d.certificates=[{id:'C',name:'C',bankId:bk,currency:'DOP',principal:50000,rate:9,startDate:ad(-60),maturityDate:ad(300),taxPct:10,capitalMode:'already',payoutFrequency:'maturity'},
                  {id:'D',name:'D',bankId:bk,currency:'USD',principal:1000,rate:4,startDate:ad(-100),maturityDate:ad(265),taxPct:10,capitalMode:'already',payoutFrequency:'maturity'}];
  d.personalLoans=[];d.recurring=[];d.budgets=[];d.settings.fx=60;
  const tx=(id,type,o)=>({id,type,date:ad(-30),created:ad(-30)+'T12:00:00Z',currency:'DOP',amount:0,...o});
  d.transactions=[
   tx('c1','card_charge',{cardId:'X',amount:12000.5,category:'Otros gastos'}),tx('c2','card_advance',{cardId:'X',amount:3000}),
   tx('c3','card_charge',{cardId:'X',currency:'USD',amount:100.25,fxRateSnapshot:58,category:'Otros gastos'}),
   tx('c4','card_payment',{cardId:'X',accountId:'A',amount:4000,date:ad(-10)}),tx('c5','card_refund',{cardId:'X',amount:500,date:ad(-9)}),
   tx('c6','card_payment',{cardId:'X',currency:'USD',amount:40,date:ad(-8)}),
   tx('c7','card_charge',{cardId:'Y',currency:'USD',amount:80,fxRateSnapshot:58,category:'Otros gastos'}),
   tx('c8','card_payment',{cardId:'Y',currency:'USD',amount:130.5,date:ad(-8)}),
   tx('l1','loan_payment',{loanId:'L',accountId:'A',amount:5000,principal:4000,interest:900,insurance:100,paymentKind:'extra',date:ad(-5)}),
   tx('l2','loan_payment',{loanId:'M',currency:'USD',amount:110,principal:100.5,interest:9.5,paymentKind:'extra',date:ad(-5)}),
   tx('r1','certificate_redemption',{certificateId:'C',accountId:'A',amount:10000,date:ad(-20)})];
  T.inv();const D=T.dbg(),X=D.cards[0],Y=D.cards[1];
  const sl=k=>({debt:k.debt,credit:k.credit,available:k.available,util:k.util,balance:k.balance});
  return {ad:[ad(-31),ad(-25),ad(-5)],td,
   XD:sl(T.cst(X,'DOP')),XU:sl(T.cst(X,'USD')),YU:sl(T.cst(Y,'USD')),YD:sl(T.cst(Y,'DOP')),
   tcd:T.tcd(),tcc:T.tcc(),
   LB:T.ls(D.loans[0]),LA:T.la(D.loans[0]),MB:T.ls(D.loans[1]),tl:T.tl(),
   CP:T.cp(D.certificates[0]),DP:T.cp(D.certificates[1]),cc:T.cc(D.certificates[0]),tcert:T.tcert(),
   liq:T.liq(),hp:T.hp(td),hpPast:T.hp(ad(-31)),hpMid:T.hp(ad(-25)),
   ...(()=>{D.settings.fx=75;T.inv();return {hpPast75:T.hp(ad(-31)),hpMid75:T.hp(ad(-25)),hpNow75:T.hp(td)}})()};
 });

 /* ---------- FASE 2 · Tarjetas ---------- */
 const xd=C(5000)+C(12000.5)+C(3000)-C(4000)-C(500);                 // apertura + cargos + avance − pago − devolución
 eq(C(R.XD.debt),xd,'Tarjeta X DOP: deuda = apertura + consumos + avance de efectivo − pago − devolución');
 eq(C(R.XD.available),C(100000)-xd,'Tarjeta X DOP: disponible = límite − deuda');
 ok(Math.abs(R.XD.util-xd/C(100000)*100)<1e-6,'Tarjeta X DOP: utilización = deuda ÷ límite');
 eq(C(R.XU.debt),C(100.25)-C(40),'Tarjeta X USD: deuda con pago parcial');
 eq(C(R.XU.available),C(2000)-(C(100.25)-C(40)),'Tarjeta X USD: disponible = límite − deuda');
 eq(R.YU.debt,0,'Tarjeta Y USD: el sobrepago no genera deuda');
 eq(C(R.YU.credit),C(130.5)-C(80),'Tarjeta Y USD: saldo a favor = pagado − consumido');
 eq(C(R.YU.available),C(1000)+C(50.5),'Tarjeta Y USD: el saldo a favor suma al disponible');
 eq(R.YD.debt,0,'Tarjeta Y DOP: sin movimientos, sin deuda');
 eq(C(R.tcd),xd+C(60.25)*60,'Deuda total de tarjetas = DOP + USD × tasa vigente (el saldo a favor no la reduce)');
 eq(C(R.tcc),C(50.5)*60,'Saldo a favor total de tarjetas = USD × tasa vigente');

 /* ---------- FASE 2 · Préstamos ---------- */
 eq(C(R.LB.balance),C(120000)-C(4000),'Préstamo L: saldo = capital − capital abonado');
 eq(C(R.LA.paidPrincipal),C(4000),'Préstamo L: capital pagado');eq(C(R.LA.interest),C(900),'Préstamo L: intereses registrados');eq(C(R.LA.insurance),C(100),'Préstamo L: seguro registrado');
 const r=0.12/12,cuota=Math.round(120000*r/(1-Math.pow(1+r,-12))*100);
 eq(C(R.LB.installment),cuota,'Préstamo L: cuota francesa P·r/(1−(1+r)^−n)');
 eq(C(R.MB.balance),C(1000)-C(100.5),'Préstamo M (USD): saldo = capital − capital abonado');
 eq(C(R.tl),C(120000-4000)+C(899.5)*60,'Deuda total de préstamos = DOP + USD × tasa vigente');

 /* ---------- FASE 2 · Certificados ---------- */
 const capDias=C(50000)/100*40+C(40000)/100*320;                       // 50,000 durante 40 días; 40,000 durante 320 días
 const g=Math.round(capDias*9/36500*100),t=Math.round(g*0.10);
 eq(C(R.cc),C(40000),'Certificado C: capital = principal − rescate');
 eq(C(R.CP.gross),g,'Certificado C: rendimiento bruto = capital·días × tasa ÷ 36,500');
 eq(C(R.CP.tax),t,'Certificado C: retención 10% del rendimiento');
 eq(C(R.CP.net),g-t,'Certificado C: rendimiento neto = bruto − retención');
 eq(C(R.DP.gross),Math.round(1000*365*4/36500*100),'Certificado D (USD): rendimiento bruto a 365 días');
 eq(C(R.tcert),C(40000)+C(1000)*60,'Capital total de certificados = DOP + USD × tasa vigente');

 /* ---------- FASE 3 · Patrimonio y variaciones ---------- */
 eq(C(R.hp.liquid),C(R.liq),'Patrimonio: fondos de la posición = fondos disponibles');
 eq(C(R.hp.debt),C(R.tcd)+C(R.tl),'Patrimonio: deuda de la posición = tarjetas + préstamos (incluye avances de efectivo)');
 eq(C(R.hp.cardCredit),C(R.tcc),'Patrimonio: saldo a favor de tarjetas coincide');
 eq(C(R.hp.net),C(R.liq)+C(R.tcert)+C(R.tcc)-C(R.tcd)-C(R.tl),'Patrimonio neto = fondos + certificados + saldo a favor − tarjetas − préstamos');
 /* punto histórico anterior a los consumos: solo apertura de tarjeta y capital de certificados */
 eq(C(R.hpPast.net),C(100000)+C(50000)+C(1000)*58-C(5000),'Patrimonio hace 31 días: fondos + certificados (USD a la tasa registrada en esa fecha, 58) − apertura de tarjeta');
 eq(C(R.hpPast.debt),C(5000),'Deuda hace 31 días: solo la apertura de la tarjeta');
 /* hace 25 días ya existen consumos y el avance: el avance debe reflejarse en la deuda histórica */
 eq(C(R.hpMid.debt),C(5000)+C(12000.5)+C(3000)+C(100.25)*58+C(80)*58,'Deuda hace 25 días: apertura + consumos + avance de efectivo + USD (el préstamo nace hace 20 días)');
 /* Histórico intacto: cambiar la tasa vigente (60 → 75) no reescribe el patrimonio de fechas pasadas; el presente sí se revalúa */
 eq(C(R.hpPast75.net),C(R.hpPast.net),'Cambiar la tasa de cambio no altera el patrimonio de hace 31 días');
 eq(C(R.hpMid75.net),C(R.hpMid.net),'Cambiar la tasa de cambio no altera el patrimonio de hace 25 días');
 ok(C(R.hpNow75.net)!==C(R.hp.net),'El patrimonio de hoy sí usa la tasa vigente');
 ok(errs.length===0,'Sin errores JS: '+errs.join('|'));
 await b.close();console.log('OK certificacion-productos ('+(process.env.ARRANQUE_BROWSER||'chromium')+') — '+n+' comprobaciones');
})().catch(e=>{console.error(e.message);process.exit(1)});
