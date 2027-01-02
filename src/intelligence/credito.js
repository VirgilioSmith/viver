/* ============================================================================
   viver · INTELLIGENCE — Evolución crediticia (solo Tarjetas).
   Local, determinista y sin red. Analiza EXCLUSIVAMENTE límites, antigüedad y entidades.
   No mira deuda, consumo, utilización, intereses, balances, préstamos ni cuentas (la fecha de
   apertura de otros productos solo se usa para medir la antigüedad de la relación bancaria).
   Fuentes: vigencias de límite que viver guarda al editar una tarjeta (tarjeta.condiciones),
   historial manual del titular (confirmado o aproximado), el primer límite conocido extendido hasta
   el mes de adquisición (aproximado) y la cancelación, que retira el límite desde su fecha.
   DOP y USD se analizan por separado; «ALL» expresa todo en RD$ (US$ × tasa vigente de viver).
   Los límites compartidos cuentan una sola vez. No inventa historia ni condiciones bancarias.
   ========================================================================== */
(function(root){
 'use strict';
 const CUR=['DOP','USD'];
 const SYM={DOP:'RD$',USD:'US$',ALL:'RD$'};
 const TIER_RANK={classic:1,gold:2,titanium:2,platinum:3,business:3,signature:4,world:4,black:5,worldelite:6,infinite:6,diamond:6,other:0};
 const TIER_NAME={classic:'Clásica',gold:'Gold',platinum:'Platinum',black:'Black',infinite:'Infinite',signature:'Signature',world:'World',worldelite:'World Elite',diamond:'Diamond',business:'Business',titanium:'Titanium',other:'Otra'};
 const PERIODS={'3m':3,'6m':6,'1y':12,annual:null,all:null};   /* annual: un punto por año (cierre del 31-dic; el año en curso, hoy) */

 const isNum=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x));
 const num=x=>isNum(x)?Number(x):0;
 const cents=x=>Math.round(num(x)*100)/100;           /* precisión monetaria: siempre a centavos */
 const sum=a=>cents(a.reduce((s,x)=>s+Math.round(num(x)*100),0)/100);
 const day=s=>{const t=String(s||'').trim();if(/^\d{4}-\d{2}-\d{2}$/.test(t))return t;if(/^\d{4}-\d{2}$/.test(t))return t+'-01';return ''};
 const ym=d=>String(d||'').slice(0,7);
 const monthsBetween=(a,b)=>{if(!a||!b)return null;const A=a.split('-').map(Number),B=b.split('-').map(Number);let m=(B[0]-A[0])*12+(B[1]-A[1]);if((B[2]||1)<(A[2]||1))m--;return Math.max(0,m)};
 const addMonths=(d,n)=>{const [y,m]=d.split('-').map(Number);const t=new Date(Date.UTC(y,m-1+n,1));return t.toISOString().slice(0,10)};
 const monthEnd=d=>{const [y,m]=d.split('-').map(Number);return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)};
 const yearsTxt=m=>{if(m===null||m===undefined)return 'sin fecha';const y=Math.floor(m/12),r=m%12;return y?(y+(y===1?' año':' años')+(r?' y '+r+(r===1?' mes':' meses'):'')):(r+(r===1?' mes':' meses'))};
 const monthName=d=>{const M=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];const [y,m]=String(d).split('-');return (M[+m-1]||'')+' '+y};
 const evidenceOf=(confirmed,n)=>confirmed&&n>=2?'alta':confirmed||n>=2?'media':'baja';
 const tierRank=t=>TIER_RANK[t]??0;
 const tierName=t=>TIER_NAME[t]||'Sin categoría';

 /* ----------------------------------------------------------------------------
    1) LÍNEA DE TIEMPO POR TARJETA Y MONEDA
    ---------------------------------------------------------------------------- */
 function timeline(card,cur,ctx){
  const key='limit'+cur,today=ctx.today,pts=[];
  const rules=(ctx.rules||[]).filter(r=>r.subject===card.id&&r.valor&&isNum(r.valor[key])).sort((a,b)=>String(a.desde).localeCompare(String(b.desde)));
  rules.forEach((r,i)=>{
   const undated=!r.desde||r.desde<='2000-01-01';
   let date=day(r.desde);
   if(undated){
    /* primera vigencia sin fecha: el valor existía antes del primer cambio; se ubica en el mes de adquisición (aproximada) */
    const next=rules[i+1]&&day(rules[i+1].desde);date=day(card.acquiredOn)||day(card.opened)||next||today;
    if(next&&date>=next){const t=new Date(Date.parse(next+'T00:00:00Z')-86400000);date=t.toISOString().slice(0,10)}  /* «antes del» primer cambio */
   }
   pts.push({date,value:cents(r.valor[key]),source:undated?'aprox':'registro',confirmed:!undated});
  });
  for(const e of ctx.events||[]){
   if(e.cardId!==card.id||e.currency!==cur||!isNum(e.limit))continue;
   const d=day(e.date);if(!d||d>today)continue;
   pts.push({date:d,value:cents(e.limit),source:e.kind==='open'?'apertura-manual':'manual',confirmed:e.status!=='approx',eventId:e.id,note:e.note||'',effectiveLimit:e.kind==='up'||e.kind==='down'});
  }
  if(!pts.length&&num(card[key])>0)pts.push({date:day(card.acquiredOn)||day(card.opened)||today,value:cents(card[key]),source:'aprox',confirmed:false});
  /* orden y deduplicación: mismo mes y mismo valor = un solo punto (gana la fuente confirmada) */
  const rank=p=>p.source==='apertura-manual'?-1:p.source==='registro'?0:p.confirmed?1:2;
  pts.sort((a,b)=>a.date.localeCompare(b.date)||rank(a)-rank(b));
  const out=[];
  for(const p of pts){
   const previous=out.at(-1);
   const dup=previous&&!p.effectiveLimit&&ym(previous.date)===ym(p.date)&&previous.value===p.value?previous:null;
   if(dup){if(rank(p)<rank(dup))Object.assign(dup,p);continue}
   const same=out.find(q=>q.date===p.date);
   if(same){if(rank(p)<rank(same))Object.assign(same,p);continue}  /* misma fecha y distinto valor: prevalece la fuente más confiable */
   out.push({...p});
  }
  if(!out.length)return [];
  /* la tarjeta existe desde su adquisición: el primer límite conocido rige desde ese mes (aproximado) */
  const start=day(card.acquiredOn);
  if(start&&start<out[0].date)out.unshift({date:start,value:out[0].value,source:'apertura',confirmed:false});
  const closed=card.archived?day(card.closedOn):'';
  if(closed){
   const keep=out.filter(p=>p.date<closed);if(!keep.length)return [];
   keep.push({date:closed,value:0,source:'cierre',confirmed:true,closure:true});return keep;
  }
  /* el valor vigente de la ficha es la verdad actual */
  const curVal=cents(card[key]);
  if(!out.at(-1).effectiveLimit&&out.at(-1).value!==curVal&&curVal>0)out.push({date:today,value:curVal,source:'registro',confirmed:true,current:true});
  return out;
 }
 function valueAt(tl,d){let v=null;for(const p of tl){if(p.date<=d)v=p.value;else break}return v}
 function changesOf(tl){
  const ch=[];
  for(let i=1;i<tl.length;i++){const a=tl[i-1],b=tl[i];if(a.value===b.value||b.closure)continue;   /* la cancelación no es una reducción */
   ch.push({date:b.date,from:a.value,to:b.value,delta:cents(b.value-a.value),pct:a.value>0?(b.value-a.value)/a.value*100:null,up:b.value>a.value,confirmed:a.confirmed&&b.confirmed,source:b.source})}
  return ch;
 }

 /* ----------------------------------------------------------------------------
    2) MODELO COMPLETO
    ---------------------------------------------------------------------------- */
 function build(input){
  const today=day(input.today)||new Date().toISOString().slice(0,10);
  const ctx={today,rules:input.rules||[],events:(input.events||[]).filter(e=>e&&!e.deleted)};
  const fx=num(input.fx)>0?num(input.fx):0;
  const KS=fx?[...CUR,'ALL']:CUR.slice();
  const bankName=id=>((input.banks||[]).find(b=>b.id===id)||{}).name||'Entidad sin nombre';
  const active=(input.cards||[]).filter(c=>c&&c.id&&!c.archived);
  const inBank=c=>!input.bankFilter||c.bankId===input.bankFilter;
  const cards=active.filter(inBank);
  /* tarjetas canceladas con fecha de cancelación: forman parte de la historia, no de la capacidad actual */
  const closedCards=(input.cards||[]).filter(c=>c&&c.id&&c.archived&&day(c.closedOn)&&inBank(c));
  const byId=new Map(active.map(c=>[c.id,c]));
  /* límites compartidos: una tarjeta marcada como «comparte límite con» otra no suma capacidad propia */
  const sharedOf=c=>{const t=c.sharedWith&&byId.get(c.sharedWith);return t&&t.id!==c.id&&!(t.sharedWith===c.id&&t.id>c.id)?t.id:null};
  const tierHist=id=>(input.tierChanges||[]).filter(t=>t.cardId===id&&t.date).sort((a,b)=>a.date.localeCompare(b.date));
  const manualTier=id=>ctx.events.filter(e=>e.cardId===id&&e.tier&&day(e.date)).map(e=>({cardId:id,date:day(e.date),from:null,to:e.tier,source:'manual'}));

  /* línea combinada: todo en US$ (RD$ ÷ tasa vigente de viver) */
  function combined(a,b){
   const ds=[...new Set([...(a||[]),...(b||[])].map(p=>p.date))].sort();
   return ds.map(d=>{const va=a?valueAt(a,d):null,vb=b?valueAt(b,d):null,src=[...(a||[]),...(b||[])].filter(p=>p.date===d);
    return {date:d,value:cents(num(va)+num(vb)*fx),source:src[0]?src[0].source:'registro',confirmed:src.every(p=>p.confirmed),closure:src.length>0&&src.every(p=>p.closure)}});
  }
  const modelOf=(c,closed)=>{
   const acquired=day(c.acquiredOn),start=acquired||day(c.opened)||today;
   const tenure=acquired?monthsBetween(acquired,closed?day(c.closedOn):today):null;
   const cur={};
   for(const k of KS){
    const tl=k==='ALL'?((cur.DOP||cur.USD)?combined(cur.DOP&&cur.DOP.timeline,cur.USD&&cur.USD.timeline):[]):timeline(c,k,ctx);
    if(!tl.length||(!closed&&tl.every(p=>p.value<=0)&&!(num(k==='ALL'?num(c.limitDOP)+num(c.limitUSD):c['limit'+k])>0))){cur[k]=null;continue}  /* sin línea en esa moneda */
    const ch=changesOf(tl),ups=ch.filter(x=>x.up),downs=ch.filter(x=>!x.up);
    const live=k==='ALL'?cents(num(c.limitDOP)+num(c.limitUSD)*fx):cents(c['limit'+k]);
    const initial=tl[0].value,current=closed?0:(live||tl[tl.length-1].value),max=Math.max(...tl.map(p=>p.value),current);
    const lastUp=ups.length?ups[ups.length-1].date:null;
    const span=monthsBetween(tl[0].date,today)||0;
    cur[k]={timeline:tl,changes:ch,initial,current,max,growth:cents(current-initial),growthPct:initial>0?(current-initial)/initial*100:null,multiple:initial>0?current/initial:null,
     increases:ups.length,decreases:downs.length,avgIncreasePct:ups.filter(u=>u.pct!==null).length?ups.filter(u=>u.pct!==null).reduce((s,u)=>s+u.pct,0)/ups.filter(u=>u.pct!==null).length:null,
     lastIncrease:lastUp,monthsSinceIncrease:lastUp?monthsBetween(lastUp,today):null,firstDate:tl[0].date,spanMonths:span,
     perYear:span>=6?ups.length/(span/12):null,
     /* el tramo de apertura es una extensión del primer límite conocido: no rebaja la evidencia de los cambios registrados */
     confirmed:tl.every(p=>p.confirmed||p.source==='apertura'),hasApprox:tl.some(p=>!p.confirmed&&p.source!=='apertura'),fromOpening:tl.some(p=>p.source==='apertura'),hasManual:tl.some(p=>p.source==='manual')};
   }
   const th=[...tierHist(c.id),...manualTier(c.id)].sort((a,b)=>a.date.localeCompare(b.date));
   return {id:c.id,name:c.name||'Tarjeta',bankId:c.bankId||'',bank:bankName(c.bankId),tier:th.at(-1)?.to||c.tier||'classic',tierRank:tierRank(th.at(-1)?.to||c.tier),network:c.network||'',acquired,start,tenure,sharedWith:closed?null:sharedOf(c),cur,tierHistory:th,closed:!!closed,closedOn:closed?day(c.closedOn):null,past:!!c.past};
  };
  const cardModels=cards.map(c=>modelOf(c,false));
  const closedModels=closedCards.map(c=>modelOf(c,true));
  const history=[...cardModels,...closedModels];

  /* antigüedad de la relación bancaria: el producto más antiguo registrado en esa entidad */
  const relStart={};
  for(const p of input.relationships||[]){const d=day(p.date);if(!p.bankId||!d)continue;if(!relStart[p.bankId]||d<relStart[p.bankId])relStart[p.bankId]=d}
  for(const c of history)if(c.acquired&&(!relStart[c.bankId]||c.acquired<relStart[c.bankId]))relStart[c.bankId]=c.acquired;

  /* serie del portafolio por moneda (sin duplicar límites compartidos) */
  function portfolioAt(k,d,bankId){
   let t=0,known=0;
   for(const c of history){if(c.sharedWith||(bankId&&c.bankId!==bankId))continue;const m=c.cur[k];if(!m)continue;const v=valueAt(m.timeline,d);if(v!==null){t+=Math.round(v*100);known++}}
   return {value:cents(t/100),known};
  }
  const firstDate=(k,bankId)=>{const ds=history.filter(c=>!c.sharedWith&&c.cur[k]&&(!bankId||c.bankId===bankId)).map(c=>c.cur[k].firstDate);return ds.length?ds.sort()[0]:null};
  function series(k,period,bankId){
   const f=firstDate(k,bankId);if(!f)return [];
   if(period==='annual'){   /* cierre crediticio anual: el límite vigente de cada tarjeta al cierre del año, sin sumar años entre sí */
    const y0=+f.slice(0,4),y1=+today.slice(0,4),res=[];
    for(let y=y0;y<=y1;y++){const d=y===y1?today:y+'-12-31';res.push({date:d,...portfolioAt(k,d,bankId)})}
    return res;
   }
   const n=PERIODS[period];let from=n?addMonths(today,-n):f;if(from<f)from=f;
   const months=Math.max(1,monthsBetween(from.slice(0,7)+'-01',today.slice(0,7)+'-01')+1);
   const step=months>72?12:months>36?3:1,out=[];
   for(let i=0;i<months;i+=step){const m=addMonths(from.slice(0,7)+'-01',i);const d=i===0?from:m.slice(0,7)===today.slice(0,7)?today:monthEnd(m);out.push({date:d,...portfolioAt(k,d,bankId)})}  /* el primer punto es la fecha exacta de inicio */
   if(out[out.length-1].date!==today)out.push({date:today,...portfolioAt(k,today,bankId)});
   /* cada apertura, cambio de límite o cancelación entra en su fecha exacta (la rejilla mensual o anual no los desplaza) */
   const have=new Set(out.map(p=>p.date));
   for(const c of history){if(c.sharedWith||!c.cur[k]||(bankId&&c.bankId!==bankId))continue;
    for(const p of c.cur[k].timeline){if(p.date>from&&p.date<=today&&!have.has(p.date)){have.add(p.date);out.push({date:p.date,...portfolioAt(k,p.date,bankId)})}}}
   out.sort((a,b)=>a.date.localeCompare(b.date));
   return out;
  }
  /* desde cuándo el portafolio es comparable: antes de esa fecha existían tarjetas cuyo límite no está registrado */
  function completeFrom(k){
   let d=null;
   for(const c of history){if(c.sharedWith||!c.cur[k])continue;const known=c.cur[k].firstDate,exists=c.acquired||known;
    if(ym(exists)<ym(known)&&(!d||known>d))d=known}
   return d;
  }
  function periodGrowth(k,period){
   const s=series(k,period);if(s.length<2)return null;
   const a=s[0].value,b=s[s.length-1].value;
   const cf=completeFrom(k);
   return {from:s[0].date,to:s[s.length-1].date,start:a,end:b,delta:cents(b-a),pct:a>0?(b-a)/a*100:null,multiple:a>0?b/a:null,partial:!!cf&&s[0].date<cf,completeFrom:cf};
  }
  function monthlyAnnual(k){
   const now=portfolioAt(k,today).value,m1=portfolioAt(k,monthEnd(addMonths(today,-1))).value,y1=portfolioAt(k,addMonths(today,-12)).value;
   const f=firstDate(k),first=f?portfolioAt(k,f).value:0;
   return {current:now,monthly:cents(now-m1),annual:cents(now-y1),cumulative:cents(now-first),firstDate:f,first};
  }

  /* entidades */
  const bankIds=[...new Set(cardModels.map(c=>c.bankId))];
  const banks=bankIds.map(id=>{
   const cs=cardModels.filter(c=>c.bankId===id),rel=relStart[id]||null,tenure=rel?monthsBetween(rel,today):null;
   const per={};
   for(const k of KS){
    const own=cs.filter(c=>c.cur[k]&&!c.sharedWith);if(!own.length){per[k]=null;continue}
    const current=sum(own.map(c=>c.cur[k].current)),initial=sum(own.map(c=>c.cur[k].initial));
    const ups=own.flatMap(c=>c.cur[k].changes.filter(x=>x.up));
    const last=ups.map(u=>u.date).sort().pop()||null;
    const first=own.map(c=>c.cur[k].firstDate).sort()[0];
    const spanM=monthsBetween(first,today)||0;
    per[k]={current,initial,growth:cents(current-initial),growthPct:initial>0?(current-initial)/initial*100:null,increases:ups.length,lastIncrease:last,monthsSinceIncrease:last?monthsBetween(last,today):null,
     maxCard:Math.max(...own.map(c=>c.cur[k].current)),perYearOfRelationship:tenure&&tenure>=6?current/(tenure/12):null,observedMonths:spanM,
     confirmed:own.every(c=>c.cur[k].confirmed),firstDate:firstDate(k,id),startValue:(()=>{const f=firstDate(k,id);return f?portfolioAt(k,f,id).value:0})(),
     closedCards:closedModels.filter(c=>c.bankId===id&&c.cur[k]).length};
   }
   const top=cs.reduce((b,c)=>c.tierRank>b.tierRank?c:b,cs[0]);
   return {id,name:cs[0].bank,cards:cs.map(c=>c.id),cardCount:cs.length,relationshipStart:rel,tenure,topTier:top.tier,topTierRank:top.tierRank,per};
  });
  for(const k of KS){
   const tot=sum(banks.map(b=>b.per[k]?b.per[k].current:0)),gr=sum(banks.map(b=>b.per[k]?Math.max(0,b.per[k].growth):0));
   for(const b of banks)if(b.per[k]){b.per[k].share=tot>0?b.per[k].current/tot*100:0;b.per[k].growthShare=gr>0?Math.max(0,b.per[k].growth)/gr*100:null}
  }
  const ranking=k=>banks.filter(b=>b.per[k]).sort((a,b)=>b.per[k].current-a.per[k].current);
  /* entidades con las que ya no tienes tarjetas: forman parte de tu historia, no del ranking ni de las estrategias */
  const formerBanks=[...new Set(closedModels.map(c=>c.bankId))].filter(id=>!bankIds.includes(id)).map(id=>{
   const cs=closedModels.filter(c=>c.bankId===id),rel=relStart[id]||null,end=cs.map(c=>c.closedOn).sort().pop();
   const per={};
   for(const k of KS){const own=cs.filter(c=>c.cur[k]);if(!own.length){per[k]=null;continue}
    const f=firstDate(k,id),pts=series(k,'all',id),ups=own.flatMap(c=>c.cur[k].changes.filter(x=>x.up)),last=ups.map(u=>u.date).sort().pop()||null;
    per[k]={current:0,startValue:f?portfolioAt(k,f,id).value:0,firstDate:f,peak:pts.length?Math.max(...pts.map(p=>p.value)):0,increases:ups.length,lastIncrease:last,closedCards:own.length,share:0}}
   return {id,name:bankName(id)!=='Entidad sin nombre'?bankName(id):cs[0].bank,former:true,cards:[],cardCount:0,closedCount:cs.length,relationshipStart:rel,relationshipEnd:end,tenure:rel&&end?monthsBetween(rel,end):null,per};
  });

  const coverage={cards:cardModels.length,withAcquired:cardModels.filter(c=>c.acquired).length,
   withHistory:cardModels.filter(c=>CUR.some(k=>c.cur[k]&&c.cur[k].timeline.length>1)).length,
   approxOnly:cardModels.filter(c=>CUR.some(k=>c.cur[k])&&CUR.every(k=>!c.cur[k]||c.cur[k].timeline.every(p=>!p.confirmed))).length,
   shared:cardModels.filter(c=>c.sharedWith).length};

  /* viver Estratega: recomendaciones accionables sobre las entidades vigentes; solo usa límites e historial registrados */
  function strategies(k){
   const bs=banks.filter(b=>b.per[k]),out=[],fmt=v=>SYM[k]+Math.round(v).toLocaleString('es-DO');
   const add=x=>{x.priority=x.score>=75?'alta':x.score>=55?'media':'baja';out.push(x)};
   for(const b of bs){
    const p=b.per[k],peer=bs.filter(o=>o.id!==b.id&&o.per[k].current>p.current*1.2).sort((x,y)=>y.per[k].current-x.per[k].current)[0];
    if(peer&&b.tenure!==null){
     const older=peer.tenure===null||b.tenure>peer.tenure,ev=evidenceOf(p.confirmed&&peer.per[k].confirmed,(older?1:0)+1+(p.increases?1:0));
     add({id:'ant-'+b.id,type:older?'Antigüedad':'Condiciones',bankId:b.id,entity:b.name,
      situation:`${b.name} te otorga ${fmt(p.current,k)}${older?' pese a '+yearsTxt(b.tenure)+' de relación':''}; ${peer.name} te otorga ${fmt(peer.per[k].current,k)}.`,
      move:`Pide a ${b.name} una revisión formal de tu línea${peer.topTierRank>b.topTierRank?' y de categoría':''}, con tu historial y el límite de ${peer.name} como referencia.`,
      target:`Acercar el límite a ${fmt(peer.per[k].current,k)}.`,evidence:ev,why:ev==='alta'?'Límites y antigüedad confirmados.':'Parte del historial es aproximado o manual.',
      score:60+Math.min(20,Math.round((peer.per[k].current/p.current-1)*20))+(older?8:0)});
    }else{
     const since=p.monthsSinceIncrease!==null?p.monthsSinceIncrease:(p.observedMonths>=12?p.observedMonths:null);
     if(since!==null&&since>=12)add({id:'stall-'+b.id,type:'Sin incrementos',bankId:b.id,entity:b.name,
      situation:`${p.lastIncrease?'Último aumento en '+b.name+': '+monthName(p.lastIncrease):'Sin aumentos registrados en '+b.name}; van ${since} meses. Límite actual: ${fmt(p.current,k)}.`,
      move:'Solicita una revisión de límite indicando el tiempo transcurrido y tu antigüedad.',target:'Un ajuste moderado en línea con tu historial real.',
      evidence:evidenceOf(p.confirmed,p.increases),why:p.lastIncrease?'Basado en tus aumentos registrados.':'Sin aumentos registrados: evidencia limitada.',score:50+Math.min(20,since-12)});
    }
   }
   const rk=bs.slice().sort((a,b)=>b.per[k].current-a.per[k].current);
   if(rk.length>=2&&rk[0].per[k].share>=75)add({id:'div',type:'Concentración',bankId:rk[1].id,entity:rk[1].name,
    situation:`${rk[0].name} concentra el ${Math.round(rk[0].per[k].share)} % de tu capacidad.`,
    move:`Cuando tengas una necesidad concreta, prioriza la revisión de tu línea en ${rk[1].name} antes de buscar una entidad nueva.`,target:'Bajar la concentración sin abrir productos que no necesitas.',evidence:'alta',why:'Calculado con tus límites vigentes.',score:52});
   for(const b of bs){const better=bs.filter(o=>o.id!==b.id&&o.topTierRank>b.topTierRank).sort((x,y)=>y.topTierRank-x.topTierRank)[0];
    if(better&&!out.some(x=>x.bankId===b.id&&x.type!=='Concentración'))add({id:'tier-'+b.id,type:'Categoría',bankId:b.id,entity:b.name,
     situation:`Tu mejor tarjeta en ${b.name} es ${tierName(b.topTier)}; ${better.name} ya te asignó ${tierName(better.topTier)}.`,
     move:`Pide a ${b.name} migrar a una categoría equivalente a la que ya tienes en ${better.name}.`,target:`Categoría ${tierName(better.topTier)} o equivalente.`,evidence:'alta',why:'Categorías de tus tarjetas registradas.',score:56})}
   return out.sort((a,b)=>b.score-a.score);
  }
  const model={today,fx,currencies:KS,closedCards:closedModels,history,formerBanks,cards:cardModels,banks,ranking,series,periodGrowth,completeFrom,monthlyAnnual,coverage,bankName,valueAt,portfolioAt,strategies};
  model.insights=insights(model).filter(x=>x.evidence!=='baja');
  return model;
 }

 const fmt=(v,k)=>SYM[k]+Math.round(num(v)).toLocaleString('es-DO'),pct=v=>(v>0?'+':'')+(Math.round(v*10)/10).toLocaleString('es-DO')+' %';
 /* Vive Contextual · conclusiones, cada una con su nivel de evidencia */
 function insights(M){
  const out=[];let curK=null;const add=x=>out.push({cur:curK,...x});
  for(const k of CUR){curK=k;
   const bs=M.banks.filter(b=>b.per[k]);if(!bs.length)continue;
   const cf=M.completeFrom(k),gAll=M.periodGrowth(k,'all');
   let g=gAll;
   if(gAll&&cf&&gAll.from<cf){const a=M.portfolioAt(k,cf).value,b=gAll.end;g=a>0?{from:cf,to:gAll.to,start:a,end:b,multiple:b/a}:null}
   if(g&&g.multiple&&g.multiple>=1.5&&monthsBetween(g.from,g.to)>=6){
    const span=monthsBetween(g.from,g.to);
    add({id:'mult-'+k,kind:'evolucion',tone:'good',title:`Tu capacidad crediticia en ${SYM[k]} se ha multiplicado por ${(Math.round(g.multiple*10)/10).toLocaleString('es-DO')} en ${yearsTxt(span)}`,
     body:`Pasó de ${fmt(g.start,k)} a ${fmt(g.end,k)} desde ${monthName(g.from)}, sin contar dos veces los límites compartidos${cf?'; se mide desde que todas tus tarjetas tienen límite registrado':''}.`,evidence:evidenceOf(bs.every(b=>b.per[k].confirmed),bs.length),score:70});
   }
   /* entidad joven con más capacidad que la relación antigua */
   const dated=bs.filter(b=>b.tenure!==null);
   for(const old of dated)for(const young of dated){
    if(old.id===young.id)continue;
    if(old.tenure-young.tenure>=12&&young.per[k].current>=old.per[k].current*1.2)
     add({id:`young-${k}-${young.id}-${old.id}`,group:`young-${young.id}-${old.id}`,kind:'posicion',tone:'warn',title:`${young.name}, con menos antigüedad, te otorga más capacidad que ${old.name}`,
      body:`${young.name}: ${fmt(young.per[k].current,k)} en ${yearsTxt(young.tenure)} de relación. ${old.name}: ${fmt(old.per[k].current,k)} en ${yearsTxt(old.tenure)}.`,evidence:evidenceOf(old.per[k].confirmed&&young.per[k].confirmed,2),score:85,bankId:old.id});
   }
   for(const b of bs){
    const p=b.per[k];
    if(p.monthsSinceIncrease!==null&&p.monthsSinceIncrease>=12)
     add({id:`stall-${k}-${b.id}`,group:'stall-'+b.id,kind:'temporal',tone:'warn',title:`Llevas ${p.monthsSinceIncrease} meses sin incrementos en ${b.name} (${SYM[k]})`,body:`Último aumento registrado: ${monthName(p.lastIncrease)}. Límite actual: ${fmt(p.current,k)}.`,evidence:evidenceOf(p.confirmed,p.increases),score:60+Math.min(20,p.monthsSinceIncrease-12),bankId:b.id});
    else if(p.lastIncrease===null&&b.tenure!==null&&b.tenure>=12&&p.observedMonths>=12)
     add({id:`noinc-${k}-${b.id}`,group:'noinc-'+b.id,kind:'temporal',tone:'warn',title:`No hay aumentos registrados en ${b.name} en ${yearsTxt(p.observedMonths)} de historial (${SYM[k]})`,body:`Si hubo aumentos que no están en viver, incorpóralos al historial para que el análisis sea exacto.`,evidence:'baja',score:45,bankId:b.id});
   }
   if(bs.length>=2){
    const top=bs.filter(b=>b.per[k].growthShare!==null).sort((a,b)=>b.per[k].growthShare-a.per[k].growthShare)[0];
    if(top&&top.per[k].growthShare>=50)add({id:'gconc-'+k,kind:'riesgo',tone:'info',title:`El ${Math.round(top.per[k].growthShare)} % de tu crecimiento crediticio en ${SYM[k]} proviene de ${top.name}`,body:`Tu trayectoria depende en buena parte de una sola relación bancaria.`,evidence:evidenceOf(top.per[k].confirmed,bs.length),score:55,bankId:top.id});
    const conc=M.ranking(k)[0];
    if(conc&&conc.per[k].share>=60)add({id:'conc-'+k,kind:'riesgo',tone:'info',title:`${conc.name} concentra el ${Math.round(conc.per[k].share)} % de tus límites en ${SYM[k]}`,body:`Si esa entidad redujera su línea, tu capacidad total se vería afectada en la misma proporción.`,evidence:'alta',score:50,bankId:conc.id});
    const dyn=bs.filter(b=>b.per[k].growthPct!==null&&b.per[k].observedMonths>=6&&b.per[k].growth>0).map(b=>({b,rate:b.per[k].growthPct/(b.per[k].observedMonths/12)})).sort((x,y)=>y.rate-x.rate)[0];
    if(dyn)add({id:'dyn-'+k,group:'dyn-'+dyn.b.id,kind:'posicion',tone:'good',title:`${dyn.b.name} presenta el mayor dinamismo crediticio de tu portafolio (${SYM[k]})`,body:`Crecimiento de ${pct(dyn.b.per[k].growthPct)} en ${yearsTxt(dyn.b.per[k].observedMonths)} de historial (${pct(dyn.rate)} anual).`,evidence:evidenceOf(dyn.b.per[k].confirmed,dyn.b.per[k].increases),score:50,bankId:dyn.b.id});
    const oldest=dated.slice().sort((a,b)=>b.tenure-a.tenure)[0];
    const recent=dated.filter(b=>oldest&&b.id!==oldest.id&&b.per[k].growthPct!==null);
    if(oldest&&oldest.per[k].growthPct!==null&&recent.length&&recent.every(b=>b.per[k].growthPct>oldest.per[k].growthPct+10))
     add({id:'oldslow-'+k,group:'oldslow',kind:'posicion',tone:'warn',title:`Tu relación bancaria más antigua (${oldest.name}) crece menos que tus relaciones recientes`,body:`${oldest.name}: ${pct(oldest.per[k].growthPct)} acumulado frente a ${recent.map(b=>b.name+' '+pct(b.per[k].growthPct)).join(', ')}.`,evidence:evidenceOf(oldest.per[k].confirmed,recent.length+1),score:65,bankId:oldest.id});
   }
  }
  curK=null;
  /* trayectoria que respalda una solicitud (sin garantizar resultados) */
  for(const c of M.cards){const m=c.cur.DOP||c.cur.USD;const k=c.cur.DOP?'DOP':'USD';if(!m||c.sharedWith)continue;
   if(m.increases>=2&&(m.monthsSinceIncrease===null||m.monthsSinceIncrease>=6))
    add({id:'support-'+c.id,kind:'oportunidad',tone:'good',title:`Tu evolución en ${c.name} podría respaldar una solicitud de aumento`,body:`${m.increases} aumentos registrados (${fmt(m.initial,k)} → ${fmt(m.current,k)}); el último hace ${m.monthsSinceIncrease} meses. No garantiza la aprobación.`,evidence:evidenceOf(m.confirmed,m.increases),score:58,bankId:c.bankId});
  }
  /* calidad de los datos: reconocer lo que falta */
  const cv=M.coverage;
  if(cv.cards&&cv.withAcquired<cv.cards)add({id:'data-acq',kind:'datos',tone:'info',title:`${cv.cards-cv.withAcquired} de ${cv.cards} tarjetas no tienen mes de adquisición`,body:'Sin esa fecha no es posible medir su antigüedad ni compararla con otras entidades.',evidence:'alta',score:30});
  if(cv.cards&&cv.withHistory===0&&!M.history.some(c=>c.closed&&CUR.some(k=>c.cur[k]&&c.cur[k].changes.length)))add({id:'data-hist',kind:'datos',tone:'info',title:'Aún no hay cambios de límite registrados',body:'viver guarda cada cambio de límite desde ahora. Puedes incorporar aumentos anteriores como historial manual.',evidence:'alta',score:28});
  return mergeCurrencies(out).sort((a,b)=>b.score-a.score);
 }
 /* memoria: la misma conclusión en RD$ y US$ se comunica una sola vez (la segunda moneda se añade como detalle) */
 function mergeCurrencies(list){
  const seen=new Set(),by=new Map(),out=[];
  for(const x of list){
   if(seen.has(x.id))continue;seen.add(x.id);
   const g=x.group&&by.get(x.group);
   if(g){if(x.body!==g.body)g.body+=` En ${SYM[x.cur]||''}: ${x.body}`;g.title=g.title.replace(/\((RD\$|US\$)\)$/,'(RD$ y US$)').replace(' en RD$ ',' en RD$ y US$ ');if(g.cards&&x.cards)g.cards.push(...x.cards.map(c=>(SYM[x.cur]||'')+' · '+c));g.score=Math.max(g.score,x.score);continue}
   if(x.group)by.set(x.group,x);out.push(x);
  }
  return out;
 }


 const api={build,timeline,changesOf,valueAt,TIER_RANK,TIER_NAME,PERIODS,tierName,monthName,yearsTxt,cents,sum,monthsBetween};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.ViveCredito=api;
})(typeof window!=='undefined'?window:globalThis);
