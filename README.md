# viver 1.1

PWA de finanzas personales en español (RD$ y US$). Sitio estático publicado en **GitHub Pages**; los datos viven en el dispositivo y se sincronizan con **un único proyecto Supabase (plan Free)**.

Ver de un vistazo cuánto tienes, cuánto debes y qué viene; registrar gastos, ingresos, pagos y préstamos sin hojas de cálculo. Todo sigue el acento elegido y los temas Claro y Black (motor Liquid Glass).

## Estructura

```text
index.html · manifest.webmanifest   entrada (sin Service Worker)
src/app.js                          lógica y vistas
src/*.css                           estilos (cascada por versión ?v=)
src/intelligence/                   viver Intelligence (motor + interfaz, cálculo local)
src/wrapped/                        viver Wrapped (historias de períodos cerrados, cálculo local)
src/liquid-glass.{css,js}   motor óptico
src/supabase-rpc-guard.js           guardián del motor de sincronización
src/split-view.{css,js}             vista dividida (solo Web PC)
vendor/                             supabase-js (sin compilación)
supabase/migrations · rollback · tests · functions    base de datos (RLS) y Edge Functions de Apple Pay
tests/                              Playwright y Node
```

## Ejecutar y probar

No hay compilación: `python3 -m http.server 8000` y abre `http://localhost:8000`.

```bash
node tests/smoke.js            # recorrido general sin errores
node tests/sincronizacion-v1.js  # sincronización: cero reintentos infinitos, versión mínima
node tests/liquid-glass.js     # material óptico, accesibilidad, ilustraciones
node tests/regresion-visual.js # 72 capturas contra la línea base (--base para regenerarla)
```

### Siempre en los dos motores: Chromium y WebKit (Safari/iPhone)

viver se usa sobre todo en iPhone (Safari = WebKit). Todo cambio se prueba en **Chromium y en WebKit**:

```bash
node tests/arranque.js                          # Chromium: 17 escenarios de arranque
ARRANQUE_BROWSER=webkit node tests/arranque.js  # WebKit: los mismos 17 escenarios
node tests/transicion-mes.js                    # cambio de mes/año en zona UTC-4 (TRANSICION_BROWSER=webkit para Safari)
```

Instalar WebKit una vez (Playwright ya trae Chromium):

```bash
npx playwright install webkit
npx playwright install-deps webkit
```

En una sesión en la nube de Claude, la red del entorno debe permitir `cdn.playwright.dev` y `playwright.download.prss.microsoft.com` para descargar WebKit.

Para revisar a ojo una pantalla en WebKit: `require('playwright').webkit.launch()` con `tests/harness.js` (mismo arnés que Chromium) y captura de la vista cambiada, en móvil (390 px, `TOUCH=1`) y PC (1440 px), Claro y Black.

La CI (`.github/workflows/ci.yml`) ejecuta `tests/arranque.js` y las suites de Wallet, conciliación y movimientos en Chromium **y** WebKit en cada push a `main`; un fallo en cualquiera de los dos motores es un fallo.

## Responsive: Mobile First, Desktop Optimized

* **Una sola frontera:** `≤ 790 px` es móvil (dock inferior, carruseles, hojas inferiores; `isMobileViewport()` en JS y `@media (max-width:790px)` en CSS) y `≥ 791 px` es escritorio (barra lateral, rejillas, paneles, tablas). Ningún estilo de un lado puede depender de otro breakpoint para activarse. Los menús de escritorio que solo tienen sentido con ratón usan además `(hover:hover) and (pointer:fine)`, así un teléfono en horizontal sigue viendo la experiencia móvil.
* **Universal vs. específico:** tipografía, colores, tokens de KPI (`--vk-*`), Liquid Glass y la lógica financiera son únicos; la distribución (columnas, paneles, tablas en PC; carruseles y hojas en móvil) es propia de cada experiencia.
* **Escritorio estrecho (791–1199 px):** la barra superior no salta a una segunda fila y el selector de mes no flota sobre las pestañas del módulo.
* **Pantallas muy anchas (≥ 2200 px):** el contenido se centra con un máximo de 1840 px (mismas rejillas que a 1920 px) en lugar de estirarse hasta 3 700 px.
* **Zoom del navegador (50–200 %):** 100 % es el diseño de referencia; nunca se escala con CSS. Al acercar, el área útil se reduce y las páginas **crecen con su contenido y se desplazan en vertical** (Bancos y Configuración ya no se fijan a la altura de la ventana con `overflow:hidden`). El zoom se emula con ventana CSS = ventana × 100 / zoom (1280 px al 150 % = 853 px; al 200 % = 640 px, ya móvil).
* **Selector de mes (`.vmes`):** «Mes actual» por defecto (fecha de República Dominicana), arriba a la derecha y alineado con el borde del contenido, mismo estilo que en Resumen; al pulsarlo se elige cualquier mes y ↺ vuelve al actual. Wallet y Bancos PC lo tienen; en Bancos móvil es solo un icono de calendario bajo «Filtrar instituciones».
* **Prueba:** `node tests/responsive-base.js` (y `RESP_BROWSER=webkit`) recorre 26 vistas en 22 tamaños de 320 a 3840 px, vertical, horizontal y táctil; `node tests/selector-mes.js` (y `MES_BROWSER=webkit`) cubre el selector y la estructura de Bancos PC de 853 a 1440 px.

