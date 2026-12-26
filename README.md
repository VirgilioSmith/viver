# viver

PWA de finanzas personales en español (RD$ y US$). Sitio estático publicado en **GitHub Pages** desde `main`: <https://virgiliosmith.github.io/viver/>. Los datos viven en el dispositivo y se sincronizan con **un único proyecto Supabase (plan Free)**.

Muestra cuánto tienes, cuánto debes y qué viene; registra gastos, ingresos, pagos y préstamos. Acento elegido, temas Claro y Black (motor Liquid Glass). Reglas permanentes del proyecto: [`AGENTS.md`](AGENTS.md).

## Estructura

```text
index.html · manifest.webmanifest   entrada (sin Service Worker, sin compilación)
assets/icons/                       iconos de la app
vendor/                             supabase-js (con su huella .sha384)
src/
  app.js · early.js                 lógica y vistas · arranque
  supabase-rpc-guard.js             protección de la sincronización
  css/                              base · vidrio · pc · inicio · bancos · wallet · movimientos
  interfaz/                         vidrio, vista dividida, carrusel de Wallet, teclado numérico
  intelligence/                     viver Intelligence y Frases (cálculo local)
  wrapped/                          viver Wrapped (historias de períodos cerrados)
  lib/finanzas/                     reglas financieras puras
  navigation/ · momentos/           gestos y navegación · Centro Estratégico
supabase/                           migrations · rollback · functions (Apple Pay) · tests
tests/                              una carpeta por tema; en la raíz, solo el arnés y los simuladores
  diseno/catalogos/                 catálogos de componentes (desarrollo)
```

La carpeta de un estilo indica a qué pantalla pertenece; **el orden de carga lo fija `index.html`** y no se cambia al mover archivos.

## Ejecutar y probar

No hay compilación: `python3 -m http.server 8000` y abre `http://localhost:8000`.

Todo cambio se prueba en **Chromium y WebKit** (Safari/iPhone), en móvil y PC:

```bash
node tests/arranque/arranque.js                          # Chromium: 17 escenarios de arranque
ARRANQUE_BROWSER=webkit node tests/arranque/arranque.js  # WebKit: los mismos 17
npx playwright install webkit && npx playwright install-deps webkit   # una sola vez
```

Otras suites útiles: `smoke.js` (recorrido general), `sincronizacion-v1.js` (sin reintentos infinitos, versión mínima), `coherencia-cruzada.js` y `integridad-escenario.js` (cálculos), `responsive-base.js` (26 vistas × 22 tamaños), `bash tests/ejecutar-todo.sh` (todas; una prueba nueva en `tests/<tema>/` se incluye sola). Las pruebas usan datos simulados. La CI (`.github/workflows/ci.yml`) corre las suites en ambos motores en cada push a `main`.

## Responsive

`≤ 790 px` es móvil (dock inferior, hojas inferiores; `isMobileViewport()` en JS y `@media (max-width:790px)` en CSS) y `≥ 791 px` es escritorio (barra lateral, vista dividida). Tipografía, colores, Liquid Glass y la lógica financiera son únicos; solo cambia la distribución. El contenido se centra a un máximo de 1840 px en pantallas muy anchas y las páginas crecen con su contenido al acercar el zoom.

## Publicar

GitHub Pages desde `main`. Cada cambio de un archivo servido sube su `?v=` en `index.html` (o en `src/app.js` si lo carga de forma diferida).

## Supabase (un solo proyecto, plan Free)

* Escritura **solo** por la RPC `finance_apply_changes(p_expected_revision, p_changes, p_client_version)`: control de revisión, límites de tamaño/importe y **versión mínima** (`app_policy.min_client_version`). Un cliente por debajo recibe el error terminal `VI001`: no guarda y no reintenta.
* Un conflicto de revisión responde `PT409` (HTTP 409). **Nunca `40001`**: PostgREST lo repite sin fin.
* RLS en todas las tablas; el cliente nunca recibe permisos de escritura directa.
* Versión mínima vigente: **2** (el cliente actual envía 2). Para exigir una nueva: `update public.app_policy set min_client_version = N;` (volver a 0 la revierte).
* La reversión de cada migración está en `supabase/rollback` (`*.down.sql`); las de `early_revision_conflict_preflight` y `remove_ios_widgets` se recuperan del historial de Git. Sin *branches* ni servicios de pago.

## Recuperación

* Toda la historia está en `main`; el punto previo a la limpieza del 26-nov-2026 es el commit `0afd98a` (`git checkout -b recuperar 0afd98a`).
* Los cambios locales sin sincronizar se guardan como copia de recuperación y se avisa al usuario.
* Si viver no abre: recargar y usar «Reintentar» o «Abrir Inicio sin restaurar la vista anterior». Los datos están en Supabase.
