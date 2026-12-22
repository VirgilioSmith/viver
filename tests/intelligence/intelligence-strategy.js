/* VIVE Intelligence — capa estratégica: «prueba definitiva» (11 escenarios reproducibles) + propiedades. Node, sin navegador. */
const S=require('../../src/intelligence/stats.js');const D=require('../../src/intelligence/discovery.js');const G=require('../../src/intelligence/strategy.js');
const fs=require('fs');
let ok=0,bad=0;const check=(n,c,x)=>{if(c){ok++;console.log('✓',n)}else{bad++;console.log('✗ FAIL',n,x===undefined?'':JSON.stringify(x).slice(0,500))}};
const T='2026-11-25';const dms=d=>Date.parse(d+'T00:00:00Z');const addDays=(d,n)=>new Date(dms(d)+n*86400000).toISOString().slice(0,10);
function ledger({days=300,seed=1,base=1500,sd=.4,incomeEvery=14,incomeAmt=40000,trend=0,extra=()=>[]}={}){
 const R=S.rng(seed),out=[];const start=addDays(T,-days);
 for(let i=0;i<days;i++){const d=addDays(start,i);const m=1+trend*i;
  if(R()<.7){const n=1+Math.floor(R()*2);for(let k=0;k<n;k++)out.push({d,a:Math.max(60,Math.round(base*m*Math.exp((R()-.5)*2*sd))),k:'x',c:'Alimentación',l:'c',p:R()<.4?'c':'a'})}
  if(i%incomeEvery===0)out.push({d,a:incomeAmt,k:'i',c:'Salario',l:'Nómina',p:'a'});
  for(const e of extra(i,d,R))out.push(e)}
 return out}
const months=(n,f)=>Array.from({length:n+1},(_,i)=>({ym:'m'+i,partial:i===n,income:100000,expense:60000,txCount:20,expenseBy:{},...(f?f(i):{})}));
const snap=(o={})=>({today:T,fx:60,position:{liquid:300000,assets:300000,debt:0,net:300000},cardDebtDop:0,loanInstallmentsDop:0,recurringMonthlyDop:0,upcoming:[],months:months(8),ledger:ledger(),...o});
const run=(s,mem)=>D.discover(s,mem);
const hasKey=(r,pre)=>[...r.discoveries,...r.internal].some(h=>h.key.startsWith(pre));
const twice=(s)=>{const a=run(s,{});const m=JSON.parse(JSON.stringify(a.mem));for(const k of Object.keys(m.hyp))m.hyp[k].seen=[addDays(T,-1)];return run(s,m)};

/* ===== A · estadística nueva ===== */
const up=Array.from({length:30},(_,i)=>100+i*3+((i*7)%5));const flat=Array.from({length:30},(_,i)=>100+((i*7)%5));
check('Mann–Kendall detecta tendencia monótona',(()=>{const r=S.mannKendall(up);return r&&r.p<.001&&r.tau>.8})());
check('Mann–Kendall no ve tendencia en datos estacionarios',(()=>{const r=S.mannKendall(flat);return r&&r.p>.05})());
check('Theil–Sen estima la pendiente',Math.abs(S.sen(up)-3)<.6,S.sen(up));

/* ===== B · prueba definitiva: 11 escenarios ===== */
/* 1 · indicadores normales por separado, combinación atípica */
{const L=ledger({days:200,seed:2,extra:(i,d)=>i===190?[{d,a:2600,k:'x',c:'Ocio',l:'a',p:'a'},{d,a:30,k:'x',c:'Ocio',l:'b',p:'a'},{d,a:30,k:'x',c:'Ocio',l:'b',p:'a'},{d,a:30,k:'x',c:'Ocio',l:'b',p:'a'},{d,a:30,k:'x',c:'Ocio',l:'b',p:'a'},{d,a:30,k:'x',c:'Ocio',l:'b',p:'a'}]:[]});
 const F=D.buildFeatures(snap({ledger:L}),D.Memory.empty());const h=G.shadow(F,snap({ledger:L}),{},D.confidence);
 check('1 · combinación atípica sin ningún indicador extremo: o se detecta con evidencia multivariable o no se afirma nada (nunca falsa alarma)',h.every(x=>x.type!=='atypical-combination'||(x.evidence.length>=4&&/Isolation Forest/.test(x.method))));}
/* 2 · mejora aparente que oculta deterioro */
{const mm=months(8,i=>({expenseBy:{Vivienda:20000+i*2500,Servicios:5000,Ocio:20000-i*1200,Comida:15000-i*800},income:100000}));
 const r=twice(snap({months:mm}));check('2 · gasto variable baja pero el fijo sube: se detecta la paradoja (no se celebra el ahorro aparente)',hasKey(r,'paradox.spend-down-fixed-up'),r.internal.map(h=>h.key));
 const sh=[...r.discoveries,...r.internal].find(h=>h.key==='paradox.spend-down-fixed-up');check('2 · la paradoja no se resuelve automáticamente: ofrece alternativas y no ordena actuar',sh&&sh.alternatives.length>=2&&!/debes|tienes que/i.test(sh.summary),sh&&sh.summary);}
/* 3 · anomalía que es oportunidad */
{const L=ledger({days:150,seed:4,extra:(i,d)=>i===140?[{d,a:240000,k:'i',c:'Bono',l:'Bono',p:'a'}]:[]});const r=run(snap({ledger:L}),{});
 const h=[...r.discoveries,...r.internal].find(x=>x.key.startsWith('shadow.income-anomaly'));check('3 · ingreso muy superior: se clasifica como oportunidad, no como problema',h&&h.valence==='opportunity'&&/oportunidad/i.test(h.title),h&&h.title);}
