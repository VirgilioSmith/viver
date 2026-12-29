/* Reglas de corte de tarjeta: fechas, facturado, pendiente por corte, vencido, mínimo y anualidad del año.
   Ejecutar: node tests/finanzas/cortes.js  (CORTES_BROWSER=webkit para el motor de Safari) */
process.env.FREEZE='2026-12-29T16:00:00Z';process.env.TOUCH='1';
const assert=require('node:assert/strict'),pw=require('playwright'),open=require('../harness.js');
(async()=>{
 const b=await pw[process.env.CORTES_BROWSER||'chromium'].launch();
 try{
  const {p}=await open(b,390,844),errores=[];p.on('pageerror',e=>errores.push(e.message));
  /* 1 · Calendario */
  assert.deepEqual(await p.evaluate(()=>{const F=window.__T.fn;return [
   F.cutFor('2026-12-26',26),F.cutFor('2026-12-27',26),F.cutFor('2027-02-10',31),F.cutFor('2028-02-29',30),F.lastCutAt('2026-12-25',26),F.lastCutAt('2027-03-01',31),
   F.cardDue('2026-12-26',20),F.cardDue('2026-12-07',2),F.cardDue('2026-12-05',28),F.cardDue('2027-01-31',30)]}),
   ['2026-12-26','2027-01-26','2027-02-28','2028-02-29','2026-11-26','2027-02-28','2027-01-20','2027-01-02','2026-12-28','2027-02-28']);
  /* 2 · Escenarios: corte 26, pago 20; hoy 29-dic-2026 */
  const caso=(tx,extra={})=>p.evaluate(([tx,extra])=>{
   const T=window.__T,d=T.dbg(),c=d.cards[0];
   Object.assign(c,{cutDay:26,dueDay:20,opened:'2026-09-01',openingDOP:0,openingBilledDOP:0,openingUSD:0,openingBilledUSD:0,minPct:5,minFloor:0},extra);
   d.ruleVersions=[];d.transactions=tx.map(([type,date,amount],i)=>({id:'c'+i,created:date+'T12:00:00Z',type,cardId:c.id,currency:'DOP',date,amount,category:'Hogar'}));T.inv();
   const s=T.cs(c.id,'DOP');
   return {billed:s.billed,unbilled:s.unbilled,overdue:s.overdue,credit:s.credit,due:s.nextDue,min:s.minimum,ciclos:Object.fromEntries(s.cycleLedger.cycles.map(x=>[x.cutDate.slice(5),[x.amount,x.pending,x.status]])),
    suma:s.cycleLedger.latest?.pending}},[tx,extra]);
  const base=[['card_charge','2026-10-10',1000],['card_charge','2026-11-26',2000],['card_charge','2026-11-27',3000],['card_charge','2026-12-28',400]];
  let r=await caso([...base,['card_payment','2026-11-10',1000],['card_payment','2026-12-15',2000]]);
  assert.deepEqual([r.billed,r.unbilled,r.overdue,r.due,r.min],[3000,400,0,'2027-01-20',150]);
  assert.deepEqual([r.ciclos['10-26'],r.ciclos['11-26'],r.ciclos['12-26']],[[1000,0,'Pagado'],[2000,0,'Pagado'],[3000,3000,'Pendiente']],'el pago posterior al corte lo salda');
  r=await caso([...base,['card_payment','2026-11-10',1000],['card_payment','2026-12-15',500]]);
  assert.deepEqual([r.billed,r.overdue,r.due,r.suma],[4500,1500,'2026-12-20',4500],'parcial: el resto queda vencido');
  assert.deepEqual([r.ciclos['11-26'],r.ciclos['12-26']],[[2000,1500,'Vencido'],[4500,4500,'Pendiente']],'el corte siguiente arrastra lo no pagado');
  r=await caso([...base,['card_payment','2026-12-27',7000]]);
  assert.deepEqual([r.billed,r.unbilled,r.overdue,r.credit,r.due,r.suma],[0,0,0,600,null,0],'saldo a favor');
  r=await caso([],{opened:'2026-11-26',openingDOP:900,openingBilledDOP:300});
  assert.deepEqual([r.ciclos['11-26'],r.ciclos['12-26'],r.billed],[[300,300,'Vencido'],[900,900,'Pendiente'],900],'alta el mismo día de corte');
  r=await caso(base.slice(2,3),{minFloor:500});
  assert.equal(r.min,500,'el mínimo respeta el piso');
  /* 3 · Sin facturado se anuncia el próximo corte, no un vencimiento falso */
  await caso([['card_charge','2026-12-28',400]]);
  await p.evaluate(()=>window.__T.go('wallet'));
  await p.evaluate(()=>{const x=document.createElement('button');x.dataset.act='v68WalletGlobalAction';x.dataset.mode='cuts';document.body.append(x);x.click();x.remove()});
  assert.match(await p.locator('.v176-cr-dates').first().innerText(),/Próximo corte 26 ene.*Vence 20 feb/);
  await p.evaluate(()=>{document.getElementById('modal-root').innerHTML=''});
  /* 4 · Anualidad: configurada → informativa → cargada; el retorno solo descuenta lo pagado */
  const anual=(hist,tx)=>p.evaluate(([hist,tx])=>{const T=window.__T,d=T.dbg();d.cards=d.cards.slice(0,1);const c=d.cards[0];Object.assign(c,{annualFeeAmount:3600,annualFeeCurrency:'DOP',annualFeeHistory:hist});d.transactions=tx.map(t=>({cardId:c.id,currency:'DOP',category:'Deudas e intereses',...t}));T.inv();T.go('wallet');
   const q=document.querySelector('.v371-return-tile');return [q.querySelector('strong').textContent,q.querySelector('em').textContent]},[hist,tx]);
  assert.deepEqual(await anual([],[]),['RD$3,600.00','Pagado RD$0.00']);
  assert.deepEqual(await anual([{id:'h',kind:'annual_fee',date:'2026-12-28',amount:3500,currency:'DOP'}],[]),['RD$3,500.00','Pagado RD$0.00']);
  assert.deepEqual(await anual([],[{id:'f',type:'card_charge',date:'2026-12-01',amount:3700,chargeKind:'annual_fee',v144SettledVia:'g'},{id:'g',type:'card_payment',date:'2026-12-02',amount:3700}]),['RD$3,700.00','Pagado RD$3,700.00']);
  assert.deepEqual(errores,[]);
  console.log('OK: reglas de corte y anualidad del año');
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exit(1)});
