'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../../src/lib/finanzas/reglas.js');

test('redondeo: dos decimales, mitad hacia arriba, entradas inválidas = 0', () => {
  assert.equal(R.rnd(1.005), 1.01);
  assert.equal(R.rnd(2.675), 2.68);
  assert.equal(R.rnd(-1.005), -1);
  assert.equal(R.rnd('abc'), 0);
  assert.equal(R.rnd(undefined), 0);
  assert.equal(R.rnd(0.1 + 0.2), 0.3);
  assert.equal(R.rnd(1e12 + 0.126), 1000000000000.13);
});

test('fechas: fin de mes, bisiestos y zona America/Santo_Domingo', () => {
  assert.equal(R.diaEnMes(2028, 2, 30), '2028-02-29');
  assert.equal(R.diaEnMes(2027, 2, 30), '2027-02-28');
  assert.equal(R.diaEnMes(2026, 4, 31), '2026-04-30');
  assert.equal(R.masMeses('2026-01-31', 1), '2026-02-28');
  assert.equal(R.masMeses('2027-01-31', 1), '2027-02-28');
  assert.equal(R.masMeses('2027-12-15', 1), '2028-01-15');
  assert.equal(R.masMeses('2026-03-31', -1), '2026-02-28');
  assert.equal(R.diferenciaDias('2028-03-01', '2028-02-01'), 29);
  assert.equal(R.diferenciaDias('2027-03-01', '2027-02-01'), 28);
  // 02:00 UTC del 15 es todavía el 14 en Santo Domingo (UTC-4)
  assert.equal(R.hoy(new Date('2026-11-15T02:00:00Z')), '2026-11-14');
  assert.equal(R.hoy(new Date('2026-11-15T05:00:00Z')), '2026-11-15');
});

test('tarjeta: corte y pago en meses cortos', () => {
  assert.equal(R.corteQueCierra('2026-02-10', 31), '2026-02-28');
  assert.equal(R.corteQueCierra('2026-02-28', 31), '2026-02-28');
  assert.equal(R.corteQueCierra('2026-03-01', 31), '2026-03-31');
  assert.equal(R.corteQueCierra('2028-02-29', 30), '2028-02-29');
  assert.equal(R.ultimoCorte('2026-03-05', 20), '2026-02-20');
  assert.equal(R.ultimoCorte('2026-03-20', 20), '2026-03-20');
  assert.equal(R.ultimoCorte('2026-03-05', 31), '2026-02-28');
  assert.equal(R.fechaDePago('2026-01-20', 15), '2026-02-15');
  assert.equal(R.fechaDePago('2026-01-20', 25), '2026-01-25');
  assert.equal(R.fechaDePago('2026-01-31', 31), '2026-02-28');
  assert.equal(R.pagoMinimo(10000, 5), 500);
  assert.equal(R.pagoMinimo(0, 5), 0);
  assert.equal(R.pagoMinimo(1000, -5), 0);
  assert.deepEqual(R.avanceDeEfectivo(1000, 6.5), { neto: 1000, comision: 65, total: 1065 });
  assert.deepEqual(R.avanceDeEfectivo(0, 6.5), { neto: 0, comision: 0, total: 0 });
});

