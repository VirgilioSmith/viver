'use strict';
/* Explorar unificado (Buscar integrado): navegación de 4 botones, diez mosaicos con datos reales, barra de navegación normal,
   campo de búsqueda arriba, bajo el título, resultados e Intelligence sin cambiar de sección,
   regreso a la exploración, ruta heredada «mobilesearch», sin desborde y sin errores. Chromium y WebKit, claro y negro. */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('../harness.js');
const CLOCK=async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})};
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++},eq=(a,b,m)=>{assert.equal(a,b,m);n++};
(async()=>{const b=await (process.env.EXPL_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  for(const [theme,w,h] of [['light',390,844],['black',390,844],['light',320,640]]){
   process.env.THEME=theme;process.env.TOUCH='1';
   const {p,ctx}=await open(b,w,h,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));const tag=`${theme} ${w}`;
   await p.evaluate(()=>window.__T.go('overview'));await p.waitForTimeout(600);
   /* 1 · Navegación principal: cuatro botones repartidos, sin «Buscar» */
   const labels=await p.locator('.vive-mobile-dock-item:visible').evaluateAll(a=>a.map(x=>x.getAttribute('aria-label')));
   eq(labels.join(','),'Inicio,Wallet,Bancos,Explorar',`${tag}: navegación de cuatro opciones`);
   const boxes=await p.locator('.vive-mobile-dock-item:visible').evaluateAll(a=>a.map(x=>x.getBoundingClientRect().width));
   ok(Math.max(...boxes)-Math.min(...boxes)<6,`${tag}: botones proporcionales (${boxes.map(x=>Math.round(x))})`);
   /* 2 · Explorar: diez mosaicos con datos reales */
   await p.locator('.vive-mobile-dock-item[aria-label="Explorar"]').click();await p.waitForTimeout(700);
   eq(await p.locator('h1').first().innerText(),'Explorar',`${tag}: título`);
   const tiles=await p.locator('.vx2-card').evaluateAll(a=>a.map(x=>x.querySelector('strong').textContent));
   ok(tiles.length===10&&tiles.some(x=>/^Wrapped \d{4}$/.test(x))&&['Movimientos','Ingresos','Egresos','Neto','Presupuesto','Categorías','Suscripciones','Entre personas','Horizonte'].every(x=>tiles.includes(x))&&!tiles.includes('Patrimonio'),`${tag}: herramientas ${tiles.join('/')}`);
   ok(/RD\$/.test(await p.locator('.vx2-card[data-id="income"] .vx2-val').innerText()),`${tag}: indicador real de Ingresos`);
   ok(await p.locator('.vx2-card svg').count()>=7,`${tag}: ilustraciones de cristal`);
   eq(await p.locator('#v154-mobile-search-input').count(),1,`${tag}: un único campo de búsqueda`);
   ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${tag}: sin desborde horizontal`);
   /* 3 · Barra de navegación normal y buscador arriba, entre el título y los mosaicos */
   eq((await p.locator('.vive-mobile-dock-item:visible').evaluateAll(a=>a.map(x=>x.getAttribute('aria-label')))).join(','),'Inicio,Wallet,Bancos,Explorar',`${tag}: la barra no se transforma en Explorar`);
   ok(await p.locator('.vive-mobile-dock-item.active[aria-label="Explorar"]').count()===1,`${tag}: Explorar activo`);
   ok(await p.evaluate(()=>{const y=s=>document.querySelector(s).getBoundingClientRect(),f=y('.vx-field');return f.top>=y('.vx-head').bottom&&f.bottom<=y('.vx2-grid').top&&f.bottom<innerHeight/2}),`${tag}: buscador bajo el título`);
   /* 4 · Buscar sin cambiar de sección: el encabezado se recoge y aparece «Cancelar» */
   await p.locator('#v154-mobile-search-input').tap?.().catch(()=>{});await p.locator('#v154-mobile-search-input').click();await p.waitForTimeout(500);
   ok(await p.locator('.vx-field').isVisible(),`${tag}: campo visible`);
   eq(await p.evaluate(()=>document.activeElement?.id),'v154-mobile-search-input',`${tag}: campo enfocado`);
   ok(await p.locator('.vive-mobile-dock').isVisible(),`${tag}: la barra permanece visible con el teclado`);
   ok(await p.locator('.vx-cancel').isVisible()&&!await p.locator('.vx-head').isVisible(),`${tag}: «Cancelar» visible y encabezado recogido`);
   eq(await p.evaluate(()=>document.querySelector('main').classList.contains('world-mobilehub')),true,`${tag}: sigue en Explorar`);
   await p.keyboard.type('tarjeta');await p.waitForTimeout(900);
   ok(await p.locator('#v154-mobile-search-results').isVisible()&&!await p.locator('#v154-mobile-discover').isVisible(),`${tag}: resultados reemplazan las herramientas`);
   const res=await p.locator('#v154-mobile-search-results').innerText();ok(/VIVER INTELLIGENCE/i.test(res)&&/Visa Platinum/.test(res),`${tag}: Intelligence y registros`);
   ok(await p.evaluate(()=>{const r=document.querySelector('.vx-field').getBoundingClientRect();return r.bottom<=innerHeight&&r.width>150}),`${tag}: campo dentro de la pantalla`);
   /* 5 · Intelligence conversacional desde el campo */
   await p.fill('#v154-mobile-search-input','¿Cuánto crédito tengo disponible?');await p.keyboard.press('Enter');
   await p.waitForFunction(()=>/RD\$[\d,]+/.test(document.querySelector('#v154-mobile-search-results')?.innerText||''),null,{timeout:8000});
   n++;
   /* 6 · Abrir un resultado y regresar a la exploración */
   await p.fill('#v154-mobile-search-input','Visa Platinum');await p.waitForTimeout(700);
   await p.locator('#v154-mobile-search-results [data-v154-pick]').first().click();await p.waitForTimeout(800);
   ok(!await p.locator('.vx2-card').count(),`${tag}: el resultado abre su origen`);
   /* 7 · Regreso a Explorar y salida del campo sin consulta */
   await p.locator('.vive-mobile-dock-item[aria-label="Explorar"], [data-v8-search-back]').first().click().catch(()=>{});await p.waitForTimeout(600);
   await p.evaluate(()=>window.__T.go('mobilehub'));await p.waitForTimeout(500);
   await p.locator('#v154-mobile-search-input').click();await p.waitForTimeout(400);
   await p.evaluate(()=>document.activeElement?.blur());await p.waitForTimeout(500);
   ok(await p.locator('.vx-field').isVisible()&&await p.locator('.vx2-card').first().isVisible(),`${tag}: sin consulta vuelve a la exploración`);
   await p.locator('#v154-mobile-search-input').click();await p.keyboard.type('visa');await p.waitForTimeout(400);await p.locator('.vx-cancel').click();await p.waitForTimeout(400);
   ok(await p.locator('.vx-head').isVisible()&&await p.locator('.vx2-card').first().isVisible()&&await p.inputValue('#v154-mobile-search-input')==='',`${tag}: «Cancelar» limpia y vuelve a los mosaicos`);
   await p.locator('.vx2-wrapped').click();await p.waitForTimeout(900);ok(/Tu historia, por períodos/.test(await p.locator('body').innerText()),`${tag}: el mosaico abre Wrapped`);
   await p.keyboard.press('Escape');await p.waitForTimeout(500);await p.evaluate(()=>window.__T.go('mobilehub'));await p.waitForTimeout(400);
   /* 8 · Herramienta: abre su módulo y regresa a Explorar */
   await p.locator('.vx2-card[data-id="income"]').click();await p.waitForTimeout(700);
   ok(await p.locator('[data-v243-explore-back]').count()>=1,`${tag}: «Explorar» como regreso desde Ingresos`);
   await p.locator('[data-v243-explore-back]').first().click();await p.waitForTimeout(500);
   ok(await p.locator('.vx2-card').first().isVisible(),`${tag}: vuelve a las herramientas`);
   /* 9 · Inicio desde la barra */
   await p.locator('.vive-mobile-dock-item[aria-label="Inicio"]').click();await p.waitForTimeout(500);
   ok(await p.locator('.vive-mobile-dock-item.active[aria-label="Inicio"]').count()===1,`${tag}: el botón regresa a Inicio`);
   /* 10 · Ruta heredada */
   await p.evaluate(()=>window.__T.go('mobilesearch'));await p.waitForTimeout(500);
   ok(await p.locator('.vx2-card').count()>0&&await p.locator('h1').first().innerText()==='Explorar',`${tag}: la ruta antigua de Buscar abre Explorar`);
   eq(errs.length,0,`${tag}: sin errores (${errs[0]||''})`);await ctx.close()}
  console.log(`OK Explorar unificado (${process.env.EXPL_BROWSER||'chromium'}) — ${n} comprobaciones`);
 }finally{await b.close()}
})().catch(e=>{console.error('FALLO:',e.message);process.exit(1)});
