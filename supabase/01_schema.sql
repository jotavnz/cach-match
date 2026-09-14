-- ============================================================================
-- CACHE MATCH · telemetria de pruebas
-- Pegar COMPLETO en Supabase -> SQL Editor -> New query -> Run.
-- Es idempotente: se puede volver a correr sin perder datos.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- 1. SESIONES
-- Una fila por carga de pagina. El id lo genera el navegador (crypto.randomUUID)
-- para no necesitar un viaje de ida y vuelta antes del primer evento.
create table if not exists public.cm_sessions (
  id           uuid primary key,
  created_at   timestamptz not null default now(),
  tester       text,                    -- quien prueba: ?t=claudio en la URL
  app_version  text,
  user_agent   text,
  language     text,
  device_type  text,                    -- touch | desktop
  screen_w     int,
  screen_h     int,
  viewport_w   int,
  viewport_h   int,
  referrer     text,
  tz           text,
  page         text
);

-- ----------------------------------------------------------------- 2. EVENTOS
-- El grano fino: cada clic, cada opcion, cada hint abierto, cada retroceso.
create table if not exists public.cm_events (
  id            bigint generated always as identity primary key,
  session_id    uuid not null references public.cm_sessions(id) on delete cascade,
  created_at    timestamptz not null default now(),
  client_ts     timestamptz,
  seq           int,                    -- orden dentro de la sesion
  event_type    text not null,
  step          int,
  question_key  text,
  option_value  text,
  option_label  text,
  ms_since_prev int,                    -- cuanto tardo desde el evento anterior
  payload       jsonb not null default '{}'::jsonb
);

create index if not exists cm_events_session_idx on public.cm_events (session_id, seq);
create index if not exists cm_events_type_idx    on public.cm_events (event_type, created_at desc);
create index if not exists cm_events_q_idx       on public.cm_events (question_key, option_value);

-- ------------------------------------------------------- 3. INTENTOS DE MATCH
-- Una fila cada vez que se pinta un resultado: el primero, cada cambio de
-- universo, cada alternativa promovida y cada respuesta editada.
create table if not exists public.cm_matches (
  id               bigint generated always as identity primary key,
  session_id       uuid not null references public.cm_sessions(id) on delete cascade,
  created_at       timestamptz not null default now(),
  attempt_no       int,                 -- 1, 2, 3... dentro de la sesion
  trigger          text,                -- initial | universe | promote | edit
  universe         text,                -- cache | frag
  answers          jsonb not null default '{}'::jsonb,
  answered_count   int,
  skipped_keys     text[],
  top_sku          text,
  top_brand        text,
  top_model        text,
  top_name         text,
  top_src          text,
  top_score        int,
  top_fit          numeric,
  top_raw          numeric,
  top_price        numeric,
  top_rating       numeric,
  alternatives     jsonb default '[]'::jsonb,
  cross_items      jsonb default '[]'::jsonb,
  candidates_cache int,
  candidates_frag  int,
  quiz_ms          int,                 -- cuanto tardo en contestar las 8
  forced_sku       text,                -- si el titular lo eligio el usuario

  -- Columnas derivadas: para no escribir answers->>'person' en cada consulta.
  person        text generated always as (answers->>'person')        stored,
  occasion      text generated always as (answers->>'occasion')      stored,
  climate       text generated always as (answers->>'climate')       stored,
  style         text generated always as (answers->>'style')         stored,
  sillage       text generated always as (answers->>'sillage')       stored,
  school        text generated always as (answers->>'school')        stored,
  risk          text generated always as (answers->>'risk')          stored,
  concentration text generated always as (answers->>'concentration') stored
);

create index if not exists cm_matches_session_idx on public.cm_matches (session_id, attempt_no);
create index if not exists cm_matches_top_idx     on public.cm_matches (top_sku);
create index if not exists cm_matches_created_idx on public.cm_matches (created_at desc);

