/* Movimientos móvil: la cifra grande del mes coincide con Ingresos y Egresos y se oculta al buscar. */
const assert=require('assert');
const {chromium}=require('playwright');
const open=require('../harness.js');
(async()=>{
  process.env.TOUCH='1';
  const b=await chromium.launch();
  const {p}=await open(b,390,844);
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.evaluate(()=>window.__T.go('transactions'));
  await p.waitForSelector('.vmov-kpi');
  const digits=s=>Number(s.replace(/[^\d]/g,''));
  const shown=(await p.locator('.vmov-kpi strong').allTextContents()).map(digits);
  const real=await p.evaluate(()=>{const f=window.__T.fn,m=f.today().slice(0,7);return [Math.round(f.vFlowIncomeMonth(m)),Math.round(f.vExpMonth(m).total)]});
  assert.deepStrictEqual(shown,real);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1,'sin scroll horizontal');
  await p.fill('#searchTx','super');
  await p.waitForTimeout(700);
  assert.strictEqual(await p.locator('.vmov-kpi').count(),0,'al buscar no se muestra el total del mes');
  assert.deepStrictEqual(errs,[]);
  await b.close();
  console.log('OK movimientos-resumen');
})();
