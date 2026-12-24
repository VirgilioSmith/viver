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
/* Black puro vs Oscuro: Black = #000 sin brillos; Oscuro = grafito (no negro) y se elige desde Ajustes */
for(const [th,w,h,t] of [['black',1440,900,''],['dark',1440,900,''],['black',390,844,'1'],['dark',390,844,'1']]){process.env.THEME=th;process.env.TOUCH=t;const {p}=await open(b,w,h);
 await p.evaluate(()=>window.__T.go('overview'));await p.waitForTimeout(500);
 const r=await p.evaluate(()=>{const s=getComputedStyle(document.body);return {cls:document.body.classList.contains('theme-oscuro'),bg:s.backgroundColor,img:s.backgroundImage}});
 if(th==='black'){assert.strictEqual(r.cls,false);assert.strictEqual(r.bg,'rgb(0, 0, 0)');assert.ok(!/gradient|url/.test(r.img),'Black puro: sin brillos ni grieta '+r.img)}
 else{assert.strictEqual(r.cls,true);assert.notStrictEqual(r.bg,'rgb(0, 0, 0)','Oscuro no debe ser negro puro');const [R,G,B]=r.bg.match(/\d+/g).map(Number);assert.ok(R<60&&G<60&&B<70,'Oscuro sigue siendo oscuro '+r.bg)}
 await p.context().close()}
{process.env.THEME='black';process.env.TOUCH='';const {p}=await open(b,1440,900);await p.evaluate(()=>window.__T.go('settings'));await p.waitForTimeout(500);
 await p.evaluate(()=>document.querySelector('[data-v242-section=appearance]')?.click());await p.waitForTimeout(500);
 const ids=await p.evaluate(()=>[...document.querySelectorAll('[data-act=setTheme]')].map(x=>x.dataset.id));assert.ok(['light','black','dark'].every(x=>ids.includes(x)),'Ajustes ofrece Claro, Black y Oscuro: '+ids);
 await p.evaluate(()=>document.querySelector('[data-act=setTheme][data-id=dark]').click());await p.waitForTimeout(400);
 assert.ok(await p.evaluate(()=>document.body.classList.contains('theme-oscuro')),'elegir Oscuro aplica theme-oscuro');
 await p.evaluate(()=>document.querySelector('[data-act=setTheme][data-id=black]').click());await p.waitForTimeout(400);
 assert.ok(await p.evaluate(()=>!document.body.classList.contains('theme-oscuro')&&document.body.classList.contains('theme-black')),'volver a Black quita theme-oscuro');
 await p.context().close()}
await b.close();console.log('negro-verdadero: OK')})().catch(e=>{console.error(e.message);process.exit(1)});
