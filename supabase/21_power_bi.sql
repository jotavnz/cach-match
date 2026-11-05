-- ============================================================================
-- CACHE MATCH · tablas para Power BI y su cuenta de solo lectura
--
-- CORRER ENTERO en el SQL Editor del proyecto rlutyrmhinpshuevjkqp, despues
-- de 20_atencion.sql. Es idempotente: se puede correr otra vez.
--
-- Despues, UNA VEZ y aparte, ponerle contraseña a la cuenta (no va aqui para
-- que no quede escrita en el repo):
--
--   alter role powerbi with login password 'una-contraseña-larga';
--
--
-- PARA QUE
--
-- Power BI lee directo de la base y se actualiza solo. No lee las tablas
-- crudas del Match: lee cinco vistas del esquema `bi`, ya cruzadas y en
-- palabras, las mismas que trae el Excel de la Telemetria:
--
--   bi.resultados   un renglon por resultado (match) que se enseño
--   bi.pasadas      un renglon por persona que abrio el Match
--   bi.comentarios  lo que escribio la gente sobre su resultado
--   bi.mapas        los QR del mapa para llevar (tótems)
--   bi.diario       personas por dia, por origen y por tótem
--
-- Cada vista dice si la fila vino de un tótem o de la web (`origen`). Las
-- fechas van en la hora de la tienda (America/New_York). Las respuestas
-- salen con las palabras que vio la persona (bi.opciones, sacadas de
-- assets/js/questions.js: si cambian las preguntas, se actualiza aqui).
--
--
-- SEGURIDAD
--
-- La cuenta `powerbi` solo puede leer el esquema `bi`: no ve las tablas del
-- Match (public), no escribe nada y no tiene direcciones IP. Las vistas son
-- del dueño de la base, asi que leen las tablas crudas sin abrirselas a
-- Power BI. Si la contraseña se filtra, lo peor es que alguien lea estos
-- numeros; se cambia con el mismo `alter role` de arriba.
-- ============================================================================

create schema if not exists bi;

-- ############################################################################
-- 1. LAS PALABRAS DE CADA RESPUESTA
-- ############################################################################

create table if not exists bi.preguntas (
  numero  int primary key,
  clave   text not null unique,
  pregunta text not null
);

create table if not exists bi.opciones (
  clave  text not null,
  valor  text not null,
  texto  text not null,
  primary key (clave, valor)
);

insert into bi.preguntas (numero, clave, pregunta) values
  (1, 'person', 'Para quién'),
  (2, 'occasion', 'Momento'),
  (3, 'climate', 'Clima'),
  (4, 'style', 'El olor'),
  (5, 'sillage', 'Presencia'),
  (6, 'school', 'De dónde viene'),
  (7, 'risk', 'La elección'),
  (8, 'avoid', 'Lo que no')
on conflict (numero) do update set clave = excluded.clave, pregunta = excluded.pregunta;

insert into bi.opciones (clave, valor, texto) values
  ('person', 'men', 'Hombre'),
  ('person', 'women', 'Mujer'),
  ('person', 'unisex', 'Unisex'),
  ('occasion', 'casual', 'Para el día a día'),
  ('occasion', 'date', 'Para una cita'),
  ('occasion', 'party', 'Para salir de noche'),
  ('climate', 'heat', 'Calor'),
  ('climate', 'warm', 'Ni frío ni calor'),
  ('climate', 'cool', 'Frío'),
  ('style', 'fresh', 'Fresco y limpio'),
  ('style', 'sweet', 'Dulce'),
  ('style', 'floral', 'Floral'),
  ('style', 'woody', 'A madera'),
  ('style', 'citrus', 'Cítrico'),
  ('sillage', 'light', 'Ligero, para refrescarte'),
  ('sillage', 'close', 'De cerca, pero que aguante'),
  ('sillage', 'statement', 'Que deje estela'),
  ('school', 'arabic', 'Árabe'),
  ('school', 'designer', 'De diseñador'),
  ('school', 'none', 'No tengo preferencia'),
  ('risk', 'safe', 'A lo seguro'),
  ('risk', 'strong', 'Que llame la atención'),
  -- respuestas viejas de «La elección», cuando era una escala
  ('risk', '0', 'A lo seguro'),
  ('risk', '1', 'Que llame la atención'),
  ('risk', '2', 'Que llame la atención'),
  ('avoid', 'no-dulce', 'Lo muy dulce'),
  ('avoid', 'no-flores', 'Las flores'),
  ('avoid', 'no-frutal', 'Lo frutal'),
  ('avoid', 'no-especias', 'Las especias'),
  ('avoid', 'no-talco', 'El talco'),
  ('avoid', 'no-oscuro', 'Oud, cuero o humo')
