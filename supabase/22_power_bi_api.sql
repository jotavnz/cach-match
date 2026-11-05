-- ============================================================================
-- CACHE MATCH · las tablas de Power BI por la API, con clave
--
-- CORRER ENTERO en el SQL Editor del proyecto rlutyrmhinpshuevjkqp, despues
-- de 21_power_bi.sql. Es idempotente.
--
-- Despues, UNA VEZ y aparte, registrar la huella de la clave (la clave no se
-- guarda en ningun lado de la base, solo su sha256):
--
--   insert into bi_privado.claves (huella, nombre)
--   values ('<sha256 de la clave en hexadecimal>', 'Power BI');
--
--
-- PARA QUE
--
-- Power BI en la nube (y en Teams) no confia en el certificado de Supabase
-- para conectarse directo a PostgreSQL: pediria un gateway. La API si tiene
-- un certificado normal, asi que por aqui se actualiza sola, sin gateway.
--
-- Cada vista de 21_power_bi.sql tiene su funcion en la API, que devuelve la
-- tabla entera como un arreglo JSON (una sola respuesta: el tope de 1.000
-- filas de la API no aplica a un valor suelto):
--
--   GET https://rlutyrmhinpshuevjkqp.supabase.co/rest/v1/rpc/bi_resultados?clave=…
--   (y bi_pasadas, bi_comentarios, bi_mapas, bi_diario)
--
-- con la llave publica del proyecto en la cabecera `apikey`, la misma que
-- viaja en el tótem.
--
--
-- SEGURIDAD
--
-- Sin una clave registrada en bi_privado.claves, las funciones contestan
-- error y no devuelven nada. Solo leen: no hay ninguna que escriba. La llave
-- publica sola no alcanza, porque la clave no esta en el código del Match.
-- Para cortar el acceso, se borra la fila de la clave; para cambiarla, se
-- registra otra y se borra la vieja.
--
-- OJO: la API corre como el rol `anon`, que en Supabase tiene un limite de 3
-- segundos por consulta. Con el volumen de hoy sobra; si un dia la tabla de
-- pasadas tarda mas, hay que guardarla ya calculada (vista materializada).
-- ============================================================================

create schema if not exists bi_privado;
revoke all on schema bi_privado from public, anon, authenticated;

create table if not exists bi_privado.claves (
  huella  text primary key check (huella ~ '^[0-9a-f]{64}$'),
  nombre  text not null,
  creada  timestamptz not null default now()
);
revoke all on bi_privado.claves from public, anon, authenticated;

-- ¿Es una clave registrada? Compara huellas, nunca la clave.
create or replace function bi_privado.clave_ok(p_clave text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from bi_privado.claves
     where huella = encode(sha256(convert_to(coalesce(p_clave, ''), 'UTF8')), 'hex'))
$$;
revoke all on function bi_privado.clave_ok(text) from public, anon, authenticated;

-- ############################################################################
-- Una funcion por tabla. Van en `public` porque es el esquema que la API ya
-- publica; leen de `bi` con los permisos de su dueño.
-- ############################################################################

create or replace function public.bi_resultados(clave text)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not bi_privado.clave_ok(clave) then
    raise exception 'Clave de Power BI incorrecta.' using errcode = '28000';
  end if;
  return (select coalesce(json_agg(r order by r.fecha_hora, r.resultado_id), '[]'::json) from bi.resultados r);
end $$;

create or replace function public.bi_pasadas(clave text)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not bi_privado.clave_ok(clave) then
    raise exception 'Clave de Power BI incorrecta.' using errcode = '28000';
  end if;
  return (select coalesce(json_agg(r order by r.fecha_hora), '[]'::json) from bi.pasadas r);
end $$;

create or replace function public.bi_comentarios(clave text)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not bi_privado.clave_ok(clave) then
    raise exception 'Clave de Power BI incorrecta.' using errcode = '28000';
  end if;
  return (select coalesce(json_agg(r order by r.fecha_hora), '[]'::json) from bi.comentarios r);
end $$;

create or replace function public.bi_mapas(clave text)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not bi_privado.clave_ok(clave) then
    raise exception 'Clave de Power BI incorrecta.' using errcode = '28000';
  end if;
  return (select coalesce(json_agg(r order by r.fecha_hora), '[]'::json) from bi.mapas r);
end $$;

create or replace function public.bi_diario(clave text)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not bi_privado.clave_ok(clave) then
    raise exception 'Clave de Power BI incorrecta.' using errcode = '28000';
  end if;
  return (select coalesce(json_agg(r order by r.fecha, r.origen, r.totem), '[]'::json) from bi.diario r);
end $$;

revoke all on function public.bi_resultados(text)  from public;
revoke all on function public.bi_pasadas(text)     from public;
revoke all on function public.bi_comentarios(text) from public;
revoke all on function public.bi_mapas(text)       from public;
revoke all on function public.bi_diario(text)      from public;
grant execute on function public.bi_resultados(text)  to anon, authenticated;
grant execute on function public.bi_pasadas(text)     to anon, authenticated;
grant execute on function public.bi_comentarios(text) to anon, authenticated;
grant execute on function public.bi_mapas(text)       to anon, authenticated;
grant execute on function public.bi_diario(text)      to anon, authenticated;

notify pgrst, 'reload schema';
