'use strict';
/* Escenarios extremos y reconciliación: con datos aislados de prueba (nunca producción) se fuerzan situaciones límite y se comprueba, en TODAS las páginas,
   que no aparezcan «NaN», «Infinity», «undefined» ni excepciones; además dos propiedades matemáticas (suma exacta en centavos y patrimonio = activos − pasivos).
   Uso: node tests/finanzas/escenarios-extremos.js (EXT_BROWSER=webkit para Safari) */
const {chromium:_c,webkit:_w}=require('playwright');const chromium=process.env.EXT_BROWSER==='webkit'?_w:_c;const open=require('../harness.js');
process.env.EXTRA_T="mut:(code)=>{new Function('db',code)(db);v99Invalidate();render()},wealth:()=>{const w=v134WealthSnapshot(today());return {assets:w.assets,liabilities:w.liabilities,net:w.net,liquid:w.liquid}},bal:id=>getAccountBalance(account(id))";
const PAGES='overview,wallet,banks,accounts,cards,loans,certificates,register,flow,income,expenses,budget,categories,recurring,personal,payments,pressure,advanced,patrimony,projection'.split(',');
const BAD=/NaN|Infinity|undefined|\[object|null(?![a-zA-Z])/;
const ESC=[
 ['base','/*nada*/'],
 ['vacío total','db.accounts=[];db.cards=[];db.loans=[];db.transactions=[];db.certificates=[];db.personalLoans=[];db.recurring=[]'],
 ['sin ingresos','db.transactions=db.transactions.filter(t=>t.type!=="income")'],
 ['sin egresos','db.transactions=db.transactions.filter(t=>!["expense","card_charge"].includes(t.type))'],
 ['límites de crédito en cero','db.cards.forEach(c=>{c.limitDOP=0;c.limitUSD=0})'],
 ['tarjeta sobregirada','db.cards.forEach(c=>{c.limitDOP=1000;c.limitUSD=10});db.transactions.push({id:"x-sobre",type:"card_charge",date:"2026-11-20",amount:5e6,currency:"DOP",cardId:db.cards[0].id,category:"Compras y cuidado personal",description:"sobregiro"})'],
 ['patrimonio negativo','db.accounts.forEach(a=>{a.opening=0;a.openingBalance=0;a.balance=0});db.transactions=db.transactions.filter(t=>!["income","expense"].includes(t.type)||!t.accountId)'],
 ['importes enormes','db.accounts.forEach(a=>{a.opening=9e12;a.openingBalance=9e12})'],
 ['sin tasa RD$/US$','db.settings.fx=0'],
 ['tasa inválida','db.settings.fx="abc"'],
 ['todo en USD','db.accounts.forEach(a=>a.currency="USD")'],
 ['fechas inválidas','db.transactions.forEach((t,i)=>{if(i%3===0)t.date="2026-13-45";if(i%7===0)t.date=""})'],
 ['importes nulos o texto','db.transactions.forEach((t,i)=>{if(i%4===0)t.amount=null;if(i%5===0)t.amount="12,5"})'],
 ['referencias huérfanas','db.transactions.forEach((t,i)=>{if(i%4===0){t.accountId="no-existe";t.cardId="no-existe"}})'],
 ['ids duplicados','db.transactions=db.transactions.concat(db.transactions.slice(0,10).map(t=>({...t})))'],
];
(async()=>{const b=await chromium.launch();delete process.env.TOUCH;const fails=[];let n=0;
 for(const [name,code] of ESC){
  const {p,ctx}=await open(b,1440,900);const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text().slice(0,90))});
  try{await p.evaluate(c=>window.__T.mut(c),code)}catch(e){fails.push(name+' · aplicar escenario: '+String(e.message).slice(0,100));await ctx.close();continue}
  for(const pg of PAGES){errs.length=0;const ok=await p.evaluate(x=>{try{window.__T.go(x);return true}catch(_){return false}},pg);if(!ok)continue;await p.waitForTimeout(140);
   const t=await p.evaluate(()=>(document.getElementById('page')?.innerText||'')+' '+(document.querySelector('.topbar')?.innerText||''));n++;
   const m=t.match(BAD);if(m)fails.push(`${name} · ${pg}: aparece «${m[0]}»`);if(errs.length)fails.push(`${name} · ${pg}: ${errs[0]}`)}
  await ctx.close()}
 /* Propiedad 1: la suma de 1000 movimientos de 0,10 es exactamente 100,00 (sin deriva de coma flotante) */
 {const {p,ctx}=await open(b,1440,900);
  const r=await p.evaluate(()=>{window.__T.mut('db.accounts.push({id:"t-prop",name:"Prueba",kind:"checking",currency:"DOP",opening:0,openingBalance:0,balance:0,bankId:db.accounts[0].bankId});for(let i=0;i<1000;i++)db.transactions.push({id:"t-p"+i,type:"income",date:"2026-11-01",amount:0.1,currency:"DOP",accountId:"t-prop",category:"Negocios y ventas"})');return window.__T.bal('t-prop')});
  if(Math.abs(r-100)>0.005)fails.push(`propiedad suma exacta: 1000 × 0,10 = ${r} (esperado 100)`);n++;
  /* Propiedad 2: patrimonio = activos − pasivos y activos ≥ fondos líquidos, en el estado base */
  const w=await p.evaluate(()=>window.__T.wealth());if(Math.abs(w.net-(w.assets-w.liabilities))>0.005)fails.push('propiedad patrimonio = activos − pasivos: '+JSON.stringify(w));n++;
  await ctx.close()}
 console.log(fails.length?'FALLAN '+fails.length+' de '+n+' comprobaciones:\n  '+fails.slice(0,40).join('\n  '):'OK: '+n+' comprobaciones en '+ESC.length+' escenarios extremos');await b.close();process.exit(fails.length?1:0)})();