-- ============================================================================
-- 4. SEGURIDAD
-- El navegador solo puede ESCRIBIR (con la llave anon, que es publica).
-- Leer solo se puede desde el SQL Editor / service_role. Si no se revoca el
-- SELECT, la llave anon que va dentro del HTML podria vaciar la tabla entera.
-- ============================================================================
alter table public.cm_sessions enable row level security;
alter table public.cm_events   enable row level security;
alter table public.cm_matches  enable row level security;

drop policy if exists cm_sessions_insert on public.cm_sessions;
drop policy if exists cm_events_insert   on public.cm_events;
drop policy if exists cm_matches_insert  on public.cm_matches;

create policy cm_sessions_insert on public.cm_sessions
  for insert to anon, authenticated with check (true);
create policy cm_events_insert on public.cm_events
  for insert to anon, authenticated with check (true);
create policy cm_matches_insert on public.cm_matches
  for insert to anon, authenticated with check (true);

revoke all on public.cm_sessions from anon, authenticated;
revoke all on public.cm_events   from anon, authenticated;
revoke all on public.cm_matches  from anon, authenticated;

grant insert on public.cm_sessions to anon, authenticated;
grant insert on public.cm_events   to anon, authenticated;
grant insert on public.cm_matches  to anon, authenticated;

-- ============================================================================
-- 5. VISTAS DE ANALISIS
-- Las vistas NO tienen RLS, asi que se les revoca el acceso a anon una por una.
-- ============================================================================

-- 5.1 · La media de seleccion: que opcion elige la gente en cada pregunta.
create or replace view public.cm_v_respuestas as
select
  a.key                                                               as dimension,
  a.value                                                             as opcion,
  count(*)                                                            as veces,
  round(100.0 * count(*) / sum(count(*)) over (partition by a.key),1) as pct,
  count(distinct m.session_id)                                        as sesiones
from public.cm_matches m,
     lateral jsonb_each_text(m.answers) a
where m.trigger = 'initial'          -- solo el primer resultado de cada quiz
group by a.key, a.value
order by a.key, veces desc;

-- 5.2 · Lo mismo pero desde los clics crudos: incluye respuestas que despues
--       se cambiaron. La diferencia contra 5.1 son las dudas.
create or replace view public.cm_v_clics_opcion as
select
  question_key                                            as dimension,
  option_value                                            as opcion,
  max(option_label)                                       as etiqueta,
  count(*)                                                as clics,
  count(*) filter (where (payload->>'changed')::boolean)  as fueron_cambio,
  round(avg(ms_since_prev)/1000.0, 1)                     as seg_promedio,
  round(avg((payload->>'position')::int), 2)              as posicion_media
from public.cm_events
where event_type = 'answer'
group by question_key, option_value
order by question_key, clics desc;

-- 5.3 · Embudo: en que pregunta se cae la gente.
create or replace view public.cm_v_embudo as
with vistas as (
  select step, min(question_key) as pregunta, count(distinct session_id) as llegaron
  from public.cm_events where event_type = 'question_view' group by step
), total as (
  select count(distinct session_id)::numeric as n
  from public.cm_events where event_type = 'question_view'
)
-- `step` ya viene 1-based desde ui.js, no se le suma nada.
select v.step as paso, v.pregunta, v.llegaron,
       round(100.0 * v.llegaron / nullif((select n from total),0), 1) as pct_de_los_que_empezaron
from vistas v order by v.step;

-- 5.4 · Perfumes que mas salen de titular.
create or replace view public.cm_v_top_perfumes as
select top_src as universo, top_brand as marca, top_name as perfume, top_sku as sku,
       count(*) as veces_titular,
       round(avg(top_score),1) as afinidad_media,
       count(distinct session_id) as sesiones
from public.cm_matches
where top_sku is not null
group by 1,2,3,4
order by veces_titular desc;

-- 5.5 · Perfumes que aparecen como alternativa (el "tambien te encajan").
create or replace view public.cm_v_alternativas as
select alt->>'brand' as marca, alt->>'name' as perfume, alt->>'sku' as sku,
       alt->>'src' as universo, count(*) as veces_sugerido,
       round(avg((alt->>'score')::numeric),1) as afinidad_media
