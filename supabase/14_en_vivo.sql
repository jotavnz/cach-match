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
