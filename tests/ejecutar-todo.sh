#!/usr/bin/env bash
# Ejecuta todas las pruebas automáticas y resume el resultado.  Uso: bash tests/ejecutar-todo.sh [salida.txt]
# Variables: AXE=/ruta/axe.min.js (activa la prueba de accesibilidad)
cd "$(dirname "$0")/.." || exit 1
OUT=${1:-/tmp/resultado-pruebas.txt}; : > "$OUT"; FALLOS=0
correr() { local nombre="$1"; shift; local t0=$(date +%s); if timeout 900 "$@" > /tmp/prueba.log 2>&1; then r=APROBADA; else r=FALLIDA; FALLOS=$((FALLOS+1)); fi; printf '%s | %s | %ss | %s\n' "$r" "$nombre" "$(( $(date +%s)-t0 ))" "$(tail -1 /tmp/prueba.log | cut -c1-110)" | tee -a "$OUT"; }
for f in ingest link shortcuts; do correr "Edge Function $f (unitaria)" node --test supabase/tests/$f.test.mjs; done
correr "Reglas financieras (unitarias)" node --test tests/logica/reglas.test.js tests/logica/red.test.js
correr "Paridad app/biblioteca, recorridos de lógica" node tests/logica/run.js
for T in light black; do
  export THEME=$T
  for s in arranque/smoke seguridad/csp seguridad/xss seguridad/adversarial seguridad/remediacion-03 arranque/experiencia-04 rendimiento/rendimiento; do correr "${s##*/} [$T]" node tests/$s.js; done
  for d in "390 844" "430 932" "768 1024" "1440 900"; do set -- $d; W=$1 H=$2 correr "pantallas-sin-scroll $1x$2 [$T]" node tests/diseno/pantallas-sin-scroll.js; done
  [ -n "$AXE" ] && correr "auditoria-recorrido + axe [$T]" env AXE="$AXE" node tests/auditoria/auditoria-recorrido.js /tmp/recorrido-$T.json
done
unset THEME
correr "flujos-ingresos (claro, Black y escritorio)" node tests/finanzas/flujos-ingresos.js
for e in chromium webkit; do correr "vida-prioridades [$e]" env VP_BROWSER=$e node tests/finanzas/vida-prioridades.js; done
correr "editar-movimientos" node tests/movimientos/editar-movimientos.js
correr "categorias" node tests/finanzas/categorias.js
correr "historial-atras" node tests/navegacion/historial-atras.js
correr "prestamos" node tests/prestamos/prestamos.js
for e in chromium webkit; do correr "horizonte [$e]" env ENGINE=$e node tests/finanzas/horizonte.js; done
for t in seguridad/auth-sesion movimientos/detalles finanzas/suscripciones seguridad/red-team-seguridad seguridad/lectura-paginada seguridad/red-team-caos seguridad/red-team-carga diseno/red-team-visual finanzas/red-team-financiero; do correr "${t##*/}" node tests/$t.js; done
# Pruebas que necesitan ventana real (zoom de página y demostración visual): xvfb-run las ejecuta con pantalla virtual
if command -v xvfb-run >/dev/null 2>&1; then
  correr "espacios-pc (zoom real, ventana virtual)" env ESPACIOS_VENTANA=1 xvfb-run -a node tests/pc/espacios-pc.js
  correr "conciliar-selector-visual (ventana virtual)" env CI=1 xvfb-run -a node tests/movimientos/conciliar-selector-visual.js
fi
for sd in 1 2 3; do SEED=$sd STEPS=400 W=390 correr "red-team-monkey semilla $sd (390 px)" node tests/seguridad/red-team-monkey.js; done
echo "FALLOS=$FALLOS" | tee -a "$OUT"; exit $FALLOS