test('certificado: interés simple base 365, retención sobre los intereses', () => {
  const base = { capital: 100000, inicio: '2026-11-14', fin: '2027-11-14', tasaPct: 8, retencionPct: 10 };
  assert.deepEqual(R.interesCertificadoSimple(base), { dias: 365, bruto: 8000, retencion: 800, neto: 7200 });
  assert.equal(R.interesCertificadoSimple({ ...base, tasaPct: 0 }).bruto, 0);
  assert.equal(R.interesCertificadoSimple({ ...base, retencionPct: 0 }).neto, 8000);
  assert.equal(R.interesCertificadoSimple({ ...base, tasaPct: -5 }).bruto, 0, 'tasa negativa no genera interés');
  assert.equal(R.interesCertificadoSimple({ ...base, capital: -10 }).bruto, 0);
  assert.equal(R.interesCertificadoSimple({ ...base, fin: base.inicio }).bruto, 0, 'plazo cero');
  assert.equal(R.interesCertificadoSimple({ ...base, fin: '2026-01-01' }).bruto, 0, 'fin anterior al inicio');
  // año bisiesto: 366 días y la misma base 365
  const bis = R.interesCertificadoSimple({ capital: 36500, inicio: '2028-01-01', fin: '2029-01-01', tasaPct: 10, retencionPct: 0 });
  assert.equal(bis.dias, 366); assert.equal(bis.bruto, 3660);
  // valor extremo
  assert.equal(R.interesCertificadoSimple({ ...base, capital: 1e9 }).bruto, 80000000);
  // la retención nunca se aplica al capital
  const r = R.interesCertificadoSimple(base);
  assert.ok(r.retencion < base.capital * 0.1);
  // rescate parcial a mitad del plazo
  const parcial = R.interesCertificado({ eventos: [{ fecha: '2026-01-01', delta: 1000 }, { fecha: '2026-07-02', delta: -500 }], inicio: '2026-01-01', fin: '2027-01-01', tasaPct: 10, retencionPct: 0 });
  assert.equal(parcial.bruto, R.rnd((1000 * 182 + 500 * 183) * 10 / 36500));
});

test('préstamo: cuota nivelada, amortización cuadra con el capital', () => {
  assert.equal(R.rnd(R.cuotaNivelada(12000, 0, 1, 12)), 1000);
  const a = R.amortizacion({ capital: 100000, tasaAnualPct: 15, periodosPorMes: 1, cuotas: 36 });
  assert.equal(a.filas.length, 36);
  assert.equal(a.filas.at(-1).saldo, 0);
  assert.equal(R.rnd(a.filas.reduce((s, f) => s + f.capital, 0)), 100000);
  assert.equal(a.filas[0].interes, 1250);
  assert.ok(a.cuota > 3466 && a.cuota < 3467);
  const q = R.amortizacion({ capital: 5000, tasaAnualPct: 12, periodosPorMes: 2, cuotas: 10 });
  assert.equal(q.filas.at(-1).saldo, 0);
  assert.equal(R.amortizacion({ capital: 1000, tasaAnualPct: 10, periodosPorMes: 1, cuotas: 1 }).filas.length, 1);
  assert.equal(R.amortizacion({ capital: 0, tasaAnualPct: 10, periodosPorMes: 1, cuotas: 12 }).filas.length, 0);
  assert.equal(R.repartirMensual(100, 1, 0), 100);
  assert.equal(R.repartirMensual(101, 2, 0) + R.repartirMensual(101, 2, 1), 101);
});

test('consistencia de cuentas: saldo inicial + movimientos = saldo final', () => {
  const movs = [
    { type: 'income', accountId: 'a', amount: 1000, date: '2026-01-05' },
    { type: 'expense', accountId: 'a', amount: 200, paymentTax: 1, date: '2026-01-06' },
    { type: 'certificate_funding', accountId: 'a', amount: 300, date: '2026-01-07' },
    { type: 'certificate_redemption', accountId: 'a', amount: 300, date: '2026-12-31' },
    { type: 'transfer', accountId: 'a', toAccountId: 'b', amount: 100, transferFee: 2, date: '2026-01-08' },
    { type: 'card_payment', accountId: 'a', amount: 50, date: '2026-01-09' },
    { type: 'income', accountId: 'a', amount: 5, date: '2027-01-01' },
  ];
  const a = R.saldoCuenta({ id: 'a', apertura: 500, abierta: '2026-01-01', movimientos: movs, hasta: '2026-06-30' });
  assert.equal(a, 500 + 1000 - 201 - 300 - 102 - 50);
  // la constitución disminuye y el vencimiento aumenta, sin doble conteo
  assert.equal(R.saldoCuenta({ id: 'a', apertura: 500, abierta: '2026-01-01', movimientos: movs, hasta: '2026-12-31' }), a + 300);
  // una transferencia conserva el dinero salvo la comisión
  const b = R.saldoCuenta({ id: 'b', apertura: 0, abierta: '2026-01-01', movimientos: movs, hasta: '2026-06-30' });
  assert.equal(b, 100);
  // cuenta abierta después de la fecha: saldo inicial no cuenta
  assert.equal(R.saldoCuenta({ id: 'c', apertura: 900, abierta: '2026-07-01', movimientos: [], hasta: '2026-06-30' }), 0);
  // saldo nunca depende del orden de los movimientos
  assert.equal(R.saldoCuenta({ id: 'a', apertura: 500, abierta: '2026-01-01', movimientos: [...movs].reverse(), hasta: '2026-06-30' }), a);
});

