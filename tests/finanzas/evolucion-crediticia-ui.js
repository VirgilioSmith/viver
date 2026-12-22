/* Evolución crediticia (Tarjetas) — vista única en RD$, filtro de entidades, período dinámico, gráfico, desglose por entidad y formularios.
   Datos simulados del arnés. ENGINE=webkit para Safari. */
const assert=require('assert');const open=require('../harness');const pw=require('playwright');
const engine=process.env.ENGINE||'chromium';
(async()=>{
 for(const mobile of [false,true]){
  if(mobile)process.env.TOUCH='1';else delete process.env.TOUCH;
  const br=await pw[engine].launch();const {p}=await open(br,mobile?390:1440,mobile?844:900);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const tag=(mobile?'móvil':'PC')+' · '+engine;
  /* acceso desde Wallet */
  await p.evaluate(()=>window.__T.go('wallet'));await p.waitForTimeout(500);
  assert.ok(await p.locator('.vcr-entry').first().isVisible(),tag+': Wallet muestra el acceso a Evolución crediticia');
  await p.locator('.vcr-entry').first().click();await p.waitForTimeout(600);
  assert.ok(await p.locator('.vcr').count(),tag+': abre la vista');
  const seed=await p.evaluate(()=>{const t=window.__T,db=t.dbg(),cs=db.cards.filter(c=>!c.archived);
   cs[0].acquiredOn='2016-03';cs[1].acquiredOn='2025-02';
   db.ruleVersions.push({id:'t1',clave:'tarjeta.condiciones',sujeto:cs[0].id,valor:{limitDOP:150000,limitUSD:2000},desde:'2023-02-10',creada:'x'},{id:'t2',clave:'tarjeta.condiciones',sujeto:cs[0].id,valor:{limitDOP:cs[0].limitDOP,limitUSD:cs[0].limitUSD},desde:'2024-07-01',creada:'x'});
   t.inv();t.go('credit');return {a:cs[0].id,b:cs[1].id,la:cs[0].limitDOP,lb:cs[1].limitDOP}});
  await p.waitForTimeout(500);
  const over=await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
  assert.ok(over<=1,tag+': sin desbordamiento horizontal ('+over+'px)');
  /* navegación: retorno a Wallet arriba y el título debajo; sin selector de moneda ni perspectivas secundarias */
  const pos=await p.evaluate(()=>{const b=document.querySelector('.vcr-back').getBoundingClientRect(),h=document.querySelector('.vcr-hero h1').getBoundingClientRect();return {bt:b.top,ht:h.top,hv:getComputedStyle(document.querySelector('.vcr-hero h1')).display!=='none'}});
  assert.ok(!pos.hv||pos.bt<pos.ht,tag+': el acceso a Wallet va arriba y el título debajo');
  for(const sel of ['[data-act="credCur"]','[data-act="credView"]','.vcr-tabs','.vcr-timeline','.vcr-strategies','.vcr-growth','.vcr-milestones'])assert.strictEqual(await p.locator(sel).count(),0,tag+': eliminado '+sel);
  assert.strictEqual(await p.locator('.vcr-intel').count(),1,tag+': viver Intelligence presente junto a Estratega');assert.strictEqual(await p.locator('.vcr-intel .vcr-chip, .vcr-intel .is-baja').count(),0,tag+': Intelligence sin píldoras ni evidencia baja');assert.ok(await p.locator('.vcr-in-item').count()>=1,tag+': conclusiones de Intelligence');
  assert.strictEqual(await p.locator('.vcr-kpi').count(),4,tag+': solo los cuatro indicadores');
  assert.deepStrictEqual(await p.locator('.vcr-kpi small').allInnerTexts(),['Capacidad actual','Crecimiento','Máximo histórico','Antigüedad crediticia'],tag+': indicadores principales');
  assert.strictEqual(await p.locator('.vcr-year').count(),1,tag+': tarjeta «Lo que va de año» tras la capacidad crediticia');assert.strictEqual(await p.locator('.vcr-year-grid > div').count(),3,tag+': empezaste, hoy y crecimiento');
  /* todo en RD$ con conversión; formato compacto con el valor exacto en el título */
  const fx=Number(await p.evaluate(()=>window.__T.dbg().settings.fx));
  const all=await p.evaluate(()=>{const db=window.__T.dbg(),cs=db.cards.filter(c=>!c.archived);return cs.reduce((a,c)=>a+Number(c.limitDOP||0)+Number(c.limitUSD||0)*Number(db.settings.fx),0)});
  const kpi=p.locator('.vcr-kpi').first().locator('strong span');
  assert.ok(/^RD\$[\d.,]+[KM]?$/.test((await kpi.innerText()).trim()),tag+': formato compacto ('+await kpi.innerText()+')');
  const exact=Number((await kpi.getAttribute('title')).replace(/[^\d.]/g,''));
  assert.ok(Math.abs(exact-all)<.011,tag+': capacidad en RD$ = RD$ + US$ × tasa ('+exact+' vs '+all.toFixed(2)+', tasa '+fx+')');
  /* filtro de entidades: cambia indicadores y gráfico; la lista abre el desglose solo al seleccionar */
  const chips=await p.locator('.vcr-chip').count();assert.ok(chips>=3,tag+': Todas + una por entidad ('+chips+')');
  assert.strictEqual(await p.locator('.vcr-ent-detail').count(),0,tag+': sin desglose hasta seleccionar una entidad');
  assert.ok(await p.locator('.vcr-ent .vcr-logo').count()>=2,tag+': cada entidad muestra su logotipo');
  await p.locator('.vcr-ent-row').first().click();await p.waitForTimeout(300);
  assert.strictEqual(await p.locator('.vcr-ent-detail').count(),1,tag+': desglose solo de la entidad seleccionada');
  assert.ok(await p.locator('.vcr-cr').count()>=1,tag+': el desglose muestra sus tarjetas');
  const one=Number((await p.locator('.vcr-kpi').first().locator('strong span').getAttribute('title')).replace(/[^\d.]/g,''));
  assert.ok(one>0&&one<exact,tag+': el filtro limita los indicadores a la entidad ('+one+')');
  await p.locator('.vcr-chip').first().click();await p.waitForTimeout(250);
  assert.strictEqual(await p.locator('.vcr-ent-detail').count(),0,tag+': «Todas» cierra el desglose');
  /* período dinámico */
  for(const per of ['3m','6m','1y','annual','all']){await p.locator(`[data-act="credPeriod"][data-id="${per}"]`).click();await p.waitForTimeout(120);assert.strictEqual(await p.locator(`[data-act="credPeriod"][data-id="${per}"]`).getAttribute('aria-pressed'),'true',tag+': período '+per)}
  /* gráfico interactivo: el cursor actualiza la lectura sin volver a dibujar */
  const box=await p.locator('.vcr-plot svg').boundingBox();
  await p.mouse.move(box.x+box.width*.3,box.y+box.height*.5);await p.waitForTimeout(150);
  assert.ok(await p.locator('.vcr-guide.is-on').count()===1,tag+': el cursor del gráfico aparece al apuntar');
  /* límite compartido: la tarjeta B comparte con A → la capacidad no se duplica */
  await p.evaluate(b=>{const t=window.__T,db=t.dbg();db.cards.find(c=>c.id===b).sharedLimitWith=db.cards.find(c=>c.id!==b&&!c.archived).id;t.inv();t.go('credit')},seed.b);await p.waitForTimeout(400);
  const sh=Number((await p.locator('.vcr-kpi').first().locator('strong span').getAttribute('title')).replace(/[^\d.]/g,''));
  const a1=await p.evaluate(a=>{const db=window.__T.dbg(),c=db.cards.find(x=>x.id===a);return Number(c.limitDOP||0)+Number(c.limitUSD||0)*Number(db.settings.fx)},seed.a);
  assert.ok(Math.abs(sh-a1)<.011,tag+': límite compartido contado una vez');
  await p.evaluate(b=>{const t=window.__T,db=t.dbg();delete db.cards.find(c=>c.id===b).sharedLimitWith;t.inv();t.go('credit')},seed.b);await p.waitForTimeout(300);
  /* tarjeta cancelada: cuenta en la historia hasta su cancelación, no en la capacidad actual */
  await p.evaluate(()=>{const t=window.__T,db=t.dbg();db.cards.push({id:'cx-ui',name:'Clásica cancelada',bankId:db.cards[0].bankId,tier:'classic',acquiredOn:'2010-01',limitDOP:40000,limitUSD:0,archived:true,cancelledAt:'2015-06-01T00:00:00Z'});t.inv();t.go('credit')});await p.waitForTimeout(400);
  const nc=Number((await p.locator('.vcr-kpi').first().locator('strong span').getAttribute('title')).replace(/[^\d.]/g,''));
  assert.ok(Math.abs(nc-exact)<.011,tag+': la cancelada no suma a la capacidad actual');
  assert.ok(/2010/.test(await p.locator('.vcr-kpi').nth(3).innerText()),tag+': la antigüedad parte de la tarjeta más antigua (incluida la cancelada)');
  await p.evaluate(()=>{const t=window.__T,db=t.dbg();db.cards=db.cards.filter(c=>c.id!=='cx-ui');t.inv();t.go('credit')});await p.waitForTimeout(300);
  /* historial manual: alta, duplicado bloqueado, baja con trazabilidad */
  await p.locator('[data-act="credAddEvent"]').first().click();await p.waitForTimeout(300);
  const fill=async()=>{await p.evaluate(a=>{const f=document.getElementById('credEventForm');f.elements.cardId.value=a;f.elements.date.value='2020-05';f.elements.currency.value='DOP';f.elements.limit.value='100000';f.requestSubmit()},seed.a);await p.waitForTimeout(400)};
  await fill();
  let ev=await p.evaluate(()=>window.__T.dbg().creditEvents.filter(e=>!e.deleted));
  assert.strictEqual(ev.length,1,tag+': historial manual guardado');
  assert.ok(ev[0].limit===100000&&ev[0].currency==='DOP'&&ev[0].status==='confirmed',tag+': monto y moneda exactos');
  await p.locator('[data-act="credAddEvent"]').first().click();await p.waitForTimeout(300);await fill();
  assert.ok(/ya está registrado/.test(await p.locator('#formError').innerText()),tag+': duplicado bloqueado');
  assert.strictEqual(await p.evaluate(()=>window.__T.dbg().creditEvents.length),1,tag+': sin registros duplicados');
  await p.evaluate(()=>document.querySelector('[data-act="closeModal"]')?.click());await p.waitForTimeout(200);
  await p.evaluate(()=>{const f=document.createElement('form');f.id='credEventForm';f.innerHTML='<input name="cardId" value="x"><input name="date" value="2099-01"><input name="limit" value="5">';document.body.appendChild(f);f.requestSubmit();f.remove()});
  assert.strictEqual(await p.evaluate(()=>window.__T.dbg().creditEvents.length),1,tag+': fecha futura o tarjeta inexistente rechazadas');
  await p.evaluate(()=>document.querySelector('[data-act="closeModal"]')?.click());await p.waitForTimeout(200);
  /* tarjetas anteriores (canceladas): alta con aumentos, validaciones, edición con trazabilidad y baja */
    await p.locator('.vcr-head-actions [data-act="credAddPast"]').click();await p.waitForTimeout(300);
  const pf=async(o)=>{await p.evaluate(o=>{const f=document.getElementById('credPastForm');f.elements.bankId.value='__new';f.elements.bankId.dispatchEvent(new Event('change',{bubbles:true}));
    f.elements.bankName.value='Banco Popular';f.elements.name.value='Visa Clásica';f.elements.opened.value=o.opened;f.elements.closed.value=o.closed;f.elements.limitDOP.value=o.lim;
    const r=f.querySelector(`[name=raised][value=${o.inc?'yes':'no'}]`);r.checked=true;r.dispatchEvent(new Event('change',{bubbles:true}));
    if(o.inc){f.querySelector('[name=incDate]').value=o.inc[0];f.querySelector('[name=incLimit]').value=o.inc[1]}
    f.requestSubmit()},o);await p.waitForTimeout(400)};
  await pf({opened:'2004-03',closed:'2003-01',lim:'30000'});
  assert.ok(/no puede ser anterior/.test(await p.locator('#formError').innerText()),tag+': cancelación antes de la apertura rechazada');
  await pf({opened:'2004-03',closed:'2013-08',lim:'30000',inc:['2007-05','20000']});
  assert.ok(/debe ser mayor/.test(await p.locator('#formError').innerText()),tag+': un aumento menor que el límite anterior se rechaza');
  await pf({opened:'2004-03',closed:'2013-08',lim:'30000',inc:['2007-05','60000']});
  let pc=await p.evaluate(()=>window.__T.dbg().creditPastCards);
  assert.ok(pc.length===1&&pc[0].bankName==='Banco Popular'&&pc[0].increases.length===1&&pc[0].increases[0].limit===60000,tag+': tarjeta anterior guardada con su aumento');
  assert.ok(await p.locator('.vcr-ent.is-former').count()===1,tag+': la entidad anterior aparece en Evolución por entidades');
  assert.ok(/Hasta ago 2013/.test(await p.locator('.vcr-ent.is-former').innerText()),tag+': periodo como cliente');
  const capNow=await p.evaluate(()=>window.__T.dbg().cards.filter(c=>!c.archived).length);
  assert.ok(capNow===2&&!(await p.evaluate(()=>window.__T.dbg().cards.some(c=>c.name==='Visa Clásica'))),tag+': no crea tarjetas en Wallet');
  await p.evaluate(()=>document.querySelector('[data-act="credAddPast"][data-id^="past-bank"]')?.click());await p.waitForTimeout(300);
  await p.evaluate(()=>document.querySelector('[data-act="closeModal"]')?.click());await p.waitForTimeout(200);
  await p.evaluate(()=>{if(!document.querySelector('.vcr-ent.is-former .vcr-ent-detail'))document.querySelector('.vcr-ent.is-former .vcr-ent-row').click();document.querySelector('[data-act="credEditPast"]').click()});await p.waitForTimeout(300);
  await p.evaluate(()=>{const f=document.getElementById('credPastForm');f.elements.limitDOP.value='35000';f.requestSubmit()});await p.waitForTimeout(400);
  pc=await p.evaluate(()=>window.__T.dbg().creditPastCards);
  assert.ok(pc.length===1&&pc[0].limitDOP===35000&&pc[0].rev?.[0]?.limitDOP===30000,tag+': edición conserva la versión anterior');
  await p.evaluate(()=>{if(!document.querySelector('.vcr-ent.is-former .vcr-ent-detail'))document.querySelector('.vcr-ent.is-former .vcr-ent-row').click();document.querySelector('[data-act="credDelPast"]').click()});await p.waitForTimeout(300);
  await p.locator('.v1011-ok').click();await p.waitForTimeout(400);
  pc=await p.evaluate(()=>window.__T.dbg().creditPastCards);
  assert.ok(pc.length===1&&pc[0].deleted===true&&pc[0].deletedAt&&!(await p.locator('.vcr-ent.is-former').count()),tag+': quitar conserva trazabilidad y la saca de la historia');
  /* viver Estratega: presente, compacto y desplegable */
  assert.ok(await p.locator('.vcr-str').count()===1,tag+': viver Estratega presente');
  const si=p.locator('.vcr-str .vcr-str-item');
  if(await si.count()){await si.first().locator('summary').click();await p.waitForTimeout(200);assert.ok(await si.first().evaluate(e=>e.open)&&/Qué hacer/.test(await si.first().innerText()),tag+': la recomendación se despliega');await si.first().locator('summary').click()}
  assert.ok(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)),tag+': sin desbordamiento horizontal');
  /* interacción real (teclear, desplazar, tocar Guardar): el formulario cabe en pantalla, hace scroll y guarda */
  const geo=()=>p.evaluate(()=>{const d=document.querySelector('.vcr-sheet').getBoundingClientRect(),s=document.querySelector('.v-reconcile-scroll'),f=document.querySelector('.v-reconcile-foot').getBoundingClientRect();return{top:d.top,bottom:d.bottom,vh:innerHeight,footBottom:f.bottom,footH:f.height,canScroll:s.scrollHeight>s.clientHeight,ov:getComputedStyle(s).overflowY}});
  const sheetOk=async(n)=>{const g=await geo();assert.ok(g.top>=-1&&g.bottom<=g.vh+1,tag+': '+n+' cabe en pantalla');assert.ok(g.footBottom<=g.vh+1&&g.footH>30&&g.footH<140,tag+': '+n+' deja visible el botón Guardar');assert.ok(!g.canScroll||/auto|scroll/.test(g.ov),tag+': '+n+' permite desplazarse')};
  await p.locator('[data-act="credAddEvent"]').first().click();await p.waitForTimeout(400);await sheetOk('registro de evento');
  await p.locator('#credEventForm .v789-select-open').first().click();await p.waitForTimeout(300);await p.locator('dialog.v789-product-backdrop .v789-picker-row').first().click();await p.locator('dialog.v789-product-backdrop .v827-picker-actions button').last().click();await p.waitForTimeout(200);await p.fill('#credEventForm [name=date]','2021-02');await p.fill('#credEventForm [name=limit]','120000');
  await p.locator('.v-reconcile-submit').click();await p.waitForTimeout(500);
  assert.ok(await p.evaluate(()=>window.__T.dbg().creditEvents.some(e=>!e.deleted&&e.limit===120000)),tag+': evento guardado tocando Guardar');
  await p.locator('.vcr-head-actions [data-act="credAddPast"]').click();await p.waitForTimeout(400);await sheetOk('registro de tarjeta anterior');
  await p.selectOption('#credPastForm [name=bankId]','__new');await p.fill('#credPastForm [name=bankName]','Banco Real');await p.fill('#credPastForm [name=name]','Gold');
  await p.fill('#credPastForm [name=opened]','2012-01');await p.fill('#credPastForm [name=closed]','2016-06');await p.fill('#credPastForm [name=limitDOP]','50000');
  await p.locator('.v-reconcile-submit').click();await p.waitForTimeout(500);
  assert.ok(/Banco Real/.test(await p.locator('.vcr-ent.is-former').allInnerTexts().then(a=>a.join(' '))),tag+': tarjeta anterior visible en Evolución por entidades');
  assert.ok(await p.evaluate(()=>{const d=window.__T.dbg();return d.creditPastCards.some(x=>x.bankName==='Banco Real'&&!x.deleted)&&d.creditEvents.some(e=>e.limit===120000&&!e.deleted)}),tag+': los registros quedan en db para sincronizar');
  /* editar el historial de una tarjeta vigente: apertura, límite inicial y cambios; no altera el límite vigente ni los saldos */
  {const snap=()=>p.evaluate(()=>{const d=window.__T.dbg();return JSON.stringify([d.cards.map(c=>[c.limitDOP,c.limitUSD]),d.accounts.map(a=>window.__T.fn.getAccountBalance(a))])});
   const before=await snap();
   if(!await p.locator('[data-act="credEditHist"]').count()){await p.locator('.vcr-ent-row').first().click();await p.waitForTimeout(250)}
   await p.locator('[data-act="credEditHist"]').first().click();await p.waitForTimeout(400);
   const f=p.locator('#credCardHistForm');
   await f.locator('[name=opened]').fill('2021-03');await f.locator('[name=iniDOP]').fill('200000');
   await f.locator('[name=incDate]').first().fill('2023-06');await f.locator('[name=incLimit]').first().fill('400000');
   await f.locator('[data-act="credPastIncAdd"]').click();
   await f.locator('[name=incDate]').nth(1).fill('2024-09');await f.locator('[name=incLimit]').nth(1).fill('350000');
   await f.locator('[type=submit]').click();await p.waitForTimeout(500);
   assert.strictEqual(await snap(),before,tag+': límites vigentes y saldos intactos');
   assert.ok(/mar 2021/.test(await p.locator('.vcr-kpi').nth(3).innerText()),tag+': la antigüedad usa la nueva apertura');
   assert.ok(await p.evaluate(()=>{const e=window.__T.dbg().creditEvents.filter(x=>!x.deleted);return e.some(x=>x.kind==='open'&&x.date==='2021-03'&&x.limit===200000)&&e.some(x=>x.date==='2023-06'&&x.limit===400000)&&e.some(x=>x.date==='2024-09'&&x.limit===350000)}),tag+': apertura, límite inicial y cambios guardados');}
  assert.deepStrictEqual(errors,[],tag+': sin errores de JavaScript');
  console.log('OK '+tag+': Evolución crediticia (vista única en RD$, filtro, período, gráfico, desglose, límites compartidos, historial, tarjetas anteriores)');
  await br.close();
 }
})().catch(e=>{console.error(e);process.exit(1)});
