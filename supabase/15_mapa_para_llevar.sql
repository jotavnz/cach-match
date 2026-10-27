-- ============================================================================
-- CACHE MATCH · el mapa para llevar (el QR del tótem)
--
-- CORRER ENTERO en el SQL Editor del proyecto rlutyrmhinpshuevjkqp, despues
-- de 14_en_vivo.sql. Es idempotente.
--
--
-- PARA QUE
--
-- En el tótem, el plano de la tienda (mapa.js) trae un QR. El cliente lo
-- escanea y se lleva el plano en el celular, con su perfume y su vitrina,
-- mientras camina hacia ella. El enlace dura 15 minutos: pasado eso la pagina
-- dice que vencio y que vuelva a hacer el Match.
--
-- La caducidad es de verdad, no un numero en la URL que se pueda cambiar: el
-- enlace solo lleva un token, y lo que muestra vive aqui con su hora de
-- vencimiento. Y de paso queda medido cuantos se llevan el mapa y cuantos lo
-- abren (aperturas, primera_vez).
--
--
-- LA SEGURIDAD
--
-- Igual que los votos y los comentarios: la llave anon es publica (viaja en
-- el JavaScript), asi que la tabla no le concede NADA. Se crea y se abre por
-- dos funciones SECURITY DEFINER que solo hacen eso:
--
--   cm_mapa_crear(...)  -> el token nuevo, que vence en 15 min
--   cm_mapa_abrir(tok)  -> lo de ese token si no ha vencido; si no, {vencido}
--
-- Leer la lista entera solo puede la cuenta del admin, como en 14_en_vivo.sql.
-- ============================================================================


-- ############################################################################
-- 1. LA TABLA
-- ############################################################################

create table if not exists public.cm_mapas (
  token        text primary key,
  created_at   timestamptz not null default now(),
  vence_en     timestamptz not null,
  -- sin referencia a cm_sessions: con ?notrack=1 la sesion no se escribe y
  -- el mapa tiene que salir igual
  session_id   uuid,
  totem        text,
  vitrina      text not null,
  sku          text,
  perfume      text,
  marca        text,
  agotado      boolean not null default false,
  -- lo que se mide: si lo abrieron y cuantas veces
  primera_vez  timestamptz,
  aperturas    int not null default 0
);

create index if not exists cm_mapas_created_idx on public.cm_mapas (created_at desc);

alter table public.cm_mapas enable row level security;
revoke all on public.cm_mapas from anon, authenticated;

drop policy if exists cm_mapas_admin_lee on public.cm_mapas;
create policy cm_mapas_admin_lee on public.cm_mapas
  for select to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@cacheperfume.com');
grant select on public.cm_mapas to authenticated;


-- ############################################################################
-- 2. CREAR: lo llama el tótem al abrir el plano
--
-- El token son 16 cifras hexadecimales al azar (64 bits): corto para que el
-- QR salga grande y facil de leer, e imposible de adivinar en 15 minutos.
-- Los textos se recortan: la llave es publica y cualquiera puede llamar esto.
-- ############################################################################

create or replace function public.cm_mapa_crear(
  p_session uuid, p_totem text, p_vitrina text,
  p_sku text, p_perfume text, p_marca text, p_agotado boolean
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
  v_token := left(replace(gen_random_uuid()::text, '-', ''), 16);
  insert into public.cm_mapas (token, vence_en, session_id, totem, vitrina, sku, perfume, marca, agotado)
  values (v_token, now() + interval '15 minutes', p_session, left(p_totem, 40), trim(p_vitrina),
          left(p_sku, 80), left(p_perfume, 160), left(p_marca, 120), coalesce(p_agotado, false));
  return v_token;
end
$func$;

revoke all on function public.cm_mapa_crear(uuid, text, text, text, text, text, boolean) from public;
grant execute on function public.cm_mapa_crear(uuid, text, text, text, text, text, boolean)
  to anon, authenticated;


-- ############################################################################
-- 3. ABRIR: lo llama la pagina del celular
--
-- Vigente: devuelve lo que hay que pintar y cuenta la apertura. Vencido o
-- inexistente: {"vencido": true}, sin decir cual de las dos (a quien prueba
-- tokens al azar no le sirve saberlo).
-- ############################################################################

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
    'agotado', agotado, 'vence_en', vence_en,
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
--   select public.cm_mapa_crear(null, 'prueba', '3', null, 'Prueba', 'Caché', false);
--     -> un token de 16 cifras
--   select public.cm_mapa_abrir('<ese token>');
--     -> {"vitrina" : "3", ...}
--   select public.cm_mapa_abrir('no-existe');
--     -> {"vencido" : true}
--   delete from public.cm_mapas where totem = 'prueba';
--
-- CUANTOS SE LLEVAN EL MAPA (por dia):
--
--   select date_trunc('day', created_at) as dia,
--          count(*)                      as qr_mostrados,
--          count(primera_vez)            as abiertos_en_el_celular
--     from public.cm_mapas group by 1 order by 1 desc;
-- ============================================================================