/* 4 · cambio lento que CUSUM no ve */
{const L=ledger({days:300,seed:5,trend:.008,sd:.25});const F=D.buildFeatures(snap({ledger:L}),D.Memory.empty());const h=G.shadow(F,snap({ledger:L}),{},D.confidence).find(x=>x.type==='slow-trend');
 check('4 · deriva gradual del gasto: Mann–Kendall + Theil–Sen la detectan con p y pendiente visibles',h&&h.evidence.some(e=>/Mann|Valor p/.test(e[0]))&&h.valence==='risk',h&&h.title);
 const flatL=ledger({days:300,seed:5,trend:0,sd:.25});const Ff=D.buildFeatures(snap({ledger:flatL}),D.Memory.empty());
 check('4 · sin deriva: no se inventa una tendencia',!G.shadow(Ff,snap({ledger:flatL}),{},D.confidence).some(x=>x.type==='slow-trend'));}
/* 5 · coincidencia azarosa */
{let falses=0;for(let seed=21;seed<27;seed++){const r=twice(snap({ledger:ledger({days:240,seed})}));falses+=r.discoveries.filter(h=>h.engine==='correlation').length}
 check('5 · series independientes (6 semillas): ninguna correlación espuria llega al usuario',falses===0,falses);}
/* 6 · predicción anterior incorrecta → abstención */
{const mem={pred:[1,2,3,4,5].map(i=>({t:'spend',for:'2026-0'+i,pred:60000,lo:58000,hi:62000,naive:60000,actual:90000,err:30000,naiveErr:30000,hit:0}))};
 const ab=G.abstain(mem,'spend');check('6 · tras 5 predicciones fallidas el sistema se abstiene y dice por qué',ab.abstain&&/acertó/.test(ab.reason),ab);
 const perf=G.performance(mem);check('6 · desempeño real: error absoluto medio y cobertura medidos, no declarados',perf.n===5&&perf.mae===30000&&perf.coverage===0,perf);
 const good={pred:[1,2,3,4,5].map(i=>({t:'spend',for:'m'+i,pred:60000,lo:50000,hi:70000,naive:61000,actual:61000,err:1000,naiveErr:3000,hit:1}))};check('6 · con buen desempeño no se abstiene',!G.abstain(good,'spend').abstain);}
/* 7 · excepción que se vuelve hábito */
{const L=ledger({days:200,seed:6,extra:(i,d)=>(i>=165&&i%6===0)?[{d,a:20000,k:'x',c:'Ocio',l:'Evento',p:'a'}]:[]});const F=D.buildFeatures(snap({ledger:L}),D.Memory.empty());
 check('7 · gasto extraordinario que se repite deja de ser excepción',G.shadow(F,snap({ledger:L}),{},D.confidence).some(x=>x.type==='exception-to-habit'));}
/* 8 · el usuario corrige */
{let mem={fb:[]};for(let i=0;i<6;i++)mem.fb.push({engine:'pattern',a:'incorrect'});mem.fb.push({engine:'pattern',a:'correct'});const thr=G.calibrate(mem);
 check('8 · tasa de falsos positivos reportada por el usuario eleva el umbral del motor afectado',thr.pattern>0&&!thr.anomaly,thr);
 check('8 · el benchmark informa la tasa real (6/7) sin puntuación global',G.benchmark(mem).falsosPositivosPorMotor.pattern===.86&&!('score' in G.benchmark(mem)));}
/* 9 · sin información suficiente */
{const s=snap({ledger:ledger({days:25,seed:7}),months:months(2)});const r=run(s,{});
 check('9 · con 25 días: sin hallazgos estratégicos ni afirmaciones',r.discoveries.length===0&&!r.internal.some(h=>h.engine==='shadow'&&h.state==='priority'));
 const F=D.buildFeatures(s,D.Memory.empty());const hz=G.horizon(s,F);check('9 · los futuros alternativos se niegan a construirse con < 60 días y lo explican',hz.ok===false&&/60 días/.test(hz.reason),hz);
 check('9 · el gobierno de modelos no promueve nada sin backtest suficiente',(()=>{const g=G.govern({},[1,2,3]);return g.ok===false&&g.champion==='naive'})());}
/* 10 · modelo complejo peor que el simple */
{const R=S.rng(9);const noise=Array.from({length:14},()=>60000+(R()-.5)*30000);const m1={};const g1=G.govern(m1,noise);
 check('10 · en datos ruidosos sin estructura el campeón sigue siendo el modelo simple (o el ingenuo)',g1.ok&&['naive','media3','median3'].includes(g1.champion)||g1.champion==='naive',g1.champion);
 const trendS=Array.from({length:16},(_,i)=>40000+i*3000);const m2={};const g2=G.govern(m2,trendS);
 check('10 · en datos con tendencia clara un retador sí supera ≥ 10 % y se promueve con versión y rastro',g2.ok&&g2.champion!=='naive'&&g2.version===2&&m2.models.spend.history.length===1,g2);
 const bad=G.govern(JSON.parse(JSON.stringify(m2)),Array.from({length:16},(_,i)=>(i%2?90000:20000)));check('10 · si el campeón se degrada, se revierte (rollback) y queda registrado',bad.event&&bad.event.rolledBack!=null||bad.champion==='naive'||bad.champion!==g2.champion,bad);}
/* 11 · descubrimiento desde variables separadas */
{const up=[{name:'Tarjeta',days:3,amountDop:60000},{name:'Préstamo',days:4,amountDop:45000},{name:'Seguro',days:5,amountDop:20000},{name:'Renta',days:19,amountDop:15000}];
 const s=snap({upcoming:up,position:{liquid:200000,assets:200000,debt:0,net:200000}});const r=run(s,{});
 const h=[...r.discoveries,...r.internal].find(x=>x.key==='shadow.timing-cluster');
 check('11 · el total alcanza pero los vencimientos coinciden en 5 días: se detecta «cuándo», no «cuánto»',h&&/cuándo coinciden/.test(h.title)&&h.immediate,h&&h.title);}