from public.cm_matches m, lateral jsonb_array_elements(m.alternatives) alt
group by 1,2,3,4
order by veces_sugerido desc;

-- 5.6 · Le creen al #1? Cada promote es alguien corrigiendo al motor.
create or replace view public.cm_v_confianza as
select
  count(*) filter (where trigger = 'initial')                    as resultados_mostrados,
  count(*) filter (where trigger = 'promote')                    as veces_que_cambiaron_titular,
  count(*) filter (where trigger = 'universe')                   as veces_que_cruzaron_universo,
  count(*) filter (where trigger = 'edit')                       as veces_que_editaron_respuesta,
  round(100.0 * count(*) filter (where trigger = 'promote')
        / nullif(count(*) filter (where trigger = 'initial'),0), 1) as pct_correccion
from public.cm_matches;

-- 5.7 · Que opciones no se entienden: los "?" que mas abren.
create or replace view public.cm_v_hints as
select question_key as dimension, option_value as opcion, max(option_label) as etiqueta,
       count(*) as veces_abierto, count(distinct session_id) as sesiones
from public.cm_events
where event_type = 'hint_open'
group by 1,2
order by veces_abierto desc;

-- 5.8 · Combinaciones completas de respuestas mas repetidas.
create or replace view public.cm_v_combos as
select person, occasion, climate, style, sillage, school, risk, concentration,
       count(*) as veces, max(top_name) as ejemplo_titular
from public.cm_matches
where trigger = 'initial'
group by 1,2,3,4,5,6,7,8
order by veces desc;

-- 5.9 · Resumen por sesion: una fila por persona que probo.
create or replace view public.cm_v_sesiones as
select s.id, s.created_at, s.tester, s.device_type,
       count(distinct e.id) filter (where e.event_type='answer')      as respuestas,
       count(distinct e.id) filter (where e.event_type='hint_open')   as hints,
       count(distinct e.id) filter (where e.event_type='back')        as retrocesos,
       count(distinct e.id) filter (where e.event_type='skip')        as saltos,
       count(distinct m.id)                                           as intentos_match,
       count(distinct e.id) filter (where e.event_type='cta_click')   as clics_cta,
       max(m.quiz_ms)/1000                                            as seg_en_el_quiz,
       min(m.top_name) filter (where m.trigger='initial')             as primer_titular
from public.cm_sessions s
left join public.cm_events  e on e.session_id = s.id
left join public.cm_matches m on m.session_id = s.id
group by s.id, s.created_at, s.tester, s.device_type
order by s.created_at desc;

-- 5.10 · Cuanto tarda la gente en contestar cada pregunta.
create or replace view public.cm_v_tiempos as
select question_key as pregunta, step as paso,
       count(*) as respuestas,
       round(avg(ms_since_prev)/1000.0,1) as seg_promedio,
       -- percentile_cont devuelve double precision y round(x,1) solo acepta
       -- numeric, asi que el cast es obligatorio.
       round((percentile_cont(0.5) within group (order by ms_since_prev))::numeric/1000.0,1) as seg_mediana,
       round(max(ms_since_prev)/1000.0,1) as seg_max
from public.cm_events
where event_type = 'answer' and ms_since_prev between 0 and 300000
group by 1,2
order by paso;

revoke all on public.cm_v_respuestas, public.cm_v_clics_opcion, public.cm_v_embudo,
              public.cm_v_top_perfumes, public.cm_v_alternativas, public.cm_v_confianza,
              public.cm_v_hints, public.cm_v_combos, public.cm_v_sesiones, public.cm_v_tiempos
  from anon, authenticated;

-- Avisar a PostgREST que refresque su cache de esquema. Sin esto la API puede
-- seguir respondiendo "Could not find the table" por unos segundos.
notify pgrst, 'reload schema';

-- ============================================================================
-- Listo. Prueba que quedo bien:
--   select * from public.cm_v_sesiones;   -- vacio al principio, es correcto
-- ============================================================================