test('monedas: se usa la tasa guardada con el registro', () => {
  assert.equal(R.aDop(100, 'USD', 58, 60), 5800);
  assert.equal(R.aDop(100, 'USD', 0, 60), 6000);
  assert.equal(R.aDop(100, 'DOP', 58, 60), 100);
});

test('vigencias: el pasado no se modifica', () => {
  let v = [];
  v = R.nuevaVigencia(v, { clave: 'tarjeta.avance', sujeto: 't1', valor: { pct: 6.5 }, desde: '2026-01-01' });
  const antes = JSON.stringify(v);
  const v2 = R.nuevaVigencia(v, { clave: 'tarjeta.avance', sujeto: 't1', valor: { pct: 7 }, desde: '2026-07-01' });
  assert.equal(JSON.stringify(v), antes, 'la lista anterior no cambia');
  assert.equal(v.length, 1); assert.equal(v2.length, 2);
  assert.equal(R.reglaVigente(v2, 'tarjeta.avance', '2026-06-30', 't1').pct, 6.5);
  assert.equal(R.reglaVigente(v2, 'tarjeta.avance', '2026-07-01', 't1').pct, 7);
  assert.equal(R.reglaVigente(v2, 'tarjeta.avance', '2025-12-31', 't1'), undefined);
  assert.equal(R.hastaVigencia(v2, 'tarjeta.avance', '2026-01-01', 't1'), '2026-07-01');
  assert.equal(R.hastaVigencia(v2, 'tarjeta.avance', '2026-07-01', 't1'), null);
  assert.throws(() => R.nuevaVigencia(v2, { clave: 'tarjeta.avance', sujeto: 't1', valor: { pct: 9 }, desde: '2026-03-01' }), /no se reescribe/);
  // el mismo día agrega otro registro y gana el más reciente; el anterior queda intacto
  const v3 = R.nuevaVigencia(v2, { clave: 'tarjeta.avance', sujeto: 't1', valor: { pct: 9 }, desde: '2026-07-01' });
  assert.equal(v3.length, 3); assert.equal(R.reglaVigente(v3, 'tarjeta.avance', '2026-07-01', 't1').pct, 9);
  assert.equal(v3[1].valor.pct, 7, 'la vigencia previa del mismo día se conserva');
  assert.equal(R.reglaVigente(v3, 'tarjeta.avance', '2026-06-30', 't1').pct, 6.5);
  assert.throws(() => { v2[0].valor.pct = 99; }, TypeError, 'las vigencias están congeladas');
  assert.throws(() => R.nuevaVigencia(v2, { clave: '', valor: 1, desde: 'x' }), /inválida/);
  // regla general con excepción por sujeto
  let g = R.nuevaVigencia([], { clave: 'cert.retencion', valor: { pct: 10 }, desde: '2026-01-01' });
  g = R.nuevaVigencia(g, { clave: 'cert.retencion', sujeto: 'c9', valor: { pct: 0 }, desde: '2026-01-01' });
  assert.equal(R.reglaVigente(g, 'cert.retencion', '2026-05-01', 'c9').pct, 0);
  assert.equal(R.reglaVigente(g, 'cert.retencion', '2026-05-01', 'otro').pct, 10);
});