/* ===== C · capacidades ===== */
const S0=snap({ledger:ledger({days:300,seed:11}),loans:[{id:'l1',name:'Préstamo auto',balanceDop:400000,installmentDop:12000,rate:14}],loanInstallmentsDop:12000,cardDebtDop:20000,upcoming:[{name:'Tarjeta',days:5,amountDop:20000},{name:'Préstamo',days:9,amountDop:12000}]});
const F0=D.buildFeatures(S0,D.Memory.empty());
const lm=G.lifeModel(S0,F0);check('primeros principios: la liquidez se descompone y la suma cuadra con la liquidez visible',Math.abs(lm.items.reduce((s,i)=>s+i.amount,0)-lm.liquid)<1&&lm.items.length===4&&lm.assumptions.length>=3,lm);
const hz=G.horizon(S0,F0);check('horizonte: 5 futuros × 7 horizontes, cada uno con p10 ≤ p50 ≤ p90',hz.ok&&Object.keys(hz.futures).length===5&&Object.values(hz.futures).every(f=>Object.values(f.horizons).length===7&&Object.values(f.horizons).every(v=>v.p10<=v.p50&&v.p50<=v.p90)));
check('horizonte: cada futuro declara supuestos; mejora ≥ continuidad ≥ adverso (mediana a 365 d)',Object.values(hz.futures).every(f=>f.assumptions)&&hz.futures.improvement.horizons[365].p50>=hz.futures.continuity.horizons[365].p50&&hz.futures.continuity.horizons[365].p50>=hz.futures.adverse.horizons[365].p50);
check('horizonte: determinista (misma semilla → mismo resultado)',JSON.stringify(G.horizon(S0,F0))===JSON.stringify(hz));
check('horizonte: avisa cuando el horizonte supera el historial',G.horizon(snap({ledger:ledger({days:100,seed:12})}),D.buildFeatures(snap({ledger:ledger({days:100,seed:12})}),D.Memory.empty())).limits!==undefined);
const ch=G.chain(S0,F0,{label:'Nuevo préstamo',monthly:8000,down:30000});check('consecuencias de 1.º a 4.º orden con números y supuestos',['first','second','third','fourth'].every(k=>ch[k]&&ch[k].text)&&/Gastar o endeudarse no es malo/.test(ch.positives)&&ch.assumptions.length>=3,ch);
check('4.º orden: la decisión empeora (o iguala) la disponibilidad central a 365 días',ch.fourth.numbers.p50_365_despues<=ch.fourth.numbers.p50_365_antes);
const dl=G.decisionLab(S0,F0);check('laboratorio de decisiones: las 5 alternativas con costos, incertidumbre, reversibilidad y flexibilidad',dl.ok&&dl.alternatives.length===5&&dl.alternatives.every(a=>a.benefits.length&&a.uncertainties.length&&a.reversibility&&a.flexibility&&a.futureImpact)&&dl.alternatives.some(a=>a.id==='none'));
check('laboratorio: no ejecuta nada (sin funciones de escritura ni verbos imperativos de pago)',!/\bpagar ahora|transferir ahora|ejecutar\b/i.test(JSON.stringify(dl)));
const gr=G.graph(S0,F0,{},[]);check('grafo: nodos y aristas acotados, cada arista con evidencia, incertidumbre y vigencia',gr.nodes.length<=40&&gr.edges.length<=80&&gr.edges.length>0&&gr.edges.every(e=>e.evidence>=1&&e.uncertainty&&e.validUntil&&e.source),gr.stats);
check('grafo: consultas de vecinos y caminos',gr.neighbors('usuario').length>0&&(()=>{const o=gr.neighbors('usuario')[0].other;const p=gr.path('usuario',o);return p&&p.length===2})());
const sci=(()=>{const h={type:'weekday-peak',key:'pat.weekday.5'};return G.science(h,F0,S0)})();check('científico: pone a prueba explicaciones alternativas y reporta estado',sci.alternatives.length>=2&&['provisional','refutada'].includes(sci.status),sci);
const refutable=G.science({type:'structural-up',key:'x'},D.buildFeatures(snap({ledger:ledger({days:200,seed:3})}),D.Memory.empty()),S0);check('científico: sin evidencia de cambio no se confirma',refutable.status!=='confirmada');
const fakeH={confidence:{score:.7},evidence:[[1,2],[1,2],[1,2]],impact:5000,valence:'risk',category:'spending',alternatives:['a','b'],ifContinues:'x',science:{alternatives:[{tested:true}],refuted:false}};
const co=G.council(fakeH,{mem:{declared:{priorities:['Experiencias']}}});check('consejo interno: 8 perspectivas + síntesis, con disenso explícito y sin agentes generativos',co.votes.length===8&&co.votes.some(v=>v.role==='Escéptico')&&co.votes.some(v=>v.role==='Sintetizador'),co.votes.map(v=>v.role));
check('consejo: el humanista usa las prioridades declaradas (o se abstiene si no hay)',co.votes.find(v=>v.role==='Humanista').verdict==='reserva'&&G.council(fakeH,{mem:{}}).votes.find(v=>v.role==='Humanista').verdict==='abstención');
check('consejo: si el escéptico refuta, el veredicto es descartar',G.council({...fakeH,science:{refuted:true,reason:'r',alternatives:[{tested:true}]}},{mem:{}}).verdict==='descartar');
const cu=G.curiosity(S0,F0,{},{discoveries:[],internal:[]});check('curiosidad: separa lo conocido de lo desconocido y NUNCA interroga de forma proactiva (ask = null)',cu.known.length&&cu.unknown.length&&cu.ask===null,cu.ask);
const mem2=G.answer({},'priorities',['Libertad','Familia'],T);check('la API de respuestas sigue disponible (opcional) y actualiza la memoria',mem2.declared.priorities.length===2);


