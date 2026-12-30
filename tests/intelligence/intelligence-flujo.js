'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const open=require('../harness');

(async()=>{
 const browser=await chromium.launch();
 try{
  for(const [width,theme] of [[1440,'light'],[390,'light'],[320,'black']]){
   if(width<791)process.env.TOUCH='1';
   process.env.THEME=theme;
   const {p,ctx}=await open(browser,width,900);
   try{
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.evaluate(()=>{
     const t=window.__T,db=t.dbg(),date=t.fn.today();
     t.ui().month=date.slice(0,7);t.ui().expenseRange='month';
     db.transactions=[
      {id:'salary',type:'income',date,amount:40000,currency:'DOP',category:'Salario'},
      {id:'cost',type:'expense',date,amount:12000,currency:'DOP',category:'Alimentación'},
      {id:'old',type:'income',date:'2021-02-01',amount:3210,currency:'DOP',category:'Joseo'}
     ];
     t.inv();
    });
    for(const [route,title,reading] of [['flow','Neto',/ingresos superaron los egresos/],['income','Ingresos',/Trabajo formal representa/]]){
     if(route==='flow')await p.evaluate(()=>window.__T.go('flow'));
     else await p.getByRole('navigation',{name:'Neto, ingresos y egresos'}).getByRole('button',{name:'Ingresos'}).click();
     const line=p.locator('.vi-strip');
     await line.waitFor({timeout:8000});
     assert.equal(await line.count(),1);
     assert.match(await line.innerText(),reading);
     const heading=await line.evaluate(el=>{const t=el.previousElementSibling;return (t?.querySelector('h1,h2')||t)?.textContent.trim()});
     assert.equal(heading,title);
     await line.click();
     const sheet=p.getByRole('dialog',{name:/viver Intelligence/i});
     await sheet.waitFor();
     assert.match(await sheet.innerText(),/40,000/);
     assert.doesNotMatch(await sheet.innerText(),/3,210/);
     await sheet.getByRole('button',{name:'Volver'}).click();
     assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    const range=p.getByRole('group',{name:'Alcance temporal'});
    await range.getByRole('button',{name:'Histórico'}).click();
    assert.doesNotMatch(await p.locator('.vi-strip').innerText(),/100[,.]0%/);
    await range.getByRole('button',{name:'Mes',exact:true}).click();
    assert.match(await p.locator('.vi-strip').innerText(),/100[,.]0%/);
    await p.evaluate(()=>{
     const t=window.__T;t.dbg().transactions[0].amount=5000;t.inv();t.go('flow');
    });
    assert.match(await p.locator('.vi-strip').innerText(),/egresos superaron los ingresos.*7,000/);
    await p.evaluate(()=>{const t=window.__T;t.ui().month='2021-02';t.go('income')});
    assert.match(await p.locator('.vi-strip').innerText(),/Trabajo informal/);
    await p.evaluate(()=>{const t=window.__T;t.ui().month='2021-03';t.go('income')});
    /* Mes sin ingresos: estado explícito del período activo, nunca hallazgos de otro mes */
    assert.match(await p.locator('.vi-strip').innerText(),/Aún no hay ingresos registrados/);
    assert.doesNotMatch(await p.locator('.vi-strip').innerText(),/Trabajo informal/);
    assert.deepEqual(errors,[]);
    console.log(width+' px '+theme+': Flujo e Ingresos, posición, hoja, cambio de período y estado vacío');
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
