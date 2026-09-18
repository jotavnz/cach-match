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
