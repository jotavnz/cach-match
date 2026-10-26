-- ============================================================================
-- CACHE MATCH · proyecto de Supabase NUEVO, de una vez
--
-- Pegar COMPLETO en Supabase -> SQL Editor -> New query -> Run, en un
-- proyecto vacio. Deja la base igual que quedo la vieja (jxdisdkaduzpzqtcpgiv)
-- despues de toda su historia: son los archivos de esta carpeta que se
-- corrieron alla, en el mismo orden, pegados uno detras de otro.
--
--   01 esquema · 03 votos y vistas del panel · 04 y 05 el panel por funcion
--   09 y 11 el voto · 12 comentarios, IP y pais · 13 los cuatro perfumes
--   14 el admin en vivo de los tótems (añadido despues, ya en el proyecto nuevo)
--
-- Fuera, a proposito: 02 (consultas sueltas, no crea nada), 06, 08 y 10
-- (caminos equivocados que el 09 sustituye) y 07 (borra datos de la vieja).
--
-- Se puede volver a correr. Cada archivo lo aguantaba solo, pero pegados no:
-- el 03 crea cm_admin_matches con menos columnas que la version del 12, y
-- Postgres no deja quitarle columnas a una vista ("cannot drop columns from
-- view"). Por eso lo primero es borrar las vistas del panel (cm_admin_*,
-- cm_v_*), que no guardan datos: los archivos las vuelven a crear.
--
-- Despues de correrlo:
-- Authentication -> Users -> Add user con admin@cacheperfume.com, que es el
-- unico correo que deja entrar cm_admin().
--
-- Generado el 26-oct-2026 juntando los archivos. Si se cambia uno de ellos,
-- se cambia tambien aqui.
-- ============================================================================

do $$
declare v record;
begin
  for v in select viewname from pg_views
           where schemaname = 'public'
             and (viewname like 'cm\_admin\_%' or viewname like 'cm\_v\_%')
  loop
    execute format('drop view if exists public.%I cascade', v.viewname);
  end loop;
end $$;


-- ############################################################################
-- 01_schema.sql
-- ############################################################################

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


-- ############################################################################
-- 03_votos_y_admin.sql
-- ############################################################################

-- ============================================================================
-- CACHE MATCH · votaciones + panel de admin
--
-- Pegar COMPLETO en el SQL Editor y darle Run. Requiere que 01_schema.sql ya
-- este aplicado. Es idempotente: se puede correr las veces que haga falta.
-- ============================================================================


-- ############################################################################
-- 1. ENLAZAR EL VOTO CON SU MATCH
--
-- cm_matches.id lo genera Postgres, pero el navegador nunca lo ve: los INSERT
-- van con Prefer: return=minimal y la llave anon no puede leer de vuelta. Sin
-- un identificador que el cliente ya conozca, un voto no se puede atar al
-- resultado concreto que lo produjo.
--
-- Por eso el cliente genera un uuid por cada resultado que pinta y lo manda en
-- las dos tablas. No es la PK: es el puente.
-- ############################################################################

alter table public.cm_matches
  add column if not exists client_id uuid;

create index if not exists cm_matches_client_idx
  on public.cm_matches (client_id);


-- ############################################################################
-- 2. LA TABLA DE VOTOS
--
-- Son las 5 estrellas que ya estaban en la pantalla de resultado. Se guarda el
-- numero entero, no un si/no: de 1 a 5 se puede sacar el si/no cuando haga
-- falta (4 o mas = satisfecho), pero de un si/no no se recupera el matiz.
--
-- El perfume va DESNORMALIZADO (sku, nombre, marca, afinidad) en vez de solo
-- apuntar a cm_matches. Cuesta unos bytes y evita que la metrica dependa de un
-- join: un voto se entiende solo, y si algun dia se limpian los matches viejos
-- la satisfaccion historica no se va con ellos.
-- ############################################################################

create table if not exists public.cm_votes (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),

  session_id      uuid not null references public.cm_sessions(id) on delete cascade,
  match_client_id uuid,                -- el resultado concreto que se voto

  stars           smallint not null check (stars between 1 and 5),

  -- El perfume votado, tal como se le mostro.
  top_sku         text,
  top_name        text,
  top_brand       text,
  top_score       int,
  top_price       numeric,

  answers         jsonb not null default '{}'::jsonb,
  ms_to_vote      int,                 -- cuanto tardo en decidirse
  comment         text                 -- por ahora sin UI; queda para despues
);

create index if not exists cm_votes_session_idx on public.cm_votes (session_id);
create index if not exists cm_votes_sku_idx     on public.cm_votes (top_sku);
create index if not exists cm_votes_created_idx on public.cm_votes (created_at desc);

-- Un voto por resultado: si alguien toca 3 estrellas y luego 5, se actualiza
-- el suyo en vez de contar dos votos.
--
-- Indice completo y NO parcial a proposito. Un `where match_client_id is not
-- null` parece mas fino, pero Postgres solo puede usar un indice parcial como
-- arbitro de ON CONFLICT si la sentencia repite esa misma condicion, y
-- PostgREST no la manda: el upsert fallaria con "no unique constraint matching
-- the ON CONFLICT specification". Un indice normal ya permite varios NULL,
-- que era lo unico que se buscaba.
create unique index if not exists cm_votes_uno_por_match
  on public.cm_votes (match_client_id);

alter table public.cm_votes enable row level security;

drop policy if exists cm_votes_insert on public.cm_votes;
drop policy if exists cm_votes_update on public.cm_votes;

create policy cm_votes_insert on public.cm_votes
  for insert to anon, authenticated with check (true);

-- UPDATE hace falta para el upsert de "cambie de opinion". Sigue sin poder
-- leer: un UPDATE a ciegas no devuelve nada.
create policy cm_votes_update on public.cm_votes
  for update to anon, authenticated using (true) with check (true);

revoke all on public.cm_votes from anon, authenticated;

