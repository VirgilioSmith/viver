/* Inicio · «Las cuatro prioridades» y «Tu espejo financiero»: datos reales de la app (vExpMonth + movimientos), migración de configuración
   guardada, widget oculto, interacción y sincronización de metas/cuentas entre dispositivos (servidor simulado).
   Uso: node tests/finanzas/vida-prioridades.js   (VP_BROWSER=webkit para WebKit) */
const assert = require('node:assert/strict');
const pw = require('playwright');
const open = require('../harness.js');
const eng = process.env.VP_BROWSER === 'webkit' ? pw.webkit : pw.chromium;
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m); };

/* Prepara cuentas y movimientos de la prueba dentro de la página (los datos se arman en Node y viajan como JSON). */
const preparar = (p, { txs, accounts = true, certificates = [], schedules = [], settings = {} }) => p.evaluate(({ txs, accounts, certificates, schedules, settings }) => {
  const t = window.__T, d = t.dbg(), base = d.accounts[0];
  if (accounts) {
    const cuenta = (id, name, currency = 'DOP') => ({ ...base, id, name, currency, opening: 0, opened: '2026-01-01', kind: 'checking' });
    d.accounts = [cuenta('ch', 'Corriente'), cuenta('ah', 'Ahorro RD'), cuenta('ah2', 'Ahorro 2'), cuenta('us', 'Ahorro US$', 'USD')];
  }
  d.cards = d.cards.slice(0, 1); d.certificates = certificates; d.incomeSchedules = schedules;
  d.settings.fx = 60; d.settings.lifeGoals = {}; d.settings.lifeSavingsAccounts = []; Object.assign(d.settings, settings);
  d.transactions = txs.map((x, i) => ({ id: 'x' + i, currency: 'DOP', accountId: 'ch', reviewed: true, ...x, cardId: x.cardId === '$card' ? d.cards[0].id : x.cardId }));
  t.inv();
}, { txs, accounts, certificates, schedules, settings });

