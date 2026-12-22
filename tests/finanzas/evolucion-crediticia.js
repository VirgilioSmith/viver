/* Evolución crediticia — motor (datos simulados, sin red). */
const assert=require('assert');const fs=require('fs');
const C=require('../../src/intelligence/credito.js');
let n=0;const ok=(name,cond,extra)=>{assert.ok(cond,name+(extra!==undefined?' — '+JSON.stringify(extra):''));n++};

const today='2026-12-06';
const banks=[{id:'old',name:'Banco Antiguo'},{id:'new',name:'Banco Nuevo'},{id:'mid',name:'Banco Medio'}];
const cards=[
 {id:'c1',name:'Antiguo Gold',bankId:'old',tier:'gold',acquiredOn:'2016-12',opened:'2025-01-10',limitDOP:400000,limitUSD:2000},
 {id:'c2',name:'Nuevo Black',bankId:'new',tier:'black',acquiredOn:'2025-11',opened:'2025-11-20',limitDOP:950000,limitUSD:5000},
 {id:'c3',name:'Nuevo Adicional',bankId:'new',tier:'black',acquiredOn:'2025-12',opened:'2025-12-01',limitDOP:950000,limitUSD:5000,sharedWith:'c2'},
 {id:'c4',name:'Medio Platinum',bankId:'mid',tier:'platinum',acquiredOn:'2021-06',opened:'2024-03-01',limitDOP:300000,limitUSD:0},
 {id:'cx',name:'Archivada',bankId:'old',tier:'classic',limitDOP:999999,archived:true}
];
const rules=[
 /* c1: base sin fecha, aumentos confirmados */
 {subject:'c1',desde:'2000-01-01',valor:{limitDOP:150000,limitUSD:1000}},
 {subject:'c1',desde:'2023-03-15',valor:{limitDOP:250000,limitUSD:1500}},
 {subject:'c1',desde:'2024-06-10',valor:{limitDOP:400000,limitUSD:2000}},
 {subject:'c2',desde:'2025-11-20',valor:{limitDOP:500000,limitUSD:3000}},
 {subject:'c2',desde:'2026-08-01',valor:{limitDOP:950000,limitUSD:5000}},
 {subject:'c4',desde:'2024-03-01',valor:{limitDOP:300000,limitUSD:0}}
];
const events=[
 /* manual confirmado para c4 antes de registrarse; duplicado del mismo mes y valor que una vigencia (no debe duplicarse) */
 {id:'e1',cardId:'c4',date:'2022-01',currency:'DOP',limit:200000,status:'confirmed'},
 {id:'e2',cardId:'c1',date:'2024-06',currency:'DOP',limit:400000,status:'confirmed'},
 {id:'e3',cardId:'c1',date:'2027-01',currency:'DOP',limit:999000,status:'confirmed'}, /* futuro: se ignora */
 {id:'e4',cardId:'c4',date:'2021-06',currency:'DOP',limit:null,tier:'gold',status:'confirmed'}
];
const tierChanges=[{cardId:'c4',date:'2024-09-02',from:'gold',to:'platinum'}];
const M=C.build({today,banks,cards,rules,events,tierChanges,relationships:[{bankId:'mid',date:'2019-02-01'}]});

/* línea de tiempo */
const c1=M.cards.find(c=>c.id==='c1');
ok('archivadas fuera del análisis',!M.cards.some(c=>c.id==='cx'));
ok('c1 DOP: inicial 150k (aprox.), actual 400k, máximo 400k',c1.cur.DOP.initial===150000&&c1.cur.DOP.current===400000&&c1.cur.DOP.max===400000,c1.cur.DOP);
ok('c1: primera vigencia sin fecha marcada como aproximada',c1.cur.DOP.timeline[0].source==='aprox'&&!c1.cur.DOP.timeline[0].confirmed);
ok('c1: el manual del mismo mes y valor no se duplica',c1.cur.DOP.timeline.filter(p=>p.value===400000).length===1&&c1.cur.DOP.timeline[2].source==='registro');
ok('c1: registros futuros ignorados',!c1.cur.DOP.timeline.some(p=>p.value===999000));
ok('c1: 2 aumentos, crecimiento +250k (166.7 %)',c1.cur.DOP.increases===2&&c1.cur.DOP.growth===250000&&Math.abs(c1.cur.DOP.growthPct-166.6667)<.01);
ok('c1: 29 meses desde el último aumento (jun 2024 → dic 2026)',c1.cur.DOP.monthsSinceIncrease===29,c1.cur.DOP.monthsSinceIncrease);
ok('c1: antigüedad 10 años (120 meses)',c1.tenure===120,c1.tenure);
ok('USD independiente de DOP',c1.cur.USD.initial===1000&&c1.cur.USD.current===2000&&c1.cur.USD.increases===2);
const c4=M.cards.find(c=>c.id==='c4');
ok('c4: historial manual confirmado anterior al registro',c4.cur.DOP.initial===200000&&c4.cur.DOP.timeline[0].source==='apertura'&&c4.cur.DOP.timeline[0].date==='2021-06-01'&&c4.cur.DOP.timeline[1].source==='manual'&&c4.cur.DOP.confirmed&&c4.cur.DOP.fromOpening);
ok('c4: sin línea USD (límite 0)',c4.cur.USD===null||c4.cur.USD.current===0);
ok('c4: historial de categoría (auditoría + manual)',c4.tierHistory.length===2&&c4.tierHistory[1].to==='platinum');