-- El SELECT de aqui NO abre la tabla. Parece que si, asi que conviene leerlo
-- dos veces:
--
-- PostgREST implementa el upsert como INSERT ... ON CONFLICT DO UPDATE, y
-- Postgres exige privilegio de SELECT para esa forma aunque no se devuelva
-- ninguna fila. Sin el, el voto responde 401 "permission denied" y no se
-- guarda nada.
--
-- El privilegio de tabla y la RLS son dos capas distintas: el GRANT deja pasar
-- la sentencia, y la RLS decide que filas se ven. Como cm_votes tiene RLS
-- activa y NO hay ninguna politica de SELECT, un `select * from cm_votes` con
-- la llave anon sigue devolviendo cero filas. Se puede comprobar.
grant select, insert, update on public.cm_votes to anon, authenticated;


-- ############################################################################
-- 3. VISTAS DEL PANEL
--
-- Todas empiezan por cm_admin_ y son las UNICAS que el panel puede leer. Las
-- tablas crudas siguen cerradas.
--
-- "Satisfecho" = 4 o 5 estrellas. Esta escrito una sola vez, aqui, para que
-- todas las cifras del panel signifiquen lo mismo.
-- ############################################################################

-- 3.1 · Los numeros de arriba del panel.
create or replace view public.cm_admin_resumen as
select
  (select count(*) from public.cm_sessions where tester is not null)   as personas_que_empezaron,
  (select count(distinct tester) from public.cm_sessions
     where tester is not null)                                         as nombres_distintos,
  (select count(*) from public.cm_matches where trigger = 'initial')   as tests_completados,
  (select count(*) from public.cm_votes)                               as votos,
  (select round(avg(stars), 2) from public.cm_votes)                   as estrellas_promedio,
  (select count(*) from public.cm_votes where stars >= 4)              as satisfechos,
  (select count(*) from public.cm_votes where stars <= 2)              as insatisfechos,
  (select round(100.0 * count(*) filter (where stars >= 4)
                / nullif(count(*), 0), 1) from public.cm_votes)        as satisfaccion_pct,
  (select round(avg(quiz_ms) / 1000.0, 1) from public.cm_matches
     where trigger = 'initial' and quiz_ms is not null)                as segundos_promedio,
  (select max(created_at) from public.cm_sessions)                     as ultima_actividad;

-- 3.2 · Cada persona: cuantas veces probo, que le salio y como lo valoro.
create or replace view public.cm_admin_personas as
select
  s.tester                                                   as persona,
  count(distinct s.id)                                       as pasadas,
  count(distinct m.id) filter (where m.trigger = 'initial')   as tests,
  count(distinct v.id)                                       as votos,
  round(avg(v.stars), 2)                                     as estrellas_promedio,
  count(distinct v.id) filter (where v.stars >= 4)           as satisfecho,
  count(distinct v.id) filter (where v.stars <= 2)           as insatisfecho,
  round(100.0 * count(distinct v.id) filter (where v.stars >= 4)
        / nullif(count(distinct v.id), 0), 0)                as satisfaccion_pct,
  round(avg(m.quiz_ms) / 1000.0, 0)                          as segundos_promedio,
  min(s.created_at)                                          as primera_vez,
  max(s.created_at)                                          as ultima_vez
from public.cm_sessions s
left join public.cm_matches m on m.session_id = s.id
left join public.cm_votes   v on v.session_id = s.id
where s.tester is not null
group by s.tester
order by max(s.created_at) desc;

-- 3.3 · El detalle: una fila por test, con sus respuestas, su match y su voto.
create or replace view public.cm_admin_matches as
select
  m.id,
  m.created_at,
  s.tester                as persona,
  s.device_type           as dispositivo,
  m.trigger               as motivo,
  m.attempt_no            as intento,
  m.top_name              as perfume,
  m.top_brand             as marca,
  m.top_score             as afinidad,
  m.top_price             as precio,
  m.top_sku               as sku,
  m.alternatives          as alternativas,
  m.answers               as respuestas,
  m.person, m.occasion, m.climate, m.style,
  m.sillage, m.school, m.risk, m.concentration,
  round(m.quiz_ms / 1000.0, 1)  as segundos,
  m.candidates_cache      as evaluados,
  v.stars                 as estrellas,
  v.comment               as comentario,
  v.created_at            as votado_en
from public.cm_matches m
join public.cm_sessions s on s.id = m.session_id
left join public.cm_votes v on v.match_client_id = m.client_id
order by m.created_at desc;

-- 3.4 · El ranking que de verdad importa: que recomendaciones funcionan.
--       Las veces y los votos van en columnas separadas: un perfume
--       recomendado 40 veces y votado 2 no se puede juzgar todavia, y un
--       porcentaje solo lo escondería.
create or replace view public.cm_admin_perfumes as
select
  coalesce(m.top_name, '(sin nombre)')   as perfume,
  m.top_brand                            as marca,
  m.top_sku                              as sku,
  count(*) filter (where m.trigger = 'initial')   as veces_recomendado,
  round(avg(m.top_score), 1)             as afinidad_media,
  max(m.top_price)                       as precio,
  count(v.id)                            as votos,
  round(avg(v.stars), 2)                 as estrellas_promedio,
  count(v.id) filter (where v.stars >= 4)  as satisfecho,
  count(v.id) filter (where v.stars <= 2)  as insatisfecho,
  round(100.0 * count(v.id) filter (where v.stars >= 4)
        / nullif(count(v.id), 0), 0)     as satisfaccion_pct
from public.cm_matches m
left join public.cm_votes v on v.match_client_id = m.client_id
where m.top_sku is not null
group by 1, 2, 3
order by veces_recomendado desc;

-- 3.5 · La media de seleccion por pregunta.
create or replace view public.cm_admin_respuestas as
select
  a.key                                                               as dimension,
  a.value                                                             as opcion,
  count(*)                                                            as veces,
  round(100.0 * count(*) / sum(count(*)) over (partition by a.key), 1) as pct
from public.cm_matches m,
     lateral jsonb_each_text(m.answers) a
where m.trigger = 'initial'
group by a.key, a.value
order by a.key, veces desc;

-- 3.6 · Los votos flojos: donde esta el "que ajustar".
create or replace view public.cm_admin_flojos as
select v.created_at, s.tester as persona, v.stars as estrellas,
       v.top_name as perfume, v.top_brand as marca, v.top_score as afinidad,
       v.answers as respuestas, v.comment as comentario
