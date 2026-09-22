-- ============================================================================
-- CACHE MATCH · el voto se rechaza: "new row violates row-level security"
--
-- YA SE CORRIO, el 21/09/2026, y arreglo lo suyo (faltaba la politica de
-- INSERT). NO hace falta volver a correrlo. El arreglo bueno del voto es
-- supabase/11_votar_por_funcion.sql.
-- Es idempotente: se puede repetir sin romper nada.
--
--
-- QUE PASABA
--
-- Cada estrella salia del navegador y volvia con un 401:
--
--   {"code":"42501","message":"new row violates row-level security policy
--     for table \"cm_votes\""}
--
-- Faltaba la politica de INSERT sobre cm_votes. Se creaba en 03 y se volvia a
-- crear en 05; en la base no estaba.
--
--
-- LO QUE ESTE ARCHIVO **NO** ARREGLO, Y NO HACIA FALTA QUE ARREGLARA
--
-- Despues de correrlo, el INSERT pelado pasa —responde 409 de clave foranea,
-- que es llegar hasta el final— pero el UPSERT seguia dando 401. Medido
-- contra produccion, las cuatro combinaciones con el mismo cuerpo:
--
--   INSERT pelado .......................... 409  (RLS OK)
--   INSERT + merge-duplicates .............. 401
--   on_conflict + ignore-duplicates ........ 401   <- hasta el DO NOTHING
--   on_conflict + merge-duplicates ......... 401
--   PATCH a ciegas ......................... 204  (RLS OK)
--
-- O sea: con RLS activa y SIN politica de SELECT, PostgREST responde 401 a
-- CUALQUIER `on_conflict`. El comentario de mas abajo dice que el GRANT basta
-- para el upsert; eso es lo unico de este archivo que resulto ser falso.
--
-- La salida NO es darle la politica de SELECT que le falta: la llave anon es
-- publica y esta a la vista en track.js, asi que eso abriria la tabla de votos
-- a cualquiera. La salida es no usar upsert. Desde el commit que acompaña a
-- esta nota, track.js hace INSERT y, si el indice unico devuelve 23505,
-- UPDATE por match_client_id. Mismo resultado —un voto por match— sin abrir
-- nada y sin mas SQL que correr.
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

-- El GRANT de SELECT no abre la tabla: el privilegio deja pasar la sentencia y
-- la RLS decide que filas se ven, y como no hay ninguna politica de SELECT,
-- leer con la llave anon devuelve cero filas. Comprobado.
--
-- Lo que SI resulto falso es que con esto bastara para el upsert: no basta.
-- Ver la cabecera. El GRANT se queda porque no sobra y no abre nada.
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