/* límites compartidos */
const c3=M.cards.find(c=>c.id==='c3');
ok('c3 comparte límite con c2',c3.sharedWith==='c2');
const tot=M.portfolioAt('DOP',today);
ok('capacidad DOP sin duplicar el límite compartido = 1,650,000',tot.value===1650000,tot);
ok('capacidad USD = 7,000 (sin duplicar)',M.portfolioAt('USD',today).value===7000);
const loop=C.build({today,banks,cards:[{id:'a',bankId:'old',limitDOP:100,sharedWith:'b'},{id:'b',bankId:'old',limitDOP:100,sharedWith:'a'}],rules:[]});
ok('compartido recíproco: se cuenta exactamente una vez',loop.portfolioAt('DOP',today).value===100);

/* precisión monetaria */
const P=C.build({today,banks,cards:[{id:'p1',bankId:'old',limitDOP:0.1},{id:'p2',bankId:'old',limitDOP:0.2}],rules:[{subject:'p1',desde:'2026-01-01',valor:{limitDOP:0.1}},{subject:'p2',desde:'2026-01-01',valor:{limitDOP:0.2}}]});
ok('suma a centavos exacta (0.1 + 0.2 = 0.3)',P.portfolioAt('DOP',today).value===0.3);

/* entidades */
const bOld=M.banks.find(b=>b.id==='old'),bNew=M.banks.find(b=>b.id==='new'),bMid=M.banks.find(b=>b.id==='mid');
ok('ranking DOP: Nuevo > Antiguo > Medio',M.ranking('DOP').map(b=>b.id).join()==='new,old,mid');
ok('relación con Medio desde 2019 (producto más antiguo registrado)',bMid.relationshipStart==='2019-02-01');
ok('participación DOP suma 100 %',Math.abs(M.banks.reduce((s,b)=>s+(b.per.DOP?b.per.DOP.share:0),0)-100)<1e-9);
ok('contribución al crecimiento suma 100 %',Math.abs(M.banks.reduce((s,b)=>s+(b.per.DOP&&b.per.DOP.growthShare!==null?b.per.DOP.growthShare:0),0)-100)<1e-9);

/* series y períodos */
for(const p of Object.keys(C.PERIODS)){const s=M.series('DOP',p);ok('serie '+p+' termina hoy con la capacidad vigente',s.length&&s[s.length-1].date===today&&s[s.length-1].value===1650000,s.slice(-1))}
const g=M.periodGrowth('DOP','1y');ok('crecimiento 1 año coherente con la serie',g&&g.end===1650000&&g.delta===C.cents(g.end-g.start));
const ma=M.monthlyAnnual('DOP');ok('crecimiento mensual, anual y acumulado',ma.current===1650000&&ma.cumulative===C.cents(1650000-ma.first),ma);

/* sin datos: no inventa */
const E=C.build({today,banks:[],cards:[],rules:[]});
ok('sin tarjetas: no inventa series',!E.series('DOP','all').length);

