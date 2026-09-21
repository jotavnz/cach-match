-- ============================================================================
-- CACHE MATCH · el voto se rechaza: "new row violates row-level security"
--
-- CORRER ESTE ARCHIVO COMPLETO en el SQL Editor del proyecto
-- jxdisdkaduzpzqtcpgiv. Es idempotente: se puede repetir sin romper nada.
--
--
-- QUE PASA
--
-- Cada estrella que alguien toca sale del navegador y vuelve con un 401:
--
--   {"code":"42501","message":"new row violates row-level security policy
--     for table \"cm_votes\""}
--
-- Comprobado el 21/09/2026 contra la API de produccion, mandando un voto con
-- un session_id inexistente: si la RLS dejara pasar, el error seria de clave
-- foranea (409) y no de politica (401). O sea que ninguna estrella se ha
-- guardado nunca, y por eso el panel no muestra satisfaccion.
--
-- La tabla y los permisos SI estan: `select` sobre cm_votes con la llave anon
-- devuelve 200 con cero filas, que es exactamente lo que tiene que hacer. Lo
-- unico que falta es la politica de INSERT. Ya se creaba en 03 y se volvia a
-- crear en 05; en la base no esta, asi que aquella corrida no llego o algo la
-- deshizo despues.
-- ============================================================================


-- ----------------------------------------------------------------- 1. ver --
-- Antes de tocar, dejar por escrito como estaba. Si aqui NO sale ninguna fila
-- con cmd = 'INSERT', esta confirmado el diagnostico de arriba.
select polname as politica,
       case polcmd when 'r' then 'SELECT' when 'a' then 'INSERT'
                   when 'w' then 'UPDATE' when 'd' then 'DELETE'
                   else 'ALL' end as cmd,
       polroles::regrole[]::text[] as roles
from pg_policy
where polrelid = 'public.cm_votes'::regclass
order by 2;


-- -------------------------------------------------------------- 2. curar --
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
-- para esa forma aunque no devuelva ninguna fila. El GRANT deja pasar la
-- sentencia; la RLS decide que filas se ven, y como no hay ninguna politica de
-- SELECT, leer con la llave anon sigue devolviendo cero filas.
grant select, insert, update on public.cm_votes to anon, authenticated;


-- ------------------------------------------------------------ 3. revisar --
-- Tienen que salir DOS filas: INSERT y UPDATE, las dos con {anon,authenticated}.
select polname as politica,
       case polcmd when 'r' then 'SELECT' when 'a' then 'INSERT'
                   when 'w' then 'UPDATE' when 'd' then 'DELETE'
                   else 'ALL' end as cmd,
       polroles::regrole[]::text[] as roles
from pg_policy
where polrelid = 'public.cm_votes'::regclass
order by 2;
