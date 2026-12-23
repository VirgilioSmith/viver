# viver

PWA de finanzas personales en español (RD$ y US$). Sitio estático publicado en **GitHub Pages** desde `main`: <https://virgiliosmith.github.io/viver/>. Los datos viven en el dispositivo y se sincronizan con **un único proyecto Supabase (plan Free)**.

Muestra cuánto tienes, cuánto debes y qué viene; registra gastos, ingresos, pagos y préstamos. Acento elegido, temas Claro y Black (motor Liquid Glass). Reglas permanentes del proyecto: [`AGENTS.md`](AGENTS.md).

## Estructura

```text
index.html · manifest.webmanifest   entrada (sin Service Worker, sin compilación)
src/app.js                          lógica y vistas
src/css/                            estilos globales (cascada por versión ?v= en index.html)
src/early.js · glass-engine.js · liquid-glass.js · split-view.js · supabase-rpc-guard.js · …   scripts de apoyo
src/intelligence/                   viver Intelligence (motor + interfaz, cálculo local)
src/wrapped/                        viver Wrapped (historias de períodos cerrados)
src/lib/finanzas/                   reglas financieras puras
src/navigation/ · src/momentos/     navegación y momentos
assets/icons/                       iconos de la app
vendor/                             supabase-js (con su huella .sha384)
supabase/                           migrations · rollback · functions (Apple Pay) · tests
tests/                              Playwright y Node por tema: arranque · seguridad · rendimiento · finanzas · prestamos · movimientos ·
                                    intelligence · wrapped · movil · pc · navegacion · diseno · auditoria · logica (arnés: tests/harness.js)
design-system.html · glass-catalog.html   catálogos de desarrollo
```

## Ejecutar y probar

No hay compilación: `python3 -m http.server 8000` y abre `http://localhost:8000`.

Todo cambio se prueba en **Chromium y WebKit** (Safari/iPhone), en móvil y PC:

```bash
node tests/arranque/arranque.js                          # Chromium: 17 escenarios de arranque
ARRANQUE_BROWSER=webkit node tests/arranque/arranque.js  # WebKit: los mismos 17
npx playwright install webkit && npx playwright install-deps webkit   # una sola vez
```

Otras suites útiles: `smoke.js` (recorrido general), `sincronizacion-v1.js` (sin reintentos infinitos, versión mínima), `coherencia-cruzada.js` y `integridad-escenario.js` (cálculos), `responsive-base.js` (26 vistas × 22 tamaños), `tests/ejecutar-todo.sh`. Las pruebas usan datos simulados. La CI (`.github/workflows/ci.yml`) corre las suites en ambos motores en cada push a `main`.

## Responsive

`≤ 790 px` es móvil (dock inferior, hojas inferiores; `isMobileViewport()` en JS y `@media (max-width:790px)` en CSS) y `≥ 791 px` es escritorio (barra lateral, vista dividida). Tipografía, colores, Liquid Glass y la lógica financiera son únicos; solo cambia la distribución. El contenido se centra a un máximo de 1840 px en pantallas muy anchas y las páginas crecen con su contenido al acercar el zoom.

## Publicar

GitHub Pages desde `main`. Cada cambio de un archivo servido sube su `?v=` en `index.html` (o en `src/app.js` si lo carga de forma diferida).

## Supabase (un solo proyecto, plan Free)

* Escritura **solo** por la RPC `finance_apply_changes(p_expected_revision, p_changes, p_client_version)`: control de revisión, límites de tamaño/importe y **versión mínima** (`app_policy.min_client_version`). Un cliente por debajo recibe el error terminal `VI001`: no guarda y no reintenta.
* RLS en todas las tablas; el cliente nunca recibe permisos de escritura directa.
* Versión del cliente: **2** (mínima vigente en producción: **1** hasta aprobar la subida a 2). Para exigir una nueva: `update public.app_policy set min_client_version = N;` (volver a 0 la revierte).
* Cada migración tiene su `*.down.sql` en `supabase/rollback`. Sin *branches* ni servicios de pago.

## Recuperación

* Toda la historia está en `main`; el punto previo a la limpieza del 26-nov-2026 es el commit `0afd98a` (`git checkout -b recuperar 0afd98a`).
* Los cambios locales sin sincronizar se guardan como copia de recuperación y se avisa al usuario.
* Si viver no abre: recargar y usar «Reintentar» o «Abrir Inicio sin restaurar la vista anterior». Los datos están en Supabase.
