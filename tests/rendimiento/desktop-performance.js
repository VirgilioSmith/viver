'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const open=require('../harness');
process.env.EXTRA_T='monthly:(year,month)=>monthlyTotals(year,month),monthlyRaw:(year,month)=>v102MonthlyTotalsRaw(year,month)';

(async()=>{
 const browser=await chromium.launch();
 try{
  const {p}=await open(browser,1440,900);
  const errors=[];
  p.on('pageerror',error=>errors.push(error.message));
  await p.waitForFunction(()=>window.ViveIntelUI&&window.ViveDiscovery);
  const result=await p.evaluate(()=>{
   const t=window.__T, intel=window.__viveIntel;
   const [year,month]=t.fn.today().slice(0,7).split('-').map(Number);
   const financialParity=JSON.stringify(t.monthly(year,month))===JSON.stringify(t.monthlyRaw(year,month));
   t.go('banks');
   t.go('banks'); // Generate the initial desktop header and rail templates.
   const header=document.querySelector('.topbar'),rail=document.querySelector('.rail-sidebar');
   const saved=intel.run(),before=window.__viveIntelRev;
   t.go('banks');
   const stableChrome=header===document.querySelector('.topbar')&&rail===document.querySelector('.rail-sidebar');
   t.go('wallet');
   const reusedRail=rail===document.querySelector('.rail-sidebar')&&document.querySelector('.rail-sidebar [data-id="wallet"]').getAttribute('aria-current')==='page';
   const reused=intel.run()===saved&&window.__viveIntelRev===before;
   t.dbg().accounts.push({id:'test-perf-new',name:'Cuenta de prueba',kind:'savings',currency:'DOP',opened:t.fn.today(),opening:9000});
   t.inv();
   const latest=intel.run(),fresh=latest!==saved&&latest.snapshot.accounts.some(account=>account.id==='test-perf-new');
   return {financialParity,stableChrome,reusedRail,reused,fresh,desktopHasDock:!!document.querySelector('.vive-mobile-dock')};
  });
  assert.deepEqual(result,{financialParity:true,stableChrome:true,reusedRail:true,reused:true,fresh:true,desktopHasDock:false});

  // Advanced analytics uses its own selected-year data under the page title.
  await p.evaluate(()=>window.__T.go('advanced'));
  const annualStrip=p.locator('.topbar-intro .top-title + .vi-strip');
  await annualStrip.waitFor({state:'visible'});
  assert.match(await annualStrip.innerText(),/mayor gasto registrado en/);
  await annualStrip.click();
  await p.getByRole('dialog',{name:'viver Intelligence'}).getByText('Concentración',{exact:true}).waitFor();
  await p.keyboard.press('Escape');
  await p.evaluate(()=>{const t=window.__T;t.ui().year=1990;t.go('advanced')});
  assert.equal(await annualStrip.count(),0);
  assert.equal(await p.locator('.topbar-intro .top-sub').count(),0);
  await p.evaluate(()=>window.__T.go('wallet'));

  // Spotlight must read the current document even after closing and reopening.
  await p.keyboard.press('Control+k');
  await p.locator('#v71-search-input').fill('Cuenta de prueba');
  await p.getByRole('option').filter({hasText:'Cuenta de prueba'}).waitFor();
  await p.keyboard.press('Escape');
  await p.evaluate(()=>{
   const t=window.__T;
   t.dbg().accounts.find(account=>account.id==='test-perf-new').name='Cuenta renovada';
   t.inv();
  });
  await p.keyboard.press('Control+k');
  await p.locator('#v71-search-input').fill('Cuenta renovada');
  await p.getByRole('option').filter({hasText:'Cuenta renovada'}).waitFor();
  await p.keyboard.press('Escape');

  await p.setViewportSize({width:1024,height:650});
  await p.evaluate(()=>window.__T.go('overview'));
  assert.equal(await p.getByRole('navigation',{name:'Inicio: accesos directos'}).count(),0);
  const summaryTabs=p.getByRole('tablist',{name:'Vistas del resumen'});
  for(const label of ['Resumen','Analítica avanzada','Patrimonio','Suscripciones','Entre personas']){
   assert.equal(await summaryTabs.getByRole('tab',{name:label,exact:true}).count(),1);
  }
  await summaryTabs.getByRole('tab',{name:'Suscripciones',exact:true}).click();
  await p.locator('main.world-recurring').waitFor({state:'visible'});
  await summaryTabs.getByRole('tab',{name:'Entre personas',exact:true}).click();
  await p.locator('main.world-personal').waitFor({state:'visible'});
  await summaryTabs.getByRole('tab',{name:'Resumen',exact:true}).click();
  const heading=p.locator('.ff-obligations .v82-total-top>small');
  assert.ok(await heading.evaluate(el=>{
   const height=el.getBoundingClientRect().height;
   return height<=parseFloat(getComputedStyle(el).lineHeight)*2+1&&el.scrollWidth<=el.clientWidth+1;
  }),'El total programado de Resumen conserva hasta dos líneas en escritorio estrecho.');
  await p.setViewportSize({width:390,height:844});
  await p.locator('.vive-mobile-dock').waitFor({state:'visible'});
  await p.setViewportSize({width:1440,height:900});
  await p.locator('.vive-mobile-dock').waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('Escritorio: caché e invalidación, actualización incremental, Spotlight y cambio de plataforma aprobados.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
