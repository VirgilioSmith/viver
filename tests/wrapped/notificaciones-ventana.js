'use strict';
/* Notificaciones inteligentes (datos simulados, fecha fija 2-dic-2026, America/Santo_Domingo).
   Ventana por tipo (1/3/7 días, máx. 7), etapas preventiva → próxima → urgente → vencida, resolución automática (pago, cancelación,
   cambio de fecha), una sola alerta por obligación, fondos insuficientes, grupos del centro y contador de no leídas. Uso: node tests/wrapped/notificaciones-ventana.js (NOTIF_BROWSER=webkit) */
const {chromium,webkit}=require('playwright');const open=require('../harness.js');
process.env.EXTRA_T="x:{vnItems,vnLead,vnSetRead,v99Invalidate,uuid,today,personalBalance}";
const clock=iso=>async c=>{await c.clock.install({time:new Date(iso)})};
let n=0;const fails=[];const ok=(c,m)=>{n++;if(!c)fails.push(m)};const eq=(a,e,m)=>{n++;if(a!==e)fails.push(`${m}: obtuvo ${JSON.stringify(a)} ≠ esperado ${JSON.stringify(e)}`)};
const SETUP=()=>{const db=window.__T.dbg(),x=window.__T.x;
 for(const k of ['cards','loans','transactions','recurring','personalLoans','certificates','budgets'])db[k].length=0;
 db.settings.notifRead={};delete db.settings.notifLead;
 db.accounts.length=0;db.accounts.push({id:'A',name:'Cuenta A',bank:'Banco X',currency:'DOP',kind:'checking',opening:10000000,opened:'2026-01-01'});
 const t=x.today();window.__ADD=(d)=>{const D=new Date(t+'T12:00:00Z');D.setUTCDate(D.getUTCDate()+d);return D.toISOString().slice(0,10)};
 x.v99Invalidate()};
