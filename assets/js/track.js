/**
 * Caché Match — telemetria.
 *
 * Registra en Supabase lo que hace cada persona que prueba el test: la opcion
 * que elige en cada pregunta, los "?" que abre, cuando retrocede y el
 * resultado que se le muestra. Sirve para sacar la media de seleccion y para
 * ver donde se traba la gente, que es lo que no se puede deducir mirando el
 * codigo.
 *
 * Tres reglas que se respetan aqui:
 *
 *  1. Nunca rompe la app. Todo va en try/catch y los fallos de red se tragan
 *     con un console.warn. Si Supabase esta caido, el test funciona igual.
 *  2. No bloquea. Los eventos se acumulan y se mandan en lotes de 1,5 s.
 *  3. Una SESION es una pasada por el test, no una pestaña. Las pruebas se
 *     hacen en un solo equipo pasando el teclado, asi que "Hacer otro match"
 *     abre sesion nueva: si no, diez personas seguidas serian una sola fila.
 *
 * La llave de abajo es la `anon`, publica por diseño. Con el esquema de
 * supabase/01_schema.sql aplicado solo puede INSERTAR: no puede leer, editar
 * ni borrar nada.
 *
 * Parametros de URL:
 *   ?t=maria     etiqueta quien esta probando
 *   ?debug=1     contador en pantalla y log en consola
 *   ?notrack=1   apaga el registro (demos en vivo)
 *   ?totem=entrada  marca las sesiones como de ese totem de la tienda (se
 *                recuerda; ?totem= vacio lo borra). Lo lee el admin en vivo.
 *
 * Dentro de la tienda, la seccion de Shopify puede traer su propio Supabase
 * (`supabaseUrl` / `supabaseAnon`) y apagar el registro con `telemetria:
 * false`, que es lo que se hace en el theme de prueba para no mezclar datos.
 */
import { SHOPIFY } from './recursos.js';

const SUPABASE_URL = (SHOPIFY && SHOPIFY.supabaseUrl) || 'https://rlutyrmhinpshuevjkqp.supabase.co';
const SUPABASE_ANON_KEY = (SHOPIFY && SHOPIFY.supabaseAnon) || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJsdXR5cm1oaW5wc2h1ZXZqa3FwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMwNDEyNTMsImV4cCI6MjEwODYxNzI1M30.zZozFUn55YScPdmVTv_9zXO-zOc8x9iqlCxSuTmbtSY';
const TRACK_VERSION = 'cache-match-v3';

/* Todo el estado vive dentro de este cierre: los modulos se aplanan en un
   solo scope al construir el standalone, y cada `const` de nivel superior es
   un nombre que se puede chocar con el de otro archivo. */