from public.cm_votes v
join public.cm_sessions s on s.id = v.session_id
where v.stars <= 3
order by v.created_at desc;

-- 3.7 · Una fila por pasada, terminada o no.
--
--       Es la vista que contesta "quien dejo el test a medias y donde". El
--       paso alcanzado sale de los eventos question_view, que se escriben al
--       mostrar cada pregunta: si alguien cierra la pestaña en la cuarta, su
--       ultimo question_view es el 4 y no hay match. Eso es un abandono en el
--       paso 4, y sin los eventos no habria forma de saberlo.
create or replace view public.cm_admin_sesiones as
with avance as (
  select session_id,
         max(step) filter (where event_type = 'question_view') as paso_max,
         count(*)  filter (where event_type = 'answer')        as respuestas
  from public.cm_events
  group by session_id
),
ultima as (
  select distinct on (session_id) session_id, question_key
  from public.cm_events
  where event_type = 'question_view'
  order by session_id, step desc nulls last, seq desc
),
resultado as (
  select session_id, max(top_name) as perfume, count(*) as intentos
  from public.cm_matches
  where trigger = 'initial'
  group by session_id
),
voto as (
  select session_id, max(stars) as stars
  from public.cm_votes
  group by session_id
)
select
  s.id,
  s.created_at,
  s.tester                          as persona,
  s.device_type                     as dispositivo,
  coalesce(a.paso_max, 0)           as paso_alcanzado,
  u.question_key                    as ultima_pregunta,
  coalesce(a.respuestas, 0)         as respuestas,
  (r.session_id is not null)        as completo,
  (v.session_id is not null)        as voto,
  v.stars                           as estrellas,
  r.perfume,
  case
    when r.session_id is not null      then 'completo'
    when coalesce(a.paso_max, 0) > 0   then 'abandono'
    else 'sin empezar'
  end                               as estado
from public.cm_sessions s
left join avance    a on a.session_id = s.id
left join ultima    u on u.session_id = s.id
left join resultado r on r.session_id = s.id
left join voto      v on v.session_id = s.id
order by s.created_at desc;

-- 3.8 · Donde se cae la gente, contado sobre las pasadas que no terminaron.
create or replace view public.cm_admin_abandono as
select
  paso_alcanzado          as paso,
  ultima_pregunta         as pregunta,
  count(*)                as abandonos
from public.cm_admin_sesiones
where estado = 'abandono'
group by 1, 2
order by abandonos desc;

-- 3.9 · Embudo: cuantos llegan al resultado y cuantos llegan a votar.
create or replace view public.cm_admin_embudo as
select
  count(distinct s.id) filter (where s.tester is not null)           as pusieron_nombre,
  count(distinct m.session_id) filter (where m.trigger = 'initial')  as vieron_resultado,
  count(distinct v.session_id)                                       as votaron,
  round(100.0 * count(distinct v.session_id)
        / nullif(count(distinct m.session_id)
                 filter (where m.trigger = 'initial'), 0), 1)        as pct_que_vota
from public.cm_sessions s
left join public.cm_matches m on m.session_id = s.id
left join public.cm_votes   v on v.session_id = s.id;


-- ############################################################################
-- 4. QUIEN PUEDE LEER EL PANEL
--
-- La llave anon viaja dentro del JavaScript: cualquiera que abra la pagina la
-- tiene. Por eso el panel NO lee con la llave anon — lee con una sesion de
-- Supabase Auth, y solo despues de escribir la contrasena.
--
-- Traducido: anon sigue sin poder leer NADA. El rol `authenticated` puede leer
-- las vistas cm_admin_ y nada mas. Sin la contrasena no hay datos, aunque
-- alguien abra el codigo fuente de la pagina.
-- ############################################################################

revoke all on
  public.cm_admin_resumen, public.cm_admin_personas, public.cm_admin_matches,
  public.cm_admin_perfumes, public.cm_admin_respuestas,
  public.cm_admin_flojos, public.cm_admin_embudo,
  public.cm_admin_sesiones, public.cm_admin_abandono
  from anon, authenticated;

grant select on
  public.cm_admin_resumen, public.cm_admin_personas, public.cm_admin_matches,
  public.cm_admin_perfumes, public.cm_admin_respuestas,
  public.cm_admin_flojos, public.cm_admin_embudo,
  public.cm_admin_sesiones, public.cm_admin_abandono
  to authenticated;

notify pgrst, 'reload schema';

-- ============================================================================
-- Comprobar que quedo:
--   select * from cm_admin_resumen;
--   select * from cm_admin_embudo;
-- ============================================================================


-- ############################################################################
-- 04_panel_seguro.sql
-- ############################################################################

-- ============================================================================
-- CACHE MATCH · el panel lee por funcion, no por vistas sueltas
--
-- Pegar COMPLETO en el SQL Editor y darle Run. Requiere 01 y 03 aplicados.
-- Es idempotente.
--
--
-- QUE ESTABA PASANDO
--
-- El panel entraba bien (la contrasena daba token) y despues todas las vistas
-- respondian 403 "permission denied for table cm_sessions". El permiso sobre
-- la vista estaba dado; el que faltaba era sobre la TABLA de debajo.
--
-- Eso pasa cuando la vista se ejecuta con los permisos de quien consulta y no
-- con los de su dueno. Entonces leer cm_admin_personas exige tambien poder
-- leer cm_sessions, cm_matches y cm_votes, que estan cerradas a proposito: son
-- justo las que no queremos abrir.
--
-- La salida obvia seria abrir esas tablas a `authenticated`. No sirve, y aqui
-- esta la segunda mitad del problema: en este proyecto el registro publico
-- esta ABIERTO. Cualquiera que abra el panel tiene la llave anon a la vista en
-- el codigo, y con ella puede crearse una cuenta. Seria `authenticated` como
-- el admin, y leeria exactamente lo mismo.
--
--
-- COMO SE ARREGLA
--
-- Una sola funcion SECURITY DEFINER. Se ejecuta con los permisos de su dueno
-- (postgres), asi que ve las tablas sin que haya que abrirlas a nadie; y antes
-- de devolver nada comprueba QUIEN pregunta, no solo que haya iniciado sesion.
--
-- Traducido: aunque alguien se registre, no lee una fila. El unico que lee es
-- la cuenta del panel.
-- ============================================================================


