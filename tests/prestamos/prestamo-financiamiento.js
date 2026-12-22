/* Auditoría del financiamiento de préstamos: monto solicitado, gastos de cierre, seguros, desembolso neto
   y costo total, con integración a Patrimonio, Compromisos, Horizonte, Movimientos y Analítica (datos ficticios). */
async function exerciseFinancing() {
 const T=window.__T;const num=v=>Number(v)||0;
 const near=(a,b,label,tol=0.011)=>{if(Math.abs(a-b)>tol)throw Error(label+' · esperado '+b+', obtenido '+a)};
 const check=(a,b,label)=>{if(a!==b)throw Error(label+' · esperado '+b+', obtenido '+a)};
 const db=T.dbg();
 for(const key of ['transactions','loans','cards','personalLoans','recurring','incomeSchedules','certificates'])db[key]=[];
 db.banks=[{id:'banco-prueba',name:'Banco de prueba'}];
 db.accounts=[{id:'cta',name:'Cuenta DOP',bankId:'banco-prueba',currency:'DOP',kind:'checking',opening:50000,opened:'2020-01-01'}];
 db.settings.fx=60;T.inv();
 const date=T.fn.today(),year=+date.slice(0,4),month=+date.slice(5,7);
 const form=()=>document.getElementById('loanForm');
 const field=(name,value)=>{const i=form().elements[name];i.value=value;i.dispatchEvent(new Event('change',{bubbles:true}))};
 const step=()=>document.querySelector('#loanForm [data-v87-next]').click();
 const save=()=>{step();step();form().requestSubmit();if(form())throw Error('Guardado rechazado: '+document.getElementById('modal-root').innerText.slice(-400))};
 const rejects=(label)=>{step();step();form().requestSubmit();if(!form())throw Error(label+' · debía rechazarse');};
 const pmt=(p,annual,n)=>{const r=annual/1200;return p*r/(1-Math.pow(1+r,-n))};
 const open=(name,ccy='DOP')=>{T.openLoan(null,'banco-prueba');field('name',name);field('currency',ccy);field('rate','12');field('termCount','12')};

 /* A · Normal: 3% cierre financiado, gastos admin descontados, seguro único pagado directamente. */
 open('Normal con cierre');
 field('requestedAmount','100000');field('closingCostPct','3');field('closingCostMode','financed');
 field('adminFees','500');field('adminFeesMode','deducted');
 field('insuranceKind','vida');field('insuranceCharge','upfront');field('insuranceBasis','percent');field('insuranceValue','1');field('insuranceUpfrontMode','paid');
 field('disbursementAccountId','cta');
 check(form().elements.principal.value,'103000','Monto total financiado = solicitado + cierre');
 save();
 const A=db.loans[0];
 check(A.principal,103000,'Base de amortización');check(A.requestedAmount,100000,'Monto solicitado');
 check(A.closingCostAmount,3000,'Gastos de cierre calculados');check(A.netDisbursed,99500,'Neto desembolsado');
 check(A.insuranceUpfrontAmount,1000,'Seguro único');check(A.paidDirectCosts,1000,'Pagado directamente');
 check(A.insuranceMonthly,0,'El seguro único no se duplica como recurrente');
 const orig=T.original(A);
 near(orig.installment,pmt(103000,12,12),'Cuota sobre el capital financiado');
 near(orig.rows.reduce((a,r)=>a+r.principal,0),103000,'La amortización suma el capital financiado');
 check(orig.rows.at(-1).balance,0,'Saldo final cero');
 const cost=T.cost(A);
 near(cost.total,orig.interest+3000+500+1000,'Costo total = intereses + cierre + admin + seguro');
 near(cost.payments+500+1000-100000,cost.total,'Costo total = pagos + descontado + directo − solicitado');
 const disb=db.transactions.find(t=>t.loanId===A.id);
 check(disb.type,'loan_disbursement','Desembolso registrado');check(disb.amount,99500,'La cuenta recibe el neto');
 check(T.fn.getAccountBalance(db.accounts[0]),149500,'Saldo de la cuenta');
 check(T.wealth(date,'DOP').loans,103000,'Patrimonio: pasivo = capital financiado');
 check(T.commitments(A.firstDue.slice(0,7)).some(x=>x.ref===A.id),true,'Compromisos incluye la cuota');
 check(T.horizon('DOP').obligations.some(x=>x.kind==='loan'&&x.name===A.name),true,'Horizonte incluye la cuota');
 check(T.advancedMonth(year,month).income,0,'Analítica: el desembolso no es ingreso');
 check(db.transactions.length,1,'Sin movimientos duplicados');

 /* A2 · Paso 2: el seguro y los cargos viven con el monto solicitado; la cuota se elige entre calculada y exacta. */
 open('Orden y cuota');
 const panels2=[...form().querySelectorAll(':scope > .form-grid > .v83-loan-form-panel')];
 check(Boolean(panels2[0].querySelector('[name=insuranceKind]')),false,'El seguro ya no está en el paso 1');
 check(Boolean(panels2[1].querySelector('[name=insuranceKind]')),true,'El seguro está en el paso 2');
 check(Boolean(panels2[1].querySelector('[name=requestedAmount]')&&panels2[1].querySelector('[name=monthlyFee]')),true,'Monto solicitado y otros cargos en el paso 2');
 field('requestedAmount','60000');
 check(form().elements.currentInstallment.closest('label').hidden,true,'Cuota exacta oculta por defecto');
 check(form().elements.currentInstallment.value,'0','Por defecto se usa la cuota calculada');
 const calcTxt=form().querySelector('[data-v1295="quotaCalc"]').textContent;check(/RD\$/.test(calcTxt),true,'La cuota calculada se muestra');
 form().querySelector('[data-v1295-quota="exact"]').click();
 check(form().elements.currentInstallment.closest('label').hidden,false,'Cuota exacta visible al elegirla');
 check(num(form().elements.currentInstallment.value)>0,true,'La cuota exacta parte de la calculada');
 form().querySelector('[data-v1295-quota="calc"]').click();
 check(form().elements.currentInstallment.value,'0','Volver a la calculada restablece 0 = calcular');
 form().querySelector('[data-v1295-quota="exact"]').click();field('currentInstallment','5500.25');
 field('name','Cuota exacta');save();
 const Q=db.loans.at(-1);check(Q.currentInstallment,5500.25,'La cuota exacta se guarda');check(Q.principal,60000,'El capital sale del monto solicitado');
 db.loans.pop();

 /* B · Consumo: cierre financiado y seguro recurrente en % mensual; el gasto incluye lo financiado. */
 open('Consumo con seguro');field('loanKind','consumption');field('consumptionCategory','Tecnología');
 field('consumptionSubcategory',T.subs('gasto','Tecnología')[0]);
 field('requestedAmount','50000');field('closingCostPct','2');
 field('insuranceKind','vida');field('insuranceCharge','monthly');field('insuranceBasis','percent');field('insuranceValue','0.1');
 save();
 const B=db.loans[1],expB=db.transactions.find(t=>t.loanId===B.id);
 check(B.principal,51000,'Consumo: capital financiado');near(B.insuranceMonthly,50,'Seguro recurrente 0.1% del solicitado');
 check(expB.amount,51000,'Consumo: el gasto refleja la deuda real');check(expB.accountId,'','Consumo no mueve efectivo');
 const oB=T.original(B);near(oB.insurance,50*12,'Seguro recurrente según frecuencia (12 meses)');
 check(oB.rows.every(r=>Math.abs(r.insurance-50)<.011),true,'Seguro en cada cuota mensual');
 near(oB.rows.reduce((a,r)=>a+r.principal,0),51000,'Seguro recurrente no altera el capital');

 /* C · Consumo no admite gastos descontados (ni desde el formulario ni desde el guardado). */
 open('Consumo sin descuento');field('loanKind','consumption');field('consumptionCategory','Tecnología');
 field('consumptionSubcategory',T.subs('gasto','Tecnología')[0]);field('requestedAmount','10000');field('adminFees','100');
 check([...form().elements.adminFeesMode.options].find(o=>o.value==='deducted').disabled,true,'Opción descontado deshabilitada en consumo');
 save();
 const C=db.loans[2];check(C.adminFeesMode,'financed','Consumo: gasto administrativo financiado');check(C.principal,10100,'Consumo: capital incluye el gasto financiado');
 let threw=false;try{T.fentry({loanKind:'consumption',requestedAmount:'1000',adminFees:'50',adminFeesMode:'deducted'},null,{insuranceKind:'none',paymentFrequency:'monthly'})}catch(_){threw=true}
 check(threw,true,'El guardado rechaza descuento en consumo');
 threw=false;try{T.fentry({loanKind:'normal',requestedAmount:'',closingCostPct:'2'},null,{insuranceKind:'none',paymentFrequency:'monthly'})}catch(_){threw=true}
 check(threw,true,'No se calculan gastos sin monto solicitado');
 threw=false;try{T.fentry({loanKind:'normal',requestedAmount:'100',adminFees:'100',adminFeesMode:'deducted'},null,{insuranceKind:'none',paymentFrequency:'monthly'})}catch(_){threw=true}
 check(threw,true,'El desembolso neto debe ser positivo');

 /* H · Préstamo de consumo: la subcategoría es opcional; basta elegir la categoría. */
 open('Solo categoría');field('loanKind','consumption');field('consumptionCategory','Tecnología');
 check(form().elements.consumptionSubcategory.required,false,'Subcategoría no obligatoria');
 field('requestedAmount','8000');save();
 const H=db.loans.at(-1),expH=db.transactions.find(t=>t.loanId===H.id);
 check(expH.category,'Tecnología','Gasto con la categoría elegida');check(expH.subcategory,'','Gasto sin subcategoría');
 check(T.advancedMonth(year,month).expenseBy['Tecnología']>=8000,true,'Analítica agrupa la compra en la categoría');

 /* D · Seguro recurrente por cuota en préstamo quincenal. */
 open('Quincenal');field('paymentFrequency','semi_monthly');field('requestedAmount','20000');
 field('insuranceKind','vida');field('insuranceCharge','per_payment');field('insuranceBasis','amount');field('insuranceValue','10');
 field('disbursementAccountId','cta');save();
 const D=db.loans[4];check(D.insuranceMonthly,20,'Seguro por cuota ×2 cuotas al mes');
 const oD=T.original(D);check(oD.rows.every(r=>Math.abs(r.insurance-10)<.011),true,'Seguro de 10 en cada cuota quincenal');
 near(oD.rows.reduce((a,r)=>a+r.principal,0),20000,'Capital intacto con seguro por cuota');

 /* E · Préstamo anterior sin datos de cierre: ningún porcentaje retroactivo. */
 db.loans.push({id:'legacy',name:'Heredado',bankId:'banco-prueba',bank:'Banco de prueba',currency:'DOP',openingMode:'new',principal:30000,rate:18,months:24,termUnit:'months',paymentFrequency:'monthly',insuranceKind:'vida',insuranceMonthly:75,monthlyFee:0,currentInstallment:0,firstDue:T.fn.plusMonths(date,1),currentRate:18,rateEffectiveFrom:date,postingMode:'confirm',installmentHistory:[],conditionHistory:[],loanKind:'normal'});
 const before=JSON.stringify(db.loans.at(-1));
 T.openLoan('legacy','banco-prueba');
 check(form().elements.requestedAmount.value,'30000','Heredado: el monto solicitado muestra el capital del contrato');
 save();
 const L=db.loans.find(x=>x.id==='legacy');
 check(L.principal,30000,'Heredado conserva el capital');check(L.insuranceMonthly,75,'Heredado conserva el seguro');
 check(L.requestedAmount,undefined,'Heredado no recibe costos inventados');check(T.cost(L),null,'Sin desglose de costo sin datos registrados');
 check(L.currentRate,18,'Heredado conserva la tasa');
 void before;

 /* G · Invariantes del motor de amortización en una malla de condiciones. */
 let combos=0;
 for(const rate of [0,9.5,24])for(const months of [6,36])for(const freq of ['monthly','semi_monthly'])for(const [ins,fee] of [[0,0],[40,15]]){
  const l={id:'g'+combos,principal:75000,rate,months,paymentFrequency:freq,termUnit:'months',firstDue:'2030-01-15',insuranceMonthly:ins,monthlyFee:fee,currentInstallment:0,currentRate:rate,rateEffectiveFrom:'2030-01-01'};
  const o=T.original(l),per=freq==='semi_monthly'?2:1,r=rate/1200/per,n=months*per;
  check(o.rows.length,n,`Cuotas previstas (${rate}%/${months}m/${freq})`);
  near(o.rows.reduce((a,x)=>a+x.principal,0),75000,'Capital amortizado = capital',0.02);
  check(o.rows.at(-1).balance,0,'Saldo final cero');
  let bal=75000;
  for(const x of o.rows){
   near(x.interest,Math.round(bal*r*100)/100,'Interés = saldo × tasa del período',0.011);
   near(x.payment,x.principal+x.interest+x.insurance+x.fee,'Pago = capital + interés + seguro + cargos',0.011);
   bal=x.balance;
  }
  near(o.rows.reduce((a,x)=>a+x.insurance,0),ins*months,'Seguro total = mensual × meses',0.02);
  near(o.rows.reduce((a,x)=>a+x.fee,0),fee*months,'Cargos totales = mensual × meses',0.02);
  near(o.interest,o.rows.reduce((a,x)=>a+x.interest,0),'Intereses totales',0.02);
  const pm=rate===0?75000/n:75000*r/(1-Math.pow(1+r,-n));near(o.installment,pm,'Cuota nivelada',0.011);
  combos++;
 }
 check(combos,24,'Combinaciones auditadas');

 /* F · Con pagos registrados el contrato queda protegido. */
 T.post({type:'loan_payment',date,loanId:A.id,accountId:'cta',currency:'DOP',sourceAmount:'',amount:String(Math.round(orig.installment)),principal:String(Math.round(orig.installment)-1030),interest:'1030',fee:'0',insurance:'0',paymentKind:'regular',paymentChannel:'presencial',note:'Pago'});
 T.openLoan(A.id,'banco-prueba');
 check(form().elements.requestedAmount.disabled,true,'Pagos: monto solicitado protegido');
 save();
 const A2=db.loans.find(x=>x.id===A.id);
 check(A2.principal,103000,'Pagos: capital protegido');check(A2.netDisbursed,99500,'Pagos: neto conservado');
 check(db.transactions.find(t=>t.id===disb.id).amount,99500,'Pagos: desembolso intacto');
}
if(typeof module!=='undefined')module.exports=exerciseFinancing;
if(typeof require!=='undefined'&&require.main===module){
 const open=require('../harness');
 const engine=process.env.LOANS_BROWSER||'chromium';
 process.env.EXTRA_T=['openLoan:loanForm','post:saveTx','wealth:(date,ccy)=>v134WealthSnapshot(date,null,ccy)','horizon:vHz','commitments:v99PendingForPeriod','advancedMonth:vAdvMonth','original:fullOriginalLoan','cost:loanCostBreakdown','fentry:loanFinancingEntry'].join(',');
 (async()=>{
  const browser=await require('playwright')[engine].launch();
  try{
   for(const [width,theme] of [[390,'black'],[1440,'light']]){
    process.env.TOUCH=width===390?'1':'';process.env.THEME=theme;
    const {ctx,p}=await open(browser,width,900);
    try{await p.evaluate(exerciseFinancing);console.log('Financiamiento de préstamos · '+engine+' · '+width+' px · OK')}finally{await ctx.close()}
   }
  }finally{await browser.close()}
 })().catch(error=>{console.error(error);process.exitCode=1});
}