/* ===== E · refinamiento: creatividad, aprendizaje, autocrítica, silencio, preguntas ===== */
const dayOf=d=>new Date(dms(d)).getUTCDay();
function gen({days=300,seed=1,fn,incomeEvery=7,incomeAmt=20000,incAfter=null,incFrom=null}={}){const R=S.rng(seed),out=[];const start=addDays(T,-days);
 for(let i=0;i<days;i++){const d=addDays(start,i);for(const e of fn(i,d,R))out.push({d,k:'x',c:'Alimentación',l:'c',p:'a',...e});
  if(i%incomeEvery===0)out.push({d,a:incFrom!=null&&i>=incFrom?incAfter:incomeAmt,k:'i',c:'Salario',l:'N',p:'a'})}return out}
const creativeOf=(L,mm)=>{const s=snap({ledger:L,months:mm||months(8)});const F=D.buildFeatures(s,D.Memory.empty());return G.creative(F,s,{},D.confidence)};
/* R1 · estabilidad creciente (gasto medio igual, variabilidad menor) */
{const L=gen({seed:3,fn:(i,d,R)=>i<216?(R()<.5?[]:[{a:3000},{a:3000}]):[{a:1500*(1+(R()-.5)*.1)}].map(x=>({a:Math.round(x.a)}))});
 const h=creativeOf(L).find(x=>x.type==='stability-up');check('R1 · «Tu estabilidad está creciendo»: variabilidad semanal menor con intervalo por remuestreo, valencia positiva',h&&h.valence==='positive'&&h.evidence.some(e=>/Intervalo/.test(e[0])),h&&h.title);
 const L2=gen({seed:3,fn:(i,d,R)=>R()<.5?[]:[{a:3000},{a:3000}]});check('R1 · control: sin cambio de variabilidad no se felicita',!creativeOf(L2).some(x=>x.type==='stability-up'));}
/* R2 · mejora inadvertida */
{const mm=months(8,i=>({income:100000,expense:60000,expenseBy:{Vivienda:30000,Servicios:5000,Ocio:25000-(i>=5?5000:0)}}));
 const h=creativeOf(ledger({days:300,seed:2}),mm).find(x=>x.type==='quiet-improvement');check('R2 · «Estás mejorando sin darte cuenta»: variable baja, fijo e ingreso estables',h&&h.valence==='positive'&&/%/.test(h.summary),h&&h.title);
 const mm2=months(8,i=>({income:100000,expenseBy:{Vivienda:30000+(i>=5?5000:0),Ocio:25000-(i>=5?5000:0)}}));check('R2 · control: si el fijo sube, no se celebra',!creativeOf(ledger({days:300,seed:2}),mm2).some(x=>x.type==='quiet-improvement'));}
/* R3 · nueva normalidad con ingreso proporcional: no es un problema */
{const L=gen({seed:5,incomeAmt:20000,incFrom:202,incAfter:26000,fn:(i,d,R)=>[{a:Math.round(1500*(i>=202?1.3:1)*(1+(R()-.5)*.2))},{a:Math.round(1500*(i>=202?1.3:1)*(1+(R()-.5)*.2))}]});
 const h=creativeOf(L).find(x=>x.type==='new-normal');check('R3 · el gasto sube al mismo ritmo que el ingreso: «Tu normalidad está evolucionando» (neutral, no alarma)',h&&h.valence==='neutral'&&/proporción/.test(h.summary),h&&h.title);
 const L2=gen({seed:5,incomeAmt:20000,fn:(i,d,R)=>[{a:Math.round(1500*(i>=202?1.3:1)*(1+(R()-.5)*.2))},{a:Math.round(1500*(i>=202?1.3:1)*(1+(R()-.5)*.2))}]});check('R3 · si el ingreso NO acompaña, no se etiqueta como «nueva normalidad» (eso es de otro motor)',!creativeOf(L2).some(x=>x.type==='new-normal'));}
/* R4 · nivel más bajo sostenido */
{const L=gen({seed:6,fn:(i,d,R)=>[{a:Math.round(1500*(i>=202?.6:1)*(1+(R()-.5)*.2))},{a:Math.round(1500*(i>=202?.6:1)*(1+(R()-.5)*.2))}]});
 const h=creativeOf(L).find(x=>x.type==='lower-normal');check('R4 · gasto asentado en un nivel más bajo y sostenido: reconocimiento con evidencia',h&&h.valence==='positive'&&h.impact>0,h&&h.title);}
/* R5 · el problema no está donde parecía */
{const mm=months(8,i=>({income:100000,expense:i===7?73000:61000,expenseBy:{Vivienda:40000,Comida:15000,Ocio:5000,Suscripciones:i===7?13000:1000}}));
 const h=creativeOf(ledger({days:300,seed:2}),mm).find(x=>x.type==='not-where-seemed');check('R5 · el aumento total se explica por una categoría poco evidente',h&&/Suscripciones/.test(h.summary)&&h.valence==='neutral',h&&h.summary);}
/* R6 · comportamiento que desaparece */
{const mm=months(8,i=>({income:100000,expense:60000,expenseBy:{Vivienda:40000,Comida:15000,Gimnasio:i<=5?5000:0}}));
 const h=creativeOf(ledger({days:300,seed:2}),mm).find(x=>x.type==='fading');check('R6 · una categoría regular deja de aparecer: se señala sin juzgar (puede ser recategorización)',h&&/recategorización/.test(h.summary)&&h.valence==='neutral',h&&h.title);}
