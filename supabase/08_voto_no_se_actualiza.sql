-- ############################################################################
-- NO CORRER ESTE ARCHIVO. Se queda como registro de un camino equivocado.
--
-- Lo que hace —crear la politica de UPDATE— NO arregla el voto. Se comprobo
-- con la politica ya puesta: el UPDATE seguia tocando cero filas. El que
-- bloquea es que no hay politica de SELECT, y un `UPDATE ... WHERE` necesita
-- leer para filtrar.
--
-- EL QUE HAY QUE CORRER ES supabase/11_votar_por_funcion.sql
-- ############################################################################


-- ============================================================================
-- CACHE MATCH · cambiar un voto no cambia nada
--
-- CORRER ESTE ARCHIVO COMPLETO en el SQL Editor del proyecto
-- jxdisdkaduzpzqtcpgiv. Es idempotente.
--
--
-- QUE PASA
--
-- Alguien vota 5, lo cambia a 3, la pantalla dice "Votación guardada" y en el
-- panel sigue el 5. No falla nada y no se guarda nada.
--
-- Falta la politica de UPDATE sobre cm_votes. Y esto NO da error: con RLS
-- activa, si una sentencia no tiene ninguna politica que la permita, Postgres
-- no se queja — simplemente no encuentra ninguna fila que tocar. El UPDATE
-- responde 204 igual que si hubiera funcionado.
--
-- Medido contra la API de produccion el 22/09/2026, pidiendo la cuenta exacta
-- de filas afectadas:
--
--   PATCH con un filtro que coincide con TODOS los votos  ->  204, total 0
--   INSERT                                                ->  409 clave
--                                                             foranea, o sea
--                                                             que la RLS pasa
--
-- Insertar se puede y actualizar no. Por eso el primer voto de cada perfume si
-- llega al panel y los cambios posteriores no.
--
-- La politica ya se creaba en 03, en 05 y en 06. En la base no esta, asi que
-- alguna de esas corridas no llego entera.
-- ============================================================================


-- ----------------------------------------------------------------- 1. ver --
-- Si aqui NO sale una fila con cmd = 'UPDATE', esta confirmado.
select p.polname as politica,
       case p.polcmd when 'r' then 'SELECT' when 'a' then 'INSERT'
                     when 'w' then 'UPDATE' when 'd' then 'DELETE'
                     else 'ALL' end as cmd,
       (select string_agg(r.rolname, ', ' order by r.rolname)
          from pg_roles r where r.oid = any(p.polroles)) as roles
from pg_policy p
where p.polrelid = 'public.cm_votes'::regclass
order by 2;


-- -------------------------------------------------------------- 2. curar --
drop policy if exists cm_votes_update on public.cm_votes;

create policy cm_votes_update on public.cm_votes
  for update to anon, authenticated using (true) with check (true);

-- El privilegio va aparte de la politica: hacen falta los dos. El GRANT deja
-- pasar la sentencia y la politica decide que filas ve.
grant update on public.cm_votes to anon, authenticated;


-- ------------------------------------------------------------ 3. revisar --
-- Tienen que salir INSERT y UPDATE, las dos con {anon,authenticated}.
select p.polname as politica,
       case p.polcmd when 'r' then 'SELECT' when 'a' then 'INSERT'
                     when 'w' then 'UPDATE' when 'd' then 'DELETE'
                     else 'ALL' end as cmd,
       (select string_agg(r.rolname, ', ' order by r.rolname)
          from pg_roles r where r.oid = any(p.polroles)) as roles
from pg_policy p
where p.polrelid = 'public.cm_votes'::regclass
order by 2;

-- Y que el privilegio este dado.
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'cm_votes'
  and grantee in ('anon', 'authenticated')
order by grantee, privilege_type;
