'use strict';
/* Centro de notificaciones: panel lateral en PC (sin sol/luna ni campana en el encabezado; campana con contador en la barra lateral) y hoja en móvil,
   4 pestañas, lectura persistida, paginación dinámica sin scroll, Wrapped, accesos rápidos y continuar en el buscador. Datos simulados. */
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const open=require('../harness');
process.env.EXTRA_T='noticeFixture:source=>{v36DueItems=()=>source;v123CategoryAlerts=()=>[];v99Invalidate()},reads:()=>JSON.parse(JSON.stringify(db.settings.notifRead||{})),unread:()=>vnUnread(),total:()=>vnItems().length,reload:()=>{db=migrateData(JSON.parse(JSON.stringify(db)));v99Invalidate();return Object.keys(db.settings.notifRead||{}).length}';
process.env.FREEZE='2026-11-28T13:00:00Z';
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++},eq=(a,b,m)=>{assert.equal(a,b,m);n++};
(async()=>{
 const browser=await (process.env.WRAPPED_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  for(const [width,height,theme,touch] of [[320,660,'light',1],[390,844,'black',1],[1024,768,'dark',0],[1440,900,'light',0],[1920,1080,'black',0]]){
   process.env.THEME=theme;if(touch)process.env.TOUCH='1';else delete process.env.TOUCH;
   const {p,ctx}=await open(browser,width,height,async c=>{await c.addInitScript("window.__badge=[];navigator.setAppBadge=n=>{window.__badge.push(n);return Promise.resolve()};navigator.clearAppBadge=()=>{window.__badge.push(0);return Promise.resolve()}")});
   try{
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.evaluate(()=>{
     const card=window.__T.dbg().cards[0];
     window.__T.noticeFixture(Array.from({length:13},(_,i)=>({kind:'card',id:card.id,ref:card.id+'-'+i,date:'2026-11-'+String(16+i),name:i===0?'Tarjeta con un nombre largo para comprobar el ajuste de esta fila':'Tarjeta '+i,amount:1200+i,currency:'DOP',action:'payCard'})));
     window.__T.go('overview');
    });
    const desk=!touch&&width>=791;
    if(desk){
     eq(await p.locator('.top-actions .v36-notifications').count(),0,'PC: sin campana en el encabezado');
     eq(await p.locator('[data-act="toggleTheme"]').count(),0,'PC: sin sol/luna en la barra lateral');
     eq(await p.locator('.rail-bell').count(),1,'PC: campana en la barra lateral');
     eq(await p.locator('.rail-bell').evaluate(el=>{const r=el.getBoundingClientRect(),s=document.querySelector('[data-act="navigate"][data-id="settings"]').getBoundingClientRect();return r.bottom<=s.top+2&&Math.abs((r.left+r.width/2)-(s.left+s.width/2))<2}),true,'PC: campana encima de Configuración y alineada con los iconos');
    }else ok(await p.locator('.vive-mobile-top [data-vn-open]').count()>=1,'móvil: campana en el encabezado');
    const launch=p.locator('[data-vn-open]:visible').first(),mainBefore=desk?await p.locator('#page').boundingBox():null;
    const before=await p.evaluate(()=>({u:window.__T.unread(),t:window.__T.total()}));
    ok(before.u>=13,'avisos sin leer (>=13): '+before.u);
    await launch.click();
    const d=p.locator('.vn-dialog[open]');await d.waitFor();await p.waitForTimeout(450);
    eq(await p.evaluate(()=>window.__T.unread()),before.u,'abrir el panel NO marca nada como leído');
    const tabs=await d.locator('[role=tab]').allInnerTexts();eq(tabs.length,4,'cuatro pestañas');ok(/^Todo/.test(tabs[0])&&/^No leídas/.test(tabs[1])&&/^Alertas/.test(tabs[2])&&/^Wrapped/.test(tabs[3]),'pestañas Todo, No leídas, Alertas, Wrapped: '+tabs.join('|'));
    const lay=await d.evaluate(el=>{const r=el.getBoundingClientRect(),rows=el.querySelector('.vn-rows');return {w:r.width,h:r.height,left:r.left,sx:el.scrollWidth-el.clientWidth,sy:el.scrollHeight-el.clientHeight,rowsOv:rows.scrollHeight-rows.clientHeight,tabsOv:el.querySelector('.vn-tabs').scrollWidth-el.querySelector('.vn-tabs').clientWidth}});
    ok(lay.sx<=1&&lay.sy<=1&&lay.rowsOv<=1&&lay.tabsOv<=1,'sin scroll vertical ni horizontal '+JSON.stringify(lay));
    if(desk){
     const rail=await p.locator('.rail-sidebar').boundingBox();ok(lay.left>=rail.x+rail.width-2&&lay.left<=rail.x+rail.width+4,'panel pegado al borde derecho de la barra lateral');ok(lay.w<=480&&lay.h>=height-2,'panel lateral de altura completa: '+lay.w+'x'+lay.h);
     const mainAfter=await p.locator('#page').boundingBox();eq(Math.round(mainAfter.width),Math.round(mainBefore.width),'el módulo principal no cambia de ancho');
    }else{eq(Math.round(lay.w),width,'móvil: hoja a pantalla completa')}
    /* paginación dinámica */
    ok(await d.locator('.vn-item').count()>=2,'hay filas');const pg=d.locator('.vn-pager');
    if(await pg.isVisible()){const info=await pg.locator('.vn-pageinfo').innerText();ok(/^1 \/ \d+$/.test(info),'paginación '+info);const first=await d.locator('.vn-item strong').first().innerText();await pg.locator('[data-vn-next]').click();ok(await d.locator('.vn-item strong').first().innerText()!==first,'siguiente página cambia las filas');await pg.locator('[data-vn-prev]').click()}
    /* lectura: individual, no leída de nuevo, contadores y persistencia */
    const id=await d.locator('.vn-item').first().getAttribute('data-vn-id');
    await d.locator('.vn-item').first().locator('[data-vn-toggle]').click();
    eq(await p.evaluate(()=>window.__T.unread()),before.u-1,'marcar leída baja el contador');
    eq((await p.evaluate(()=>window.__T.reads()))[id],1,'estado de lectura guardado en la configuración sincronizada');
    ok(/^No leídas/.test(await d.locator('[data-vn-tab="unread"]').innerText())&&(await d.locator('.vn-count').innerText())===String(before.u-1),'contador de la pestaña actualizado');
    ok((await p.evaluate(()=>[...document.querySelectorAll('[data-vn-open]')].map(b=>b.getAttribute('aria-label')))).every(l=>l.includes(String(before.u-1))),'contador de la campana actualizado');
    await d.locator('.vn-item').first().locator('[data-vn-toggle]').click();
    eq(await p.evaluate(()=>window.__T.unread()),before.u,'se puede volver a marcar como no leída');
    eq(await p.evaluate(()=>window.__T.total()),before.t,'leer no elimina notificaciones (historial completo)');
    eq(await p.evaluate(()=>window.__T.reload()),1,'la lectura sobrevive a recargar los datos (migrateData)');
    /* pestañas */
    await d.locator('[data-vn-tab="unread"]').click();ok(await d.locator('.vn-item').count()>=2,'No leídas lista pendientes');
    await d.locator('[data-vn-tab="alerts"]').click();ok(await d.locator('.vn-item').count()>=2,'Alertas lista avisos');
    await d.locator('[data-vn-tab="wrapped"]').click();ok(await d.locator('.vw-inbox').isVisible(),'Wrapped muestra estrenos y archivo');ok(await d.locator('.vw-archive summary').isVisible(),'archivo de Wrapped disponible');
    eq(await d.locator('[data-vw-countdown]').innerText(),'23 h 00 min','cuenta regresiva dinámica');
    await d.locator('[data-vn-tab="all"]').click();eq((await d.locator('.vn-quick button').allInnerTexts()).join('|'),'Ver Wrapped|Ver todo','accesos rápidos: Wrapped y Ver todo');
    /* marcar todas y «Estás al día» */
    ok((await p.evaluate(()=>window.__badge)).some(v=>v>0),'insignia del icono con los avisos sin leer (Badging API)');
    await d.locator('[data-vn-markall]').click();eq(await p.evaluate(()=>window.__T.unread()),0,'marcar todas como leídas');
    eq(await p.evaluate(()=>window.__badge.at(-1)),0,'insignia del icono borrada al estar al día');
    await d.locator('[data-vn-tab="unread"]').click();ok(/Estás al día/.test(await d.locator('.vn-rows').innerText()),'estado vacío «Estás al día»');
    eq(await p.evaluate(()=>window.__T.total()),before.t,'después de leer todo, el historial sigue completo');
    ok((await p.evaluate(()=>[...document.querySelectorAll('[data-vn-open]')].map(b=>b.getAttribute('aria-label')))).every(l=>l.includes('al día')),'campana sin contador al estar al día');
    /* continuar en el buscador con el contexto */
    await d.locator('[data-vn-tab="alerts"]').click();await d.locator('.vn-ask').first().click();await d.waitFor({state:'detached'});
    const q=desk?'#v71-search-input':'#v154-mobile-search-input';await p.waitForFunction(s=>{const e=document.querySelector(s);return e&&e.value.length>8},q,{timeout:5000}).catch(()=>{});ok((await p.locator(q).inputValue()).length>8,'el buscador recibe la consulta con el contexto de la notificación');
    if(desk){await p.keyboard.press('Escape');await p.locator('#v71-search-overlay').waitFor({state:'detached'})}
    /* cierre: Escape y clic fuera (PC) */
    await p.evaluate(()=>window.__T.go('overview'));await launch.click();await d.waitFor();await p.keyboard.press('Escape');await d.waitFor({state:'detached'});
    if(desk){await launch.click();await d.waitFor();await p.mouse.click(width-40,height/2);await d.waitFor({state:'detached'});eq(await launch.evaluate(el=>document.activeElement===el),true,'el foco vuelve a la campana')}
    eq(errors.length,0,'sin errores de consola '+errors[0]);
    console.log('✓ Centro de Notificaciones · '+width+'×'+height+' · '+theme);
   }finally{await ctx.close()}
  }
  console.log('OK: Centro de notificaciones — '+n+' comprobaciones');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
