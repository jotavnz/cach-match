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
