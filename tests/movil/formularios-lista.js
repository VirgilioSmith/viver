'use strict';
/* Formularios en lista del móvil (vafLista): caben a lo ancho, sin controles tapados, y guardan lo mismo que en PC. Uso: node tests/movil/formularios-lista.js */
const assert=require('node:assert/strict');const pw=require('playwright');const open=require('../harness.js');
process.env.TOUCH='1';process.env.FREEZE='2026-12-29T12:00:00Z';
process.env.EXTRA_T='F:{budgetForm,v40BenefitForm,v144CashbackForm,v144CostForm,personalTransactionEditor,quickPaymentPicker,transactionForm,cashWalletForm,vXiForm,v900AdvanceForm}';
(async()=>{for(const motor of ['chromium','webkit'])for(const [w,tema] of [[320,'light'],[390,'black']]){
 process.env.THEME=tema;const b=await pw[motor].launch();const {p}=await open(b,w,844);const errores=[];p.on('pageerror',e=>errores.push(e.message));
 await p.evaluate(()=>{const d=window.__T.dbg(),a=d.accounts.find(x=>x.kind!=='cash').id;
  d.personalLoans=[{id:'PL',person:'Persona Demo',direction:'lent',principal:8000,currency:'DOP',accountId:a,date:'2026-11-01',dueDate:'2027-01-15',openingMode:'new'}];
  d.transactions.push({id:'PI',type:'personal_issue',date:'2026-11-01',amount:8000,currency:'DOP',personalLoanId:'PL',accountId:a,category:'Movimiento patrimonial'},{id:'PS',type:'personal_settlement',date:'2026-12-01',amount:2000,principal:2000,interest:0,currency:'DOP',personalLoanId:'PL',accountId:a,category:'Movimiento patrimonial'});
  d.incomeSchedules=[{id:'S1',name:'Salario',kind:'formal',currency:'DOP',grossMonthly:80000,frequency:'monthly',nextDue:'2026-12-30',accountId:a,active:true,versions:[],autoFrom:'2026-01-01'}];window.__T.inv()});
 const abrir=async(q,...args)=>{await p.evaluate(([q,args])=>{document.getElementById('modal-root').innerHTML='';const T=window.__T,d=T.dbg(),r={CARD:d.cards[0].id,PS:d.transactions.find(t=>t.id==='PS'),BANK:d.banks[0].id};
   if(q.startsWith('v56:')){const x=document.createElement('button');x.dataset.v56=q.slice(4);x.dataset.id=args[0]||'';document.body.append(x);x.click();x.remove()}else T.F[q](...args.map(a=>typeof a==='string'&&r[a]||a))},[q,args]);await p.waitForTimeout(350);
  const m=await p.evaluate(()=>{const f=document.querySelector('#modal-root form'),g=f.querySelector('.form-grid'),foot=f.querySelector('.form-foot').getBoundingClientRect();
   const vis=[...g.querySelectorAll('.field,.vaf-pick')].filter(e=>e.getClientRects().length);
   return {lista:f.matches('.vaf-form')&&!!f.querySelector('.vaf-list'),fuera:vis.filter(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth+1}).map(e=>e.name),bajos:vis.filter(e=>e.getBoundingClientRect().height<43).map(e=>e.name),desborde:g.scrollWidth-g.clientWidth,pie:foot.height===0||foot.bottom<=innerHeight+1}});
  assert.deepEqual(m,{lista:true,fuera:[],bajos:[],desborde:0,pie:true},`${motor} ${w} ${q}`)};
 const guardar=async v=>{await p.evaluate(v=>{const f=document.querySelector('#modal-root form');for(const [k,x] of Object.entries(v)){const e=f.elements[k];if(!e)throw Error('falta '+k);e.value=x;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}f.querySelector('[type=submit]').click()},v);await p.waitForTimeout(350);
  const q=await p.evaluate(()=>document.querySelector('#modal-root form')?.id+': '+document.querySelector('#formError')?.textContent);assert.ok(q.startsWith('undefined'),motor+' no se cerró: '+q)};
 const db=f=>p.evaluate(f);
 for(const x of [['budgetForm'],['quickPaymentPicker'],['v40BenefitForm','','BANK'],['vXiForm'],['transactionForm',{type:'card_charge',chargeKind:'interest'}]])await abrir(...x);
 await abrir('v144CashbackForm','CARD');await guardar({amount:'150.25',note:'Prueba'});
 assert.deepEqual(await db(()=>{const t=window.__T.dbg().transactions.filter(t=>t.type==='card_reward').pop();return [t.amount,t.currency,t.date,t.note.includes('Prueba')]}),[150.25,'DOP','2026-12-29',true]);
 await abrir('v144CostForm','CARD');await guardar({amount:'900',date:'2027-02-01'});
 assert.deepEqual(await db(()=>{const t=window.__T.dbg().v144ScheduledCosts.pop();return [t.amount,t.date,t.kind]}),[900,'2027-02-01','annual_fee']);
 await abrir('personalTransactionEditor','PS');await guardar({principal:'2500',date:'2026-12-02'});
 assert.deepEqual(await db(()=>{const t=window.__T.dbg().transactions.find(t=>t.id==='PS');return [t.principal,t.date]}),[2500,'2026-12-02']);
 await abrir('v56:editLoan','PL');await guardar({principal:'9000'});assert.equal(await db(()=>window.__T.dbg().personalLoans[0].principal),9000);
 await abrir('v56:contactForm');await guardar({firstName:'Nombre',lastName:'Demo',phone:'8090000000'});
 await abrir('cashWalletForm');await guardar({openingDOP:'1234.5',openedDOP:'2026-12-01'});assert.equal(await db(()=>window.__T.dbg().accounts.find(a=>a.kind==='cash'&&a.currency==='DOP').opening),1234.5);
 /* Nuevo acuerdo entre personas: dos pasos en lista, con la observación accesible, y guarda lo escrito */
 await p.evaluate(()=>{document.getElementById('modal-root').innerHTML='';const x=document.createElement('button');x.dataset.act='addPersonal';document.body.append(x);x.click();x.remove()});await p.waitForTimeout(350);
 await p.evaluate(()=>{const f=document.querySelector('#v56LoanForm');f.querySelector('[data-pf-kind=nueva]').click();f.elements.firstName.value='Ana';f.elements.lastName.value='Demo';f.querySelector('[data-pf-next]').click();f.querySelector('.v1100-help').open=true;f.querySelector('[data-pf-dir=borrowed]').click();f.querySelector('[data-pf-instbtn]').click()});await p.waitForTimeout(250);
 assert.deepEqual(await p.evaluate(()=>{const f=document.querySelector('#v56LoanForm'),l=f.querySelector('.v1100-datos'),L=l.getBoundingClientRect(),v=[...f.querySelectorAll('.field,.v1100-inst,.v1100-instbtn')].filter(e=>e.getClientRects().length);return {paso:f.dataset.pfStep,campos:v.length>8,mal:v.filter(e=>{const r=e.getBoundingClientRect();return r.left<L.left||r.right>L.right+1||r.height<43}).map(e=>e.name||e.className)}}),{paso:'pago',campos:true,mal:[]},motor+' '+w+' nuevo acuerdo');
 await p.evaluate(()=>document.querySelector('[data-pf-inst]').click());await guardar({principal:'1500.5',note:'Nota demo',agreementTerms:'Dos cuotas'});
 assert.deepEqual(await db(()=>{const l=window.__T.dbg().personalLoans.at(-1);return [l.person,l.direction,l.principal,l.note,l.agreementTerms]}),['Ana Demo','borrowed',1500.5,'Nota demo','Dos cuotas']);
 /* Tarjeta, cuenta, préstamo, institución, pago recurrente y certificado, crear y editar: filas dentro de la lista, sin desbordes ni campos bajos */
 for(const [act,col] of [['addCard'],['addAccount'],['addLoan'],['editCard','cards'],['editAccount','accounts'],['editLoan','loans'],['addBank'],['addRecurring'],['addCertificate'],['editBank','banks'],['editRecurring','recurring']]){
  await p.evaluate(([act,col])=>{document.getElementById('modal-root').innerHTML='';document.querySelector('#v10-sync-veil')?.remove();const d=window.__T.dbg(),x=document.createElement('button');x.dataset.act=act;if(col)x.dataset.id=(col==='accounts'?d.accounts.find(q=>q.kind!=='cash'):d[col][0]).id;document.body.append(x);x.click();x.remove()},[act,col]);
  await p.waitForSelector('#modal-root form[data-v1110]');await p.waitForTimeout(250);
  for(const paso of [0,1]){
   const m=await p.evaluate(paso=>{const f=document.querySelector('#modal-root form');if(paso)f._v83Switch?.(1);f.querySelectorAll('details').forEach(d=>d.open=true);
    const c=[...f.querySelectorAll('.v1110-step:not(.v1110-confirm),.v87-section')].filter(e=>e.getClientRects().length),out=[];
    for(const k of c){const K=k.getBoundingClientRect();if(K.left<0||K.right>innerWidth+1)out.push('lista');for(const e of k.querySelectorAll('input,select'))if(e.getClientRects().length&&!e.matches('.v1110-native,.v789-native-keep,[type=radio],[type=checkbox],[type=color],[type=file],[type=search]')){const r=e.getBoundingClientRect();if(r.left<K.left||r.right>K.right+1||r.height<43)out.push(e.name+' '+Math.round(r.width)+'x'+Math.round(r.height))}}
    const seg=f.elements.insuranceKind?.value==='none'&&f.querySelector('.v1295-insurance')?.getClientRects().length;return {listas:c.length>0,out,seguro:!!seg}},paso);
   assert.deepEqual(m,{listas:true,out:[],seguro:false},`${motor} ${w} ${act} paso ${paso}`)}}
 /* Avance de efectivo: hoja a todo el ancho y guardado con su comisión */
 await p.evaluate(()=>{const T=window.__T;document.getElementById('modal-root').innerHTML='';document.querySelector('#v10-sync-veil')?.remove();T.F.v900AdvanceForm(T.dbg().cards[0].id)});await p.waitForTimeout(700);
 const av=await p.evaluate(()=>{const f=document.querySelector('#v900AdvanceForm'),m=f.closest('.modal').getBoundingClientRect(),h=[...f.querySelectorAll('.v900-campos input,.v900-campos select')].map(e=>e.getBoundingClientRect());f.elements.advanceNet.value='1000';f.elements.advanceFeePct.value='6.5';f.querySelector('.v900-confirm').click();return [m.left,Math.round(m.width)===innerWidth,Math.round(m.bottom)<=innerHeight,h.every(r=>r.height>=44&&r.right<=innerWidth)]});await p.waitForTimeout(500);
 assert.deepEqual(av,[0,true,true,true],motor+' '+w+' avance');
 assert.deepEqual(await db(()=>{const t=window.__T.dbg().transactions.filter(t=>t.type==='card_advance').pop();return [t.advanceNet,t.advanceFee,t.amount]}),[1000,65,1065]);
 /* Tu espejo: guarda la cuenta de ahorro; Bancos: el embudo muestra los filtros de una vez */
 const tocar=async(pg,q)=>{await p.evaluate(pg=>{document.getElementById('modal-root').innerHTML='';window.__T.go(pg)},pg);await p.waitForTimeout(250);await p.evaluate(q=>document.querySelector(q).click(),q);await p.waitForTimeout(400)};
 await tocar('overview','[data-v1500-edit]');await p.evaluate(()=>{document.querySelector('[data-v1500-account]').checked=true;document.querySelector('[data-v1500-save]').click()});await p.waitForTimeout(300);
 assert.equal(await db(()=>window.__T.dbg().settings.lifeSavingsAccounts?.length),1);
 await tocar('banks','.vBanks-filter-btn');assert.equal(await p.evaluate(()=>!!document.querySelector('[data-v42-filter]')?.getClientRects().length),true,'filtros de Bancos');
 assert.deepEqual(errores,[]);await b.close();console.log('✓',motor,w,tema);
}console.log('OK: formularios en lista del móvil, medidas y guardado')})().catch(e=>{console.error(e.message||e);process.exit(1)});
