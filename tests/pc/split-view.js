/* Vista dividida (solo Web PC): estructura, independencia por panel, registro continuo acoplado,
   persistencia, ausencia de desbordes y mismas cifras que la navegación convencional.
   Uso: node tests/pc/split-view.js   ·   ARRANQUE_BROWSER=webkit node tests/pc/split-view.js */
const pw=require('playwright');const assert=require('assert');const open=require('../harness');
const eng=process.env.ARRANQUE_BROWSER||'chromium';
const money=t=>(String(t).match(/(?:RD|US)\$\s?-?[\d,]+(?:\.\d+)?[KM]?/g)||[]).sort();
(async()=>{
 const b=await pw[eng].launch();let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};
 try{
  const {p}=await open(b,1440,900);const errs=[];p.on('pageerror',e=>errs.push(String(e)));
  const mains=()=>p.evaluate(()=>[...document.querySelectorAll('#app>.shell>main')].map(m=>({side:m.dataset.vsSide,page:m.className.match(/world-([\w-]+)/)?.[1],active:!m.classList.contains('vsplit-pane'),w:Math.round(m.getBoundingClientRect().width),over:m.scrollWidth-m.clientWidth})));
  await p.evaluate(()=>window.__T.go('overview'));await p.waitForTimeout(700);
  ok(await p.locator('#app .top-actions .vsplit-btn').count()===1,'icono de pantalla dividida en el encabezado');

  /* Cifras convencionales de referencia. */
  const ref={};
  for(const id of ['overview','register','banks','patrimony','credit']){await p.evaluate(id=>window.__T.go(id),id);await p.waitForTimeout(700);ref[id]=money(await p.locator('#app>.shell>main #page').innerText())}

  await p.evaluate(()=>window.closeModal?.());
  await p.evaluate(()=>window.__T.go('overview'));await p.waitForTimeout(600);
  await p.click('.vsplit-btn');await p.waitForTimeout(250);
  ok(await p.locator('.vsplit-menu [data-vs-open]').count()>=20,'selector con las secciones');
  ok(await p.locator('.vsplit-menu .vsplit-group').count()===4&&await p.locator('.vsplit-menu [data-vs-open] svg').count()===await p.locator('.vsplit-menu [data-vs-open]').count(),'secciones agrupadas con iconos');
  ok(/Inicio/.test(await p.locator('.vsplit-stage-pane[data-vs-target=left]').innerText())&&await p.locator('.vsplit-stage-pane[data-vs-target=right]').getAttribute('aria-pressed')==='true','vista previa: Inicio a la izquierda, destino a la derecha');
  await p.hover('.vsplit-menu [data-vs-open=flow]');await p.waitForTimeout(200);
  ok(await p.evaluate(()=>{const t=document.querySelector('.vsplit-stage-pane[data-vs-target=right]');return t.classList.contains('is-next')&&/Flujo|Neto/.test(t.querySelector('.vsplit-stage-next').textContent)}),'al señalar una sección, el destino la anticipa');
  await p.focus('.vsplit-search');await p.keyboard.press('ArrowDown');await p.keyboard.press('ArrowRight');
  ok(await p.evaluate(()=>document.activeElement?.dataset.vsOpen==='register'),'navegación con flechas por las secciones');
  await p.fill('.vsplit-search','zzzz');ok(await p.locator('.vsplit-menu .vsplit-none').isVisible()&&await p.locator('.vsplit-menu .vsplit-group:visible').count()===0,'búsqueda sin resultados');
  await p.fill('.vsplit-search','movi');ok(await p.locator('.vsplit-menu [data-vs-open]:visible').count()===1,'búsqueda de sección');
  await p.keyboard.press('Enter');await p.waitForTimeout(900);
  let m=await mains();
  ok(m.length===2&&m.find(x=>x.side==='left').page==='overview'&&m.find(x=>x.side==='right').page==='register','Inicio a la izquierda y Movimientos a la derecha');
  ok(m.every(x=>x.w>=520),'ancho mínimo funcional por panel');

  /* Independencia: navegar en el panel activo no cambia el otro; un toque activa el otro panel. */
  await p.evaluate(()=>window.__vsplit.openAt('right','banks'));await p.waitForTimeout(800);
  m=await mains();ok(m.find(x=>x.side==='left').page==='overview'&&m.find(x=>x.side==='right').page==='banks','solo cambia el panel de destino');
  await p.mouse.click(400,300);await p.waitForTimeout(300);await p.evaluate(()=>window.closeModal?.());
  m=await mains();ok(m.find(x=>x.side==='left').active,'el toque activa el panel izquierdo');

  /* Intercambiar, maximizar, distribución. */
  await p.evaluate(()=>window.__vsplit.swap());await p.waitForTimeout(300);
  m=await mains();ok(m.find(x=>x.side==='right').page==='overview'&&m.find(x=>x.side==='left').page==='banks','intercambio de paneles');
  await p.evaluate(()=>window.__vsplit.maximize('left'));await p.waitForTimeout(200);
  ok(await p.evaluate(()=>getComputedStyle(document.querySelector('#app>.shell>main[data-vs-side=right]')).display==='none'),'maximizar oculta el otro panel');
  await p.evaluate(()=>window.__vsplit.maximize('left'));
  await p.evaluate(()=>window.__vsplit.ratio(60));await p.waitForTimeout(200);m=await mains();
  ok(Math.abs(m.find(x=>x.side==='left').w-Math.round((1440-68-10)*.6))<=3,'distribución 60/40');
  await p.evaluate(()=>window.__vsplit.ratio(50));await p.evaluate(()=>window.__vsplit.swap());

  /* Mismas cifras que la navegación convencional (RD$0.00 y US$0.00 de diferencia). */
  for(const id of Object.keys(ref)){
   await p.evaluate(id=>window.__vsplit.openAt('right',id),id);await p.waitForTimeout(800);
   const got=money(await p.locator('#app>.shell>main[data-vs-side=right] #page').innerText());
   /* Movimientos muestra las filas que caben: en el panel puede haber una menos, nunca una cifra distinta. */
   ok(id==='register'?got.length>10&&got.every(x=>ref[id].includes(x)):JSON.stringify(got)===JSON.stringify(ref[id]),'cifras idénticas en panel: '+id);
  }
  /* Sin desbordes horizontales en ninguna sección a 50/50. */
  const ids=await p.evaluate(()=>window.__vsplit.sections().filter(x=>x!=='vsRegister'));
  for(const id of ids){await p.evaluate(id=>window.__vsplit.openAt('right',id),id);await p.waitForTimeout(450);m=await mains();ok(m.every(x=>x.over<=2),'sin desborde: '+id+' '+JSON.stringify(m))}
  /* Fase 2 · panel estrecho (60/40 → ≈538 px): título en una línea y ningún bloque fuera del panel (salvo pestañas desplazables). */
  await p.evaluate(()=>window.__vsplit.ratio(60));await p.waitForTimeout(250);
  for(const id of ids){await p.evaluate(id=>{window.closeModal?.();window.__vsplit.openAt('right',id)},id);await p.waitForTimeout(450);await p.evaluate(()=>window.closeModal?.());
   const r=await p.evaluate(()=>{const m=document.querySelector('#app>.shell>main[data-vs-side=right]'),R=m.getBoundingClientRect(),h=m.querySelector('.topbar .top-title');
    const lh=h?parseFloat(getComputedStyle(h).lineHeight)||parseFloat(getComputedStyle(h).fontSize)*1.2:0;
    /* Fuera del panel sin contenedor desplazable, o recortado por un contenedor que no se desplaza (contenido inalcanzable;
       se excluyen los encabezados ocultos visualmente de 1 px para lectores de pantalla). */
    const out=[...m.querySelectorAll('*')].filter(el=>{const r=el.getBoundingClientRect();if(!r.width||!r.height||r.right<=R.right+1||el.closest('svg'))return false;for(let a=el.parentElement;a&&a!==m;a=a.parentElement){const c=getComputedStyle(a),o=c.overflowX;if(o==='auto'||o==='scroll')return false;if(/^table-(row|header|footer)/.test(c.display))continue;if(o!=='visible')return a.clientWidth>2&&r.right>a.getBoundingClientRect().right+1&&el.children.length===0&&!!el.textContent.trim()}return true}).map(el=>el.className||el.tagName).slice(0,3);
    return {w:Math.round(R.width),title:!h||h.getBoundingClientRect().height<=lh*1.6,out}});
   ok(r.w<560&&r.title&&!r.out.length,'panel estrecho legible: '+id+' '+JSON.stringify(r))}
  /* Las medidas vw se resuelven contra el ancho del panel, no contra contenedores intermedios: la burbuja destacada no se encoge. */
  await p.evaluate(()=>window.__vsplit.openAt('left','overview'));await p.waitForTimeout(450);
  const bub=await p.evaluate(()=>[...document.querySelectorAll('#app>.shell>main[data-vs-side=left] .ff-executive-bubbles .ff-bubble')].map(e=>[e.classList.contains('featured'),Math.round(e.getBoundingClientRect().width)]));
  ok(bub.length===3&&bub.find(x=>x[0])[1]>=Math.max(...bub.filter(x=>!x[0]).map(x=>x[1]))-2,'burbuja destacada proporcionada en el panel: '+JSON.stringify(bub));
  await p.evaluate(()=>window.__vsplit.ratio(50));
  /* Distribuciones que no caben (mínimo 520 px por panel) se muestran deshabilitadas. */
  await p.evaluate(()=>window.__vsplit.openAt('right','overview'));await p.waitForTimeout(500);
  await p.click('.vsplit-btn');await p.waitForTimeout(200);
  ok(await p.locator('.vsplit-menu [data-vs-ratio="30"]').isDisabled()&&await p.locator('.vsplit-menu [data-vs-ratio="70"]').isDisabled()&&!await p.locator('.vsplit-menu [data-vs-ratio="60"]').isDisabled(),'30/70 y 70/30 deshabilitadas a 1440 px');
  /* Atajos configurables: Alt+Shift+S → Alt+Shift+D. */
  await p.click('.vsplit-keys summary');await p.click('.vsplit-menu [data-vs-key="swap"]');await p.keyboard.press('KeyD');await p.waitForTimeout(150);
  ok((await p.locator('.vsplit-menu [data-vs-key="swap"]').innerText()).trim()==='D','atajo reasignado en el menú');
  await p.keyboard.press('Escape');
  const before=(await mains()).find(x=>x.side==='left').page;
  await p.keyboard.press('Alt+Shift+KeyD');await p.waitForTimeout(300);
  ok((await mains()).find(x=>x.side==='right').page===before,'el atajo nuevo intercambia los paneles');
  await p.keyboard.press('Alt+Shift+KeyX');await p.waitForTimeout(300);
  ok((await mains()).find(x=>x.side==='right').page===before,'el atajo anterior queda libre');
  await p.evaluate(()=>{window.__vsplit.state.keys={};window.__vsplit.swap()});await p.waitForTimeout(200);

  /* Registro continuo acoplado con Movimientos visible. */
  await p.evaluate(()=>window.__vsplit.openAt('left','register'));await p.evaluate(()=>window.__vsplit.openAt('right','vsRegister'));await p.waitForTimeout(600);
  const n0=await p.evaluate(()=>db.transactions.length);
  await p.click('[data-vs-reg="expense"]');await p.waitForTimeout(800);
  ok(await p.evaluate(()=>document.getElementById('modal-root').classList.contains('vsplit-docked')),'formulario acoplado al panel');
  for(const amt of ['123.45','10.01']){
   await p.fill('#modal-root :is(#flowAmount,input[name=amount]:not([type=hidden]))',amt);
   await p.evaluate(()=>document.querySelector('#modal-root .fastx-cat[data-fast-category]')?.click());
   await p.evaluate(()=>{const s=document.querySelector('#modal-root form [type=submit]');s.click();s.click()});/* doble clic: un solo registro */
   await p.waitForTimeout(1400);
  }
  const added=await p.evaluate(n0=>db.transactions.slice(n0).map(t=>Math.round(Number(t.amount)*100)),n0);
  ok(added.length===2&&added.reduce((a,b)=>a+b,0)===13346,'dos registros exactos al centavo, sin duplicados: '+JSON.stringify(added));
  ok(await p.locator('#modal-root input[name=amount]').count()===1&&await p.inputValue('#modal-root input[name=amount]')==='','formulario listo para el siguiente registro');
  ok(/Total\s*movimientos\s*136/.test(await p.locator('#app>.shell>main[data-vs-side=left]').innerText()),'Movimientos actualizado en el otro panel');
  /* Formulario acoplado en panel estrecho: una sola columna. */
  await p.evaluate(()=>window.__vsplit.ratio(60));await p.waitForTimeout(400);
  ok(await p.evaluate(()=>getComputedStyle(document.querySelector('#modal-root form .fastx-body')).gridTemplateColumns.split(' ').length===1),'formulario acoplado en una columna a 60/40');
  await p.evaluate(()=>window.__vsplit.ratio(50));
  await p.keyboard.press('Escape');await p.waitForTimeout(300);

  /* Editar y eliminar desde el panel inactivo de Movimientos; el otro panel (Ingresos) coincide con la vista convencional. */
  await p.evaluate(()=>{window.closeModal?.();window.__vsplit.openAt('left','register');window.__vsplit.openAt('right','income')});await p.waitForTimeout(800);
  const eid=await p.evaluate(()=>[...document.querySelectorAll('main[data-vs-side=left] [data-act=editTransaction]')].map(b=>b.dataset.id).find(i=>{const t=db.transactions.find(t=>t.id===i);return t&&['expense','card_charge'].includes(t.type)&&t.date<=new Date().toISOString().slice(0,10)}));
  const amt0=await p.evaluate(id=>Number(db.transactions.find(t=>t.id===id).amount),eid);
  await p.click(`main[data-vs-side=left] [data-act=editTransaction][data-id="${eid}"]`);await p.waitForTimeout(700);
  await p.fill('#modal-root :is(#flowAmount,input[name=amount]:not([type=hidden]))',String(amt0+111.11));await p.evaluate(()=>document.querySelector('#modal-root form [type=submit]').click());await p.waitForTimeout(1300);
  ok(await p.evaluate(([id,v])=>Math.round(Number(db.transactions.find(t=>t.id===id).amount)*100)===Math.round(v*100),[eid,amt0+111.11]),'edición desde el panel exacta al centavo');
  await p.click(`main[data-vs-side=left] [data-act=deleteTransaction][data-id="${eid}"]`);await p.locator('[data-act=v54ConfirmPermanent]').click();await p.locator('.v1011-ok').click();await p.waitForTimeout(1300);
  ok(await p.evaluate(id=>!db.transactions.some(t=>t.id===id),eid),'eliminación desde el panel');
  const balPane=money(await p.locator('#app>.shell>main[data-vs-side=right] #page').innerText());
  /* Transferencia DOP → USD desde el panel Registrar (59.61): 5,961 → 100, un solo registro con doble clic. */
  await p.evaluate(()=>window.__vsplit.openAt('right','vsRegister'));await p.waitForTimeout(600);
  await p.click('[data-vs-reg=""]');await p.waitForTimeout(700);
  await p.locator('#modal-root [data-act=registrationGroup]',{hasText:'Mover'}).click();await p.waitForTimeout(300);
  await p.locator('#modal-root [data-act=guidedFlow]',{hasText:'Entre mis cuentas'}).click();await p.waitForTimeout(700);
  const n1=await p.evaluate(()=>db.transactions.length);
  await p.evaluate(()=>{const d=db,f=document.querySelector('#modal-root form'),set=(n,v)=>{const e=f.elements[n];e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};
   set('accountId',d.accounts.find(a=>a.kind!=='cash'&&a.currency==='DOP').id);set('toAccountId',d.accounts.find(a=>a.kind!=='cash'&&a.currency==='USD').id);set('amount','5961');set('fxRate','59.61');
   const c=[...f.querySelectorAll('button')].find(b=>/Confirmar operación/.test(b.textContent));c.click();c.click()});
  await p.waitForTimeout(1500);
  const tr=await p.evaluate(n=>db.transactions.slice(n),n1);
  ok(tr.length===1&&tr[0].type==='transfer'&&Number(tr[0].amount)===5961&&Number(tr[0].targetAmount)===100&&Number(tr[0].fxRateSnapshot)===59.61,'transferencia DOP→USD exacta: '+JSON.stringify(tr.map(t=>[t.amount,t.targetAmount,t.fxRateSnapshot])));
  await p.evaluate(()=>{window.closeModal?.();window.__vsplit.openAt('right','overview')});await p.waitForTimeout(400);

  /* Persistencia del espacio de trabajo. */
  await p.evaluate(()=>window.__vsplit.openAt('right','credit'));await p.waitForTimeout(600);
  await p.reload();await p.waitForTimeout(2500);await p.evaluate(()=>window.__T.boot());await p.waitForTimeout(1500);
  m=await mains();ok(m.length===2&&m.find(x=>x.side==='right')?.page==='credit','se recupera el espacio al volver');
  ok(await p.locator('#modal-root form').count()===0,'no se restauran formularios financieros');
  await p.evaluate(()=>window.__vsplit.disable());await p.waitForTimeout(300);
  m=await mains();ok(m.length===1&&!await p.evaluate(()=>document.body.classList.contains('vsplit-on')),'cerrar vuelve a la navegación convencional');
  /* Con «Registrar» a la derecha (sin encabezado propio) siempre hay salida: el icono pasa al otro panel y el panel tiene «Cerrar división». */
  await p.evaluate(()=>{window.__vsplit.enable('overview','right');window.__vsplit.openAt('right','vsRegister')});await p.waitForTimeout(700);await p.evaluate(()=>window.closeModal?.());await p.waitForTimeout(300);
  ok(await p.locator('.vsplit-btn:visible').count()===1,'icono de pantalla dividida visible con Registrar a la derecha');
  await p.click('main.vsplit-register [data-vs-menu]');await p.waitForTimeout(200);
  ok(await p.evaluate(()=>document.querySelector('.vsplit-menu')?.dataset.target==='right'),'«Cambiar sección» apunta al panel Registrar');
  await p.keyboard.press('Escape');await p.click('main.vsplit-register [data-vs-exit]');await p.waitForTimeout(400);
  ok(!await p.evaluate(()=>document.body.classList.contains('vsplit-on')),'«Cerrar división» desde el panel Registrar');
  ok(errs.length===0,'sin errores de página: '+errs.join(' | '));
  await p.context().close();

  /* Móvil intacto. */
  process.env.TOUCH='1';const mob=await open(b,390,844);delete process.env.TOUCH;
  await mob.p.evaluate(()=>window.__T.go('overview'));await mob.p.waitForTimeout(600);
  ok(await mob.p.evaluate(()=>document.querySelectorAll('.vsplit-btn,.vsplit-pane,.vsplit-gutter,#vsplit-cq').length===0&&!document.body.className.includes('vsplit')),'móvil sin cambios');
  console.log(`OK: ${n} comprobaciones de vista dividida (${eng})`);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