## Gráficos financieros (datos reales, sin simulaciones)

* **Wallet · Evolución del crédito utilizado:** serie del **saldo** de deuda por fecha (no consumos acumulados) con `v12CardHistorical` (compras, avances, pagos, reembolsos, intereses y comisiones, DOP/USD); US$ a la tasa vigente; fechas anteriores al inicio conocido no se dibujan. Su último punto = «Deuda utilizada». PC: bajo «Mis productos» y «Estado del crédito»; móvil: bajo «Estado del crédito». Prueba: `node tests/wallet-evolucion.js`.
* **Escenarios extremos:** `node tests/escenarios-extremos.js` fuerza datos vacíos, negativos, enormes, sin tasa, fechas/importes inválidos y comprueba que ninguna página muestre «NaN/undefined».

## Ingresos anticipados · Bonificación y Doble sueldo

* **Una sola colección** `db.extraIncomes` (sincronizada por el motor único `v405`): previsión con empresa/fuente, ejercicio, fecha estimada, moneda, bruto, neto, ISR, tasa efectiva, cuenta, estado (pendiente / recibido / cancelado) y observaciones. Se gestiona en **Ingresos → Ingresos anticipados** (y desde «Tipo de ingreso» del cobro).
* **Bonificación:** ISR = bruto − neto; tasa = ISR / bruto. **Doble sueldo** (salario de Navidad legal): neto = bruto, ISR 0, AFP 0, ARS 0, exento. No hay fórmulas de antigüedad, escalas, AFP ni ARS.
* **Ciclo:** registrar → se proyecta el **neto** (flujo de caja y capacidad quedan separados de lo recibido) → «Confirmar recepción» crea **un solo movimiento** (`scheduleKey extra:<id>`, idempotente) por el **neto** con el desglose bruto/ISR/neto y la estimación original → el balance sube solo por el neto. El estado «recibido» se deriva del movimiento: si se elimina, la previsión vuelve a pendiente sin huérfanos; «Ajustar lo recibido» actualiza el mismo movimiento (y deja la revisión).
* **Integración:** historial anual por concepto/empresa con ISR e interanual, impuestos (ISR por concepto), capacidad de endeudamiento (los extraordinarios no cuentan como sueldo recurrente), flujo proyectado e Intelligence (`income-extra`). Prueba: `node tests/bonificacion-doble-sueldo.js` (`XI_BROWSER=webkit`).

## Explorar unificado (Buscar integrado)

Buscar ya no es una sección de la navegación móvil: la barra tiene cuatro botones (Inicio, Wallet, Bancos, Explorar) y la ruta heredada `mobilesearch` abre Explorar en estado de búsqueda. Explorar muestra las ocho herramientas (Ingresos, Egresos, Neto, Presupuesto, Categorías, Suscripciones, Entre personas, Horizonte) con la estética de cristal de Buscar y sus indicadores reales. En Explorar la barra inferior se convierte en Inicio · centro estratégico · Buscar; al pulsar Buscar pasa a ser el campo de búsqueda (sin cambiar de página, sobre el teclado con `visualViewport`) y los resultados, las sugerencias y viver Intelligence usan el mismo motor de siempre (`v154SearchResultsUpdate`, `vSearchIntent`, `vSearchIntelAsk`). Sin consulta, al salir del campo vuelve la exploración. Prueba: `node tests/explorar-unificado.js` (con `EXPL_BROWSER=webkit`).

