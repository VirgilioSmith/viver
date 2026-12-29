/* Modo Black: negro verdadero. Mide píxeles reales de los márgenes (sin tarjetas) y busca controles claros residuales en todas las páginas. */
const {chromium}=require('playwright');const open=require('../harness');const assert=require('assert');
(async()=>{const b=await chromium.launch();process.env.THEME='black';process.env.TOUCH='1';
for(const w of [320,402,430]){const {p}=await open(b,w,874);
 const bg=await p.evaluate(()=>getComputedStyle(document.body).backgroundColor);assert.strictEqual(bg,'rgb(0, 0, 0)','body #000 '+bg);
 for(const g of ['overview','wallet','banks','mobilehub','mobilesearch','register','flow','patrimony','budget','categories','recurring','personal','settings']){
  await p.evaluate(x=>window.__T.go(x),g);await p.waitForTimeout(450);
  const light=await p.evaluate(()=>{const o=[];for(const e of document.querySelectorAll('#app *')){const r=e.getBoundingClientRect();if(r.width<28||r.height<28||r.top>innerHeight||r.bottom<0||r.width>=innerWidth-4)continue;if(e.closest('.v41-service-mark,.bank-photo-mark,img,svg'))continue;const s=getComputedStyle(e),m=s.backgroundColor.match(/rgba?\(([^)]+)\)/);if(!m)continue;const [R,G,B,A=1]=m[1].split(',').map(Number);if(A>.5&&(R+G+B)/3>150)o.push((e.className||e.tagName).toString().slice(0,30))}return o});
  assert.strictEqual(light.length,0,`${w} ${g}: controles claros en Black: ${light.join(', ')}`);
 }
 await p.close()}
/* Solo dos apariencias: Claro y Oscuro (negro real). Quien tenía el grafito retirado pasa a negro. */
for(const [w,h,t] of [[1440,900,''],[390,844,'1']]){process.env.THEME='dark';process.env.TOUCH=t;const {p}=await open(b,w,h);
 await p.evaluate(()=>window.__T.go('overview'));await p.waitForTimeout(500);
 const r=await p.evaluate(()=>{const s=getComputedStyle(document.body);return {bg:s.backgroundColor,img:s.backgroundImage}});
 assert.strictEqual(r.bg,'rgb(0, 0, 0)','Oscuro = negro real '+r.bg);assert.ok(!/gradient|url/.test(r.img),'sin brillos '+r.img);
 await p.context().close()}
{process.env.THEME='black';process.env.TOUCH='';const {p}=await open(b,1440,900);await p.evaluate(()=>window.__T.go('settings'));await p.waitForTimeout(500);
 await p.evaluate(()=>document.querySelector('[data-v242-section=appearance]')?.click());await p.waitForTimeout(500);
 const ids=await p.evaluate(()=>[...new Set([...document.querySelectorAll('[data-act=setTheme]')].map(x=>x.dataset.id))]);assert.deepStrictEqual(ids,['light','black'],'Ajustes ofrece solo Claro y Oscuro: '+ids);
 await p.context().close()}
/* Formularios de registro: fondo negro y opaco (incidente: salían blancos en Oscuro). */
{process.env.THEME='black';process.env.TOUCH='1';const {p}=await open(b,390,844);
 const bg=sel=>p.evaluate(s=>getComputedStyle(document.querySelector(s)).backgroundColor,sel);
 await p.locator('[data-act=newTransaction]:visible').first().click();await p.waitForTimeout(600);
 assert.strictEqual(await bg('#modal-root .v235-register-dialog'),'rgb(0, 0, 0)','hoja Registrar opaca');
 await p.locator('#modal-root [data-act=guidedFlow]').first().click();await p.waitForTimeout(900);
 assert.strictEqual(await bg('#modal-root .v749-screen'),'rgb(0, 0, 0)','formulario en negro');
 await p.context().close()}
/* Crear y editar: hoja negra y sin selectores claros (incidente: «Selecciona una institución» ilegible). */
{process.env.THEME='black';process.env.TOUCH='1';const {p}=await open(b,390,844);
 for(const [act,sel] of [['addAccount','.v1028-picker-btn'],['addPersonal','.v1100-instbtn']]){
  await p.evaluate(a=>{document.getElementById('modal-root').innerHTML='';const x=document.createElement('button');x.dataset.act=a;document.querySelector('#page').appendChild(x);x.click();x.remove()},act);await p.waitForTimeout(900);
  const [modal,pick]=await p.evaluate(s=>[getComputedStyle(document.querySelector('#modal-root .modal')).backgroundColor,(()=>{let e=document.querySelector('#modal-root '+s),c;do{c=getComputedStyle(e).backgroundColor;e=e.parentElement}while(e&&/, 0\)$/.test(c)&&c.startsWith('rgba'));return c})()],sel); // el fondo que se ve: el propio o, si es transparente, el de su tarjeta
  assert.strictEqual(modal,'rgb(0, 0, 0)',act+' hoja negra');assert.ok(pick.match(/\d+/g).slice(0,3).every(n=>+n<=24),act+' selector oscuro: '+pick)}
 await p.context().close()}
