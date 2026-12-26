'use strict';
/* Necesita zoom real de página: Chromium sin ventana lo ignora. Uso: ESPACIOS_VENTANA=1 xvfb-run -a node tests/pc/espacios-pc.js */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
const open=require('../harness');

const routes=['wallet','banks','overview','register','flow','income','expenses','accounts','cards','loans','certificates','benefits','personal','payments','transactions','recurring','budget','annual','analytics','categories','advanced','patrimony','projection','pressure','mobilehub','mobilesearch','settings','vision','personalize'];
const configurations=[[1024,768],[1440,900],[2560,1080]];
const baseline=process.env.SPACING_BASELINE;

async function measure(width,height,zoom,mobile=false){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'viver-spacing-'));
 fs.mkdirSync(path.join(profile,'Default'));
 // Chromium desktop page zoom. The default storage partition has key "x".
 fs.writeFileSync(path.join(profile,'Default','Preferences'),JSON.stringify({
  partition:{default_zoom_level:{x:Math.log(zoom)/Math.log(1.2)}}
 }));
 const context=await chromium.launchPersistentContext(profile,{headless:process.env.ESPACIOS_VENTANA!=='1',viewport:{width,height},isMobile:mobile,hasTouch:mobile});
 try{
  const {p}=await open({newContext:async()=>context},width,height);
  assert.ok(Math.abs(await p.evaluate(()=>devicePixelRatio)-zoom)<.002,'Chromium must apply real page zoom');
  assert.ok(Math.abs(await p.evaluate(()=>innerWidth)-width/zoom)<2,'Browser zoom must change the CSS viewport');
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const snapshots={};
  for(const route of routes){
   await p.evaluate(route=>window.__T.go(route),route);
   snapshots[route]=await p.evaluate(()=>{
    const page=document.querySelector('#page'),main=page.parentElement;
    const rect=el=>{
     if(!el)return null;
     const {left,right}=el.getBoundingClientRect();
     const css=getComputedStyle(el);
     return [left,right,css.paddingInlineStart,css.paddingInlineEnd];
    };
    return {nav:rect(main.previousElementSibling),main:rect(main),header:rect(main.querySelector('.topbar')),page:rect(page),
     root:rect([...page.children].find(el=>el.getBoundingClientRect().width>100)),viewport:innerWidth,documentWidth:document.documentElement.scrollWidth};
   });
  }
  assert.deepEqual(errors,[]);
  return snapshots;
 }finally{
  await context.close();
  fs.rmSync(profile,{recursive:true,force:true});
 }
}

(async()=>{
 const widths=(process.env.SPACING_WIDTHS||'').split(',').filter(Boolean).map(Number);
 for(const [width,height] of configurations.filter(([w])=>!widths.length||widths.includes(w))){
  for(const zoom of [1,.9]){
   const label=width+' px al '+Math.round(zoom*100)+' %';
   if(baseline)process.env.ROOT=baseline;
   const previous=baseline?await measure(width,height,zoom):null;
   delete process.env.ROOT;
   const current=await measure(width,height,zoom);
   const ref=current.wallet;
   for(const [route,view] of Object.entries(current)){
    const message=label+' · '+route;
    if(previous&&['wallet','banks','accounts','loans','certificates','cards','benefits'].includes(route))
     assert.deepEqual(view,previous[route],message+' · referencia intacta');
    for(const part of ['nav','main','header','page'])
     assert.deepEqual(view[part].slice(0,2),ref[part].slice(0,2),message+' · '+part);
    /* Ajustes va centrado con su propio ancho máximo (1180 px): no se compara su contenedor. */
    if(['overview','pressure','mobilehub'].includes(route)){
     assert.deepEqual(view.root.slice(0,2),ref.page.slice(0,2),message+' · contenedor exterior');
     assert.deepEqual(view.root.slice(2),['0px','0px'],message+' · sin márgenes internos duplicados');
    }
    assert.ok(view.documentWidth<=view.viewport+1,message+' · desbordamiento horizontal');
   }
   console.log(label+': '+routes.length+' vistas alineadas');
  }
 }
 if(baseline&&!widths.length){
  process.env.ROOT=baseline;
  const previous=await measure(390,844,1,true);
  delete process.env.ROOT;
  assert.deepEqual(await measure(390,844,1,true),previous,'El layout móvil conserva las dimensiones de referencia');
  console.log('390 px móvil: '+routes.length+' vistas con las mismas dimensiones');
 }
})().catch(error=>{console.error(error);process.exitCode=1});
