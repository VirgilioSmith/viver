'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const open=require('../harness');

(async()=>{
 const browser=await chromium.launch();
 try{
  for(const mobile of [false,true]){
   const {p,ctx}=await open(browser,mobile?390:1440,900);
   try{
    const errors=[];
    p.on('pageerror',error=>errors.push(error.message));
    if(mobile)await p.evaluate(()=>window.__T.go('mobilesearch'));
    else await p.keyboard.press('Control+k');
    const input=p.locator(mobile?'#v154-mobile-search-input':'#v71-search-input');
    const panel=p.locator('[data-intel-search]');
    if(!mobile){
     const options=p.locator('#v71-search-overlay').getByRole('option');
     await options.nth(1).hover();
     assert.equal(await input.getAttribute('aria-activedescendant'),await options.nth(1).getAttribute('id'));
     assert.equal(await options.first().getAttribute('aria-selected'),'false');
     await input.press('ArrowDown');
     assert.equal(await input.getAttribute('aria-activedescendant'),await options.nth(2).getAttribute('id'));
     assert.equal(await options.nth(1).getAttribute('aria-selected'),'false');
     const close=p.getByRole('button',{name:'Cerrar buscador'});
     await close.focus();
     await close.press('ArrowDown');
     assert.equal(await input.getAttribute('aria-activedescendant'),await options.nth(2).getAttribute('id'));
     await input.focus();
     await input.press('Shift+Tab');
     assert.equal(await p.evaluate(()=>document.activeElement.id),await options.last().getAttribute('id'));

     await input.fill('a');
     await p.waitForFunction(()=>document.querySelectorAll('#v71-search-results [role=listbox]').length>1);
     const visualOrder=await options.evaluateAll(items=>items.map(item=>item.id));
     assert.deepEqual(visualOrder,visualOrder.map((_,i)=>'v149-result-'+i));

     // A question can also match a record. Explicit keyboard selection takes priority.
     await p.evaluate(()=>{
      const db=window.__T.dbg();
      db.banks.push({id:'keyboard-bank',name:'Comparar ingresos especiales',archived:false});
      window.__T.inv();
     });
     await input.fill('Comparar ingresos especiales');
     await options.first().waitFor({timeout:4000});
     await input.press('ArrowDown');
     await input.press('Enter');
     await input.waitFor({state:'detached',timeout:4000});
     await p.keyboard.press('Control+k');

    }
    await input.fill('¿Cuánto gasté este mes?');
    await panel.getByRole('heading',{name:'Gastos',exact:true}).waitFor({timeout:8000});
    assert.match(await panel.innerText(),/RD\$/);
    await panel.getByRole('button',{name:'Ver origen'}).waitFor();

    await input.fill('¿Cuánto gasté este mes?');
    await input.fill('¿Cuál es mi patrimonio?');
    await panel.getByRole('heading',{name:'Patrimonio neto'}).waitFor({timeout:8000});
    assert.doesNotMatch(await panel.innerText(),/Consultando|Resultado neto/);
    await input.fill('gastos');
    await p.getByRole('button',{name:/^¿Cuánto he gastado este mes\?/}).first().click();  /* la sugerencia muestra además la cifra */
    await panel.getByRole('heading',{name:'Gastos',exact:true}).waitFor({timeout:8000});
    assert.match(await input.inputValue(),/^¿Cuánto he gastado este mes\?/);
    await input.fill('Wallet');
    await panel.waitFor({state:'detached'});
    const before=await p.evaluate(()=>window.__T.dbg().transactions.length);
    await input.fill('registra un ingreso');
    const prepare=panel.getByRole('button',{name:/Preparar un ingreso/});
    await prepare.waitFor();
    assert.equal(await p.locator('#modal-root form').count(),0);
    await prepare.click();
    await panel.getByRole('button',{name:'Abrir formulario'}).click();
    await p.waitForFunction(()=>!!document.querySelector('#modal-root form,#modal-root [role="dialog"]'),{},{timeout:8000});
    assert.equal(await p.evaluate(()=>window.__T.dbg().transactions.length),before);
    assert.deepEqual(errors,[]);
    console.log((mobile?'Móvil':'Escritorio')+': respuesta automática, descarte de resultados obsoletos y acción confirmada sin escritura.');
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
