/* Atrás/Adelante del navegador recorren las páginas, cierran ventanas sin salir de viver y no pierden lo escrito. */
const open=require('../harness');const pw=require('playwright');const assert=require('assert');process.env.THEME='light';let n=0;
(async()=>{const b=await pw.chromium.launch();
for(const M of [false,true]){if(M)process.env.TOUCH='1';else delete process.env.TOUCH;const {p}=await open(b,M?390:1440,M?844:900);p.on('pageerror',e=>assert.fail(e.message));
const st=()=>p.evaluate(()=>window.__T.ui().page+(window.__T.ui().incDetail||'')+' m'+document.querySelector('#modal-root').children.length+' vn'+history.state?.vn);
const eq=async(t,w)=>{const x=await st();assert.ok(x.startsWith(w),`${M?'móvil':'PC'} · ${t}: ${x}, se esperaba ${w}`);n++};
const nav=async g=>{await p.evaluate(g=>{const x=document.createElement('button');x.dataset.act='navigate';x.dataset.id=g;document.body.append(x);x.click();x.remove()},g);await p.waitForTimeout(500)};
const act=async(a,ds={})=>{await p.evaluate(([a,ds])=>{const x=document.createElement('button');x.dataset.act=a;Object.assign(x.dataset,ds);document.querySelector('#page').append(x);x.click();x.remove()},[a,ds]);await p.waitForTimeout(700)};
const back=async()=>{await p.evaluate(()=>history.back());await p.waitForTimeout(600)};const fwd=async()=>{await p.evaluate(()=>history.forward());await p.waitForTimeout(600)};
await eq('inicio','overview m0');await act('guidedFlow',{mode:'spend'});await eq('ventana en la primera','overview m1');assert.ok(await p.evaluate(()=>document.getElementById('modal-root').contains(document.activeElement)),'el foco entra en la ventana');await back();await eq('atrás cierra ventana','overview m0');
await nav('banks');await nav('register');await nav('income');await back();await eq('atrás','register');await back();await eq('atrás','banks');await fwd();await eq('adelante','register');
await nav('income');await act('incDetail',{id:'formal'});await eq('detalle','incomeformal');await nav('budget');await back();await eq('atrás a detalle','incomeformal');await back();await eq('atrás a ingresos','income m0');
await act('guidedFlow',{mode:'spend'});const a=await p.$(M?'#v749Amount':'#modal-root [name=amount]');await a.click();await p.keyboard.type('125');await p.keyboard.press('Escape');await p.waitForTimeout(400);const q=()=>p.evaluate(()=>document.querySelector('.v1011-dialog')?.innerText.replace(/\n+/g,' / '));assert.match(await q()||'',/Descartar lo escrito/);await eq('sigue abierta','income m1');
await p.click('.v1011-cancel');await p.waitForTimeout(300);await eq('seguir editando','income m1');assert.match(await p.evaluate(M=>document.querySelector(M?'#v749Amount':'#modal-root [name=amount]').value,M),/^125/);
await back();assert.ok(await q(),'Atrás con datos pregunta antes');await p.click('.v1011-ok');await p.waitForTimeout(500);await eq('descartar','income m0');
await act('guidedFlow',{mode:'spend'});await p.keyboard.press('Escape');await p.waitForTimeout(400);await eq('Escape sin datos cierra','income m0');
await p.context().close()}
console.log('historial-atras: OK ('+n+' comprobaciones)');await b.close()})().catch(e=>{console.error(e.message);process.exit(1)});
