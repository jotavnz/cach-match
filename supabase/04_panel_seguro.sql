-- ============================================================================
-- CACHE MATCH · el panel lee por funcion, no por vistas sueltas
--
-- Pegar COMPLETO en el SQL Editor y darle Run. Requiere 01 y 03 aplicados.
-- Es idempotente.
--
--
-- QUE ESTABA PASANDO
--
-- El panel entraba bien (la contrasena daba token) y despues todas las vistas
-- respondian 403 "permission denied for table cm_sessions". El permiso sobre
-- la vista estaba dado; el que faltaba era sobre la TABLA de debajo.
--
-- Eso pasa cuando la vista se ejecuta con los permisos de quien consulta y no
-- con los de su dueno. Entonces leer cm_admin_personas exige tambien poder
-- leer cm_sessions, cm_matches y cm_votes, que estan cerradas a proposito: son
-- justo las que no queremos abrir.
--
-- La salida obvia seria abrir esas tablas a `authenticated`. No sirve, y aqui
-- esta la segunda mitad del problema: en este proyecto el registro publico
-- esta ABIERTO. Cualquiera que abra el panel tiene la llave anon a la vista en
-- el codigo, y con ella puede crearse una cuenta. Seria `authenticated` como
-- el admin, y leeria exactamente lo mismo.
--
--
-- COMO SE ARREGLA
--
-- Una sola funcion SECURITY DEFINER. Se ejecuta con los permisos de su dueno
-- (postgres), asi que ve las tablas sin que haya que abrirlas a nadie; y antes
-- de devolver nada comprueba QUIEN pregunta, no solo que haya iniciado sesion.
--
-- Traducido: aunque alguien se registre, no lee una fila. El unico que lee es
-- la cuenta del panel.
-- ============================================================================


-- ############################################################################
-- 1. LA FUNCION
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


-- ############################################################################
-- 2. QUIEN PUEDE LLAMARLA
--
-- Solo `authenticated`, y aun asi la funcion comprueba el correo por dentro.
-- Son dos puertas: hay que haber iniciado sesion Y ser la cuenta del panel.
-- ############################################################################

revoke all on function public.cm_admin(text) from public, anon;
grant execute on function public.cm_admin(text) to authenticated;


-- ############################################################################
-- 3. CERRAR LA PUERTA VIEJA
--
-- Ya nadie lee las vistas directamente: se leen a traves de la funcion. Si
-- alguien se registra, que no le quede ni eso.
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
--   select public.cm_admin('resumen');
--
-- Desde el SQL Editor esto DEBE fallar con "no autorizado", y esa es
-- justamente la prueba de que el guardia funciona: el editor corre como
-- postgres, sin sesion de Auth, asi que no hay correo que comprobar. La
-- comprobacion de verdad es entrar al panel con la contrasena.
-- ============================================================================
