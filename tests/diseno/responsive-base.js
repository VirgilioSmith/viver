'use strict';
/* viver 1.1 · Fase 01 — base responsive «Mobile First, Desktop Optimized». Recorre 26 vistas en 22 tamaños (320–3840 px, vertical,
   horizontal y táctil) y exige: sin desborde horizontal; chrome coherente con el modo (móvil: dock sin barra lateral; escritorio: barra
   lateral sin dock); en pantallas muy anchas ninguna tarjeta se estira más allá del ancho máximo; en escritorio estrecho (791–1199 px)
   la barra superior, las pestañas del módulo y el selector de mes no se montan. Uso: node tests/diseno/responsive-base.js (RESP_BROWSER=webkit) */
const {chromium,webkit}=require('playwright');const open=require('../harness.js');
process.env.EXTRA_T=process.env.EXTRA_T||"mob:()=>isMobileViewport()";
const R='overview,wallet,banks,accounts,cards,loans,certificates,benefits,register,flow,income,expenses,budget,categories,recurring,personal,payments,pressure,advanced,annual,patrimony,projection,score,settings,mobilehub,mobilesearch'.split(',');
const VP=(process.env.VP||'320x640,375x667,390x844,430x932,600x900,768x1024,790x900,791x900,834x1112,900x900,1024x768,1180x820,1280x720,1440x900,1680x1050,1920x1080,2560x1440,3840x2160,844x390t,932x430t,768x1024t,1024x1366t').split(',');
(async()=>{const b=await (process.env.RESP_BROWSER==='webkit'?webkit:chromium).launch();const fallos=[];let n=0;
 for(const v of VP){const touch=v.endsWith('t');const [w,h]=v.replace('t','').split('x').map(Number);if(touch||w<791)process.env.TOUCH='1';else delete process.env.TOUCH;
  const {p,ctx}=await open(b,w,h);
  for(const r of R){if(!await p.evaluate(x=>{try{window.__T.go(x);return true}catch(_){return false}},r))continue;await p.waitForTimeout(150);n++;
   const iss=await p.evaluate(()=>{const vis=e=>{if(!e)return false;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility!=='hidden'&&c.display!=='none'};
    const vw=innerWidth,mob=window.__T.mob(),o=[];
    if(document.documentElement.scrollWidth>vw+1)o.push('desborde horizontal '+(document.documentElement.scrollWidth-vw)+'px');
    const dock=vis(document.querySelector('.vive-mobile-dock')),side=vis(document.querySelector('.sidebar'));
    if(mob&&side)o.push('barra lateral en móvil');if(!mob&&dock)o.push('dock móvil en escritorio');if(!mob&&!side)o.push('sin barra lateral en escritorio');
    if(!mob&&vw>=2200){const page=document.getElementById('page');if(page&&page.getBoundingClientRect().width>1841)o.push('contenido sin ancho máximo '+Math.round(page.getBoundingClientRect().width))}
    if(!mob&&vw<1200){const els=[...document.querySelectorAll('.topbar .top-actions>*,.universe-switch button,.module-switch-shell button,#page :is(.ff-dashboard-tools,.v1170-tools) label')].filter(vis);
     for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){if(els[i].contains(els[j])||els[j].contains(els[i]))continue;const A=els[i].getBoundingClientRect(),B=els[j].getBoundingClientRect();if(Math.min(A.right,B.right)-Math.max(A.left,B.left)>6&&Math.min(A.bottom,B.bottom)-Math.max(A.top,B.top)>6){o.push('solape en cabecera');i=els.length;break}}}
    return o});
   if(iss.length)fallos.push(`${v} ${r}: ${iss.join(' | ')}`)}
  await ctx.close()}
 console.log(fallos.length?fallos.join('\n')+`\n\nFALLAN: ${fallos.length} de ${n}`:`OK: ${n} combinaciones vista × tamaño sin conflictos móvil/escritorio`);await b.close();process.exit(fallos.length?1:0)})();
