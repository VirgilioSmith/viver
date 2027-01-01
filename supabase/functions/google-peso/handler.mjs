/** soma · google-peso · trae el peso de Google Health, solo lectura. Requiere la sesión del usuario en cada pedido. */
export const ORIGEN = 'https://virgiliosmith.github.io', VUELTA = ORIGEN + '/soma/';
export const PERMISO = 'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly';
const SALUD = 'https://health.googleapis.com/v4/users/me/dataTypes/weight/dataPoints:reconcile', LLAVES = 'https://oauth2.googleapis.com';
const BASE = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
const b64 = (u) => btoa(String.fromCharCode(...u)), deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const bytes = (s) => new TextEncoder().encode(s);
const hex = (u) => [...u].map((x) => x.toString(16).padStart(2, '0')).join('');
/* La llave de Google se guarda cifrada y atada a su dueño: leer la tabla no basta para usarla. */
const clave = async (secreto) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', bytes('soma-google-peso:' + secreto)), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function cifrar(texto, secreto, uid) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytes(uid) }, await clave(secreto), bytes(texto));
  return b64(iv) + '.' + b64(new Uint8Array(c));
}
export async function descifrar(dato, secreto, uid) {
  const [iv, c] = dato.split('.').map(deB64);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: bytes(uid) }, await clave(secreto), c));
}
const dos = (n) => String(n).padStart(2, '0');
/** Un peso por día: el último de ese día, con la fecha local en que se midió. */
export function porDia(puntos) {
  const dias = new Map();
  for (const p of puntos) {
    const w = p?.weight, t = w?.sampleTime, kg = Math.round(Number(w?.weightGrams)) / 1000, cuando = Date.parse(t?.physicalTime);
    if (!(kg >= 1 && kg <= 500) || !Number.isFinite(cuando)) continue;
    const d = t.civilTime?.date, corrido = new Date(cuando + (parseFloat(t.utcOffset) || 0) * 1000).toISOString().slice(0, 10);
    const date = d?.year && d?.month && d?.day ? `${d.year}-${dos(d.month)}-${dos(d.day)}` : corrido;
    if (!(dias.get(date)?.cuando > cuando)) dias.set(date, { cuando, kg });
  }
  return [...dias].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, { kg }]) => ({ id: Number(date.replaceAll('-', '')), date, kg }));
}
/** deps: { admin, id, secreto, fetch, now, log } */
export async function handle(request, deps) {
  const { admin, id, secreto, log = () => {} } = deps, ahora = deps.now || Date.now, pedir = deps.fetch || fetch;
  const origen = request.headers.get('origin') || '';
  const cors = origen === ORIGEN ? { 'Access-Control-Allow-Origin': ORIGEN, 'Access-Control-Allow-Methods': 'POST,OPTIONS', 'Access-Control-Allow-Headers': 'authorization,apikey,content-type' } : {};
  const di = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { ...BASE, ...cors } });
  const google = (ruta, campos) => pedir(LLAVES + ruta, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(campos), signal: AbortSignal.timeout(10000) });
  try {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...BASE, ...cors } });
    if (request.method !== 'POST') return di({ code: 'method_not_allowed' }, 405);
    const jwt = /^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') || '')?.[1];
    const { data: auth, error: sinSesion } = jwt ? await admin.auth.getUser(jwt) : {};
    const uid = auth?.user?.id;
    if (sinSesion || !uid) return di({ code: 'unauthorized' }, 401);
    const texto = await request.text();
    if (texto.length > 4096) return di({ code: 'body_too_large' }, 413);
    let b; try { b = JSON.parse(texto); } catch { b = null; }
    if (!b || typeof b !== 'object') return di({ code: 'invalid_json' }, 400);
    if (!id || !secreto) return di({ listo: false, conectado: false });
    const tabla = () => admin.from('soma_google'), bien = (r) => { if (r.error) throw Object.assign(Error('base'), { db: r.error.code }); return r.data; };
    const fila = bien(await tabla().select('llave,estado,estado_vence').eq('user_id', uid).maybeSingle());

    if (b.accion === 'conectar') {
      const estado = hex(crypto.getRandomValues(new Uint8Array(24)));
      bien(await tabla().upsert({ user_id: uid, estado, estado_vence: new Date(ahora() + 30 * 60e3).toISOString() }));
      return di({ url: 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id, redirect_uri: VUELTA, response_type: 'code', scope: PERMISO, access_type: 'offline', prompt: 'consent', state: estado }) });
    }
    if (b.accion === 'terminar') {
      if (!fila?.estado || typeof b.estado !== 'string' || b.estado !== fila.estado || Date.parse(fila.estado_vence) < ahora()) return di({ code: 'estado_invalido' }, 400);
      bien(await tabla().update({ estado: null, estado_vence: null }).eq('user_id', uid));
      const r = await google('/token', { grant_type: 'authorization_code', code: String(b.codigo || ''), client_id: id, client_secret: secreto, redirect_uri: VUELTA }), d = await r.json().catch(() => ({}));
      if (!r.ok) { log('canje', { status: r.status, error: d.error }); return di({ code: 'google' }, 502); }
      if (!d.refresh_token || !String(d.scope || '').split(' ').includes(PERMISO)) return di({ code: 'sin_permiso' }, 400);
      bien(await tabla().update({ llave: await cifrar(d.refresh_token, secreto, uid) }).eq('user_id', uid));
      return di({ listo: true, conectado: true });
    }
    if (b.accion === 'quitar') {
      if (fila?.llave) await descifrar(fila.llave, secreto, uid).then((token) => google('/revoke', { token })).catch(() => log('revocar', {}));
      bien(await tabla().delete().eq('user_id', uid));
      return di({ listo: true, conectado: false });
    }
    if (b.accion !== 'traer') return di({ code: 'accion_desconocida' }, 400);
    if (!fila?.llave) return di({ listo: true, conectado: false });
    const olvidar = async () => { bien(await tabla().update({ llave: null }).eq('user_id', uid).eq('llave', fila.llave)); return di({ listo: true, conectado: false, code: 'reconectar' }); };
    let llave; try { llave = await descifrar(fila.llave, secreto, uid); } catch { return olvidar(); }
    const r = await google('/token', { grant_type: 'refresh_token', refresh_token: llave, client_id: id, client_secret: secreto }), d = await r.json().catch(() => ({}));
    if (d.error === 'invalid_grant') return olvidar();
    if (!r.ok || !d.access_token) { log('renovar', { status: r.status, error: d.error }); return di({ code: 'google' }, 502); }
    const puntos = [], filtro = /^\d{4}-\d\d-\d\d$/.test(b.desde || '') ? { filter: `weight.sample_time.civil_time >= "${b.desde}"` } : {};
    for (let pagina = '', i = 0; i < 20; i++) {
      const g = await pedir(SALUD + '?' + new URLSearchParams({ pageSize: '10000', ...filtro, ...(pagina ? { pageToken: pagina } : {}) }), { headers: { Authorization: 'Bearer ' + d.access_token }, signal: AbortSignal.timeout(15000) }), j = await g.json().catch(() => ({}));
      if (!g.ok) { log('leer', { status: g.status, error: j.error?.status }); return di({ code: 'google', estado: g.status }, 502); }
      puntos.push(...(j.dataPoints || [])); pagina = j.nextPageToken; if (!pagina) break;
    }
    /* Lo que se borró en soma no vuelve a entrar. */
    const borrados = new Set(bien(await admin.from('soma_registros').select('id').eq('user_id', uid).eq('tipo', 'weights').eq('borrado', true)).map((x) => x.id));
    return di({ listo: true, conectado: true, pesos: porDia(puntos).filter((p) => !borrados.has(String(p.id))) });
  } catch (e) { log('error', { db: e?.db, nombre: e?.name }); return di({ code: 'internal_error' }, 500); }
}
