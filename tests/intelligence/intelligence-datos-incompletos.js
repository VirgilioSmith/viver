'use strict';
/* viver Intelligence con datos incompletos o extremos (213 variantes de la instantánea): sin excepciones, sin «undefined/NaN» en el texto,
   sin hallazgos duplicados ni contradictorios. Uso: node tests/intelligence/intelligence-datos-incompletos.js (INTEL_BROWSER=webkit para Safari) */
const {chromium:_c,webkit:_w}=require('playwright');const chromium=process.env.INTEL_BROWSER==='webkit'?_w:_c;const open=require('../harness.js');
process.env.EXTRA_T="snap:()=>JSON.parse(JSON.stringify(vIntelSnapshot()))";
(async()=>{const b=await chromium.launch();delete process.env.TOUCH;const {p}=await open(b,1440,900);
const out=await p.evaluate(()=>{const base=window.__T.snap();const I=window.ViveIntelligence,D=window.ViveDiscovery;
 const clone=o=>JSON.parse(JSON.stringify(o));const res={casos:0,excepciones:[],numerosRaros:[],duplicados:[],contradicciones:[],claves:Object.keys(base)};
 const bad=v=>/NaN|undefined|Infinity|\[object Object\]|null(?![a-z])/.test(v);
 const mutate=[];
 // 1) quitar cada clave de primer nivel
 for(const k of Object.keys(base))mutate.push(['sin '+k,s=>{delete s[k]}]);
 // 2) cada clave a null / [] / {} / NaN / string
 for(const k of Object.keys(base))for(const [n,v] of [['null',null],['[]',[]],['{}',{}],['NaN',NaN],['texto','x']])mutate.push([k+'='+n,s=>{s[k]=v}]);
 // 3) arrays: elementos con campos rotos
 for(const k of Object.keys(base))if(Array.isArray(base[k])&&base[k].length)mutate.push([k+'[*] campos rotos',s=>{s[k]=s[k].map(x=>{const y={...x};for(const f of Object.keys(y)){if(typeof y[f]==='number')y[f]=NaN;else if(typeof y[f]==='string'&&/date|due|at$|from/i.test(f))y[f]='no-fecha'}return y})}]);
 mutate.push(['montos negativos y enormes',s=>{for(const k of Object.keys(s))if(Array.isArray(s[k]))s[k]=s[k].map(x=>{if(!x||typeof x!=='object')return x;const y={...x};for(const f of Object.keys(y))if(typeof y[f]==='number')y[f]=y[f]*-1e9;return y})}]);
 mutate.push(['today inválido',s=>{s.today='2026-13-45'}]);
 mutate.push(['vacío total',s=>{for(const k of Object.keys(s))if(Array.isArray(s[k]))s[k]=[]}]);
 const settings=(window.__viveIntel.state&&window.__viveIntel.state())||null;
 for(const [name,fn] of [['base',()=>{}],...mutate]){const s=clone(base);try{fn(s)}catch(_){}res.casos++;
  let r=null;try{r=I.analyze(s,settings)}catch(e){res.excepciones.push('analyze · '+name+' · '+String(e.message).slice(0,90));}
  if(r){const all=r.all||r.findings||[];const keys={};for(const f of all){const txt=[f.title,f.explanation,...(f.evidence||[]).map(e=>e.label+' '+e.value)].join(' | ');if(bad(txt))res.numerosRaros.push(name+' · '+f.rule+' · '+txt.slice(0,110));const k=f.key||f.id;if(keys[k])res.duplicados.push(name+' · '+k);keys[k]=1}
   const rules=new Set(all.map(f=>f.rule));if(rules.has('prd.budget-ok')&&rules.has('prd.budget-over'))res.contradicciones.push(name+' · budget ok+over')}
  try{if(D)D.discover(s,{})}catch(e){res.excepciones.push('discover · '+name+' · '+String(e.message).slice(0,90))}}
 res.numerosRaros=[...new Set(res.numerosRaros)];res.excepciones=[...new Set(res.excepciones)];return res});
console.log('casos:',out.casos);for(const k of ['excepciones','numerosRaros','duplicados','contradicciones']){console.log('== '+k+' ('+out[k].length+')');out[k].slice(0,25).forEach(x=>console.log('  '+x))}
const fallos=out.excepciones.length+out.numerosRaros.length+out.duplicados.length+out.contradicciones.length;
console.log(fallos?'\nFALLAN: '+fallos:'\nOK: '+out.casos+' variantes sin excepciones ni textos rotos');await b.close();process.exit(fallos?1:0)})();
