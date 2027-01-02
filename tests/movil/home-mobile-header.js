'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const open=require('../harness');
const engine=process.env.HOME_BROWSER==='webkit'?webkit:chromium;
(async()=>{
 const browser=await engine.launch({headless:true});
 try{
  for(const theme of ['light','black'])for(const width of [320,375,390,430,480]){
   process.env.TOUCH='1';process.env.THEME=theme;process.env.PALHEX='#087b72';
   const {ctx,p}=await open(browser,width,844);
   try{
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.evaluate(()=>{const t=window.__T;t.dbg().settings.mobilePositionStyle='matrix';t.go('overview')});
    const row=p.locator('.v1302-home-controls'),personalize=p.locator('.v985-title .v273-personalize-link'),period=row.locator('.v732-period'),matrix=p.locator('.v985-matrix');
    await matrix.waitFor({state:'visible'});
    const cards=await matrix.locator('.v985-grid > .v985-card').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}));
    assert.equal(cards.length,4,'Cuatro tarjetas de Matriz Jobs');
    assert.ok(Math.abs(cards[0].y-cards[1].y)<2&&Math.abs(cards[2].y-cards[3].y)<2&&cards[2].y>cards[0].y,'Matriz en dos filas de dos tarjetas');
    assert.ok(Math.abs(cards[0].x-cards[2].x)<2&&Math.abs(cards[1].x-cards[3].x)<2&&cards[1].x>cards[0].x,'Dos columnas alineadas');
    assert.ok(Math.abs(cards[0].h-cards[1].h)<2&&Math.abs(cards[2].h-cards[3].h)<2,'Igual altura por fila');
    assert.deepEqual(await matrix.locator('.v985-head h3').allTextContents(),['Entender','Actuar','Anticipar','Decidir']);
    assert.deepEqual(await matrix.locator('.v985-head p').allTextContents(),['¿Dónde estoy?','¿Qué hago hoy?','¿Qué viene?','¿Cuánto me queda?']);
    assert.deepEqual(await matrix.locator('.v985-blue .v985-row-lbl').allTextContents(),['Ingresos','Gastos','Neto','Pagos']);
    assert.equal(await matrix.locator('.v985-row-item[title="Suscripciones"] .v985-row-lbl').textContent(),'Suscrip.');
    const rows=matrix.locator('.v985-row-lbl,.v985-row-item>strong');
    assert.ok(await rows.evaluateAll(es=>es.every(e=>getComputedStyle(e).whiteSpace==='nowrap')),'Etiquetas e importes sin saltos de palabra');
    const questions=matrix.locator('.v985-head p');
    assert.ok(await questions.evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height<=parseFloat(getComputedStyle(e).lineHeight)+1)),'Preguntas en una sola línea');
    const text=matrix.locator('.v985-figure>strong,.v985-row-lbl,.v985-row-item>strong,.v985-mini strong');
    const fits=elements=>elements.every(e=>e.scrollWidth<=e.clientWidth+1);
    assert.ok(await text.evaluateAll(fits),'Textos e importes completos');
    assert.equal(await p.locator('.vive-mobile-top .v146-mobile-date').count(),0);
    assert.equal(await p.locator('.vive-mobile-greeting h1').count(),0);
    assert.equal(await p.locator('.vive-mobile-greeting p').count(),0);
    const [a,b,c]=await Promise.all([personalize.boundingBox(),period.boundingBox(),matrix.boundingBox()]);
    assert.ok(a.y>=c.y&&a.y+a.height<=c.y+c.height,'Personalizar va en el encabezado «Tu panorama», dentro de la matriz');
    assert.ok(c.y>=b.y+b.height-1&&c.y-b.y-b.height<110,'Matriz debajo de los controles (con la línea de Vive Intelligence entre ambos)');
    assert.equal(await p.locator('.vive-mobile-home .vive-mobile-quick-actions').count(),0,'Acciones eliminadas del DOM');
    const trend=p.locator('.vive-mobile-home [data-v105-widget="patrimonyTrend"]');
    await trend.waitFor({state:'visible'});
    const [matrixBox,trendBox]=await Promise.all([p.locator('.v742-primary-kpi').boundingBox(),trend.boundingBox()]);
    assert.ok(trendBox.y>=matrixBox.y+matrixBox.height-1&&trendBox.y-matrixBox.y-matrixBox.height<40,'Tendencia inmediatamente después de la matriz, sin hueco');
    if(process.env.HOME_VISUAL_DIR){fs.mkdirSync(process.env.HOME_VISUAL_DIR,{recursive:true});await p.screenshot({path:`${process.env.HOME_VISUAL_DIR}/inicio-${theme}-${width}.png`,animations:'disabled'});}
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    if(width===320){
     await p.evaluate(()=>document.documentElement.style.fontSize='32px');
     assert.ok(await text.evaluateAll(fits),'Textos e importes completos al aumentar el texto');
     assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
     await p.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
    }
    if(width===390){
     await matrix.getByRole('button',{name:'Abrir Entender',exact:true}).tap();
     await p.locator('#modal-root [role=dialog], [role=dialog]:visible').first().waitFor({state:'visible'});
     await p.evaluate(()=>{closeModal();window.__T.go('overview')});
     for(const [title,destination] of [['Anticipar','pressure'],['Decidir','analytics']]){
      await matrix.getByRole('button',{name:`Abrir ${title}`,exact:true}).tap();
      await p.waitForFunction(page=>window.__T.ui().page===page,destination);
      await p.evaluate(()=>window.__T.go('overview'));
     }
     await matrix.getByRole('button',{name:'Abrir Actuar',exact:true}).tap();
     await p.locator('#modal-root .v235-register-dialog').waitFor({state:'visible'});
     await p.evaluate(()=>closeModal());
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