## Coherencia cruzada de cálculos

`node tests/coherencia-cruzada.js` (`CRUZ_BROWSER=webkit`, semilla `SEMILLA=n`) con datos simulados y fecha fija: (1) oráculo independiente desde los movimientos crudos (saldos, deuda/disponible/utilización de tarjetas, totales del mes, amortización del préstamo, patrimonio = activos − pasivos); (2) caché vs cálculo directo tras mutaciones aleatorias reproducibles; (3) leyes de conservación por operación (ingreso, gasto, cargo/pago de tarjeta, transferencia, pago de préstamo, préstamos entre personas, ajuste) sobre el patrimonio neto; (4) las cifras que cita Intelligence cuadran con el motor; (5) la misma cifra aparece en todas las vistas (PC y móvil) y al cambiar de mes.

`node tests/integridad-escenario.js` (`CRUZ_BROWSER=webkit`): escenario controlado (saldo 100.000, ingreso 50.000, gasto 10.000, tarjeta 15.000/pago 5.000/devolución 2.000, transferencia propia 20.000, préstamo 30.000 con capital 3.000 e intereses 1.000) con resultados calculados a mano (egresos netos 24.000, resultado 26.000, líquido 161.000, tarjeta 8.000, préstamo 27.000, patrimonio 126.000); invariantes (transferencia, pago de tarjeta y capital no son gasto; orden de movimientos indiferente; crear + revertir restaura; saldo histórico), 1.000 × RD$0,01 exactos, multimoneda con comisión, febrero bisiesto y cambio de año, «hoy» en America/Santo_Domingo y capacidad de endeudamiento sin tope en 100 %. Nota de modelo: crear un préstamo no acredita efectivo; el desembolso debe registrarse en la cuenta (el escenario usa un ajuste).

## Notificaciones, buscador global y límites de la Dynamic Island

* **Centro de notificaciones:** en PC es un panel lateral izquierdo junto a la barra de navegación (campana con contador abajo del menú lateral; sin sol/luna ni campana en el encabezado; el cambio de apariencia vive en Configuración). En móvil es la hoja a pantalla completa con la campana del encabezado. Cuatro pestañas (Todo · No leídas · Alertas · Wrapped), un solo modelo (`vnItems`: avisos financieros, hallazgos de Intelligence y estrenos de Wrapped), paginación dinámica según el alto disponible (sin scroll) y lectura persistida en `db.settings.notifRead` (se sincroniza como el resto de la configuración). Leer nunca elimina ni se marca solo al abrir; «Estás al día» cuando no hay pendientes. Cada aviso puede continuar en el buscador con su contexto.
* **Buscador global unificado:** un solo cerebro (`vSearchIntent`, `vsSuggest`, `vsPredictive`, `vsFix`) para PC (Ctrl/Cmd+K, flechas, Enter, Escape) y móvil. Detecta intención (navegar, consultar, comparar, tendencia, anomalías, riesgo, oportunidades, simular, operación), corrige errores ortográficos, reconoce bancos, tarjetas y meses reales y propone preguntas con cifras reales; sin escribir muestra «Para ti ahora» con la situación actual. Las respuestas salen del motor `ViveIntelligence.query`, que conserva el contexto de la conversación («¿Y el mes anterior?»).
* **Dynamic Island / Live Activities — límites reales (no se imita):** la isla física solo la controla el sistema. Un Live Activity requiere una app **nativa** (ActivityKit + extensión de WidgetKit, actualizada por la app o por notificaciones push de APNs); Safari, WebKit y las PWA no tienen API para dibujar en la isla ni para crear Live Activities. Por eso viver **no** simula una isla. Lo que una PWA sí puede aprovechar y viver usa: (1) el **centro de notificaciones** como único almacén de acontecimientos, con prioridad, estado leído/no leído, origen y acción; (2) la **insignia del icono** (Badging API) con los avisos sin leer, solo en la app instalada y con el permiso de notificaciones. Quedan fuera por reglas del proyecto: Web Push (exige Service Worker, prohibido, y un servidor de envío) y una app nativa con ActivityKit (exige el Apple Developer Program, de pago). Pruebas: `node tests/notifications-center.js`, `tests/buscador-inteligente.js` (con `WRAPPED_BROWSER|SRCH_BROWSER=webkit`).