-- ############################################################################
-- 1. LA FUNCION
-- ############################################################################

create or replace function public.cm_admin(vista text)
returns jsonb
language plpgsql
security definer
-- search_path fijo: sin esto, quien llame puede anteponer un esquema suyo y
-- hacer que la funcion lea sus tablas en vez de las nuestras.
set search_path = public, pg_temp
as $$
declare
  -- Lista blanca. El nombre entra por parametro y acaba en SQL dinamico, asi
  -- que se compara contra esto ANTES de construir nada.
  permitidas text[] := array[
    'resumen', 'embudo', 'personas', 'perfumes',
    'respuestas', 'flojos', 'matches', 'sesiones', 'abandono'
  ];
  quien text := coalesce(auth.jwt() ->> 'email', '');
  datos jsonb;
begin
  if quien is distinct from 'admin@cacheperfume.com' then
    raise exception 'no autorizado' using errcode = '42501';
  end if;

  if not (vista = any (permitidas)) then
    raise exception 'vista desconocida: %', vista using errcode = '22023';
  end if;

  execute format(
    'select coalesce(jsonb_agg(t), ''[]''::jsonb) from public.%I t',
    'cm_admin_' || vista
  ) into datos;

  return datos;
end;
$$;


-- ############################################################################
-- 2. QUIEN PUEDE LLAMARLA
--
-- Solo `authenticated`, y aun asi la funcion comprueba el correo por dentro.
-- Son dos puertas: hay que haber iniciado sesion Y ser la cuenta del panel.
-- ############################################################################

revoke all on function public.cm_admin(text) from public, anon;
grant execute on function public.cm_admin(text) to authenticated;


-- ############################################################################
-- 3. CERRAR LA PUERTA VIEJA
--
-- Ya nadie lee las vistas directamente: se leen a traves de la funcion. Si
-- alguien se registra, que no le quede ni eso.
-- ############################################################################

revoke all on
  public.cm_admin_resumen, public.cm_admin_personas, public.cm_admin_matches,
  public.cm_admin_perfumes, public.cm_admin_respuestas,
  public.cm_admin_flojos, public.cm_admin_embudo,
  public.cm_admin_sesiones, public.cm_admin_abandono
  from anon, authenticated;

notify pgrst, 'reload schema';


-- ============================================================================
-- COMPROBAR QUE QUEDO
--
--   select public.cm_admin('resumen');
--
-- Desde el SQL Editor esto DEBE fallar con "no autorizado", y esa es
-- justamente la prueba de que el guardia funciona: el editor corre como
-- postgres, sin sesion de Auth, asi que no hay correo que comprobar. La
-- comprobacion de verdad es entrar al panel con la contrasena.
-- ============================================================================


-- ############################################################################
-- 05_arreglo.sql
-- ############################################################################

-- ============================================================================
-- CACHE MATCH · arreglo: el voto no se guarda y el panel no entra
--
-- ESTE ES EL UNICO ARCHIVO QUE HAY QUE CORRER AHORA.
-- Pegar COMPLETO en el SQL Editor y darle Run. Es idempotente: se puede
-- repetir sin romper nada.
--
-- Da por hecho que 01_schema.sql y 03_votos_y_admin.sql ya se corrieron: las
-- tablas y las nueve vistas cm_admin_ existen. Esto arregla lo que quedo mal
-- de aquellas corridas y añade la funcion que faltaba.
--
--
-- QUE ESTABA PASANDO, LAS DOS COSAS
--
-- 1) El voto respondia "new row violates row-level security policy". La tabla
--    cm_votes tiene RLS activa pero se quedo sin la politica que permite
--    insertar, asi que la base rechazaba cada estrella. Se vuelve a crear.
--
-- 2) El panel entraba con la contrasena y despues todo daba 403 "permission
--    denied for table cm_sessions". El permiso sobre la vista estaba dado; el
--    que faltaba era sobre la TABLA de debajo, porque las vistas se ejecutan
--    con los permisos de quien consulta y no con los de su dueno.
--
--    Abrir esas tablas habria arreglado el sintoma y dejado algo peor: este
--    proyecto tiene el registro publico ABIERTO. La llave anon esta a la vista
--    dentro de admin.js, asi que cualquiera puede crearse una cuenta, llegar
--    como `authenticated` y leer lo mismo que el admin.
--
--    Por eso el panel pasa a leer por una funcion que comprueba QUIEN
--    pregunta, no solo que haya iniciado sesion.
-- ============================================================================


-- ############################################################################
-- 1. QUE EL VOTO SE PUEDA GUARDAR
-- ############################################################################

drop policy if exists cm_votes_insert on public.cm_votes;
drop policy if exists cm_votes_update on public.cm_votes;

create policy cm_votes_insert on public.cm_votes
  for insert to anon, authenticated with check (true);

-- UPDATE hace falta para "cambie de opinion": tocar 3 estrellas y luego 5
-- tiene que dejar UN voto de 5, no dos votos que se promedian entre si.
create policy cm_votes_update on public.cm_votes
  for update to anon, authenticated using (true) with check (true);

-- El SELECT de aqui NO abre la tabla, aunque lo parezca. PostgREST implementa
-- el upsert como INSERT ... ON CONFLICT DO UPDATE, y Postgres exige SELECT
-- para esa forma aunque no devuelva ninguna fila.
--
-- El privilegio y la RLS son dos capas: el GRANT deja pasar la sentencia, la
-- RLS decide que filas se ven. Como no hay ninguna politica de SELECT, leer
-- con la llave anon sigue devolviendo cero filas. Esta comprobado.
grant select, insert, update on public.cm_votes to anon, authenticated;


-- ############################################################################
-- 2. QUE EL PANEL PUEDA LEER
-- ############################################################################

create or replace function public.cm_admin(vista text)
returns jsonb
language plpgsql
security definer
-- search_path fijo: sin esto, quien llame puede anteponer un esquema suyo y
-- hacer que la funcion lea sus tablas en vez de las nuestras.
set search_path = public, pg_temp
as $$
declare
  -- Lista blanca. El nombre entra por parametro y acaba en SQL dinamico, asi
  -- que se compara contra esto ANTES de construir nada.
  permitidas text[] := array[
    'resumen', 'embudo', 'personas', 'perfumes',
    'respuestas', 'flojos', 'matches', 'sesiones', 'abandono'
  ];
  quien text := coalesce(auth.jwt() ->> 'email', '');
  datos jsonb;