const due=()=>window.__T.x.vnItems().filter(i=>i.id.startsWith('due:')).map(i=>({id:i.id,title:i.title,stage:i.stage,grp:i.grp,text:i.text,urgent:!!i.urgent}));
(async()=>{const b=await (process.env.NOTIF_BROWSER==='webkit'?webkit:chromium).launch();
 try{delete process.env.TOUCH;process.env.THEME='light';
  const {p}=await open(b,1440,900,clock('2026-12-02T10:00:00-04:00'));const errs=[];p.on('pageerror',e=>errs.push(e.message));
  const add=(name,d,amount=1000,extra={})=>p.evaluate(([name,d,amount,extra])=>{const db=window.__T.dbg(),x=window.__T.x;db.recurring.push({id:'R-'+name,name,category:'Servicios básicos',amount,currency:'DOP',source:'account:A',frequency:'monthly',nextDue:window.__ADD(d),active:true,subcategory:'',...extra});x.v99Invalidate()},[name,d,amount,extra]);
  const by=async()=>{const r=await p.evaluate(due);return Object.fromEntries(r.map(i=>[i.title,i]))};
  /* 1 · Ventana por defecto (suscripciones: 3 días) y con 7 días configurados */
  await p.evaluate(SETUP);
  for(const d of [90,30,15,8,7,3,1,0,-5])await add('D'+d,d);
  let m=await by();
  for(const d of [90,30,15,8,7])ok(!m['D'+d],`defecto: un compromiso a ${d} días NO genera notificación`);
  for(const d of [3,1,0,-5])ok(m['D'+d],`defecto: a ${d} días sí hay notificación`);
  eq(m.D3?.stage,'proxima','3 días → próxima');eq(m.D1?.stage,'urgente','1 día → urgente');eq(m.D0?.stage,'urgente','el día del vencimiento → urgente (prioritaria)');eq(m['D-5']?.stage,'vencida','vencida');
  eq(m.D3?.grp,'d3','grupo: próximos 3 días');eq(m.D1?.grp,'h24','grupo: próximas 24 horas');eq(m.D0?.grp,'today','grupo: hoy');eq(m['D-5']?.grp,'overdue','grupo: vencidas');
  await p.evaluate(()=>{window.__T.dbg().settings.notifLead={recurring:7};window.__T.x.v99Invalidate()});m=await by();
  eq(m.D7?.stage,'preventiva','con 7 días configurados: a 7 días → preventiva');eq(m.D7?.grp,'d7','grupo: próximos 7 días');for(const d of [90,30,15,8])ok(!m['D'+d],`7 días configurados: ${d} días sigue sin notificar`);
  await p.evaluate(()=>{window.__T.dbg().settings.notifLead={recurring:1};window.__T.x.v99Invalidate()});m=await by();
  ok(!m.D3&&!m.D7&&m.D1&&m.D0&&m['D-5'],'con 1 día configurado: solo hoy, mañana y vencidas');
  await p.evaluate(()=>{window.__T.dbg().settings.notifLead={recurring:99};window.__T.x.v99Invalidate()});m=await by();ok(!m.D8&&!m.D15,'valor de anticipación inválido (99) no amplía la ventana: se ignora y se usa el predeterminado');
  /* 2 · Predeterminados por naturaleza */
  const L=await p.evaluate(()=>['card','loan','personal','recurring'].map(k=>window.__T.x.vnLead(k)));eq(JSON.stringify(L),'[7,7,3,3]','ventanas predeterminadas: tarjeta 7, préstamo 7, personas 3, suscripciones 3');
  /* 3 · Ciclo de vida automático: cambio de fecha, pago, cancelación, sin duplicados */
  await p.evaluate(SETUP);await add('Netflix',6,800,{});await p.evaluate(()=>{window.__T.dbg().settings.notifLead={recurring:7};window.__T.x.v99Invalidate()});
  m=await by();eq(m.Netflix?.stage,'preventiva','ciclo: 6 días → preventiva');
  await p.evaluate(()=>{const db=window.__T.dbg();db.recurring[0].nextDue=window.__ADD(2);window.__T.x.v99Invalidate()});let r=await p.evaluate(due);
  eq(r.length,1,'ciclo: al cambiar la fecha hay UNA sola notificación (no se duplica)');eq(r[0].stage,'proxima','ciclo: al acercarse se actualiza a próxima');
  await p.evaluate(()=>{const db=window.__T.dbg();db.recurring[0].nextDue=window.__ADD(0);window.__T.x.v99Invalidate()});r=await p.evaluate(due);eq(r.length,1,'ciclo: hoy sigue siendo una sola');eq(r[0].stage,'urgente','ciclo: hoy → urgente');
  await p.evaluate(()=>{const db=window.__T.dbg();db.recurring[0].nextDue=window.__ADD(-2);window.__T.x.v99Invalidate()});r=await p.evaluate(due);eq(r[0].stage,'vencida','ciclo: sin pagar pasa a vencida y sigue visible');
  await p.evaluate(()=>{const db=window.__T.dbg();db.recurring[0].nextDue=window.__ADD(30);window.__T.x.v99Invalidate()});r=await p.evaluate(due);eq(r.length,0,'ciclo: al pagarse (próximo vencimiento lejano) la alerta se resuelve sola');
  await p.evaluate(()=>{const db=window.__T.dbg();db.recurring[0].nextDue=window.__ADD(1);window.__T.x.v99Invalidate()});r=await p.evaluate(due);eq(r.length,1,'ciclo: control: vuelve a aparecer dentro de la ventana');
  await p.evaluate(()=>{window.__T.dbg().recurring[0].active=false;window.__T.x.v99Invalidate()});r=await p.evaluate(due);eq(r.length,0,'ciclo: al cancelar el compromiso la alerta desaparece (el compromiso y su historial se conservan)');
  ok(await p.evaluate(()=>window.__T.dbg().recurring.length===1),'el compromiso original sigue existiendo');
  /* 4 · Lectura, contador y etapas: escalar vuelve a avisar; resueltas no cuentan */
  await p.evaluate(SETUP);await p.evaluate(()=>{window.__T.dbg().settings.notifLead={recurring:7};});await add('Luz',6,500);
  let u0=await p.evaluate(()=>window.__T.x.vnItems().filter(i=>i.id.startsWith('due:')&&!window.__T.dbg().settings.notifRead[i.id]).length);eq(u0,1,'contador: 1 no leída');
  await p.evaluate(()=>{const x=window.__T.x;x.vnSetRead(x.vnItems().map(i=>i.id),true)});eq(await p.evaluate(()=>window.__T.x.vnItems().filter(i=>i.id.startsWith('due:')&&!window.__T.dbg().settings.notifRead[i.id]).length),0,'contador: leída = 0');
  await p.evaluate(()=>{window.__T.dbg().recurring[0].nextDue=window.__ADD(1);window.__T.x.v99Invalidate()});eq(await p.evaluate(()=>window.__T.x.vnItems().filter(i=>i.id.startsWith('due:')&&!window.__T.dbg().settings.notifRead[i.id]).length),1,'al escalar de etapa la alerta vuelve a ser relevante (no leída)');
  await p.evaluate(()=>{window.__T.dbg().recurring[0].nextDue=window.__ADD(40);window.__T.x.v99Invalidate()});eq(await p.evaluate(()=>window.__T.x.vnItems().filter(i=>i.id.startsWith('due:')&&!window.__T.dbg().settings.notifRead[i.id]).length),0,'contador: una alerta resuelta no cuenta como pendiente');
  /* 5 · Fondos insuficientes suben la prioridad */
  await p.evaluate(SETUP);await p.evaluate(()=>{window.__T.dbg().settings.notifLead={recurring:7}});await add('Renta',6,30000);await add('Gimnasio',2,1000);
  m=await by();eq(m.Renta?.stage,'preventiva','fondos suficientes: 6 días → preventiva');ok(!/Fondos insuficientes/.test(m.Renta?.text||''),'fondos suficientes: sin advertencia');
  await p.evaluate(()=>{const db=window.__T.dbg();db.accounts[0].opening=20000;window.__T.x.v99Invalidate()});m=await by();
  eq(m.Renta?.stage,'proxima','fondos insuficientes: preventiva → próxima');ok(/Fondos insuficientes: faltan/.test(m.Renta?.text||''),'fondos insuficientes: advierte cuánto falta');
  eq(m.Gimnasio?.stage,'proxima','fondos suficientes para el gimnasio (1.000 de 20.000): sin escalar');
  /* 6 · Una sola alerta por obligación (varios vencimientos pendientes de la misma suscripción) y grupos */
  await p.evaluate(SETUP);await p.evaluate(()=>{window.__T.dbg().settings.notifLead={recurring:7}});await add('Seguro',-40,700,{frequency:'monthly'});
  r=await p.evaluate(due);eq(r.filter(i=>i.title==='Seguro').length,1,'una sola notificación activa por obligación aunque tenga varios vencimientos');
  /* 7 · Deuda con persona: pago parcial reduce el importe avisado */
  await p.evaluate(SETUP);
  await p.evaluate(()=>{const db=window.__T.dbg(),x=window.__T.x;const l={id:'PL',person:'Prueba',direction:'borrowed',principal:5000,currency:'DOP',accountId:'A',date:x.today(),dueDate:window.__ADD(2),note:'',openingMode:'new'};db.personalLoans.push(l);
   db.transactions.push({id:x.uuid(),created:'2026-12-02T10:00:00Z',type:'personal_issue',date:x.today(),amount:5000,currency:'DOP',personalLoanId:'PL',accountId:'A',note:'p',category:'Movimiento patrimonial'});x.v99Invalidate()});
  r=await p.evaluate(due);ok(r.length===1&&/5,000/.test(r[0].text),'persona: aviso con el saldo pendiente completo (5,000)');
  await p.evaluate(()=>{const db=window.__T.dbg(),x=window.__T.x;db.transactions.push({id:x.uuid(),created:'2026-12-02T11:00:00Z',type:'personal_settlement',date:x.today(),principal:2000,interest:0,amount:2000,currency:'DOP',personalLoanId:'PL',accountId:'A',note:'abono',category:'Movimiento patrimonial'});x.v99Invalidate()});
  r=await p.evaluate(due);ok(r.length===1&&/3,000/.test(r[0].text)&&!/5,000/.test(r[0].text),'persona: tras un pago parcial el aviso muestra el saldo restante (3,000)');
  await p.evaluate(()=>{const db=window.__T.dbg(),x=window.__T.x;db.transactions.push({id:x.uuid(),created:'2026-12-02T12:00:00Z',type:'personal_settlement',date:x.today(),principal:3000,interest:0,amount:3000,currency:'DOP',personalLoanId:'PL',accountId:'A',note:'resto',category:'Movimiento patrimonial'});x.v99Invalidate()});
  r=await p.evaluate(due);eq(r.length,0,'persona: liquidada del todo → alerta resuelta');
  /* 7b · Certificados (7/3/1), ingresos esperados (1 día) y resumen diario de movimientos por clasificar */
  await p.evaluate(SETUP);
  await p.evaluate(()=>{const db=window.__T.dbg(),x=window.__T.x;const mk=(id,d)=>db.certificates.push({id,name:'Cert '+id,bank:'Banco X',currency:'DOP',principal:50000,rate:8,startDate:'2026-01-01',maturityDate:window.__ADD(d),taxPct:10,payoutFrequency:'maturity',capitalMode:'already'});
   mk('c30',30);mk('c8',8);mk('c7',7);mk('c1',1);
   const inc=(id,d)=>db.incomeSchedules.push({id,name:'Nómina '+id,kind:'formal',currency:'DOP',accountId:'A',nextDue:window.__ADD(d),active:true});inc('i3',3);inc('i1',1);inc('i0',0);
   db.transactions.push({id:x.uuid(),created:'2026-12-02T09:00:00Z',date:x.today(),type:'expense',accountId:'A',amount:100,currency:'DOP',note:'sin cat'});x.v99Invalidate()});
  m=await by();
  ok(!m['Cert c30']&&!m['Cert c8'],'certificados a 30 y 8 días no generan aviso');ok(m['Cert c7']&&m['Cert c1'],'certificados a 7 y 1 día sí');eq(m['Cert c7']?.stage,'preventiva','certificado a 7 días → preventiva');eq(m['Cert c1']?.stage,'urgente','certificado a 1 día → urgente');
  ok(!m['Nómina i3'],'ingreso esperado a 3 días no avisa (ventana de 1 día)');ok(m['Nómina i1']&&m['Nómina i0'],'ingreso esperado de mañana y de hoy sí avisa');
  ok((await p.evaluate(()=>window.__T.x.vnItems().filter(i=>i.id.startsWith('classify:')).length))===1,'resumen diario: una sola notificación de movimientos por clasificar');
  /* 8 · Zona horaria America/Santo_Domingo: 23:30 locales (03:30 UTC del día siguiente) sigue siendo «hoy» */
  {const q=await open(b,1440,900,clock('2026-12-02T23:30:00-04:00'));await q.p.evaluate(SETUP);
   await q.p.evaluate(()=>{const db=window.__T.dbg(),x=window.__T.x;db.recurring.push({id:'Rz',name:'Zona',category:'Servicios básicos',amount:100,currency:'DOP',source:'account:A',frequency:'monthly',nextDue:'2026-12-03',active:true,subcategory:''});x.v99Invalidate()});
   let z=await q.p.evaluate(due);eq(z[0]?.grp,'h24','23:30 locales: vence mañana (próximas 24 horas), no hoy');
   await q.p.clock.setFixedTime(new Date('2026-12-03T00:05:00-04:00'));await q.p.waitForTimeout(1300);await q.p.evaluate(()=>window.__T.x.v99Invalidate());z=await q.p.evaluate(due);eq(z[0]?.grp,'today','00:05 locales: vence hoy')}
  ok(!errs.length,'sin errores de consola: '+errs.join('|'));
 }finally{await b.close()}
 if(fails.length){console.log('FALLAN',fails.length,'de',n);fails.forEach(f=>console.log(' ✕',f));process.exit(1)}console.log(`OK: Notificaciones inteligentes — ${n} comprobaciones`)})().catch(e=>{console.error(e);process.exit(1)});
