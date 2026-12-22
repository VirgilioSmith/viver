'use strict';
/* Coherencia cruzada de cálculos (datos simulados, fecha fija 2-dic-2026).
   1) Oráculo independiente (solo con los movimientos crudos) vs. motor: saldos de cuentas, deuda y disponible de tarjetas, totales del mes,
      amortización del préstamo, posición patrimonial, presupuesto y suscripciones.
   2) Memoización vs. cálculo directo (sin caché obsoleta) tras mutaciones aleatorias reproducibles (semilla fija).
   3) La misma cifra en todas las vistas que la muestran (PC y móvil).
   Uso: node tests/finanzas/coherencia-cruzada.js   (CRUZ_BROWSER=webkit para WebKit; SEMILLA=n) */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('../harness.js');
process.env.EXTRA_T="snap:()=>JSON.parse(JSON.stringify(vIntelSnapshot())),x:{money,fx,monthStats,vsSnap,v134WealthSnapshot,getAccountBalance,v102AccountBalanceRaw,cardStatus,v102CardStatusRaw,monthlyTotals,v102MonthlyTotalsRaw,v99Invalidate,v290BudgetSnapshot,v80RecurringMonthly,loanAccounting,v49LoanPeriodInterest,personalBalance,today,rnd,uuid}";
const CLOCK=async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})};
let n=0;const fails=[];
const ok=(c,m)=>{n++;if(!c)fails.push(m)};
const near=(a,b,m,tol=.011)=>{n++;if(!(Math.abs(a-b)<=tol))fails.push(`${m} (motor ${a} vs oráculo ${b})`)};
const rnd=v=>Math.round((v+Number.EPSILON)*100)/100;
let seed=Number(process.env.SEMILLA||20261202);const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
const pick=a=>a[Math.floor(rand()*a.length)];
const fmt=v=>Math.round(v).toLocaleString('en-US');

/* Oráculo (solo movimientos crudos) ---------------------------------------------------------------------------------------------- */
function oracleAccount(a,txs,today){let bal=a.opened<=today?+a.opening||0:0;
 for(const t of txs){if(t.date>today)continue;const amt=+t.amount||0,src=+(t.sourceAmount||t.amount)||0,fee=(+t.paymentTax||0)+(+t.paymentFee||0);
  if((t.type==='income'||t.type==='bank_reward')&&t.accountId===a.id)bal+=amt;
  if(t.type==='expense'&&t.accountId===a.id)bal-=amt+fee;
  if(t.type==='adjustment'&&t.accountId===a.id)bal+=amt;
  if((t.type==='card_payment'||t.type==='loan_payment')&&t.accountId===a.id)bal-=src+fee;
  if(t.type==='transfer'){if(t.accountId===a.id)bal-=amt+(+t.transferFee||0);if(t.toAccountId===a.id)bal+=+(t.targetAmount||amt)}}
 return rnd(bal)}
function oracleCard(c,ccy,txs,today){const open=ccy==='USD'?+c.openingUSD||0:+c.openingDOP||0;let run=open>0?open:0;
 for(const t of txs){if(t.cardId!==c.id||(t.currency||'DOP')!==ccy||t.date>today)continue;
  if(t.type==='card_charge'||t.type==='card_advance')run+=+t.amount||0;
  if(t.type==='card_payment'||t.type==='card_refund'||t.type==='card_reward')run-=+t.amount||0;
  if(t.type==='adjustment'&&!t.accountId)run+=+t.amount||0}
 const limit=ccy==='USD'?+c.limitUSD||0:+c.limitDOP||0,debt=Math.max(0,rnd(run));
 return {debt,available:Math.max(0,rnd(limit-debt)),limit}}

