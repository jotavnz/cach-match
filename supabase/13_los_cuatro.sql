-- ============================================================================
-- CACHE MATCH · los CUATRO perfumes de cada match, no solo el ganador
--
-- CORRER ENTERO en el SQL Editor de jxdisdkaduzpzqtcpgiv. Es idempotente.
--
--
-- QUE FALTABA
--
-- Cada pasada por el test propone cuatro perfumes: el titular y tres mas al
-- lado. Los cuatro SE GUARDAN desde siempre —el titular en las columnas top_*
-- y los otros tres en la columna `alternatives`— pero el panel solo enseñaba
-- el titular, asi que parecia que el test recomienda uno.
--
-- No hay que registrar nada nuevo: los datos estan. Lo que faltaba era
-- desplegarlos en filas para poder mirarlos.
--
--
-- SOBRE LOS VOTOS
--
-- Un voto se ata al resultado que estaba en pantalla cuando se voto. Si la
-- persona sube otra propuesta al primer puesto, eso ya crea un match nuevo
-- (trigger = 'promote') con su propio identificador, asi que su voto va a ESE
-- perfume y no al primero. Eso ya funcionaba.
--
-- Lo que no se puede inventar es un voto por cada uno de los cuatro: la
-- persona valora lo que ve arriba, no los cuatro por separado. Por eso las
-- filas de las posiciones 2, 3 y 4 llevan el voto en null y no el del titular:
-- repetirlo ahi haria creer que valoraron algo que nadie valoro.
-- ============================================================================


-- ############################################################################
-- 1. UNA FILA POR PERFUME PROPUESTO
-- ############################################################################

create or replace view public.cm_admin_recomendados as

-- El titular: posicion 1.
select
  m.client_id                         as match_id,
  m.created_at,
  s.tester                            as persona,
  1                                   as posicion,
  m.top_sku                           as sku,
  m.top_name                          as perfume,
  m.top_brand                         as marca,
  m.top_score                         as afinidad,
  m.top_price                         as precio,
  m.trigger                           as motivo,
  v.stars                             as estrellas,
  true                                as fue_titular
from public.cm_matches m
join public.cm_sessions s on s.id = m.session_id
left join public.cm_votes v on v.match_client_id = m.client_id
where m.top_sku is not null

union all

-- Las otras tres, en el orden en que se le mostraron. `with ordinality` da esa
-- posicion: sin el, el orden del array se perderia y "la segunda propuesta"
-- dejaria de significar nada.
select
  m.client_id,
  m.created_at,
  s.tester,
  (a.orden + 1)::int,
  a.val ->> 'sku',
  a.val ->> 'name',
  a.val ->> 'brand',
  nullif(a.val ->> 'score', '')::int,
  nullif(a.val ->> 'price', '')::numeric,
  m.trigger,
  null::smallint,
  false
from public.cm_matches m
join public.cm_sessions s on s.id = m.session_id
cross join lateral jsonb_array_elements(coalesce(m.alternatives, '[]'::jsonb))
     with ordinality as a(val, orden)
where a.val ->> 'sku' is not null;


-- ############################################################################
-- 2. EL RANKING, CONTANDO TAMBIEN LAS VECES QUE SALIO DE ACOMPAÑANTE
--
-- La columna nueva va AL FINAL: create or replace deja añadir columnas a una
-- vista, pero no reordenar ni renombrar las que ya estaban.
-- ############################################################################

create or replace view public.cm_admin_perfumes as
with propuestos as (
  select sku, count(*) as veces_en_top4
  from public.cm_admin_recomendados
  group by sku
)
select
  coalesce(m.top_name, '(sin nombre)')            as perfume,
  m.top_brand                                     as marca,
  m.top_sku                                       as sku,
  count(*) filter (where m.trigger = 'initial')   as veces_recomendado,
  round(avg(m.top_score), 1)                      as afinidad_media,
  max(m.top_price)                                as precio,
  count(v.id)                                     as votos,
  round(avg(v.stars), 2)                          as estrellas_promedio,
  count(v.id) filter (where v.stars >= 4)         as satisfecho,
  count(v.id) filter (where v.stars <= 2)         as insatisfecho,
  round(100.0 * count(v.id) filter (where v.stars >= 4)
        / nullif(count(v.id), 0), 0)              as satisfaccion_pct,
  coalesce(max(p.veces_en_top4), 0)               as veces_en_top4
from public.cm_matches m
left join public.cm_votes v on v.match_client_id = m.client_id
left join propuestos p on p.sku = m.top_sku
where m.top_sku is not null
group by 1, 2, 3
order by veces_recomendado desc;


notify pgrst, 'reload schema';

-- ============================================================================
-- COMPROBAR
--
--   select posicion, count(*) from cm_admin_recomendados group by 1 order by 1;
--     -> cuatro filas: posiciones 1, 2, 3 y 4, con cifras parecidas.
--
--   select perfume, veces_recomendado, veces_en_top4
--     from cm_admin_perfumes order by veces_en_top4 desc limit 10;
--     -> veces_en_top4 tiene que ser >= veces_recomendado siempre.
-- ============================================================================
