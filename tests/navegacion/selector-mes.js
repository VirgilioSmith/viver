/* Selector de mes único: en Explorar, Ingresos, Egresos, Flujo, Patrimonio y Presupuestos hay un selector real
   en el mismo lugar (encabezado en PC; a la derecha del título en móvil) y cambia el mes de toda la pantalla. */
const assert=require('node:assert/strict');
const open=require('../harness.js');
const {chromium,webkit}=require('playwright');
const PAGES=['income','expenses','flow','patrimony','budget','categories'];
(async()=>{
 const engine=process.env.MES_BROWSER==='webkit'?webkit:chromium;
 const browser=await engine.launch();
 try{
  for(const [W,H,mobile] of [[1440,900,false],[390,844,true]]){
   process.env.TOUCH=mobile?'1':'';
   const {p,ctx}=await open(browser,W,H);
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   const pos={};
   for(const pg of PAGES){
    await p.evaluate(x=>window.__T.go(x),pg);await p.waitForTimeout(700);
    const info=await p.evaluate(()=>{
     const inp=[...document.querySelectorAll('#app input[type=month]')].find(i=>!i.closest('dialog,.modal,.modal-layer'));
     if(!inp)return null;const host=inp.closest('label')||inp,q=host.getBoundingClientRect();
     return {x:Math.round(q.x),y:Math.round(q.y),w:Math.round(q.width),h:Math.round(q.height),inHeader:!!host.closest('[data-vhd-period]'),txt:host.textContent.trim()};
    });
    assert.ok(info,`${W}px · ${pg}: falta el selector de mes`);
    assert.match(info.txt,/Mes actual/,`${W}px · ${pg}: muestra «Mes actual»`);
    if(!mobile)assert.ok(info.inHeader,`PC · ${pg}: el selector va en el encabezado`);
    pos[pg]=info;
    // Cambiar a otro mes cambia el estado global y se refleja en la pantalla.
    const before=await p.evaluate(()=>window.__T.ui().month||'');
    const target=await p.evaluate(()=>{const cur=new Date(window.__T.fn.today()+'T12:00:00');cur.setMonth(cur.getMonth()-1);return cur.toISOString().slice(0,7)});
    await p.evaluate(t=>{const inp=[...document.querySelectorAll('#app input[type=month]')].find(i=>!i.closest('dialog,.modal,.modal-layer'));inp.value=t;inp.dispatchEvent(new Event('input',{bubbles:true}));inp.dispatchEvent(new Event('change',{bubbles:true}))},target);
    await p.waitForTimeout(700);
    const after=await p.evaluate(()=>({month:window.__T.ui().month,txt:[...document.querySelectorAll('#app input[type=month]')].map(i=>(i.closest('label')||i).textContent.trim()).join('|')}));
    assert.equal(after.month,target,`${W}px · ${pg}: el mes cambia (${before} → ${target})`);
    assert.doesNotMatch(after.txt,/^Mes actual$/,`${W}px · ${pg}: el selector deja de decir «Mes actual»`);
    await p.evaluate(()=>{window.__T.ui().month=window.__T.fn.today().slice(0,7)});
   }
   // Misma posición y tamaño en todas las pantallas (Presupuestos conserva su propio contenedor en móvil).
   const ref=pos.expenses;
   for(const pg of ['income','flow','patrimony']){
    assert.equal(pos[pg].x+pos[pg].w,ref.x+ref.w,`${W}px · ${pg}: borde derecho alineado con Egresos`);
    assert.equal(pos[pg].y,ref.y,`${W}px · ${pg}: misma altura que Egresos`);
    assert.equal(pos[pg].w,ref.w,`${W}px · ${pg}: mismo ancho que Egresos`);
   }
   assert.deepEqual(errors,[],'sin errores de página');
   await ctx.close();
   console.log(`OK selector de mes · ${W}px`);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exit(1)});