(async()=>{const b=await (process.env.CRUZ_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  delete process.env.TOUCH;process.env.THEME='light';
  const {p,ctx}=await open(b,1440,900,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));
  const snap=()=>p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg(),today=x.today();
   const months=[];for(let m=1;m<=12;m++)months.push([2026,m]);months.push([2025,12],[2027,1]);
   return {today,fx:x.fx(1,'USD'),accounts:db.accounts.map(a=>({a,memo:x.getAccountBalance(a),raw:x.v102AccountBalanceRaw(a)})),
    cards:db.cards.map(c=>({c,res:['DOP','USD'].map(cc=>{const m=x.cardStatus(c,cc),r=x.v102CardStatusRaw(c,cc);return {cc,memo:{debt:m.debt,available:m.available,limit:m.limit,util:m.util,billed:m.billed,unbilled:m.unbilled,credit:m.credit,overdue:m.overdue,minimum:m.minimum,dueMap:m.dueMap},raw:{debt:r.debt,available:r.available}}})})),
    months:months.map(([y,m])=>{const a=x.monthlyTotals(y,m),r=x.v102MonthlyTotalsRaw(y,m);return {y,m,memo:{income:a.income,expense:a.expense,net:a.net,ibyS:Object.values(a.incomeBy||{}).reduce((s,v)=>s+v,0),ebyS:Object.values(a.expenseBy||{}).reduce((s,v)=>s+v,0)},raw:{income:r.income,expense:r.expense,net:r.net}}}),
    txs:db.transactions.map(t=>({...t}))}});
  const verify=(s,label)=>{
   for(const {a,memo,raw} of s.accounts){near(memo,raw,`${label}: caché de saldo = cálculo directo · ${a.name}`);near(memo,oracleAccount(a,s.txs,s.today),`${label}: saldo ${a.name} = apertura + movimientos`)}
   for(const {c,res} of s.cards)for(const r of res){const o=oracleCard(c,r.cc,s.txs,s.today);
    near(r.memo.debt,r.raw.debt,`${label}: caché de deuda = directo · ${c.name} ${r.cc}`);near(r.memo.debt,o.debt,`${label}: deuda ${c.name} ${r.cc} = apertura + cargos − pagos`);
    near(r.memo.available,o.available,`${label}: disponible ${c.name} ${r.cc} = límite − deuda`);
    {const dm=Object.entries(r.memo.dueMap||{}),sum=dm.reduce((a,[,v])=>a+v,0);near(sum,r.memo.billed,`${label}: Σ vencimientos = facturado · ${c.name} ${r.cc}`,.02);
     near(dm.filter(([d])=>d<s.today).reduce((a,[,v])=>a+v,0),r.memo.overdue,`${label}: vencido = Σ vencimientos pasados · ${c.name} ${r.cc}`,.02);
     near(r.memo.billed+r.memo.unbilled-r.memo.credit,r.memo.debt+(r.memo.credit>0&&r.memo.debt===0?0:0),`${label}: facturado + por facturar − saldo a favor = deuda · ${c.name} ${r.cc}`,.02);
     near(r.memo.minimum,Math.max(0,rnd(r.memo.billed*(+c.minPct||5)/100)),`${label}: pago mínimo = facturado × % mínimo · ${c.name} ${r.cc}`,.02)}
    if(o.limit)near(r.memo.util,100*o.debt/o.limit,`${label}: utilización ${c.name} ${r.cc}`,.011)}
   for(const m of s.months){near(m.memo.income,m.raw.income,`${label}: caché ingresos ${m.y}-${m.m}`);near(m.memo.expense,m.raw.expense,`${label}: caché egresos ${m.y}-${m.m}`);
    near(m.memo.net,rnd(m.memo.income-m.memo.expense),`${label}: neto = ingresos − egresos ${m.y}-${m.m}`);
    near(m.memo.ibyS,m.memo.income,`${label}: Σ ingresos por categoría = total ${m.y}-${m.m}`,.05);near(m.memo.ebyS,m.memo.expense,`${label}: Σ egresos por categoría = total ${m.y}-${m.m}`,.05)}};

  /* 1 · Datos de demostración */
  const s0=await snap();ok(s0.today==='2026-12-02','fecha fija del reloj');verify(s0,'demo');

  /* 2 · Patrimonio: componentes y total */
  const W=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();const w=x.v134WealthSnapshot(x.today());
   return {w,liquid:db.accounts.filter(a=>!a.archived).reduce((s,a)=>s+x.fx(x.getAccountBalance(a),a.currency),0),
    cards:db.cards.reduce((s,c)=>s+['DOP','USD'].reduce((t,cc)=>t+x.fx(x.cardStatus(c,cc).debt,cc),0),0),snapDebt:x.vsSnap().cardDebtDop,
    loan:db.loans.map(l=>({next_interest:x.v49LoanPeriodInterest(l,x.loanAccounting(l).balance,x.loanAccounting(l).next),principal:l.principal,rate:l.rate,months:l.months,acc:x.loanAccounting(l),pays:db.transactions.filter(t=>t.type==='loan_payment'&&t.loanId===l.id)}))}});
  near(W.w.liquid,rnd(W.liquid),'patrimonio: líquido = Σ saldos de cuentas (en RD$)');near(W.w.cards,rnd(W.cards),'patrimonio: tarjetas = Σ deuda de tarjetas (RD$)');near(W.snapDebt,W.w.cards,'Intelligence y patrimonio usan la misma deuda de tarjetas');
  near(W.w.assets,rnd(W.w.liquid+W.w.certificates+W.w.receivable),'activos = líquido + certificados + por cobrar');
  near(W.w.liabilities,rnd(W.w.cards+W.w.loans+W.w.payable),'pasivos = tarjetas + préstamos + por pagar');near(W.w.net,rnd(W.w.assets-W.w.liabilities),'patrimonio neto = activos − pasivos');
  for(const L of W.loan){const r=L.rate/1200;const pmt=r?L.principal*r/(1-Math.pow(1+r,-L.months)):L.principal/L.months;let bal=L.principal;
   const rows=L.acc.rows;ok(rows.length===L.pays.length,'préstamo: una fila de amortización por cuota registrada');
   for(const row of rows){near(row.payment,rnd(row.principal+row.interest+row.insurance+row.fee+row.extra),`préstamo: cuota período ${row.period} = capital + interés + seguro + cargos`,.02);bal=rnd(bal-row.principal);near(row.balance,bal,`préstamo: saldo tras período ${row.period} = saldo anterior − capital`,.05)}
   near(L.next_interest,rnd(L.acc.balance*r),'préstamo: interés estimado de la próxima cuota = saldo × tasa/12',.02);
   near(L.acc.balance,rnd(L.principal-L.pays.reduce((s,t)=>s+(+t.principal||0),0)),'préstamo: saldo = principal − Σ capital pagado',.02);
   near(rows[0].payment,rnd(pmt),'préstamo: cuota = fórmula francesa',.02);near(L.acc.paidPrincipal+L.acc.balance,L.principal,'préstamo: capital pagado + saldo = principal',.02)}

  /* 3 · Presupuesto y suscripciones */
  const B=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();const b=x.v290BudgetSnapshot();return {b,rec:x.v80RecurringMonthly(),recs:db.recurring.filter(r=>r.active!==false).map(r=>({amount:r.amount,currency:r.currency,frequency:r.frequency})),fx:x.fx(1,'USD')}});
  near(B.b.percent,B.b.allocated?Math.min(999,Math.round(B.b.spent/B.b.allocated*100)):0,'presupuesto: % = gastado / asignado',1);near(B.b.remaining,rnd(B.b.allocated-B.b.spent),'presupuesto: restante = asignado − gastado',.02);
  const mult={monthly:1,weekly:52/12,biweekly:26/12,quarterly:1/3,yearly:1/12,annual:1/12,semiannual:1/6};
  const recSum=rnd(B.recs.reduce((s,r)=>s+r.amount*(r.currency==='USD'?B.fx:1)*(mult[r.frequency]??1),0));near(B.rec,recSum,'suscripciones: total mensual = Σ importes normalizados a mes',.5);

  /* 3b · Identidades de presupuesto y cierre de mes */
  {const R=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg(),b=x.v290BudgetSnapshot(),mt=x.monthlyTotals(2026,12);
    const endBal=db.accounts.filter(a=>!a.archived).reduce((s,a)=>s+x.fx(x.getAccountBalance(a,'2026-12-31'),a.currency),0);
    const cardsDop=db.cards.reduce((o,c)=>{for(const cc of ['DOP','USD']){const st=x.cardStatus(c,cc);o.limit+=x.fx(st.limit,cc);o.debt+=x.fx(st.debt,cc)}return o},{limit:0,debt:0});
    return {b,mt,endBal,cardsDop,cashNet:mt.cashIn-mt.cashOut,catSum:b.categories.reduce((s,c)=>s+(+c.spent||0),0)}});
   near(R.b.spent+R.b.uncovered,R.b.expense,'presupuesto: gastado + sin presupuesto = egresos del mes',.02);near(R.b.expense,R.mt.expense,'presupuesto: egresos = totales del mes (misma fuente)',.02);
   near(R.catSum,R.b.spent,'presupuesto: Σ gastado por categoría = gastado total',.02);
   near(R.mt.ending,rnd(R.endBal),'cierre de mes: saldo final = Σ saldos de cuentas al 31 (RD$)',.02);
   ok(R.cardsDop.limit>0&&R.cardsDop.debt<=R.cardsDop.limit,'tarjetas: deuda ≤ límite consolidado en el escenario')}

  /* 3c · Formato de dinero: reversible, sin «-0», sin NaN, con la divisa correcta */
  {const F=await p.evaluate(vals=>{const x=window.__T.x;return vals.map(v=>[v,x.money(v),x.money(v,'USD'),x.money(v,'DOP',2)])},[0,-0,0.004,-0.004,0.5,1.005,999.995,1234.5,-1234.5,1e6,123456789.12,-98765.43,0.1+0.2]);
   for(const [v,d,u,d2] of F){ok(!/NaN|undefined|Infinity/.test(d+u+d2),`dinero: ${v} sin NaN/undefined`);ok(!/-\s*RD\$\s*0(?![.,\d])|-0(?![.,\d])/.test(d),`dinero: ${v} no muestra «-0» (${d})`);
    const pr=t=>Number(t.replace(/[^0-9.\-]/g,''));const neg=/^[-−]/.test(d);near(Math.abs(pr(d)),Math.abs(Math.round(v)),`dinero: ${v} → ${d} redondea al entero más cercano`,1);near(Math.abs(pr(d2)),Math.abs(v),`dinero: ${v} → ${d2} conserva 2 decimales`,.0051);ok(/US\$|\$/.test(u),`dinero: ${v} en USD lleva su divisa (${u})`)}}

  /* 4 · Mutaciones aleatorias: ningún cálculo queda con caché obsoleta y los deltas son exactos */
  for(let round=1;round<=6;round++){
   const spec=await p.evaluate(()=>{const db=window.__T.dbg();return {acc:db.accounts.filter(a=>a.currency==='DOP').map(a=>a.id),cards:db.cards.map(c=>c.id)}});
   const ops=[];for(let i=0;i<8;i++){const kind=pick(['income','expense','card_charge','card_payment','transfer','adjustment','expense']);const day=String(1+Math.floor(rand()*28)).padStart(2,'0'),mon=pick(['2026-11','2026-12']);
    const t={type:kind,date:`${mon}-${day}`,amount:rnd(50+rand()*9000),currency:'DOP',note:'fuzz'};
    if(kind==='income'||kind==='expense'||kind==='adjustment')t.accountId=pick(spec.acc);
    if(kind==='expense'||kind==='income'){t.category=kind==='income'?'Salario y nómina':'Alimentación'}
    if(kind==='card_charge'){t.cardId=pick(spec.cards);t.category='Alimentación'}
    if(kind==='card_payment'){t.cardId=pick(spec.cards);t.accountId=pick(spec.acc);t.sourceAmount=t.amount}
    if(kind==='transfer'){const a=pick(spec.acc);let c=pick(spec.acc);if(c===a)c=spec.acc.find(x=>x!==a);t.accountId=a;t.toAccountId=c;t.targetAmount=t.amount;t.transferFee=rnd(rand()*30)}
    ops.push(t)}
   await p.evaluate(ops=>{const x=window.__T.x,db=window.__T.dbg();for(const o of ops)db.transactions.push({id:x.uuid(),created:new Date().toISOString(),...o});x.v99Invalidate()},ops);
   verify(await snap(),`mutación ${round}`);
   /* eliminar algunos movimientos creados */
   await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg(),fz=db.transactions.filter(t=>t.note==='fuzz');for(const t of fz.slice(0,3))db.transactions.splice(db.transactions.indexOf(t),1);x.v99Invalidate()});
   verify(await snap(),`eliminación ${round}`)}
  /* delta exacto: un ingreso de importe X en una cuenta sube su saldo exactamente X y el patrimonio X */
  {const before=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg(),a=db.accounts.find(a=>a.name==='Cuenta principal');return {id:a.id,bal:x.getAccountBalance(a),net:x.v134WealthSnapshot(x.today()).net}});
   await p.evaluate(id=>{const x=window.__T.x,db=window.__T.dbg();db.transactions.push({id:x.uuid(),created:new Date().toISOString(),type:'income',date:x.today(),amount:12345.67,currency:'DOP',accountId:id,category:'Salario y nómina',note:'delta'});x.v99Invalidate()},before.id);
   const after=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg(),a=db.accounts.find(a=>a.name==='Cuenta principal');return {bal:x.getAccountBalance(a),net:x.v134WealthSnapshot(x.today()).net}});
   near(after.bal-before.bal,12345.67,'delta: el saldo sube exactamente el ingreso');near(after.net-before.net,12345.67,'delta: el patrimonio sube exactamente el ingreso')}
  /* 4b · Leyes de conservación: el efecto de cada operación sobre el patrimonio neto es exacto (RD$, USD convertido con la tasa vigente) */
  {const run=spec=>p.evaluate(spec=>{const x=window.__T.x,db=window.__T.dbg(),A=n=>db.accounts.find(a=>a.name===n),C=n=>db.cards.find(c=>c.name===n),L=db.loans[0];
    const net=()=>{x.v99Invalidate();return x.v134WealthSnapshot(x.today()).net};
    const tx={id:x.uuid(),created:new Date().toISOString(),date:x.today(),note:'ley',...spec.tx};
    for(const k of ['accountId','toAccountId'])if(spec.tx[k])tx[k]=A(spec.tx[k]).id;if(spec.tx.cardId)tx.cardId=C(spec.tx.cardId).id;if(spec.tx.loanId)tx.loanId=L.id;
    const b=net(),ba=db.accounts.map(a=>x.getAccountBalance(a));db.transactions.push(tx);const a=net(),aa=db.accounts.map(a=>x.getAccountBalance(a));
    db.transactions.splice(db.transactions.indexOf(tx),1);x.v99Invalidate();return {d:a-b,fx:x.fx(1,'USD'),dAcc:aa.map((v,i)=>v-ba[i])}},spec);
   const laws=[
    ['ingreso DOP +X',{tx:{type:'income',amount:5000,currency:'DOP',accountId:'Cuenta principal',category:'Salario y nómina'}},f=>5000],
    ['ingreso USD +X·tasa',{tx:{type:'income',amount:100,currency:'USD',accountId:'Cuenta en dólares',category:'Salario y nómina'}},f=>100*f],
    ['gasto DOP −X',{tx:{type:'expense',amount:3200,currency:'DOP',accountId:'Cuenta principal',category:'Alimentación'}},f=>-3200],
    ['gasto USD −X·tasa',{tx:{type:'expense',amount:40,currency:'USD',accountId:'Cuenta en dólares',category:'Alimentación'}},f=>-40*f],
    ['cargo de tarjeta −X (sube deuda)',{tx:{type:'card_charge',amount:2500,currency:'DOP',cardId:'Visa Platinum',category:'Alimentación'}},f=>-2500],
    ['cargo de tarjeta USD −X·tasa',{tx:{type:'card_charge',amount:30,currency:'USD',cardId:'Visa Platinum',category:'Alimentación'}},f=>-30*f],
    ['pago de tarjeta: neto 0',{tx:{type:'card_payment',amount:4000,currency:'DOP',cardId:'Visa Platinum',accountId:'Cuenta principal',sourceAmount:4000}},f=>0],
    ['transferencia entre cuentas DOP: solo cuesta la comisión',{tx:{type:'transfer',amount:10000,currency:'DOP',accountId:'Cuenta principal',toAccountId:'Ahorro estratégico',targetAmount:10000,transferFee:25}},f=>-25],
    ['pago de préstamo: reduce neto solo por interés',{tx:{type:'loan_payment',amount:10859.29,currency:'DOP',loanId:1,accountId:'Cuenta principal',principal:7259.29,interest:3600,fee:0,sourceAmount:10859.29}},f=>-3600],
    ['reembolso de tarjeta +X (baja deuda)',{tx:{type:'card_refund',amount:900,currency:'DOP',cardId:'Visa Platinum'}},f=>900],
    ['pago de tarjeta en USD desde cuenta en pesos (sourceAmount): neto 0',{tx:{type:'card_payment',amount:20,currency:'USD',cardId:'Visa Platinum',accountId:'Cuenta principal',sourceAmount:1200}},f=>20*f-1200],
    ['transferencia DOP→USD a la tasa vigente: solo cuesta la comisión',{tx:{type:'transfer',amount:6000,currency:'DOP',accountId:'Cuenta principal',toAccountId:'Cuenta en dólares',targetAmount:100,transferFee:15}},f=>100*f-6000-15],
    ['gasto con impuesto y cargo del medio de pago −(X+imp+cargo)',{tx:{type:'expense',amount:1000,currency:'DOP',accountId:'Cuenta principal',category:'Alimentación',paymentTax:15,paymentFee:25}},f=>-1040],
    ['recompensa bancaria +X',{tx:{type:'bank_reward',amount:300,currency:'DOP',accountId:'Cuenta principal'}},f=>300],
    ['ajuste de saldo +X',{tx:{type:'adjustment',amount:777.77,currency:'DOP',accountId:'Cuenta principal'}},f=>777.77]];
   for(const [name,spec,exp] of laws){const r=await run(spec);near(r.d,exp(r.fx),`conservación · ${name}`,.02)}}
  /* 4d · Préstamos entre personas: prestar no cambia el patrimonio (activo↔por cobrar); cobrar interés lo sube exactamente; lo prestado a ti es activo y pasivo a la vez */
  {const r=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg(),acc=db.accounts.find(a=>a.name==='Cuenta principal');
    const W=()=>{x.v99Invalidate();const w=x.v134WealthSnapshot(x.today());return {net:w.net,rec:w.receivable,pay:w.payable,bal:x.getAccountBalance(acc)}};
    const mk=(direction,principal)=>{const l={id:x.uuid(),person:'Prueba '+direction,direction,principal,currency:'DOP',accountId:acc.id,date:x.today(),dueDate:'2027-03-01',note:'',openingMode:'new'};db.personalLoans.push(l);
     db.transactions.push({id:x.uuid(),created:new Date().toISOString(),type:'personal_issue',date:x.today(),amount:principal,currency:'DOP',personalLoanId:l.id,accountId:acc.id,note:l.person,category:'Movimiento patrimonial'});return l};
    const out={};let a=W();const lent=mk('lent',5000);let b=W();out.lent={dnet:b.net-a.net,drec:b.rec-a.rec,dbal:b.bal-a.bal};
    a=W();db.transactions.push({id:x.uuid(),created:new Date().toISOString(),type:'personal_settlement',date:x.today(),principal:2000,interest:100,amount:2100,currency:'DOP',personalLoanId:lent.id,accountId:acc.id,note:'abono',category:'Intereses personales'});b=W();
    out.settle={dnet:b.net-a.net,drec:b.rec-a.rec,dbal:b.bal-a.bal,pb:x.personalBalance(lent)};
    a=W();const bor=mk('borrowed',8000);b=W();out.borrowed={dnet:b.net-a.net,dpay:b.pay-a.pay,dbal:b.bal-a.bal};return out});
   near(r.lent.dnet,0,'personas: prestar a alguien no cambia el patrimonio neto');near(r.lent.drec,5000,'personas: por cobrar sube el principal prestado');near(r.lent.dbal,-5000,'personas: la cuenta baja el principal prestado');
   near(r.settle.dnet,100,'personas: cobrar principal+interés sube el patrimonio solo por el interés');near(r.settle.drec,-2000,'personas: por cobrar baja el capital abonado');near(r.settle.dbal,2100,'personas: la cuenta sube capital + interés');near(r.settle.pb,3000,'personas: saldo pendiente = principal − capital abonado');
   near(r.borrowed.dnet,0,'personas: recibir un préstamo no cambia el patrimonio neto');near(r.borrowed.dpay,8000,'personas: por pagar sube el principal recibido');near(r.borrowed.dbal,8000,'personas: la cuenta sube el principal recibido')}
  /* 4c · Viver Intelligence cita cifras que cuadran con el motor financiero */
  /* 4c-0 · El libro de Intelligence suma lo mismo que Egresos en cada mes completo (incluye intereses, seguros y comisiones) */
  {const L=await p.evaluate(()=>{const s=window.__T.snap(),by={};for(const l of s.ledger)if(l.k==='x')by[l.d.slice(0,7)]=(by[l.d.slice(0,7)]||0)+l.a;return s.months.filter(m=>!m.partial&&m.expense>0).map(m=>({ym:m.ym,e:m.expense,l:by[m.ym]||0}))});
   ok(L.length>=3,'libro de Intelligence: hay meses completos para comparar');for(const m of L)near(m.l,m.e,`libro de Intelligence = Egresos de ${m.ym}`,1)}
  {await p.evaluate(()=>window.__T.go('overview'));await p.waitForTimeout(3000);
   const I=await p.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg(),run=window.__viveIntel.run(),all=[...(run.all||[]),...(run.findings||[])];const f=k=>all.find(a=>a.key===k||String(a.key||'').startsWith(k+':'));
    const mt=(y,m)=>{const t=x.monthlyTotals(y,m);return {income:t.income,expense:t.expense,net:t.net,by:t.expenseBy}};
    const od=db.cards.reduce((o,c)=>{for(const cc of ['DOP','USD']){const st=x.cardStatus(c,cc);o.total+=x.fx(st.overdue,cc);o.n+=Object.entries(st.dueMap).filter(([d,v])=>d<x.today()&&v>0).length}return o},{total:0,n:0});
    const loanInt=db.transactions.filter(t=>t.type==='loan_payment'&&t.date>='2026-11-01'&&t.date<='2026-11-30').reduce((s,t)=>s+(+t.interest||0),0);
    return {title:k=>f(k)?.title||'',ev:k=>0,t:{overdue:f('risk.overdue')?.title,streak:f('fin.saving-streak'),subs:f('pat.subscriptions-share'),conc:f('fin.concentration'),interest:f('fin.interest-cost')},od,nov:mt(2026,11),oct:mt(2026,10),sep:mt(2026,9),rec:x.v80RecurringMonthly(),recN:db.recurring.filter(r=>r.active!==false).length,loanInt}});
   const num=sv=>Number(String(sv).replace(/[^0-9.]/g,''));
   const nums=t=>(String(t).match(/\d[\d,]*(?:\.\d+)?/g)||[]).map(v=>Number(v.replace(/,/g,'')));
   ok(!!I.t.overdue,'Intelligence: existe el hallazgo de pagos vencidos');
   if(I.t.overdue){const ns=nums(I.t.overdue);ok(ns[0]===I.od.n,`Intelligence: ${ns[0]} pagos vencidos = ${I.od.n} del libro`);near(ns[1],I.od.total,'Intelligence: total vencido = Σ vencido de tarjetas (RD$)',1)}
   if(I.t.streak){const v=I.t.streak.evidence.map(e=>num(e.value));near(v[0],I.sep.net,'Intelligence: racha de ahorro septiembre = neto del mes',1);near(v[1],I.oct.net,'Intelligence: racha octubre = neto del mes',1);near(v[2],I.nov.net,'Intelligence: racha noviembre = neto del mes',1)}
   if(I.t.subs){const ev=Object.fromEntries(I.t.subs.evidence.map(e=>[e.label,num(e.value)]));near(ev['Suscripciones activas'],I.recN,'Intelligence: número de suscripciones activas',0);near(ev['Costo mensual equivalente'],I.rec,'Intelligence: costo mensual de suscripciones = v80RecurringMonthly',1)}
   if(I.t.conc){const ev=Object.fromEntries(I.t.conc.evidence.map(e=>[e.label,num(e.value)]));near(ev['Total gastos'],I.nov.expense,'Intelligence: total de gastos de la concentración = egresos del mes cerrado',1);const cat=Object.keys(I.nov.by).find(k=>I.t.conc.title.startsWith(k));if(cat)near(ev[cat],I.nov.by[cat],`Intelligence: ${cat} = gasto de la categoría`,1)}
   if(I.t.interest){const ev=Object.fromEntries(I.t.interest.evidence.map(e=>[e.label,num(e.value)]));near(ev['Intereses y cargos'],I.loanInt,'Intelligence: intereses pagados = Σ interés de cuotas del mes',1);near(ev['Ingresos'],I.nov.income,'Intelligence: ingresos del mismo período = ingresos del mes',1)}}
  ok(errs.length===0,'sin errores de JavaScript: '+errs.join(' | '));
  await ctx.close();

  /* 5 · Misma cifra en todas las vistas (PC y móvil) */
  for(const mobile of [false,true]){
   if(mobile)process.env.TOUCH='1';else delete process.env.TOUCH;
   const {p:q,ctx:cq}=await open(b,mobile?390:1440,mobile?844:900,CLOCK);const e2=[];q.on('pageerror',e=>e2.push(e.message));
   const E=await q.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg(),w=x.v134WealthSnapshot(x.today()),mt=x.monthlyTotals(2026,12),bu=x.v290BudgetSnapshot();return {net:w.net,liquid:w.liquid,cards:w.cards,loans:w.loans,inc:mt.income,exp:mt.expense,pct:bu.percent}});
   const where=mobile?{net:['overview','banks','patrimony','projection','payments'],liquid:['banks','patrimony','projection','payments','analytics'],cards:['overview','banks','patrimony','projection','payments','analytics','wallet'],loans:['overview','banks','patrimony','projection','payments','analytics'],inc:['overview','mobilehub','income'],exp:['overview','mobilehub']}
    :{net:['overview','banks','patrimony','projection','payments'],liquid:['banks','patrimony','projection','payments','analytics'],cards:['overview','banks','patrimony','projection','payments','analytics'],loans:['overview','banks','patrimony','projection','payments','analytics'],inc:['overview','income'],exp:['overview']};
   const Y=await q.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();let inc=0,exp=0;for(let m=1;m<=12;m++){const t=x.monthlyTotals(2026,m);inc+=t.income;exp+=t.expense}return {inc,exp,bal:db.accounts.filter(a=>x.getAccountBalance(a)!==0).map(a=>[a.name,x.getAccountBalance(a)])}});
   /* Resumen anual existe solo en PC; en móvil se redirige a Inicio */
   if(!mobile){await q.evaluate(g=>window.__T.go(g),'annual');await q.waitForTimeout(500);const annual=await q.evaluate(()=>document.body.innerText);
   ok(annual.includes(fmt(Y.inc)),`${mobile?'móvil':'PC'} · Anual muestra ingresos del año = Σ meses = ${fmt(Y.inc)}`);ok(annual.includes(fmt(Y.exp)),`${mobile?'móvil':'PC'} · Anual muestra egresos del año = Σ meses = ${fmt(Y.exp)}`);}
   /* Bancos con una institución seleccionada: los indicadores se limitan a SUS productos (sin tarjetas → egresos de la cuenta, no consumo de tarjeta) y siguen cuadrando con el libro */
   if(!mobile){const sc=await q.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();const b=db.banks.find(b=>db.accounts.some(a=>a.bankId===b.id)&&!db.cards.some(c=>c.bankId===b.id));
     const ids=new Set([...db.accounts.filter(a=>a.bankId===b.id),...db.loans.filter(l=>l.bankId===b.id)].map(o=>o.id));const rows=db.transactions.filter(t=>[t.accountId,t.toAccountId,t.cardId,t.loanId,t.certificateId].some(i=>i&&ids.has(i)));
     const raw=x.v102MonthlyTotalsRaw(2026,12,rows,false);window.__T.ui().bankId=b.id;window.__T.go('banks');return {inc:raw.income,exp:raw.expense,net:raw.net}});
    await q.waitForTimeout(600);const t=await q.evaluate(()=>document.querySelector('#page').innerText);
    ok(t.includes(fmt(sc.inc))&&t.includes(fmt(sc.exp))&&t.includes(fmt(sc.net)),'Bancos PC (institución sin tarjetas): Ingresos, Egresos y Resultado neto = totales del mes sobre sus propios movimientos');
    await q.evaluate(()=>{window.__T.ui().bankId=null})}
   const texts={};for(const pg of new Set(Object.values(where).flat())){await q.evaluate(g=>window.__T.go(g),pg);await q.waitForTimeout(450);texts[pg]=await q.evaluate(()=>document.body.innerText)}
   for(const [k,pages] of Object.entries(where))for(const pg of pages)ok(texts[pg].includes(fmt(E[k])),`${mobile?'móvil':'PC'} · «${pg}» muestra ${k} = ${fmt(E[k])}`);
   if(mobile){await q.evaluate(()=>window.__T.go('mobilehub'));await q.waitForTimeout(500);const hub=await q.evaluate(()=>document.querySelector('.vx2-grid')?.innerText||'');ok(hub.includes(fmt(E.inc))&&hub.includes(fmt(E.exp))&&hub.includes(E.pct+'%'),'Explorar: Ingresos, Egresos y % de Presupuesto coinciden con el motor')}
   /* Wallet móvil: cada tarjeta (y el consolidado) muestra su disponible, deuda y desglose por moneda iguales al motor */
   if(mobile){await q.evaluate(g=>window.__T.go(g),'wallet');await q.waitForTimeout(500);
    const W=await q.evaluate(()=>{const x=window.__T.x,db=window.__T.dbg();const one=c=>['DOP','USD'].map(cc=>{const st=x.cardStatus(c,cc);return {cc,debt:st.debt,avail:st.available}});
     const tot=cs=>{const r={ad:0,au:0,dd:0,du:0};for(const c of cs){const [d,u]=one(c);r.ad+=d.avail;r.au+=u.avail;r.dd+=d.debt;r.du+=u.debt}return r};
     return [{id:'__vive_wallet_credit_global__',name:'Créditos generales',...tot(db.cards),fx:x.fx(1,'USD')},...db.cards.map(c=>({id:c.id,name:c.name,...tot([c]),fx:x.fx(1,'USD')}))]});
    const f2=v=>Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
    for(const w of W){await q.evaluate(id=>document.querySelector('[data-act="v68WalletSelect"][data-id="'+id+'"]')?.click(),w.id);await q.waitForTimeout(600);
     const t=await q.evaluate(()=>document.querySelector('.v266-selected-balance')?.innerText||'');
     ok(t.includes(fmt(w.ad+w.au*w.fx)),`Wallet móvil · ${w.name}: crédito disponible total = ${fmt(w.ad+w.au*w.fx)}`);ok(t.includes(fmt(w.dd+w.du*w.fx)),`Wallet móvil · ${w.name}: deuda utilizada total = ${fmt(w.dd+w.du*w.fx)}`);
     ok(t.includes(f2(w.ad))&&t.includes(f2(w.au))&&t.includes(f2(w.dd))&&t.includes(f2(w.du)),`Wallet móvil · ${w.name}: desglose RD$/US$ de disponible y deuda`)}}
   /* Cambio de mes: cada mes seleccionado muestra SUS totales (no los del mes actual) en Inicio y Explorar */
   for(const m of ['2026-06','2026-09','2026-10','2026-11','2026-12']){
    const T=await q.evaluate(m=>{const x=window.__T.x;const t=x.monthlyTotals(+m.slice(0,4),+m.slice(5,7));window.__T.ui().month=m;return {inc:t.income,exp:t.expense}},m);
    for(const pg of mobile?['overview','mobilehub']:['overview']){await q.evaluate(g=>window.__T.go(g),pg);await q.waitForTimeout(350);const t=await q.evaluate(()=>document.body.innerText);
     ok(t.includes(fmt(T.inc))&&t.includes(fmt(T.exp)),`${mobile?'móvil':'PC'} · «${pg}» en ${m} muestra ingresos ${fmt(T.inc)} y egresos ${fmt(T.exp)} de ese mes`)}}
   ok(e2.length===0,'sin errores JS en vistas: '+e2.join('|'));await cq.close()}
 }finally{await b.close()}
 if(fails.length){console.error(`FALLAS (${fails.length} de ${n}):\n - `+[...new Set(fails)].slice(0,40).join('\n - '));process.exitCode=1}
 else console.log(`OK: Coherencia cruzada — ${n} comprobaciones`)})().catch(e=>{console.error(e.message);process.exitCode=1});