begin
  if quien is distinct from 'admin@cacheperfume.com' then
    raise exception 'no autorizado' using errcode = '42501';
  end if;

  if not (vista = any (permitidas)) then
    raise exception 'vista desconocida: %', vista using errcode = '22023';
  end if;

  execute format(
    'select coalesce(jsonb_agg(t), ''[]''::jsonb) from public.%I t',
    'cm_admin_' || vista
  ) into datos;

  return datos;
end;
$$;

-- Dos puertas: hay que haber iniciado sesion (grant) Y ser la cuenta del
-- panel (la comprobacion del correo, por dentro).
revoke all on function public.cm_admin(text) from public, anon;
grant execute on function public.cm_admin(text) to authenticated;


-- ############################################################################
-- 3. CERRAR LA PUERTA VIEJA
--
-- Ya nadie lee las vistas directamente. Si alguien se registra, que no le
-- quede ni eso.
-- ############################################################################

revoke all on
  public.cm_admin_resumen, public.cm_admin_personas, public.cm_admin_matches,
  public.cm_admin_perfumes, public.cm_admin_respuestas,
  public.cm_admin_flojos, public.cm_admin_embudo,
  public.cm_admin_sesiones, public.cm_admin_abandono
  from anon, authenticated;

notify pgrst, 'reload schema';


-- ============================================================================
-- COMPROBAR QUE QUEDO
--
-- a) Las dos politicas del voto, tienen que salir las dos filas:
--      select policyname, cmd from pg_policies
--      where tablename = 'cm_votes';
--
-- b) La funcion existe:
--      select proname from pg_proc where proname = 'cm_admin';
--
-- c) Esto DEBE fallar con "no autorizado", y ese fallo es la prueba de que el
--    guardia funciona: el SQL Editor corre como postgres, sin sesion de Auth,
--    asi que no hay correo que comprobar.
--      select public.cm_admin('resumen');
--
-- La comprobacion de verdad son las dos de la pagina:
--   · entrar a /admin con la contrasena y ver datos
--   · hacer un match y tocar las estrellas
-- ============================================================================


-- ############################################################################
-- 09_voto_arreglo_completo.sql
-- ############################################################################

-- ============================================================================
-- CACHE MATCH · el voto: arreglo completo, de una vez
--
-- CORRER ESTE ARCHIVO ENTERO en el SQL Editor del proyecto
-- jxdisdkaduzpzqtcpgiv. Sustituye al 06 y al 08. Es idempotente.
--
-- Lo unico que borra son votos DUPLICADOS del mismo resultado, y solo puede
-- haberlos por el fallo que esto arregla. Se queda el mas reciente.
--
--
-- EL SINTOMA
--
-- Cambias el voto de 5 a 2, la pantalla dice que se guardo, recargas y sale
-- el 2 — pero el panel sigue enseñando el 5 para siempre.
--
--
-- POR QUE
--
-- A cm_votes le faltan DOS cosas, las dos de la misma corrida incompleta:
--
--   1. La POLITICA DE UPDATE. Sin ella, con RLS activa, un UPDATE no da
--      error: simplemente no encuentra ninguna fila que tocar. Medido contra
--      produccion pidiendo la cuenta exacta, con un filtro que coincide con
--      TODOS los votos: cero filas.
--
--   2. El INDICE UNICO sobre match_client_id. Sin el, el voto nuevo entra
--      como una fila MAS en vez de chocar con la que ya estaba. Como el panel
--      une los votos al match por esa columna, el match acaba con dos votos
--      colgando y enseña el viejo.
--
-- Las dos juntas dan exactamente lo que se ve: se guarda algo, pero al lado
-- de lo anterior en vez de encima.
-- ============================================================================


-- ----------------------------------------------------------------- 1. ver --
-- Como esta ANTES. Deja constancia de lo que faltaba.

select 'politicas' as que,
       coalesce(string_agg(
         case p.polcmd when 'r' then 'SELECT' when 'a' then 'INSERT'
                       when 'w' then 'UPDATE' when 'd' then 'DELETE'
                       else 'ALL' end, ', ' order by p.polcmd), '(ninguna)') as estado
from pg_policy p
where p.polrelid = 'public.cm_votes'::regclass
union all
select 'indice unico sobre match_client_id',
       coalesce((select 'existe: ' || indexname from pg_indexes
                 where schemaname = 'public' and tablename = 'cm_votes'
                   and indexdef like '%UNIQUE%match_client_id%' limit 1),
                'NO EXISTE')
union all
select 'votos en total', (select count(*)::text from public.cm_votes)
union all
select 'votos duplicados del mismo resultado',
       (select coalesce(sum(n - 1), 0)::text from (
          select count(*) as n from public.cm_votes
          where match_client_id is not null
          group by match_client_id having count(*) > 1) x);


-- -------------------------------------------------- 2. quitar duplicados --
-- Hace falta antes del indice: un indice unico no se puede crear si ya hay
-- repetidos. Se queda el MAS RECIENTE, que es la ultima opinion.

delete from public.cm_votes v
using (
  select id,
         row_number() over (partition by match_client_id
                            order by created_at desc, id desc) as n
  from public.cm_votes
  where match_client_id is not null
) d
where v.id = d.id and d.n > 1;


-- ------------------------------------------------------- 3. indice unico --
-- Un voto por resultado. Completo y NO parcial: Postgres solo usa un indice
-- parcial como arbitro de ON CONFLICT si la sentencia repite la condicion, y
-- un indice normal ya permite varios NULL, que era lo unico que se buscaba.

create unique index if not exists cm_votes_uno_por_match
  on public.cm_votes (match_client_id);


-- ---------------------------------------------------------- 4. politicas --

drop policy if exists cm_votes_insert on public.cm_votes;
drop policy if exists cm_votes_update on public.cm_votes;

create policy cm_votes_insert on public.cm_votes
  for insert to anon, authenticated with check (true);

