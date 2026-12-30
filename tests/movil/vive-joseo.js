'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const open=require('../harness');
(async()=>{
 const browser=await chromium.launch();
 try{
  for(const width of [1440,390]){
   const {ctx,p}=await open(browser,width,width===390?844:900);
   try{
    await p.evaluate(()=>{localStorage.setItem('vive.mode.v1','joseo');localStorage.removeItem('vive.seenj.v1');window.ViveModule.open()});
    const reader=p.locator('#vive-reader');
    assert.equal(await reader.locator('[data-vive-mode]').count(),0,'El switch viver/Joseo no debe existir');
    const seen=new Set(),cats=new Set();
    for(let i=0;i<40;i++){
     cats.add(await reader.locator('.vive-reader-category').innerText());
     const phrase=await reader.locator('.vive-reader-copy').innerText();
     assert.ok(phrase.trim(),'Frase vacía');
     seen.add(phrase);
     await reader.locator('[data-vive-next]').click();
    }
    assert.ok(seen.size>=30,'Variedad de frases');
    assert.ok(cats.has('Joseo')&&cats.has('Bienestar y salud'),'Las frases de Joseo siguen en la mezcla: '+[...cats]);
   }finally{await ctx.close()}
  }
  console.log('Frases: sin switch, mezcla de categorías verificada.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
