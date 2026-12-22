'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const open=require('../harness');

const operations=[
 ['income','income','rgb(23, 115, 69)'],
 ['expense','spend','rgb(172, 36, 56)'],
 ['transfer','transfer','rgb(36, 92, 168)']
];
const openTransaction=(page,type)=>page.evaluate(type=>{
 const action=document.createElement('button');
 action.dataset.act='newTransaction';
 action.dataset.type=type;
 document.body.append(action);
 action.click();
 action.remove();
},type);

async function checkPrimary(page,selector,color){
 const button=page.locator(selector);
 await button.waitFor({state:'visible'});
 const background=await button.evaluate(el=>getComputedStyle(el).background);
 assert.ok(background.includes(color),`Color de ${selector}: ${background}`);
}

async function checkAccent(page,selector,redColor){
 const button=page.locator(selector);
 await button.waitFor({state:'visible'});
 const background=await button.evaluate(el=>getComputedStyle(el).background);
 assert.ok(!background.includes(redColor),`El pago de tarjeta usa el acento de la persona, no el rojo de egreso: ${selector} ${background}`);
}

(async()=>{
 const browser=await chromium.launch();
 try{
  for(const theme of ['light','black']){
   process.env.THEME=theme;
   process.env.TOUCH='1';
   const {p,ctx}=await open(browser,320,820);
   try{
    for(const [type,mode,color] of operations){
     await openTransaction(p,type);
     const entry=p.locator('.v749-layer[data-v749-stage=entry]');
     await p.locator('#v749Amount').fill('550');
     assert.equal(await entry.getAttribute('data-v749-mode'),mode);
     await checkPrimary(p,'[data-v749=continue]',color);
     assert.ok(await entry.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
     if(mode!=='transfer')await p.evaluate(()=>{
      const state=window.__T.ui().mobileQuickRegister;
      state.preset=document.querySelector('[data-v749=quick]')?.dataset.value||state.preset;
     });
     await p.locator('[data-v749=continue]').click();
     const review=p.locator('.v749-layer[data-v749-stage=review]');
     await review.waitFor({state:'visible'});
     assert.equal(await review.getAttribute('data-v749-mode'),mode);
     await checkPrimary(p,'[data-v749=confirm]',color);
     if(mode!=='transfer'){
      const icon=review.locator('.v1004-cat-icon');
      const surface=await icon.evaluate(el=>{
       const css=getComputedStyle(el);
       return [css.backgroundColor,css.borderTopWidth,css.boxShadow];
      });
      assert.deepEqual(surface,['rgba(0, 0, 0, 0)','0px','none']);
     }

     assert.ok(await review.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
     await p.evaluate(()=>closeModal());
    }
    await openTransaction(p,'card_payment');
    await checkAccent(p,'.studio-next:visible',operations[1][2]);
    await p.locator('.studio-next:visible').click();
    await checkAccent(p,'.form-foot button[type=submit]:visible',operations[1][2]);
    await p.evaluate(()=>closeModal());
    for(const type of ['payLoan','extraLoan']){
     await p.evaluate(type=>{
      const action=document.createElement('button');
      action.dataset.act=type;
      action.dataset.id=window.__T.dbg().loans[0].id;
      document.body.append(action);
      action.click();
      action.remove();
     },type);
     await checkPrimary(p,'[data-v83-pay-next]:visible',operations[1][2]);
     await p.evaluate(()=>closeModal());
    }
    console.log('Colores de captura y confirmación correctos a 320 px en '+theme);
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
