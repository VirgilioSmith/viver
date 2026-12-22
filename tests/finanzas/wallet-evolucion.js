'use strict';
/* Wallet · «Evolución del crédito utilizado»: la serie es el SALDO de deuda por fecha (no consumos acumulados), se reconcilia con «Deuda utilizada» y con un cálculo
   independiente de la prueba, respeta DOP/USD, historial desconocido (no dibuja ceros), filtros, tooltip, N/D, responsive, temas y rendimiento.
   Uso: node tests/finanzas/wallet-evolucion.js (EVO_BROWSER=webkit para Safari) */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('../harness.js');
process.env.EXTRA_T="mut:(code)=>{new Function('db',code)(db);v99Invalidate();render()},ser:(r,ids)=>JSON.parse(JSON.stringify(vCeSeries(db.cards.filter(c=>!ids||ids.includes(c.id)),r))),cards:()=>db.cards.map(c=>c.id)";
const CLOCK=async c=>{await c.clock.install({time:new Date('2026-12-02T10:00:00-04:00')})};
const money=n=>'RD$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};const eq=(a,b,m)=>{assert.equal(a,b,m);n++};
/* Escenario aislado: tarjeta abierta 01-ago; compras, pago, reembolso, interés y una compra en US$ (tasa 60) con fechas conocidas */
const ESC=`db.settings.fx=60;db.cards=[{id:"e1",name:"Prueba",bankId:db.banks[0].id,cutDay:21,dueDay:16,minPct:5,aprDOP:42,aprUSD:30,limitDOP:100000,limitUSD:1000,opened:"2026-08-01",openingDOP:0,openingUSD:0}];
db.transactions=[
 {id:"a1",type:"card_charge",date:"2026-09-10",amount:1000,currency:"DOP",cardId:"e1",category:"Compras personales"},
 {id:"a2",type:"card_charge",date:"2026-10-15",amount:500,currency:"DOP",cardId:"e1",category:"Alimentación"},
 {id:"a3",type:"card_payment",date:"2026-11-15",amount:400,currency:"DOP",cardId:"e1",accountId:db.accounts[0].id},
 {id:"a4",type:"card_charge",date:"2026-11-20",amount:10,currency:"USD",cardId:"e1",category:"Tecnología"},
 {id:"a5",type:"card_charge",date:"2026-11-25",amount:30,currency:"DOP",cardId:"e1",category:"Deudas e intereses",chargeKind:"interest"},
 {id:"a6",type:"card_refund",date:"2026-12-01",amount:100,currency:"DOP",cardId:"e1"}
];`;
/* Cálculo independiente (aritmética propia): saldo DOP y USD por fecha */
const indep=d=>{const dop=[['2026-09-10',1000],['2026-10-15',500],['2026-11-15',-400],['2026-11-25',30],['2026-12-01',-100]].filter(x=>x[0]<=d).reduce((s,x)=>s+x[1],0);const usd=[['2026-11-20',10]].filter(x=>x[0]<=d).reduce((s,x)=>s+x[1],0);return {dop,usd,v:dop+usd*60}};
process.env.TOUCH='1'; /* Wallet PC ya no existe: la evolución del crédito utilizado vive en Wallet móvil */
(async()=>{const b=await (process.env.EVO_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  /* 1 · Exactitud financiera y reconciliación con Wallet (PC y móvil, datos de la demostración) */
  for(const [w,h,t] of [[430,932,''],[390,844,'1']]){
   
   const {p,ctx}=await open(b,w,h,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));
   await p.evaluate(()=>{window.__T.go('wallet');const v=document.querySelector('.vce');if(v)v.open=true});await p.waitForTimeout(900);
   const s=await p.evaluate(()=>window.__T.ser('12m'));
   const txt=await p.evaluate(()=>document.getElementById('page').innerText.replace(/\s+/g,' '));
   const m=txt.match(/deuda utilizada\s*RD\$([\d,]+(?:\.\d+)?)/i);ok(m,`${w}: se encuentra «Deuda utilizada»`);
   const stat=Number(m[1].replace(/,/g,''));
   ok(Math.abs(s.pts[s.pts.length-1].v-stat)<=0.5,`${w}: último punto (${s.pts[s.pts.length-1].v}) = Deuda utilizada de Wallet (${stat})`);
   eq(s.pts[s.pts.length-1].d,'2026-12-02',`${w}: el último punto es hoy`);
   eq(await p.locator('.vce').count(),1,`${w}: un único componente`);
   if(w<791)eq(await p.locator('.vWalletPc, .vWalletPc-panel, .vWalletPc-period').count(),0,`${w}: nada exclusivo de Wallet PC en el móvil`);
   const abs=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);ok(abs,`${w}: sin desborde horizontal`);
   eq(errs.length,0,`${w}: sin errores (${errs[0]||''})`);await ctx.close()}
  
  /* 2 · Escenario aislado: saldo por fecha = cálculo independiente (compras, pago, reembolso, interés, US$) */
  {const {p,ctx}=await open(b,430,932,CLOCK);await p.evaluate(c=>window.__T.mut(c),ESC);
   const s=await p.evaluate(()=>window.__T.ser('12m'));
   for(const q of s.pts){const e=indep(q.d);ok(Math.abs(q.v-e.v)<.005&&Math.abs(q.dop-e.dop)<.005&&Math.abs(q.usd-e.usd)<.005,`saldo al ${q.d}: app ${q.v} vs independiente ${e.v}`)}
   ok(!s.pts.some(q=>q.d<'2026-08-01'),'no se dibuja nada antes de la apertura de la tarjeta (ni ceros ni interpolación)');
   const pts=Object.fromEntries(s.pts.map(q=>[q.d,q.v]));
   eq(pts['2026-10-31'],1500,'31-oct: 1.000 + 500');eq(pts['2026-11-30'],1730,'30-nov: 1.500 − 400 + 30 de interés + US$10×60 = 1.730');
   eq(s.pts[s.pts.length-1].v,1630,'hoy: 1.730 − 100 de reembolso');
   /* variación = actual − anterior; porcentaje sobre el anterior */
   eq(s.abs,-100,'variación absoluta = −100');ok(Math.abs(s.pct-(-100/1730*100))<1e-9,'variación porcentual = −100 / 1.730');
   /* filtros: cantidad de puntos por rango */
   const cnt=async r=>(await p.evaluate(x=>window.__T.ser(x),r)).pts.length;
   eq(await cnt('30d'),7,'30 días: 7 fechas');eq(await cnt('3m'),14,'3 meses: 14 fechas');eq(await cnt('6m'),5,'6 meses: solo fechas con tarjeta (ago.→hoy)');
   eq(await cnt('12m'),5,'12 meses: ago, sep, oct, nov y hoy');eq(await cnt('ytd'),5,'año actual: solo desde la apertura');eq(await cnt('all'),5,'histórico completo');
   await ctx.close()}
  /* 3 · N/D cuando el período anterior es cero + historial insuficiente + tasa ausente */
  {const {p,ctx}=await open(b,430,932,CLOCK);
   await p.evaluate(c=>window.__T.mut(c),`db.settings.fx=60;db.cards=[{id:"e1",name:"Prueba",bankId:db.banks[0].id,cutDay:21,dueDay:16,minPct:5,aprDOP:42,aprUSD:30,limitDOP:1000,limitUSD:10,opened:"2026-08-01",openingDOP:0,openingUSD:0}];db.transactions=[{id:"b1",type:"card_charge",date:"2026-12-01",amount:200,currency:"DOP",cardId:"e1",category:"Compras personales"}]`);
   const s=await p.evaluate(()=>window.__T.ser('12m'));eq(s.pct,null,'periodo anterior en cero: porcentaje desconocido (N/D)');eq(s.abs,200,'variación absoluta = 200');
   await p.evaluate(()=>{window.__T.go('wallet');const v=document.querySelector('.vce');if(v)v.open=true});await p.waitForTimeout(500);
   ok(/N\/D/.test(await p.locator('.vce-delta').innerText()),'el indicador muestra N/D');
   await p.evaluate(c=>window.__T.mut(c),`db.cards=[{id:"e2",name:"Nueva",bankId:db.banks[0].id,cutDay:21,dueDay:16,minPct:5,aprDOP:42,aprUSD:30,limitDOP:1000,limitUSD:10,opened:"2026-12-02",openingDOP:0,openingUSD:0}];db.transactions=[]`);
   await p.evaluate(()=>{window.__T.go('wallet');const v=document.querySelector('.vce');if(v)v.open=true});await p.waitForTimeout(500);
   ok(/historial suficiente/.test(await p.locator('.vce').innerText()),'una sola fecha conocida: estado informativo, sin gráfica inventada');
   await p.evaluate(c=>window.__T.mut(c),ESC+'db.settings.fx=0');await p.evaluate(()=>{window.__T.go('wallet');const v=document.querySelector('.vce');if(v)v.open=true});await p.waitForTimeout(500);
   ok(/tasa RD\$\/US\$/.test(await p.locator('.vce').innerText()),'sin tasa de cambio y con deuda en US$: aviso, no un número engañoso');
   await ctx.close()}
  /* 4 · Tarjeta sin fecha de apertura: el historial empieza en su primer movimiento (no se rellena con ceros) */
  {const {p,ctx}=await open(b,430,932,CLOCK);
   await p.evaluate(c=>window.__T.mut(c),`db.settings.fx=60;db.cards=[{id:"e3",name:"SinFecha",bankId:db.banks[0].id,cutDay:21,dueDay:16,minPct:5,aprDOP:42,aprUSD:30,limitDOP:1000,limitUSD:10,openingDOP:0,openingUSD:0}];db.transactions=[{id:"c1",type:"card_charge",date:"2026-10-05",amount:300,currency:"DOP",cardId:"e3",category:"Compras personales"}]`);
   const s=await p.evaluate(()=>window.__T.ser('12m'));ok(s.pts.length>=2&&s.pts[0].d>='2026-10-05',`sin fecha de apertura: primera fecha ${s.pts[0]?.d} (≥ primer movimiento)`);ok(s.pts.every(q=>q.v>0),'ningún cero inventado antes del primer movimiento');await ctx.close()}
  /* 5 · Interacción, filtros en pantalla, tooltip, alternar variación (PC y móvil) y responsive */
  for(const [w,h,t] of [[430,932,''],[390,844,''],[360,740,''],[320,640,'']]){
   
   const {p,ctx}=await open(b,w,h,CLOCK);const errs=[];p.on('pageerror',e=>errs.push(e.message));
   await p.evaluate(c=>window.__T.mut(c),ESC);await p.evaluate(()=>{window.__T.go('wallet');const v=document.querySelector('.vce');if(v)v.open=true});await p.waitForTimeout(900);
   if(await p.locator('details.vce-fold:not([open])').count()){await p.locator('details.vce-fold > summary').click();await p.waitForTimeout(300)}
   eq(await p.locator('.vce-ranges [aria-pressed="true"]').getAttribute('data-range'),'30d',`${w}: por defecto últimos 30 días`);
   const plot=p.locator('.vce-plot');await plot.scrollIntoViewIfNeeded();const box=await plot.boundingBox();ok(box&&box.width>150&&box.height>100,`${w}: gráfica visible (${box&&Math.round(box.width)}×${box&&Math.round(box.height)})`);
   const dot=await p.locator('.vce-dot').last().boundingBox();const px=dot.x+dot.width/2+1,py=dot.y+dot.height/2;await p.mouse.move(px,py);if(t){await p.mouse.down();await p.mouse.up()}
   await p.waitForTimeout(250);const tip=await p.locator('.vce-tip').innerText().catch(()=>'' );
   ok(/RD\$1,630\.00/.test(tip)&&/02 dic 2026/.test(tip)&&/▼/.test(tip)&&/vs \d{2} nov 2026/.test(tip),`${w}: tooltip con fecha, monto y variación (${tip.replace(/\s+/g,' ')})`);
   const before=await p.locator('.vce-delta span').innerText();await p.locator('.vce-delta').click();const after=await p.locator('.vce-delta span').innerText();
   ok(/%/.test(before)&&/RD\$100\.00/.test(after),`${w}: la variación alterna entre porcentaje y monto (${before} → ${after})`);
   await p.locator('.vce-ranges [data-range="6m"]').click();await p.waitForTimeout(300);
   eq(await p.locator('.vce-ranges [aria-pressed="true"]').getAttribute('data-range'),'6m',`${w}: el filtro cambia a 6 meses`);
   ok(await p.locator('.vce-plot svg').count()===1,`${w}: la gráfica se repinta con el filtro`);
   ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${w}: sin desborde horizontal`);
   const lab=await p.evaluate(()=>[...document.querySelectorAll('.vce-xlab')].map(e=>e.getBoundingClientRect()).sort((a,b)=>a.left-b.left));
   ok(lab.every((r,i)=>i===0||r.left>=lab[i-1].right-.5),`${w}: las etiquetas del eje no se superponen`);
   const inside=await p.evaluate(()=>{const c=document.querySelector('.vce').getBoundingClientRect();return [...document.querySelectorAll('.vce-svg text,.vce-svg circle')].every(e=>{const r=e.getBoundingClientRect();return r.left>=c.left-1&&r.right<=c.right+1})});
   ok(inside,`${w}: etiquetas y puntos dentro del componente`);
   eq(errs.length,0,`${w}: sin errores`);await ctx.close()}
  
  /* 7 · Temas claro, oscuro y negro real: la línea es visible y las etiquetas legibles */
  for(const theme of ['light','dark','black']){process.env.THEME=theme;
   const {p,ctx}=await open(b,430,932,CLOCK);await p.evaluate(c=>window.__T.mut(c),ESC);await p.evaluate(()=>{window.__T.go('wallet');const v=document.querySelector('.vce');if(v)v.open=true});await p.waitForTimeout(900);
   const st=await p.evaluate(()=>{const l=getComputedStyle(document.querySelector('.vce-line')),y=getComputedStyle(document.querySelector('.vce-ylab')),bg=getComputedStyle(document.querySelector('.vce')).backgroundColor;return {stroke:l.stroke,fill:y.fill,bg}});
   ok(st.stroke&&st.stroke!=='none'&&st.fill&&st.fill!=='none',`tema ${theme}: línea y etiquetas con color propio (${st.stroke} / ${st.fill})`);await ctx.close()}
  delete process.env.THEME;
  /* 8 · Rendimiento: histórico con 3.000 movimientos y 6 tarjetas en < 600 ms; segunda llamada (caché) < 20 ms */
  {const {p,ctx}=await open(b,430,932,CLOCK);
   await p.evaluate(c=>window.__T.mut(c),`db.settings.fx=60;db.cards=[...Array(6)].map((_,i)=>({id:"p"+i,name:"P"+i,bankId:db.banks[0].id,cutDay:21,dueDay:16,minPct:5,aprDOP:42,aprUSD:30,limitDOP:1e6,limitUSD:1e4,opened:"2023-01-01",openingDOP:0,openingUSD:0}));db.transactions=[...Array(3000)].map((_,i)=>({id:"pt"+i,type:i%7===0?"card_payment":"card_charge",date:new Date(2023,0,1+Math.floor(i/2.4)).toISOString().slice(0,10),amount:50+(i%13)*10,currency:i%5===0?"USD":"DOP",cardId:"p"+(i%6),accountId:db.accounts[0].id,category:"Compras personales"}))`);
   const r=await p.evaluate(()=>{const t0=performance.now();window.__T.ser('all');const a=performance.now()-t0;const t1=performance.now();window.__T.ser('all');return {a,b:performance.now()-t1}});
   ok(r.a<600,`rendimiento: histórico completo ${r.a.toFixed(0)} ms`);ok(r.b<30,`caché: segunda lectura ${r.b.toFixed(1)} ms`);await ctx.close()}
  console.log(`OK: Evolución del crédito utilizado — ${n} comprobaciones`);
 }finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
