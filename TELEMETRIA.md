# Telemetría de pruebas

Todo lo que hace quien prueba el test queda registrado en Supabase: la opción
que elige en cada pregunta, los "?" que abre, cuándo retrocede y el resultado
que se le muestra. Sirve para sacar la media de selección y para ver dónde se
traba la gente.

Pensado para probar en **un solo equipo**, pasando el teclado de uno a otro.

| Pieza | Dónde |
|---|---|
| El módulo que registra | `assets/js/track.js` |
| Los enganches | `assets/js/ui.js` (`trackEvent` / `trackMatch`) |
| El esquema | `supabase/01_schema.sql` |
| Las consultas | `supabase/02_consultas.sql` |
| El lanzador | `Abrir Cache Match.bat` |

## Puesta en marcha

**Una sola vez** — pegar `supabase/01_schema.sql` completo en el SQL Editor del
proyecto y darle Run. Crea 3 tablas, las políticas y 10 vistas de análisis. El
editor corre el archivo entero como una transacción: si algo falla no queda
nada creado y hay que volver a pegarlo. Es idempotente.

**Cada persona que pasa** — doble click en `Abrir Cache Match.bat`. Pregunta el
nombre, levanta el servidor local y abre el test en el navegador.

Cuando terminan, para dejarlo listo para el siguiente:

- **"Hacer otro match"** dentro del test — sesión nueva, mismo nombre.
- **Volver a correr el `.bat`** — sesión nueva y nombre nuevo.

> Una sesión = una pasada por el test, no una pestaña. Diez personas seguidas
> son diez filas en `cm_sessions`, no una.

Hace falta el servidor porque `index.html` usa módulos ES, que bajo `file://`
los bloquea CORS. El `.bat` lo levanta solo. (El `cache-match.html` que genera
`scripts/build-standalone.py` sí funciona con doble click, pero regenerarlo
necesita Python.)

## Parámetros de URL

| Parámetro | Para qué |
|---|---|
| `?t=nombre` | Etiqueta quién prueba. Queda en la columna `tester`. |
| `?debug=1` | Contador de registros abajo a la izquierda + log en consola. |
| `?notrack=1` | Apaga el registro. Para demos en vivo. |

Se combinan con `&`. Con `?debug=1` el contador dice
`● 24 registros · pasada 3 · maria`; si sale un `!` algo no está llegando.

## Qué se guarda

**`cm_sessions`** — una fila por pasada: quién probó, navegador, pantalla, hora.

**`cm_events`** — el grano fino, con el orden y los segundos entre un clic y el
siguiente:

| Evento | Cuándo |
|---|---|
| `hero_view` / `quiz_start` | Carga la página / le da a Empezar |
| `question_view` | Se le muestra una pregunta |
| `answer` | Elige una opción — con la posición del botón, si cambió de idea y cuál era la anterior |
| `hint_open` | Abre el "?" de una opción |
| `skip` / `back` | Se salta una pregunta / retrocede |
| `promote` | Sube una alternativa al primer puesto — con la posición de la que subió |
| `edit_answer` | Toca una respuesta del breadcrumb para cambiarla |
| `share` | Genera la tarjeta para compartir |
| `reset` | Hace otro match |
| `sin_resultados` | El perfil no devolvió nada |
| `abrir_enlace_compartido` | Entra por un `#/m/…` en vez de hacer el test |

**`cm_matches`** — una fila por cada resultado mostrado: las 8 respuestas, el
titular con marca, precio y afinidad, las alternativas que vio al lado, cuántos
perfumes se evaluaron y cuánto tardó en contestar. La columna `trigger` dice
por qué se pintó:

| `trigger` | Significa |
|---|---|
| `initial` | Terminó el test |
| `promote` | Subió una alternativa al primer puesto |
| `edit` | Cambió una respuesta desde el resultado |
| `shared_link` | Entró por un enlace compartido |

El repintado de cuando Fragrantica carga tarde **no** se registra: es la misma
pantalla completándose, no otro intento. Va como `renderResult(…, {track:false})`.

Las respuestas se copian además a columnas sueltas (`person`, `occasion`,
`climate`, …) con columnas generadas, para no escribir `answers->>'person'` en
cada consulta.

## Mirar los resultados

En el SQL Editor. Todo está en `supabase/02_consultas.sql`; las tres centrales:

```sql
select * from cm_v_respuestas;   -- la media de selección por pregunta
select * from cm_v_combos;       -- las combinaciones completas más repetidas
select * from cm_v_top_perfumes; -- qué perfumes recomienda más el motor
```

`cm_v_confianza` da el porcentaje de veces que alguien corrige al motor subiendo
una alternativa: es la métrica más útil para calibrar los pesos del ranking.

Para borrar datos de prueba antes de una sesión real:
`truncate cm_sessions cascade;` (events y matches caen con ella).

## Seguridad

`track.js` lleva la llave `anon`, pública por diseño. Con el esquema aplicado
esa llave **sólo puede insertar**: no puede leer, editar ni borrar. Los datos se
leen únicamente desde el SQL Editor o con la `service_role`, que no está en el
código.

Si el repositorio se hace público, cualquiera podría escribir filas basura en
las tablas (no leerlas). Para las pruebas de oficina no importa; si algún día
esto va a producción abierta, conviene meter las escrituras detrás de una Edge
Function con rate limiting.

## Si algo falla

F12 en el navegador; los mensajes empiezan con `[track]`.

| Mensaje | Qué pasa |
|---|---|
| `Could not find the table` | Falta correr `supabase/01_schema.sql` |
| `401` / `permission denied` | No se aplicó la parte de políticas del esquema |
| `Failed to fetch` | Sin internet, o el proyecto de Supabase está pausado |

Los fallos de red nunca rompen el test: si Supabase no responde, el flujo sigue
igual y sólo se pierde ese registro.
