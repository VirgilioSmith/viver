/* Inicio móvil: Horizonte suma lo mismo que el flujo del mes; Completo lleva Tu panorama arriba y todas las secciones. */
const assert=require('assert'),{chromium}=require('playwright'),open=require('../harness.js');
(async()=>{const b=await chromium.launch();process.env.TOUCH='1';
 for(const [theme,w] of [['light',390],['black',320]]){process.env.THEME=theme;const {p}=await open(b,w,844),errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.evaluate(()=>{window.__T.ui().month=window.__T.fn.plusMonths(window.__T.fn.today(),-1).slice(0,7);window.__T.dbg().settings.panorama='horizonte';window.__T.go('overview')});
  await p.waitForSelector('.vsa-view');
  const m=await p.evaluate(()=>{const t=window.__T,x=t.ui().month;return {expense:t.fn.vExpMonth(x).total,income:t.fn.vFlowIncomeMonth(x)}});
  for(const [kind,total] of [['expense',m.expense],['income',m.income],['net',m.income-m.expense]]){
   await p.locator(`[data-vhk="${kind}"]`).click();
   const got=await p.evaluate(()=>document.querySelector('.vsa-pair .is-now strong').textContent);
   assert.strictEqual(Math.round(Number(got.replace(/[^\d.-]/g,''))),Math.round(total),`[${theme}-${w}] ${kind}: la línea diaria suma lo mismo que el mes (${got} vs ${total})`);
  }
  // Día comparable: hasta el día 28 el mes anterior se lee 28 días atrás; después, día calendario.
  const leer=()=>p.evaluate(()=>{window.__T.dbg().settings.panorama='horizonte';window.__T.ui().month=window.__T.fn.today().slice(0,7);window.__T.ui().vhKind='expense';window.__T.go('overview');return Number(document.querySelector('.vsa-pair div:not(.is-now) strong').textContent.replace(/[^\d.-]/g,''))||0});
  const antes=await leer();
  await p.evaluate(()=>{const x=window.__T.dbg(),hoy=window.__T.fn.today(),[y,m,d]=hoy.split('-').map(Number);
   const ref=d<=28?new Date(Date.UTC(y,m-1,d-28)):new Date(Date.UTC(y,m-2,d));
   x.transactions.push({...x.transactions.find(t=>t.type==='expense'),id:'comparable-1',date:ref.toISOString().slice(0,10),amount:7000,currency:'DOP'})});
  assert.strictEqual((await leer())-antes,7000,`[${theme}-${w}] mes anterior a día comparable`);
  assert.strictEqual(await p.locator('.vsa-stat').count(),0,'solo el ritmo y los próximos 30 días');
  assert.strictEqual(await p.locator('.vsa-view .vive-mobile-dues').count(),0,'sin lista de próximos pagos');
  assert.strictEqual(await p.locator('.vsa-view .vsa-radar .vsa-due-col').count(),3,'radar de 30 días');
  assert.strictEqual(await p.locator('.vsa-view .vsa-bars').count(),0,'sin mes a mes');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1,'sin scroll horizontal');
  await p.evaluate(()=>{window.__T.dbg().settings.panorama='completo';window.__T.go('overview')});
  assert.strictEqual(await p.locator('.vsa-view').count(),0);
  for(const id of ['commitments','payments','chart','people'])assert.ok(await p.locator(`.vsa-full>[data-v105-widget="${id}"]`).count(),'falta la sección '+id);
  const [top,first]=await Promise.all([p.locator('[data-v273-open-personalization]').first().boundingBox(),p.locator('.vsa-full>[data-v105-widget="commitments"]').boundingBox()]);
  assert.ok(top.y<first.y&&top.y<320,'Tu panorama va arriba');
  assert.deepStrictEqual(errs,[]);await p.context().close()}
 await b.close();console.log('inicio-resumen: OK');
})().catch(e=>{console.error(e);process.exit(1)});