/* Confirmaciones de pago (incidentes: cajas claras ilegibles en tarjeta; resumen oculto al abonar préstamo en PC). */
{const go=async(p,pg,act,key)=>{await p.evaluate(([g,a,k])=>{window.__T.go(g);const x=document.createElement('button');x.dataset.act=a;x.dataset.id=window.__T.dbg()[k][0].id;document.querySelector('#page').appendChild(x);x.click();x.remove()},[pg,act,key]);await p.waitForTimeout(900)};
 const next=async(p,t)=>{await p.locator('#modal-root button:visible').filter({hasText:t}).last().click();await p.waitForTimeout(1000)};
 process.env.THEME='black';process.env.TOUCH='1';let {p}=await open(b,390,844);
 await go(p,'wallet','payCard','cards');await next(p,'Continuar');
 for(const s of ['.vop-summary-total','.vop-breakdown','button[data-vop-channel]:not([data-vop-channel=internet_banking])']){const bg=await p.evaluate(q=>getComputedStyle(document.querySelector('#modal-root '+q)).backgroundColor,s);const c=bg.match(/[\d.]+/g).map(Number);assert(c[0]<60||(c.length>3&&c[3]<0.2),s+' oscuro: '+bg)}
 await p.context().close();
 process.env.TOUCH='';({p}=await open(b,1280,800));
 await go(p,'loans','payLoan','loans');await next(p,'Siguiente');await next(p,'Siguiente');
 assert(await p.locator('#modal-root #v49PaymentBreakdown, #modal-root .f834-loan-breakdown').first().isVisible(),'resumen del pago visible antes de confirmar');
 await p.context().close()}
/* Claro: los desplegables no pueden dibujarse en modo oscuro (incidente: «Beneficios bancarios» ilegible). */
{process.env.THEME='light';process.env.TOUCH='1';const {p}=await open(b,390,844);
 const tap=async s=>{await p.locator(s).first().click();await p.waitForTimeout(800)};
 await p.evaluate(()=>{window.__T.go('wallet');const x=document.createElement('button');x.dataset.act='newTransaction';document.querySelector('#page').appendChild(x);x.click();x.remove()});await p.waitForTimeout(700);
 await tap('#modal-root [data-act=registrationGroup][data-id=other]');await tap('#modal-root [data-act=otherBenefitPicker]');await tap('.v789-picker-row:visible');await tap('button:visible:has-text("Usar")');
 const cs=await p.evaluate(()=>[...document.querySelectorAll('#modal-root select')].filter(e=>e.offsetWidth).map(e=>getComputedStyle(e).colorScheme));
 assert(cs.length&&cs.every(v=>v==='light'),'desplegables en claro: '+cs);await p.context().close()}
/* Oscuro: la lista de productos de Configuración no puede ser una caja clara (incidente: texto ilegible). */
{process.env.THEME='black';process.env.TOUCH='';const {p}=await open(b,1280,800);await p.evaluate(()=>window.__T.go('settings'));await p.waitForTimeout(800);
 const c=(await p.evaluate(()=>getComputedStyle(document.querySelector('.v726-linked-list')).backgroundColor)).match(/[\d.]+/g).map(Number);
 assert(c[0]<60||(c.length>3&&c[3]<0.2),'lista de productos oscura: '+c);await p.context().close()}
await b.close();console.log('negro-verdadero: OK')})().catch(e=>{console.error(e.message);process.exit(1)});
