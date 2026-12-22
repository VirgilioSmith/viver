'use strict';

const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {Servidor}=require('../lib-servidor');
process.env.MOCKFILE='mock-servidor.js';
process.env.NOBOOT='1';
process.env.FREEZE='2026-12-14T12:00:00Z';
const open=require('../harness');

async function waitSaved(page){
 await page.waitForFunction(()=>{
  const state=window.__T.sync();
  return state.active&&!state.dirty&&!state.saving&&!state.conflict;
 });
}
async function historicalDrafts(browser,{width,theme}){
 process.env.THEME=theme;
 if(width<791)process.env.TOUCH='1';else delete process.env.TOUCH;
 const server=new Servidor();
 const {ctx,p}=await open(browser,width,850,c=>c.exposeFunction('__srv',(op,data)=>
  op==='rpc'?server.rpc(data,'A'):server.read(data)));
 p.setDefaultTimeout(12000);
 const errors=[];p.on('pageerror',error=>errors.push(error.message));
 try{
  await waitSaved(p);
  const before=await p.evaluate(theme=>{
   const t=window.__T,db=t.dbg();
   db.settings.theme=theme;
   const draft=(date,note)=>({id:crypto.randomUUID(),origin:'inbox',status:'unclassified',created:date+'T11:00:00.000Z',
    formId:'transactionForm',values:{type:'expense',date,note,amount:5.05,currency:'DOP'}});
   db.pendingOperations.push(draft('2026-12-13','Ayer de prueba'),draft('2026-12-12','Anterior de prueba'));
   db.cards=[];
   db.accounts.forEach(a=>{a.opening=1000;a.opened='2026-01-01';});
   t.persist();t.go('overview');
   return db.transactions.length;
  },theme);
  await waitSaved(p);
  const pending=server.doc().pendingOperations.find(x=>x.values.note==='Ayer de prueba');
  assert.ok(pending,'borrador histórico sincronizado');
  assert.equal(await p.locator('.home-inbox,[data-act="openMovementInbox"],#movementInboxCapture').count(),0,'Inicio sin Bandeja');
  await p.evaluate(()=>{const t=window.__T;Object.assign(t.ui(),{reviewFilter:'drafts',txPeriod:'all',bankScope:'all',transType:'all',v361Category:'all',search:'',ledgerProducts:[],ledgerCurrency:'all'});t.go('register')});
  assert.equal(await p.locator('#page [data-act="openMovementInbox"]').count(),0,'Movimientos sin Bandeja');
  await p.locator('.v221-draft-row:visible,.v708-draft-row:visible').filter({hasText:'Ayer de prueba'}).locator('[data-act="pendingConfirm"]').click();
  assert.equal(await p.evaluate(()=>window.__T.ui().page),'register','clasificar desde Movimientos');
  const form=p.locator('#transactionForm');
  await p.waitForFunction(()=>document.querySelector('#transactionForm [name="note"]')?.value==='Ayer de prueba');
  assert.equal(await form.locator('[name=category]').inputValue(),'');
  await form.locator('[data-fast-category]').first().click();
  await form.locator('button[type=submit]').click();
  await waitSaved(p);
  const posted=server.doc().transactions.find(x=>x.id===pending.id);
  assert.ok(posted,'borrador contabilizado con identidad original');
  assert.equal(posted.amount,5.05);
  assert.equal(posted.currency,'DOP');
  assert.equal(posted.created,pending.created);
  assert.ok(posted.category);
  assert.ok(!server.doc().pendingOperations.some(x=>x.id===pending.id));
  assert.ok(server.doc().pendingOperations.some(x=>x.values.note==='Anterior de prueba'),'otro borrador intacto');
  assert.equal(server.doc().transactions.length,before+1);
  assert.deepEqual(errors,[],'sin errores de página');
 }finally{
  await ctx.close();
 }
}

(async()=>{
 const engine=process.env.DRAFT_BROWSER==='webkit'?webkit:chromium;
 const executablePath=process.env.DRAFT_EXECUTABLE;
 const browser=await engine.launch(executablePath?{executablePath}:{});
 try{
  await historicalDrafts(browser,{width:320,theme:'black'});
  await historicalDrafts(browser,{width:1440,theme:'light'});
  console.log('Borradores históricos conservados y clasificables desde Movimientos; sin Bandeja en Inicio.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