/* historia completa: desde la primera apertura, tarjetas canceladas, historial agregado y «Todo» */
{
 const H=C.build({today,fx:60,banks,
  cards:[
   {id:'h1',name:'Primera',bankId:'old',acquiredOn:'2004-05',opened:'2026-11-15',limitDOP:300000,limitUSD:1000},
   {id:'h2',name:'Cancelada',bankId:'old',acquiredOn:'2010-01',limitDOP:80000,archived:true,closedOn:'2020-06-30'},
   {id:'h3',name:'Sin fecha de cierre',bankId:'old',acquiredOn:'2012-01',limitDOP:70000,archived:true},
   {id:'h4',name:'Nueva',bankId:'new',acquiredOn:'2024-02',opened:'2026-11-15',limitDOP:500000,limitUSD:0}],
  rules:[{subject:'h1',desde:'2026-11-15',valor:{limitDOP:300000,limitUSD:1000}},{subject:'h4',desde:'2026-11-15',valor:{limitDOP:500000,limitUSD:0}}],
  events:[{id:'e1',cardId:'h1',currency:'DOP',date:'2004-05-01',limit:50000},{id:'e2',cardId:'h1',currency:'DOP',date:'2015-03-01',limit:150000},{id:'e3',cardId:'h1',currency:'DOP',date:'2022-08-01',limit:300000}]});
 const h1=H.cards.find(c=>c.id==='h1');
 ok('historia: el primer límite rige desde el mes de adquisición (2004-05)',h1.cur.DOP.timeline[0].date==='2004-05-01'&&h1.cur.DOP.initial===50000,h1.cur.DOP.timeline);
 ok('historia: aumentos agregados por el titular (50k → 150k → 300k)',h1.cur.DOP.increases===2&&h1.cur.DOP.hasManual&&h1.cur.DOP.confirmed);
 ok('historia: la serie empieza en la primera apertura, sin tramo «incompleto»',H.series('DOP','all')[0].date==='2004-05-01'&&H.completeFrom('DOP')===null);
 ok('cancelada: cuenta mientras existió (2015: 150k + 80k)',H.portfolioAt('DOP','2015-06-30').value===230000);
 ok('cancelada: deja de contar desde su cancelación',H.portfolioAt('DOP','2020-07-01').value===150000);
 ok('cancelada: fuera de la capacidad actual y de las tarjetas vigentes',!H.cards.some(c=>c.id==='h2')&&H.portfolioAt('DOP',today).value===800000);
 ok('cancelada sin fecha de cancelación: no se inventa su historia',!H.history.some(c=>c.id==='h3'));
 ok('antigüedad de la entidad desde la tarjeta más antigua (incluye canceladas)',H.banks.find(b=>b.id==='old').relationshipStart==='2004-05-01');
 ok('antes del primer aumento rige el límite inicial',H.portfolioAt('DOP','2005-01-01').value===50000);
 ok('Todo en RD$ = RD$ + US$ × tasa (800,000 + 1,000 × 60)',H.portfolioAt('ALL',today).value===C.cents(800000+1000*60),H.portfolioAt('ALL',today));
 ok('Todo: también por entidad',H.banks.find(b=>b.id==='old').per.ALL.current===C.cents(300000+1000*60)&&H.ranking('ALL')[0].id==='new');
 ok('serie por entidad: Banco Antiguo en 2015 = 230,000',H.portfolioAt('DOP','2015-06-30','old').value===230000&&H.series('DOP','all','new')[0].date==='2024-02-01'&&H.series('DOP','all','old').at(-1).value===300000);
 {const an=H.series('DOP','annual');const ys=an.map(p=>p.date.slice(0,4));
  ok('Anual: un punto por año, sin saltos',ys.every((y,i)=>i===0||+y===+ys[i-1]+1)&&an.at(-1).date===today);
  ok('Anual: cada punto es el límite vigente al cierre del año (no acumula años)',an.slice(0,-1).every(p=>p.value===H.portfolioAt('DOP',p.date.slice(0,4)+'-12-31').value)&&an.at(-1).value===H.portfolioAt('DOP',today).value);
  ok('Ya no existen 3 y 5 años',!('3y' in C.PERIODS)&&!('5y' in C.PERIODS));}
 ok('sin tasa: no hay «Todo»',!C.build({today,banks,cards:[{id:'z',bankId:'old',limitDOP:1,limitUSD:1}],rules:[]}).currencies.includes('ALL'));
}

/* privacidad */
ok('ya no existen negociaciones, simulador ni estrategias',!C.simulate&&!C.drafts&&!C.NEG_TYPES);
ok('el motor no usa red',!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(fs.readFileSync(__dirname+'/../../src/intelligence/credito.js','utf8')));
console.log('OK: Evolución crediticia — '+n+' comprobaciones');
