/* Beneficios móvil: una sola vista al entrar desde Wallet, y una anualidad cargada se puede marcar como pagada con un pago registrado. */
const assert=require('assert');
const {chromium}=require('playwright');
const open=require('../harness.js');
(async()=>{
  process.env.TOUCH='1';
  const b=await chromium.launch();
  const {p}=await open(b,390,844);
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  const card=await p.evaluate(()=>{const db=window.__T.dbg(),c=db.cards[0],d=window.__T.fn.today();
    db.transactions.push({id:'t-anual',created:new Date().toISOString(),type:'card_charge',cardId:c.id,currency:'DOP',date:d,amount:3500,category:'Deudas e impuestos',subcategory:'Anualidad / membresía',chargeKind:'annual_fee',v144CardCost:true,note:'Anualidad'},
      {id:'t-pago',created:new Date().toISOString(),type:'card_payment',cardId:c.id,accountId:db.accounts[0].id,currency:'DOP',date:d,amount:5000});
    window.__T.go('wallet');return String(c.id)});
  await p.waitForTimeout(900);
  await p.locator('[data-v144-action="open-benefits"]:visible').first().click();
  await p.waitForSelector('.vbm');
  assert.strictEqual(await p.locator('.wallet-benefits-cards,.wallet-benefits-ledger,.v371-card-return').count(),0,'sin la vista vieja');
  assert.strictEqual(await p.locator('.vbm').count(),1);
  assert.strictEqual(await p.locator('.vbm-actions button').count(),2);
  await p.locator(`[data-vbm-card="${card}"] summary`).click();
  await p.locator('[data-v144-action="settle-cost"]:visible').click();
  await p.locator('#v144SettleForm select[name=paymentId]').selectOption('t-pago');
  await p.locator('#v144SettleForm button[type=submit]').click();
  await p.waitForTimeout(900);
  assert.strictEqual(await p.evaluate(()=>window.__T.dbg().transactions.find(t=>t.id==='t-anual').v144SettledVia),'t-pago');
  assert.strictEqual(await p.locator('[data-v144-action="settle-cost"]').count(),0);
  assert.ok((await p.locator('.vbm-split').innerText()).includes('3,500'),'Pagado se ve arriba');
  assert.ok((await p.locator(`[data-vbm-card="${card}"] .vbm-detail dl`).textContent()).includes('3,500'),'la anualidad cargada se ve en la tarjeta');
  assert.ok(!(await p.locator(`[data-vbm-card="${card}"] summary`).innerText()).includes('Sin anualidad'));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1,'sin scroll horizontal');
  await p.evaluate(()=>window.__T.go('banks'));
  await p.waitForSelector('.vBanks-mobile-return');
  assert.ok(/Pagado\s*RD\$\s*3,500/i.test(await p.locator('.vBanks-mobile-return').innerText()),'afuera se ve lo pagado');
  assert.deepStrictEqual(errs,[]);
  await b.close();
  console.log('OK beneficios-anualidad');
})();
