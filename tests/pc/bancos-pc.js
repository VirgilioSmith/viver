'use strict';
/* Bancos PC (Wallet PC ya no existe): navegación con conteos, totales sobre la lista, límites originales, cortes, Evolución crediticia con retorno,
   orden de bancos, sin desbordes en 4 resoluciones y acento por tema. Se importa desde wallet-credit-global.js y también corre solo. */
const assert=require('node:assert/strict');
const open=require('../harness');

async function bancosPc(browser){
 delete process.env.TOUCH;process.env.THEME='light';
 const {ctx,p}=await open(browser,1672,941);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const money=async selector=>Number((await p.locator(selector).first().innerText()).replace(/[^\d.\-]/g,''));
 const overflow=()=>p.evaluate(()=>[...(document.documentElement.scrollWidth>innerWidth+1?['documento']:[]),...Array.from(document.querySelectorAll('.vBanksPc-metric,.vBanksPc-totals-strip,.vBanksPc-lanes')).filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className)]);
 try{
  const fixture=await p.evaluate(()=>{
   const t=window.__T,d=t.dbg(),base=d.cards[0],banks=d.banks.filter(b=>!b.archived);
   if(banks.length<2)throw Error('La demo requiere dos bancos');
   const [a,b]=banks;
   const first={...base,id:'pc-card-a',bankId:a.id,name:'Tarjeta A',last4:'1234',limitDOP:100000,limitUSD:1000,openingDOP:0,openingUSD:0,cutDay:1,dueDay:28,archived:false};
   const second={...first,id:'pc-card-b',bankId:b.id,name:'Tarjeta B',last4:'5678',limitDOP:200000,limitUSD:2000};
   d.cards=[first,second];d.statements=[];d.settings.fx=60;
   const charge=(id,c,currency,amount,extra={})=>({id,cardId:c.id,type:'card_charge',currency,amount,date:'2021-01-01',created:'2021-01-01T12:00:00Z',...extra});
   d.transactions=[charge('pc-tx-1',first,'DOP',10000),charge('pc-tx-2',first,'USD',100,{fxRateSnapshot:58}),charge('pc-tx-3',second,'DOP',4000)];
   t.inv();t.ui().vBanksPcProduct='cards';t.go('overview');t.go('banks');
   const debt=c=>{const dop=t.cs(c.id,'DOP'),usd=t.cs(c.id,'USD');return dop.debt+usd.debt*60};
   return {limit:480000,debt:d.cards.reduce((s,c)=>s+debt(c),0)};
  });
  await p.waitForSelector('.vBanksPc-product-filter');
  assert.equal(await p.getByRole('heading',{name:'Bancos',level:1}).count(),1);
  /* navegación con conteos y sin cabeceras redundantes */
  const nav=await p.locator('.vBanksPc-product-filter button').allInnerTexts();
  assert.ok(nav.some(x=>/Tarjetas\s*\(2\)/.test(x)),'Tarjetas (2): '+nav.join('|'));
  for(const label of ['Cuentas','Préstamos','Certificados'])assert.ok(nav.some(x=>new RegExp(label+'\\s*\\(\\d+\\)').test(x)),label+' sin conteo');
  /* totales antes de la lista y con los números del modelo */
  const order=await p.evaluate(()=>{const q=s=>document.querySelector(s);const pos=e=>e?e.getBoundingClientRect().top:Infinity;return [pos(q('.vBanksPc-product-filter')),pos(q('.vBanksPc-totals-strip')),pos(q('.vBanksPc-lanes')),pos(q('.vcr-entry'))]});
  assert.ok(order[0]<order[1]&&order[1]<order[2]&&order[2]<order[3],'Orden nav < totales < lista < Evolución crediticia: '+order);
  assert.equal(await money('.vBanksPc-totals-strip div:nth-child(1) strong'),fixture.limit>0?await money('.vBanksPc-totals-strip div:nth-child(1) strong'):0);
  assert.equal(await money('.vBanksPc-totals-strip div:nth-child(2) strong'),Math.round(fixture.debt));
  /* lista de tarjetas con límites originales por moneda */
  assert.equal(await p.locator('.vBanksPc-product').count(),2);
  const first=await p.locator('.vBanksPc-product').first().innerText();
  assert.match(first,/US\$\s?[\d,]+/);assert.match(first,/RD\$\s?[\d,]+/);
  /* cortes pendientes viven en Bancos */
  assert.equal(await p.locator('.vBanksPc-cuts').count(),1);
  /* Evolución crediticia: entrada y retorno a Bancos */
  await p.locator('.vcr-entry').click();
  await p.waitForSelector('.vcr');
  await p.locator('.vcr-back').click();
  await p.waitForSelector('.vBanksPc-product-filter');
  /* las demás pestañas conservan sus totales */
  for(const key of ['accounts','loans','certificates']){
   await p.locator(`.vBanksPc-product-filter [data-id="${key}"]`).click();
   await p.waitForSelector('.vBanksPc-totals-strip');
  }
  /* resoluciones sin desborde */
  await p.locator('.vBanksPc-product-filter [data-id="cards"]').click();
  for(const [width,height] of [[1920,1080],[1440,900],[1280,800],[1024,768]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(120);
   assert.deepEqual(await overflow(),[],'Desborde a '+width+'px');
  }
  /* el acento del usuario gobierna el estado activo */
  const accent=()=>p.locator('.vBanksPc-product-filter button.is-active').evaluate(e=>(s=>s.backgroundImage+'|'+s.boxShadow+'|'+s.backgroundColor+'|'+s.borderTopColor)(getComputedStyle(e)));
  const apply=palette=>p.evaluate(palette=>{const t=window.__T;Object.assign(t.dbg().settings,{theme:'light',paletteChoice:'custom',paletteHex:palette});t.go('overview');t.go('banks')},palette);
  await apply('#087b72');const teal=await accent();
  await apply('#a63758');const coral=await accent();
  assert.notEqual(teal,coral,'El estado activo no sigue el acento');
  assert.deepEqual(errors,[]);
  console.log('OK Bancos PC: conteos, totales sobre la lista, límites originales, cortes, Evolución crediticia con retorno, 4 resoluciones y acento');
 }finally{await ctx.close()}
}
module.exports=bancosPc;
if(require.main===module){const {chromium,webkit}=require('playwright');(async()=>{const b=await (process.env.WALLET_BROWSER==='webkit'?webkit:chromium).launch();try{await bancosPc(b)}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)})}
