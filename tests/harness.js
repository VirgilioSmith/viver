const {chromium}=require('playwright');const fs=require('fs');
const SP=__dirname;
const mock=fs.readFileSync(__dirname+'/'+(process.env.MOCKFILE||'mock.js'),'utf8');
module.exports=async function open(b,w,h,pre){
  const ctx=await b.newContext(Object.assign({viewport:{width:w,height:h||900}},process.env.TOUCH?{hasTouch:true,isMobile:true,deviceScaleFactor:2}:{},process.env.TZID?{timezoneId:process.env.TZID}:{}));
  if(process.env.FREEZE)await ctx.addInitScript('(()=>{const R=Date,f=R.parse('+JSON.stringify(process.env.FREEZE)+');window.Date=class extends R{constructor(...a){a.length?super(...a):super(f)}static now(){return f}}})()');
  await ctx.route('**/*',r=>{const u=r.request().url();const ROOT=process.env.ROOT||require('path').resolve(__dirname,'..');
  if(/^https:\/\/[a-z0-9]+\.supabase\.co\//.test(u)&&module.exports.apiHandler)return module.exports.apiHandler(r);
  if(u.includes('supabase.js')&&!process.env.REALSB)return r.fulfill({body:mock,contentType:'application/javascript'});
  const m=u.match(/^http:\/\/localhost:8765\/([^?#]*)/);
  if(m){const f=ROOT+'/'+(m[1]||'index.html');
   if(!fs.existsSync(f))return r.fulfill({status:404,body:''});
   let body=fs.readFileSync(f);const ext=f.split('.').pop();const ct={html:'text/html',js:'application/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'}[ext]||'application/octet-stream';
   if(ext==='html'||ext==='js'){let t=body.toString('utf8');const L=t.split('\n');const k=L.findIndex(l=>l.includes('window.__viveCore=Object.freeze'));if(k>=0){const i=L.findIndex((l,j)=>j>k&&l==='})();');if(i>=0){L.splice(i,0,fs.readFileSync(__dirname+'/datos-demo.js','utf8'),"window.__T={rep:(k,e)=>v216Modal(k,e),mt:()=>{const d=new Date();return monthlyTotals(d.getFullYear(),d.getMonth()+1)},inv:()=>v99Invalidate(),cap:()=>v89DebtCapacity(),capx:d=>v89CapacityExplanation(d),dbg:()=>db,cs:(id,c)=>cardStatus(card(id),c),fn:{v41ValidIcon,cardConditionAt,cardHistoryData,cardConditionChanges,today,loanRateAt,v169CardCycleLedger,txDop,v144CurrentFx,rnd,plusMonths,diffDays,cutFor,lastCutAt,cardDue,monthDay,fullOriginalLoan,certProjection,getAccountBalance,v49LoanPeriodsPerMonth,v49LoanPeriodCount,v49LoanPeriodInsurance,v49LoanPeriodFee,v49LoanPeriodInterest,v900Round:typeof v900Round==='function'?v900Round:null,v45PayrollHistoricalRows,vExpMonth,v1500LifeData,v105Config,vFlowIncomeMonth,monthlyTotals,v43NormalizeCompanyDeductions},sync:()=>({active:f33Active,dirty:f33Dirty,saving:f33Saving,conflict:f33Conflict,rev:v405Revision,phase:f33Phase,wait:Math.max(v714NextWriteAt,v719BusyUntil())-Date.now(),state:f34SyncState,label:f34SyncLabel}),flush:()=>f33Flush(),unbackoff:()=>{v714NextWriteAt=0;v714NextReadAt=0;v715LastRevisionCheck=0;v719BusyMemoryUntil=0;try{localStorage.removeItem(v719BusyStorageKey)}catch(_){}},persist:()=>persist(),pull:()=>v10PullRemote(),boot(){db=migrateData(seedDemo());db.settings.theme=(window.__THEME||'light');if(window.__PALETTE){db.settings.paletteChoice=window.__PALETTE}if(window.__PALHEX){db.settings.paletteChoice='custom';db.settings.paletteHex=window.__PALHEX}f33User={id:'00000000-0000-0000-0000-000000000001'};f33Stamp='1';f33Ready();return f33Phase},go(pg){ui.page=pg;render()},openCardForm:()=>{if(!db.banks.some(b=>!b.archived))db.banks.push({id:uuid(),name:'Banco de prueba',archived:false});cardForm(null)},ui:()=>ui,catIcon:(k,c,sb)=>v255TaxonomyIconName(k,c,sb),cats:k=>Object.keys(categoryMap(k)),subs:(k,c)=>categoryMap(k)[c]||[]};");t=L.join('\n');}}body=Buffer.from(t);}
   if(m[1]==='src/app.js'&&process.env.RECONCILIATION_AUDIT)body=Buffer.from(body.toString('utf8').replace('window.__T={rep:','window.__T={ledger:id=>v265BalanceHTML(db.transactions.find(t=>t.id===id)),wealth:()=>v134WealthSnapshot(today()),rep:'));
   if(m[1]==='src/app.js'&&process.env.EXTRA_T)body=Buffer.from(body.toString('utf8').replace('window.__T={rep:','window.__T={'+process.env.EXTRA_T+',rep:'));
   if(m[1]==='src/app.js'&&process.env.MOVEMENTS_AUDIT)body=Buffer.from(body.toString('utf8').replace('window.__T={rep:','window.__T={personal:id=>personalBalance(personalLoan(id)),rep:'));
   return r.fulfill({body,contentType:ct});}
  return r.abort();});
  /* Las pruebas nunca abren Realtime contra el Supabase real (tokens falsos ensuciaban los registros de producción con MalformedJWT). */
  await ctx.addInitScript("(()=>{const W=window.WebSocket;window.WebSocket=function(u,p){if(/supabase\\.co/.test(String(u))){window.__wsIntentos=(window.__wsIntentos||0)+1;const o=new EventTarget();o.close=()=>{};o.send=()=>{};o.readyState=3;setTimeout(()=>{o.dispatchEvent(new Event('error'));o.onerror&&o.onerror(new Event('error'));o.onclose&&o.onclose(new Event('close'))},0);return o}return p===undefined?new W(u):new W(u,p)};window.WebSocket.CONNECTING=0;window.WebSocket.OPEN=1;window.WebSocket.CLOSING=2;window.WebSocket.CLOSED=3;window.WebSocket.prototype=W.prototype})()");
  await ctx.addInitScript('window.__THEME='+JSON.stringify(process.env.THEME||'light'));
  if(process.env.PALETTE)await ctx.addInitScript('window.__PALETTE='+JSON.stringify(process.env.PALETTE));
  if(process.env.PALHEX)await ctx.addInitScript('window.__PALHEX='+JSON.stringify(process.env.PALHEX));
  if(process.env.SAFE){const [t,bm]=process.env.SAFE.split(',');await ctx.addInitScript(`document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.id='__safe';st.textContent='html{--v954-safe-top:${t}px!important;--v954-safe-bottom:${bm}px!important}@media(max-width:790px){.shell{padding-top:calc(66px + ${t}px)!important}}';document.head.appendChild(st)})`)}
  if(process.env.KB)await ctx.addInitScript({path:__dirname+'/kbinit.js'});
  if(pre)await pre(ctx);
  const p=await ctx.newPage();
  await p.goto('http://localhost:8765/index.html',{waitUntil:'load'});await p.waitForTimeout(2500);
  if(!process.env.NOBOOT){await p.evaluate(()=>window.__T.boot());await p.waitForTimeout(1200);}
  return {ctx,p};
};
if(require.main===module)(async()=>{
 const b=await chromium.launch();const [w,pg,expr]=[+process.argv[2],process.argv[3],process.argv[4]];
 const {p}=await module.exports(b,w);
 await p.evaluate(pg=>window.__T.go(pg),pg);await p.waitForTimeout(600);
 console.log(await p.evaluate(expr));
 await b.close();
})();