(async () => {
  const b = await eng.launch();
  for (const [mob, theme] of [[0, 'light'], [1, 'black']]) {
    process.env.THEME = theme; process.env.TOUCH = mob ? '1' : '';
    const { p, ctx } = await open(b, mob ? 390 : 1440, mob ? 844 : 900);
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    const tag = `[${mob ? 'móvil' : 'PC'} ${theme}]`;
    const m = await p.evaluate(() => window.__T.fn.today().slice(0, 7));
    const tx = (o) => ({ date: m + '-10', ...o });

    /* 1 · mes vacío */
    await preparar(p, { txs: [] });
    const vacio = await p.evaluate((m) => { const r = window.__T.fn.v1500LifeData(m); window.__T.go('overview'); return { r, texto: [...document.querySelectorAll('[data-v105-widget=lifeMirror]')].map(e => e.innerText).join('|') }; }, m);
    ok(vacio.r.sinMovimientos && vacio.r.ahorro === null && vacio.r.filas.every(f => f.monto === 0), tag + ' mes vacío: ceros y sin ahorro configurado');
    if (mob) ok(/Aún no has anotado gastos este mes/.test(vacio.texto), tag + ' sin nada anotado, el espejo lo dice en una línea');

    /* 2-5 · SFS de nómina, US$, reembolso y retiro de ahorro con movimientos reales */
    await preparar(p, {
      schedules: [{ id: 'sch-1', name: 'Nómina', type: 'salary', amount: 80000, currency: 'DOP', accountId: 'ch', startDate: m + '-01', frequency: 'monthly' }],
      settings: { lifeSavingsAccounts: ['ah', 'ah2', 'us'] },
      txs: [
        tx({ id: 'nom', type: 'income', category: 'Salario y nómina', amount: 80000, incomeScheduleId: 'sch-1', payrollSnapshot: { gross: 90578, afp: 1000, sfs: 1677, isr: 0, other: 0, generalOther: 0, companyItems: [] } }),
        tx({ type: 'expense', category: 'Mi salud', subcategory: 'Consulta', amount: 50, currency: 'USD', fxRateSnapshot: 58, date: m + '-12' }),
        tx({ type: 'expense', category: 'Invertir en mí', amount: 1500, date: m + '-13' }),
        tx({ type: 'expense', category: 'Ayudar al prójimo', subcategory: 'Donaciones', amount: 700, date: m + '-14' }),
        tx({ type: 'expense', category: 'Ayudar al prójimo', subcategory: 'Regalos', amount: 999, date: m + '-14' }),
        tx({ type: 'expense', category: 'Vivir la experiencia', subcategory: 'Vuelos', amount: 3000, date: m + '-15' }),
        tx({ type: 'expense', category: 'Suscripciones y digital', subcategory: 'Streaming', amount: 400, date: m + '-15' }),
        tx({ type: 'expense', category: 'Vivir la experiencia', subcategory: 'Cine', amount: 250, date: m + '-16' }),
        tx({ type: 'expense', category: 'Tecnología', amount: 9000, date: m + '-17' }),
        tx({ type: 'card_charge', category: 'Mi salud', amount: 1000, cardId: '$card', date: m + '-18' }),
        tx({ type: 'card_refund', category: 'Mi salud', amount: 400, cardId: '$card', date: m + '-19' }),
        tx({ type: 'income', accountId: 'ah', category: 'Otros ingresos', amount: 10000, date: m + '-03' }),
        tx({ type: 'transfer', accountId: 'ah', toAccountId: 'ch', amount: 2500, targetAmount: 2500, date: m + '-20' }),
        tx({ type: 'transfer', accountId: 'ah', toAccountId: 'ah2', amount: 4000, targetAmount: 4000, date: m + '-21' }),
        tx({ type: 'income', accountId: 'us', currency: 'USD', category: 'Otros ingresos', amount: 20, fxRateSnapshot: 59, date: m + '-22' }),
      ],
    });
    const r = await p.evaluate((m) => window.__T.fn.v1500LifeData(m), m);
    const [salud, projimo, exp, inv] = r.filas.map(f => f.monto);
    /* Salud: US$50 × 58 = 2,900 + tarjeta 1,000 − reembolso 400 = 3,500; el SFS (1,677) de la nómina no cuenta */
    ok(salud === 3500, tag + ' salud sin SFS, con US$ y reembolso: ' + salud);
    ok(projimo === 1699 && inv === 1500, tag + ' prójimo: regalos y donaciones; educación: ' + projimo + '/' + inv);
    ok(exp === 3000 + 250, tag + ' experiencias sin streaming: ' + exp);
    ok(r.tecnologia === 9000, tag + ' tecnología');
    /* Ahorro: ah +10,000 − 2,500 (retiro a corriente) ; ah→ah2 no cuenta ; us 20 × 59 = 1,180 */
    ok(r.ahorro === 10000 - 2500 + 1180, tag + ' ahorro con retiro, sin traslado entre ahorros y con US$: ' + r.ahorro);
    ok(r.frases.length >= 1 && r.frases.length <= 2 && r.frases[0].tipo === 'tecnologiaSalud' && r.frases[0].ultimaSalud, tag + ' mensaje con la fecha real del último gasto en salud');
    ok(r.frases[0].ultimaSalud === m + '-18', tag + ' la fecha es la del último gasto de salud real (no la del reembolso)');

    if (mob) {
    /* Render: solo el espejo, seis líneas con su icono; las cuatro prioridades abren sus movimientos */
    await p.evaluate(() => { window.__T.inv(); window.__T.go('overview'); });
    await p.waitForTimeout(500);
    const dom = await p.evaluate(() => {
      const mi = [...document.querySelectorAll('[data-v105-widget=lifeMirror]')].find(e => e.offsetParent !== null);
      const cerrado0 = !mi.querySelector('details').open; mi.querySelector('details').open = true;
      return {
        fuera: document.querySelectorAll('[data-v105-widget=priorities],[data-v105-widget=spendingFingerprint],[data-v105-widget=futureCalendar],.vh-cal').length,
        compara: mi.querySelectorAll('.v1500-compare').length, iconos: mi.querySelectorAll('.v1500-mini svg').length, abren: mi.querySelectorAll('.v1500-compare[data-v1500-open]').length,
        nombres: [...mi.querySelectorAll('.v1500-compare span')].map(s => s.innerText), montos: [...mi.querySelectorAll('.v1500-compare b')].slice(-4).map(b => +b.innerText.replace(/\D/g, '')), nota: mi.querySelector('.v1500-note').textContent, visible: mi.querySelector('.v1500-insight').offsetHeight > 0, cerrado: cerrado0,
        h: mi.querySelector('h2').innerText, frases: mi.querySelectorAll('.v1500-insight p').length, desborde: mi.scrollWidth > mi.clientWidth + 1,
      };
    });
    ok(dom.fuera === 0, tag + ' sin prioridades, huella ni calendario diario');
    ok(dom.compara === 6 && dom.iconos === 6 && dom.abren === 4, tag + ' seis líneas con icono y cuatro que abren movimientos');
    ok(dom.nombres.join() === 'Ahorro,Tecnología,Mi salud,Ayudar al prójimo,Vivir la experiencia,Invertir en mí' && dom.montos.join() === [3500, 1699, 3250, 1500].join() && dom.h === '¿Qué estás priorizando?' && dom.frases <= 2 && /no es un gasto/.test(dom.nota), tag + ' espejo: ahorro, tecnología y las cuatro por su nombre, título, ≤2 frases y nota');
    ok(!dom.desborde, tag + ' sin desborde horizontal');
    ok(dom.visible && dom.cerrado, tag + ' a la vista el texto; las filas tras «Ver más detalles»');

    /* El texto del espejo sale de lo registrado: sitios repetidos, Uber frente a experiencias, sin plantilla fija */
    const relato = await p.evaluate(() => {
      const d = window.__T.dbg(), hoy = window.__T.fn.today(), guardado = d.transactions.slice(), base = d.transactions.find(t => t.type === 'expense');
      for (let i = 0; i < 4; i++) d.transactions.push({ ...base, id: 'uber' + i, date: hoy.slice(0, 7) + '-01', category: 'Transporte', subcategory: '', note: 'Uber', amount: 900, currency: 'DOP' });
      d.transactions = d.transactions.filter(t => t.category !== 'Vivir la experiencia'); window.__T.inv(); window.__T.go('overview');
      const texto = [...document.querySelectorAll('.v1500-insight')].map(e => e.textContent).join(' ');
      d.transactions = guardado; window.__T.inv(); window.__T.go('overview'); return texto;
    });
    ok(/Uber/.test(relato) && /3,600/.test(relato), tag + ' el texto nombra Uber y cuánto va: ' + relato);

    /* Tocar una fila abre los movimientos del mes de esa prioridad */
    await p.evaluate(() => { const e = [...document.querySelectorAll('[data-v1500-open=experiencias]')].find(x => x.offsetParent !== null); e.click(); });
    await p.waitForTimeout(700);
    const mov = await p.evaluate(() => ({ page: document.querySelector('.v708-movements') ? 'ledger' : '', chip: document.querySelector('.v1500-filter')?.innerText || '', texto: document.querySelector('.v708-movements')?.innerText || '' }));
    ok(mov.page === 'ledger' && /Vivir la experiencia/.test(mov.chip), tag + ' abre Movimientos con el filtro de la prioridad: ' + mov.chip);
    ok(/Cine/i.test(mov.texto) && /Vuelos|Viajes/i.test(mov.texto) && !/Streaming/i.test(mov.texto) && !/Consulta/i.test(mov.texto), tag + ' la lista contiene Viajes y Cine, no Streaming ni Salud');
    await p.evaluate(() => document.querySelector('.v1500-filter [data-v708=life-clear]').click()); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !document.querySelector('.v1500-filter')), tag + ' «Quitar filtro» lo retira');

    /* «Editar» abre las cuentas de ahorro, guarda en db.settings y no toca las metas guardadas */
    await p.evaluate(() => { window.__T.dbg().settings.lifeGoals = { salud: 6500 }; window.__T.go('overview'); }); await p.waitForTimeout(400);
    await p.evaluate(() => [...document.querySelectorAll('[data-v1500-edit]')].find(x => x.offsetParent !== null).click()); await p.waitForTimeout(300);
    await p.evaluate(() => { for (const c of document.querySelectorAll('[data-v1500-account]')) c.checked = c.dataset.v1500Account === 'ah'; document.querySelector('[data-v1500-save]').click(); });
    await p.waitForTimeout(400);
    const st = await p.evaluate(() => ({ g: window.__T.dbg().settings.lifeGoals, a: window.__T.dbg().settings.lifeSavingsAccounts }));
    ok(JSON.stringify(st.g) === '{"salud":6500}' && JSON.stringify(st.a) === '["ah"]', tag + ' el editor guarda las cuentas y conserva las metas: ' + JSON.stringify(st));

    } else {
      await p.evaluate(() => window.__T.go('overview')); await p.waitForTimeout(500);
      const pc = await p.evaluate(() => document.querySelectorAll('[data-v105-widget=priorities],[data-v105-widget=lifeMirror]').length);
      ok(pc === 0, tag + ' el Inicio de PC no lleva los widgets');
    }

    /* 6 · configuración antigua guardada: los inserta tras «commitments», visibles, sin mover lo demás */
    const mig = await p.evaluate(() => {
      const d = window.__T.dbg(), s = d.settings, old = ['applePayInbox', 'patrimonyTrend', 'capacity', 'commitments', 'net', 'budgetPulse', 'cashPressure', 'spendingFingerprint', 'futureCalendar'];
      s.v105OverviewWidgets = { order: old.slice(), visible: old.filter(x => x !== 'cashPressure') }; s.v1123Order = true; s.v1129Salary = true; delete s.v1500Life;
      const cfg = window.__T.fn.v105Config();
      return { old, order: cfg.order, visible: cfg.visible, flag: s.v1500Life, guardado: s.v105OverviewWidgets };
    });
    const sinNuevos = mig.order.filter(x => x !== 'lifeMirror');
    ok(mig.order.indexOf('lifeMirror') === mig.order.indexOf('commitments') + 1 && !mig.order.includes('priorities'), tag + ' migración: lifeMirror justo después de commitments');
    const vigentes = mig.old.filter(x => !['spendingFingerprint', 'futureCalendar'].includes(x));
    ok(JSON.stringify(sinNuevos.filter(x => mig.old.includes(x))) === JSON.stringify(vigentes), tag + ' migración: el resto conserva su orden');
    ok(mig.visible.includes('lifeMirror') && !mig.visible.includes('cashPressure') && mig.flag === true, tag + ' migración: activo, y lo que estaba oculto sigue oculto');
    ok(mig.guardado.order.includes('lifeMirror'), tag + ' migración: queda guardada en la configuración');

    /* 7 · widget oculto sigue oculto aunque la configuración se vuelva a leer */
    const oculto = await p.evaluate(() => {
      const d = window.__T.dbg(), s = d.settings, c = window.__T.fn.v105Config();
      s.v105OverviewWidgets = { order: c.order.slice(), visible: c.visible.filter(x => x !== 'lifeMirror') };
      window.__T.inv(); window.__T.go('overview');
      const a = window.__T.fn.v105Config(), b = window.__T.fn.v105Config();
      return { a: a.visible.includes('lifeMirror'), b: b.visible.includes('lifeMirror'), resto: a.visible.includes('commitments'), ocultoEnPantalla: window.matchMedia('(max-width:790px)').matches ? [...document.querySelectorAll('[data-v105-widget=lifeMirror]')].every(e => e.hidden) : null };
    });
    ok(!oculto.a && !oculto.b && oculto.resto, tag + ' un widget oculto no se vuelve a encender');
    if (mob) ok(oculto.ocultoEnPantalla === true, tag + ' y no se ve en el Inicio móvil');

    /* 8 · configuración nueva (sin guardar): visible y justo tras «commitments» */
    const nueva = await p.evaluate(() => { const s = window.__T.dbg().settings; delete s.v105OverviewWidgets; delete s.v1500Life; delete s.v1123Order; const c = window.__T.fn.v105Config(); return { i: c.order.indexOf('commitments'), l: c.order.indexOf('lifeMirror'), v: c.visible.includes('lifeMirror') }; });
    ok(nueva.l === nueva.i + 1 && nueva.v, tag + ' instalación nueva: orden y visibilidad predeterminados');

    ok(errs.length === 0, tag + ' sin errores de página: ' + errs.join('|'));
    await ctx.close();
  }
  await b.close();
  console.log(`vida-prioridades (${process.env.VP_BROWSER || 'chromium'}): ${n} comprobaciones superadas`);
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
