/* Fila «Peso» del balance anual: la registra soma y Vive solo la lee. Datos simulados. En el teléfono Vive no ofrece Analítica avanzada, por eso solo se prueba en computadora.
   Uso: node tests/finanzas/peso-soma.js  ·  ARRANQUE_BROWSER=webkit node tests/finanzas/peso-soma.js */
process.env.FREEZE=process.env.FREEZE||'2026-12-20T12:00:00';
process.env.EXTRA_T=`ir:y=>{ui.page='advanced';ui.year=y;render()},caduca:()=>{pesoSoma.hasta=0},conSoma:datos=>{f33User={id:'u1'};f33Api={from:t=>{const f=[];const q={select:()=>q,eq:(k,v)=>(f.push(x=>x[k]===v),q),gte:(k,v)=>(f.push(x=>x.datos.date>=v),q),lte:(k,v)=>(f.push(x=>x.datos.date<=v),q),then:(a,b)=>Promise.resolve(datos.falla?{data:null,error:{message:'x'}}:{data:t==='soma_registros'?datos.filas.filter(x=>f.every(g=>g(x))):null,error:null}).then(a,b)};return q}}}`;
const pw=require('playwright');const open=require('../harness');
(async()=>{
 const b=await pw[process.env.ARRANQUE_BROWSER==='webkit'?'webkit':'chromium'].launch();
 let ok=0;const fail=[];const check=(c,m)=>{c?ok++:fail.push(m)};
 const P=(id,date,kg,x={})=>({user_id:'u1',tipo:'weights',id:String(id),borrado:false,datos:{id,date,kg},...x});
 const filas=[P(1,'2026-09-03',84),P(2,'2026-09-28',82),P(3,'2026-10-15',81),P(4,'2026-12-10',80),P(5,'2026-12-15',10,{borrado:true}),P(6,'2026-12-16',200,{user_id:'otro'}),P(7,'2025-05-01',90)];
 for(const [w,h] of [[1440,1000],[1100,800]]){
  const {p,ctx}=await open(b,w,h);const errs=[];p.on('pageerror',e=>errs.push(e.message));
  const fila=()=>p.evaluate(()=>{const r=document.querySelector('.v27-balance-weight');return r?[...r.children].map(c=>c.textContent.trim()):null});
  const dinero=()=>p.evaluate(()=>[...document.querySelectorAll('.compact-balance tbody tr:not(.v27-balance-weight)')].map(r=>r.textContent).join('|'));
  const ir=async(d,y=2026)=>{await p.evaluate(([d,y])=>{window.__T.conSoma(d);window.__T.caduca();window.__T.ir(y)},[d,y]);await p.waitForTimeout(400)};
  await ir({filas:[]});const antes=await dinero();check(await fila()===null,w+': sin pesos no hay fila');
  await ir({filas});let f=await fila();
  check(f&&f[0]==='Peso (lb)',w+': etiqueta '+f);check(f&&f[9].startsWith('180.8'),w+': septiembre usa el último peso '+f?.[9]);
  check(f&&f[10].startsWith('178.6')&&f[10].endsWith('↓'),w+': octubre baja '+f?.[10]);check(f&&f[11]==='—',w+': noviembre sin peso');check(f&&f[12].startsWith('176.4')&&f[12].endsWith('↓'),w+': diciembre ignora borrados y otras cuentas '+f?.[12]);
  check(f&&f[13]==='—'&&f[14]==='178.6',w+': total y promedio '+f?.slice(13));check(!/\$/.test((f||[]).join('')),w+': el peso no lleva signo de dinero');
  check(await dinero()===antes&&antes.length>50,w+': las cifras de dinero no cambian');
  if(process.env.SHOT)await (await p.$('.compact-balance')).screenshot({path:process.env.SHOT+w+'.png'});
  await ir({filas:[...filas,{user_id:'u1',tipo:'ajustes',id:'unidad',borrado:false,datos:{v:'kg'}}]});f=await fila();check(f&&f[0]==='Peso (kg)'&&f[12].startsWith('80'),w+': respeta kilos '+f);
  await ir({filas},2025);f=await fila();check(f&&f[5].startsWith('198.4')&&f[12]==='—',w+': otro año '+f);
  await ir({falla:true,filas:[]},2024);check(await fila()===null&&(await dinero()).length>50,w+': si soma falla, el balance sigue');
  check(!errs.length,w+': '+errs.join());await ctx.close();
 }
 await b.close();console.log(`${ok} comprobaciones correctas, ${fail.length} fallos`);fail.forEach(x=>console.log(' ✕ '+x));process.exit(fail.length?1:0);
})();