test('historial: un cambio de regla no altera registros anteriores y sí los periodos posteriores', () => {
  let v = R.nuevaVigencia([], { clave: 'cert.retencion', valor: { pct: 10 }, desde: '2026-01-01' });
  const calcular = (fecha) => {
    const reglas = { retencion: R.reglaVigente(v, 'cert.retencion', fecha).pct, tasa: 8 };
    const res = R.interesCertificadoSimple({ capital: 100000, inicio: fecha, fin: R.masMeses(fecha, 12), tasaPct: reglas.tasa, retencionPct: reglas.retencion });
    return R.instantanea({ tipo: 'certificado', idRegistro: 'c' + fecha, fecha, reglas, resultados: res });
  };
  const antiguo = calcular('2026-03-01');
  const copia = JSON.stringify(antiguo);
  v = R.nuevaVigencia(v, { clave: 'cert.retencion', valor: { pct: 15 }, desde: '2026-09-01' });
  assert.equal(JSON.stringify(antiguo), copia, 'el registro anterior es idéntico');
  assert.equal(antiguo.resultados.neto, 7200);
  assert.equal(calcular('2026-10-01').resultados.neto, 6800, 'el nuevo periodo usa la regla nueva');
  assert.throws(() => { antiguo.resultados.neto = 1; }, TypeError, 'la instantánea es inmutable');
});

test('idempotencia: recalcular dos veces da el mismo resultado', () => {
  const e = { capital: 123456.78, inicio: '2026-02-28', fin: '2027-02-28', tasaPct: 7.25, retencionPct: 10 };
  assert.deepEqual(R.interesCertificadoSimple(e), R.interesCertificadoSimple(e));
  const p = { capital: 250000, tasaAnualPct: 14.5, periodosPorMes: 2, cuotas: 48 };
  assert.deepEqual(R.amortizacion(p), R.amortizacion(p));
  const ent = { id: 'a', apertura: 10, abierta: '2026-01-01', movimientos: [{ type: 'income', accountId: 'a', amount: 5, date: '2026-01-02' }], hasta: '2026-02-01' };
  assert.equal(R.saldoCuenta(ent), R.saldoCuenta(ent));
});

test('certificado con cambio de tasa: lo devengado no se recalcula', () => {
  const eventos = [{ fecha: '2026-01-01', delta: 100000 }];
  const cond = (f) => (f < '2026-07-01' ? { tasa: 8, retencion: 10 } : { tasa: 10, retencion: 15 });
  const r = R.interesCertificadoVigencias({ eventos, inicio: '2026-01-01', fin: '2027-01-01', condiciones: cond, cortes: ['2026-07-01'] });
  const primero = 100000 * 181 * 8 / 36500, segundo = 100000 * 184 * 10 / 36500;
  assert.equal(r.bruto, R.rnd(primero + segundo));
  assert.equal(r.retencion, R.rnd(primero * 0.10 + segundo * 0.15));
  assert.equal(r.neto, R.rnd(r.bruto - r.retencion));
  // sin cambios coincide con el cálculo simple
  const igual = R.interesCertificadoVigencias({ eventos, inicio: '2026-01-01', fin: '2027-01-01', condiciones: () => ({ tasa: 8, retencion: 10 }) });
  assert.deepEqual(igual, R.interesCertificadoSimple({ capital: 100000, inicio: '2026-01-01', fin: '2027-01-01', tasaPct: 8, retencionPct: 10 }));
  // un cambio que empieza después del fin no afecta
  const tarde = R.interesCertificadoVigencias({ eventos, inicio: '2026-01-01', fin: '2027-01-01', condiciones: (f) => (f < '2028-01-01' ? { tasa: 8, retencion: 10 } : { tasa: 99, retencion: 99 }), cortes: ['2028-01-01'] });
  assert.deepEqual(tarde, igual);
  // la tasa vigente al devengar es la del tramo: fechas anteriores a un cambio no se alteran
  const antes = R.interesCertificadoVigencias({ eventos, inicio: '2026-01-01', fin: '2026-06-30', condiciones: cond, cortes: ['2026-07-01'] });
  const antesSinCambio = R.interesCertificadoSimple({ capital: 100000, inicio: '2026-01-01', fin: '2026-06-30', tasaPct: 8, retencionPct: 10 });
  assert.deepEqual(antes, antesSinCambio);
});

test('tarjeta: pago mínimo con piso e interés estimado informativo', () => {
  assert.equal(R.pagoMinimo(10000, 5, 0), 500);
  assert.equal(R.pagoMinimo(10000, 5, 800), 800);
  assert.equal(R.pagoMinimo(300, 5, 800), 300, 'nunca supera lo facturado');
  assert.equal(R.pagoMinimo(0, 5, 800), 0);
  assert.equal(R.interesTarjetaEstimado(10000, 36, 10), 98.63);
  assert.equal(R.interesTarjetaEstimado(10000, 36, 0), 0);
  assert.equal(R.interesTarjetaEstimado(-5, 36, 10), 0);
});