create policy cm_votes_update on public.cm_votes
  for update to anon, authenticated using (true) with check (true);

-- El privilegio va aparte de la politica: hacen falta los dos. El GRANT deja
-- pasar la sentencia y la politica decide que filas ve. El SELECT de aqui no
-- abre la tabla: no hay ninguna politica de SELECT, asi que leer con la llave
-- anon sigue devolviendo cero filas.
grant select, insert, update on public.cm_votes to anon, authenticated;


-- ------------------------------------------------------------ 5. revisar --
-- Tiene que salir: politicas = INSERT, UPDATE · el indice EXISTE ·
-- duplicados = 0.

select 'politicas' as que,
       coalesce(string_agg(
         case p.polcmd when 'r' then 'SELECT' when 'a' then 'INSERT'
                       when 'w' then 'UPDATE' when 'd' then 'DELETE'
                       else 'ALL' end, ', ' order by p.polcmd), '(ninguna)') as estado
from pg_policy p
where p.polrelid = 'public.cm_votes'::regclass
union all
select 'indice unico sobre match_client_id',
       coalesce((select 'existe: ' || indexname from pg_indexes
                 where schemaname = 'public' and tablename = 'cm_votes'
                   and indexdef like '%UNIQUE%match_client_id%' limit 1),
                'NO EXISTE')
union all
select 'votos en total', (select count(*)::text from public.cm_votes)
union all
select 'votos duplicados del mismo resultado',
       (select coalesce(sum(n - 1), 0)::text from (
          select count(*) as n from public.cm_votes
          where match_client_id is not null
          group by match_client_id having count(*) > 1) x);


-- ############################################################################
-- 11_votar_por_funcion.sql
-- ############################################################################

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


-- ############################################################################
-- 12_comentarios.sql
-- ############################################################################

-- ============================================================================
-- CACHE MATCH · comentarios, IP y desde donde entran
--
-- CORRER ENTERO en el SQL Editor de jxdisdkaduzpzqtcpgiv. Es idempotente.
--
--
-- LA IP NO SE LA PEDIMOS AL NAVEGADOR
--
-- El navegador no conoce su propia IP publica: para saberla habria que
-- preguntarsela a un tercero (ipify y compañia), lo que añade una dependencia
-- externa, un viaje mas y le cuenta a ese tercero quien nos visita. Y ademas
-- llegaria dentro del cuerpo de la peticion, o sea que cualquiera podria
-- mandar la que quisiera.
--
-- Aqui se lee de la cabecera que ya pone el proxy de Supabase, del lado del
-- servidor. Es gratis, no se puede falsear desde la pagina y no sale de aqui.
--
--
-- OJO CON ESTO: una IP es un dato personal. Sirve para saber si dos pasadas
-- vienen del mismo sitio y de que pais entran, que es para lo que se pide.
-- Conviene decidir cuanto tiempo se guarda; al final del archivo queda la
-- consulta para borrar las viejas cuando haga falta.
-- ============================================================================


-- ############################################################################
-- 1. LEER UNA CABECERA DE LA PETICION
--
-- PostgREST deja las cabeceras en `request.headers` durante la peticion. El
-- `true` de current_setting es "si no existe, devuelve null en vez de
-- reventar": en el SQL Editor no hay peticion HTTP y sin eso todo lo que use
-- esta funcion fallaria alli.
-- ############################################################################

create or replace function public.cm_cabecera(nombre text)
returns text
language sql
stable
as $$
  select nullif(trim(coalesce(
    current_setting('request.headers', true)::json ->> nombre, '')), '')
$$;

-- x-forwarded-for llega como "cliente, proxy1, proxy2": la primera es la de
-- verdad, el resto son los saltos intermedios.
create or replace function public.cm_ip()
returns text
language sql
stable
as $$
  select nullif(trim(split_part(coalesce(public.cm_cabecera('x-forwarded-for'), ''), ',', 1)), '')
$$;

-- Supabase esta detras de Cloudflare, que añade el pais en cf-ipcountry. Si
-- algun dia deja de venir, esto devuelve null y no rompe nada.
create or replace function public.cm_pais()
returns text
language sql
stable
as $$
  select public.cm_cabecera('cf-ipcountry')
$$;


-- ############################################################################
-- 2. QUIEN ENTRA Y DESDE DONDE
--
-- Se añaden a cm_sessions con DEFAULT, asi que se llenan solas en cada fila
-- nueva sin tocar una linea del navegador. Las filas viejas se quedan en null,
-- que es lo honesto: de aquellas no sabemos la IP.
-- ############################################################################

alter table public.cm_sessions
  add column if not exists ip   text default public.cm_ip(),
  add column if not exists pais text default public.cm_pais();

create index if not exists cm_sessions_ip_idx on public.cm_sessions (ip);


-- ############################################################################
-- 3. LOS COMENTARIOS
-- ############################################################################

create table if not exists public.cm_comments (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),

  session_id      uuid not null references public.cm_sessions(id) on delete cascade,
  match_client_id uuid,                 -- el resultado sobre el que comenta

  texto           text not null check (length(trim(texto)) between 1 and 2000),

  -- El perfume del que se hablaba, desnormalizado: un comentario tiene que
  -- entenderse solo, sin depender de que el match siga existiendo.
  top_sku         text,
  top_name        text,
  top_brand       text,

  -- Se llenan solas desde la peticion, igual que en las sesiones.
  ip              text default public.cm_ip(),
  pais            text default public.cm_pais(),
  user_agent      text default public.cm_cabecera('user-agent')
);

create index if not exists cm_comments_session_idx on public.cm_comments (session_id);
create index if not exists cm_comments_creado_idx  on public.cm_comments (created_at desc);
create index if not exists cm_comments_ip_idx      on public.cm_comments (ip);

-- La tabla queda CERRADA igual que las demas: se escribe por funcion.
alter table public.cm_comments enable row level security;
revoke all on public.cm_comments from anon, authenticated;


