/* Utilización crediticia (Evolución crediticia, solo Web móvil): recálculo independiente en centavos contra el modelo de la app,
   exclusión de saldos a favor, tasas históricas en «Todo», periodos y ausencia en PC. Chromium o WebKit (ARRANQUE_BROWSER). */
const assert=require('assert');const {chromium,webkit}=require('playwright');
process.env.EXTRA_T="um:(cur,per,card)=>vCrUtilModel(vCrModel(),cur,per,card)";
const open=require('../harness.js');
let n=0;const eq=(a,b,m)=>{assert.strictEqual(a,b,m+' · obtenido '+a+' esperado '+b);n++};const ok=(c,m)=>{assert.ok(c,m);n++};
const C=x=>Math.round(x*100);
(async()=>{
 const engine=process.env.ARRANQUE_BROWSER==='webkit'?webkit:chromium;const b=await engine.launch();
 process.env.TOUCH='1';const {p}=await open(b,390,844);const errs=[];p.on('pageerror',e=>errs.push(e.message));
 /* Escenario controlado: tarjeta A (RD$100,000) y B (US$2,000) con cargos, pagos y un pago de más (saldo a favor) */
 const sc=await p.evaluate(()=>{
  const T=window.__T,d=T.dbg(),bk=d.banks[0].id,td=T.fn.today(),y=td.slice(0,4);
  const mk=(id,o)=>({id,bankId:bk,name:id,cutDay:15,dueDay:5,limitDOP:0,limitUSD:0,openingDOP:0,openingUSD:0,opened:y+'-01-01',acquiredOn:y+'-01',network:'visa',tier:'classic',...o});
  d.cards=[mk('A',{limitDOP:100000}),mk('B',{limitUSD:2000})];d.creditEvents=[];d.creditPastCards=[];d.personalLoans=[];
  const tx=(id,type,cardId,cur,amount,date,snap)=>({id,type,cardId,currency:cur,amount,date,created:date+'T12:00:00Z',category:'Otros gastos',...(snap?{fxRateSnapshot:snap}:{})});
  d.transactions=[tx('a1','card_charge','A','DOP',20000,y+'-10-05'),tx('a2','card_payment','A','DOP',5000,y+'-11-10'),tx('a3','card_charge','A','DOP',3000,y+'-12-01'),
   tx('b1','card_charge','B','USD',500,y+'-10-20',58),tx('b2','card_payment','B','USD',200,y+'-11-15',59),tx('b3','card_payment','B','USD',600,y+'-12-05',60)].filter(t=>t.date<=td);
  T.inv();return {td,y};
 });
 /* Independiente: deuda por tarjeta/moneda (nunca negativa), límite fijo, tasa = última registrada hasta la fecha */
 const evA=[[sc.y+'-10-05',2000000],[sc.y+'-11-10',-500000],[sc.y+'-12-01',300000]];
 const evB=[[sc.y+'-10-20',50000],[sc.y+'-11-15',-20000],[sc.y+'-12-05',-60000]];
 const rates=[[sc.y+'-10-20',58],[sc.y+'-11-15',59],[sc.y+'-12-05',60]];
 const debt=(ev,d)=>Math.max(0,ev.filter(e=>e[0]<=d).reduce((t,e)=>t+e[1],0));
 const rate=d=>{let r=null;for(const x of rates)if(x[0]<=d)r=x[1];return r||rates[0][1]};
 const expect=(cur,d)=>{const dA=debt(evA,d),dB=debt(evB,d),r=rate(d);
  if(cur==='DOP')return 100*dA/C(100000);if(cur==='USD')return 100*dB/C(2000);
  return 100*(dA+dB*r)/(C(100000)+C(2000)*r)};
 const round2=v=>Math.round(v*100)/100;
 const dates90=(()=>{const out=[],b=new Date(sc.td+'T00:00:00Z');for(let i=89;i>=0;i--)out.push(new Date(b.getTime()-i*864e5).toISOString().slice(0,10));return out})();
 for(const cur of ['ALL','DOP','USD']){
  const U=await p.evaluate(([c,per])=>window.__T.um(c,per),[cur,'3m']);
  const exp=dates90.map(d=>round2(expect(cur,d)));
  eq(U.points.length,90,cur+' 3M: un punto por día (90)');
  eq(U.points.at(-1).pct,exp.at(-1),cur+' 3M: utilización de hoy (deuda ÷ límite, sin saldo a favor)');
  const k=U.points.findIndex(x=>x.date===sc.y+'-11-20');eq(U.points[k].pct,exp[dates90.indexOf(sc.y+'-11-20')],cur+' 3M: utilización el 20-nov');
  eq(U.avg,round2(exp.reduce((t,v)=>t+v,0)/exp.length),cur+' 3M: promedio de la serie mostrada (2 decimales)');
 }
 /* Valores exactos de referencia calculados a mano */
 const hoy=await p.evaluate(()=>window.__T.um('ALL','3m').points.at(-1).pct);eq(hoy,round2(18000*100/220000),'Todo hoy = 18,000 ÷ (100,000 + 2,000 × 60) = 8.18%');
 const dop=await p.evaluate(()=>window.__T.um('DOP','3m').points.at(-1).pct);eq(dop,18,'DOP hoy = 18,000 ÷ 100,000 = 18.00%');
 const usd=await p.evaluate(()=>window.__T.um('USD','3m').points.at(-1).pct);eq(usd,0,'USD hoy = 0.00% (el saldo a favor de US$300 no cuenta)');
 /* Periodos: 6M y 1A son mensuales (cierre de cada mes; el último punto es hoy); Histórico desde el primer registro */
 const m6=await p.evaluate(()=>window.__T.um('ALL','6m'));eq(m6.points.length,6,'6M: 6 puntos mensuales');eq(m6.points.at(-1).date,sc.td,'6M: el último punto es hoy');
 const m12=await p.evaluate(()=>window.__T.um('ALL','1y'));eq(m12.points.length,12,'1A: 12 puntos mensuales');
 const all=await p.evaluate(()=>window.__T.um('ALL','all'));ok(all.first&&all.first.startsWith(sc.y+'-01'),'Histórico: empieza en el primer registro ('+all.first+')');
 eq(all.points.length,Number(sc.td.slice(5,7)),'Histórico: un punto por mes desde el primer registro');
 /* Interfaz móvil */
 await p.evaluate(()=>window.__T.go('wallet'));await p.waitForTimeout(900);
 const ui=()=>p.evaluate(()=>({avg:(document.querySelector('.vcr-util-avg span')?.textContent.match(/Promedio ([\d.]+%)/)||[])[1],now:document.querySelector('.vcr-util-avg strong')?.textContent,y:Math.round(document.querySelector('.vcr-util').getBoundingClientRect().top),cur:document.querySelector('.vcr-util-cur .is-on')?.textContent,per:document.querySelector('.vcr-util-per .is-on')?.textContent,over:document.documentElement.scrollWidth>innerWidth+1,first:document.querySelector('.vcr-util')?.nextElementSibling?.className.includes('vcr-entry')}));
 let s=await ui();eq(s.cur,'Todo','Seleccionado por defecto: Todo');eq(s.per,'3M','Período por defecto: 3M');ok(!s.over,'Sin desbordamiento horizontal');ok(s.first,'Utilización crediticia va en Wallet, justo antes de Evolución crediticia');
 await p.locator('.vcr-util [data-act="credUtilCur"][data-id="DOP"]').click();await p.waitForTimeout(300);await p.evaluate(()=>{document.querySelector('.vcr-util').parentElement.dataset.marca='1'});const y0=(await ui()).y;await p.locator('.vcr-util [data-act="credUtilCur"][data-id="USD"]').click();await p.waitForTimeout(300);const sy=await ui();ok(await p.evaluate(()=>document.querySelector('.vcr-util').parentElement.dataset.marca==='1'),'Solo se redibuja el panel, no toda la página');ok(Math.abs(sy.y-y0)<=2,'Al cambiar de moneda la pantalla no salta (panel en la misma posición): '+y0+' → '+sy.y);await p.locator('.vcr-util [data-act="credUtilCur"][data-id="DOP"]').click();await p.waitForTimeout(300);s=await ui();const mm=await p.evaluate(()=>{const u=window.__T.um('DOP','3m');return {avg:u.avg,now:u.points.at(-1).pct}});eq(s.avg,mm.avg.toFixed(2)+'%','El promedio mostrado cambia con la moneda (DOP)');eq(s.now,mm.now.toFixed(2)+'%','La utilización actual mostrada es el último punto de la serie (DOP)');
 await p.locator('.vcr-util [data-act="credUtilPer"][data-id="6m"]').click();await p.waitForTimeout(300);s=await ui();eq(s.per,'6M','Selector de período 6M');
 ok(await p.locator('.vcr-util-plot path.vcr-line').count()===1,'Gráfico lineal con una serie');
 ok(await p.locator('.vcr-util .vcr-util-plot circle,.vcr-util .vcr-legend').count()===0,'Sin leyendas ni indicadores adicionales');
 /* Tooltip: mouse y toque */
 await p.locator('.vcr-util-plot').scrollIntoViewIfNeeded();const bx=await p.locator('.vcr-util-plot').boundingBox();
 await p.mouse.move(bx.x+bx.width*0.6,bx.y+bx.height*0.5);await p.waitForTimeout(200);
 const tt=await p.evaluate(()=>{const t=document.querySelector('.vcr-util-tip');return {hidden:t.hidden,txt:t.textContent}});
 ok(!tt.hidden&&/\d+\.\d{2}%$/.test(tt.txt),'Tooltip visible al pasar el mouse: '+tt.txt);
 const dd=await p.evaluate(()=>JSON.parse(document.querySelector('.vcr-util-plot').dataset.tip));ok(dd.length>1&&tt.txt.endsWith(dd.find(q=>tt.txt.includes(q[1].toFixed(2)+'%'))?.[1].toFixed(2)+'%'),'El valor del tooltip es el de un punto real del gráfico');
 await p.mouse.move(5,5);await p.mouse.down();await p.mouse.up();await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.querySelector('.vcr-util-tip').hidden),'El tooltip se oculta al salir');
 /* Por tarjeta */
 await p.locator('.v68-wallet-gallery [data-act="v68WalletSelect"]:not([data-id="__vive_wallet_credit_global__"])').nth(0).click();await p.waitForTimeout(500);
 const cid=await p.evaluate(()=>document.querySelector('.vcr-util')?.dataset.utilCard);ok(!!cid,'En cada tarjeta aparece su propia Utilización crediticia');
 s=await ui();eq(s.avg,(await p.evaluate(c=>window.__T.um('DOP','6m',c).avg,cid)).toFixed(2)+'%','Promedio por tarjeta = recálculo del modelo');
 eq(await p.locator('.vcr-entry').count(),0,'Evolución crediticia no aparece en la vista de tarjeta');
 ok(!(await ui()).over,'Sin desbordamiento horizontal por tarjeta');
 /* PC: no aparece */
 await p.close();
 delete process.env.TOUCH;const pc=await open(b,1440,900);
 await pc.p.evaluate(()=>window.__T.go('wallet'));await pc.p.waitForTimeout(900);eq(await pc.p.locator('.vcr-util').count(),0,'Web PC intacta: sin Utilización crediticia');
 ok(errs.length===0,'Sin errores JS: '+errs.join('|'));
 await b.close();console.log('OK utilizacion-crediticia ('+(process.env.ARRANQUE_BROWSER||'chromium')+') — '+n+' comprobaciones');
})().catch(e=>{console.error(e);process.exit(1)});
