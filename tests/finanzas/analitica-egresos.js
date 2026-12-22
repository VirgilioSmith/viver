/* Analítica avanzada: egresos e ingresos con la misma fuente que Egresos/Ingresos/Flujo.
   Datos simulados: un cobro de nómina con retenciones (SFS, ISR, AFP) y un gasto con fecha futura.
   Uso: node tests/finanzas/analitica-egresos.js  ·  ARRANQUE_BROWSER=webkit node tests/finanzas/analitica-egresos.js */
process.env.FREEZE=process.env.FREEZE||'2026-09-15T12:00:00';
process.env.EXTRA_T='inc:m=>vIncMonth(m),go2:pg=>{ui.page=pg;ui.year=2026;render()}';
const pw=require('playwright');const open=require('../harness');
(async()=>{
 const engine=process.env.ARRANQUE_BROWSER==='webkit'?'webkit':'chromium';
 const b=await pw[engine].launch();const {p}=await open(b,1440,1000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 let ok=0;const fail=[];const check=(c,msg)=>{c?ok++:fail.push(msg)};
 await p.evaluate(()=>{
  const db=window.__T.dbg();
  let sch=(db.incomeSchedules||[])[0];
  if(!sch){sch={id:'sch-prueba',name:'Empleo de prueba',kind:'formal',currency:'DOP',frequency:'monthly',active:true};db.incomeSchedules=[sch]}
  const acc=db.accounts.find(a=>a.currency==='DOP'&&!a.archived);
  db.transactions.push({id:'tx-nomina-prueba',type:'income',date:'2026-09-05',amount:89090,currency:'DOP',accountId:acc.id,category:'Salario y nómina',subcategory:'Salario',note:'Nómina simulada',incomeScheduleId:sch.id,payrollSnapshot:{kind:'formal',gross:100000,afp:2870,sfs:3040,isr:5000,generalOther:0,companyItems:[]}});
  db.transactions.push({id:'tx-futuro-prueba',type:'expense',date:'2026-11-20',amount:77777,currency:'DOP',accountId:acc.id,category:'Vivienda',note:'Gasto con fecha futura'});
  window.__T.inv();window.__T.go2('advanced');
 });
 await p.waitForTimeout(900);
 const r=await p.evaluate(()=>{
  const F=window.__T.fn,obs=9,ms=Array.from({length:12},(_,i)=>'2026-'+String(i+1).padStart(2,'0'));
  const exp=ms.map(m=>F.vExpMonth(m).total),inc=ms.map(m=>window.__T.inc(m).total);
  const val=s=>Number(String(s||'').replace(/[^0-9.\-]/g,''));
  const kpis=[...document.querySelectorAll('.matrix-top-kpis .kpi-value')].map(e=>e.textContent.trim()).filter(t=>/RD\$/.test(t));
  const row=cls=>[...document.querySelectorAll('.v27-balance-'+cls+' td')].map(td=>{const s=td.querySelector('[title]');return s?val(s.title.split('·').pop()):td.textContent.trim()});
  const tbl=kind=>{const sec=document.querySelector('.v16-'+kind);const foot=[...sec.querySelectorAll('.v12-split-footer td')];return {total:val(sec.querySelector('.v27-category-total')?.textContent),cells:foot.slice(1).map(td=>td.title?val(td.title):td.textContent.trim()),cats:[...sec.querySelectorAll('.v12-split-main .v12-sticky')].map(e=>e.textContent.replace(/[›⌄]/g,'').trim())}};
  return {exp,inc,obs,kpis,expRow:row('expense'),incRow:row('income'),te:tbl('expense'),ti:tbl('income')};
 });
 const sum=a=>Math.round(a.slice(0,r.obs).reduce((x,y)=>x+y,0)*100)/100;
 const money=s=>Number(String(s).replace(/[^0-9.\-]/g,''));
 const expYear=sum(r.exp),incYear=sum(r.inc);
 check(r.kpis.length>=3,'KPI no encontrados: '+JSON.stringify(r.kpis));
 check(money(r.kpis[0])===Math.round(incYear),'KPI Ingresos '+r.kpis[0]+' ≠ Ingresos/Flujo '+incYear);
 check(money(r.kpis[1])===Math.round(expYear),'KPI Egresos '+r.kpis[1]+' ≠ página Egresos '+expYear);
 check(money(r.kpis[2])===Math.round(incYear-expYear),'KPI Neto '+r.kpis[2]+' ≠ '+(incYear-expYear));
 for(let i=0;i<12;i++){
  if(i<r.obs){check(Math.abs(r.expRow[i+1]-r.exp[i])<.01,'Balance anual egresos mes '+(i+1)+': '+r.expRow[i+1]+' ≠ '+r.exp[i]);check(Math.abs(r.incRow[i+1]-r.inc[i])<.01,'Balance anual ingresos mes '+(i+1)+': '+r.incRow[i+1]+' ≠ '+r.inc[i]);check(Math.abs(r.te.cells[i]-r.exp[i])<.01,'Tabla egresos mes '+(i+1)+': '+r.te.cells[i]+' ≠ '+r.exp[i])}
  else{check(r.expRow[i+1]==='—','Balance anual mes futuro '+(i+1)+' debe ser —');check(r.te.cells[i]==='—','Tabla egresos mes futuro '+(i+1)+' debe ser —')}
 }
 check(Math.abs(r.te.total-expYear)<.01,'Total tabla egresos '+r.te.total+' ≠ '+expYear);
 check(Math.abs(r.te.cells[12]-expYear)<.01,'TOTAL EGRESOS fila '+r.te.cells[12]+' ≠ '+expYear);
 check(Math.abs(r.te.cells[13]-expYear/r.obs)<.01,'Promedio egresos '+r.te.cells[13]+' ≠ '+expYear/r.obs);
 check(Math.abs(r.ti.total-incYear)<.01,'Total tabla ingresos '+r.ti.total+' ≠ '+incYear);
 check(r.te.cats.includes('Salud')&&r.te.cats.includes('Impuestos y comisiones'),'Retenciones (SFS/ISR) no aparecen como egreso: '+r.te.cats);
 check(!r.te.cats.includes('Ahorro previsional'),'AFP no debe contarse como gasto');
 check(r.exp[8]>=8040,'Septiembre debe incluir SFS+ISR (8,040)');
 check(!errors.length,'Errores de página: '+errors.join(' | '));
 await b.close();
 if(fail.length){console.error('FALLO ('+engine+'):\n - '+fail.join('\n - '));process.exit(1)}
 console.log('OK ('+engine+'): '+ok+' comprobaciones superadas');
})();
