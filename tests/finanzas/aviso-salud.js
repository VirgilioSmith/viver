/* Aviso de salud: escondido, salta a ratos, solo citas de salud de soma. Datos simulados. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
process.env.EXTRA_T=`conCitas:filas=>{f33User={id:'u1'};f33Api={from:()=>{const f=[];const q={select:()=>q,eq:(k,v)=>{f.push([k,v]);return q},gte:()=>q,lte:()=>q,then:r=>r({data:filas.filter(x=>f.every(([k,v])=>k==='tipo'?v==='events':k==='datos->>cat'?x.datos.cat===v:true))})};return q}};citasSoma.hasta=0;return citasSomaLeer().then(saludAviso)},toca:(c,d,h,q)=>saludTocaAhora(c,d,h,q)`;
const open=require('../harness');
(async()=>{const b=await chromium.launch();
 for(const [w,h,t] of [[390,844,'1'],[1440,900,'']]){process.env.TOUCH=t;const {p,ctx}=await open(b,w,h);const errores=[];p.on('pageerror',e=>errores.push(e.message));
  const r=await p.evaluate(()=>{const x=window.__T,hoy=x.fn.today(),mas=n=>{const d=new Date(hoy+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
   const lejos=[{id:'1',nombre:'Dentista',fecha:mas(12),hora:''}];let sale=0,noSale=0,horas=new Set();
   for(let i=1;i<=90;i++){const dia='2027-03-'+i;let primera=-1;for(let h=0;h<24;h++)if(x.toca(lejos,dia,h,'u1')){primera=h;break}if(primera<0)noSale++;else{sale++;horas.add(primera)}}
   return {sale,noSale,horas:[...horas].sort((a,b)=>a-b),hoyTemprano:!!x.toca([{id:'2',nombre:'Hoy',fecha:hoy,hora:''}],hoy,0,'u1'),vacio:x.toca([],hoy,23,'u1'),manana:mas(1)}});
  assert.ok(r.sale>30&&r.noSale>10,'sale unos días sí y otros no '+JSON.stringify(r));
  assert.ok(r.horas.length>6&&r.horas[0]>=7&&r.horas.at(-1)<=20,'a horas distintas '+r.horas);
  assert.ok(r.hoyTemprano,'una cita de hoy sale siempre');assert.equal(r.vacio,null);
  await p.evaluate(m=>window.__T.conCitas([{id:'g',datos:{cat:'give',name:'Donación',date:m,status:'planned'}}]),r.manana);
  assert.equal(await p.locator('#v-salud-aviso').count(),0,'lo que no es salud no sale');
  await p.evaluate(m=>window.__T.conCitas([{id:'s',datos:{cat:'health',name:'Dermatólogo',date:m,time:'10:30',doctor:'Dra. Prueba',status:'planned'}}]),r.manana);
  const movil=w<791,aviso=p.locator(movil?'.v-salud':'#v-salud-aviso');await aviso.waitFor();
  assert.match(await aviso.innerText(),movil?/Dermatólogo[\s\S]*Es mañana[\s\S]*Dra\. Prueba/:/Dermatólogo[\s\S]*Es mañana/);
  assert.doesNotMatch(await aviso.innerText(),/Pago|Visa|RD\$/);
  if(movil){assert.equal(await p.locator('.v985-grid').count(),0,'Salud toma el sitio del panorama');assert.equal(await p.locator('#v-salud-aviso').count(),0,'en teléfono no flota');assert.equal(await p.locator('.v985-title h2').innerText(),'Salud')}
  const caja=await aviso.boundingBox();assert.ok(caja.x>=0&&caja.x+caja.width<=w,'dentro de la pantalla');
  if(process.env.SALUD_FOTO)await p.waitForTimeout(600),await p.screenshot({path:process.env.SALUD_FOTO+'/salud-'+w+'.png'});
  await aviso.getByRole('button',{name:movil?'Listo por hoy':'Listo'}).click();
  assert.equal(await aviso.count(),0,'«Listo» lo quita');
  await p.evaluate(()=>window.__T.conCitas([]));
  await p.evaluate(m=>window.__T.conCitas([{id:'s',datos:{cat:'health',name:'Dermatólogo',date:m,status:'planned'}}]),r.manana);
  assert.equal(await aviso.count(),0,'tras «Listo» no vuelve ese día');
  if(movil){
   await p.locator('.v985-grid').waitFor();assert.equal(await p.locator('.v985-title h2').innerText(),'Tu panorama','sin aviso vuelve «Tu panorama»');
   const w=p.locator('[data-v105-widget=salud]');await w.waitFor();assert.match(await w.innerText(),/Dermatólogo/);
   await p.evaluate(()=>window.__T.conCitas([]));await p.waitForTimeout(300);assert.match(await w.innerText(),/Anota tu primera cita/);
   if(process.env.SALUD_FOTO){await w.scrollIntoViewIfNeeded();await p.screenshot({path:process.env.SALUD_FOTO+'/salud-widget.png'})}
  }
  assert.deepEqual(errores,[]);await ctx.close();console.log('OK aviso de salud · '+w+'px');
 }
 await b.close()})().catch(e=>{console.error(e);process.exitCode=1});
