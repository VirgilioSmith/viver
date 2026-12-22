/* TRANSICIÓN DE MES Y AÑO (zona America/Santo_Domingo, UTC-4). Reloj controlado (page.clock) y cliente real de Supabase contra un servidor simulado.
   Al abrir, recargar o volver a la PWA, las vistas mensuales usan el mes actual; una elección manual de otro mes solo se conserva dentro del mismo mes.
   Uso: node tests/arranque/transicion-mes.js   (TRANSICION_BROWSER=webkit para Safari)
   [base heredada: Sesión de acceso con el CLIENTE REAL de Supabase (vendor/supabase.js) contra un servidor de autenticación simulado.
   Comprueba que la sesión sobrevive a cerrar/reabrir, renovar el token, bloquear/desbloquear, cambiar de app, entrar y salir de Ajustes,
   caídas de red y errores 5xx; y que solo termina por cierre voluntario o revocación real. Uso: node tests/seguridad/auth-sesion.js] */
process.env.REALSB = '1'; process.env.NOBOOT = '1'; process.env.EXTRA_T = "tm:()=>({month:ui.month,year:ui.year,page:ui.page,hoy:today(),scope:vExpScope().picked,range:ui.expenseRange}),tmPick:m=>{ui.month=m;ui.year=+m.slice(0,4);render()}";
const chromium = require('playwright')[process.env.TRANSICION_BROWSER || 'chromium'];
const open = require('../harness.js');
const { Servidor } = require('../lib-servidor.js');
const KEY = 'sb-sghlpmhiihmnaulibcja-auth-token';
const USER = { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'demo@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
let fails = 0, n = 0; const check = (id, name, ok, extra = '') => { n++; if (!ok) fails++; console.log(`${ok ? '✓' : '✕'} ${id} ${name}${extra ? ' — ' + String(extra).slice(0, 260) : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
function servidorAuth() {
  const st = { db: new Servidor(), caido: false, refresh: 'ok', refreshes: 0, logouts: 0, usuarioPeticiones: 0, tokenN: 0, validos: new Set(['rt-0']) };
  const sesion = () => { st.tokenN++; const rt = 'rt-' + st.tokenN; st.validos.add(rt); return { access_token: 'at-' + st.tokenN, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: rt, user: USER } };
  st.handler = async route => {
    const req = route.request(), url = new URL(req.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
    const json = (body, status = 200, extra = {}) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json', ...extra }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (st.caido) return route.abort('failed');
    const p = url.pathname;
    if (p === '/auth/v1/token') { if (url.searchParams.get('grant_type') === 'refresh_token') { st.refreshes++; const body = JSON.parse(req.postData() || '{}'); if (st.refresh === '500') return json({ message: 'boom' }, 500); if (st.refresh === 'invalid' || !st.validos.has(body.refresh_token)) return json({ error: 'invalid_grant', error_description: 'Invalid Refresh Token: Refresh Token Not Found', code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }, 400); return json(sesion()) } return json(sesion()) }
    if (p === '/auth/v1/user') { st.usuarioPeticiones++; return json(USER) }
    if (p === '/auth/v1/logout') { st.logouts++; return route.fulfill({ status: 204, headers: cors }) }
    if (p.startsWith('/rest/v1/rpc/finance_apply_changes')) { const a = JSON.parse(req.postData() || '{}'); const r = await st.db.rpc(a, 'A'); if (r.error) return json(r.error, r.error.code === '40001' ? 409 : 400); return json(r.data) }
    if (p.startsWith('/rest/v1/')) { const table = p.split('/').pop(); const rg = (req.headers()['range'] || '').match(/^(\d+)-(\d+)$/); const objeto = /pgrst\.object/.test(req.headers()['accept'] || ''); const r = st.db.read({ table, range: rg ? [+rg[1], +rg[2]] : null, single: false, maybe: false }); let data = r.data; if (objeto) { data = Array.isArray(data) ? data[0] : data; if (data === undefined || data === null) return json({ code: 'PGRST116', message: 'sin filas' }, 406) } else if (data && !Array.isArray(data)) data = [data]; return json(data) }
    return json({}, 404);
  };
  st.semilla = (expiraEn = 3600, rt = 'rt-0') => JSON.stringify({ access_token: 'at-0', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + expiraEn, refresh_token: rt, user: USER });
  return st;
}
async function abrir(b, st, ctx0, opciones = {}) {
  open.apiHandler = st.handler;
  const { p, ctx } = await open(b, opciones.w || 390, opciones.h || 844, async c => { if (opciones.semilla) await c.addInitScript(([k, v]) => { try { if (!localStorage.getItem(k)) localStorage.setItem(k, v) } catch (_) { } }, [KEY, opciones.semilla]); });
  const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  return { p, ctx, errs };
}
const estado = p => p.evaluate(() => ({ fase: window.__f360Test?.phase(), listo: window.__f360Test?.ready(), usuario: window.__f360Test?.cloudUser(), login: !!document.querySelector('#f33-gate input[type=password],#f33-gate input[type=email]'), gate: (document.getElementById('f33-gate')?.innerText || '').replace(/\s+/g, ' ').slice(0, 120), sesionGuardada: !!localStorage.getItem('sb-sghlpmhiihmnaulibcja-auth-token') }));
async function esperaListo(p, ms = 12000) { const t = Date.now(); while (Date.now() - t < ms) { const e = await estado(p); if (e.listo) return e; await wait(300) } return estado(p) }

const RD = iso => new Date(iso + '-04:00');   // hora de República Dominicana
async function sesion(b, st, inicio, { tz = 'America/Santo_Domingo', semilla = true } = {}) {
  open.apiHandler = st.handler;
  const { p, ctx } = await open(b, 390, 844, async c => { await c.clock.install({ time: inicio }); if (semilla) await c.addInitScript(([k, v]) => { try { if (!localStorage.getItem(k)) localStorage.setItem(k, v) } catch (_) { } }, [KEY, st.semilla(3600 * 24 * 90)]) });
  return { p, ctx };
}
const tm = p => p.evaluate(() => window.__T.tm());
async function listo(p, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { const e = await estado(p).catch(() => ({})); if (e.listo) return true; await p.waitForTimeout(250) } return false }
const ir = (p, r) => p.evaluate(x => window.__T.go(x), r);
const reabrir = async p => { await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })) }); await p.waitForTimeout(100); await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })) }); await p.waitForTimeout(400) };
(async () => {
  const b = await chromium.launch();
  /* T1 · Sesión abierta durante la medianoche del 30-nov → 1-dic (PWA en segundo plano y de vuelta) */
  { const st = servidorAuth(); const { p, ctx } = await sesion(b, st, RD('2026-11-30T23:50:00')); await p.reload(); await listo(p); await ir(p, 'expenses');
    const antes = await tm(p); await p.clock.setSystemTime(RD('2026-12-01T00:05:00')); await reabrir(p); const despues = await tm(p);
    check('T1', 'Sesión abierta 30-nov 23:50 → 1-dic 00:05 (volver a la PWA): las vistas mensuales pasan a diciembre', antes.month === '2026-11' && despues.hoy === '2026-12-01' && despues.month === '2026-12' && despues.scope === '2026-12', JSON.stringify({ antes, despues })); await ctx.close() }
  /* T2 · Recarga al día siguiente: el estado guardado de noviembre no se restaura */
  { const st = servidorAuth(); const { p, ctx } = await sesion(b, st, RD('2026-11-30T21:00:00')); await p.reload(); await listo(p); await ir(p, 'income'); await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await p.clock.setSystemTime(RD('2026-12-01T08:00:00')); await p.reload(); await listo(p); const e = await tm(p);
    check('T2', 'Recarga el 1-dic tras usar viver el 30-nov: vuelve a la vista, pero en diciembre de 2026', e.month === '2026-12' && e.year === 2026 && e.scope === '2026-12' && e.page === 'income', JSON.stringify(e)); await ctx.close() }
  /* T3 · Elección manual de un mes anterior: se respeta al recargar el MISMO mes, no al mes siguiente */
  { const st = servidorAuth(); const { p, ctx } = await sesion(b, st, RD('2026-12-01T09:00:00')); await p.reload(); await listo(p); await ir(p, 'expenses'); await p.evaluate(() => window.__T.tmPick('2026-10')); await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await p.clock.setSystemTime(RD('2026-12-15T10:00:00')); await p.reload(); await listo(p); const mismo = await tm(p);
    await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await p.clock.setSystemTime(RD('2027-01-02T10:00:00')); await p.reload(); await listo(p); const otro = await tm(p);
    check('T3', 'Al abrir o recargar viver las vistas mensuales empiezan siempre en «Mes actual» (aunque antes se eligiera otro mes): diciembre y luego enero', mismo.month === '2026-12' && otro.month === '2027-01' && otro.year === 2027, JSON.stringify({ mismo, otro })); await ctx.close() }
  /* T4 · Fin de año 31-dic 23:59 → 1-ene 00:01: sesión abierta y recarga */
  { const st = servidorAuth(); const { p, ctx } = await sesion(b, st, RD('2026-12-31T23:59:00')); await p.reload(); await listo(p); await ir(p, 'expenses');
    await p.clock.setSystemTime(RD('2027-01-01T00:01:00')); await reabrir(p); const abierta = await tm(p); await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await p.reload(); await listo(p); const recarga = await tm(p);
    check('T4', 'Fin de año: sesión abierta y recarga pasan a enero de 2027 (mes y año)', abierta.month === '2027-01' && abierta.year === 2027 && recarga.month === '2027-01' && recarga.year === 2027, JSON.stringify({ abierta, recarga })); await ctx.close() }
  /* T5 · Zona horaria: un dispositivo en UTC a las 02:00 Z del 1-dic sigue en 30-nov en República Dominicana */
  { process.env.TZID = 'UTC'; const st = servidorAuth(); const { p, ctx } = await sesion(b, st, new Date('2026-12-01T02:00:00Z')); await p.reload(); await listo(p); const a = await tm(p);
    await p.clock.setSystemTime(new Date('2026-12-01T04:30:00Z')); await reabrir(p); const c = await tm(p); delete process.env.TZID;
    check('T5', 'Zona America/Santo_Domingo (UTC-4) con el dispositivo en UTC: 02:00 Z = 30-nov; 04:30 Z = 1-dic', a.hoy === '2026-11-30' && a.month === '2026-11' && c.hoy === '2026-12-01' && c.month === '2026-12', JSON.stringify({ a, c })); await ctx.close() }
  /* T6 · Intelligence respeta el período activo: en Flujo, tras la medianoche, la línea habla de diciembre (o de su ausencia), nunca de noviembre */
  { const st = servidorAuth(); const { p, ctx } = await sesion(b, st, RD('2026-11-30T23:55:00')); await p.reload(); await listo(p); await ir(p, 'flow'); await p.waitForTimeout(600);
    const linea = () => p.evaluate(() => (document.querySelector('.vi-strip')?.innerText || '').replace(/\s+/g, ' '));
    const antes = await linea(); await p.clock.setSystemTime(RD('2026-12-01T00:03:00')); await reabrir(p); await p.waitForTimeout(800); const despues = await linea();
    check('T6', 'Intelligence en Flujo sigue el período activo: noviembre antes de medianoche, diciembre después (sin reutilizar noviembre)', /noviembre de 2026/i.test(antes) && /diciembre de 2026/i.test(despues) && !/noviembre/i.test(despues), JSON.stringify({ antes, despues })); await ctx.close() }
  console.log(fails ? `\nFALLAN: ${fails} de ${n}` : `\nOK: ${n} comprobaciones superadas`); await b.close(); process.exit(fails ? 1 : 0);
})();
