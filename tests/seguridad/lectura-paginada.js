/* VIVE · Lectura de la nube en páginas paralelas: con total exacto las páginas se piden hasta 6 a la vez y el resultado es idéntico
   a la lectura secuencial (sin total). Cliente REAL de Supabase contra un servidor simulado (sin red, datos simulados).
   Uso: node tests/seguridad/lectura-paginada.js  (LP_BROWSER=webkit para Safari) */
process.env.REALSB = '1'; process.env.NOBOOT = '1';
const { chromium, webkit } = require('playwright');
const open = require('../harness.js');
const { Servidor } = require('../lib-servidor.js');
const KEY = 'sb-sghlpmhiihmnaulibcja-auth-token';
const USER = { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'demo@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const N = 1500; let fails = 0, n = 0;
const check = (name, ok, extra = '') => { n++; if (!ok) fails++; console.log(`${ok ? '✓' : '✕'} ${name}${extra ? ' — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
function servidor(conTotal) {
  const st = { db: new Servidor(), vivas: 0, maxVivas: 0, valores: 0, conCount: 0 };
  st.db.exists = true; st.db.rev = 5;
  for (let i = 0; i < N; i++) st.db.items.set('transactions\u0000t' + i, { collection: 'transactions', record_id: 't' + i, position: i, data: { id: 't' + i, type: 'expense', amount: 100 + i, currency: 'DOP', date: '2026-12-01', description: 'Compra ' + i, category: 'Otros' } });
  st.handler = async route => {
    const req = route.request(), url = new URL(req.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range' };
    const json = (body, extra = {}) => route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json', ...extra }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const p = url.pathname;
    if (p === '/auth/v1/token') return json({ access_token: 'at', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'rt', user: USER });
    if (p === '/auth/v1/user') return json(USER);
    if (p.startsWith('/rest/v1/rpc/')) return json(st.db.rev);
    if (p.startsWith('/rest/v1/')) {
      const table = p.split('/').pop(), rg = (() => { const h = (req.headers()['range'] || '').match(/^(\d+)-(\d+)$/); if (h) return h; const o = url.searchParams.get('offset'), l = url.searchParams.get('limit'); return o != null && l != null ? [0, +o, +o + +l - 1] : null })(), objeto = /pgrst\.object/.test(req.headers()['accept'] || '');
      const pide = /count=exact/.test(req.headers()['prefer'] || '');
      const esValores = table === 'finance_values';
      if (esValores) { st.vivas++; st.maxVivas = Math.max(st.maxVivas, st.vivas); st.valores++; if (pide) st.conCount++; await wait(120); }
      const todo = st.db.read({ table, range: null, single: false, maybe: false }).data;
      const r = st.db.read({ table, range: rg ? [+rg[1], +rg[2]] : null, single: false, maybe: false });
      let data = r.data;
      if (esValores) st.vivas--;
      if (objeto) { data = Array.isArray(data) ? data[0] : data; if (data == null) return route.fulfill({ status: 406, headers: cors, body: JSON.stringify({ code: 'PGRST116', message: 'sin filas' }) }); }
      else if (data && !Array.isArray(data)) data = [data];
      const extra = rg && pide && conTotal && Array.isArray(todo) ? { 'content-range': `${rg[1]}-${Math.min(+rg[2], todo.length - 1)}/${todo.length}` } : {};
      return json(data, extra);
    }
    return route.fulfill({ status: 404, headers: cors, body: '{}' });
  };
  return st;
}
const semilla = () => JSON.stringify({ access_token: 'at', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'rt', user: USER });
async function correr(b, conTotal) {
  const st = servidor(conTotal); open.apiHandler = st.handler;
  const { p, ctx } = await open(b, 1280, 800);
  const t0 = Date.now();
  const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, semilla()]); await p.reload();
  for (let i = 0; i < 60; i++) { if (await p.evaluate(() => window.__f360Test?.ready())) break; await wait(300) }
  const r = await p.evaluate(() => { const t = window.__T.dbg().transactions || []; return { n: t.length, suma: t.reduce((s, x) => s + (x.amount || 0), 0), primero: t[0]?.id, ultimo: t[t.length - 1]?.id } });
  r.ms = Date.now() - t0; await ctx.close(); return { st, r, errs };
}
(async () => {
  const b = await (process.env.LP_BROWSER === 'webkit' ? webkit : chromium).launch();
  const esperado = { n: N, suma: Array.from({ length: N }, (_, i) => 100 + i).reduce((a, c) => a + c, 0) };
  const A = await correr(b, true);
  check('Con total exacto: se cargan los 1.500 movimientos y la suma coincide', A.r.n === esperado.n && A.r.suma === esperado.suma, JSON.stringify(A.r));
  check('Con total exacto: orden intacto (primero t0, último t1499)', A.r.primero === 't0' && A.r.ultimo === 't' + (N - 1), `${A.r.primero}…${A.r.ultimo}`);
  check('Con total exacto: páginas en paralelo (2 a 6 a la vez)', A.st.maxVivas >= 2 && A.st.maxVivas <= 6, 'máximo simultáneo ' + A.st.maxVivas);
  check('Con total exacto: solo la primera página pide el total', A.st.conCount >= 1 && A.st.conCount <= 2, 'peticiones con count: ' + A.st.conCount);
  check('Con total exacto: sin errores de página', A.errs.length === 0, A.errs.join('|'));
  const B = await correr(b, false);
  check('Sin total (servidor que no lo informa): lectura secuencial y mismo resultado', B.r.n === esperado.n && B.r.suma === esperado.suma && B.st.maxVivas === 1, `${JSON.stringify(B.r)} máx ${B.st.maxVivas}`);
  check('Sin total: sin errores de página', B.errs.length === 0, B.errs.join('|'));
  check('Con total exacto la carga es más rápida que en serie (120 ms de latencia simulada por página)', A.r.ms < B.r.ms, `paralelo ${A.r.ms} ms · serie ${B.r.ms} ms`);
  await b.close();
  console.log(fails ? `FALLAN ${fails} de ${n}` : `LECTURA PAGINADA: ${n}/${n} verificaciones aprobadas`); process.exit(fails ? 1 : 0);
})();
