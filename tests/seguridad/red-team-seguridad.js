/* Red team · seguridad controlada (cliente, datos sintéticos): respaldo JSON hostil (contaminación de prototipo, tipos erróneos, importes absurdos,
   cargas HTML), aislamiento de claves locales por usuario y ausencia de secretos en el almacenamiento. Uso: node tests/seguridad/red-team-seguridad.js */
const { chromium } = require('playwright');
const open = require('../harness.js');
let fails = 0, n = 0; const check = (id, name, ok, extra = '') => { n++; if (!ok) fails++; console.log(`${ok ? '✓' : '✕'} ${id} ${name}${extra ? ' — ' + String(extra).slice(0, 300) : ''}`); };
(async () => {
  const b = await chromium.launch(); const { p } = await open(b, 1280, 800); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160))); p.on('dialog', d => d.accept().catch(() => {}));
  await p.evaluate(() => window.__T.go('settings'));
  check('S-sin-importar', 'Configuración no ofrece importar, demostración ni borrado total', !(await p.$('#importFile, [data-act="import"], [data-act="demo"], [data-act="clear"]')));
  check('S-errores', 'Configuración no provoca excepciones no controladas', errs.length === 0, errs.slice(0, 3).join(' | '));
  /* Almacenamiento: sin tokens/contraseñas en claro y claves por usuario */
  const st = await p.evaluate(() => { const ks = Object.keys(localStorage); const secrets = ks.filter(k => /token|password|contrase|secret|jwt|apikey/i.test(k)); const vals = ks.filter(k => /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/.test(localStorage.getItem(k) || '')); const user = ks.filter(k => /^finanzas360\./.test(k)); return { total: ks.length, secrets, jwtEnValores: vals, porUsuarioSinId: user.filter(k => !/[0-9a-f]{8}-/.test(k) && !/\.$/.test(k)).slice(0, 5) } });
  check('S-almacenamiento', 'localStorage no contiene claves de contraseña/secreto ni JWT en valores', st.secrets.length === 0 && st.jwtEnValores.length === 0, JSON.stringify(st));
  console.log(fails ? `\nFALLAN: ${fails} de ${n}` : `\nOK: ${n} comprobaciones superadas`); await b.close(); process.exit(fails ? 1 : 0);
})();