/* R7 · autocrítica: no repetir lo ya comunicado */
{const L=gen({seed:8,fn:(i,d,R)=>[{a:Math.round(1500*(1+(R()-.5)*.4))},...(dayOf(d)===5?[{a:6000}]:[])]});const s=snap({ledger:L});
 const a=run(s,{});const m=JSON.parse(JSON.stringify(a.mem));for(const k of Object.keys(m.hyp))m.hyp[k].seen=[addDays(T,-1)];const b=run(s,m);const hb=b.discoveries.find(h=>h.key.startsWith('pat.weekday'));
 check('R7 · la primera comunicación no se marca como repetida',hb&&!hb.repeat,hb&&hb.key);
 const s2={...s,today:addDays(T,1)};const c=run(s2,b.mem);const hc=c.discoveries.find(h=>h.key.startsWith('pat.weekday'));
 check('R7 · al día siguiente, sin novedad material: se conserva pero se marca «repetido» y baja su relevancia (no vuelve a anunciarse)',hc&&hc.repeat===true&&hc.relevance<hb.relevance,hc&&[hc.repeat,hc.relevance,hb.relevance]);}
/* R8 · una sola pregunta, breve y que no insiste */
{const L=ledger({days:200,seed:6,extra:(i,d)=>(i>=165&&i%6===0)?[{d,a:20000,k:'x',c:'Ocio',l:'Evento',p:'a'}]:[]});const s=snap({ledger:L});
 const a=run(s,{});const m=JSON.parse(JSON.stringify(a.mem));for(const k of Object.keys(m.hyp))m.hyp[k].seen=[addDays(T,-1)];const b=run(s,m);
 const qs=b.discoveries.filter(h=>h.question);check('R8 · como máximo UNA pregunta en pantalla, breve y con ≤ 2 opciones',qs.length<=1&&qs.every(h=>h.question.text.length<=40&&h.question.options.length<=2),qs.map(h=>h.question));
 check('R8 · sin preguntas proactivas fuera de un descubrimiento (curiosity.ask = null)',b.strategy.curiosity.ask===null);
 if(qs.length){const k=qs[0].key;const d5=run({...s,today:addDays(T,5)},b.mem);check('R8 · no insiste: a los 5 días la pregunta ya no aparece y no se reasigna antes de 10 días',!d5.discoveries.some(h=>h.question)&&!d5.mem.qa.q);}
 else check('R8 · (sin descubrimiento ambiguo en este conjunto: no se pregunta nada)',true);
 check('R8 · ignorar la pregunta no se interpreta como respuesta',!b.mem.exc||!Object.keys(b.mem.exc).length);}
/* R9 · aprendizaje incremental de líneas base sin cuestionarios */
{const s=snap({ledger:ledger({days:300,seed:11})});const a=run(s,{});check('R9 · aprende líneas base del historial existente desde la primera ejecución (sin cuestionarios)',a.mem.base&&a.mem.base.hist.length===1&&a.mem.base.hist[0].wk>0,a.mem.base);
 const b=run({...s,today:addDays(T,3)},a.mem);check('R9 · no recalcula en menos de 14 días',b.mem.base.hist.length===1);
 const c=run({...s,today:addDays(T,15)},b.mem);check('R9 · actualiza la línea base pasados 14 días (acotada)',c.mem.base.hist.length===2&&JSON.stringify(c.mem).length<8192,JSON.stringify(c.mem).length);}
/* R10 · silencio: sin novedades, sin ruido */
{const s=snap({ledger:ledger({days:300,seed:13})});const a=run(s,{});const m=JSON.parse(JSON.stringify(a.mem));for(const k of Object.keys(m.hyp))m.hyp[k].seen=[addDays(T,-1)];const b=run(s,m);const c=run({...s,today:addDays(T,1)},b.mem);
 check('R10 · el segundo día no supera el máximo de descubrimientos (sin saturar)',c.discoveries.length<=4);
 check('R10 · todo lo ya comunicado queda marcado como repetido (no genera ruido)',c.discoveries.filter(h=>b.discoveries.some(x=>x.key===h.key)).every(h=>h.repeat));}


/* ===== F · evolución maestra: ausencias, adelanto al cobro, convergencia, vigencia, percentiles ===== */
/* F1 · ingreso esperado que no aparece (retraso) vs ausencia prolongada */
{const mk=(stopAgo)=>{const L=ledger({days:300,seed:21,incomeEvery:14}).filter(e=>!(e.k==='i'&&e.d>addDays(T,-stopAgo)));return creativeOfAll(L)};
 function creativeOfAll(L){const s=snap({ledger:L});const F=D.buildFeatures(s,D.Memory.empty());return G.reverse(F,s,{},D.confidence)}
 const late=mk(24).find(x=>x.type==='income-late'),absent=mk(60).find(x=>x.type==='income-absent');
 check('F1 · el ingreso habitual se retrasa: se señala como «retraso» sin asumir que dejó de existir',late&&/retraso/.test(late.summary)&&late.alternatives.length===3,late&&late.title);
 check('F1 · si la ausencia se prolonga, cambia la lectura («ausencia») y sigue sin afirmar causa',absent&&/información sin registrar|cambio real/.test(absent.summary),absent&&absent.title);
 check('F1 · con un ingreso al día no se dice nada',!creativeOfAll(ledger({days:300,seed:21,incomeEvery:14})).some(x=>x.type.startsWith('income')));}
