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
-- CACHE MATCH · solo la politica de UPDATE, sin nada mas alrededor
--
-- El 09 hace cuatro cosas y el SQL Editor de Supabase corre el script como UNA
-- transaccion: si falla cualquier sentencia, se deshace TODO — incluida la
-- politica. Por eso puede parecer que se corrio y no haber quedado nada.
--
-- Esto son tres lineas que no pueden fallar por separado, y una comprobacion.
-- Pegar ENTERO, sin nada seleccionado, y darle Run.
-- ============================================================================

drop policy if exists cm_votes_update on public.cm_votes;

create policy cm_votes_update on public.cm_votes
  for update to anon, authenticated using (true) with check (true);

grant update on public.cm_votes to anon, authenticated;


-- --------------------------------------------------------- comprobacion --
-- Mandame ESTAS DOS FILAS tal cual salgan.
select
  (select count(*) from public.cm_votes)                              as votos,
  (select count(*) from public.cm_votes where match_client_id is null) as votos_sin_match,
  (select string_agg(
     case p.polcmd when 'a' then 'INSERT' when 'w' then 'UPDATE'
                   when 'r' then 'SELECT' when 'd' then 'DELETE' else 'ALL' end
     || ' (' || coalesce((select string_agg(r.rolname, '+' order by r.rolname)
                          from pg_roles r where r.oid = any(p.polroles)), 'PUBLIC') || ')',
     ' · ' order by p.polcmd)
   from pg_policy p
   where p.polrelid = 'public.cm_votes'::regclass)                    as politicas,
  (select relrowsecurity from pg_class
    where oid = 'public.cm_votes'::regclass)                          as rls_activa,
  (select relforcerowsecurity from pg_class
    where oid = 'public.cm_votes'::regclass)                          as rls_forzada;
