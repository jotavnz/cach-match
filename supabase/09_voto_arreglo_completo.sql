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