## Vista dividida (solo Web PC)

Dos espacios de trabajo en el mismo shell, sin iframes ni copias de la app. El panel activo es el `<main>` que pinta `render()`; el otro conserva su DOM y su propio estado `ui` (instantánea que se intercambia al tocarlo, con lo que navegación, filtros, período, moneda y desplazamiento son independientes). Los datos son los mismos (`db`): cuando `persist()` registra un cambio, el panel inactivo se vuelve a pintar con `main()` en el cuadro siguiente al del activo (puente `window.__vsplitCore` en `app.js`). Las reglas `@media` de escritorio se replican una vez como `@container vspane`, así cada sección se reorganiza según el ancho real de su panel (mínimo 520 px; las distribuciones que no caben aparecen deshabilitadas); las medidas en `vw` se resuelven contra la ventana equivalente del panel (`--vsvw`, panel + barra lateral); las tablas anuales se desplazan en horizontal con la columna Categoría fija; `split-view.css` añade la adaptación de 520–760 px (título en una línea, pestañas desplazables, tarjetas principales y formulario acoplado en una columna). «Registrar» puede ocupar un panel: el formulario original se acopla a su área y se reabre tras cada registro. Icono en el encabezado: selector con vista previa en vivo de ambos paneles (se elige el lado tocándolo y anticipa la sección señalada), secciones agrupadas con sus iconos, búsqueda y flechas del teclado, 30/70…70/30, intercambiar, maximizar, cerrar y espacios de trabajo, clic derecho en la navegación o en «Registrar» para abrir a la izquierda/derecha, separador arrastrable, atajos Alt+Shift+S (activar), ←/→ (panel activo), X (intercambiar), M (maximizar), 0 (50/50), R (Registrar en el otro panel), reasignables en el menú («Atajos de teclado»). Se recuerda en `localStorage` (preferencia del dispositivo, sin datos financieros ni formularios). Prueba: `node tests/split-view.js` (`ARRANQUE_BROWSER=webkit`).

## Publicar

GitHub Pages desde `main`. Cada cambio de un archivo servido sube su `?v=` en `index.html` (o en `src/app.js` si lo carga de forma diferida).

## Supabase (un solo proyecto, plan Free)

* Escritura **solo** por la RPC `finance_apply_changes(p_expected_revision, p_changes, p_client_version)`: control de revisión, límites de tamaño/importe y **versión mínima** (`app_policy.min_client_version`). Un cliente por debajo de la mínima recibe un error terminal `VI001`: no guarda y no reintenta.
* RLS en todas las tablas; el cliente nunca recibe permisos de escritura directa.
* Versión mínima vigente: **1** (desde el 26-nov-2026 23:45 UTC). Para exigir una nueva: `update public.app_policy set min_client_version = N;` (volver a 0 lo revierte al instante).
* Sin *branches*, sin planes de pago, sin servicios extra.

## Recuperación

* Toda la historia está en `main`; el punto previo a la limpieza del 26-nov-2026 es el commit `0afd98a`. Restaurar: `git checkout -b recuperar 0afd98a`.
* Base de datos: migraciones en `supabase/migrations`, cada una con su `*.down.sql` en `supabase/rollback`.
* Los datos locales de un dispositivo con cambios sin sincronizar se guardan como copia de recuperación y se avisa al usuario.

## Incidente de arranque (27-nov-2026): viver se quedaba cargando en iPhone

