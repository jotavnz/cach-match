-- ============================================================================
-- CACHE MATCH · consultas para el SQL Editor
-- Correr una a la vez (seleccionar el bloque y Ctrl+Enter).
-- ============================================================================


-- ############################################################################
-- A. LO PRIMERO QUE HAY QUE MIRAR
-- ############################################################################

-- A.1 · Esta entrando data?
select
  (select count(*) from cm_sessions) as sesiones,
  (select count(*) from cm_events)   as eventos,
  (select count(*) from cm_matches)  as intentos_de_match,
  (select max(created_at) from cm_events) as ultimo_registro;

-- A.2 · La media de seleccion. ESTA es la pregunta que hiciste:
--       que opcion toma la gente en cada una de las 8 preguntas.
select * from cm_v_respuestas;

-- A.3 · Lo mismo en horizontal, para leerlo de un vistazo.
select dimension,
       string_agg(opcion || ' ' || pct || '%', '  |  ' order by veces desc) as reparto
from cm_v_respuestas
group by dimension
order by dimension;


-- ############################################################################
-- B. COMPORTAMIENTO
-- ############################################################################

-- B.1 · Donde se cae la gente (embudo por pregunta).
select * from cm_v_embudo;

-- B.2 · Cuanto tarda cada pregunta. Si una se dispara, no se entiende.
select * from cm_v_tiempos;

-- B.3 · Los "?" que mas abren: las opciones que no quedan claras solas.
select * from cm_v_hints;

-- B.4 · Respuestas que cambiaron de opinion (clics vs. respuesta final).
select dimension, opcion, etiqueta, clics, fueron_cambio, seg_promedio
from cm_v_clics_opcion
where fueron_cambio > 0
order by fueron_cambio desc;

-- B.5 · Le creen al #1?
select * from cm_v_confianza;


-- ############################################################################
-- C. CATALOGO
-- ############################################################################

-- C.1 · Los perfumes que mas salen de titular (solo inventario Cache).
select * from cm_v_top_perfumes where universo = 'cache' limit 30;

-- C.2 · Lo que el perfil pide y NO tenemos: la lista de compras.
select * from cm_v_top_perfumes where universo = 'frag' limit 30;

-- C.3 · Cuando el usuario corrige el titular, a que perfume se va.
select m.forced_sku, m.top_brand as marca, m.top_name as se_fue_a, count(*) as veces
from cm_matches m
where m.trigger = 'promote'
group by 1,2,3
order by veces desc;

-- C.4 · Concentracion del motor: cuanto del total se lleva el perfume top.
--       Si un solo perfume gana el 40% de las veces, el motor esta sesgado.
with t as (select count(*)::numeric n from cm_matches where trigger='initial')
select marca, perfume, veces_titular,
       round(100.0*veces_titular/(select n from t),1) as pct_del_total
from cm_v_top_perfumes
where universo='cache'
order by veces_titular desc
limit 15;


-- ############################################################################
-- D. PERFILES
-- ############################################################################

-- D.1 · Combinaciones completas mas repetidas.
select * from cm_v_combos limit 25;

-- D.2 · Cruce de dos dimensiones (cambiar los nombres de columna a gusto).
select occasion as momento, climate as clima, count(*) as veces
from cm_matches where trigger='initial'
group by 1,2 order by veces desc;

-- D.3 · Que recomienda el motor para cada perfil de "para quien".
select person as para_quien, top_brand as marca, top_name as perfume, count(*) as veces
from cm_matches
where trigger='initial' and universe='cache'
group by 1,2,3
order by para_quien, veces desc;

-- D.4 · Cuantas preguntas contestan de verdad (cuantas se saltan).
select answered_count as respuestas_dadas, count(*) as sesiones
from cm_matches where trigger='initial'
group by 1 order by 1 desc;


-- ############################################################################
-- E. QUIEN PROBO (la etiqueta ?t=nombre de la URL)
-- ############################################################################

-- E.1 · Resumen por sesion.
select * from cm_v_sesiones limit 50;

-- E.2 · Resumen por persona.
select coalesce(tester,'(sin etiqueta)') as quien,
       count(*) as sesiones,
       round(avg(respuestas),1) as respuestas_promedio,
       round(avg(seg_en_el_quiz),0) as segundos_promedio,
       sum(intentos_match) as intentos,
       sum(clics_cta) as clics_en_cta
from cm_v_sesiones
group by 1 order by sesiones desc;

-- E.3 · La pelicula completa de una sesion, evento por evento.
--       Pegar el id de una sesion sacado de E.1.
select seq, event_type, step, question_key, option_value, option_label,
       round(ms_since_prev/1000.0,1) as seg, payload
from cm_events
where session_id = '00000000-0000-0000-0000-000000000000'   -- <-- cambiar
order by seq;


-- ############################################################################
-- F. MANTENIMIENTO
-- ############################################################################

-- F.1 · Borrar las pruebas de hoy y empezar limpio (ojo: no hay vuelta atras).
-- delete from cm_sessions where created_at > current_date;

-- F.2 · Borrar TODO lo registrado (events y matches caen en cascada).
-- truncate cm_sessions cascade;

-- F.3 · Sacar todo a CSV: correr la consulta y usar "Download CSV" del editor.
select s.tester, s.created_at, m.attempt_no, m.trigger, m.universe,
       m.person, m.occasion, m.climate, m.style, m.sillage, m.school, m.risk, m.concentration,
       m.top_brand, m.top_name, m.top_score, m.top_price, m.quiz_ms/1000 as segundos
from cm_matches m
join cm_sessions s on s.id = m.session_id
order by s.created_at desc, m.attempt_no;
