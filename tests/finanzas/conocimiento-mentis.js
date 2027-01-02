/* Filas «Libros», «Cursos» y «Certificados» del balance anual: las registra mentis y Vive solo las cuenta. Datos simulados.
   Uso: node tests/finanzas/conocimiento-mentis.js  ·  ARRANQUE_BROWSER=webkit node tests/finanzas/conocimiento-mentis.js */
process.env.FREEZE=process.env.FREEZE||'2026-12-20T12:00:00';
process.env.EXTRA_T=`ir:y=>{ui.page='advanced';ui.year=y;render()},caduca:()=>{saberMentis.hasta=0},conMentis:d=>{f33User={id:'u1'};f33Api={rpc:async(n,a)=>d.falla?{data:null,error:{message:'x'}}:{data:n==='mentis_resumen'&&a.p_anio===2026?d.filas:[],error:null},from:()=>{const q={select:()=>q,eq:()=>q,gte:()=>q,lte:()=>q,then:(a,b)=>Promise.resolve({data:[],error:null}).then(a,b)};return q}}}`;
const pw=require('playwright');const open=require('../harness');
(async()=>{
 const b=await pw[process.env.ARRANQUE_BROWSER==='webkit'?'webkit':'chromium'].launch();
 let ok=0;const fail=[];const check=(c,m)=>{c?ok++:fail.push(m)};
 const filas=[{tipo:'libros',mes:3,cantidad:2},{tipo:'libros',mes:12,cantidad:1},{tipo:'cursos',mes:12,cantidad:1}];
 for(const [w,h] of [[1440,1000],[1100,800]]){
  const {p,ctx}=await open(b,w,h);const errs=[];p.on('pageerror',e=>errs.push(e.message));
  const leer=()=>p.evaluate(()=>[...document.querySelectorAll('.v27-balance-weight')].map(r=>[...r.children].map(c=>c.textContent.trim())));
  const dinero=()=>p.evaluate(()=>[...document.querySelectorAll('.compact-balance tbody tr:not(.v27-balance-weight)')].map(r=>r.textContent).join('|'));
  const ir=async(d,y=2026)=>{await p.evaluate(([d,y])=>{window.__T.conMentis(d);window.__T.caduca();window.__T.ir(y)},[d,y]);await p.waitForTimeout(400)};
  await ir({filas:[]});const antes=await dinero();check((await leer()).length===0,w+': sin nada no hay filas');
  await ir({filas});let f=await leer();
  check(f.map(r=>r[0]).join()==='Libros,Cursos',w+': solo los tipos con algo '+f.map(r=>r[0]));
  check(f[0]?.[3]==='2'&&f[0][12]==='1'&&f[0][1]==='—'&&f[0][13]==='3'&&f[0][14]==='0.3',w+': libros por mes, total y promedio '+f[0]);
  check(!/\$/.test(f.flat().join('')),w+': sin signo de dinero');check(await dinero()===antes&&antes.length>50,w+': las cifras de dinero no cambian');
  if(process.env.SHOT)await (await p.$('.compact-balance')).screenshot({path:process.env.SHOT+w+'.png'});
  await ir({filas},2025);check((await leer()).length===0,w+': otro año sin filas');
  await ir({falla:true},2024);check((await leer()).length===0&&(await dinero()).length>50,w+': si mentis falla, el balance sigue');
  check(!errs.length,w+': '+errs.join());await ctx.close();
 }
 await b.close();console.log(`${ok} comprobaciones correctas, ${fail.length} fallos`);fail.forEach(x=>console.log(' ✕ '+x));process.exit(fail.length?1:0);
})();
