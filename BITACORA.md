# Bitácora — 18 de septiembre de 2026

Dónde está el proyecto, qué cambió y qué queda pendiente. Escrito para quien
se incorpore o vuelva después de unos días.

---

## 1. Cómo levantarlo

`index.html` usa módulos ES, así que **bajo `file://` no arranca**: el navegador
los bloquea por CORS. Hace falta un servidor local.

- **macOS** — doble click en `Abrir Cache Match.command`
- **Windows** — doble click en `Abrir Cache Match.bat`

Los dos preguntan quién está probando, levantan el servidor y abren el test con
ese nombre en la URL, que es lo que luego aparece en la telemetría.

> Ojo con los servidores zombis. Si aparece una versión vieja de la interfaz,
> casi siempre es otro `http.server` levantado en otra carpeta ocupando el
> puerto. Matarlo antes de dar por buena cualquier prueba.

---

## 2. El motor: lo que cambió y por qué

Antes de esta tanda el cumplimiento era **21%** — o sea, solo uno de cada cinco
perfiles recibía un perfume que honrara todas sus respuestas. Ahora es **29%**,
y los fallos que quedan son de catálogo, no de código.

Todo lo de abajo salió de ejecutar el motor sobre el banco exhaustivo de 4.860
perfiles y, en paralelo, sobre los 7.541 de `data/fragrantica.json` para ver
cómo se comporta al escalar.

### El orden lo decide cuántas respuestas cumple

Antes ordenaba solo por encaje, que mezcla dos cosas distintas: cuántas
respuestas cumple y cuán específicamente las reclama. El resultado era que un
perfume que fallaba una respuesta se ponía por delante de otro que no fallaba
ninguna. **Pasaba en el 17% de los perfiles; ahora es 0%.**

### La puntuación dice algo

Era un ratio comprimido en la banda 61-97: nunca bajaba de 73 y la mediana era
87. Un perfume que fallaba dos de tres cosas salía con un 84% igual de
convincente que uno perfecto. Ahora el grueso del número son las respuestas que
cumple de verdad y el encaje fino mueve los últimos quince puntos. **Ya baja a
49% y uno de cada cinco resultados sale por debajo de 80.**

> Esto es un cambio visible. Los porcentajes bajos van a aparecer, y después de
> meses viendo 80-90 se leen como un fallo. No lo son.

### El resultado dice lo que NO cumple

Existía ese aviso, pero vivía en el reverso detrás de «¿Por qué este?», así que
nadie lo veía. Ahora va en la cara de delante y nombra **la opción que la
persona tocó**, no la dimensión interna:

> **Pediste de diseñador, que se note mucho y floral.** Este no cumple esas,
> pero es lo más cercano que tenemos.

### La escuela filtra, no puntúa

Es una elección categórica que se verifica de un vistazo, igual que el género.
Como dimensión blanda fallaba el 10% de las veces. Ahora filtra, con repliegue
si dejara menos de 12 candidatos. **Cinco de las seis combinaciones de
escuela×género están al 100%.** La sexta, `unisex + diseñador`, al 0%: no hay
ni un perfume unisex de diseñador en el catálogo.

### Los unisex entran en las búsquedas de hombre y de mujer

Un unisex sirve a cualquiera por definición. Excluirlos dejaba **40 perfumes de
111** al pedir «mujer», y con tan pocos candidatos dos personas con respuestas
distintas acababan en el mismo perfume.

### Reparto de crédito por la raíz

Dividir por el número de valores premiaba tanto la especificidad que, con un
catálogo grande, acababa premiando la ficha incompleta. Medido sobre 7.541: un
perfume con un solo acorde registrado ganaba 22 veces más a menudo. **Este era
el arreglo que había que hacer antes de crecer el catálogo.** También hay un
mínimo de dos acordes para competir.

### Reglas muertas, fuera

Seis bonos de combinación; cuatro apuntaban a respuestas que dejaron de existir
al fusionar las preguntas (`office`, `daily`, `gourmand`, el concentrado `max`).
Reparados cambiaban el ganador en el **0%** de los perfiles, así que se
borraron.

---

## 3. Las preguntas: qué se reescribió

Todo esto salió de una ronda de pruebas con clientes reales.

| antes | ahora | por qué |
|---|---|---|
| A flores | **Floral** | lo pidieron en las pruebas |
| De marca conocida | **De diseñador** | idem |
| Ni idea | *(eliminada)* | idem |
| Me da igual | **No tengo preferencia** | sonaba brusco |
| ¿Cuánto quieres que te dure? | **¿Ligero o con cuerpo?** | ver abajo |

**La de duración era una pregunta trampa.** Nadie contesta «quiero que se me
vaya rápido», así que todo el mundo marcaba «todo el día» y los 47 perfumes
ligeros del catálogo no salían nunca. Fui a ver qué significa `light` de verdad:
se calcula contando notas de fondo contra notas volátiles, o sea que quiere
decir **más fresco y menos denso**, no «peor». Ahora la pregunta es sobre cuánto
pesa, y el ligero se presenta por lo que gana —se puede repetir sin que se
acumule— y no por lo que pierde.

