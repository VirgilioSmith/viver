'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const open=require('../harness');
const engine=process.env.HOME_BROWSER==='webkit'?webkit:chromium;
(async()=>{
 const browser=await engine.launch({headless:true});
 try{
  for(const theme of ['light'])for(const width of [320,375,390,430,480]){
   process.env.TOUCH='1';process.env.THEME=theme;process.env.PALHEX='#087b72';
   const {ctx,p}=await open(browser,width,844);
   try{
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.evaluate(()=>{const t=window.__T;t.dbg().settings.mobilePositionStyle='matrix';t.go('overview')});
    const row=p.locator('.v1302-home-controls'),personalize=p.locator('.v985-title .v273-personalize-link'),period=row.locator('.v732-period'),matrix=p.locator('.v985-matrix');
    await matrix.waitFor({state:'attached'});
    // «Tu panorama» se quitó: sin nada de salud que recordar, en su sitio solo queda «Personalizar».
    assert.equal(await p.locator('.v985-grid,.v985-card').count(),0,'Sin las cuatro tarjetas');
    assert.equal(await matrix.locator('h2').count(),0,'Sin título mientras no hay aviso de salud');
    assert.equal(await p.locator('.vive-mobile-top .v146-mobile-date').count(),0);
    assert.equal(await p.locator('.vive-mobile-greeting h1').count(),0);
    assert.equal(await p.locator('.vive-mobile-greeting p').count(),0);
    const [a,b,c]=await Promise.all([personalize.boundingBox(),period.boundingBox(),matrix.boundingBox()]);
    assert.ok(a.y>=c.y&&a.y+a.height<=c.y+c.height+1,'Personalizar va en el encabezado');
    assert.ok(c.y>=b.y+b.height-1&&c.y-b.y-b.height<110,'Encabezado debajo de los controles');
    assert.equal(await p.locator('.vive-mobile-home .vive-mobile-quick-actions').count(),0,'Acciones eliminadas del DOM');
    const trend=p.locator('.vive-mobile-home [data-v105-widget="patrimonyTrend"]');
    await trend.waitFor({state:'visible'});
    const [matrixBox,trendBox]=await Promise.all([p.locator('.v742-primary-kpi').boundingBox(),trend.boundingBox()]);
    assert.ok(trendBox.y>=matrixBox.y+matrixBox.height-1&&trendBox.y-matrixBox.y-matrixBox.height<40,'Tendencia inmediatamente después de la matriz, sin hueco');
    if(process.env.HOME_VISUAL_DIR){fs.mkdirSync(process.env.HOME_VISUAL_DIR,{recursive:true});await p.screenshot({path:`${process.env.HOME_VISUAL_DIR}/inicio-${theme}-${width}.png`,animations:'disabled'});}
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    if(width===320){
     await p.evaluate(()=>document.documentElement.style.fontSize='32px');
     assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
     await p.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
    }
    const month=await p.evaluate(()=>window.__T.ui().month),target=month==='2026-10'?'2026-09':'2026-10';
    await period.locator('input').fill(target);
    await p.waitForFunction(val=>window.__T.ui().month===val,target);
    await personalize.tap();
    await p.waitForFunction(()=>window.__T.ui().page==='personalize');
    assert.equal(await p.locator('.vive-mobile-top .v146-mobile-date').count(),0);
    assert.deepEqual(errors,[]);
    console.log(`OK Inicio ${theme} ${width}px: encabezado compacto, mes y Personalizar`);
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
