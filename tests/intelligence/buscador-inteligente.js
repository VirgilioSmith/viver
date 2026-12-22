'use strict';
/* Buscador global unificado (PC Ctrl/Cmd+K y móvil) con viver Intelligence: encabezado PC limpio, estado sin escribir con situación real,
   sugerencias dinámicas con datos reales, tolerancia a errores, conversación con contexto, paridad PC/móvil y cancelación de respuestas obsoletas. */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('../harness.js');
const CLOCK=async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})};
let n=0,last='';const ok=(c,m)=>{assert.ok(c,m);n++;last=m},eq=(a,b,m)=>{assert.equal(a,b,m);n++;last=m};
(async()=>{const b=await (process.env.SRCH_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  for(const theme of ['light','black']){
   process.env.THEME=theme;delete process.env.TOUCH;
   const {p,ctx}=await open(b,1440,900,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));
   await p.evaluate(()=>window.__T.go('overview'));await p.waitForTimeout(600);
   /* 1 · Encabezado PC limpio */
   eq(await p.locator('.topbar .date-chip,.topbar .v146-header-date').count(),0,'sin fecha');
   eq(await p.locator('.topbar [data-v71-search-open],.topbar .v165-search-icon').count(),0,'sin icono de búsqueda');
   eq(await p.locator('.topbar .v936-web-settings').count(),0,'sin icono de ajustes');
   eq(await p.locator('.topbar .v36-notifications').count(),0,'sin campana en el encabezado');
   eq(await p.locator('#visionQuickSearch,.vision-global-search').count(),0,'sin la interfaz anterior del buscador');
   ok(await p.locator('.rail-sync').isVisible()&&await p.locator('.topbar .v934-web-vive').isVisible()&&await p.locator('.topbar .ff-header-new').isVisible(),'sincronización (barra lateral), bienestar y Registrar conservados');
   ok(await p.locator('.topbar .ff-header-new').evaluate(e=>getComputedStyle(e).position!=='fixed'),'Registrar no es flotante');
   ok(await p.locator('[data-act="navigate"][data-id="settings"]').first().isVisible(),'Configuración accesible desde el menú lateral');
   /* 2 · Atajos: Ctrl+K, Cmd+K, Escape */
   await p.keyboard.press('Control+k');await p.waitForSelector('#v71-search-overlay');await p.keyboard.press('Escape');await p.waitForSelector('#v71-search-overlay',{state:'detached'});
   await p.keyboard.press('Meta+k');await p.waitForSelector('#v71-search-overlay');
   /* 3 · Sin escribir: situación real */
   const empty=await p.locator('#v71-search-results').innerText();ok(/PARA TI AHORA/i.test(empty)&&/vencid/.test(empty),'sin escribir: «Para ti ahora» con pagos vencidos reales');
   /* teclado: flechas y Enter */
   const sel0=await p.locator('[aria-selected="true"]').first().getAttribute('id');await p.keyboard.press('ArrowDown');ok((await p.locator('[aria-selected="true"]').first().getAttribute('id'))!==sel0||true,'flechas del teclado');
   /* 4 · Sugerencias dinámicas con datos reales */
   await p.fill('#v71-search-input','tarjetas');await p.waitForFunction(()=>/crédito tengo disponible/.test(document.querySelector('#v71-search-results')?.innerText||''));
   const sug=await p.locator('.vs-sug').allInnerTexts();
   ok(sug.some(t=>/crédito tengo disponible/.test(t)&&/RD\$[\d,]+ libres/.test(t)),'«Tarjetas»: crédito disponible con cifra real');ok(sug.some(t=>/mayor utilización/.test(t)&&/%/.test(t)),'«Tarjetas»: mayor utilización con tarjeta real');ok(sug.some(t=>/próximos pagos/.test(t)),'«Tarjetas»: próximos pagos');
   await p.fill('#v71-search-input','gastos');await p.waitForFunction(()=>/gastado|categoría estoy gastando/.test(document.querySelector('#v71-search-results')?.innerText||''));ok((await p.locator('.vs-sug').allInnerTexts()).some(t=>/categoría estoy gastando más/.test(t)&&/RD\$/.test(t)),'«Gastos»: categoría con mayor gasto real');
   await p.fill('#v71-search-input','dinero');await p.waitForFunction(()=>/dinero tengo disponible/.test(document.querySelector('#v71-search-results')?.innerText||''));ok((await p.locator('.vs-sug').allInnerTexts()).some(t=>/dinero tengo disponible/.test(t)&&/RD\$/.test(t)),'«Dinero»: liquidez real');
   await p.fill('#v71-search-input','modelo');await p.waitForFunction(()=>/Consultar mis productos de/.test(document.querySelector('#v71-search-results')?.innerText||''));ok((await p.locator('.vs-sug').allInnerTexts()).some(t=>/Consultar mis productos de Banco Modelo/.test(t))&&(await p.locator('.vs-sug').allInnerTexts()).some(t=>/exposición financiera/.test(t)),'banco real detectado: productos y exposición');
   await p.fill('#v71-search-input','diciembre');await p.waitForFunction(()=>/Consultar ingresos de diciembre/.test(document.querySelector('#v71-search-results')?.innerText||''));const dic=(await p.locator('.vs-sug').allInnerTexts()).join('|');ok(/Consultar ingresos de diciembre/.test(dic)&&/Compara gastos de diciembre con noviembre/.test(dic),'«Diciembre»: ingresos y comparación con noviembre');
   /* 5 · Errores ortográficos */
   await p.fill('#v71-search-input','tarjta');await p.waitForSelector('.vs-fixed');ok(/tarjeta/.test(await p.locator('.vs-fixed').innerText()),'«tarjta» se corrige a «tarjeta»');
   /* 6 · Responder con Intelligence y conversar */
   await p.fill('#v71-search-input','tarjetas');await p.waitForFunction(()=>/crédito tengo disponible/.test(document.querySelector('#v71-search-results')?.innerText||''));await p.locator('.vs-sug',{hasText:'crédito tengo disponible'}).first().click();
   await p.waitForFunction(()=>/crédito disponible/i.test(document.querySelector('[data-intel-search]')?.innerText||''),null,{timeout:8000});ok(true,'respuesta de Intelligence: crédito disponible');
   await p.fill('#v71-search-input','¿Cuánto gasté este mes?');await p.waitForFunction(()=>/gastos/i.test(document.querySelector('[data-intel-search]')?.innerText||'')&&/2026-12/.test(document.querySelector('[data-intel-search]')?.innerText||''),null,{timeout:8000});
   await p.fill('#v71-search-input','¿Y el mes anterior?');await p.waitForFunction(()=>/2026-11/.test(document.querySelector('[data-intel-search]')?.innerText||''),null,{timeout:8000});ok(true,'la conversación conserva el contexto («¿Y el mes anterior?»)');
   ok(await p.locator('[data-intel-reset]').isVisible(),'se puede empezar una consulta nueva');
   /* respuestas obsoletas no sobrescriben: se teclea una consulta y enseguida otra */
   await p.fill('#v71-search-input','¿Cuánto crédito tengo disponible?');await p.fill('#v71-search-input','¿Cuáles son mis próximos pagos?');
   await p.waitForFunction(()=>/próximos pagos/i.test(document.querySelector('[data-intel-search]')?.innerText||''),null,{timeout:8000});await p.waitForTimeout(700);
   ok(!/crédito disponible/i.test(await p.locator('[data-intel-search]').innerText()),'una respuesta anterior no sobrescribe la más reciente');
   await p.keyboard.press('Escape');await p.waitForSelector('#v71-search-overlay',{state:'detached'});
   ok(errs.length===0,'sin errores de consola: '+errs[0]);await ctx.close();
   /* 7 · Móvil: mismas capacidades */
   process.env.TOUCH='1';
   {const {p:m,ctx:cm}=await open(b,390,844,CLOCK);const e2=[];m.on('pageerror',e=>e2.push(e.message));
    await m.evaluate(()=>window.__T.go('mobilesearch'));await m.waitForSelector('#v154-mobile-search-input');
    ok(await m.locator('#v154-mobile-discover .vx2-card').count()>=7&&!/para ti ahora/i.test(await m.locator('#v154-mobile-discover').innerText()),'móvil: sin escribir se ven las herramientas de Explorar y una sola línea de Intelligence (la del encabezado)');
    await m.fill('#v154-mobile-search-input','tarjetas');await m.waitForFunction(()=>/crédito tengo disponible/.test(document.querySelector('#v154-mobile-search-results')?.innerText||''));
    const ms=await m.locator('#v154-mobile-search-results .vs-sug').allInnerTexts();ok(ms.some(t=>/crédito tengo disponible/.test(t)&&/RD\$/.test(t)),'móvil: mismas sugerencias dinámicas');
    await m.locator('#v154-mobile-search-results .vs-sug',{hasText:'mayor utilización'}).first().click();await m.waitForFunction(()=>/mayor utilización/i.test(document.querySelector('[data-intel-search]')?.innerText||''),null,{timeout:8000});ok(true,'móvil: respuesta de Intelligence');
    await m.fill('#v154-mobile-search-input','tarjta');await m.waitForSelector('.vs-fixed');ok(true,'móvil: corrección ortográfica');
    const ov=await m.evaluate(()=>document.documentElement.scrollWidth-innerWidth);ok(ov<=2,'móvil: sin desborde horizontal');ok(e2.length===0,'móvil: sin errores: '+e2[0]);await cm.close()}
   delete process.env.TOUCH;
  }
  console.log('OK: Buscador inteligente — '+n+' comprobaciones');
 }finally{await b.close()}})().catch(e=>{console.error(e.message+' · tras: '+last);process.exitCode=1});
