/* Función google-peso con Google y la base simulados. Datos inventados. */
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path');
const ruta = path.join(__dirname, '../../supabase/functions/google-peso/handler.mjs');
const punto = (dia, hora, g, extra = {}) => { const [year, month, day] = dia.split('-').map(Number); return { weight: { weightGrams: g, sampleTime: { physicalTime: `${dia}T${hora}:00Z`, utcOffset: '-14400s', civilTime: { date: { year, month, day } }, ...extra } } }; };
async function montar(o = {}) {
  const m = await import(ruta), filas = new Map(), pedidos = [], avisos = [];
  const g = { codigo: 'ok', revocada: false, scope: m.PERMISO, refresh: 'llave-secreta', puntos: [punto('2026-12-01', '12:00', 80000)], paginas: null, estado: 200, ...o };
  const admin = { auth: { getUser: async (j) => ({ ana: { data: { user: { id: 'ana' } } }, leo: { data: { user: { id: 'leo' } } } }[j] || { data: {}, error: {} }) },
    from: (t) => { if (t === 'soma_registros') { const q = { select: () => q, eq: () => q, then: (r) => r({ data: (o.borrados || []).map((id) => ({ id })) }) }; return q; }
      const q = (hacer) => { const f = {}; const x = { select: () => x, eq: (k, v) => ((f[k] = v), x), maybeSingle: async () => ({ data: filas.get(f.user_id) || null }), then: (r) => r(hacer(f)) }; return x; };
      return { select: () => q(), upsert: async (v) => { filas.set(v.user_id, { llave: null, ...filas.get(v.user_id), ...v }); return {}; },
        update: (v) => q((f) => { const a = filas.get(f.user_id); if (a && (!f.llave || a.llave === f.llave)) Object.assign(a, v); return {}; }), delete: () => q((f) => { filas.delete(f.user_id); return {}; }) }; } };
  const red = async (url, opt = {}) => { const u = new URL(url), c = opt.body && Object.fromEntries(opt.body); pedidos.push({ u, c, opt });
    const r = (s, j) => new Response(JSON.stringify(j), { status: s });
    if (u.pathname === '/token') return c.grant_type === 'refresh_token' ? (g.revocada ? r(400, { error: 'invalid_grant' }) : r(200, { access_token: 'pase' })) : c.code === g.codigo ? r(200, { access_token: 'pase', refresh_token: g.refresh, scope: g.scope }) : r(400, { error: 'invalid_grant' });
    if (u.pathname === '/revoke') return r(200, {});
    if (g.estado !== 200) return r(g.estado, { error: { status: 'PERMISSION_DENIED' } });
    return g.paginas ? r(200, u.searchParams.get('pageToken') ? { dataPoints: g.paginas[1] } : { dataPoints: g.paginas[0], nextPageToken: 'x' }) : r(200, { dataPoints: g.puntos }); };
  let t = Date.parse('2027-01-01T00:00:00Z');
  const pide = async (b, quien = 'ana', h = {}) => { const r = await m.handle(new Request('https://x/f', { method: 'POST', headers: { origin: m.ORIGEN, ...(quien ? { authorization: 'Bearer ' + quien } : {}), ...h }, body: typeof b === 'string' ? b : JSON.stringify(b) }), { admin, id: 'id' in o ? o.id : 'cliente', secreto: 'secreto', fetch: red, now: () => t, log: (...a) => avisos.push(a) }); return { s: r.status, j: await r.json(), h: r.headers }; };
  const conectar = async (quien = 'ana') => { const u = new URL((await pide({ accion: 'conectar' }, quien)).j.url); return pide({ accion: 'terminar', codigo: 'ok', estado: u.searchParams.get('state') }, quien); };
  return { m, g, filas, pedidos, avisos, pide, conectar, pasar: (ms) => (t += ms) };
}
test('sin sesión no responde nada y sin configurar lo dice', async () => {
  const x = await montar(); assert.equal((await x.pide({ accion: 'traer' }, null)).s, 401); assert.equal((await x.pide({ accion: 'traer' }, 'otro')).s, 401); assert.equal(x.pedidos.length, 0);
  assert.deepEqual((await (await montar({ id: '' })).pide({ accion: 'traer' })).j, { listo: false, conectado: false });
  assert.equal((await x.pide('no-json')).s, 400); assert.equal((await x.pide({ accion: 'otra' })).s, 400);
  assert.equal((await x.pide({ accion: 'traer' }, 'ana', { origin: 'https://malo.do' })).h.get('access-control-allow-origin'), null);
});
test('pide solo lectura del peso y guarda la llave cifrada', async () => {
  const x = await montar(), u = new URL((await x.pide({ accion: 'conectar' })).j.url);
  assert.equal(u.origin, 'https://accounts.google.com'); assert.equal(u.searchParams.get('scope'), x.m.PERMISO); assert.equal(u.searchParams.get('access_type'), 'offline'); assert.equal(u.searchParams.get('redirect_uri'), x.m.VUELTA);
  assert.equal((await x.conectar()).j.conectado, true); const { llave } = x.filas.get('ana');
  assert.ok(!llave.includes('llave-secreta')); assert.equal(await x.m.descifrar(llave, 'secreto', 'ana'), 'llave-secreta');
  await assert.rejects(x.m.descifrar(llave, 'secreto', 'leo')); await assert.rejects(x.m.descifrar(llave, 'otro', 'ana'));
});
test('el regreso de Google vale una vez, por media hora y para quien lo pidió', async () => {
  const x = await montar(), e = async (q = 'ana') => new URL((await x.pide({ accion: 'conectar' }, q)).j.url).searchParams.get('state');
  const a = await e(); assert.equal((await x.pide({ accion: 'terminar', codigo: 'ok', estado: a }, 'leo')).s, 400); assert.equal((await x.pide({ accion: 'terminar', codigo: 'ok', estado: a })).s, 200); assert.equal((await x.pide({ accion: 'terminar', codigo: 'ok', estado: a })).s, 400);
  const b = await e('leo'); x.pasar(31 * 60e3); assert.equal((await x.pide({ accion: 'terminar', codigo: 'ok', estado: b }, 'leo')).s, 400);
  assert.equal((await x.pide({ accion: 'terminar', codigo: 'ok' }, 'leo')).s, 400);
});
test('si no marcó el permiso o el código no sirve, no queda conectado', async () => {
  const x = await montar({ scope: 'openid' }); assert.equal((await x.conectar()).j.code, 'sin_permiso'); assert.equal(x.filas.get('ana').llave, null);
  const y = await montar({ codigo: 'distinto' }); assert.equal((await y.conectar()).s, 502); assert.equal((await y.pide({ accion: 'traer' })).j.conectado, false);
});
test('trae un peso por día: el último, con la fecha de donde estaba', async () => {
  const x = await montar({ puntos: [punto('2026-12-02', '20:00', 80400), punto('2026-12-02', '11:00', 81000), { weight: { weightGrams: 79123.4, sampleTime: { physicalTime: '2026-12-05T02:00:00Z', utcOffset: '-14400s' } } }, punto('2026-12-06', '10:00', 0), punto('2026-12-07', '10:00', 9e5), {}, { steps: {} }, punto('2026-12-08', '10:00', 78000)], borrados: ['20261208'] });
  await x.conectar(); const r = await x.pide({ accion: 'traer', desde: '2026-12-01' });
  assert.deepEqual(r.j.pesos, [{ id: 20261202, date: '2026-12-02', kg: 80.4 }, { id: 20261204, date: '2026-12-04', kg: 79.123 }]);
  assert.equal(x.pedidos.at(-1).u.searchParams.get('filter'), 'weight.sample_time.civil_time >= "2026-12-01"');
  await x.pide({ accion: 'traer', desde: '" OR 1' }); assert.equal(x.pedidos.at(-1).u.searchParams.get('filter'), null);
});
test('sigue las páginas', async () => { const x = await montar({ paginas: [[punto('2026-01-01', '12:00', 90000)], [punto('2026-02-01', '12:00', 89000)]] }); await x.conectar(); assert.equal((await x.pide({ accion: 'traer' })).j.pesos.length, 2); });
test('permiso retirado en Google: pide reconectar; una caída no desconecta', async () => {
  const x = await montar(); await x.conectar(); x.g.estado = 503; assert.equal((await x.pide({ accion: 'traer' })).s, 502); assert.ok(x.filas.get('ana').llave);
  x.g.revocada = true; assert.equal((await x.pide({ accion: 'traer' })).j.code, 'reconectar'); assert.equal(x.filas.get('ana').llave, null);
  assert.ok(!JSON.stringify(x.avisos).includes('llave-secreta'));
});
test('desconectar retira el permiso en Google y borra la llave', async () => { const x = await montar(); await x.conectar(); await x.pide({ accion: 'quitar' }); assert.equal(x.pedidos.at(-1).u.pathname, '/revoke'); assert.equal(x.pedidos.at(-1).c.token, 'llave-secreta'); assert.ok(!x.filas.has('ana')); });
