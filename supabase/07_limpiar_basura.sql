-- ============================================================================
-- CACHE MATCH · limpiar lo que ensuciaron los fallos de antes
--
-- ESTO BORRA DATOS Y NO SE PUEDE DESHACER.
--
-- Va en tres partes y NO se corren de golpe:
--
--   1. MIRAR    · no toca nada. Correr esto primero y leer los numeros.
--   2. SESIONES · borra las sesiones completamente vacias.
--   3. VOTOS    · deja un voto por perfume y persona.
--
-- Correr la 1, mirar, y solo entonces la 2 y/o la 3 — cada una por separado,
-- seleccionandola en el editor y dandole Run.
--
--
-- QUE ENSUCIO ESTO
--
-- a) Hasta el 21/09/2026 la fila de cm_sessions se escribia AL CARGAR la
--    pagina, y al dar el nombre se abria otra. Cada visita dejaba una o dos
--    filas sin un solo evento: el panel las cuenta como "no empezo".
--
-- b) Hasta el 22/09/2026 el voto se ataba a un match que cambiaba cada vez
--    que se repintaba el resultado. Votar el mismo perfume tres veces dejaba
--    tres filas en cm_votes, y las tres cuentan en la media de estrellas.
--
-- Las dos cosas ya estan arregladas en el codigo. Esto solo limpia lo viejo.
-- ============================================================================


-- ############################################################################
-- 1. MIRAR · no toca nada
-- ############################################################################

-- 1.1 · Cuantas sesiones hay y cuantas sobran.
--
-- "vacia" = ni un evento, ni un match, ni un voto. Se exige mas de una hora
-- de antiguedad porque una sesion recien abierta puede estar todavia
-- mandando su primer lote, y borrarla se llevaria por delante lo que viene
-- detras.
select
  count(*)                                                   as sesiones,
  count(*) filter (where e.n = 0 and m.n = 0 and v.n = 0)    as sin_nada,
  count(*) filter (where e.n = 0 and m.n = 0 and v.n = 0
                     and s.created_at < now() - interval '1 hour')
                                                             as sin_nada_borrables,
  count(*) filter (where e.n > 0 or m.n > 0 or v.n > 0)      as con_algo
from public.cm_sessions s
left join lateral (select count(*) n from public.cm_events  x where x.session_id = s.id) e on true
left join lateral (select count(*) n from public.cm_matches x where x.session_id = s.id) m on true
left join lateral (select count(*) n from public.cm_votes   x where x.session_id = s.id) v on true;


-- 1.2 · Votos repetidos: el mismo perfume votado varias veces por la misma
--       persona. `sobran` es lo que borraria la parte 3.
with numerados as (
  select id, session_id, top_sku, stars, created_at,
         row_number() over (partition by session_id, top_sku
                            order by created_at desc, id desc) as n
  from public.cm_votes
)
select
  (select count(*) from public.cm_votes)                        as votos_ahora,
  (select count(*) from numerados where n > 1)                  as sobran,
  (select count(*) from numerados where n = 1)                  as quedarian,
  (select round(avg(stars), 2) from public.cm_votes)            as media_ahora,
  (select round(avg(stars), 2) from numerados where n = 1)      as media_limpia;


-- 1.3 · Los casos concretos, para verlos con los ojos antes de borrar.
select session_id, top_name, count(*) as veces,
       array_agg(stars order by created_at) as estrellas_en_orden
from public.cm_votes
group by session_id, top_sku, top_name
having count(*) > 1
order by veces desc, top_name
limit 50;


-- ############################################################################
-- 2. SESIONES · borrar las que no tienen absolutamente nada
-- ############################################################################
--
-- Las tres tablas hijas van con `on delete cascade`, pero aqui no hay nada
-- que arrastrar: justamente se eligen las que no tienen hijos.
--
-- Descomentar para correr.

-- delete from public.cm_sessions s
-- where s.created_at < now() - interval '1 hour'
--   and not exists (select 1 from public.cm_events  x where x.session_id = s.id)
--   and not exists (select 1 from public.cm_matches x where x.session_id = s.id)
--   and not exists (select 1 from public.cm_votes   x where x.session_id = s.id);


-- ############################################################################
-- 3. VOTOS · dejar uno por perfume y persona
-- ############################################################################
--
-- Se queda el MAS RECIENTE, que es la ultima opinion de esa persona sobre ese
-- perfume: es lo que habria quedado si el fallo no hubiera existido.
--
-- Descomentar para correr.

-- delete from public.cm_votes v
-- using (
--   select id,
--          row_number() over (partition by session_id, top_sku
--                             order by created_at desc, id desc) as n
--   from public.cm_votes
-- ) d
-- where v.id = d.id and d.n > 1;


-- ############################################################################
-- 4. COMPROBAR · volver a correr la parte 1
-- ############################################################################
--
-- `sin_nada_borrables` tiene que quedar en 0 y `sobran` tambien. La media de
-- estrellas habra cambiado: la de antes contaba los repetidos.
