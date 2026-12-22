/* Entre personas: «Perdonar deuda» desde el detalle de la persona. Cancela solo el saldo por cobrar:
   sin movimientos, sin ingreso, sin cambios en cuentas; queda en la historia. Chromium y WebKit, móvil y PC. */
const assert=require('assert');const {chromium,webkit}=require('playwright');const open=require('../harness.js');
(async()=>{const engine=process.env.ARRANQUE_BROWSER==='webkit'?webkit:chromium;let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};
for(const [tag,w,h,touch] of [['móvil',390,844,'1'],['PC',1440,900,'']]){
 if(touch)process.env.TOUCH=touch;else delete process.env.TOUCH;
 const b=await engine.launch();const {p}=await open(b,w,h);const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.evaluate(()=>{const d=window.__T.dbg();const a=d.accounts[0];d.personalLoans.push({id:'pl-p',person:'María Prueba',direction:'lent',principal:50000,currency:'DOP',accountId:a.id,date:'2026-11-01',dueDate:'2027-03-01',note:'',openingMode:'new'},{id:'pl-d',person:'Carlos Prueba',direction:'borrowed',principal:20000,currency:'DOP',accountId:a.id,date:'2026-11-01',dueDate:'2027-03-01',note:'',openingMode:'new'});window.__T.inv();window.__T.go('personal')});
 await p.waitForTimeout(800);
 const before=await p.evaluate(()=>({tx:window.__T.dbg().transactions.length,bal:window.__T.dbg().accounts[0].opening}));
 await p.locator('text=Carlos Prueba').first().click();await p.waitForTimeout(500);
 ok(await p.locator('[data-act=forgivePersonal]').count()===0,`${tag}: lo que debes tú no se perdona`);
 await p.locator('.v1200-back').click();await p.waitForTimeout(400);
 await p.locator('text=María Prueba').first().click();await p.waitForTimeout(500);
 ok(await p.locator('[data-act=forgivePersonal]').count()===1,`${tag}: «Perdonar deuda» visible en la deuda por cobrar`);
 await p.locator('[data-act=forgivePersonal]').click();await p.waitForTimeout(400);
 ok(await p.locator('#v82ForgiveForm').isVisible(),`${tag}: hoja de confirmación`);
 await p.locator('#v82ForgiveForm button[type=submit]').click();await p.waitForTimeout(300);
 ok(await p.locator('#v82ForgiveForm').count()===1,`${tag}: sin confirmar no se aplica`);
 await p.locator('#v82ForgiveForm input[name=approval]').check();await p.locator('#v82ForgiveForm button[type=submit]').click();await p.waitForTimeout(700);
 const after=await p.evaluate(()=>{const d=window.__T.dbg(),l=d.personalLoans.find(x=>x.id==='pl-p');return {tx:d.transactions.length,bal:d.accounts[0].opening,forg:l.forgiveness?.amount,date:l.forgiveness?.date}});
 ok(after.forg===50000&&/^\d{4}-\d{2}-\d{2}$/.test(after.date),`${tag}: saldo completo perdonado con fecha`);
 ok(await p.locator('.v1200-ag').count()===0,`${tag}: sin pendiente en la persona`);
 ok(after.tx===before.tx&&after.bal===before.bal,`${tag}: no crea movimientos ni cambia cuentas`);
 ok(await p.locator('[data-act=forgivePersonal]').count()===0,`${tag}: ya no se ofrece perdonar`);
 ok(errs.length===0,`${tag}: sin errores JS: ${errs.join('|')}`);
 await b.close();}
console.log('OK perdonar-deuda ('+(process.env.ARRANQUE_BROWSER||'chromium')+') — '+n+' comprobaciones');})().catch(e=>{console.error(e);process.exit(1)});