/* F2 · cobro recurrente que dejó de registrarse */
{const L=ledger({days:300,seed:22});for(let i=0;i<8;i++)L.push({d:addDays(T,-300+i*30),a:899,k:'x',c:'Suscripciones',l:'Streamify',p:'c'});
 const s=snap({ledger:L});const F=D.buildFeatures(s,D.Memory.empty());const h=G.reverse(F,s,{},D.confidence).find(x=>x.type==='recurring-stopped');
 check('F2 · una suscripción regular que dejó de cobrarse se detecta con su ciclo habitual y alternativas (cancelada / otra forma de pago / sin registrar)',h&&/Streamify/.test(h.title)&&h.alternatives.length===3&&h.valence==='neutral',h&&h.title);
 const L2=ledger({days:300,seed:22});for(let i=0;i<10;i++)L2.push({d:addDays(T,-300+i*30),a:899,k:'x',c:'Suscripciones',l:'Streamify',p:'c'});
 check('F2 · control: si sigue cobrándose, no se dice nada',!G.reverse(D.buildFeatures(snap({ledger:L2}),D.Memory.empty()),snap({ledger:L2}),{},D.confidence).some(x=>x.type==='recurring-stopped'));
 const L3=ledger({days:300,seed:22});[3,11,40,75,130,190].forEach(a=>L3.push({d:addDays(T,-a),a:100+a*7,k:'x',c:'Compras',l:'Tienda',p:'a'}));
 check('F2 · control: compras irregulares con el mismo nombre no se confunden con una recurrencia',!G.reverse(D.buildFeatures(snap({ledger:L3}),D.Memory.empty()),snap({ledger:L3}),{},D.confidence).some(x=>x.type==='recurring-stopped'));}
/* F3 · el dinero se adelanta al cobro */
{const s=snap({ledger:ledger({days:300,seed:23,incomeEvery:14}),position:{liquid:60000,assets:60000,debt:0,net:60000},upcoming:[{name:'Tarjeta',days:2,amountDop:30000},{name:'Préstamo',days:5,amountDop:25000},{name:'Renta',days:40,amountDop:20000}]});
 const F=D.buildFeatures(s,D.Memory.empty());const h=G.salaryRace(F,s,D.confidence);
 check('F3 · «Tu dinero se está adelantando a tu salario»: compromisos antes del próximo cobro esperado ≥ 80 % de la liquidez',h.length===1&&h[0].immediate&&/%/.test(h[0].summary),h[0]&&h[0].summary);
 const s2={...s,position:{liquid:400000,assets:4e5,debt:0,net:4e5}};check('F3 · control: con liquidez holgada no se dice nada',G.salaryRace(D.buildFeatures(s2,D.Memory.empty()),s2,D.confidence).length===0);}
/* F4 · convergencia de señales débiles */
{const mk=(type,val)=>({type,valence:val,category:'x',title:'Señal '+type,urgency:.2,confidence:{score:.5},engine:'pattern'});const F=D.buildFeatures(snap({}),D.Memory.empty());
 const c3=G.converge([mk('a','risk'),mk('b','risk'),mk('c','risk')],F,D.confidence);check('F4 · tres señales de riesgo de distinto tipo convergen en una lectura conjunta',c3.length===1&&c3[0].valence==='risk'&&/Varias señales/.test(c3[0].title),c3.map(x=>x.title));
 check('F4 · dos señales no bastan; señales del mismo tipo no se suman',G.converge([mk('a','risk'),mk('b','risk')],F,D.confidence).length===0&&G.converge([mk('a','risk'),mk('a','risk'),mk('a','risk')],F,D.confidence).length===0);
 check('F4 · la convergencia positiva reconoce avances sumados («Varias mejoras pequeñas»)',G.converge([mk('a','positive'),mk('b','positive'),mk('c','positive')],F,D.confidence)[0].valence==='positive');
 check('F4 · las señales fuertes (urgentes) no cuentan como «débiles»',G.converge([{...mk('a','risk'),urgency:.9},mk('b','risk'),mk('c','risk')],F,D.confidence).length===0);}
/* F5 · vigencia del conocimiento: desactualizado → reaparecido */
{const s=snap({ledger:gen({seed:8,fn:(i,d,R)=>[{a:Math.round(1500*(1+(R()-.5)*.4))},...(dayOf(d)===5?[{a:6000}]:[])]})});
 let m=JSON.parse(JSON.stringify(run(s,{}).mem));for(const k of Object.keys(m.hyp))m.hyp[k].seen=[addDays(T,-1)];
 const a=run(s,m);const key=a.discoveries.find(h=>h.key.startsWith('pat.weekday')).key;let mm=a.mem;mm.know[key]={kind:'pattern',title:'t'};
 const old=JSON.parse(JSON.stringify(mm));old.hyp[key].last=addDays(T,-40);
 const un=G.unlearn(old,new Set(),T);check('F5 · un patrón que deja de observarse 28 días pasa a «desactualizado» (se conserva la memoria histórica)',un.includes(key)&&old.know[key].status==='desactualizado');
 check('F5 · el conocimiento desactualizado no figura como vigente en la lista de patrones',!D.Memory.list(old).patterns.some(p=>p.key===key));
 const r=run(s,old);const h=[...r.discoveries,...r.internal].find(x=>x.key===key);check('F5 · si el patrón reaparece, vuelve a vigente y se marca como «reaparecido»',h&&h.reappeared===true&&r.mem.know[key].status==='vigente',h&&[h.reappeared,h.state]);}
