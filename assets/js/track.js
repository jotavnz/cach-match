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
 */

const SUPABASE_URL = 'https://jxdisdkaduzpzqtcpgiv.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp4ZGlzZGthZHV6cHpxdGNwZ2l2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkwNTI5MjEsImV4cCI6MjEwNDYyODkyMX0.h4nOl71PZfHawMwdl7Q16WerIMvxzodTjvCc9mCgSeM';
const TRACK_VERSION = 'cache-match-v3';

/* Todo el estado vive dentro de este cierre: los modulos se aplanan en un
   solo scope al construir el standalone, y cada `const` de nivel superior es
   un nombre que se puede chocar con el de otro archivo. */
const TRACKER = (() => {
  const qs = new URLSearchParams(location.search);
  const DEBUG = qs.has('debug');
  const ENABLED = !qs.has('notrack');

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
      page: location.origin + location.pathname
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

  /* Los match_client_id que ya tienen voto insertado en esta pagina: el
     siguiente cambio de opinion sobre el mismo resultado es un UPDATE. */
  const votados = new Set();

  /**
   * El voto de las estrellas: INSERT, y UPDATE si ya habia uno.
   *
   * NO va con upsert, aunque seria lo natural. Con RLS activa y sin politica
   * de SELECT, PostgREST responde 401 "new row violates row-level security
   * policy" a CUALQUIER `on_conflict`, incluso al DO NOTHING; el INSERT
   * pelado pasa y el UPDATE a ciegas tambien. Comprobado contra produccion
   * el 21/09/2026, las cuatro combinaciones. Darle la politica de SELECT que
   * le falta abriria la tabla de votos a la llave anon, que es publica, asi
   * que se rodea: el resultado es el mismo y no se abre nada.
   *
   * Sigue habiendo UN voto por resultado: lo garantiza el indice unico sobre
   * match_client_id, y el 23505 que devuelve es justo la señal de que toca
   * actualizar en vez de insertar.
   */
  function vote(row) {
    try {
      return abrirSesion().then(() => {
        // Con ?notrack=1 no hay nada que guardar ni nada que pueda fallar.
        if (!ENABLED) return true;
        const id = row.match_client_id;
        // `true` = si el UPDATE no encuentra la fila, puede crearla.
        if (id && votados.has(id)) return parchearVoto(id, row, true);
        return insertarVoto(row).then(ok => {
          if (ok === true) { if (id) votados.add(id); return true; }
          // 23505 = ya hay un voto para este resultado (recarga, otra
          // pestaña). Entonces cambiar de opinion es actualizar el suyo.
          // Aqui NO puede insertar: se acaba de ver que la fila existe.
          if (ok === 'duplicado' && id) return parchearVoto(id, row, false);
          return false;
        });
      });
    } catch (e) { console.warn('[track] vote', e); return Promise.resolve(false); }
  }

  /** Inserta el voto. Devuelve true, 'duplicado' o false. */
  function insertarVoto(row) {
    return fetch(SUPABASE_URL + '/rest/v1/cm_votes', {
      method: 'POST',
      headers: HEAD,
      body: JSON.stringify({ session_id: sid, ...row })
    }).then(r => {
      if (r.ok) {
        sent++; badge();
        if (DEBUG) console.log('[track] cm_votes INSERT OK', row);
        return true;
      }
      return r.text().then(t => {
        let code = '';
        try { code = JSON.parse(t).code || ''; } catch {}
        if (code === '23505') return 'duplicado';
        errs++; badge();
        console.warn('[track] cm_votes ' + r.status, t);
        return false;
      });
    }).catch(e => { errs++; badge(); console.warn('[track] red', e); return false; });
  }

  /**
   * Reescribe el voto de un resultado.
   *
   * Va con `count=exact` y MIRA cuantas filas toco, que es la parte que
   * faltaba. Un UPDATE que no cambia nada responde 204 igual que uno que si:
   * con RLS activa y sin politica de UPDATE, Postgres no da error, solo se
   * queda sin filas que tocar. Asi que la pantalla decia "Votación guardada"
   * y en el panel seguia la nota de antes. Comprobado contra produccion: un
   * PATCH con un filtro que coincide con TODOS los votos devolvia un
   * `content-range` con total cero.
   *
   * Cero filas puede ser que la fila no exista todavia —y entonces se crea—
   * o que la base no deje actualizarla. Lo segundo se reconoce porque el
   * INSERT devuelve 23505, y ahi se dice que no se pudo y punto.
   */
  function parchearVoto(id, row, puedeInsertar) {
    const { match_client_id, ...campos } = row;
    return fetch(SUPABASE_URL + '/rest/v1/cm_votes?match_client_id=eq.'
                 + encodeURIComponent(id), {
      method: 'PATCH',
      headers: { ...HEAD, Prefer: 'return=minimal,count=exact' },
      body: JSON.stringify(campos)
    }).then(r => {
      if (!r.ok) {
        return r.text().then(t => {
          errs++; badge();
          console.warn('[track] cm_votes PATCH ' + r.status, t);
          return false;
        });
      }
      // El total va detras de la barra: 1 si toco una fila, 0 si ninguna.
      const total = Number((r.headers.get('content-range') || '').split('/')[1]);
      if (total === 0) {
        votados.delete(id);
        if (!puedeInsertar) {
          errs++; badge();
          console.warn('[track] cm_votes: el UPDATE no toco ninguna fila. '
            + 'Falta la politica de UPDATE sobre cm_votes: correr '
            + 'supabase/08_voto_no_se_actualiza.sql');
          return false;
        }
        return insertarVoto(row).then(ok => {
          if (ok === true) { votados.add(id); return true; }
          if (ok === 'duplicado') {
            errs++; badge();
            console.warn('[track] cm_votes: la fila existe y no se deja '
              + 'actualizar. Correr supabase/08_voto_no_se_actualiza.sql');
          }
          return false;
        });
      }
      sent++; badge();
      if (DEBUG) console.log('[track] cm_votes UPDATE OK', campos);
      return true;
    }).catch(e => { errs++; badge(); console.warn('[track] red', e); return false; });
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

  return { ev, match, vote, newSession, setTester, uuid,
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
