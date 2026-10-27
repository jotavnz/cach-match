-- ============================================================================
-- CACHE MATCH · la telemetria de los tótems, con todas las listas enteras
--
-- CORRER ENTERO en el SQL Editor del proyecto rlutyrmhinpshuevjkqp, despues
-- de 17_telemetria_totems.sql. Es idempotente.
--
-- La pagina ya pagina sus listas (assets/js/paginar.js), asi que la de los
-- perfumes ya no se corta en los diez primeros: cm_totem_datos devuelve
-- todos los que salieron, ordenados, y deja de mandar `skus` aparte (era la
-- misma lista sin nombre). La pagina sirve con las dos versiones.
-- ============================================================================


create or replace function public.cm_totem_datos(
  p_desde timestamptz, p_hasta timestamptz, p_totem text default null
)
returns json
language plpgsql
security definer
set search_path = public
as $func$
declare
  quien text := coalesce(auth.jwt() ->> 'email', '');
  tz text := 'America/New_York';
  r json;
begin
  if quien is distinct from 'admin@cacheperfume.com' then
    raise exception 'solo el admin';
  end if;

  with s as (
    select id, created_at, totem from public.cm_sessions
     where totem is not null
       and created_at >= p_desde and created_at < p_hasta
       and (p_totem is null or totem = p_totem)
  ),
  ev as (
    select e.session_id, e.created_at, e.event_type, e.step
      from public.cm_events e join s on s.id = e.session_id
  ),
  emp as (   -- una fila por persona que empezo, con su primera hora
    select session_id, min(created_at) as en from ev
     where event_type = 'quiz_start' group by session_id
  ),
  m as (     -- el primer resultado de cada persona
    select distinct on (mm.session_id) mm.session_id, mm.top_sku, mm.top_name, mm.top_brand
      from public.cm_matches mm join s on s.id = mm.session_id
     where mm.trigger = 'initial'
     order by mm.session_id, mm.created_at
  ),
  mapa as (select distinct session_id from ev where event_type = 'mapa'),
  qr as (select q.* from public.cm_mapas q join s on s.id = q.session_id),
  v as (select vv.stars from public.cm_votes vv join s on s.id = vv.session_id)
  select json_build_object(
    'empezaron',     (select count(*) from emp),
    'terminaron',    (select count(*) from m),
    'abrieron_mapa', (select count(*) from mapa),
    'escanearon',    (select count(distinct session_id) from qr where primera_vez is not null),
    'compraron',     (select count(distinct session_id) from qr where clics_ficha > 0),
    'estrellas',     (select round(avg(stars)::numeric, 1) from v),
    'votos',         (select count(*) from v),
    'por_dia', (select coalesce(json_agg(x order by x.dia), '[]'::json) from (
        select (en at time zone tz)::date as dia, count(*) as n from emp group by 1) x),
    'por_hora', (select coalesce(json_agg(x), '[]'::json) from (
        select extract(isodow from en at time zone tz)::int as dia,
               extract(hour from en at time zone tz)::int as hora, count(*) as n
          from emp group by 1, 2) x),
    -- de los que empezaron, cuantos VIERON cada pregunta (hasta donde llegan)
    'preguntas', (select coalesce(json_agg(x order by x.paso), '[]'::json) from (
        select step as paso, count(distinct session_id) as n from ev
         where event_type = 'question_view' and step is not null
           and session_id in (select session_id from emp)
         group by step) x),
    -- TODOS los que salieron, del que mas al que menos: la pagina los
    -- pagina y con ellos cuenta tambien vitrinas y agotados
    'perfumes', (select coalesce(json_agg(x order by x.n desc, x.nombre), '[]'::json) from (
        select top_sku as sku, max(top_name) as nombre, max(top_brand) as marca, count(*) as n
          from m group by top_sku) x),
    'totems', (select coalesce(json_agg(x order by x.empezaron desc), '[]'::json) from (
        select s.totem,
               count(*) filter (where s.id in (select session_id from emp)) as empezaron,
               count(*) filter (where s.id in (select session_id from m)) as terminaron
          from s group by s.totem) x)
  ) into r;
  return r;
end
$func$;

revoke all on function public.cm_totem_datos(timestamptz, timestamptz, text) from public, anon;
grant execute on function public.cm_totem_datos(timestamptz, timestamptz, text) to authenticated;

notify pgrst, 'reload schema';