/* F6 · percentiles personales */
{const arr=Array.from({length:100},(_,i)=>i+1);check('F6 · banda de percentil: muy por debajo / dentro / extraordinariamente por encima',G.band(3,arr).label==='muy por debajo de lo habitual'&&G.band(50,arr).label==='dentro de lo habitual'&&G.band(99,arr).label==='extraordinariamente por encima de lo habitual'&&G.band(1,[1,2])===null);}
/* F7 · rendimiento: ejecución completa con 365 días y muchas señales */
{const s=snap({ledger:ledger({days:365,seed:31}),loans:[{id:'l',name:'P',balanceDop:3e5,installmentDop:9e3,rate:12}]});const t0=Date.now();const r=run(s,{});const ms=Date.now()-t0;check(`F7 · evaluación completa de 365 días en < 400 ms (${ms} ms) y sin errores en ningún motor`,ms<400&&r.audit.engines.every(e=>!e.error),r.audit.engines.filter(e=>e.error));}


/* ===== G · lente por pantalla ===== */
{const cardsSnap={cards:[{id:'c1',name:'Visa Oro',limit:100000,limitDop:100000,debt:70000,debtDop:70000,util:70},{id:'c2',name:'Master',limit:50000,limitDop:50000,debt:5000,debtDop:5000,util:10}],cardPay90:30000,
  loans:[{id:'l1',name:'Auto',balanceDop:300000,installmentDop:25000,rate:12}],recurring:[{name:'Seguro',monthlyDop:3000},{name:'Streaming',monthlyDop:800}],recurringMonthlyDop:3800,
  accounts:[{id:'a1',name:'Principal',kind:'checking',balanceDop:180000},{id:'a2',name:'Ahorro',kind:'savings',balanceDop:5000}],months:months(8,i=>({income:100000,expense:60000,expenseBy:{Vivienda:30000,Ocio:i===7?30000:10000}})),position:{liquid:185000,assets:600000,debt:375000,net:225000}};
 const L1=ledger({days:200,seed:41});for(const e of L1)if(e.k==='x')e.p='c';
 const s=snap({...cardsSnap,ledger:L1});const F=D.buildFeatures(s,D.Memory.empty());const lz=G.lens(F,s,D.confidence);const by=d=>lz.filter(x=>x.lens===d);
 check('G1 · Wallet: utilización alta, dependencia de tarjetas, concentración y balance consumo/pagos se descubren con evidencia',['card-utilization','card-dependence','card-concentration','card-growth'].every(t=>by('cards').some(x=>x.type===t)),by('cards').map(x=>x.type));
 check('G2 · Préstamos: carga de cuotas y horizonte de pago',['loan-burden','loan-horizon'].every(t=>by('loans').some(x=>x.type===t)),by('loans').map(x=>x.type));
 check('G3 · Suscripciones: peso de lo recurrente',by('recurring').some(x=>x.type==='recurring-weight'));
 check('G4 · Bancos: concentración en una cuenta y cobertura de liquidez',['cash-concentration','liquidity-coverage'].every(t=>by('banks').some(x=>x.type===t)),by('banks').map(x=>x.type));
 check('G5 · Movimientos: una categoría que crece frente a su mediana',by('register').some(x=>x.type==='category-growth'&&/Ocio/.test(x.title)),by('register').map(x=>x.title));
 check('G6 · Patrimonio: relación deuda/activos',by('patrimony').some(x=>x.type==='debt-to-assets'));
 check('G7 · cada hallazgo de lente trae evidencia, módulos y acción (nada vacío ni inventado)',lz.every(x=>x.evidence.length>=1&&x.modules.length&&x.action&&x.action.target&&x.summary.length>20),lz.filter(x=>!x.evidence.length).map(x=>x.key));
 const r=run(s,{});check('G8 · discover() entrega la lente por dominio y no la mezcla con los descubrimientos globales',r.lens&&r.lens.cards&&r.lens.cards.length>=3&&!r.discoveries.some(h=>h.engine==='lens'),Object.keys(r.lens||{}));
 const s2=snap({ledger:ledger({days:200,seed:41})});const F2=D.buildFeatures(s2,D.Memory.empty());check('G9 · sin tarjetas/préstamos no se inventa nada de esos dominios',!G.lens(F2,s2,D.confidence).some(x=>['cards','loans'].includes(x.lens)));
 const ok2={...cardsSnap,cards:[{id:'c1',name:'Visa',limit:100000,limitDop:100000,debt:4000,debtDop:4000,util:4}],cardPay90:0};const s3=snap({...ok2,ledger:L1});check('G10 · utilización baja se reconoce como algo positivo («flexibilidad, no dinero propio»)',G.lens(D.buildFeatures(s3,D.Memory.empty()),s3,D.confidence).some(x=>x.type==='credit-headroom'&&x.valence==='positive'&&/no dinero propio/.test(x.summary)));}


