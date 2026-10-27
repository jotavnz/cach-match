-- ============================================================================
-- CACHE MATCH · la telemetria de los tótems
--
-- CORRER ENTERO en el SQL Editor del proyecto rlutyrmhinpshuevjkqp, despues
-- de 16_mapa_con_perfumes.sql. Es idempotente.
--
--
-- PARA QUE
--
-- Una pagina aparte de la Telemetria (que se queda para la web), solo con los
-- tótems de la tienda y pocos numeros: cuanta gente y cuando, hasta donde
-- llega, que le sale y si se lleva el mapa y toca comprar. La pinta
-- assets/js/totems.js (en la tienda, /pages/telemetria?view=totems).
--
-- No hay datos nuevos salvo uno: cuantos tocan «Consíguelo en
-- cacheperfumes.com» en la pagina del celular del QR (cm_mapas.clics_ficha,
-- por cm_mapa_clic). Lo demas ya se guardaba: cm_sessions.totem, cm_events,
-- cm_matches, cm_votes y cm_mapas.
--
--
-- LA SEGURIDAD
--
-- cm_totem_datos() es SECURITY DEFINER y solo contesta a la cuenta del admin
-- (la misma regla que cm_admin). cm_mapa_clic() es para la llave anon, como
-- cm_mapa_abrir: solo suma uno a un token que exista.
-- ============================================================================


-- ############################################################################
-- 1. EL CLIC A LA FICHA DESDE EL CELULAR
-- ############################################################################

alter table public.cm_mapas
  add column if not exists clics_ficha int not null default 0;

create or replace function public.cm_mapa_clic(p_token text)
returns void
language sql
security definer
set search_path = public
as $func$
  update public.cm_mapas set clics_ficha = clics_ficha + 1 where token = p_token;
$func$;

revoke all on function public.cm_mapa_clic(text) from public;
grant execute on function public.cm_mapa_clic(text) to anon, authenticated;


-- ############################################################################
-- 2. LOS NUMEROS DE LOS TÓTEMS
--
-- Todo de una vez, en un JSON: la pagina hace una sola llamada por cada
-- cambio de fechas o de tótem. Las horas y los dias, en la hora de la tienda
-- (America/New_York: Doral, Florida).
--
-- Cuenta como persona quien EMPEZO (quiz_start, despues de poner su nombre),
-- no cada sesion: el tótem abre una sesion nueva al volver solo a la
-- portada, aunque no haya nadie delante.
-- ############################################################################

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
    'perfumes', (select coalesce(json_agg(x), '[]'::json) from (
        select top_sku as sku, max(top_name) as nombre, max(top_brand) as marca, count(*) as n
          from m group by top_sku order by count(*) desc limit 10) x),
    -- todos los perfumes que salieron, para contar vitrinas y agotados en la
    -- pagina (que tiene el catalogo)
    'skus', (select coalesce(json_agg(x), '[]'::json) from (
        select top_sku as sku, count(*) as n from m group by top_sku) x),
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


-- ============================================================================
-- COMPROBAR (con la sesion del admin no se puede desde aqui: el SQL Editor
-- no lleva su correo, asi que esto debe decir "solo el admin")
--
--   select public.cm_totem_datos(now() - interval '7 days', now());
--     -> ERROR: solo el admin
--
-- Que la columna nueva esta:
--   select count(*), sum(clics_ficha) from public.cm_mapas;
-- ============================================================================