on conflict (clave, valor) do update set texto = excluded.texto;

-- La respuesta de una pregunta en palabras. Una sola opcion o varias (las de
-- «Lo que no» vienen en lista, y salen separadas por coma). Un valor sin
-- palabras conocidas sale tal cual.
create or replace function bi.respuesta(p_clave text, p_valor jsonb)
returns text
language sql
stable
set search_path = bi, pg_catalog
as $$
  select case
    when p_valor is null or p_valor = 'null'::jsonb then null
    when jsonb_typeof(p_valor) = 'array' then (
      select nullif(string_agg(coalesce(o.texto, e.v), ', ' order by e.n), '')
        from jsonb_array_elements_text(p_valor) with ordinality as e(v, n)
        left join bi.opciones o on o.clave = p_clave and o.valor = e.v)
    else coalesce(
      (select o.texto from bi.opciones o where o.clave = p_clave and o.valor = p_valor #>> '{}'),
      p_valor #>> '{}')
  end
$$;

-- ############################################################################
-- 2. LAS VISTAS
-- ############################################################################

-- Las de antes se borran primero: `create or replace view` no deja cambiar
-- ni quitar columnas, y estas solo guardan la forma, no datos.
drop view if exists bi.diario;
drop view if exists bi.mapas;
drop view if exists bi.comentarios;
drop view if exists bi.resultados;
drop view if exists bi.pasadas;

create view bi.pasadas as
with ev as (
  select session_id,
         bool_or(event_type = 'quiz_start')                         as empezo,
         bool_or(event_type = 'mapa')                               as abrio_mapa,
         max(step) filter (where event_type = 'question_view')      as paso
    from public.cm_events
   group by session_id
),
ultima as (
  select distinct on (session_id) session_id, question_key
    from public.cm_events
   where event_type = 'question_view' and question_key is not null
   order by session_id, step desc nulls last, seq desc nulls last, created_at desc
),
primero as (
  select distinct on (session_id) session_id, top_name, top_brand, top_sku, quiz_ms
    from public.cm_matches
   where trigger = 'initial'
   order by session_id, created_at
),
qr as (
  select session_id,
         bool_or(primera_vez is not null) as escaneo,
         bool_or(clics_ficha > 0)         as compro
    from public.cm_mapas
   group by session_id
)
select
  s.id                                                        as pasada_id,
  (s.created_at at time zone 'America/New_York')              as fecha_hora,
  (s.created_at at time zone 'America/New_York')::date        as fecha,
  case when s.totem is not null then 'Tótem' else 'Web' end   as origen,
  s.totem                                                     as totem,
  nullif(trim(s.tester), '')                                  as persona,
  case when p.session_id is not null then 'Terminó'
       when coalesce(ev.empezo, false) then 'Lo dejó a medias'
       else 'No empezó' end                                   as estado,
  coalesce(ev.empezo, false)                                  as empezo,
  p.session_id is not null                                    as termino,
  ev.paso                                                     as llego_hasta_pregunta,
  q.pregunta                                                  as ultima_pregunta,
  p.top_name                                                  as perfume,
  p.top_brand                                                 as marca,
  p.top_sku                                                   as sku,
  round(p.quiz_ms / 1000.0, 1)                                as segundos,
  coalesce(ev.abrio_mapa, false)                              as abrio_mapa,
  coalesce(qr.escaneo, false)                                 as se_llevo_mapa,
  coalesce(qr.compro, false)                                  as toco_comprar,
  s.device_type                                               as dispositivo
from public.cm_sessions s
left join ev      on ev.session_id = s.id
left join ultima u on u.session_id = s.id
left join bi.preguntas q on q.clave = u.question_key
left join primero p on p.session_id = s.id
left join qr      on qr.session_id = s.id;

create view bi.resultados as
select
  m.id                                                        as resultado_id,
  m.session_id                                                as pasada_id,
  (m.created_at at time zone 'America/New_York')              as fecha_hora,
  (m.created_at at time zone 'America/New_York')::date        as fecha,
  case when s.totem is not null then 'Tótem' else 'Web' end   as origen,
  s.totem                                                     as totem,
  nullif(trim(s.tester), '')                                  as persona,
  case m.trigger when 'initial' then 'Primer resultado'
                 when 'edit' then 'Cambió una respuesta'
                 when 'promote' then 'Eligió otra de las opciones'
                 when 'shared_link' then 'Abrió un link compartido'
                 else m.trigger end                           as como_llego,
  m.trigger = 'initial'                                       as es_primer_resultado,
  m.attempt_no                                                as intento,
  m.top_name                                                  as perfume,
  m.top_brand                                                 as marca,
  m.top_sku                                                   as sku,
  m.top_score                                                 as afinidad,
  m.top_price                                                 as precio_usd,
  v.stars                                                     as estrellas,
  (select string_agg(coalesce(a ->> 'name', a ->> 'sku')
                     || coalesce(' (' || (a ->> 'brand') || ')', ''), ' · ' order by n)
     from jsonb_array_elements(case when jsonb_typeof(m.alternatives) = 'array' then m.alternatives else '[]'::jsonb end)
          with ordinality as x(a, n))                         as otras_opciones,
  round(m.quiz_ms / 1000.0, 1)                                as segundos,
  m.candidates_cache                                          as perfumes_evaluados,
  bi.respuesta('person',   m.answers -> 'person')             as para_quien,
  bi.respuesta('occasion', m.answers -> 'occasion')           as momento,
  bi.respuesta('climate',  m.answers -> 'climate')            as clima,
  bi.respuesta('style',    m.answers -> 'style')              as olor,
  bi.respuesta('sillage',  m.answers -> 'sillage')            as presencia,
  bi.respuesta('school',   m.answers -> 'school')             as de_donde_viene,
  bi.respuesta('risk',     m.answers -> 'risk')               as eleccion,
  bi.respuesta('avoid',    m.answers -> 'avoid')              as lo_que_no
from public.cm_matches m
join public.cm_sessions s on s.id = m.session_id
left join public.cm_votes v on v.match_client_id = m.client_id;

create view bi.comentarios as
select
  c.id                                                        as comentario_id,
  c.session_id                                                as pasada_id,
  m.id                                                        as resultado_id,
  (c.created_at at time zone 'America/New_York')              as fecha_hora,
  (c.created_at at time zone 'America/New_York')::date        as fecha,
  case when s.totem is not null then 'Tótem' else 'Web' end   as origen,
  s.totem                                                     as totem,
  nullif(trim(s.tester), '')                                  as persona,
  c.top_name                                                  as perfume,
  c.top_brand                                                 as marca,
  c.top_sku                                                   as sku,
  v.stars                                                     as estrellas,
  c.texto                                                     as comentario
from public.cm_comments c
left join public.cm_sessions s on s.id = c.session_id
left join public.cm_matches m on m.client_id = c.match_client_id
left join public.cm_votes v on v.match_client_id = c.match_client_id;

create view bi.mapas as
select
  q.session_id                                                as pasada_id,
  (q.created_at at time zone 'America/New_York')              as fecha_hora,
  (q.created_at at time zone 'America/New_York')::date        as fecha,
  q.totem                                                     as totem,
  q.vitrina                                                   as vitrina,
  q.perfume                                                   as perfume,
  q.marca                                                     as marca,
  q.sku                                                       as sku,
  q.agotado                                                   as estaba_agotado,
  q.primera_vez is not null                                   as se_escaneo,
  (q.primera_vez at time zone 'America/New_York')             as escaneado_en,
  q.aperturas                                                 as veces_abierto,
  q.clics_ficha                                               as toques_comprar,
  q.clics_ficha > 0                                           as toco_comprar
from public.cm_mapas q;

create view bi.diario as
select
  fecha,
  origen,
  coalesce(totem, 'Web')                                      as totem,
  count(*) filter (where empezo)                              as empezaron,
  count(*) filter (where termino)                             as terminaron,
  count(*) filter (where estado = 'Lo dejó a medias')         as lo_dejaron_a_medias,
  count(*) filter (where abrio_mapa)                          as abrieron_mapa,
  count(*) filter (where se_llevo_mapa)                       as se_llevaron_mapa,
  count(*) filter (where toco_comprar)                        as tocaron_comprar
from bi.pasadas
group by fecha, origen, coalesce(totem, 'Web');

-- Las vistas no se abren a la API del Match (anon / authenticated): solo a
-- la cuenta de Power BI.
revoke all on all tables in schema bi from public, anon, authenticated;
revoke all on schema bi from public, anon, authenticated;
revoke all on function bi.respuesta(text, jsonb) from public, anon, authenticated;

-- ############################################################################
-- 3. LA CUENTA DE POWER BI
-- ############################################################################

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'powerbi') then
    create role powerbi with nologin noinherit;
  end if;
end $$;

-- Ni crear cosas ni quedarse conectada para siempre, y pocas conexiones a la vez.
alter role powerbi with nocreatedb nocreaterole noinherit connection limit 5;
alter role powerbi set statement_timeout = '60s';
alter role powerbi set default_transaction_read_only = on;
alter role powerbi set search_path = bi;

grant usage on schema bi to powerbi;
grant select on all tables in schema bi to powerbi;
grant execute on function bi.respuesta(text, jsonb) to powerbi;

-- Lo del Match no: ni el esquema public ni sus tablas.
revoke all on schema public from powerbi;
revoke all on all tables in schema public from powerbi;