test('tarjeta: interés mensual orientativo = facturado × tasa / 12', () => {
  assert.equal(R.interesTarjetaMensual(10000, 36), 300);
  assert.equal(R.interesTarjetaMensual(0, 36), 0);
  assert.equal(R.interesTarjetaMensual(-1, 36), 0);
  assert.equal(R.interesTarjetaMensual(12345.67, 60), 617.28);
});

test('antigüedad: solo mes y año', () => {
  assert.equal(R.antiguedad('2023-09', '2026-11-14').texto, '3 años y 2 meses');
  assert.equal(R.antiguedad('2026-11', '2026-11-14').texto, 'Menos de 1 mes');
  assert.equal(R.antiguedad('2025-11', '2026-11-14').texto, '1 año');
  assert.equal(R.antiguedad('2026-01', '2026-03-31').texto, '2 meses');
  assert.equal(R.antiguedad('2024-12', '2026-01-01').texto, '1 año y 1 mes');
  assert.equal(R.antiguedad('2023-09-15', '2026-11-14').texto, '3 años y 2 meses', 'una fecha completa se reduce a mes y año');
  assert.equal(R.antiguedad('2027-01', '2026-11-14'), null, 'mes futuro');
  assert.equal(R.antiguedad('', '2026-11-14'), null);
  assert.equal(R.antiguedad('2026-13', '2026-11-14'), null);
  assert.equal(R.antiguedad('basura', '2026-11-14'), null);
});

