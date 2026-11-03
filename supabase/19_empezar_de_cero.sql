-- ============================================================================
-- CACHE MATCH · empezar de cero: BORRA TODA LA TELEMETRIA
--
-- En el SQL Editor del proyecto rlutyrmhinpshuevjkqp. NO SE PUEDE DESHACER.
-- Se pidio el 27-oct-2026 para dejar la telemetria y el admin en vivo en cero
-- antes de usarlos en serio: hasta ese dia todo eran pruebas.
--
-- Borra las filas de las seis tablas de registros (web y tótem por igual):
--   cm_sessions  quien entro
--   cm_events    cada pregunta, respuesta y toque
--   cm_matches   cada resultado
--   cm_votes     las estrellas
--   cm_comments  lo que escribieron
--   cm_mapas     los QR del mapa para llevar
-- y, desde 20_atencion.sql, cm_atencion (quien atiende a quien), que apunta
-- a cm_sessions: sin ella en la lista, Postgres no deja vaciar cm_sessions.
-- Las tablas, las funciones, las politicas y las vistas se quedan: solo se
-- vacian. Los contadores (id) vuelven a 1.
--
-- CUANDO: con nadie usando el Match (la tienda cerrada). Cada aparato
-- recuerda su sesion 10 minutos; si alguien esta a medias al correr esto, sus
-- siguientes eventos apuntan a una sesion que ya no existe y se pierden hasta
-- que empiece otra.
--
-- COMO: primero el paso 1 solo (cuenta lo que hay). Si cuadra, el paso 2.
-- ============================================================================


-- ############################################################################
-- 1. LO QUE HAY (no borra nada)
-- ############################################################################

select 'cm_sessions' as tabla, count(*) as filas from public.cm_sessions
union all select 'cm_events',   count(*) from public.cm_events
union all select 'cm_matches',  count(*) from public.cm_matches
union all select 'cm_votes',    count(*) from public.cm_votes
union all select 'cm_comments', count(*) from public.cm_comments
union all select 'cm_mapas',    count(*) from public.cm_mapas;


-- ############################################################################
-- 2. BORRAR (todo junto: o se vacian las seis o ninguna)
-- ############################################################################

begin;
truncate table
  public.cm_events,
  public.cm_matches,
  public.cm_votes,
  public.cm_comments,
  public.cm_mapas,
  public.cm_atencion,
  public.cm_sessions
restart identity;
commit;


-- ############################################################################
-- 3. COMPROBAR: todo en 0
-- ############################################################################

select 'cm_sessions' as tabla, count(*) as filas from public.cm_sessions
union all select 'cm_events',   count(*) from public.cm_events
union all select 'cm_matches',  count(*) from public.cm_matches
union all select 'cm_votes',    count(*) from public.cm_votes
union all select 'cm_comments', count(*) from public.cm_comments
union all select 'cm_mapas',    count(*) from public.cm_mapas;
