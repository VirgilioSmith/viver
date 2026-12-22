/* Horizonte financiero (PC y móvil) — conciliación al centavo con datos simulados: asignación única por vencimiento,
   ingreso del mismo día no disponible, ambos importes en una fila, recálculo inmediato, matriz y panel.
   ENGINE=webkit para Safari. */
const assert=require('assert');const pw=require('playwright');
process.env.FREEZE=process.env.FREEZE||'2026-03-10T12:00:00';
process.env.EXTRA_T='hz:c=>vHz(c)';
const open=require('../harness');const engine=process.env.ENGINE||'chromium';
(async()=>{
 const br=await pw[engine].launch();const {p}=await open(br,1440,900);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const read=()=>p.evaluate(()=>{const pack=h=>({months:h.months,liquidity:h.liquidity,
  cells:Object.fromEntries([...h.cells].map(([d,c])=>[d,{billed:c.billed,projected:c.projected,missing:c.missing,n:c.items.length}])),
  totals:Object.fromEntries(h.totals),byMonth:Object.fromEntries(h.byMonth),obl:h.obligations.map(o=>({kind:o.kind,key:o.key,cents:o.cents,covered:o.covered,missing:o.missing,due:o.due,effDue:o.effDue,deadline:o.deadline,alloc:o.alloc.map(a=>[a.lot.key,a.cents])})),
  lots:h.lots.map(l=>({key:l.key,cents:l.cents,remaining:l.remaining}))});
  const t=window.__T;t.inv();return {DOP:pack(t.hz('DOP')),USD:pack(t.hz('USD'))}});
 /* Escenario simulado: se reemplazan las colecciones del documento de prueba (nunca datos reales). */
 await p.evaluate(()=>{const db=window.__T.dbg();
  db.settings.fx=60;
  db.accounts=[{id:'a1',name:'Corriente',kind:'checking',currency:'DOP',opening:4000,opened:'2026-01-01'},{id:'a2',name:'Dólares',kind:'checking',currency:'USD',opening:500,opened:'2026-01-01'},{id:'a3',name:'Ahorro',kind:'savings',currency:'DOP',opening:99999,opened:'2026-01-01'}];
  db.cards=[{id:'c1',name:'Tarjeta uno',cutDay:15,dueDay:5,opened:'2026-01-01',limitDOP:100000,limitUSD:2000},{id:'c2',name:'Tarjeta dos',cutDay:15,dueDay:25,opened:'2026-01-01',limitDOP:50000}];
  const tx=(id,date,type,amount,extra)=>Object.assign({id,date,type,amount,currency:'DOP',category:'Prueba',created:'2026-01-01T00:00:00Z'},extra);
  db.transactions=[tx('t1','2026-02-10','card_charge',3000,{cardId:'c1'}),tx('t2','2026-02-20','card_charge',8000,{cardId:'c1'}),tx('t3','2026-03-20','card_charge',1500,{cardId:'c1'}),
   tx('t4','2026-03-01','card_charge',2000,{cardId:'c2'}),tx('t5','2026-03-01','card_charge',300,{cardId:'c1',currency:'USD'}),tx('t6','2026-03-30','income',5000,{accountId:'a1'})];
  db.incomeSchedules=[{id:'s1',name:'Nómina',kind:'informal',active:true,grossMonthly:6000,frequency:'monthly',nextDue:'2026-03-25',currency:'DOP'}];
  for(const k of ['loans','recurring','personalLoans','extraIncomes'])db[k]=[];db.smart360={...(db.smart360||{}),planned:[]};
  window.__T.inv();});
 let r=await read(),d=r.DOP;
 assert.deepStrictEqual(d.months,['2026-03','2026-04','2026-05'],'próximos 90 días: mes actual y dos siguientes');
 assert.strictEqual(d.liquidity,400000,'liquidez = cuentas corrientes en RD$, sin ahorro ni USD');
 const by=k=>d.obl.find(o=>o.key===k);
 // 1) corte vencido (15 feb, vence 5 mar) se atiende hoy con liquidez
 assert.deepStrictEqual([by('card:c1:2026-02-15').effDue,by('card:c1:2026-02-15').covered,by('card:c1:2026-02-15').missing],['2026-03-10',300000,0],'corte vencido cubierto hoy');
 // 2) tarjeta dos vence 25 mar: la liquidez no alcanza, pero los cobros del mismo mes (nómina 25 y 30 mar) la cubren: no falta nada
 assert.deepStrictEqual([by('card:c2:2026-03-15').covered,by('card:c2:2026-03-15').missing,by('card:c2:2026-03-15').deadline],[200000,0,'2026-03-24'],'los cobros del mes cubren el resto del pago');
 // 3) tarjeta uno (15 mar, vence 5 abr) usa nómina 25 mar + ingreso 30 mar
 assert.strictEqual(by('card:c1:2026-03-15').missing,0,'corte de marzo cubierto con ingresos previos');
 assert.deepStrictEqual(by('card:c1:2026-03-15').alloc,[['income:s1:2026-03-25',500000],['tx:t6',300000]],'desglose por fuente sin reutilizar ingresos (la nómina ya aportó 1,000 a la tarjeta dos)');
 assert.strictEqual(by('card:c1:2026-04-15').cents,150000,'cargo fechado a futuro en su ciclo');
 // Cada estado aparece en su vencimiento real aunque sus cortes caigan el mismo día.
 assert.deepStrictEqual(d.cells['2026-03-25'],{billed:0,projected:200000,missing:0,n:1});
 assert.deepStrictEqual(d.cells['2026-04-05'],{billed:0,projected:800000,missing:0,n:1});
 assert.deepStrictEqual(d.cells['2026-03-05'],{billed:300000,projected:0,missing:0,n:1});
 assert.deepStrictEqual(d.totals['2026-03'],{billed:300000,projected:200000,missing:0},'total por fecha límite');
 assert.ok(!d.cells['2026-03-15'],'un corte sin pago programado ese día no aparece como vencimiento');
 // KPI por mes: lo que vence, los ingresos que entran y el faltante de lo que vence
 assert.deepStrictEqual(d.byMonth,{'2026-03':{pay:500000,income:1100000,missing:0,open:400000,close:1000000},'2026-04':{pay:800000,income:600000,missing:0,open:1000000,close:800000},'2026-05':{pay:150000,income:600000,missing:0,open:800000,close:1250000}},'KPI mensuales (apertura = liquidez + cobros anteriores − lo cubierto; cierre baja con los pagos y pasa al mes siguiente)');
 // conciliación: cada obligación = cubierto + faltante; ningún lote entrega más de lo que tiene
 for(const cur of ['DOP','USD']){const h=r[cur];
  for(const o of h.obl)assert.strictEqual(o.covered+o.missing,o.cents,cur+': cubierto + faltante = monto ('+o.key+')');
  for(const o of h.obl)assert.strictEqual(o.alloc.reduce((t,a)=>t+a[1],0),o.covered,cur+': asignaciones = cubierto');
  for(const l of h.lots){const used=h.obl.reduce((t,o)=>t+o.alloc.filter(a=>a[0]===l.key).reduce((s,a)=>s+a[1],0),0);assert.strictEqual(used+l.remaining,l.cents,cur+': lote usado una sola vez ('+l.key+')')}
  const sumCells=Object.values(h.cells).reduce((t,x)=>t+x.billed+x.projected,0),sumObl=h.obl.filter(o=>o.kind==='card').reduce((t,o)=>t+o.cents,0);
  assert.strictEqual(sumCells,sumObl,cur+': diferencia de conciliación 0.00');
 }
 // USD independiente
 assert.strictEqual(r.USD.liquidity,50000,'liquidez en US$');
 assert.deepStrictEqual(r.USD.cells['2026-04-05'],{billed:0,projected:30000,missing:0,n:1},'vencimiento en US$ cubierto con US$');
 /* recálculo inmediato: un ingreso proyectado antes del 25 elimina el faltante; un pago reduce la deuda y la liquidez */
 await p.evaluate(()=>{const db=window.__T.dbg();db.smart360.planned.push({id:'pl1',kind:'income',name:'Comisión',amount:1000,currency:'DOP',date:'2026-03-20'});window.__T.inv()});
 r=await read();assert.strictEqual(r.DOP.cells['2026-03-25'].missing,0,'ingreso proyectado recalcula el faltante');
 await p.evaluate(()=>{const db=window.__T.dbg();db.transactions.push({id:'t7',date:'2026-03-10',type:'card_payment',amount:2000,currency:'DOP',cardId:'c2',accountId:'a1',created:'2026-03-10T00:00:00Z'});window.__T.inv()});
 r=await read();assert.strictEqual(r.DOP.liquidity,200000,'el pago reduce la liquidez');assert.ok(!r.DOP.cells['2026-03-25'],'el pago elimina la obligación pagada');
 /* vista PC: pestaña, matriz, panel y Escape */
 await p.evaluate(()=>window.__T.go('overview'));await p.waitForTimeout(400);
 await p.locator('.universe-switch [data-id="horizon"]').click();await p.waitForTimeout(500);
 assert.deepStrictEqual(await p.locator('[data-hz-ccy]').allInnerTexts(),['Todo','DOP','USD']);
 assert.strictEqual(await p.locator('[data-hz-ccy="all"]').getAttribute('aria-pressed'),'true');
 assert.strictEqual(await p.locator('.hz-col h4').count(),3,'una matriz compartida por ambas monedas');
 assert.deepStrictEqual(await p.locator('.hz-kpis [data-hz-money]').allInnerTexts(),['RD$30,500.00','RD$0.00']);
 const april=p.locator('[data-hz-cell="2026-04-05"]');
 assert.deepStrictEqual(await april.locator('[data-hz-money]').allInnerTexts(),['26,000.00']);
 await april.click();
 assert.match(await p.locator('.hz-side').innerText(),/Monto a pagar\s+RD\$26,000\.00/);
 await p.keyboard.press('Escape');
 await p.locator('[data-hz-ccy="DOP"]').click();
 assert.deepStrictEqual(await p.locator('.hz-kpis [data-hz-money]').allInnerTexts(),['RD$12,500.00','RD$0.00'],'facturado y estimado por separado');
 assert.ok(!/Tarjeta uno|Tarjeta dos/.test(await p.locator('.hz-cols').innerText()),'sin nombres de tarjetas en la matriz');
 assert.strictEqual(await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth<=1),true,'sin desbordamiento horizontal');
 await p.locator('[data-hz-cell="2026-04-05"]').click();
 const panel=await p.locator('.hz-side').innerText();
 for(const s of ['Corte del','Fecha límite de pago','Monto a pagar','Monto cubierto','Capital adicional','Ingresos por fuente'])assert.ok(panel.includes(s),'panel: '+s);
 await p.keyboard.press('Escape');await p.waitForTimeout(200);assert.strictEqual(await p.locator('#hz-panel').count(),0,'Escape cierra el panel');
 await p.locator('[data-hz-ccy="USD"]').click();
 assert.strictEqual(await p.locator('[data-hz-money="DOP"]').count(),0,'filtro exclusivo de dólares');
 assert.strictEqual(await p.locator('.hz-col-kpi').count(),3,'un KPI por mes');
 assert.deepStrictEqual(errors,[],'sin errores de página');
 await p.context().close();

 process.env.FREEZE='2026-04-10T12:00:00';
 process.env.TOUCH='1';
 const {p:mobile}=await open(br,320,740);
 const mobileErrors=[];mobile.on('pageerror',e=>mobileErrors.push(e.message));
 const result=await mobile.evaluate(()=>{
  const t=__T,db=t.dbg();db.settings.fx=60;
  db.cards=[
   {id:'month-end',name:'Fin de mes',cutDay:30,dueDay:31,opened:'2026-01-01'},
   {id:'credit',name:'Saldo a favor',cutDay:15,dueDay:5,opened:'2026-01-01'},
   {id:'recurring',name:'Suscripciones',cutDay:15,dueDay:25,opened:'2026-01-01'}
  ];
  const tx=(id,date,type,amount,cardId='month-end',extra={})=>({id,date,type,amount,cardId,currency:'DOP',...extra});
  const duplicate=tx('feb','2026-02-28','card_charge',100.01);
  const recurring=tx('rec','2026-04-12','card_charge',7.09,'recurring',{recurringId:'stream'});
  db.accounts=[];db.incomeSchedules=[];db.loans=[];db.personalLoans=[];db.extraIncomes=[];db.statements=[];db.smart360={planned:[]};
  db.recurring=[{id:'stream',nextDue:'2026-04-12',frequency:'quarterly',amount:7.09,source:'card:recurring',currency:'DOP'},
   {id:'overdue',nextDue:'2026-03-15',frequency:'annual',amount:9,source:'card:recurring',currency:'DOP'},
   {id:'not-registered',nextDue:'2026-05-12',frequency:'monthly',amount:999,source:'card:recurring',currency:'DOP'}];
  db.transactions=[
   duplicate,{...duplicate},tx('mar-first','2026-03-01','card_charge',20.03),tx('mar-cut','2026-03-30','card_charge',35.04),
   tx('post-cut','2026-03-31','card_charge',22.22),tx('payment','2026-03-31','card_payment',10.02),
   tx('credit-note','2026-04-01','card_refund',1.01),tx('future-payment','2026-04-11','card_payment',500),
   tx('apr-cut','2026-04-30','card_charge',3.03),tx('after-apr','2026-05-01','card_charge',40.04),
   tx('prepaid','2026-04-02','card_payment',40.11,'credit'),tx('after-credit','2026-04-05','card_charge',4.04,'credit'),
   tx('future-a','2026-04-14','card_charge',15.02,'credit'),tx('future-b','2026-05-14','card_charge',25.12,'credit'),
   tx('usd','2026-03-30','card_charge',12.34,'month-end',{currency:'USD'}),
   recurring,{...recurring}
  ];
  t.inv();const dop=t.hz('DOP'),usd=t.hz('USD');
  t.go('mobilehub');
  const pack=h=>Object.fromEntries(h.obligations.map(o=>[o.key,[o.cents,o.due,o.estimated]]));
  return {DOP:pack(dop),USD:pack(usd)};
 });
 assert.deepStrictEqual(result.DOP,{
  'card:month-end:2026-02-28':[8898,'2026-03-31',false],
  'card:month-end:2026-03-30':[5507,'2026-03-31',false],
  'card:recurring:2026-04-15':[709,'2026-04-25',true],
  'card:month-end:2026-04-30':[2525,'2026-05-31',true],
  'card:credit:2026-05-15':[407,'2026-06-05',true],
  'card:month-end:2026-05-30':[4004,'2026-05-31',true]
 },'cortes sin mezclar, pagos y devolución al centavo, saldo a favor aplicado una sola vez y proyecciones sin duplicar');
 assert.deepStrictEqual(result.USD,{'card:month-end:2026-03-30':[1234,'2026-03-31',false]},'las monedas son independientes');
 await mobile.locator('.vx2-horizon').tap();
 await mobile.locator('.hz-earlier:not([data-hz-cards]) summary').tap();
 const march=mobile.locator('[data-hz-cell="2026-03-31"]');
 assert.deepStrictEqual(await march.locator('[data-hz-money]').allInnerTexts(),['RD$884.45']);
 await march.tap();
 assert.match(await mobile.locator('.hz-side').innerText(),/Tarjetas y cortes[\s\S]+RD\$88\.98[\s\S]+RD\$795\.47/);
 await mobile.locator('.hz-side [data-hz-close]').tap();
 await mobile.locator('[data-hz-ccy="USD"]').tap();
 assert.strictEqual(await mobile.locator('[data-hz-money="DOP"]').count(),0);
 await mobile.locator('.hz-earlier:not([data-hz-cards]) summary').tap();
 await march.tap();
 assert.match(await mobile.locator('.hz-side').innerText(),/Monto a pagar\s+US\$12\.34/);
 assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'móvil sin desbordamiento');
 assert.deepStrictEqual(mobileErrors,[],'sin errores de página en móvil');
 await mobile.context().close();

 // Caso informado: un corte de RD$122 mil el 26 no es un pago con vencimiento el 26.
 process.env.FREEZE='2026-12-14T12:00:00';
 const {p:december}=await open(br,390,844);
 const decemberResult=await december.evaluate(()=>{
  const t=__T,db=t.dbg();db.settings.fx=60;
  db.cards=[
   {id:'due-26',name:'Vence el 26',cutDay:6,dueDay:26,opened:'2026-11-01'},
   {id:'cut-26',name:'Corta el 26',cutDay:26,dueDay:14,opened:'2026-11-01'},
   {id:'projected-26',name:'Corta antes del 26',cutDay:22,dueDay:26,opened:'2026-11-01'}
  ];
  db.accounts=[];db.incomeSchedules=[];db.loans=[];db.personalLoans=[];db.extraIncomes=[];db.statements=[];db.smart360={planned:[]};db.recurring=[];
  const tx=(id,cardId,date,amount,type='card_charge',currency='DOP')=>({id,cardId,date,amount,type,currency});
  db.transactions=[
   tx('billed','due-26','2026-12-06',20000.48),
   tx('later','due-26','2026-12-07',43.21),
   tx('payment','due-26','2026-12-12',3000.06,'card_payment'),
   tx('usd','due-26','2026-12-06',37.05,'card_charge','USD'),
   tx('big','cut-26','2026-12-10',122000.13),
   tx('projected','projected-26','2026-12-10',15.79)
  ];
  t.inv();
  const dop=t.hz('DOP'),usd=t.hz('USD');
  const closedDop=Object.fromEntries([...dop.cells].filter(([,cell])=>cell.billed).map(([date,cell])=>[date,cell.billed]));
  const result={dec26:dop.cells.get('2026-12-26'),jan14:dop.cells.get('2027-01-14'),jan26:dop.cells.get('2027-01-26'),
   usd:usd.cells.get('2026-12-26'),closedDop,cardDueMap:t.cs('due-26','DOP').dueMap};
  t.go('mobilehub');
  return result;
 });
 assert.equal(decemberResult.dec26.billed,1700042);
 assert.equal(decemberResult.dec26.projected,1579);
 assert.equal(decemberResult.usd.billed,3705);
 assert.equal(decemberResult.jan14.projected,12200013);
 assert.equal(decemberResult.jan26.projected,4321);
 assert.equal(decemberResult.dec26.items.find(o=>o.cardId==='due-26').credits,300006);
 assert.deepStrictEqual(decemberResult.closedDop,Object.fromEntries(Object.entries(decemberResult.cardDueMap).map(([date,amount])=>[date,Math.round(amount*100)])));
 await december.locator('.vx2-horizon').tap();
 const due26=december.locator('[data-hz-cell="2026-12-26"]');
 assert.deepStrictEqual(await due26.locator('[data-hz-money]').allInnerTexts(),['19,239.21']);
 assert.ok(!(await due26.innerText()).includes('122,000'));
 assert.ok(!/estimad/i.test(await december.locator('[data-hz-root]').innerText()));
 await due26.tap();
 const decPanel=await december.locator('.hz-side').innerText();
 assert.match(decPanel,/Fecha límite de pago\s+26 dic de 2026/);
 assert.match(decPanel,/Corte del 0?6 dic de 2026/);
 assert.match(decPanel,/Corte del 22 dic de 2026/);
 // Diciembre pagado: el dinero que entra el 15 y 30 se arrastra a enero.
 await december.keyboard.press('Escape');
 await december.evaluate(()=>{
  const db=__T.dbg();
  db.cards=[{id:'carry',name:'Tarjeta',cutDay:26,dueDay:14,opened:'2026-11-01'}];
  db.transactions=[
   {id:'old-charge',cardId:'carry',date:'2026-11-25',amount:5000,type:'card_charge',currency:'DOP'},
   {id:'paid',cardId:'carry',date:'2026-12-10',amount:5000,type:'card_payment',currency:'DOP'},
   {id:'new-charge',cardId:'carry',date:'2026-12-10',amount:30000,type:'card_charge',currency:'DOP'}
  ];
  db.accounts=[];db.incomeSchedules=[];db.loans=[];db.personalLoans=[];db.extraIncomes=[];db.statements=[];db.recurring=[];db.smart360={planned:[]};__T.inv();
 });
 const janBefore=await december.evaluate(()=>__T.hz('DOP').cells.get('2027-01-14').missing);
 assert.equal(janBefore,3000000,'sin ingresos, enero requiere RD$30,000');
 await december.evaluate(()=>{
  const db=__T.dbg();
  db.smart360.planned=[
   {id:'pay-15',kind:'income',name:'Quincena 15',amount:10000,currency:'DOP',date:'2026-12-15'},
   {id:'pay-30',kind:'income',name:'Quincena 30',amount:15000,currency:'DOP',date:'2026-12-30'},
   {id:'cash-only',kind:'expense',name:'Compromiso efectivo',amount:3000,currency:'DOP',date:'2026-12-20'}
  ];__T.inv();
 });
 const carry=await december.evaluate(()=>{const h=__T.hz('DOP'),c=h.cells.get('2027-01-14');return {payment:c.billed+c.projected,missing:c.missing,alloc:c.items[0].alloc.map(a=>[a.lot.key,a.cents]),dec:h.totals.get('2026-12')}});
 assert.deepStrictEqual(carry,{payment:3000000,missing:800000,alloc:[['plan:pay-15:2026-12-15',700000],['plan:pay-30:2026-12-30',1500000]],dec:{billed:0,projected:0,missing:0}},'ingresos de diciembre cubren enero, descontando otros compromisos, sin reducir deuda antes de registrar pago');
 for(const currency of ['DOP','USD','all']){
  await december.locator('[data-hz-ccy="'+currency+'"]').click();
  const months=await december.locator('.hz-col').evaluateAll(cols=>cols.map(col=>{
   const amount=s=>Math.round(Number(s.replace(/[^0-9.]/g,''))*100);
   const dd=col.querySelectorAll('.hz-col-kpi dd'),total=col.querySelectorAll('tfoot td');
   const rows=[...col.querySelectorAll('tbody tr')].filter(row=>row.querySelector('.hz-amt'));
   return {pay:amount(dd[0].textContent),missing:amount(dd[2].textContent),total:amount(total[0].textContent),totalMissing:amount(total[1].textContent),
    sum:rows.reduce((n,row)=>n+amount(row.querySelector('.hz-amt').textContent),0),sumMissing:rows.reduce((n,row)=>n+amount(row.querySelector('.hz-miss').textContent),0)};
  }));
  for(const m of months){assert.equal(m.pay,m.total,currency+': KPI a pagar = total');assert.equal(m.missing,m.totalMissing,currency+': KPI faltante = total');assert.equal(m.total,m.sum,currency+': total = suma días');assert.equal(m.totalMissing,m.sumMissing,currency+': faltante = suma días')}
  assert.equal(months[0].pay,0,'diciembre no tiene pagos de tarjeta');
  assert.equal(months[0].missing,0,'diciembre no tiene faltante de tarjeta');
  assert.equal(months[1].missing,currency==='USD'?0:800000,'el excedente de diciembre reduce el faltante de enero');
 }
 // Nómina parcial: el depósito real cuenta en el ingreso mensual, pero no dos veces en liquidez.
 const incomeCheck=await december.evaluate(()=>{
  const t=__T,db=t.dbg();
  db.accounts=[{id:'salary-account',name:'Nómina',kind:'checking',currency:'DOP',opening:0,opened:'2026-01-01'}];
  db.incomeSchedules=[{id:'salary',name:'Salario',kind:'informal',active:true,grossMonthly:20000,frequency:'semi_monthly',nextDue:'2026-12-15',currency:'DOP',accountId:'salary-account'}];
  db.transactions.push(
   {id:'partial-pay',type:'income',amount:2000,date:'2026-12-12',currency:'DOP',accountId:'salary-account',incomeScheduleId:'salary',incomeOccurrenceDate:'2026-12-15',incomeOccurrenceExpected:10000,incomeOccurrenceCompleted:false,scheduleKey:'income:salary:2026-12-15:part:1'},
   {id:'received-bonus',type:'income',amount:4000,date:'2026-12-11',currency:'DOP',accountId:'salary-account',extraIncomeId:'bonus'},
   {id:'archived-charge',type:'card_charge',amount:123.45,date:'2026-12-10',currency:'DOP',cardId:'archived'}
  );
  db.extraIncomes=[{id:'bonus',kind:'bonus',currency:'DOP',net:4000,expectedDate:'2026-12-20'}];
  db.smart360.planned=[];
  db.cards.push({id:'zero',name:'Sin deuda',cutDay:26,dueDay:14,opened:'2026-11-01'},{id:'archived',name:'Archivada pendiente',archived:true,cutDay:26,dueDay:14,opened:'2026-11-01'});
  t.inv();const h=t.hz('DOP');
  return {income:h.byMonth.get('2026-12').income,liquidity:h.liquidity,
   decSources:h.incomes.filter(x=>x.date.startsWith('2026-12')).map(x=>[x.key,x.cents]),
   archived:h.obligations.find(o=>o.cardId==='archived')?.cents};
 });
 assert.deepStrictEqual(incomeCheck,{income:2400000,liquidity:600000,decSources:[['income:salary:2026-12-15',800000],['income:salary:2026-12-31',1000000]],archived:12345},'ingreso mensual completo; nómina neta pendiente y depósitos reales sin duplicarlos');
 await december.locator('[data-hz-ccy="DOP"]').click();
 await december.locator('[data-hz-cards] summary').click();
 assert.equal(await december.locator('[data-hz-card]').count(),3,'todas las tarjetas, incluso sin deuda');
 assert.match(await december.locator('[data-hz-card="zero"]').innerText(),/Sin pagos/);
 assert.match(await december.locator('[data-hz-card="archived"]').innerText(),/123\.45/);
  await br.close();console.log('OK: Horizonte financiero · '+engine);
})().catch(e=>{console.error(e);process.exit(1)});