const TRACKER = (() => {
  const qs = new URLSearchParams(location.search);
  const DEBUG = qs.has('debug');
  const ENABLED = !qs.has('notrack') && !(SHOPIFY && SHOPIFY.telemetria === false);

  /* El nombre viene de la URL. Si el lanzador lo manda vacio se borra el
     anterior: si no, el segundo que prueba hereda el nombre del primero. */
  let tester = null;
  try {
    if (qs.has('t')) {
      tester = (qs.get('t') || '').trim() || null;
      if (tester) localStorage.setItem('cm_tester', tester);
      else localStorage.removeItem('cm_tester');
    } else {
      tester = localStorage.getItem('cm_tester');
    }
  } catch { tester = (qs.get('t') || '').trim() || null; }

  /* El totem de la tienda. Se recuerda como el nombre: el totem se reinicia
     y navega, y tiene que seguir sabiendo cual es sin que nadie toque la
     URL. Solo va en la sesion si lo hay, asi que las de la web no dependen
     de que la columna exista. */
  let totem = null;
  /*  En la tienda solo es tótem la pagina del tótem (/pages/totem). Hasta
   *  oct. 2026 los tótems abrian /pages/match?totem=..., y lo recordado se
   *  quedaba en el aparato: cualquiera que despues hiciera el Match en la web
   *  desde ahi salia en el admin en vivo como si estuviera en el tótem. En la
   *  web ni se lee ni se toca: el tótem de ese aparato sigue recordado para
   *  su pagina. */
  const enLaWeb = !!(SHOPIFY && !SHOPIFY.totem);
  if (!enLaWeb) try {
    if (qs.has('totem')) {
      totem = (qs.get('totem') || '').trim().slice(0, 40) || null;
      if (totem) localStorage.setItem('cm_totem', totem);
      else localStorage.removeItem('cm_totem');
    } else {
      totem = localStorage.getItem('cm_totem');
    }
  } catch { totem = (qs.get('totem') || '').trim() || null; }
  /*  La pagina del tótem sin ?totem= (alguien la abrio sin el nombre): sus
   *  sesiones tienen que salir igual en el admin en vivo, que solo enseña
   *  las de tótem. */
  if (!totem && SHOPIFY && SHOPIFY.totem) totem = 'sin nombre';

  /* crypto.randomUUID no existe en contexto inseguro (http:// por IP de la
     red local), que es justo como se va a abrir esto en la oficina. */
  function uuid() {
    if (self.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = new Uint8Array(16);
    if (self.crypto && crypto.getRandomValues) crypto.getRandomValues(b);
    else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [].map.call(b, x => x.toString(16).padStart(2, '0'));
    return h.slice(0, 4).join('') + '-' + h.slice(4, 6).join('') + '-'
         + h.slice(6, 8).join('') + '-' + h.slice(8, 10).join('') + '-'
         + h.slice(10).join('');
  }

  const HEAD = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal'
  };

  let sid = null, ready = null, runs = 0;
  /* La fila de cm_sessions se escribe cuando pasa algo, no al cargar. Antes
     se escribia en cuanto se abria la pagina: cada visita que no llegaba a
     tocar nada dejaba una sesion vacia, y el panel las contaba como "no
     empezo". Y al poner el nombre se abria OTRA, asi que una persona sola
     dejaba dos filas y una de ellas siempre en blanco. */
  let escrita = false;
  let seq = 0, lastTs = Date.now(), queue = [], timer = null;
  let sent = 0, errs = 0, box = null;

  function post(table, rows, keepalive) {
    if (!ENABLED) return Promise.resolve();
    return fetch(SUPABASE_URL + '/rest/v1/' + table, {
      method: 'POST', headers: HEAD, body: JSON.stringify(rows), keepalive: !!keepalive
    }).then(r => {
      if (!r.ok) {
        return r.text().then(t => {
          errs++; badge();
          console.warn('[track] ' + table + ' ' + r.status, t);
          return { ok: false, status: r.status, body: t };
        });
      }
      sent += Array.isArray(rows) ? rows.length : 1;
      badge();
      if (DEBUG) console.log('[track] ' + table + ' OK', rows);
      return { ok: true, status: r.status };
    }).catch(e => {
      errs++; badge(); console.warn('[track] red', e);
      return { ok: false, status: 0, body: String(e) };
    });
  }

  /* La sesion va primero: events y matches tienen FK contra ella, asi que
     todo lo demas espera a esta promesa. */
  /*  Donde se guarda la sesion para que aguante recargar, ir y volver, y
   *  abrir el resultado en otra pestaña.
   *
   *  En localStorage y NO en sessionStorage: sessionStorage es por pestaña,
   *  asi que abrir el enlace en otra abria una sesion nueva y el voto salia
   *  en blanco. Con localStorage la misma persona es la misma persona en
   *  todas sus pestañas.
   *
   *  Y con ventana de 10 minutos que se renueva sola: mientras siga tocando
   *  algo sigue siendo la misma pasada, y si deja el equipo quieto diez
   *  minutos el siguiente que llegue empieza limpio. Esto ultimo importa en
   *  la tienda, donde se pasa el mismo telefono de mano en mano. */
  const LLAVE = 'cm_sesion';
  const VENTANA = 10 * 60 * 1000;

  function recordar() {
    try {
      localStorage.setItem(LLAVE, JSON.stringify({ sid, escrita, seq, ts: Date.now() }));
    } catch { /* modo privado: la sesion no sobrevivira a la recarga */ }
  }

  function recordada() {
    try {
      const g = JSON.parse(localStorage.getItem(LLAVE) || 'null');
      if (!g || !g.sid) return null;
      // Caducada: no se reusa, pero tampoco se borra a lo bruto; la pisa la
      // que se abra ahora.
      if (Date.now() - (g.ts || 0) > VENTANA) return null;
      return g;
    } catch { return null; }
  }

  function newSession() {
    /*  Si la sesion de ahora todavia no ha escrito nada, no hace falta otra:
     *  se reusa. Abrir una nueva aqui escribia la anterior solo para vaciarle
     *  la cola de eventos, y esa fila se quedaba sin un solo `question_view`:
     *  el panel la contaba como "no empezo". Una persona sola dejaba dos
     *  filas y una siempre en blanco.
     *
     *  Reusar ademas es lo correcto de fondo: si nada se ha escrito todavia,
     *  lo que hay en la cola lo hizo ESTA misma persona antes de dar su
     *  nombre, asi que parte su recorrido en dos por nada. */
    if (sid && !escrita) {          // `sid` nulo = arranque: no hay nada que reusar
      runs++;
      recordar();
      if (DEBUG) console.log('[track] sesion reusada', sid);
      badge();
      return Promise.resolve();
    }
    if (queue.length) flush();     // los pendientes ya llevan su session_id
    sid = uuid();
    seq = 0;
    lastTs = Date.now();
    runs++;
    escrita = false;
    ready = null;
    recordar();
    if (DEBUG) console.log('[track] sesion #' + runs, sid);
    badge();
    return Promise.resolve();
  }

  /**
   * Escribe la fila de la sesion, una sola vez.
   *
   * La llama todo lo que graba algo, porque events y matches tienen clave
   * foranea contra ella. Al recargar, la sesion recuperada ya esta escrita y
   * esto no hace nada: seguimos en la misma pasada.
   */
  function abrirSesion() {
    recordar();                  // cada cosa que se graba renueva los 10 min
    if (ready) return ready;
    if (escrita) return (ready = Promise.resolve());
    escrita = true;
    recordar();
    ready = post('cm_sessions', {
      id: sid,
      tester: tester || null,
      app_version: TRACK_VERSION,
      user_agent: navigator.userAgent,
      language: navigator.language,
      device_type: matchMedia('(pointer:coarse)').matches ? 'touch' : 'desktop',
      screen_w: screen.width,
      screen_h: screen.height,
      viewport_w: innerWidth,
      viewport_h: innerHeight,
      referrer: document.referrer || null,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone || null,
      page: location.origin + location.pathname,
      ...(totem ? { totem } : {})
    });
    return ready;
  }

  /** Retoma la sesion de antes de la recarga, si la hay. */
  function retomarSesion() {
    const g = recordada();
    if (!g || !g.sid) return false;
    sid = g.sid;
    escrita = !!g.escrita;
    seq = Number(g.seq) || 0;
    lastTs = Date.now();
    runs++;
    ready = escrita ? Promise.resolve() : null;
    if (DEBUG) console.log('[track] sesion retomada', sid, 'escrita:', escrita);
    badge();
    return true;
  }

  /* El nombre ya no viene solo de la URL: la primera pregunta lo pide. Se
     fija ANTES de abrir la sesion, porque el nombre viaja en la fila de
     cm_sessions y esa fila se escribe una sola vez, al crearla. */
  function setTester(n) {
    tester = String(n || '').trim() || null;
    try {
      if (tester) localStorage.setItem('cm_tester', tester);
      else localStorage.removeItem('cm_tester');
    } catch { /* modo privado: se queda solo en memoria */ }
    badge();
    return tester;
  }

  function ev(type, d = {}) {
    try {
      const now = Date.now();
      queue.push({
        session_id: sid,
        seq: ++seq,
        client_ts: new Date(now).toISOString(),
        ms_since_prev: Math.min(now - lastTs, 2147483000),
        event_type: type,
        step: d.step === undefined ? null : d.step,
        question_key: d.question_key || null,
        option_value: d.option_value || null,
        option_label: d.option_label || null,
        payload: d.payload || {}
      });
      lastTs = now;
      recordar();          // el seq tiene que seguir donde iba tras recargar
      if (DEBUG) console.log('[ev] ' + type, d);
      if (!timer) timer = setTimeout(flush, 1500);
    } catch (e) { console.warn('[track] ev', e); }
  }

  function flush(keepalive) {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!queue.length) return Promise.resolve();
    const batch = queue.splice(0, queue.length);
    return abrirSesion().then(() => post('cm_events', batch, keepalive));
  }

  /**
   * El resultado mostrado.
   *
   * Si la columna client_id todavia no existe, Postgres rechaza la fila
   * ENTERA con un 400 y el match se pierde. Eso pasa en la ventana entre
   * desplegar esta version y correr supabase/03_votos_y_admin.sql. Reintentar
   * sin esa columna cuesta una peticion y evita quedarse sin datos: perder el
   * enlace con el voto es mucho menos grave que perder el match.
   */
  function match(row) {
    try {
      return abrirSesion().then(async () => {
        const r = await post('cm_matches', { session_id: sid, ...row });
        if (r && !r.ok && r.status === 400 && /client_id/.test(r.body || '')) {
          console.warn('[track] falta correr supabase/03_votos_y_admin.sql: '
            + 'el match se guarda, pero sin enlace con su voto');
          const sinEnlace = { ...row };
          delete sinEnlace.client_id;
          return post('cm_matches', { session_id: sid, ...sinEnlace });
        }
        return r;
      });
    } catch (e) { console.warn('[track] match', e); }
  }

  /**
   * El voto de las estrellas.
   *
   * Va por la funcion `cm_votar` y no escribiendo en la tabla, porque
   * escribiendo NO se podia actualizar. Con RLS activa, un `UPDATE ... WHERE`
   * tiene que leer las filas para filtrarlas, y leer exige una POLITICA de
   * SELECT — no basta el privilegio. cm_votes no tiene ninguna a proposito: la
   * llave anon es publica y esta a la vista aqui arriba, asi que abrir el
   * SELECT dejaria los votos de todo el mundo al alcance de cualquiera.
   *
   * Sin poder leer, el UPDATE no encontraba ninguna fila y no daba error: la
   * RLS filtra en silencio. Comprobado contra produccion con todo puesto
   * —politicas INSERT y UPDATE, privilegios, indice unico, 48 filas— un PATCH
   * seguia tocando cero.
   *
   * `cm_votar` es SECURITY DEFINER: corre con los permisos de su dueño, la RLS
   * no le aplica y hace el upsert de verdad. No devuelve ninguna fila, asi que
   * la tabla sigue cerrada a lectura. Y de paso desaparece el baile de
   * INSERT-y-si-falla-PATCH: un voto por resultado lo garantiza el ON CONFLICT.
   */
  function vote(row) {
    try {
      return abrirSesion().then(() => {
        // Con ?notrack=1 no hay nada que guardar ni nada que pueda fallar.
        if (!ENABLED) return true;
        return fetch(SUPABASE_URL + '/rest/v1/rpc/cm_votar', {
          method: 'POST',
          headers: HEAD,
          body: JSON.stringify({
            p_match:   row.match_client_id ?? null,
            p_session: sid,
            p_stars:   row.stars,
            p_sku:     row.top_sku ?? null,
            p_name:    row.top_name ?? null,
            p_brand:   row.top_brand ?? null,
            p_score:   row.top_score ?? null,
            p_price:   row.top_price ?? null,
            p_answers: row.answers ?? {},
            p_ms:      row.ms_to_vote ?? null
          })
        }).then(r => {
          if (!r.ok) {
            return r.text().then(t => {
              errs++; badge();
              console.warn('[track] cm_votar ' + r.status, t);
              if (r.status === 404) {
                console.warn('[track] falta la funcion: correr '
                  + 'supabase/11_votar_por_funcion.sql');
              }
              return false;
            });
          }
          sent++; badge();
          if (DEBUG) console.log('[track] cm_votar OK', row);
          return true;
        }).catch(e => { errs++; badge(); console.warn('[track] red', e); return false; });
      });
    } catch (e) { console.warn('[track] vote', e); return Promise.resolve(false); }
  }

  /**
   * El comentario que deja la persona sobre su match.
   *
   * Por funcion y no por INSERT, igual que el voto: cm_comments no le concede
   * nada a la llave anon, que es publica y viaja en este archivo.
   *
   * La IP y el pais NO se mandan desde aqui. Los lee la funcion de la cabecera
   * de la peticion, del lado del servidor: el navegador no conoce su IP
   * publica, y si la mandara podria ser cualquiera.
   *
   * Devuelve true/false, no una promesa que se ignora: la pantalla tiene que
   * poder decir "no se pudo enviar" en vez de fingir que si.
   */
  function comment(row) {
    try {
      return abrirSesion().then(() => {
        if (!ENABLED) return true;
        return fetch(SUPABASE_URL + '/rest/v1/rpc/cm_comentar', {
          method: 'POST',
          headers: HEAD,
          body: JSON.stringify({
            p_session: sid,
            p_texto:   row.texto,
            p_match:   row.match_client_id ?? null,
            p_sku:     row.top_sku ?? null,
            p_name:    row.top_name ?? null,
            p_brand:   row.top_brand ?? null
          })
        }).then(r => {
          if (!r.ok) {
            return r.text().then(t => {
              errs++; badge();
              console.warn('[track] cm_comentar ' + r.status, t);
              if (r.status === 404) {
                console.warn('[track] falta la funcion: correr '
                  + 'supabase/12_comentarios.sql');
              }
              return false;
            });
          }
          sent++; badge();
          if (DEBUG) console.log('[track] cm_comentar OK', row);
          return true;
        }).catch(e => { errs++; badge(); console.warn('[track] red', e); return false; });
      });
    } catch (e) { console.warn('[track] comment', e); return Promise.resolve(false); }
  }

  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush(true);
  });
  addEventListener('pagehide', () => flush(true));

  /* Contador en pantalla, solo con ?debug=1: para confirmar de un vistazo que
     esta grabando sin abrir la consola cada vez que pasa alguien. */
  function badge() {
    if (!DEBUG || !document.body) return;
    if (!box) {
      box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:9999;'
        + 'background:#17181a;color:#fff;font:600 11px/1 system-ui;'
        + 'padding:7px 10px;border-radius:999px;opacity:.85;pointer-events:none';
      document.body.appendChild(box);
    }
    box.textContent = (errs ? '! ' : '● ') + sent + ' registros'
      + ' · pasada ' + runs
      + (errs ? ' · ' + errs + ' fallos' : '')
      + (tester ? ' · ' + tester : '');
  }

  if (!retomarSesion()) newSession();
  if (DEBUG) addEventListener('DOMContentLoaded', badge);

  return { ev, match, vote, comment, newSession, setTester, uuid,
           get sid() { return sid; },
           get tester() { return tester; }, enabled: ENABLED };
})();

