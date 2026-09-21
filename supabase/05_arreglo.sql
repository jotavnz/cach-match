-- ============================================================================
-- CACHE MATCH · arreglo: el voto no se guarda y el panel no entra
--
-- ESTE ES EL UNICO ARCHIVO QUE HAY QUE CORRER AHORA.
-- Pegar COMPLETO en el SQL Editor y darle Run. Es idempotente: se puede
-- repetir sin romper nada.
--
-- Da por hecho que 01_schema.sql y 03_votos_y_admin.sql ya se corrieron: las
-- tablas y las nueve vistas cm_admin_ existen. Esto arregla lo que quedo mal
-- de aquellas corridas y añade la funcion que faltaba.
--
--
-- QUE ESTABA PASANDO, LAS DOS COSAS
--
-- 1) El voto respondia "new row violates row-level security policy". La tabla
--    cm_votes tiene RLS activa pero se quedo sin la politica que permite
--    insertar, asi que la base rechazaba cada estrella. Se vuelve a crear.
--
-- 2) El panel entraba con la contrasena y despues todo daba 403 "permission
--    denied for table cm_sessions". El permiso sobre la vista estaba dado; el
--    que faltaba era sobre la TABLA de debajo, porque las vistas se ejecutan
--    con los permisos de quien consulta y no con los de su dueno.
--
--    Abrir esas tablas habria arreglado el sintoma y dejado algo peor: este
--    proyecto tiene el registro publico ABIERTO. La llave anon esta a la vista
--    dentro de admin.js, asi que cualquiera puede crearse una cuenta, llegar
--    como `authenticated` y leer lo mismo que el admin.
--
--    Por eso el panel pasa a leer por una funcion que comprueba QUIEN
--    pregunta, no solo que haya iniciado sesion.
-- ============================================================================


-- ############################################################################
-- 1. QUE EL VOTO SE PUEDA GUARDAR
-- ############################################################################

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
-- para esa forma aunque no devuelva ninguna fila.
--
-- El privilegio y la RLS son dos capas: el GRANT deja pasar la sentencia, la
-- RLS decide que filas se ven. Como no hay ninguna politica de SELECT, leer
-- con la llave anon sigue devolviendo cero filas. Esta comprobado.
grant select, insert, update on public.cm_votes to anon, authenticated;


-- ############################################################################
-- 2. QUE EL PANEL PUEDA LEER
-- ############################################################################

create or replace function public.cm_admin(vista text)
returns jsonb
language plpgsql
security definer
-- search_path fijo: sin esto, quien llame puede anteponer un esquema suyo y
-- hacer que la funcion lea sus tablas en vez de las nuestras.
set search_path = public, pg_temp
as $$
declare
  -- Lista blanca. El nombre entra por parametro y acaba en SQL dinamico, asi
  -- que se compara contra esto ANTES de construir nada.
  permitidas text[] := array[
    'resumen', 'embudo', 'personas', 'perfumes',
    'respuestas', 'flojos', 'matches', 'sesiones', 'abandono'
  ];
  quien text := coalesce(auth.jwt() ->> 'email', '');
  datos jsonb;
begin
  if quien is distinct from 'admin@cacheperfume.com' then
    raise exception 'no autorizado' using errcode = '42501';
  end if;

  if not (vista = any (permitidas)) then
    raise exception 'vista desconocida: %', vista using errcode = '22023';
  end if;

  execute format(
    'select coalesce(jsonb_agg(t), ''[]''::jsonb) from public.%I t',
    'cm_admin_' || vista
  ) into datos;

  return datos;
end;
$$;

-- Dos puertas: hay que haber iniciado sesion (grant) Y ser la cuenta del
-- panel (la comprobacion del correo, por dentro).
revoke all on function public.cm_admin(text) from public, anon;
grant execute on function public.cm_admin(text) to authenticated;


-- ############################################################################
-- 3. CERRAR LA PUERTA VIEJA
--
-- Ya nadie lee las vistas directamente. Si alguien se registra, que no le
-- quede ni eso.
-- ############################################################################

revoke all on
  public.cm_admin_resumen, public.cm_admin_personas, public.cm_admin_matches,
  public.cm_admin_perfumes, public.cm_admin_respuestas,
  public.cm_admin_flojos, public.cm_admin_embudo,
  public.cm_admin_sesiones, public.cm_admin_abandono
  from anon, authenticated;

notify pgrst, 'reload schema';


-- ============================================================================
-- COMPROBAR QUE QUEDO
--
-- a) Las dos politicas del voto, tienen que salir las dos filas:
--      select policyname, cmd from pg_policies
--      where tablename = 'cm_votes';
--
-- b) La funcion existe:
--      select proname from pg_proc where proname = 'cm_admin';
--
-- c) Esto DEBE fallar con "no autorizado", y ese fallo es la prueba de que el
--    guardia funciona: el SQL Editor corre como postgres, sin sesion de Auth,
--    asi que no hay correo que comprobar.
--      select public.cm_admin('resumen');
--
-- La comprobacion de verdad son las dos de la pagina:
--   · entrar a /admin con la contrasena y ver datos
--   · hacer un match y tocar las estrellas
-- ============================================================================
