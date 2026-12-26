/* viver · Vista dividida (solo Web PC).
   Dos espacios de trabajo dentro del mismo shell, sin iframes ni copias de la app:
   - El panel activo es siempre el <main> que render() actualiza; el otro conserva su DOM y su estado `ui` en una instantánea.
   - Activar el otro panel intercambia la instantánea con `ui` y el orden DOM (el activo va primero para getElementById).
   - Los datos financieros son los mismos (`db`); cuando cambian (persist) se vuelve a pintar el panel inactivo con main().
   - «Registrar» puede ocupar un panel: el formulario original se acopla al área de ese panel y se reabre tras cada registro. */
(()=>{
 'use strict';
 if(window.__vsplit||!window.__vsplitCore)return;
 const C=window.__vsplitCore,ui=C.ui,icon=C.icon,sanitize=C.sanitize;
 const KEY='viver.split.v1';
 const SECTIONS=[
  ['overview','Inicio'],['register','Movimientos'],['vsRegister','Registrar'],['banks','Bancos'],['accounts','Cuentas'],['cards','Tarjetas'],
  ['credit','Evolución de créditos'],['patrimony','Patrimonio'],['pressure','Compromisos'],['budget','Presupuestos'],['income','Ingresos'],
  ['expenses','Gastos'],['categories','Categorías'],['recurring','Suscripciones'],['personal','Entre personas'],['advanced','Analítica avanzada'],
  ['analytics','Analítica temporal'],['flow','Neto'],['benefits','Beneficios'],
  ['loans','Préstamos'],['certificates','Certificados'],['settings','Configuración']
 ];
 /* Grupos e iconos del selector (mismos iconos de la app). */
 const GROUPS=[
  ['Día a día',['overview','register','vsRegister','banks','accounts','cards']],
  ['Compromisos y planificación',['pressure','recurring','budget','loans','personal','certificates','benefits']],
  ['Análisis',['income','expenses','categories','advanced','analytics','flow','patrimony','credit']],
  ['Ajustes',['settings']]
 ];
 const ICON={overview:'home',register:'list',vsRegister:'plus',banks:'landmark',accounts:'wallet',cards:'card',pressure:'clock',recurring:'cycle',budget:'chart',loans:'receipt',personal:'users',certificates:'layers',benefits:'star',income:'up',expenses:'down',categories:'grid',advanced:'analytics',analytics:'history',flow:'map',patrimony:'briefcase',credit:'shield',settings:'settings'};
 const PRESETS=[
  ['Registro rápido','register','vsRegister'],['Conciliación bancaria','banks','register'],['Control de liquidez','accounts','pressure'],
  ['Gestión crediticia','cards','credit'],['Planificación financiera','budget','expenses'],['Inteligencia financiera','advanced','analytics'],
  ['Análisis de consumo','categories','register'],['Gestión de obligaciones','pressure','vsRegister']
 ];
 const RATIOS=[30,40,50,60,70];
 const KEYS={toggle:['KeyS','Activar o cerrar'],left:['ArrowLeft','Panel izquierdo'],right:['ArrowRight','Panel derecho'],swap:['KeyX','Intercambiar'],max:['KeyM','Maximizar'],reset:['Digit0','50/50'],reg:['KeyR','Registrar al lado']};
 const S={on:false,ratio:50,max:null,other:null,workspaces:[],dock:false,keys:{}};
 const keyOf=a=>S.keys[a]||KEYS[a][0];
 const keyName=c=>c.startsWith('Key')?c.slice(3):c.startsWith('Digit')?c.slice(5):c==='ArrowLeft'?'←':c==='ArrowRight'?'→':c;
 let restore=null,lastPage=null; /* espacio guardado: se aplica en el primer pintado (sin restaurar formularios) */
 let rev=-1,menu=null,ctx=null,regSig=null,regType=null,pend=0,capture=null;
 const desktop=()=>{try{return !C.isMobile()}catch(_){return innerWidth>790}};
 const label=id=>(SECTIONS.find(x=>x[0]===id)||[id,id])[1];
 const available=id=>SECTIONS.some(x=>x[0]===id);

 /* ---------- Estado por panel (instantáneas de ui) ---------- */
 function snap(){const o={};for(const k of Object.keys(ui)){const v=ui[k];try{o[k]=v&&typeof v==='object'?structuredClone(v):v}catch(_){o[k]=v}}return o}
 function load(s){for(const k of Object.keys(ui))if(!(k in s))delete ui[k];Object.assign(ui,s)}
 function storable(s){if(!s)return null;if(s.vsRegister)return {vsRegister:true};const o={};for(const [k,v] of Object.entries(s)){if(v===null||['string','number','boolean'].includes(typeof v))o[k]=v}return o}
 function save(){try{const a=active();localStorage.setItem(KEY,JSON.stringify({on:S.on,ratio:S.ratio,max:S.max,workspaces:S.workspaces,keys:S.keys,other:storable(S.other),active:S.on&&a?{page:ui.page,side:sideOf(a)}:null}))}catch(_){}}
 try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x){S.on=!!x.on;S.ratio=RATIOS.includes(x.ratio)||(x.ratio>=25&&x.ratio<=75)?x.ratio:50;S.max=x.max==='left'||x.max==='right'?x.max:null;S.workspaces=Array.isArray(x.workspaces)?x.workspaces.slice(0,20):[];if(x.keys&&typeof x.keys==='object')for(const [a,c] of Object.entries(x.keys))if(KEYS[a]&&/^(Key[A-Z]|Digit\d|Arrow(Left|Right))$/.test(c))S.keys[a]=c;restore={other:x.other||null,active:x.active||null}}}catch(_){}

 /* ---------- DOM ---------- */
 const shell=()=>document.querySelector('#app > .shell');
 const active=()=>shell()?.querySelector(':scope > main.main:not(.vsplit-pane)');
 const pane=()=>shell()?.querySelector(':scope > main.vsplit-pane');
 /* Lado del panel activo (el otro es el opuesto). Se guarda aquí porque render() sincroniza los atributos de <main>. */
 let actSide='left';
 const opp=x=>x==='left'?'right':'left';
 const sideOf=el=>!el?'left':el===active()?actSide:opp(actSide);
 const paintSides=()=>{const a=active(),p=pane();if(a)a.dataset.vsSide=actSide;if(p)p.dataset.vsSide=opp(actSide)};
 const at=side=>[active(),pane()].find(el=>el&&sideOf(el)===side);
 function txSig(){try{const t=db.transactions||[];return t.length+'|'+(t[t.length-1]?.id||'')}catch(_){return ''}}

 function registerMarkup(){
  return `<div class="vsplit-register-bar"><button type="button" data-vs-menu="1" title="Abrir otra sección en este panel">${icon('grid')} Cambiar sección</button><button type="button" data-vs-exit="1" title="Cerrar la pantalla dividida">✕ Cerrar división</button></div>
   <section class="vsplit-register-home" aria-label="Registrar"><h2>Registrar</h2><div class="vsplit-register-actions">
   <button type="button" data-vs-reg="expense">${icon('minus')} Gasto</button><button type="button" data-vs-reg="income">${icon('plus')} Ingreso</button><button type="button" data-vs-reg="">${icon('grid')} Otras operaciones</button></div></section>`;
 }
 /* Pinta el panel inactivo con su propio estado, reutilizando main() y las mismas reglas financieras. */
 function renderOther(){
  const sh=shell(),act=active();if(!sh||!act)return;
  let p=pane();
  if(!p){p=document.createElement('main');p.className='main vsplit-pane vsplit-keep';p.dataset.vsSide=opp(actSide);sh.append(p)}
  const scroll=p.scrollTop;
  if(!S.other)S.other=snap();
  if(S.other.vsRegister){p.className='main vsplit-pane vsplit-keep vsplit-register';p.innerHTML=registerMarkup();return}
  const keep=snap();
  try{
   load(S.other);
   C.reset();const t=document.createElement('template');t.innerHTML=C.main();
   S.other=snap();
   const m=t.content.querySelector('.shell > main')||t.content.querySelector('main');
   if(m){p.className=m.className+' vsplit-pane vsplit-keep';p.dataset.vsSide=opp(actSide);p.replaceChildren(...m.childNodes)}
  }catch(e){console.error('[split] panel',e)}
  finally{load(keep);C.reset()}
  C.paint(p);p.scrollTop=scroll;
 }
 /* Contenedores adaptables: las reglas @media de escritorio basadas en el ancho de la ventana se replican una sola vez
    como @container sobre cada panel (ancho útil = ventana − barra lateral), para que cada sección se reorganice según
    el ancho real de su panel. Las reglas móviles (≤790 px) no se replican: el móvil usa su propio marcado. */
 let cqDone=false;
 /* Medidas relativas a la ventana (vw): dentro de un panel se expresan respecto a su ventana equivalente
    (--vsvw = 1 % de panel + barra lateral, la misma equivalencia que las condiciones @container), para que cifras y
    títulos no desborden un panel estrecho en una ventana ancha. cqi no sirve: se resuelve contra el contenedor más
    cercano, que puede ser uno interior y no vspane. */
 const VW=/(-?\d*\.?\d+)vw\b/g;
 const toPane=text=>String(text).replace(VW,'calc($1 * var(--vsvw,1vw))');
 function buildCQ(){
  if(cqDone)return;cqDone=true;
  const rail=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vs-rail'))||86,out=[];
  /* null: no aplica a escritorio (móvil o condición no reconocida); '': siempre en escritorio; texto: condición de contenedor. */
  const conv=text=>{
   const parts=String(text).toLowerCase().split(/\s+and\s+/).map(x=>x.trim()).filter(x=>x&&x!=='screen'&&x!=='all'&&x!=='only screen');
   if(!parts.length)return null;const q=[];
   for(const part of parts){const m=part.match(/^\(\s*(min|max)-width\s*:\s*([\d.]+)px\s*\)$/);if(!m)return null;
    const v=+m[2];if(m[1]==='max'&&v<=790)return null;if(m[1]==='min'&&v<=791)continue;
    q.push(`(${m[1]}-width:${Math.max(0,v-rail)}px)`)}
   return q.join(' and ');
  };
  /* Las medidas en vw se convierten junto a su regla original (insertRule en la posición siguiente), así se respeta el orden de la cascada. */
  const walk=(owner,buf)=>{const rules=owner.cssRules;for(let i=rules.length-1;i>=0;i--){const r=rules[i];
   if(r instanceof CSSMediaRule){if(r.media.length!==1)continue;const c=conv(r.media.mediaText);if(c===null)continue;
    if(c){buf.unshift(`@container vspane ${c}{${[...r.cssRules].map(x=>toPane(x.cssText)).join('')}}`)}else walk(r,buf)}
   else if(r instanceof CSSStyleRule){if(!r.cssText.includes('vw'))continue;const d=[];
    for(const k of r.style){const v=r.style.getPropertyValue(k);if(v.includes('vw'))d.push(`${k}:${toPane(v)}${r.style.getPropertyPriority(k)?'!important':''}`)}
    if(d.length)try{owner.insertRule(`@container vspane (min-width:0px){${r.selectorText}{${d.join(';')}}}`,i+1)}catch(_){}}
   else if(r.cssRules&&!(r instanceof CSSKeyframesRule)&&!(r instanceof CSSContainerRule))try{walk(r,buf)}catch(_){}
  }};
  for(const sh of [...document.styleSheets]){if(sh.ownerNode?.id==='vsplit-cq')continue;if(sh.media?.mediaText&&/max-width:\s*790/.test(sh.media.mediaText))continue;const buf=[];try{walk(sh,buf)}catch(_){}out.push(...buf)}
  const st=document.createElement('style');st.id='vsplit-cq';st.textContent=out.join('\n');document.head.append(st);
 }
 /* Ancho mínimo funcional por panel: 520 px; la proporción pedida se respeta dentro de ese límite. */
 function applyRatio(){
  const avail=innerWidth-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vs-rail'))||86)-10,minR=Math.min(50,520/Math.max(1,avail)*100);
  document.documentElement.style.setProperty('--vs-r',Math.max(minR,Math.min(100-minR,S.ratio)).toFixed(2));
 }
 function chrome(){
  const on=S.on&&desktop()&&!!shell();
  document.body.classList.toggle('vsplit-on',on);
  document.body.classList.toggle('vsplit-max-left',on&&S.max==='left');
  document.body.classList.toggle('vsplit-max-right',on&&S.max==='right');
  if(!on){pane()?.remove();shell()?.querySelector(':scope > .vsplit-gutter')?.remove();document.getElementById('modal-root')?.classList.remove('vsplit-docked');placeButton();return}
  const sh=shell(),act=active();if(!act)return;
  paintSides();
  applyRatio();
  const rail=sh.querySelector(':scope > .rail-sidebar');
  document.documentElement.style.setProperty('--vs-rail',(rail?Math.round(rail.getBoundingClientRect().right):0)+'px');buildCQ();
  let g=sh.querySelector(':scope > .vsplit-gutter');
  if(!g){g=document.createElement('div');g.className='vsplit-gutter vsplit-keep';g.setAttribute('role','separator');g.setAttribute('aria-orientation','vertical');g.setAttribute('aria-label','Ajustar división');g.tabIndex=0;sh.append(g)}
  g.setAttribute('aria-valuenow',String(S.ratio));
  act.classList.add('vsplit-active');pane()?.classList.remove('vsplit-active');
  placeButton();dockPos();
 }
 function placeButton(){
  /* Un solo juego de acciones globales (Registrar, viver, período): el del panel derecho. Estilo en línea para vencer reglas heredadas. */
  const split=S.on&&desktop();
  /* Panel anfitrión: el derecho (o el maximizado); si no tiene encabezado (panel «Registrar»), el otro. Así el icono nunca desaparece. */
  const hasBar=el=>!!el?.querySelector('.topbar .top-actions');
  let hm=split?(at(S.max==='left'?'left':'right')||active()):active();
  if(split&&!hasBar(hm))hm=[active(),pane()].find(el=>el&&el!==hm&&hasBar(el))||hm;
  document.querySelectorAll('#app > .shell > main .topbar .top-actions').forEach(a=>{const m=a.closest('main');
   if(split&&m!==hm)a.style.setProperty('display','none','important');else a.style.removeProperty('display')});
  document.querySelectorAll('.vsplit-btn').forEach(b=>{if(!b.closest('.top-actions'))b.remove()});
  const host=hm?.querySelector('.top-actions');
  if(!desktop()){document.querySelectorAll('.vsplit-btn').forEach(b=>b.remove());return}
  document.querySelectorAll('#app main .top-actions .vsplit-btn').forEach(b=>{if(b.closest('.top-actions')!==host)b.remove()});
  if(host&&!host.querySelector('.vsplit-btn')){
   const b=document.createElement('button');b.type='button';b.className='vsplit-btn';b.dataset.vsMenu='1';
   b.setAttribute('aria-label','Pantalla dividida');b.title='Pantalla dividida (Alt+Shift+'+keyName(keyOf('toggle'))+')';
   b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M12 4.5v15"/></svg>';
   const reg=host.querySelector('.ff-header-new');reg?host.insertBefore(b,reg):host.append(b);
  }
  document.querySelectorAll('.vsplit-btn').forEach(b=>b.setAttribute('aria-pressed',String(S.on&&desktop())));
 }
 function after(){
  if(!desktop()||!shell()){chrome();return}
  if(S.on&&restore){
   const x=restore;restore=null;
   S.other=x.other?.vsRegister?{vsRegister:true}:Object.assign(snap(),x.other||{});
   actSide=x.active?.side==='right'?'right':'left';
   if(x.active?.page&&x.active.page!==ui.page&&available(x.active.page)){queueMicrotask(()=>go(x.active.page))}
  }
  if(S.on&&ui.page!==lastPage){lastPage=ui.page;save()}
  if(S.on){
   const r=window.__vsRev||0;
   /* Primero se pinta el panel activo; el inactivo se actualiza en el cuadro siguiente con los mismos datos. */
   if(!pane()||!pane().childElementCount){rev=r;renderOther()}
   else if(r!==rev){rev=r;if(!pend)pend=setTimeout(()=>{pend=0;if(S.on&&desktop()&&shell()){renderOther();chrome()}},0)}
  }
  chrome();
 }

 /* ---------- Acciones ---------- */
 function activate(target){
  const act=active(),p=target||pane();if(!S.on||!act||!p||p===act||p.classList.contains('vsplit-register'))return false;
  const sc=act.scrollTop,cur=snap();load(S.other);S.other=cur;
  act.classList.add('vsplit-pane','vsplit-keep');act.classList.remove('vsplit-active');
  p.classList.remove('vsplit-pane','vsplit-keep');
  shell().append(act);act.scrollTop=sc;actSide=opp(actSide);
  save();chrome();return true;
 }
 function go(id){
  if(id==='vsRegister'){ /* Registrar ocupa el panel inactivo; el activo se conserva. */
   if(!pane()?.classList.contains('vsplit-register'))S.prev=S.other;
   S.other={vsRegister:true};renderOther();chrome();save();return;
  }
  if(!available(id))return;
  const b=document.createElement('button');b.type='button';b.hidden=true;b.dataset.act='navigate';b.dataset.id=id;document.body.append(b);b.click();b.remove();
 }
 /* Abre una sección en un lado concreto: activa ese panel y navega en él. */
 const regDirty=()=>{const f=document.querySelector('#modal-root.vsplit-docked form');return !!(f&&[...f.querySelectorAll('input[name=amount],textarea,input[name=note]')].some(x=>String(x.value||'').trim()))};
 const regLeave=()=>{if(regDirty()&&!confirm('Tienes un registro sin guardar en el panel Registrar. ¿Descartarlo?'))return false;if(document.querySelector('#modal-root.vsplit-docked')){S.dock=false;window.closeModal?.()}return true};
 function openAt(side,id){
  if(!desktop())return;
  if(id!=='vsRegister'&&at(side)?.classList.contains('vsplit-register')&&!regLeave())return;
  if(!S.on)enable(id==='vsRegister'?null:id,side);
  const target=at(side);
  if(id==='vsRegister'){
   if(target===active()){swap()}
   go('vsRegister');return;
  }
  if(target&&target.classList.contains('vsplit-register')){S.other=S.prev&&!S.prev.vsRegister?S.prev:snap();S.prev=null;renderOther()}
  const t2=at(side);if(t2&&t2!==active())activate(t2);
  go(id);
 }
 function enable(otherId,otherSide='right'){
  if(!desktop()||S.on)return;
  S.on=true;S.max=null;
  actSide=opp(otherSide);
  if(!S.other||S.other.vsRegister&&otherId&&otherId!=='vsRegister'){S.other=snap();if(!S.other.page||S.other.page===ui.page)S.other.page=otherId||(ui.page==='register'?'overview':'register')}
  else if(otherId&&otherId!=='vsRegister'&&!S.other.vsRegister)S.other.page=otherId;
  rev=-1;pane()?.remove();renderOther();
  chrome();save();
 }
 function disable(){
  if(regPane()&&!regLeave())return;
  S.on=false;S.max=null;S.dock=false;pane()?.remove();shell()?.querySelector(':scope > .vsplit-gutter')?.remove();
  const a=active();if(a){delete a.dataset.vsSide;a.classList.remove('vsplit-active')}
  chrome();save();
 }
 function swap(){const a=active(),p=pane();if(!a||!p)return;actSide=opp(actSide);if(S.max)S.max=S.max==='left'?'right':'left';chrome();save()}
 function maximize(side){S.max=S.max===side?null:side;chrome();save()}
 function ratio(v){S.ratio=Math.max(25,Math.min(75,Math.round(v)));chrome();save()}

 /* ---------- Registrar acoplado ---------- */
 const regPane=()=>shell()?.querySelector(':scope > main.vsplit-register');
 function dockPos(){
  const root=document.getElementById('modal-root'),p=regPane();
  const on=!!(S.on&&desktop()&&p&&S.dock&&root&&root.firstElementChild);
  root?.classList.toggle('vsplit-docked',on);
  document.body.classList.toggle('vsplit-has-reg',!!(S.on&&desktop()&&p));
  if(p){const r=p.getBoundingClientRect(),d=document.documentElement.style;d.setProperty('--vsd-l',r.left+'px');d.setProperty('--vsd-w',r.width+'px')}
 }
 function openRegister(type){
  if(!regPane())return;S.dock=true;regSig=txSig();regType=type||null;
  if(type)C.newTx(type);else C.assistant();
  requestAnimationFrame(dockPos);
 }
 const modalRoot=document.getElementById('modal-root');
 if(modalRoot)new MutationObserver(()=>{
  if(!S.dock)return;
  const form=modalRoot.querySelector('form');
  if(form){const t=form.elements?.type?.value;if(t==='income'||t==='expense')regType=t;else if(form.elements?.paymentSource)regType='expense'}
  if(!modalRoot.firstElementChild){
   /* Registro confirmado: el formulario se prepara de nuevo para el siguiente, sin tocar el otro panel. */
   const saved=regSig!==null&&txSig()!==regSig;
   if(saved&&regPane()&&regType){regSig=txSig();setTimeout(()=>{if(regPane()&&!modalRoot.firstElementChild)openRegister(regType)},60)}
   else S.dock=false;
  }
  dockPos();
 }).observe(modalRoot,{childList:true});

 /* ---------- Menú (selector de secciones, distribución, espacios) ---------- */
 function closeMenu(){menu?.remove();menu=null;capture=null}
 const fits=v=>{const avail=innerWidth-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vs-rail'))||86)-10;return Math.min(v,100-v)/100*avail>=520};
 function openMenu(btn){
  closeMenu();
  const r=btn.getBoundingClientRect();
  const regPane=btn.closest?.('main.vsplit-register');
  const target=S.on?sideOf(regPane||active()):'right';
  menu=document.createElement('div');menu.className='vsplit-menu';menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Pantalla dividida');
  const ws=[...PRESETS.map(([n,l,rr])=>({name:n,left:l,right:rr,ratio:50,preset:true})),...S.workspaces];
  /* Qué muestra hoy cada lado (vista previa en vivo). */
  const pageOf=el=>!el?null:el===active()?ui.page:el.classList.contains('vsplit-register')?'vsRegister':S.other?.page;
  const now={left:S.on?pageOf(at('left')):ui.page,right:S.on?pageOf(at('right')):null};
  const tile=id=>`<span class="vsplit-ico">${icon(ICON[id]||'grid')}</span>`;
  const side=sd=>`<button type="button" class="vsplit-stage-pane" data-vs-target="${sd}" aria-pressed="${target===sd}" style="flex:${sd==='left'?(S.on?S.ratio:50):(S.on?100-S.ratio:50)} 1 0">
    <span class="vsplit-stage-side">${sd==='left'?'Izquierda':'Derecha'}</span>
    <span class="vsplit-stage-now">${now[sd]?tile(now[sd])+`<b>${sanitize(label(now[sd]))}</b>`:'<b class="vsplit-stage-empty">Vacío</b>'}</span>
    <span class="vsplit-stage-next" aria-hidden="true"></span>
    <span class="vsplit-stage-hint">Se abrirá aquí</span></button>`;
  const groups=GROUPS.map(([g,ids])=>{const items=ids.filter(available);return items.length?`<section class="vsplit-group"><h3>${g}</h3><div class="vsplit-list" role="listbox" aria-label="${g}">${items.map(id=>`<button type="button" role="option" data-vs-open="${id}" class="${id===now.left||id===now.right?'is-open':''}">${tile(id)}<span>${sanitize(label(id))}</span>${id===now.left?'<i title="Abierta a la izquierda">I</i>':id===now.right?'<i title="Abierta a la derecha">D</i>':''}</button>`).join('')}</div></section>`:''}).join('');
  const mini=(l,rr)=>`<span class="vsplit-mini" aria-hidden="true"><span style="flex:${l} 1 0"></span><span style="flex:${rr} 1 0"></span></span>`;
  menu.innerHTML=`<header class="vsplit-menu-head"><div><strong>Pantalla dividida</strong><small>Elige el lado y la sección; el otro panel se mantiene.</small></div>${S.on?`<button type="button" class="vsplit-close" data-vs-do="close" title="Volver a la navegación convencional">Cerrar división</button>`:''}</header>
   <div class="vsplit-stage" role="group" aria-label="Panel de destino">${side('left')}<span class="vsplit-stage-gap" aria-hidden="true"></span>${side('right')}</div>
   ${S.on?`<div class="vsplit-tools"><div class="vsplit-row" aria-label="Distribución">${RATIOS.map(v=>`<button type="button" data-vs-ratio="${v}" aria-pressed="${S.ratio===v}" title="${v}/${100-v}" ${fits(v)?'':'disabled title="Necesita una ventana más ancha (mínimo 520 px por panel)"'}>${mini(v,100-v)}<span>${v}/${100-v}</span></button>`).join('')}</div>
   <div class="vsplit-acts"><button type="button" data-vs-do="swap">${icon('cycle')}Intercambiar</button><button type="button" data-vs-do="max">${icon('grid')}${S.max?'Restaurar':'Maximizar activo'}</button></div></div>`:''}
   <label class="vsplit-find">${icon('search')}<input type="search" class="vsplit-search" placeholder="Buscar sección" aria-label="Buscar sección"></label>
   <div class="vsplit-groups">${groups}<p class="vsplit-none" hidden>Sin resultados</p></div>
   <div class="vsplit-sub">Espacios de trabajo</div>
   <div class="vsplit-ws">${ws.map((w,i)=>`<span class="vsplit-ws-item"><button type="button" data-vs-ws="${i}" title="${sanitize(label(w.left)+' + '+label(w.right))}">${mini(w.ratio||50,100-(w.ratio||50))}<span><b>${sanitize(w.name)}</b><small>${sanitize(label(w.left))} · ${sanitize(label(w.right))}</small></span></button>${w.preset?'':`<button type="button" class="vsplit-ws-del" data-vs-wsdel="${i-PRESETS.length}" aria-label="Eliminar ${sanitize(w.name)}">×</button>`}</span>`).join('')}</div>
   ${S.on?`<form class="vsplit-save"><input name="n" maxlength="40" placeholder="Guardar esta combinación como…" aria-label="Nombre del espacio de trabajo"><button type="submit">Guardar</button></form>`:''}
   <details class="vsplit-keys"><summary>Atajos de teclado · Alt+Shift+tecla</summary>${Object.keys(KEYS).map(a=>`<span class="vsplit-key"><span>${KEYS[a][1]}</span><button type="button" data-vs-key="${a}" aria-label="Cambiar atajo: ${KEYS[a][1]}">${keyName(keyOf(a))}</button></span>`).join('')}<button type="button" class="vsplit-key-reset" data-vs-keyreset="1">Restablecer atajos</button></details>`;
  document.body.append(menu);
  const w=Math.min(560,innerWidth-24);menu.style.width=w+'px';menu.style.top=Math.round(r.bottom+8)+'px';menu.style.left=Math.round(Math.max(12,Math.min(innerWidth-w-12,r.right-w)))+'px';
  menu.dataset.target=target;
  const q=menu.querySelector('.vsplit-search');q.focus({preventScroll:true});
  const opts=()=>[...menu.querySelectorAll('[data-vs-open]:not([hidden])')];
  const norm=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  q.addEventListener('input',()=>{const s=norm(q.value.trim());menu.querySelectorAll('[data-vs-open]').forEach(b=>{b.hidden=!!s&&!norm(b.textContent).includes(s)});
   menu.querySelectorAll('.vsplit-group').forEach(g=>{g.hidden=!g.querySelector('[data-vs-open]:not([hidden])')});menu.querySelector('.vsplit-none').hidden=opts().length>0;preview(opts()[0]&&s?opts()[0]:null)});
  /* Vista previa: al señalar una sección, el panel de destino muestra lo que se abrirá. */
  const preview=b=>{const t=menu.querySelector(`.vsplit-stage-pane[data-vs-target="${menu.dataset.target}"]`);menu.querySelectorAll('.vsplit-stage-pane').forEach(x=>x.classList.toggle('is-next',!!b&&x===t));
   if(t)t.querySelector('.vsplit-stage-next').innerHTML=b?`${b.querySelector('.vsplit-ico').outerHTML}<b>${sanitize(b.querySelector('span:not(.vsplit-ico)').textContent)}</b>`:''};
  menu.addEventListener('pointerover',e=>{const b=e.target.closest?.('[data-vs-open]');if(b)preview(b)});
  menu.addEventListener('pointerleave',()=>preview(null));
  menu.addEventListener('focusin',e=>{const b=e.target.closest?.('[data-vs-open]');if(b)preview(b)});
  /* Teclado: ↓ desde la búsqueda entra en la lista; flechas recorren las secciones visibles; Enter abre la primera coincidencia. */
  menu.addEventListener('keydown',e=>{
   const list=opts();if(!list.length)return;
   if(e.target===q){if(e.key==='Enter'){e.preventDefault();list[0].click()}else if(e.key==='ArrowDown'){e.preventDefault();list[0].focus()}return}
   const i=list.indexOf(document.activeElement);if(i<0)return;
   const step={ArrowRight:1,ArrowLeft:-1,ArrowDown:3,ArrowUp:-3}[e.key];if(!step)return;
   e.preventDefault();const n=i+step;if(n<0){q.focus();return}list[Math.min(list.length-1,n)].focus();
  });
  menu.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.vsTarget){menu.dataset.target=b.dataset.vsTarget;menu.querySelectorAll('[data-vs-target]').forEach(x=>{x.setAttribute('aria-pressed',String(x===b));x.classList.remove('is-next')});q.focus({preventScroll:true});return}
   if(b.dataset.vsOpen){const t=menu.dataset.target;closeMenu();openAt(t,b.dataset.vsOpen);return}
   if(b.dataset.vsKey){capture=b.dataset.vsKey;b.textContent='Pulsa una tecla…';return}
   if(b.dataset.vsKeyreset){S.keys={};save();openMenu(btn);menu.querySelector('.vsplit-keys').open=true;return}
   if(b.dataset.vsRatio){const v=+b.dataset.vsRatio;ratio(v);menu.querySelectorAll('[data-vs-ratio]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    const [pl,pr]=menu.querySelectorAll('.vsplit-stage-pane');pl.style.flex=`${v} 1 0`;pr.style.flex=`${100-v} 1 0`;return}
   if(b.dataset.vsDo==='swap'){swap();closeMenu();return}
   if(b.dataset.vsDo==='max'){maximize(S.max||sideOf(active()));closeMenu();return}
   if(b.dataset.vsDo==='close'){disable();closeMenu();return}
   if(b.dataset.vsWsdel!==undefined){S.workspaces.splice(+b.dataset.vsWsdel,1);save();openMenu(btn);return}
   if(b.dataset.vsWs!==undefined){const w=ws[+b.dataset.vsWs];closeMenu();if(w)applyWorkspace(w);return}
  });
  menu.querySelector('.vsplit-save')?.addEventListener('submit',e=>{
   e.preventDefault();const n=e.target.elements.n.value.trim();if(!n)return;
   const l=at('left'),rr=at('right');const pg=el=>el===active()?ui.page:el?.classList.contains('vsplit-register')?'vsRegister':S.other?.page;
   S.workspaces=[{name:n,left:pg(l),right:pg(rr),ratio:S.ratio},...S.workspaces.filter(x=>x.name!==n)].slice(0,20);save();openMenu(btn);
  });
 }
 function applyWorkspace(w){
  if(!S.on)enable(null,'right');
  ratio(w.ratio||50);S.max=null;
  openAt('left',w.left);openAt('right',w.right);
  if(w.right==='vsRegister')return;
  const l=at('left');if(l&&l!==active())activate(l);
 }

 /* Menú contextual de navegación: «Abrir a la izquierda / derecha». */
 function openCtx(e,id){
  ctx?.remove();
  ctx=document.createElement('div');ctx.className='vsplit-menu vsplit-ctx';ctx.setAttribute('role','menu');
  ctx.innerHTML=`<button type="button" role="menuitem" data-vs-at="left">Abrir a la izquierda</button><button type="button" role="menuitem" data-vs-at="right">Abrir a la derecha</button>`;
  document.body.append(ctx);ctx.style.left=Math.min(e.clientX,innerWidth-220)+'px';ctx.style.top=Math.min(e.clientY,innerHeight-100)+'px';
  ctx.addEventListener('click',ev=>{const b=ev.target.closest('[data-vs-at]');if(!b)return;const side=b.dataset.vsAt;ctx.remove();ctx=null;openAt(side,id)});
  ctx.querySelector('button').focus({preventScroll:true});
 }

 /* ---------- Eventos ---------- */
 /* Un toque en el panel inactivo lo activa antes de que el clic llegue a la acción original. */
 const toActive=e=>{
  if(!S.on||!desktop())return;
  const p=e.target.closest?.('#app > .shell > main.vsplit-pane');
  if(p&&!p.classList.contains('vsplit-register'))activate(p);
 };
 document.addEventListener('pointerdown',toActive,true);
 document.addEventListener('focusin',toActive,true);
 document.addEventListener('click',e=>{
  const t=e.target;
  const reg=t.closest?.('[data-vs-reg]');if(reg){openRegister(reg.dataset.vsReg);return}
  if(t.closest?.('[data-vs-exit]')){disable();return}
  const mb=t.closest?.('[data-vs-menu]');if(mb){e.preventDefault();if(menu)closeMenu();else openMenu(mb);return}
  if(menu&&!t.closest?.('.vsplit-menu'))closeMenu();
  if(ctx&&!t.closest?.('.vsplit-ctx')){ctx.remove();ctx=null}
  /* «+ Registrar» con la división activa: el formulario se abre en el otro panel y se conserva la pantalla actual. */
  const nb=t.closest?.('.ff-header-new[data-act="newTransaction"]');
  if(nb&&S.on&&desktop()){
   e.preventDefault();e.stopImmediatePropagation();
   if(!regPane())go('vsRegister');
   openRegister('');
  }
 },true);
 document.addEventListener('contextmenu',e=>{
  if(!desktop())return;
  const n=e.target.closest?.('#app [data-act="navigate"][data-id]');
  if(n&&available(n.dataset.id==='transactions'?'register':n.dataset.id)){e.preventDefault();openCtx(e,n.dataset.id==='transactions'?'register':n.dataset.id);return}
  const r=e.target.closest?.('.ff-header-new');if(r){e.preventDefault();openCtx(e,'vsRegister')}
 });
 document.addEventListener('keydown',e=>{
  if(capture&&menu){
   /* Captura de un atajo nuevo: letra, dígito o flecha; sin duplicar el de otra acción. */
   if(e.key==='Escape'){capture=null;openMenu(document.querySelector('[data-vs-menu]'));return}
   if(/^(Key[A-Z]|Digit\d|Arrow(Left|Right))$/.test(e.code)){e.preventDefault();e.stopPropagation();
    const a=capture;capture=null;for(const x of Object.keys(KEYS))if(x!==a&&keyOf(x)===e.code)S.keys[x]=keyOf(a);
    S.keys[a]=e.code;for(const x of Object.keys(S.keys))if(S.keys[x]===KEYS[x][0])delete S.keys[x];
    save();openMenu(document.querySelector('[data-vs-menu]'));menu.querySelector('.vsplit-keys').open=true}
   return}
  if(e.key==='Escape'){if(menu){closeMenu();return}if(ctx){ctx.remove();ctx=null;return}}
  if(!desktop()||!e.altKey||!e.shiftKey||e.ctrlKey||e.metaKey)return;
  const run={toggle:()=>S.on?disable():enable(null,'right'),left:()=>{const l=at('left');if(l&&l!==active())activate(l)},right:()=>{const r=at('right');if(r&&r!==active())activate(r)},
   swap,max:()=>S.on&&maximize(S.max||sideOf(active())),reset:()=>{S.max=null;ratio(50)},reg:()=>openAt(S.on&&pane()?sideOf(pane()):'right','vsRegister')};
  const a=Object.keys(KEYS).find(x=>keyOf(x)===e.code);
  if(a){e.preventDefault();run[a]()}
 });
 /* Separador: arrastre y teclado. */
 document.addEventListener('pointerdown',e=>{
  const g=e.target.closest?.('.vsplit-gutter');if(!g||!S.on)return;
  e.preventDefault();g.setPointerCapture?.(e.pointerId);document.body.classList.add('vsplit-dragging');
  const railR=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vs-rail'))||0;
  const move=ev=>{const w=innerWidth-railR;S.ratio=Math.max(25,Math.min(75,(ev.clientX-railR)/w*100));applyRatio();dockPos()};
  const up=()=>{document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);document.body.classList.remove('vsplit-dragging');ratio(S.ratio)};
  document.addEventListener('pointermove',move);document.addEventListener('pointerup',up);
 });
 document.addEventListener('keydown',e=>{const g=e.target.closest?.('.vsplit-gutter');if(!g)return;if(e.key==='ArrowLeft'){e.preventDefault();ratio(S.ratio-5)}if(e.key==='ArrowRight'){e.preventDefault();ratio(S.ratio+5)}});
 addEventListener('resize',()=>{if(!desktop()&&S.on){pane()?.remove();chrome()}else if(S.on)after();dockPos()});

 /* Integración con render(): tras cada pintado del panel activo se sincroniza el inactivo. */
 window.__vsplitAfter=after;
 /* El encabezado puede rehacerse fuera de render() (cambio de página, período): se recoloca el botón una vez por cuadro. */
 let raf=0;const app=document.getElementById('app');
 if(app)new MutationObserver(()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;if(desktop()&&!document.querySelector('#app .top-actions .vsplit-btn'))placeButton()})}).observe(app,{childList:true,subtree:true});
 window.__vsplit={state:S,enable,disable,swap,maximize,ratio,openAt,activate,applyWorkspace,sections:()=>SECTIONS.filter(([id])=>available(id)).map(x=>x[0])};
 if(document.readyState!=='loading')queueMicrotask(after);else document.addEventListener('DOMContentLoaded',after,{once:true});
})();
