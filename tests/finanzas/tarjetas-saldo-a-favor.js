'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {Servidor}=require('../lib-servidor');
process.env.EXTRA_T='saveCardPayment:saveTx,cardChanges:tx=>v405Changes({}, {transactions:[tx]}),cardDecode:v405Unflatten';
const open=require('../harness');

(async()=>{
 const browser=await chromium.launch();
 try{
  const {p}=await open(browser,390,844);
  const result=await p.evaluate(()=>{
   const t=window.__T,d=t.dbg(),c=d.cards[0],a=d.accounts.find(x=>x.currency==='DOP');
   const date=t.fn.today();
   Object.assign(c,{openingDOP:50,openingUSD:12.34,limitDOP:5000,limitUSD:200,opened:date});
   d.transactions=[];d.statements=[];a.opening=1000;t.inv();
   t.saveCardPayment({type:'card_payment',flowMode:'cardpay',cardPaymentMode:'custom',cardId:c.id,accountId:a.id,date,amount:100,currency:'DOP',paymentChannel:'presencial',paymentTaxable:'no',paymentFee:0});
   const payment=d.transactions[0];t.inv();
   const status=currency=>{const s=t.cs(c.id,currency);return [s.balance,s.debt,s.available,s.credit]};
   const credited=status('DOP'),usd=status('USD');
   d.transactions.push({id:'consume',type:'card_charge',cardId:c.id,date,amount:19.99,currency:'DOP'});t.inv();
   return {credited,usd,later:status('DOP'),account:t.fn.getAccountBalance(a),payment,changes:t.cardChanges(payment)};
  });
  assert.deepEqual(result.credited,[-50,0,5050,50]);
  assert.deepEqual(result.usd,[12.34,12.34,187.66,0]);
  assert.deepEqual(result.later,[-30.01,0,5030.01,30.01]);
  assert.equal(result.account,900);
  const server=new Servidor();
  assert.equal((await server.rpc({p_expected_revision:0,p_client_version:1,p_changes:result.changes},'test')).data,1);
  const rows=server.read({table:'finance_values'}).data;
  assert.deepEqual(await p.evaluate(r=>__T.cardDecode(r),rows),result.payment);
  console.log('Pago de RD$100, saldo a favor, disponible, consumo posterior, US$ y persistencia simulada verificados.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
