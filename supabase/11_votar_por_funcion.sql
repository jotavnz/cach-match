-- ============================================================================
-- CACHE MATCH · el voto se guarda por una funcion
--
-- CORRER ENTERO en el SQL Editor de jxdisdkaduzpzqtcpgiv. Es idempotente.
--
--
-- POR QUE NO BASTO CON LA POLITICA DE UPDATE
--
-- Estaba todo puesto y aun asi el UPDATE tocaba CERO filas. Comprobado el
-- 22/09/2026 sobre las 48 filas que hay:
--
--   politicas    : INSERT (anon+authenticated), UPDATE (anon+authenticated)
--   privilegios  : anon tiene SELECT, INSERT y UPDATE
--   indice unico : existe
--   RLS          : activa, sin forzar
--   PATCH ?id=gte.0  ->  204, content-range con total 0
--
-- Ni mandando un valor que viola la restriccion (stars=99) daba error: no
-- llegaba a ninguna fila.
--
-- La razon: un `UPDATE ... WHERE` tiene que LEER las filas para filtrarlas, y
-- con RLS activa leer exige una POLITICA de SELECT, no solo el privilegio.
-- cm_votes no tiene ninguna, y es a proposito: la llave anon es publica y esta
-- a la vista en track.js, asi que abrir el SELECT deja los votos de todo el
-- mundo a la vista de cualquiera. Sin poder leer, el WHERE no encuentra nada
-- que actualizar — y no da error, porque la RLS filtra en silencio.
--
--
-- LA SALIDA
--
-- Una funcion SECURITY DEFINER: corre con los permisos de su dueño, asi que la
-- RLS no le aplica y hace el upsert de verdad. La tabla sigue CERRADA a
-- lectura: la funcion no devuelve ninguna fila, solo escribe.
--
-- Y queda mas simple: un voto por resultado lo garantiza el ON CONFLICT, y el
-- navegador deja de hacer el baile de INSERT-y-si-falla-PATCH.
-- ============================================================================


-- ---------------------------------------------- 1. un voto por resultado --
-- Hace falta para el ON CONFLICT. Ya existe si se corrio el 09; esto no hace
-- nada entonces.

delete from public.cm_votes v
using (
  select id,
         row_number() over (partition by match_client_id
                            order by created_at desc, id desc) as n
  from public.cm_votes
  where match_client_id is not null
) d
where v.id = d.id and d.n > 1;

create unique index if not exists cm_votes_uno_por_match
  on public.cm_votes (match_client_id);


-- -------------------------------------------------------- 2. la funcion --
--
-- Los tipos son los que PostgREST pasa sin pelearse: int y text, y el casteo
-- a smallint va dentro. Con `smallint` en la firma, resolver la llamada desde
-- JSON es mas fragil y no se gana nada.

create or replace function public.cm_votar(
  p_match   uuid,
  p_session uuid,
  p_stars   int,
  p_sku     text    default null,
  p_name    text    default null,
  p_brand   text    default null,
  p_score   int     default null,
  p_price   numeric default null,
  p_answers jsonb   default '{}'::jsonb,
  p_ms      int     default null
)
returns void
language sql
security definer
set search_path = public
as $func$
  insert into public.cm_votes (
    session_id, match_client_id, stars,
    top_sku, top_name, top_brand, top_score, top_price, answers, ms_to_vote)
  values (
    p_session, p_match, p_stars::smallint,
    p_sku, p_name, p_brand, p_score, p_price,
    coalesce(p_answers, '{}'::jsonb), p_ms)
  on conflict (match_client_id) do update set
    stars      = excluded.stars,
    top_score  = excluded.top_score,
    answers    = excluded.answers,
    ms_to_vote = excluded.ms_to_vote;
$func$;

-- Quien puede llamarla. `public` incluye a cualquiera: se revoca y se concede
-- a mano, que es lo unico que hay que vigilar en una funcion SECURITY DEFINER.
revoke all on function public.cm_votar(uuid, uuid, int, text, text, text,
                                       int, numeric, jsonb, int) from public;
grant execute on function public.cm_votar(uuid, uuid, int, text, text, text,
                                          int, numeric, jsonb, int)
  to anon, authenticated;


-- ------------------------------------------------------------ 3. revisar --
-- funcion = 1, corre_como_dueno = true, indice_unico = 1.
select
  (select count(*) from public.cm_votes)                             as votos,
  (select count(*) from pg_proc
    where pronamespace = 'public'::regnamespace and proname = 'cm_votar') as funcion,
  (select prosecdef from pg_proc
    where pronamespace = 'public'::regnamespace and proname = 'cm_votar'
    limit 1)                                                         as corre_como_dueno,
  (select count(*) from pg_indexes
    where schemaname = 'public' and tablename = 'cm_votes'
      and indexdef like '%UNIQUE%match_client_id%')                  as indice_unico;
