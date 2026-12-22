'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const open=require('../harness');
(async()=>{
 process.env.TOUCH='1';
 const browser=await chromium.launch();
 try{
  const {p}=await open(browser,390,844);
  p.setDefaultTimeout(8000);
  for(const [from,to,sent,received] of [['DOP','USD',5961,100],['USD','DOP',100,5961]]){
   const ids=await p.evaluate(([from,to])=>{
    const t=window.__T,d=t.dbg();
    const find=currency=>{
     let a=d.accounts.find(a=>a.kind==='cash'&&a.currency===currency&&!a.archived);
     if(!a){a={id:'cash-test-'+currency,name:'Efectivo '+currency,kind:'cash',currency,opening:10000};d.accounts.push(a)}
     a.opening=10000;return a.id;
    };
    const source=find(from),target=find(to);t.inv();
    const b=document.createElement('button');
    b.dataset.act='newTransaction';b.dataset.type='transfer';document.body.append(b);b.click();b.remove();
    const state=t.ui().mobileQuickRegister;state.v749Account=source;state.v749ToAccount=target;
    document.querySelector('[data-v749=mode][data-value=transfer]').click();
    return {source,target};
   },[from,to]);
   const before=await p.evaluate(ids=>[ids.source,ids.target].map(id=>__T.fn.getAccountBalance(__T.dbg().accounts.find(x=>x.id===id))),ids);
   await p.locator('#v749Amount').fill(String(sent));
   await p.locator('#v749FxRate').fill('0');
   await p.locator('[data-v749=continue]').click();
   assert.equal(await p.locator('[data-v749-stage=review]').count(),0);
   await p.locator('#v749FxRate').fill('59.61');
   assert.match(await p.locator('#v749FxReceive').innerText(),to==='USD'?/100\.00/:/5,961\.00/);
   await p.locator('[data-v749=continue]').click();
   await p.locator('[data-v749=confirm]').click();
   await p.waitForFunction(ids=>__T.dbg().transactions.some(t=>t.accountId===ids.source&&t.toAccountId===ids.target&&t.fxRate===59.61),ids,{timeout:8000}).catch(async error=>{throw Error(await p.locator('#modal-root').innerText(),{cause:error})});
   const result=await p.evaluate(ids=>({
    tx:__T.dbg().transactions.find(t=>t.accountId===ids.source&&t.toAccountId===ids.target&&t.fxRate===59.61),
    balances:[ids.source,ids.target].map(id=>__T.fn.getAccountBalance(__T.dbg().accounts.find(x=>x.id===id)))
   }),ids);
   assert.equal(result.tx.targetAmount,received);
   assert.equal(result.tx.fxRateSnapshot,59.61);
   const cents=n=>Math.round(n*100);
   assert.deepEqual(result.balances.map(cents),[cents(before[0]-sent),cents(before[1]+received)]);
   console.log(from+' → '+to+' · importe, balances y tasa histórica verificados');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
