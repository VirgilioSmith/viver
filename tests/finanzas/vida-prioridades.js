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
    if (mob) ok(/Aún no hay movimientos/.test(vacio.texto) && /Elige tu cuenta de ahorro/.test(vacio.texto), tag + ' mes vacío invita a registrar y pide elegir cuenta de ahorro (no RD$0)');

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
    /* Render: ambos widgets, cuatro filas, sin barra en «prójimo», meta con barra, tres barras */
    await p.evaluate(() => { const d = window.__T.dbg(); d.settings.lifeGoals = { salud: 6500, experiencias: 5000 }; window.__T.inv(); window.__T.go('overview'); });
    await p.waitForTimeout(500);
    const dom = await p.evaluate((mob) => {
      const vis = (s) => [...document.querySelectorAll(s)].find(e => e.offsetParent !== null);
      const pr = vis('[data-v105-widget=priorities]'), mi = vis('[data-v105-widget=lifeMirror]');
      return {
        filas: pr.querySelectorAll('.v1500-row').length,
        barras: [...pr.querySelectorAll('.v1500-row')].map(r => !!r.querySelector('.v1500-bar')),
        meta: [...pr.querySelectorAll('.v1500-amt small')].map(s => s.innerText),
        titulo: pr.querySelector('h2').innerText, compara: mi.querySelectorAll('.v1500-compare').length,
        nombres: [...mi.querySelectorAll('.v1500-compare span')].map(s => s.innerText), montos: [...mi.querySelectorAll('.v1500-compare b')].slice(-4).map(b => +b.innerText.replace(/\D/g, '')), nota: mi.querySelector('.v1500-note').innerText,
        h: mi.querySelector('h2').innerText, frases: mi.querySelectorAll('.v1500-insight p').length,
        desborde: [pr, mi].some(e => e.scrollWidth > e.clientWidth + 1),
      };
    }, mob);
    ok(dom.filas === 4 && JSON.stringify(dom.barras) === '[true,false,true,false]', tag + ' barras solo con meta y nunca en «prójimo»: ' + JSON.stringify(dom.barras));
    ok(dom.meta.length === 2 && /^de RD\$6,500/.test(dom.meta[0]), tag + ' «de RD$X» solo con meta: ' + dom.meta);
    ok(dom.nombres.join() === 'Ahorro,Tecnología,Mi salud,Ayudar al prójimo,Vivir la experiencia,Invertir en mí' && dom.montos.join() === [3500, 1699, 3250, 1500].join() && dom.h === '¿Qué estás priorizando?' && dom.frases <= 2 && /no es un gasto/.test(dom.nota), tag + ' espejo: ahorro, tecnología y las cuatro por su nombre, título, ≤2 frases y nota');
    ok(!dom.desborde, tag + ' sin desborde horizontal');

    /* Tocar una fila abre los movimientos del mes de esa prioridad */
    await p.evaluate(() => { const e = [...document.querySelectorAll('[data-v1500-open=experiencias]')].find(x => x.offsetParent !== null); e.click(); });
    await p.waitForTimeout(700);
    const mov = await p.evaluate(() => ({ page: document.querySelector('.v708-movements') ? 'ledger' : '', chip: document.querySelector('.v1500-filter')?.innerText || '', texto: document.querySelector('.v708-movements')?.innerText || '' }));
    ok(mov.page === 'ledger' && /Vivir la experiencia/.test(mov.chip), tag + ' abre Movimientos con el filtro de la prioridad: ' + mov.chip);
    ok(/Cine/i.test(mov.texto) && /Vuelos|Viajes/i.test(mov.texto) && !/Streaming/i.test(mov.texto) && !/Consulta/i.test(mov.texto), tag + ' la lista contiene Viajes y Cine, no Streaming ni Salud');
    await p.evaluate(() => document.querySelector('.v1500-filter [data-v708=life-clear]').click()); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !document.querySelector('.v1500-filter')), tag + ' «Quitar filtro» lo retira');

    /* «Editar» abre metas y cuentas de ahorro, y guarda en db.settings */
    await p.evaluate(() => window.__T.go('overview')); await p.waitForTimeout(400);
    await p.evaluate(() => [...document.querySelectorAll('[data-v1500-edit]')].find(x => x.offsetParent !== null).click()); await p.waitForTimeout(300);
    await p.fill('[data-v1500-goal=invertir]', '2,000'); await p.fill('[data-v1500-goal=salud]', '');
    await p.evaluate(() => { for (const c of document.querySelectorAll('[data-v1500-account]')) c.checked = c.dataset.v1500Account === 'ah'; document.querySelector('[data-v1500-save]').click(); });
    await p.waitForTimeout(400);
    const st = await p.evaluate(() => ({ g: window.__T.dbg().settings.lifeGoals, a: window.__T.dbg().settings.lifeSavingsAccounts }));
    ok(JSON.stringify(st.g) === '{"experiencias":5000,"invertir":2000}' && JSON.stringify(st.a) === '["ah"]', tag + ' el editor guarda metas y cuentas en settings: ' + JSON.stringify(st));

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
    const sinNuevos = mig.order.filter(x => !['priorities', 'lifeMirror'].includes(x));
    ok(mig.order.indexOf('priorities') === mig.order.indexOf('commitments') + 1 && mig.order.indexOf('lifeMirror') === mig.order.indexOf('priorities') + 1, tag + ' migración: priorities y lifeMirror justo después de commitments');
    ok(JSON.stringify(sinNuevos.filter(x => mig.old.includes(x))) === JSON.stringify(mig.old), tag + ' migración: el resto conserva su orden');
    ok(mig.visible.includes('priorities') && mig.visible.includes('lifeMirror') && !mig.visible.includes('cashPressure') && mig.flag === true, tag + ' migración: activos, y lo que estaba oculto sigue oculto');
    ok(mig.guardado.order.includes('priorities'), tag + ' migración: queda guardada en la configuración');

    /* 7 · widget oculto sigue oculto aunque la configuración se vuelva a leer */
    const oculto = await p.evaluate(() => {
      const d = window.__T.dbg(), s = d.settings, c = window.__T.fn.v105Config();
      s.v105OverviewWidgets = { order: c.order.slice(), visible: c.visible.filter(x => x !== 'priorities') };
      window.__T.inv(); window.__T.go('overview');
      const a = window.__T.fn.v105Config(), b = window.__T.fn.v105Config();
      return { a: a.visible.includes('priorities'), b: b.visible.includes('priorities'), espejo: a.visible.includes('lifeMirror'), ocultoEnPantalla: window.matchMedia('(max-width:790px)').matches ? [...document.querySelectorAll('[data-v105-widget=priorities]')].every(e => e.hidden) : null };
    });
    ok(!oculto.a && !oculto.b && oculto.espejo, tag + ' un widget oculto no se vuelve a encender');
    if (mob) ok(oculto.ocultoEnPantalla === true, tag + ' y no se ve en el Inicio móvil');

    /* 8 · configuración nueva (sin guardar): ambos visibles y justo tras «commitments» */
    const nueva = await p.evaluate(() => { const s = window.__T.dbg().settings; delete s.v105OverviewWidgets; delete s.v1500Life; delete s.v1123Order; const c = window.__T.fn.v105Config(); return { i: c.order.indexOf('commitments'), p: c.order.indexOf('priorities'), l: c.order.indexOf('lifeMirror'), v: c.visible.includes('priorities') && c.visible.includes('lifeMirror') }; });
    ok(nueva.p === nueva.i + 1 && nueva.l === nueva.i + 2 && nueva.v, tag + ' instalación nueva: orden y visibilidad predeterminados');

    ok(errs.length === 0, tag + ' sin errores de página: ' + errs.join('|'));
    await ctx.close();
  }
  await b.close();
  console.log(`vida-prioridades (${process.env.VP_BROWSER || 'chromium'}): ${n} comprobaciones superadas`);
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
