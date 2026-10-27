-- ============================================================================
-- CACHE MATCH · el mapa para llevar, con los perfumes
--
-- CORRER ENTERO en el SQL Editor del proyecto rlutyrmhinpshuevjkqp, despues
-- de 15_mapa_para_llevar.sql. Es idempotente.
--
--
-- PARA QUE
--
-- La pagina del celular del QR enseñaba la vitrina y el plano, pero no el
-- perfume (ni su foto, ni el enlace para comprarlo en cacheperfumes.com) ni
-- las otras opciones del match. Todo eso lo manda ahora el tótem al crear el
-- enlace, en `datos`:
--
--   { "imagen": "...", "url": "...",
--     "otras": [ { "sku", "nombre", "marca", "imagen", "url", "vitrina",
--                  "agotado" }, ... ] }
--
-- cm_mapa_crear gana un parametro (p_datos) y cm_mapa_abrir lo devuelve. La
-- version vieja de cm_mapa_crear se borra: con las dos, PostgREST no sabria
-- cual llamar.
-- ============================================================================


alter table public.cm_mapas
  add column if not exists datos jsonb;


drop function if exists public.cm_mapa_crear(uuid, text, text, text, text, text, boolean);

create or replace function public.cm_mapa_crear(
  p_session uuid, p_totem text, p_vitrina text,
  p_sku text, p_perfume text, p_marca text, p_agotado boolean,
  p_datos jsonb default null
)
returns text
language plpgsql
security definer
set search_path = public
as $func$
declare
  v_token text;
begin
  if p_vitrina is null or length(trim(p_vitrina)) = 0 or length(p_vitrina) > 40 then
    raise exception 'vitrina no valida';
  end if;
  -- la llave es publica: nada de objetos gigantes ni de otra forma
  if p_datos is not null and (jsonb_typeof(p_datos) <> 'object' or length(p_datos::text) > 8000) then
    raise exception 'datos no validos';
  end if;
  v_token := left(replace(gen_random_uuid()::text, '-', ''), 16);
  insert into public.cm_mapas (token, vence_en, session_id, totem, vitrina, sku, perfume, marca, agotado, datos)
  values (v_token, now() + interval '15 minutes', p_session, left(p_totem, 40), trim(p_vitrina),
          left(p_sku, 80), left(p_perfume, 160), left(p_marca, 120), coalesce(p_agotado, false), p_datos);
  return v_token;
end
$func$;

revoke all on function public.cm_mapa_crear(uuid, text, text, text, text, text, boolean, jsonb) from public;
grant execute on function public.cm_mapa_crear(uuid, text, text, text, text, text, boolean, jsonb)
  to anon, authenticated;


create or replace function public.cm_mapa_abrir(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $func$
declare
  r json;
begin
  update public.cm_mapas
     set aperturas = aperturas + 1,
         primera_vez = coalesce(primera_vez, now())
   where token = p_token and vence_en > now()
  returning json_build_object(
    'vitrina', vitrina, 'sku', sku, 'perfume', perfume, 'marca', marca,
    'agotado', agotado, 'vence_en', vence_en, 'datos', datos,
    -- la hora de aqui: la cuenta atras del celular no depende de su reloj
    'ahora', now()
  ) into r;
  return coalesce(r, json_build_object('vencido', true));
end
$func$;

revoke all on function public.cm_mapa_abrir(text) from public;
grant execute on function public.cm_mapa_abrir(text) to anon, authenticated;

notify pgrst, 'reload schema';


-- ============================================================================
-- COMPROBAR
--
--   select public.cm_mapa_crear(null, 'prueba', '3', null, 'Prueba', 'Caché', false,
--                               '{"url": "https://www.cacheperfumes.com", "otras": []}');
--   select public.cm_mapa_abrir('<ese token>');   -> trae "datos"
--   delete from public.cm_mapas where totem = 'prueba';
-- ============================================================================