/* ---------- Prioridades de vida (Inicio) ---------- */
const PV = { mes: '2026-12', tasa: 60 };
const cuenta = (id, currency = 'DOP') => ({ id, currency });
test('prioridades: mes vacío → ceros, sin movimientos y ahorro sin configurar (null, no RD$0)', () => {
  const r = R.prioridadesVida({ ...PV });
  assert.deepEqual(r.filas.map((f) => f.monto), [0, 0, 0, 0]);
  assert.equal(r.sinMovimientos, true);
  assert.equal(r.ahorro, null);
  assert.equal(r.ahorroConfigurado, false);
  assert.deepEqual(r.frases, []);
});
test('prioridades: solo el SFS de la nómina no cuenta como cuidarse', () => {
  const r = R.prioridadesVida({ ...PV, por: { Salud: 1677 }, nomina: { Salud: 1677 }, movimientos: [{ type: 'income', date: '2026-12-05', amount: 1 }] });
  assert.equal(r.filas[0].monto, 0);
  assert.equal(r.bienestar, 0);
  assert.equal(r.sinMovimientos, false);
  assert.deepEqual(r.frases, [{ tipo: 'neutral' }]);
  /* Salud real + SFS: solo cuenta lo que registró */
  const r2 = R.prioridadesVida({ ...PV, por: { Salud: 1677 + 2500 }, nomina: { Salud: 1677 } });
  assert.equal(r2.filas[0].monto, 2500);
});
test('prioridades: cada una suma solo lo suyo (donaciones, experiencias sin streaming ni videojuegos, educación sin nómina)', () => {
  const r = R.prioridadesVida({
    ...PV,
    por: { 'Regalos y donaciones': 900, Viajes: 4000, Entretenimiento: 1500, Educación: 3000, Tecnología: 800 },
    sub: { 'Regalos y donaciones||Donaciones': 300, 'Regalos y donaciones||Regalos': 600, 'Entretenimiento||Streaming': 400, 'Entretenimiento||Videojuegos': 100 },
    nomina: { Educación: 1000 },
  });
  const [salud, projimo, exp, inv] = r.filas.map((f) => f.monto);
  assert.equal(salud, 0);
  assert.equal(projimo, 300);
  assert.equal(exp, 4000 + 1500 - 400 - 100);
  assert.equal(inv, 2000);
  assert.equal(r.tecnologia, 800);
  assert.equal(r.bienestar, 300 + 5000 + 2000);
});
test('prioridades: metas opcionales; «Ayudar al prójimo» nunca lleva meta', () => {
  const r = R.prioridadesVida({ ...PV, metas: { salud: 6500, experiencias: 0, invertir: -5, projimo: 3000 } });
  assert.deepEqual(r.filas.map((f) => f.meta), [6500, null, null, null]);
});
test('prioridades: la prioridad de un gasto es una sola definición (suma y lista de movimientos)', () => {
  const g = (category, subcategory, type = 'expense') => ({ type, category, subcategory });
  assert.equal(R.perteneceAPrioridad(g('Salud'), 'salud'), true);
  assert.equal(R.perteneceAPrioridad(g('Salud', '', 'card_refund'), 'salud'), true);
  assert.equal(R.perteneceAPrioridad(g('Salud', '', 'income'), 'salud'), false);
  assert.equal(R.perteneceAPrioridad(g('Regalos y donaciones', 'Regalos'), 'projimo'), false);
  assert.equal(R.perteneceAPrioridad(g('Regalos y donaciones', 'Donaciones'), 'projimo'), true);
  assert.equal(R.perteneceAPrioridad(g('Entretenimiento', 'Streaming'), 'experiencias'), false);
  assert.equal(R.perteneceAPrioridad(g('Entretenimiento', 'Cine'), 'experiencias'), true);
  assert.equal(R.perteneceAPrioridad({ ...g('Viajes', 'Vuelos'), deleted: true }, 'experiencias'), false);
});
test('prioridades: último gasto en salud (fecha real, ignora reembolsos y lo posterior al mes)', () => {
  const tx = [
    { type: 'expense', category: 'Salud', date: '2026-10-03' },
    { type: 'card_charge', category: 'Salud', date: '2026-11-20' },
    { type: 'card_refund', category: 'Salud', date: '2026-11-28' },
    { type: 'expense', category: 'Salud', date: '2027-01-02' },
    { type: 'expense', category: 'Alimentación', date: '2026-11-30' },
  ];
  assert.equal(R.ultimoGastoPrioridad(tx, 'salud', '2026-12-31'), '2026-11-20');
  assert.equal(R.ultimoGastoPrioridad([], 'salud', '2026-12-31'), null);
});
test('mensajes: tecnología > salud × 1.6 compara y da la fecha; sin gasto en salud pregunta', () => {
  const base = { ...PV, movimientos: [{ type: 'expense', date: '2026-12-02', amount: 1 }], por: { Tecnología: 1600, Salud: 1000 } };
  assert.deepEqual(R.prioridadesVida(base).frases, [{ tipo: 'neutral' }], '1600 no supera 1000 × 1.6');
  const r = R.prioridadesVida({ ...base, por: { Tecnología: 1601, Salud: 1000 }, ultimaSalud: '2026-11-20' });
  assert.deepEqual(r.frases, [{ tipo: 'tecnologiaSalud', tecnologia: 1601, salud: 1000, ultimaSalud: '2026-11-20' }]);
  const sin = R.prioridadesVida({ ...base, por: { Tecnología: 500 } });
  assert.equal(sin.frases[0].tipo, 'tecnologiaSalud');
  assert.equal(sin.frases[0].ultimaSalud, null);
});
test('mensajes: ahorro > experiencias × 4, y ambos mensajes a la vez (máximo dos)', () => {
  const mov = [
    { type: 'income', date: '2026-12-02', amount: 50000, accountId: 'a1' },
  ];
  const r = R.prioridadesVida({ ...PV, movimientos: mov, cuentas: [cuenta('a1')], cuentasAhorro: ['a1'], por: { Tecnología: 5000, Salud: 100, Viajes: 1000 } });
  assert.deepEqual(r.frases.map((f) => f.tipo), ['tecnologiaSalud', 'ahorroExperiencias']);
  assert.equal(R.prioridadesVida({ ...PV, movimientos: mov, cuentas: [cuenta('a1')], cuentasAhorro: ['a1'], por: { Viajes: 20000 } }).frases[0].tipo, 'neutral');
});
test('ahorro: entra − sale de las cuentas marcadas; retiro de ahorro resta', () => {
  const cuentas = [cuenta('ah'), cuenta('ch')];
  const mov = [
    { type: 'income', accountId: 'ah', date: '2026-12-03', amount: 10000 },
    { type: 'expense', accountId: 'ah', date: '2026-12-10', amount: 3000 },
    { type: 'income', accountId: 'ch', date: '2026-12-01', amount: 99999 },
  ];
  assert.equal(R.ahorroDelMes({ mes: '2026-12', movimientos: mov, cuentas, cuentasAhorro: ['ah'], tasa: 60 }), 7000);
  const retiro = [...mov, { type: 'transfer', accountId: 'ah', toAccountId: 'ch', date: '2026-12-12', amount: 9000, targetAmount: 9000 }];
  assert.equal(R.ahorroDelMes({ mes: '2026-12', movimientos: retiro, cuentas, cuentasAhorro: ['ah'], tasa: 60 }), -2000);
  assert.equal(R.prioridadesVida({ ...PV, movimientos: retiro, cuentas, cuentasAhorro: ['ah'] }).ahorro, -2000);
});
test('ahorro: no cuenta traslados entre ahorros propios, la AFP, otros meses ni movimientos borrados', () => {
  const cuentas = [cuenta('a1'), cuenta('a2'), cuenta('ch')];
  const mov = [
    { type: 'transfer', accountId: 'a1', toAccountId: 'a2', date: '2026-12-04', amount: 5000, targetAmount: 5000 },
    { type: 'income', accountId: 'a1', date: '2026-12-05', amount: 800, category: 'AFP (Pensiones)' },
    { type: 'income', accountId: 'a1', date: '2026-11-30', amount: 777 },
    { type: 'income', accountId: 'a1', date: '2026-12-06', amount: 555, deleted: true },
    { type: 'income', accountId: 'a2', date: '2026-12-07', amount: 1000 },
    { type: 'transfer', accountId: 'ch', toAccountId: 'a1', date: '2026-12-08', amount: 2000, targetAmount: 2000 },
  ];
  assert.equal(R.ahorroDelMes({ mes: '2026-12', movimientos: mov, cuentas, cuentasAhorro: ['a1', 'a2'], tasa: 60 }), 3000);
});
test('ahorro: cuentas en US$ se valoran en RD$ con la tasa guardada del movimiento (o la vigente)', () => {
  const cuentas = [cuenta('us', 'USD')];
  const mov = [
    { type: 'income', accountId: 'us', date: '2026-12-02', amount: 100, fxRateSnapshot: 58 },
    { type: 'income', accountId: 'us', date: '2026-12-03', amount: 10 },
  ];
  assert.equal(R.ahorroDelMes({ mes: '2026-12', movimientos: mov, cuentas, cuentasAhorro: ['us'], tasa: 60 }), 5800 + 600);
});
test('ahorro: certificados abiertos suman y retirados restan; sin cuenta marcada pero con certificados ya hay ahorro (0), no «elige»', () => {
  const cuentas = [cuenta('ch')];
  const cert = [{ id: 'c1', startDate: '2026-12-02', principal: 20000, currency: 'DOP' }, { id: 'c2', startDate: '2026-05-01', principal: 1, currency: 'DOP' }];
  const mov = [{ type: 'certificate_redemption', accountId: 'ch', certificateId: 'c2', date: '2026-12-15', amount: 4000, currency: 'DOP' }];
  const r = R.prioridadesVida({ ...PV, movimientos: mov, cuentas, certificados: cert });
  assert.equal(r.ahorroConfigurado, true);
  assert.equal(r.ahorro, 20000 - 4000);
  /* Un certificado ya fondeado desde una cuenta propia no se cuenta dos veces */
  const fondeo = [{ type: 'certificate_funding', accountId: 'ch', certificateId: 'c1', date: '2026-12-02', amount: 20000, currency: 'DOP' }];
  assert.equal(R.ahorroDelMes({ mes: '2026-12', movimientos: fondeo, cuentas, cuentasAhorro: [], certificados: cert, fondeados: ['c1'], tasa: 60 }), 20000);
  assert.equal(R.ahorroDelMes({ mes: '2026-12', movimientos: fondeo, cuentas: [cuenta('ch')], cuentasAhorro: ['ch'], certificados: cert, fondeados: ['c1'], tasa: 60 }), 0);
});
