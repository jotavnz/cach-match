-- ============================================================================
-- CACHE MATCH · quien atiende a quien (admin en vivo)
--
-- CORRER ENTERO en el SQL Editor del proyecto rlutyrmhinpshuevjkqp, despues
-- de 14_en_vivo.sql. Es idempotente.
--
--
-- PARA QUE
--
-- En la tienda hay varias vendedoras mirando el admin en vivo, cada una en su
-- tablet o su celular. Cuando a alguien le sale su perfume en el tótem, todas
-- lo ven a la vez y no sabian si otra ya habia ido. Ahora cada resultado
-- tiene un estado que comparten todas:
--
--   espera       nadie ha ido todavia (lo que vale si no hay fila)
--   atendiendo   una vendedora ya esta con esa persona (su nombre en vendedora)
--   atendido     ya se atendio
--
-- Todas entran con la misma cuenta del admin, asi que el nombre de quien
-- atiende viaja con el estado.
--
-- Lo usa la pestaña «Match en vivo» del Cache Hub (app/match-panel.tsx del
-- repo cache-hub), que reemplaza al admin en vivo de la tienda; el hub entra
-- con la cuenta del admin y pone como nombre el usuario del hub.
--
--
-- SEGURIDAD
--
-- La misma regla que las demas tablas del admin en vivo: solo la cuenta del
-- admin lee y escribe, por correo. La llave anon no puede nada.
-- ============================================================================


-- ############################################################################
-- 1. LA TABLA: una fila por sesion, la ultima palabra
-- ############################################################################

create table if not exists public.cm_atencion (
  session_id   uuid primary key references public.cm_sessions (id) on delete cascade,
  estado       text not null default 'espera'
               check (estado in ('espera', 'atendiendo', 'atendido')),
  vendedora    text check (char_length(vendedora) <= 40),
  actualizado  timestamptz not null default now()
);

alter table public.cm_atencion enable row level security;


-- ############################################################################
-- 2. SOLO EL ADMIN
-- ############################################################################

drop policy if exists cm_atencion_admin_lee     on public.cm_atencion;
drop policy if exists cm_atencion_admin_crea    on public.cm_atencion;
drop policy if exists cm_atencion_admin_cambia  on public.cm_atencion;

create policy cm_atencion_admin_lee on public.cm_atencion
  for select to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@cacheperfume.com');
create policy cm_atencion_admin_crea on public.cm_atencion
  for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'admin@cacheperfume.com');
create policy cm_atencion_admin_cambia on public.cm_atencion
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@cacheperfume.com')
  with check ((auth.jwt() ->> 'email') = 'admin@cacheperfume.com');

revoke all on public.cm_atencion from anon;
grant select, insert, update on public.cm_atencion to authenticated;


-- ############################################################################
-- 3. EN VIVO: que el cambio de una tablet llegue a las demas
-- ############################################################################

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'cm_atencion'
  ) then
    alter publication supabase_realtime add table public.cm_atencion;
  end if;
end $$;


-- ############################################################################
-- 4. LA FOTO DE ARRANQUE, CON SU ESTADO
--
-- La misma vista de 14_en_vivo.sql con tres columnas mas AL FINAL (Postgres
-- solo deja añadir columnas a una vista por el final).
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
  r.alternatives      as alternativas,
  a.estado            as atencion,
  a.vendedora         as atiende,
  a.actualizado       as atencion_en
from public.cm_sessions s
join ultimo u          on u.session_id = s.id
left join pregunta p   on p.session_id = s.id
left join resultado r  on r.session_id = s.id
left join public.cm_atencion a on a.session_id = s.id
order by u.ultimo desc;

revoke all on public.cm_admin_envivo from anon, authenticated;

notify pgrst, 'reload schema';


-- ============================================================================
-- COMPROBAR
--
--   select tablename from pg_publication_tables
--    where pubname = 'supabase_realtime' order by 1;
--     -> ahora tambien cm_atencion
--
--   select policyname from pg_policies where tablename = 'cm_atencion';
--     -> las tres
-- ============================================================================