/** Registra un evento suelto del flujo. */
export function trackEvent(type, data) {
  TRACKER.ev(type, data);
}

/** Registra un resultado mostrado, con el titular y sus alternativas. */
export function trackMatch(row) {
  TRACKER.match(row);
}

/**
 * Guarda la valoracion en estrellas del resultado.
 *
 * Es un upsert por `match_client_id`: cambiar de opinion reescribe el voto en
 * vez de sumar otro.
 *
 * DEVUELVE una promesa que resuelve a true o false. La pantalla la necesita:
 * no puede decir "votación guardada" antes de saber si se guardo.
 */
export function trackVote(row) {
  return TRACKER.vote(row);
}

/** Un identificador para atar un resultado con su voto. */
/** El id de la pasada en curso. La pantalla cuelga de el lo que recuerda. */
export function trackSid() {
  return TRACKER.sid;
}

export function trackId() {
  return TRACKER.uuid();
}

/** Cierra la pasada actual y abre otra: entra la siguiente persona. */
export function trackNewSession() {
  TRACKER.newSession();
}

/**
 * Fija quien esta probando. Hay que llamarlo ANTES de trackNewSession(): el
 * nombre viaja en la fila de la sesion, y esa fila se escribe al crearla.
 */
export function trackSetTester(nombre) {
  return TRACKER.setTester(nombre);
}

/** Quien esta probando ahora, o null. */
export function trackTester() {
  return TRACKER.tester;
}

/** Para inspeccionar desde la consola durante las pruebas. */
export const tracker = TRACKER;

/**
 * Guarda el comentario del match. Devuelve true si la base lo acepto, para que
 * la pantalla pueda decir la verdad en vez de dar por hecho que si.
 */
export function trackComment(row) {
  return TRACKER.comment(row);
}
