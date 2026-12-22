/* Regresión contable y del formulario de préstamos, con datos ficticios. */
async function exerciseLoans() {
 const T=window.__T;
 const check=(actual,expected,label)=>{
  if(actual!==expected)throw Error(label+' · esperado '+expected+', obtenido '+actual);
 };
 const db=T.dbg();
 for(const key of ['transactions','loans','cards','personalLoans','recurring','incomeSchedules','certificates'])db[key]=[];
 db.banks=[{id:'banco-prueba',name:'Banco de prueba'}];
 db.accounts=[
  {id:'prueba-dop',name:'Cuenta DOP',bankId:'banco-prueba',currency:'DOP',kind:'checking',opening:20000,opened:'2020-01-01'},
  {id:'prueba-usd',name:'Cuenta USD',bankId:'banco-prueba',currency:'USD',kind:'checking',opening:500,opened:'2020-01-01'}
 ];
 db.settings.fx=60;
 T.inv();
 const date=T.fn.today(),year=+date.slice(0,4),month=+date.slice(5,7);
 const field=(name,value)=>{
  const input=document.getElementById('loanForm').elements[name];
  input.value=value;
  input.dispatchEvent(new Event('change',{bubbles:true}));
 };
 const open=(id,name,currency)=>{
  T.openLoan(id,'banco-prueba');
  if(!id){field('name',name);field('currency',currency);field('principal','100');}
 };
 const step=()=>document.querySelector('#loanForm [data-v87-next]').click();
 const save=()=>{
  step();step();
  const form=document.getElementById('loanForm');
  check(form.classList.contains('v86-final-step'),true,'El formulario llega a confirmación');
  form.requestSubmit();
  if(document.getElementById('loanForm'))throw Error('Guardado rechazado: '+document.getElementById('modal-root').innerText.slice(-550));
 };

 open(null,'Compra de prueba','USD');
 check(document.getElementById('loanForm').elements.consumptionCategory.disabled,true,'Categoría oculta para préstamo normal');
 field('loanKind','consumption');
 step();
 check(document.querySelector('#loanForm [data-v87-step="0"]').getAttribute('aria-current'),'step','Falta la categoría de consumo');
 check(document.getElementById('loanForm').elements.consumptionSubcategory.required,false,'Subcategoría opcional');
 field('consumptionCategory','Tecnología');
 const sub=T.subs('gasto','Tecnología')[0];
 field('consumptionSubcategory',sub);
 save();
 const consumed=db.loans[0],original=db.transactions[0];
 check(consumed.loanKind,'consumption','Tipo persistido');
 check(original.loanAcquisition,true,'Compra vinculada al préstamo');
 check(original.date,date,'Reconocimiento en la fecha de adquisición');
 check(original.accountId,'','Compra no mueve efectivo');
 check(T.advancedMonth(year,month).expenseSubBy['Tecnología||'+sub],6000,'Compra en categoría y subcategoría');
 check(T.fn.getAccountBalance(db.accounts[1]),500,'El desembolso al comercio no incrementa ni reduce caja');

 open(consumed.id);
 save();
 check(db.transactions.length,1,'Editar conserva una sola compra');
 check(db.transactions[0].id,original.id,'Identidad del asiento después de editar');
 check(T.wealth(date,'USD').loans,100,'Patrimonio incluye el pasivo USD');
 check(T.wealth(T.minusDay(date),'USD').loans,0,'El pasivo empieza en la adquisición');
 check(T.commitments(consumed.firstDue.slice(0,7)).some(x=>x.ref===consumed.id),true,'La cuota de consumo aparece en compromisos');
 check(T.horizon('USD').obligations.some(x=>x.kind==='loan'&&x.name===consumed.name),true,'La cuota de consumo aparece en Horizonte');

 open(null,'Liquidez de prueba','DOP');
 field('principal','1200');
 field('disbursementAccountId','prueba-dop');
 save();
 const normal=db.loans[1];
 check(db.transactions[1].type,'loan_disbursement','Desembolso de financiación');
 check(T.fn.getAccountBalance(db.accounts[0]),21200,'El desembolso se refleja en la cuenta');
 check(T.wealth(date,'DOP').loans,1200,'Patrimonio incluye el pasivo DOP');
 check(T.horizon('DOP').liquidity,2120000,'Horizonte recibe el efectivo por la vía del saldo');
 check(T.horizon('DOP').monthlyIncomes.length,0,'Horizonte excluye el desembolso de ingresos');
 check(T.horizon('DOP').obligations.some(x=>x.kind==='loan'&&x.name===normal.name),true,'La cuota normal aparece en Horizonte');
 check(T.advancedMonth(year,month).income,0,'Analítica excluye el desembolso de ingresos');
 check(T.advancedMonth(year,month).cashOut,0,'La compra financiada no se cuenta como salida de efectivo');

 T.post({type:'loan_payment',date,loanId:consumed.id,accountId:db.accounts[1].id,currency:'USD',
  amount:'14.75',sourceAmount:'',principal:'10',interest:'3.25',fee:'1',insurance:'0.50',
  paymentKind:'regular',paymentChannel:'presencial',note:'Pago de prueba'});
 const analysis=T.advancedMonth(year,month);
 check(analysis.expenseSubBy['Tecnología||'+sub],6000,'El capital abonado no duplica el consumo');
 check(analysis.expenseSubBy['Deudas e intereses||Intereses de préstamo'],195,'Interés como gasto financiero');
 check(analysis.expenseSubBy['Deudas e intereses||Comisiones de deuda'],60,'Comisión como gasto financiero');
 check(analysis.expenseSubBy['Deudas e intereses||Seguro de préstamo'],30,'Seguro como gasto financiero');
 check(analysis.expense,6285,'Gasto total sin sumar la amortización');
 check(T.fn.getAccountBalance(db.accounts[1]),485.25,'La cuota completa reduce caja');
 check(T.wealth(date,'USD').loans,90,'Solo el capital de la cuota reduce el pasivo');
}

if(typeof module!=='undefined')module.exports=exerciseLoans;
if(typeof require!=='undefined'&&require.main===module){
 const open=require('../harness');
 const engine=process.env.LOANS_BROWSER||'chromium';
 process.env.EXTRA_T=[
  'openLoan:loanForm','post:saveTx','wealth:(date,ccy)=>v134WealthSnapshot(date,null,ccy)',
  'horizon:vHz','commitments:v99PendingForPeriod','advancedMonth:vAdvMonth','minusDay:date=>addDays(date,-1)'
 ].join(',');
 (async()=>{
  const browser=await require('playwright')[engine].launch();
  try{
   for(const [width,theme] of [[390,'black'],[1440,'light']]){
    process.env.TOUCH=width===390?'1':'';
    process.env.THEME=theme;
    const {ctx,p}=await open(browser,width,900);
    try{
     await p.evaluate(exerciseLoans);
     console.log('Préstamos · '+engine+' · '+width+' px · OK');
    }finally{await ctx.close();}
   }
  }finally{await browser.close();}
 })().catch(error=>{console.error(error);process.exitCode=1;});
}
