/* v866-direct-component-assembly */
/* V866: Montaje síncrono de vistas existentes. No oculta contenido ni inserta overlays. */
window.__v866Runners=Object.create(null);
window.__v866Compose=function(){
 const order=['v785','v790','v794','financial','v797','v798','v799','f834','f835','f836','f837','v844','v849','v854','v855','v857','v861','v864','v865'];
 for(let pass=0;pass<2;pass++)for(const name of order){
  const fn=window.__v866Runners[name];
  if(typeof fn==='function')try{fn()}catch(err){console.error('[V866] Componente '+name,err)}
 }
};

/* v386-early-submit-guard */
document.addEventListener('submit',function(e){if(e.target?.id==='recurringForm'&&typeof window.v386ValidateRecurringForm==='function')window.v386ValidateRecurringForm(e);},true);

/* vive-feature-flag */
window.VIVE_ENABLED=window.VIVE_ENABLED!==false;

/* La portada «viver» sale desde el primer instante con el último tema usado (sin fondo de color previo). */
try{if(localStorage.getItem('vive.el.hoy.lastTheme')!=='black')document.documentElement.classList.add('boot-light');}catch(_){}

/* Resiliencia: captura global de errores y red con tiempo de espera.
   Los registros nunca incluyen datos financieros: solo el tipo y un mensaje corto. */
(function () {
  'use strict';
  var VENTANA_ERRORES_MS = 60 * 1000;        // ventana para contar errores repetidos
  var UMBRAL_ERRORES_REPETIDOS = 5;           // a partir de aquí se avisa en consola una sola vez por ventana
  var ESPERA_LECTURA_MS = 8 * 1000;           // tiempo máximo de un intento de lectura (una página tarda < 1 s); 3 reintentos caben en el límite total de 45 s
  var ESPERA_COMPLETA_MS = 20 * 1000;         // lectura completa en un pedido; deja margen para paginar dentro de los 45 s
  var ESPERA_ESCRITURA_MS = 30 * 1000;        // tiempo máximo de una escritura
  var REINTENTOS_MAXIMOS = 3;                 // solo lecturas, nunca escrituras
  var ESPERA_BASE_MS = 400;                   // espera creciente: 400, 800, 1600 ms
  var CODIGOS_REINTENTABLES = [502, 503, 504];
  var MENSAJE_MAXIMO = 160;

  var recientes = [];
  var avisado = false;
  function registrar(tipo, mensaje) {
    var ahora = Date.now();
    recientes = recientes.filter(function (t) { return ahora - t < VENTANA_ERRORES_MS; });
    recientes.push(ahora);
    window.__erroresRecientes = recientes.length;
    var texto = String(mensaje == null ? '' : mensaje).replace(/\s+/g, ' ').slice(0, MENSAJE_MAXIMO);
    if (recientes.length >= UMBRAL_ERRORES_REPETIDOS && !avisado) {
      avisado = true;
      console.warn('[alerta] Errores repetidos (' + recientes.length + ' en 1 min). Último: ' + tipo + ' · ' + texto);
      setTimeout(function () { avisado = false; }, VENTANA_ERRORES_MS);
    }
  }
  window.addEventListener('error', function (e) { registrar('error', e && e.message); });
  window.addEventListener('unhandledrejection', function (e) { registrar('promesa', e && e.reason && (e.reason.message || e.reason)); });

  var fetchOriginal = window.fetch && window.fetch.bind(window);
  if (!fetchOriginal || typeof AbortController === 'undefined') return;
  var esperar = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  window.fetch = function (entrada, opciones) {
    var url = typeof entrada === 'string' ? entrada : (entrada && entrada.url) || '';
    if (!/\.supabase\.co\//.test(url)) return fetchOriginal(entrada, opciones);
    var metodo = String((opciones && opciones.method) || (entrada && entrada.method) || 'GET').toUpperCase();
    var lectura = metodo === 'GET' || metodo === 'HEAD';
    var intentos = lectura ? REINTENTOS_MAXIMOS : 0;
    var limite = lectura ? ESPERA_LECTURA_MS : ESPERA_ESCRITURA_MS;
    // La lectura completa en un pedido pesa más que una página: un solo intento largo; si falla, la app pagina.
    var completa = /\/rest\/v1\/rpc\/finance_read_all(?:\?|$)/.test(url);
    if (completa) { intentos = 0; limite = ESPERA_COMPLETA_MS; }
    var intento = function (n) {
      var control = new AbortController();
      var externa = opciones && opciones.signal;
      var abortar = function () { control.abort(); };
      if (externa) { if (externa.aborted) control.abort(); else externa.addEventListener('abort', abortar, { once: true }); }
      var reloj = setTimeout(function () { control.abort(); }, limite);
      var conSenal = Object.assign({}, opciones || {}, { signal: control.signal });
      var descargar = async function () {
        try {
          var resp = await fetchOriginal(entrada, conSenal);
          // Safari puede recibir HTTP 200 y fallar después al descargar el cuerpo.
          // Completar las lecturas de las tablas financieras antes de entregarlas al SDK.
          if (metodo === 'GET' && resp.ok && (completa || /\/rest\/v1\/finance_(items|values|revision|collection_state)(?:\?|$)/.test(url))) {
            var cuerpo = await resp.arrayBuffer();
            resp = new Response(cuerpo, { status: resp.status, statusText: resp.statusText, headers: resp.headers });
          }
          return { resp: resp };
        } catch (err) {
          return { err: err };
        } finally {
          clearTimeout(reloj);
          if (externa) externa.removeEventListener('abort', abortar);
        }
      };
      return descargar().then(function (resultado) {
        if (externa && externa.aborted) throw resultado.err || new DOMException('Lectura cancelada', 'AbortError');
        if ((resultado.err || CODIGOS_REINTENTABLES.indexOf(resultado.resp.status) >= 0) && n < intentos) {
          return esperar(ESPERA_BASE_MS * Math.pow(2, n)).then(function () { return intento(n + 1); });
        }
        if (resultado.err) throw resultado.err;
        return resultado.resp;
      });
    };
    return intento(0);
  };
})();
