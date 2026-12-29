/* Cerrar una cuenta: conserva movimientos y saldos pasados, mueve el saldo pendiente, sale de los registros nuevos,
   no cambia de cuenta un movimiento antiguo al editarlo y se puede reabrir. BROWSER=webkit para el motor de Safari. */
'use strict';
const assert=require('node:assert/strict'),pw=require('playwright'),open=require('../harness');
(async()=>{
 const b=await pw[process.env.BROWSER||'chromium'].launch();
 for(const [name,w,h] of [['móvil',390,844],['PC',1366,820]]){
  if(w<791)process.env.TOUCH='1';else delete process.env.TOUCH;
  const {p}=await open(b,w,h);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const act=(act,data={})=>p.evaluate(([act,data])=>{const x=document.createElement('button');x.dataset.act=act;Object.assign(x.dataset,data);document.querySelector('#page').append(x);x.click();x.remove()},[act,data]);
  const state=()=>p.evaluate(()=>{const db=window.__T.dbg(),F=window.__T.fn,a=db.accounts.find(x=>x.name==='Cuenta principal'),o=db.accounts.find(x=>x.name==='Ahorro estratégico'),
   total=d=>db.accounts.filter(x=>x.currency==='DOP').reduce((n,x)=>n+Math.round(F.getAccountBalance(x,d)*100),0);
   return {id:a.id,to:o.id,archived:!!a.archived,closedOn:a.closedOn||null,balance:F.getAccountBalance(a),past:F.getAccountBalance(a,F.plusMonths(F.today(),-2)),other:F.getAccountBalance(o),total:total(F.today()),txs:db.transactions.length,today:F.today(),
    income:db.transactions.find(t=>t.type==='income'&&t.accountId===a.id).id,pay:db.transactions.find(t=>t.type==='card_payment'&&t.accountId===a.id).id,old:JSON.stringify(db.transactions.filter(t=>!/^Cierre de cuenta/.test(t.note||'')))}});
  await p.evaluate(()=>{document.querySelector('#v10-sync-veil')?.remove();window.__T.go('banks')});
  const variation=()=>p.evaluate(()=>[...document.querySelectorAll('#page .vdelta-row')].filter(e=>e.getClientRects().length).map(e=>e.innerText.replace(/\s+/g,' ')).join(' | '));
  await p.waitForTimeout(500);const before=await variation();assert.match(before,/\d/);
  const s0=await state();assert.ok(s0.balance>0);
  await act('productArchive',{kind:'account',id:s0.id});await p.waitForSelector('#accountCloseForm');
  assert.match(await p.locator('.account-close-warn').innerText(),/Internet hogar/,'avisa de los pagos ligados');
  // Sin destino o con fecha anterior al último movimiento no se cierra.
  await p.evaluate(()=>{const f=document.querySelector('#accountCloseForm');f.noValidate=true;f.requestSubmit()});
  assert.equal((await state()).archived,false,'exige destino para el saldo');
  await p.evaluate(to=>{const f=document.querySelector('#accountCloseForm');f.elements.targetId.value=to;f.elements.closedOn.value='2020-01-01';f.requestSubmit()},s0.to);
  assert.equal((await state()).archived,false,'rechaza una fecha anterior a sus movimientos');
  await p.evaluate(d=>{const f=document.querySelector('#accountCloseForm');f.elements.closedOn.value=d;f.requestSubmit()},s0.today);
  await p.waitForFunction(()=>!document.querySelector('#accountCloseForm'));
  const s1=await state();
  assert.equal(s1.archived,true);assert.equal(s1.closedOn,s0.today);assert.equal(s1.balance,0);
  assert.equal(s1.past,s0.past,'saldo pasado intacto');assert.equal(s1.old,s0.old,'movimientos intactos');assert.equal(s1.total,s0.total,'el dinero total no cambia');
  assert.equal(s1.txs,s0.txs+1);assert.equal(Math.round((s1.other-s0.other)*100),Math.round(s0.balance*100));
  await p.waitForTimeout(500);assert.equal(await variation(),before,'las comparaciones con el mes anterior no cambian');
  // Editar movimientos antiguos: la cuenta cerrada sigue seleccionada. Registros nuevos: no aparece.
  const pc=w>790;
  for(const id of pc?[s0.income,s0.pay]:[s0.pay]){
   await act('editTransaction',{id});await p.waitForSelector('#transactionForm');
   assert.equal(await p.locator('#transactionForm [name=accountId]').inputValue(),s0.id,'el movimiento conserva su cuenta');
   await act('closeModal');
  }
  if(!pc){ // el editor móvil pasa por la hoja de confirmación
   await act('editTransaction',{id:s0.income});await p.waitForSelector('.v749-layer');
   assert.match(await p.locator('.v749-layer').innerText(),/Cuenta principal/);
   await p.evaluate(()=>document.querySelector('[data-v749="continue"]').click());await p.waitForTimeout(500);
   await p.waitForSelector('[data-v749-stage=review]');
   assert.equal(await p.evaluate(()=>document.querySelector('#transactionForm')?.elements.accountId.value),s0.id,'confirmación móvil conserva la cuenta');
   await p.evaluate(()=>{document.querySelector('#modal-root').innerHTML='';document.querySelectorAll('.v749-layer,.v749-review-overlay').forEach(x=>x.remove())});
  }else{
   await act('guidedFlow',{mode:'income'});await p.waitForSelector('#transactionForm');
   assert.ok(!(await p.locator('#transactionForm [name=accountId] option').evaluateAll(o=>o.map(x=>x.value))).includes(s0.id),'no se ofrece en registros nuevos');
   await act('closeModal');
  }
  // Guardar de verdad la corrección de un movimiento antiguo: conserva cuenta e importe.
  const saved=id=>p.evaluate(id=>{const t=window.__T.dbg().transactions.find(t=>t.id===id);return [t.accountId,t.amount,!!t.editedAt]},id);
  const amount=(await saved(s0.income))[1];
  await act('editTransaction',{id:s0.income});
  if(!pc){await p.waitForSelector('.v749-layer');await p.evaluate(()=>document.querySelector('[data-v749="continue"]').click());await p.waitForSelector('[data-v749-stage=review]')}
  await p.waitForSelector('#transactionForm',{state:'attached'});
  await p.evaluate(()=>{const f=document.querySelector('#transactionForm');const c=document.querySelector('[data-v749="confirm"]');c?c.click():f.requestSubmit()});
  await p.waitForFunction(id=>window.__T.dbg().transactions.find(t=>t.id===id).editedAt,s0.income,{timeout:8000});
  assert.deepEqual(await saved(s0.income),[s0.id,amount,true]);
  await p.evaluate(()=>{document.querySelector('#modal-root').innerHTML=''});
  // Sigue consultable en la lista de cerradas y se puede reabrir.
  await p.evaluate(()=>window.__T.go('banks'));await act('banksPcProducts',{id:'accounts'});
  assert.match(await p.locator('.vBanks-closed summary').innerText(),/Cuentas cerradas \(1\)/);
  await p.locator('.vBanks-closed summary').click();if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/cerrada-lista-${w}.png`});
  await p.locator('.vBanks-closed .vBanksPc-product').click();
  assert.match(await p.locator('.vbd').innerText(),/CUENTA CERRADA/i);assert.ok(await p.locator('.vbd-tx li').count()>3,'historial visible');
  if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/cerrada-detalle-${w}.png`});
  await p.locator('.vbd-actions [data-act=productArchive]').click();
  const s2=await state();assert.equal(s2.archived,false);assert.equal(s2.closedOn,null);assert.equal(s2.past,s0.past);
  assert.deepEqual(errors,[]);console.log('OK cerrar cuenta · '+name);await p.context().close();
 }
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