* **Causa raíz (reproducida en WebKit, el motor de Safari):** `src/liquid-glass.js` (commit `13e76ad`, 26-nov 20:19, «viver Liquid Glass Engine v1») calculaba `lite` como `(…)||(…)||(navigator.connection&&…)`. En Safari `navigator.connection` no existe, así que `lite` valía `undefined` y `classList.toggle('vlg-lite', undefined)` **alternaba** la clase en cada llamada. `evaluate()` se ejecutaba desde un `MutationObserver` de las clases de `<html>`: cada alternancia volvía a dispararlo → bucle infinito de microtareas justo después de «listo» → página congelada sobre la pantalla «viver». En Chrome `navigator.connection` existe y no ocurría; por eso las pruebas (solo Chromium) no lo veían y los trabajos WebKit de CI nunca terminaban.
* **Evidencia:** registros de Supabase del iPhone: lectura completa (12 páginas, revisión inicial y final con 200) y después nada; antes del 27-nov 11:55 Realtime llegaba a conectarse (se iniciaba antes del bucle), después ya no. En WebKit local, varios observadores (entre ellos `liquid-glass.js:83` y `app.js:22333`) superaban 100 000 llamadas en 10 s y la escritura venía de `evaluate@liquid-glass.js`.
* **Corrección:** `lite` siempre booleano y las clases de `<html>` solo se escriben si cambian (`liquid-glass.js?v=5`). Con la corrección, WebKit abre en ~1,7 s con una cuenta de la misma forma que la real (≈12 000 valores, datos sintéticos) y 29 vistas no muestran congelación ni tormentas de mutaciones.
* **Otras defensas del mismo incidente:** salida del arranque sin depender de animaciones (`8840a4a`); reintento de páginas cuyo cuerpo Safari no logra descargar («TypeError: Load failed», `771c209`); 8 s por intento de lectura, 45 s de carga y vigilante a 60 s (`94dd578`); etapas del arranque visibles en el error (`3b8d814`).
* **No fue la causa:** la política de versión mínima (solo rechaza escrituras), Service Workers (no hay), caché, Supabase (sano, datos íntegros: 11 990 valores sin huérfanos).
* **Prevención:** `tests/arranque.js` en CI con Chromium **y WebKit**: 17 escenarios; B17 simula un navegador sin `navigator.connection` y exige que la página siga respondiendo (falla con el código anterior). Regla: un observador nunca escribe el atributo que observa salvo que el valor cambie, y `classList.toggle` siempre recibe un booleano.
* **Recuperación:** recargar; si aparece la pantalla de error, «Reintentar», «Abrir Inicio sin restaurar la vista anterior» o «Volver a iniciar sesión». Los datos están en Supabase y no se modifican.
* **Riesgos pendientes:** prueba manual en un iPhone real (WebKit de escritorio no es idéntico a Safari iOS).

Reglas permanentes del proyecto: [`AGENTS.md`](AGENTS.md).

### Wrapped

Wrapped reutiliza el modelo patrimonial: reconstruye los saldos a partir de aperturas y movimientos fechados; los productos sin fecha verificable quedan fuera y los préstamos con reconstrucción contractual se identifican como estimados. Los acontecimientos (aperturas registradas y liquidaciones de capital verificables) y el récord de patrimonio entre los últimos 24 cierres mensuales comparables alimentan sus escenas; el récord se omite si faltan fechas de origen. El calendario y el archivo conservan la publicación a las 8:00 a. m. de Santo Domingo. Wrapped etiqueta como estimados los equivalentes que dependen de la tasa configurada. Los cálculos se hacen localmente con los registros ya cargados.

Pruebas de calendario y narración con `node tests/wrapped-unit.js`; la matriz de CI ejecuta los recorridos de navegador en Chromium y WebKit.

### viver Originals

Wrapped conserva los cinco estrenos programados y añade una edición especial sin calendario. Intelligence la admite tras verificar una liquidación de capital con abonos registrados en al menos seis meses distintos y principal original de RD$50.000 o US$1.000 como mínimo. Tras abrirla, la edición pasa al archivo en ese navegador.

Las escenas dependen de los registros del período. La evidencia mensual reutiliza los hallazgos de Intelligence. El contrapunto semanal simula una sola categoría contra la semana anterior, mantiene el resto constante y se omite cuando el equivalente depende de una tasa estimada. Los récords se limitan a los cierres mensuales comparables. El navegador guarda el capítulo y la fecha por sesión de usuario, con reanudación en el mismo dispositivo. Se reutilizan los cálculos y registros locales, sin consultas adicionales a Supabase.

`tests/wrapped-originals.js` verifica la edición especial, reanudación y repetición en móvil y escritorio dentro de la matriz de Chromium y WebKit.

### Centro de Notificaciones

La campana abre a pantalla completa con los filtros Todo, Alertas y Wrapped. La lista operativa usa los mismos vencimientos, avisos de gasto y acciones de pago.