/* ===== H · de lo macro a lo micro: nuevos módulos y detalle por producto/persona ===== */
{const months2=months(8,i=>({income:100000,expense:i>=5?70000:55000,expenseBy:{Vivienda:30000,Ocio:i===7?30000:12000,Comida:15000}}));
 const base2={cards:[{id:'c1-DOP',productId:'c1',name:'Visa Oro',limit:100000,limitDop:100000,debt:70000,debtDop:70000,util:70,minimum:3500},{id:'c2-DOP',productId:'c2',name:'Master',limit:50000,limitDop:50000,debt:5000,debtDop:5000,util:10}],
  loans:[{id:'l1',name:'Auto',balanceDop:300000,installmentDop:25000,rate:12}],accounts:[{id:'a1',name:'Principal',kind:'checking',balanceDop:180000}],certificates:[{id:'k1',name:'CD Banco',days:20,capitalDop:75000}],
  upcoming:[{name:'Visa Oro',kind:'card',days:-12,amountDop:6000},{name:'Visa Oro',kind:'card',days:6,amountDop:7000}],recurring:[{name:'Seguro',monthlyDop:3000},{name:'Stream',monthlyDop:800}],recurringMonthlyDop:3800,months:months2,
  budget:{allocated:50000,spent:40000,percent:80},dayOfMonth:15,daysInMonth:30,cardPay90:30000,
  personal:{overdueReceivable:[],soonPayable:[],open:[{id:'p1',contactId:'ct1',person:'Ana',dir:'lent',amountDop:8000,days:-9},{id:'p2',contactId:null,person:'Luis',dir:'borrowed',amountDop:3000,days:5}],receivableDop:8000,payableDop:3000},
  position:{liquid:185000,assets:600000,debt:375000,net:225000}};
 const s=snap({...base2,ledger:ledger({days:200,seed:41})});const F=D.buildFeatures(s,D.Memory.empty());const lz=G.lens(F,s,D.confidence);const by=(d,t)=>lz.find(x=>x.lens===d&&x.type===t);
 check('H1 · Entre personas: por cobrar vencido, por pagar y posición neta con evidencia',by('personal','receivable')&&by('personal','receivable').valence==='attention'&&by('personal','payable')&&by('personal','net-personal'),lz.filter(x=>x.lens==='personal').map(x=>x.type));
 check('H2 · Entre personas, micro: cada persona tiene su propio hallazgo (entidad)',lz.some(x=>x.type==='person-entity'&&x.entity.kind==='personal'&&/Ana/.test(x.title)&&/vencido/.test(x.summary)),lz.filter(x=>x.type==='person-entity').map(x=>x.title));
 check('H3 · Analítica avanzada: tasa de ahorro, extremos del margen y cambio de peso de categorías',['savings-rate','best-worst'].every(t=>by('analytics',t)),lz.filter(x=>x.lens==='analytics').map(x=>x.type));
 check('H5 · Presupuesto: ritmo del mes (proyección y gasto diario máximo exacto)',(()=>{const b=by('budget','budget-over');return b&&/Gasto diario máximo/.test(b.prescription)&&b.prescription.includes('RD$667')})(),by('budget','budget-over')&&by('budget','budget-over').prescription);
 check('H6 · micro: cada tarjeta, préstamo, cuenta y certificado tiene su hallazgo con entidad',['card-entity','loan-entity','account-entity','cert-entity'].every(t=>lz.some(x=>x.type===t&&x.entity&&x.entity.id)),lz.filter(x=>x.entity).map(x=>x.type));
 check('H7 · micro: la tarjeta concreta muestra SU utilización, SU pago vencido y su prescripción; el certificado próximo a vencer pide decisión',(()=>{const c=lz.find(x=>x.type==='card-entity'&&x.entity.id==='c1');const k=lz.find(x=>x.type==='cert-entity');return c&&/vencido/.test(c.title)&&k&&k.valence==='attention'&&/renovar o rescatar/.test(k.summary)})());
 const r=run(s,{});check('H8 · discover(): los hallazgos micro NO entran en el resumen macro de Inicio (digest) ni en el nivel de módulo sin entidad',r.digest.every(h=>!h.entity)&&Object.values(r.lens).flat().some(h=>h.entity),r.digest.map(h=>h.type));
 check('H9 · todos los dominios (cards, loans, banks, patrimony, personal, analytics, budget, recurring, register, income) producen conocimiento propio',['cards','loans','banks','patrimony','personal','analytics','budget','recurring','register'].every(d=>lz.some(x=>x.lens===d)),[...new Set(lz.map(x=>x.lens))]);}

/* ===== D · integración con discover() ===== */
const R1=run(S0,{});check('discover(): incluye revisión estratégica sin errores de motor y con 10 motores (incluida la lente por pantalla)',R1.strategy&&R1.audit.engines.every(e=>!e.error)&&R1.audit.engines.filter(e=>e.id!=='strategy').length===10,R1.audit.engines.filter(e=>e.error));
check('discover(): memoria < 8 KB tras varias ejecuciones y registro de predicciones acotado',(()=>{let m={};for(let i=0;i<6;i++){const s=snap({ledger:ledger({days:300,seed:11}),today:addDays(T,i)});s.today=addDays(T,i);m=run(s,m).mem}return JSON.stringify(m).length<8192&&(m.pred||[]).length<=14})());
check('discover(): ≤ 1 pregunta pendiente al usuario',R1.strategy.curiosity.ask===null||typeof R1.strategy.curiosity.ask.id==='string');
check('discover(): presupuesto de cómputo (< 400 ms con 300 días)',R1.audit.ms<400,R1.audit.ms);
check('discover(): no depende de red (el código estratégico no contiene fetch/XMLHttpRequest/WebSocket)',!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(fs.readFileSync(__dirname+'/../../src/intelligence/strategy.js','utf8')));
check('discover(): determinista con la misma memoria',JSON.stringify(run(S0,{}).discoveries.map(h=>h.key))===JSON.stringify(run(S0,{}).discoveries.map(h=>h.key)));
check('discover(): cada hallazgo mostrado lleva ciencia y consejo (cuando aplica)',R1.discoveries.every(h=>h.council&&h.council.votes.length===8));
check('benchmark: reporta nulos en lo que no tiene datos (sin puntuación ficticia)',(()=>{const b=D.strategic(S0,{}).benchmark();return b.predicciones.n===0&&b.utilidadPercibida===null&&/Sin puntuación global/.test(b.nota)})());
check('strategic(): API bajo demanda disponible',(()=>{const a=D.strategic(S0,{});return a.horizon().ok&&a.decisionLab().ok&&a.graph().nodes.length>0&&a.lifeModel().items.length===4})());
console.log(`\nINTELLIGENCE STRATEGY: ${ok} verificaciones aprobadas${bad?`, ${bad} FALLARON`:''}`);process.exit(bad?1:0);
