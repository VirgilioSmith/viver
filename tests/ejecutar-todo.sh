#!/usr/bin/env bash
# Ejecuta TODAS las pruebas automáticas y resume el resultado. Toda prueba nueva en tests/<tema>/ se incluye sola.
# Uso: bash tests/ejecutar-todo.sh [salida.txt] (detalle de los fallos en salida.txt.fallos)      EN_PARALELO=3 (por defecto) · AXE=/ruta/axe.min.js (activa la prueba de accesibilidad)
cd "$(dirname "$0")/.." || exit 1
RESULTADO=${1:-/tmp/resultado-pruebas.txt}; : > "$RESULTADO"; rm -f "$RESULTADO.fallos"
# Una línea del plan = [VARIABLES] orden. Aquí, las que se repiten con otra variante; el resto se descubre más abajo.
plan() {
  for f in supabase/tests/*.test.mjs tests/logica/*.test.js; do echo "node --test $f"; done
  for t in light black; do
    for s in arranque/smoke arranque/experiencia-04 seguridad/csp seguridad/xss seguridad/adversarial seguridad/remediacion-03 rendimiento/rendimiento; do echo "THEME=$t node tests/$s.js"; done
    for d in "390 844" "430 932" "768 1024" "1440 900"; do echo "THEME=$t W=${d% *} H=${d#* } node tests/diseno/pantallas-sin-scroll.js"; done
    [ -n "$AXE" ] && echo "THEME=$t AXE=$AXE node tests/auditoria/auditoria-recorrido.js /tmp/recorrido-$t.json"
  done
  for e in chromium webkit; do
    echo "ARRANQUE_BROWSER=$e node tests/arranque/arranque.js"; echo "VP_BROWSER=$e node tests/finanzas/vida-prioridades.js"; echo "ENGINE=$e node tests/finanzas/horizonte.js"; echo "CORTES_BROWSER=$e node tests/finanzas/cortes.js"
  done
  for w in 390 1440; do for r in recorrido-pagos recorrido-registrar recorrido-selectores recurrente; do echo "W=$w node tests/logica/$r.js"; done; done
  for s in 1 2 3; do echo "SEED=$s STEPS=400 W=390 node tests/seguridad/red-team-monkey.js"; done
  # Necesitan ventana real (zoom de página y demostración visual): pantalla virtual
  if command -v xvfb-run >/dev/null; then echo "ESPACIOS_VENTANA=1 xvfb-run -a node tests/pc/espacios-pc.js"; echo "CI=1 xvfb-run -a node tests/movimientos/conciliar-selector-visual.js"; fi
}
una() {
  local log t0 r; log=$(mktemp); t0=$(date +%s)
  if timeout 900 env $1 > "$log" 2>&1; then r=APROBADA; else r=FALLIDA; { echo "=== $1"; tail -40 "$log"; } >> "$RESULTADO.fallos"; fi
  printf '%s | %s | %ss | %s\n' "$r" "$1" "$(( $(date +%s)-t0 ))" "$(tail -1 "$log" | cut -c1-110)" | tee -a "$RESULTADO"; rm -f "$log"
}
export -f una; export RESULTADO
FIJAS=$(plan)
# No son pruebas sueltas: agrupadores y herramientas de medida que se lanzan a mano
APOYO='logica/run\.js|diseno/huella-visual\.js|auditoria/auditoria-recorrido\.js|(espacios-pc|conciliar-selector-visual)\.js|\.test\.js'
RESTO=$(for f in tests/*/*.js; do [[ $f =~ $APOYO || $FIJAS == *"$f"* ]] || echo "node $f"; done)
printf '%s\n' "$FIJAS" "$RESTO" | xargs -P "${EN_PARALELO:-3}" -d '\n' -I{} bash -c 'una "$1"' _ {}
FALLOS=$(grep -c '^FALLIDA' "$RESULTADO"); echo "FALLOS=$FALLOS de $(grep -c . "$RESULTADO")" | tee -a "$RESULTADO"; exit $(( FALLOS > 0 ))
