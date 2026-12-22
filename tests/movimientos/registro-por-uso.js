'use strict';
/* Registrar gasto/ingreso (PC): la categoría y el medio de pago más usados vienen seleccionados por defecto, las atajos de categoría siguen
   el uso real, y con cualquier zoom el diálogo cabe en la ventana (encabezado y botones siempre visibles, solo el cuerpo se desplaza).
   Uso: node tests/movimientos/registro-por-uso.js (REG_BROWSER=webkit) */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('../harness.js');
process.env.EXTRA_T="usage:()=>({g:v1300Usage('gasto'),i:v1300Usage('ingreso')})";
(async()=>{const b=await (process.env.REG_BROWSER==='webkit'?webkit:chromium).launch();let n=0;delete process.env.TOUCH;
 try{for(const [w,h] of [[1422,800],[1280,720],[1138,640],[853,480]]){
  const {p,ctx}=await open(b,w,h);const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.evaluate(()=>window.__T.go('wallet'));await p.waitForTimeout(500);
  const u=await p.evaluate(()=>window.__T.usage());
  for(const [tab,op,kind] of [['Pagar','Gasto','g'],['Recibir','Ingreso','i']]){
   await p.evaluate(()=>{document.getElementById('modal-root').innerHTML=''});
   await p.locator('.topbar button:has-text("Registrar")').first().click();await p.waitForTimeout(400);
   await p.locator(`.vr-switch:has-text("${tab}")`).click();await p.waitForTimeout(250);
   await p.locator(`#modal-root .vr-operation:has-text("${op}")`).first().click();await p.waitForTimeout(800);
   const r=await p.evaluate(()=>{const f=document.querySelector('#modal-root form.fastx-form'),m=document.querySelector('#modal-root .modal'),foot=f.querySelector('.fastx-bottom-actions'),q=foot.getBoundingClientRect(),mq=m.getBoundingClientRect();
    return {cat:f.elements.category.value,chips:[...f.querySelectorAll('[data-fast-category]:not([data-fast-other])')].map(x=>x.dataset.fastCategory),acc:f.elements.accountId?.value,card:f.elements.cardId?.value,src:f.elements.paymentSource?.value,
     pie:q.bottom<=innerHeight+1&&q.top>=0,modal:mq.top>=-1&&mq.bottom<=innerHeight+1,btn:!!foot.querySelector('[type=submit]')}});
   const top=u[kind].categories[0];
   assert.equal(r.cat,top,`${w}x${h} ${op}: categoría por defecto = la más usada (${top})`);
   assert.deepEqual(r.chips.slice(0,Math.min(3,u[kind].categories.length)),u[kind].categories.slice(0,Math.min(3,u[kind].categories.length)),`${w}x${h} ${op}: atajos en orden de uso`);
   if(kind==='g'){assert.equal(r.src,u.g.preferCard?'card':'account',`${w}x${h}: medio de pago por defecto según uso`);if(u.g.cards[0]&&r.src==='card')assert.equal(r.card,u.g.cards[0],`${w}x${h}: tarjeta más usada`);if(u.g.accounts[0]&&r.src==='account')assert.equal(r.acc,u.g.accounts[0],`${w}x${h}: cuenta más usada`)}
   assert.ok(r.pie&&r.modal&&r.btn,`${w}x${h} ${op}: el diálogo cabe en la ventana y el botón de registrar está a la vista`);
   n++}
  assert.deepEqual(errs,[]);await ctx.close()}
  console.log(`OK: registro por uso y tamaño en ${n} formularios`)}
 finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
