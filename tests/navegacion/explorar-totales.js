/* Explorar móvil: Ingresos y Egresos coinciden con las páginas Ingresos y Egresos (con nómina con descuentos y beneficios). */
const assert=require('node:assert/strict');const {chromium,webkit}=require('playwright');const open=require('../harness.js');
const num=s=>Number(String(s).replace(/[^\d.-]/g,''));
(async()=>{process.env.TOUCH='1';const b=await (process.env.EXPT_BROWSER==='webkit'?webkit:chromium).launch();
 const {p,ctx}=await open(b,390,844);
 await p.evaluate(()=>{const T=window.__T,d=T.dbg(),ym=T.fn.today().slice(0,7);
  const inc=d.transactions.find(t=>t.type==='income'&&String(t.date).startsWith(ym));
  d.incomeSchedules=d.incomeSchedules||[];d.incomeSchedules.push({id:'S1',name:'Salario'});
  inc.incomeScheduleId='S1';inc.payrollSnapshot={afp:3000,sfs:2500,isr:4000,generalOther:0,companyItems:[]};
  d.transactions.push({id:'rw1',type:'bank_reward',accountId:inc.accountId,amount:500,currency:'DOP',category:'Beneficios bancarios',date:inc.date});T.inv()});
 const first=async(pg)=>{await p.evaluate(x=>window.__T.go(x),pg);await p.waitForTimeout(800)};
 await first('mobilehub');
 const hub=await p.evaluate(()=>({inc:document.querySelector('.vx2-income .vx2-val').textContent,exp:document.querySelector('.vx2-expenses .vx2-val').textContent}));
 await first('expenses');const exp=await p.evaluate(()=>[...document.querySelectorAll('#page *')].find(e=>!e.children.length&&/^RD\$/.test(e.textContent.trim())).textContent);
 await first('income');const inc=await p.evaluate(()=>[...document.querySelectorAll('#page *')].find(e=>!e.children.length&&/^RD\$/.test(e.textContent.trim())).textContent);
 /* Egresos idénticos en Inicio, Explorar, página Egresos y Flujo (misma fuente: vExpMonth, con retenciones de nómina). */
 await first('overview');const inicio=await p.evaluate(()=>{const t=document.querySelector('main').innerText.replace(/\s*\n\s*/g,' ');return {eg:(t.match(/(?:Egresos|Gastos)\s*(RD\$[\d,.]+)/)||[])[1],ne:(t.match(/Neto\s*(RD\$[\d,.]+)/)||[])[1],ing:(t.match(/Ingresos\s*(RD\$[\d,.]+)/)||[])[1]}});
 await first('flow');const flujo=await p.evaluate(()=>(()=>{const h=[...document.querySelectorAll('.vflow-hero [data-kpi]')];return h.length?h.sort((a,b)=>a.dataset.kpi-b.dataset.kpi).map(e=>e.textContent):[...document.querySelectorAll('.vflow-kpi strong')].map(e=>e.textContent)})());
 assert.equal(num(inicio.eg),num(hub.exp),'Egresos de Inicio = Explorar');assert.equal(num(inicio.eg),num(flujo[1]),'Egresos de Inicio = Flujo');
 assert.equal(num(inicio.ing)-num(inicio.eg),num(inicio.ne),'Inicio: Ingresos − Egresos = Neto (RD$0.00 de diferencia)');assert.equal(num(inicio.ne),num(flujo[2]),'Neto de Inicio = Flujo');
 assert.equal(num(hub.exp),num(exp),'Egresos de Explorar = página Egresos');assert.equal(num(hub.inc),num(inc),'Ingresos de Explorar = página Ingresos');
 console.log('OK: Explorar',hub,'Egresos',exp,'Ingresos',inc);await ctx.close();await b.close()})().catch(e=>{console.error(e.message);process.exit(1)});