**Y se quitaron las generalizaciones sobre escuelas.** El texto decía que los
árabes son más dulces y fuertes y los de diseñador más discretos. Medido sobre
el propio catálogo: **el 68% de los árabes no son de presencia fuerte**, el 44%
son frescos, y en amaderados los dos grupos están iguales (43% y 46%). Lo único
que separa de verdad es el cuerpo, 75% frente a 35%. El texto dice eso ahora.

---

## 4. La pantalla de resultado

El orden de bloques es: **tarjeta → los dos botones → alternativas → lo que no
tenemos → migas**, con un aviso fijo al pie que invita a bajar.

- **La imagen central se arma, no se compone.** Componer una foto por producto
  —el frasco entre peras— no escala a miles de referencias. Ahora se junta la
  foto plana del frasco, que ya tenemos de los 111, con las fotos de sus notas,
  que se reutilizan en decenas de productos.
- **Las imágenes de nota son marcadores generados**, no fotos. Están en
  `assets/img/notas/` y se declaran en `notas.js`. Hay que sustituirlas por las
  de verdad con el mismo nombre de archivo, **400×450 JPEG**.
  - Medido: **32 imágenes de acorde** dan 3 piezas a todos los perfumes;
    **+20 de nota** llevan al 99% con 4 piezas. Para un catálogo de miles harían
    falta unas 300, pero los acordes siempre están detrás.
  - La cadena de respaldo es **nota → acorde → color**, así que se pueden subir
    de una en una sin que la pantalla se rompa.
- **Las burbujas salen de los datos del perfume**, no son frases fijas. Regla
  que no se rompe: no se presume de nada que el perfume no traiga en sus datos.
- **Cristal en las burbujas**: el frasco se ve por detrás. Contraste medido,
  9,13:1 sobre la foto y 5,1:1 en el peor caso posible.
- **Valoración de 5 estrellas** que registra la nota como evento `rating`.
- **Segunda capa** (`faltantes()`): los 7.541 de Fragrantica, para «lo que pide
  tu perfil y no tenemos».

---

## 5. Estado de los datos

- **122 productos**: 111 perfumes y 11 sets. El motor usa solo los 111.
- **Un perfume sin foto**: Flavia Ampario.
- `stock: 1` en los 122. Es una bandera de «está en el inventario», **no una
  cantidad**. Si se vende el último, este archivo no se entera.
- **Cero perfumes unisex de diseñador.** Es el hueco que hace fallar una de las
  seis combinaciones.
- Sin arreglar: los dos sets de Armaf tienen acordes idénticos copiados; el
  mismo término convive con y sin tilde (`citrico`/`cítrico`), corregido al
  pintar y no en los datos; `elegante` e `intenso` figuran como acordes sin ser
  familias olfativas.

### Para añadir una imagen propia de producto

Guardarla como `assets/img/<part>.png` y correr `python3 scripts/build-catalog.py`.
Manda el archivo: lo que esté en esa carpeta gana sobre la foto de Shopify.
Acepta `.png`, `.webp`, `.jpg` y `.jpeg`.

---

## 6. Pendiente

**Antes de producción**

- El descuento de `#CacheMatch` **no tiene cupón detrás**. Es texto.
- Los avatares de las burbujas siguen siendo círculos de color.
- Las URLs de Fragrantica del panel «no lo tenemos» están **sin verificar**:
  Cloudflare bloquea la comprobación automática, hay que abrir una a mano.
- Las 52 imágenes de nota y acorde.

**Lo siguiente del motor** — informe completo en
<https://claude.ai/artifact/61uRvq65Xc2zFHEQDeGppY>

La vía recomendada es una pregunta opcional al final —«¿hay alguno que ya te
guste?»— con el parecido resolviendo empates. Medido: el catálogo alcanzable
pasa del 37% al 63% sin empeorar nada. **Depende de construir antes el mapa de
notas inglés→español**; sin él devuelve parecidos falsos sin avisar, y hacen
falta 233 traducciones para cubrir el 90% de las menciones.

No hace falta la API de DeepSeek para eso: un buscador local por trigramas
acertó **11 de 12** nombres mal escritos, sin coste ni latencia.

**Compras** — huecos medidos, por urgencia: unisex (86% de sus perfiles sin
atender), de diseñador (81%), ligero (80%), floral (79%), arriesgado (75%),
para calor (74%).

---

## 7. Convenciones que conviene no romper

- **Los comentarios explican por qué, no qué.** Varios documentan errores reales
  que costaron tiempo: por qué la foto se ancla a los cuatro lados en vez de
  pedir `height: 100%`, por qué el `scrollTo` va después de repintar.
- **`app.css` consume solo tokens**, nunca valores literales. Cambiar la
  dirección de arte = cambiar `tokens.css`.
- **Nunca duplicar las reglas del motor en un arnés de medición.** Ya pasó: un
  arnés tenía su copia, divergieron y reportaba un cumplimiento peor que el
  real. Los scripts de `scripts/` importan de `engine.js`.
- **Verificar antes de dar algo por bueno.** Las medidas salen de ejecutar el
  motor sobre bancos exhaustivos y de medir el DOM con Chrome headless, no de
  estimar mirando capturas.