**Política de avisos de vencimiento** (`vnDueModel` / `vnStage`, un solo origen para PC y móvil): solo se notifica dentro de una ventana por tipo (1, 3 o 7 días; máximo 7; predeterminados: tarjetas y préstamos 7, deudas con personas y suscripciones 3; configurable en Configuración → Reglas financieras → «Anticipación de las notificaciones», se guarda en `db.settings.notifLead` y se sincroniza). Los compromisos más lejanos siguen en sus módulos y en la planificación. La etapa sale de los días que faltan (preventiva → próxima ≤3 → urgente ≤1/hoy → vencida) y sube un nivel si los fondos disponibles (cuentas no de ahorro, acumulados por fecha) no alcanzan. Pagar, completar, cancelar o cambiar una fecha recalcula o retira el aviso al instante porque el estado se deriva siempre de los datos reales (no hay copia persistida que pueda quedar vieja); el `id` incluye la etapa, de modo que escalar vuelve a avisar y lo ya leído en la misma etapa no se repite. Una sola notificación activa por obligación (los vencimientos adicionales se resumen en la misma fila). Grupos mostrados solo si tienen avisos: Vencidas, Hoy, Próximas 24 horas, Próximos 3 días, Próximos 7 días. «Hoy» usa America/Santo_Domingo. `tests/notificaciones-ventana.js` cubre 90/30/15/8/7/3/1/0 días y vencidas, pagos completos y parciales, cancelación, cambio de fecha, recurrentes, fondos, zona horaria y contador. Wrapped se abre encima del centro para conservar el filtro, el desplazamiento y el foco al volver. Las fechas, portadas y estrenos reutilizan el calendario de Wrapped.

`tests/notifications-center.js` recorre el centro en Claro, Black y oscuro, desde 320 px hasta 1920 px, incluyendo orientación horizontal. Se ejecuta en la matriz de Chromium y WebKit.

### Rendimiento de escritorio y búsqueda local

En escritorio, el render omite el dock y el panel de Inicio exclusivos de móvil. Los controles de cabecera y rail se reutilizan si su HTML de origen sigue siendo idéntico en la misma vista. Liquid Glass agrupa lecturas y escrituras de estilos y conserva sus materiales, refracción y preferencias. Movimientos mantiene la paginación existente y reutiliza el conjunto filtrado hasta que cambian los datos o los filtros. Realtime conserva el canal de primer plano y agrupa la comprobación inicial de la revisión.

Intelligence comparte su snapshot entre reglas, descubrimientos y búsqueda. El snapshot caduca al cambiar el documento, la revisión o la fecha. Spotlight comparte el índice local con Buscar móvil y agrupa la entrada en pantalla por fotograma. Las preguntas se analizan después de 280 ms de pausa. Preparar una operación abre el formulario existente después de confirmar y el guardado sigue sujeto a su propio flujo.

Perfil de laboratorio en Chromium a 1440 × 900, con 1.800 movimientos simulados, 18 cambios de vista y cinco clics de navegación. Los timings de CPU y estilos proceden de CDP y los de interacción, desplazamiento visual y tareas largas de Performance API.

| Medición | Antes | Después |
| --- | ---: | ---: |
| Render síncrono, mediana | 97,1 ms | 28,2 ms |
| Navegación hasta dos fotogramas, mediana | 314,6 ms | 279,4 ms |
| Clic de navegación hasta dos fotogramas, mediana | 394,7 ms | 358,1 ms |
| Mayor interacción registrada por Event Timing | 584 ms | 496 ms |
| Tareas largas del recorrido | 70 | 60 |
| Tiempo acumulado en tareas largas | 9,51 s | 7,45 s |
| Recálculos de estilo | 1.097 | 496 |
| Heap JS después del recorrido y recolección | 9,74 MB | 8,51 MB |
| CLS | 0,0168 | 0,0157 |
| Solicitudes a Supabase durante la navegación simulada | 0 | 0 |

El LCP observado fue de 5,22 s antes y 4,64 s después. Incluye la espera de montaje del arnés y sirve para comparar esta corrida. Event Timing mide la sesión de laboratorio. Los objetivos de LCP e interacción en producción y la fluidez de 60 FPS en dispositivos reales requieren medición de campo.

Regresiones focalizadas en Chromium con `node tests/desktop-performance.js`, `node tests/intelligence-search-browser.js` y `node tests/rendimiento.js`.
