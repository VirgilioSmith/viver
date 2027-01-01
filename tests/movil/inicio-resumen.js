/* Inicio móvil: la cabecera estilo Salud suma lo mismo que el flujo del mes y conserva todas las secciones. */
const assert=require('assert'),{chromium}=require('playwright'),open=require('../harness.js');
(async()=>{const b=await chromium.launch();process.env.TOUCH='1';
 for(const [theme,w] of [['light',390],['black',320]]){process.env.THEME=theme;const {p}=await open(b,w,844),errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.evaluate(()=>{window.__T.ui().month=window.__T.fn.plusMonths(window.__T.fn.today(),-1).slice(0,7);window.__T.go('overview')});
  await p.waitForSelector('.vsa');
  const m=await p.evaluate(()=>{const t=window.__T,x=t.ui().month;return {expense:t.fn.vExpMonth(x).total,income:t.fn.vFlowIncomeMonth(x)}});
  for(const [kind,total] of [['expense',m.expense],['income',m.income],['net',m.income-m.expense]]){
   await p.locator(`[data-vhk="${kind}"]`).click();
   const got=await p.evaluate(()=>document.querySelector('.vsa-pair .is-now strong').textContent);
   assert.strictEqual(Math.round(Number(got.replace(/[^\d.-]/g,''))),Math.round(total),`[${theme}-${w}] ${kind}: la línea diaria suma lo mismo que el mes (${got} vs ${total})`);
   assert.strictEqual(await p.locator('.vsa-bars span').count(),7,'siete meses');
  }
  assert.strictEqual(await p.locator('.vsa-stat').count(),4);
  for(const id of ['commitments','payments','chart','people'])assert.ok(await p.locator(`.vsa>[data-v105-widget="${id}"]`).count(),'falta la sección '+id);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1,'sin scroll horizontal');
  await p.evaluate(()=>{window.__T.dbg().settings.panorama='horizonte';window.__T.go('overview')});
  assert.strictEqual(await p.locator('.vhz-dial').count(),1,'Horizonte intacto');
  assert.deepStrictEqual(errs,[]);await p.context().close()}
 await b.close();console.log('inicio-resumen: OK');
})().catch(e=>{console.error(e);process.exit(1)});