-- ############################################################################
-- 4. ESCRIBIR UN COMENTARIO
--
-- Por funcion SECURITY DEFINER y no por INSERT directo, por lo mismo que el
-- voto: la tabla no concede nada a la llave anon, que es publica y viaja en
-- el JavaScript. La funcion escribe y no devuelve ninguna fila, asi que no
-- hay forma de leer los comentarios de los demas.
--
-- La IP y el pais NO son parametros a proposito: se leen de la peticion aqui
-- dentro. Si fueran parametros, cualquiera mandaria la que quisiera y el dato
-- no valdria nada.
-- ############################################################################

create or replace function public.cm_comentar(
  p_session uuid,
  p_texto   text,
  p_match   uuid default null,
  p_sku     text default null,
  p_name    text default null,
  p_brand   text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_texto is null or length(trim(p_texto)) = 0 then
    return;                       -- un comentario vacio no es un error: no es nada
  end if;

  insert into public.cm_comments
    (session_id, match_client_id, texto, top_sku, top_name, top_brand,
     ip, pais, user_agent)
  values
    (p_session, p_match, left(trim(p_texto), 2000), p_sku, p_name, p_brand,
     public.cm_ip(), public.cm_pais(), public.cm_cabecera('user-agent'));
end;
$$;

revoke all on function public.cm_comentar(uuid, text, uuid, text, text, text)
  from public;
grant execute on function public.cm_comentar(uuid, text, uuid, text, text, text)
  to anon, authenticated;


-- ############################################################################
-- 5. VISTAS DEL PANEL
-- ############################################################################

-- 5.1 · Los comentarios, con quien los dejo y desde donde.
create or replace view public.cm_admin_comentarios as
select
  c.id,
  c.created_at,
  c.match_client_id   as match_id,
  s.tester            as persona,
  c.texto,
  c.top_name          as perfume,
  c.top_brand         as marca,
  c.ip,
  c.pais,
  s.device_type       as dispositivo,
  c.user_agent,
  v.stars             as estrellas
from public.cm_comments c
join public.cm_sessions s on s.id = c.session_id
left join public.cm_votes v on v.match_client_id = c.match_client_id
order by c.created_at desc;

-- 5.1b · La IP tambien en las vistas que ya existian.
--
--        Sin esto, la descarga cruzada del panel no puede poner de donde vino
--        cada match: la IP vive en cm_sessions y estas vistas ya hacen el join,
--        asi que solo faltaba arrastrar las dos columnas.
--
--        Se usa CREATE OR REPLACE y las columnas nuevas van AL FINAL: Postgres
--        deja añadir columnas a una vista existente, pero no reordenarlas ni
--        cambiarles el nombre. Metiendolas en medio, esto fallaria con "cannot
--        change name of view column".
create or replace view public.cm_admin_matches as
select
  m.id, m.created_at,
  s.tester        as persona,
  s.device_type   as dispositivo,
  m.trigger       as motivo,
  m.attempt_no    as intento,
  m.top_name      as perfume,
  m.top_brand     as marca,
  m.top_score     as afinidad,
  m.top_price     as precio,
  m.top_sku       as sku,
  m.alternatives  as alternativas,
  m.answers       as respuestas,
  m.person, m.occasion, m.climate, m.style,
  m.sillage, m.school, m.risk, m.concentration,
  round(m.quiz_ms / 1000.0, 1) as segundos,
  m.candidates_cache as evaluados,
  v.stars         as estrellas,
  v.comment       as comentario,
  v.created_at    as votado_en,
  s.ip,
  s.pais,
  m.client_id     as match_id    -- para cruzar con los comentarios
from public.cm_matches m
join public.cm_sessions s on s.id = m.session_id
left join public.cm_votes v on v.match_client_id = m.client_id
order by m.created_at desc;

-- 5.2 · De donde entran: una fila por IP.
create or replace view public.cm_admin_visitas as
select
  coalesce(s.ip, '(desconocida)')                      as ip,
  coalesce(s.pais, '—')                                as pais,
  count(*)                                             as pasadas,
  count(distinct s.tester) filter (where s.tester is not null) as personas,
  string_agg(distinct s.tester, ', ')                   as nombres,
  count(distinct s.device_type)                        as dispositivos,
  max(s.device_type)                                   as dispositivo,
  count(distinct c.id)                                 as comentarios,
  min(s.created_at)                                    as primera,
  max(s.created_at)                                    as ultima
from public.cm_sessions s
left join public.cm_comments c on c.session_id = s.id
group by 1, 2
order by ultima desc;


-- ############################################################################
-- 6. EL PANEL PUEDE PEDIR LAS VISTAS NUEVAS
--
-- La lista blanca pasa de ser una enumeracion a un patron. Sigue sin haber
-- inyeccion: el nombre se valida contra ^[a-z][a-z0-9_]*$ y ademas se pasa por
-- %I, que lo entrecomilla. Lo que se gana es que añadir una vista cm_admin_ ya
-- no obliga a tocar esta funcion — que es justo lo que habia que hacer ahora.
-- ############################################################################

create or replace function public.cm_admin(vista text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  quien text := coalesce(auth.jwt() ->> 'email', '');
  tabla text := 'cm_admin_' || vista;
  datos jsonb;
begin
  if quien is distinct from 'admin@cacheperfume.com' then
    raise exception 'no autorizado' using errcode = '42501';
  end if;

  if vista !~ '^[a-z][a-z0-9_]*$' then
    raise exception 'vista desconocida: %', vista using errcode = '22023';
  end if;

  -- Solo vistas, y solo las del panel: no vale apuntar a una tabla.
  if not exists (
    select 1 from pg_views
    where schemaname = 'public' and viewname = tabla
  ) then
    raise exception 'vista desconocida: %', vista using errcode = '22023';
  end if;

  execute format('select coalesce(jsonb_agg(t), ''[]''::jsonb) from public.%I t', tabla)
    into datos;

  return datos;
end;
$$;

revoke all on function public.cm_admin(text) from public, anon;
grant execute on function public.cm_admin(text) to authenticated;

notify pgrst, 'reload schema';


-- ============================================================================
-- COMPROBAR QUE QUEDO
--
--   select public.cm_ip(), public.cm_pais();
--     -> los dos null aqui: el SQL Editor no es una peticion HTTP. Es correcto.
--
--   select count(*) from public.cm_comments;
--     -> 0 al principio.
--
-- La prueba de verdad es dejar un comentario en la pagina y mirar el panel.
--
--
-- PARA BORRAR IPs VIEJAS cuando se decida cuanto se guardan (ejemplo: 90 dias)
--
--   update public.cm_sessions set ip = null, pais = null
--    where created_at < now() - interval '90 days';
--   update public.cm_comments set ip = null
--    where created_at < now() - interval '90 days';
-- ============================================================================


-- ############################################################################
-- 13_los_cuatro.sql
-- ############################################################################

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


-- ############################################################################
-- 14_en_vivo.sql
-- ############################################################################

-- ============================================================================
-- CACHE MATCH · el admin en vivo de la tienda (tótems)
--
-- CORRER ENTERO en el SQL Editor del proyecto rlutyrmhinpshuevjkqp, despues
-- de 00_proyecto_nuevo.sql. Es idempotente.
--
--
-- PARA QUE
--
-- En la tienda el Match esta en tótems, afuera. Adentro, quien atiende tiene
-- el admin abierto en una tablet o un celular y ve en vivo quien esta
-- haciendo el Match en cada tótem, en que pregunta va y que perfume le salio,
-- con un aviso cuando alguien empieza y cuando le sale su resultado.
--
-- Nada de esto es un dato nuevo: cada respuesta, cada pregunta y cada
-- resultado ya se escriben al instante en cm_events, cm_sessions y
-- cm_matches. Lo que faltaba es poder ESCUCHARLOS en vivo (Supabase Realtime)
-- y saber de que tótem viene cada sesion.
--
--
-- LA SEGURIDAD, QUE ES LO DELICADO
--
-- Supabase Realtime solo entrega a cada quien las filas que su RLS le deja
-- leer. Hasta ahora nadie podia leer estas tablas (se leen por cm_admin()),
-- asi que el admin en vivo no recibiria nada.
--
-- Se abre la LECTURA solo a la cuenta del admin: una politica de SELECT que
-- compara el correo, la misma regla que cm_admin(). El privilegio de tabla
-- se concede a `authenticated`, pero la RLS decide las filas: cualquier otra
-- cuenta (si alguien llegara a registrarse) lee cero. La llave anon sigue sin
-- poder leer nada.
-- ============================================================================


-- ############################################################################
-- 1. DE QUE TÓTEM VIENE CADA SESION
--
-- Lo manda track.js cuando la pagina se abre con ?totem=entrada (y lo
-- recuerda). Las sesiones de la web lo dejan en null.
-- ############################################################################

alter table public.cm_sessions
  add column if not exists totem text;

create index if not exists cm_sessions_totem_idx
  on public.cm_sessions (totem, created_at desc)
  where totem is not null;


-- ############################################################################
-- 2. SOLO EL ADMIN PUEDE LEER (y por tanto escuchar en vivo)
-- ############################################################################

drop policy if exists cm_sessions_admin_lee on public.cm_sessions;
drop policy if exists cm_events_admin_lee   on public.cm_events;
drop policy if exists cm_matches_admin_lee  on public.cm_matches;

create policy cm_sessions_admin_lee on public.cm_sessions
  for select to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@cacheperfume.com');
create policy cm_events_admin_lee on public.cm_events
  for select to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@cacheperfume.com');
create policy cm_matches_admin_lee on public.cm_matches
  for select to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@cacheperfume.com');

-- El privilegio deja pasar la consulta; la politica de arriba decide QUE
-- filas: las de nadie, salvo para el admin.
grant select on public.cm_sessions, public.cm_events, public.cm_matches
  to authenticated;


-- ############################################################################
-- 3. QUE SUPABASE REALTIME MIRE ESTAS TABLAS
--
-- `alter publication ... add table` falla si la tabla ya esta dentro, asi
-- que se añade solo la que falte.
-- ############################################################################

do $$
declare t text;
begin
  foreach t in array array['cm_sessions', 'cm_events', 'cm_matches'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;


-- ############################################################################
-- 4. QUIEN ESTA AHORA: lo que pinta el admin al abrirse
--
-- Despues de abrirse, lo nuevo le llega por Realtime; esto es la foto de
-- arranque. Las pasadas de las ultimas 12 horas, una fila cada una, con su
-- ultimo movimiento, la pregunta en que va y, si termino, su perfume.
--
-- Se lee por cm_admin('envivo'), como todas las del panel.
-- ############################################################################

create or replace view public.cm_admin_envivo as
with eventos as (
  select * from public.cm_events
  where created_at > now() - interval '12 hours'
),
ultimo as (
  select distinct on (session_id)
         session_id, created_at as ultimo, event_type, step, question_key
  from eventos
  order by session_id, created_at desc, seq desc nulls last
),
pregunta as (
  select distinct on (session_id)
         session_id, step, question_key
  from eventos
  where event_type = 'question_view'
  order by session_id, created_at desc, seq desc nulls last
),
resultado as (
  select distinct on (session_id)
         session_id, created_at as resultado_en, top_sku, top_name, top_brand,
         top_score, alternatives
  from public.cm_matches
  where created_at > now() - interval '12 hours' and trigger = 'initial'
  order by session_id, created_at desc
)
select
  s.id                as session_id,
  s.created_at,
  s.tester            as persona,
  s.totem,
  s.device_type       as dispositivo,
  u.ultimo,
  u.event_type        as ultimo_evento,
  p.step              as paso,
  p.question_key      as pregunta,
  r.resultado_en,
  r.top_sku           as sku,
  r.top_name          as perfume,
  r.top_brand         as marca,
  r.top_score         as afinidad,
  r.alternatives      as alternativas
from public.cm_sessions s
join ultimo u          on u.session_id = s.id
left join pregunta p   on p.session_id = s.id
left join resultado r  on r.session_id = s.id
order by u.ultimo desc;

-- Nadie la lee directo: va por cm_admin(), que comprueba el correo.
revoke all on public.cm_admin_envivo from anon, authenticated;

notify pgrst, 'reload schema';


-- ============================================================================
-- COMPROBAR
--
--   select tablename from pg_publication_tables
--    where pubname = 'supabase_realtime' order by 1;
--     -> cm_events, cm_matches, cm_sessions
--
--   select policyname from pg_policies where policyname like '%admin_lee';
--     -> las tres
-- ============================================================================
