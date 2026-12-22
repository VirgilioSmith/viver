/* Préstamos (móvil y escritorio), ahora dentro de Bancos (la lista vieja se eliminó): el detalle cambia de pestaña, exporta, simula y se estiliza (la limpieza de código/CSS no debe romperlo). */
const browserType = require('playwright')[process.env.LOANS_BROWSER || 'chromium'];
const open = require('../harness.js');
let fails = 0, n = 0; const check = (id, name, ok, extra = '') => { n++; if (!ok) fails++; console.log(`${ok ? '✓' : '✕'} ${id} ${name}${extra ? ' — ' + String(extra).slice(0, 200) : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await browserType.launch();
  for (const [w, h, t] of [[320, 640, '1'], [360, 780, '1'], [375, 812, '1'], [390, 844, '1'], [393, 852, '1'], [414, 896, '1'], [430, 932, '1'], [1440, 900, '']]) {
    process.env.TOUCH = t; const { p } = await open(b, w, h); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
    await p.evaluate(() => window.__T.go('loans')); await wait(700);
    const ok = await p.evaluate(() => { const x = document.querySelector('#page [data-act=banksOpenProduct][data-kind=loans]'); if (!x) return false; x.click(); return true }); await wait(800);
    check('P1-' + w, 'Se abre el detalle de un préstamo', ok);
    const tablist = p.locator('#loan-workspace [role=tablist]');
    const vision = tablist.locator('[data-id=vision]');
    await vision.waitFor({state:'visible'});
    await vision.focus();
    await vision.press('ArrowRight');
    const aria = await p.evaluate(() => {
      const active = document.querySelector('#loan-workspace [role=tab][aria-selected=true]');
      const panel = document.getElementById('loan-tabpanel');
      return !!active && active.dataset.id==='amort' && active===document.activeElement && active.tabIndex===0 &&
        panel?.getAttribute('aria-labelledby')===active.id && active.getAttribute('aria-controls')===panel?.id &&
        [...document.querySelectorAll('#loan-workspace [role=tab][aria-selected=false]')].every(x=>x.tabIndex===-1);
    });
    check('P8-' + w, 'Teclado, foco y asociación tab/panel correctos', aria);
    if(t){
      const mobile = await p.evaluate(() => ({
        fits: document.documentElement.scrollWidth <= innerWidth+1,
        touch: [...document.querySelectorAll('#loan-workspace [role=tab]')].every(x=>x.getBoundingClientRect().height>=43.5)
      }));
      check('P9-' + w, 'Sin desbordamiento global y pestañas táctiles de 44 px', mobile.fits&&mobile.touch, JSON.stringify(mobile));
    }
    await tablist.locator('[data-id=vision]').click();
    const mid = await p.evaluate(() => { const e = document.querySelector('.loan-detail-top h1,.loan-detail-top h2,.loan-workspace h2,.loan-workspace h1'); const k = document.querySelector('.loan-kpi,.loan-stat,.glass-loan'); return { icon: Math.max(0, ...[...document.querySelectorAll('.loan-workspace button svg,.loan-workspace [class*=icon] svg,.loan-workspace [class*=ico] svg')].map(s => s.getBoundingClientRect().width)), h: !!e } });
    check('P2-' + w, 'Los íconos del detalle tienen tamaño normal (CSS presente)', mid.icon > 0 && mid.icon < 120, JSON.stringify(mid));
    const txt = {};
    for (const tab of ['amort', 'payments', 'simulate', 'vision']) {
      await p.evaluate(t => document.querySelector(`[data-act=loanTab][data-id=${t}]`)?.click(), tab); await wait(600);
      txt[tab] = await p.evaluate(() => ({ on: document.querySelector('.loan-tab.on')?.dataset.id, len: document.querySelector('#loan-workspace')?.innerText.length }));
      if(t && (tab==='amort'||tab==='payments')){
        const layout=await p.locator('#loan-tabpanel').evaluate(panel=>{
          const scroller=panel.querySelector('.loan-table-scroll');
          const rows=[...panel.querySelectorAll('.loan-data-table tbody tr')];
          const cells=rows.flatMap(row=>[...row.cells]);
          const actions=[...panel.querySelectorAll('.loan-delete,.loan-segment button,.loan-with-actions .btn')];
          return {
            fits:scroller.scrollWidth<=scroller.clientWidth+1 && cells.every(cell=>cell.scrollWidth<=cell.clientWidth+1),
            touch:actions.length>0 && actions.every(button=>button.getBoundingClientRect().height>=43.5),
            columns:rows.every(row=>getComputedStyle(row).gridTemplateColumns.trim().split(/\s+/).length===2)
          };
        });
        check('P10-'+tab+'-'+w,'Tabla móvil en dos columnas, importes completos y acciones de 44 px', layout.fits&&layout.touch&&layout.columns,JSON.stringify(layout));
      }
    }
    check('P3-' + w, 'Las cuatro pestañas (Visión, Amortización, Historial, Simulador) cambian de contenido', ['amort', 'payments', 'simulate', 'vision'].every(k => txt[k].on === k) && new Set(Object.values(txt).map(x => x.len)).size >= 3, JSON.stringify(txt));
    await p.evaluate(() => document.querySelector('[data-act=loanTab][data-id=amort]')?.click()); await wait(500);
    const seg = await p.evaluate(() => { document.querySelector('[data-act=loanPlan][data-id=original]')?.click(); return 1 }); await wait(400);
    const plan = await p.evaluate(() => { const b = document.querySelector('[data-act=loanPlan][data-id=original]'); return { on: b?.classList.contains('on') || b?.getAttribute('aria-pressed') === 'true' || /on|active|selected/.test(b?.className || ''), bg: b ? getComputedStyle(b).borderTopStyle : '' } });
    check('P4-' + w, 'Plan de amortización seleccionado realmente', await p.locator('[data-act=loanPlan][data-id=original]').evaluate(b=>b.classList.contains('selected')||b.getAttribute('aria-pressed')==='true'), JSON.stringify(plan));
    await p.evaluate(() => document.querySelector('[data-act=loanTab][data-id=simulate]')?.click()); await wait(500);
    const financialBefore = await p.evaluate(() => {const d=window.__T.dbg();return JSON.stringify([d.loans,d.accounts,d.transactions])});
    const amount = p.locator('#loanSimAmount'), calculate = p.locator('[data-act=loanCalculate]');
    if(t){
      const form=await p.locator('#loan-tabpanel .loan-sim-fields').evaluate(fields=>{
        const mode=fields.querySelector('#loanSimMode');
        return {full:mode.clientWidth>=fields.clientWidth-2,fit:fields.scrollWidth<=fields.clientWidth+1};
      });
      check('P11-'+w,'El selector de objetivo usa todo el ancho de su fila',form.full&&form.fit,JSON.stringify(form));
    }
    const saving = p.locator('#loan-workspace .loan-saving');
    const readAmount = async () => {const text=await saving.innerText();return /[0-9]/.test(text)?Number(text.replace(/[^0-9.\-]/g,'')):NaN;};
    await amount.fill('0'); await calculate.click();
    await saving.waitFor({state:'visible'});
    check('P5a-' + w, 'Sin abonos adicionales el ahorro es cero', await readAmount()===0);
    await amount.fill('5000'); await calculate.click();
    await saving.waitFor({state:'visible'});
    const projected=await (async()=>{for(let i=0;i<30;i++){const v=await readAmount();if(v>0)return v;if(i%10===9)await calculate.click();await p.waitForTimeout(100)}return readAmount()})();
    check('P5b-' + w, 'La simulación del préstamo de prueba produce ahorro positivo', Number.isFinite(projected)&&projected>0, projected);
    check('P5c-' + w, 'La simulación no modifica los registros financieros', financialBefore===await p.evaluate(() => {const d=window.__T.dbg();return JSON.stringify([d.loans,d.accounts,d.transactions])}));
    await p.evaluate(() => document.querySelector('[data-act=banksCloseProduct]')?.click()); await wait(500);
    check('P6-' + w, 'Volver a la lista de Bancos cierra el detalle', await p.evaluate(() => !document.querySelector('#loan-workspace')));
    check('P7-' + w, 'Sin errores de página', errs.length === 0, errs.join('|')); await p.context().close();
  }
  console.log(fails ? `\nFALLAN: ${fails} de ${n}` : `\nOK: ${n} comprobaciones superadas`); await b.close(); process.exit(fails ? 1 : 0);
})();
