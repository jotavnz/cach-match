# Bitácora — 21 de septiembre de 2026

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

Con ocho preguntas hay **2.304 perfiles alcanzables** desde la interfaz (de los
2.592 combinatorios; los 288 que faltan son `unisex + de diseñador`, que ahora
se bloquea — ver §3). Todo lo que sigue sale de ejecutar el motor sobre ese
banco completo, y sobre los 7.541 de `data/fragrantica.json` para ver cómo se
comporta al escalar.

### El número que hay que mirar, y por qué bajó

El **21%** de los perfiles recibe un perfume que honra las ocho respuestas, con
**1,17** respuestas incumplidas de media. Antes de la auditoría del 21 de
septiembre era 25% y 1,06.

**Eso es una mejora, aunque el número baje.** El 25% estaba inflado por «La
elección»: sus tres opciones se apoyaban en tres etiquetas que se pisaban —47
perfumes de 122 llevaban `safe` y `premium` a la vez— así que casi cualquier
perfume cumplía casi cualquier respuesta. Cumplir algo que no excluye nada no
vale nada. Al convertirla en un eje que sí excluye, la pregunta empezó a
poderse fallar, y el número refleja la realidad.

La atribución es limpia: los 0,11 puntos de diferencia son todos de esa
pregunta (su cumplimiento pasa de 83% a 73%, o sea +9 puntos de fallo). El
segundo cambio del día —subir el peso de la estela— costó **cero**: 1,17 antes
y 1,17 después.

### Qué aporta cada pregunta

Medido sobre los 2.304. «Cumple» es cuántas veces el ganador honra esa
respuesta; «influye» es cuántas veces cambia el ganador si cambias solo esa
respuesta. Una pregunta con influencia baja se puede quitar sin que nadie lo
note, y por tanto no debería estar.

| pregunta | cumple | influye | antes (cumple / influye) |
|---|---|---|---|
| Para quién | 96% | 96% | 97% / 97% |
| Momento | 79% | 47% | 79% / 46% |
| Clima | 86% | 40% | 87% / 39% |
| El olor | 93% | 86% | 96% / 88% |
| **Cuánto se nota** | **82%** | **66%** | 74% / 51% |
| De dónde viene | 100% | 58% | 100% / 58% |
| **La elección** | **73%** | **47%** | 83% / 38% |
| Presencia | 75% | 54% | 79% / 60% |

Las dos en negrita son las que se tocaron. El olor baja 3 puntos y es el precio
pactado de la estela (ver abajo). El clima es hoy la más floja de las ocho:
influye un 40% y solapa un 74% con la pregunta del olor. Es la candidata si
algún día hay que bajar a siete preguntas.

### La estela pesa 2, como el olor y la escuela

Cada perfume trae **una sola** etiqueta de estela, medida de Fragrantica una a
una: 17 suaves, 65 medios, 29 fuertes. Eso deja «que te pregunten qué traes»
con 29 perfumes de 111 contra los 82 del otro lado. Pesando 1 contra un olor
que pesa 2, perdía todos los choques: el motor le quitaba en silencio lo que la
persona había marcado. Se cumplía el 45%.

Con peso 2: cumplimiento 66%, influencia 66%, y el solape entre sus dos
opciones baja del 59% al 34%. **Los fallos medios no suben.** Lo que cuesta:
88 perfiles pierden el olor pedido, y los 88 ganan la estela a cambio — nadie
lo pierde gratis, y otros 225 la ganan sin pagar nada.

A peso 3 llegaría al 83%, pero el olor caería al 85%, y el olor es la única
pregunta que decide si le va a gustar. Ahí no se va.

### El riesgo es un eje, no tres banderas

«¿Vas a lo seguro o te arriesgas?» es una sola escala, y el dato eran tres
etiquetas sueltas que se contradecían entre sí. Ahora `build-catalog.py` ordena
el catálogo por consenso (`safe` + `viral` − `bold` − `strong/intense`) y lo
parte por la mediana, en `p.risk`. Cada perfume cae en un lado y solo uno.

La pregunta pasó de tres opciones a dos: «algo menos visto» vivía en medio de
un eje, y en medio de un eje no hay nada que elegir. Con tres opciones tampoco
se arreglaba —partir 122 perfumes en tres deja 40 por opción y el motor ya no
puede honrarla a la vez que las otras siete, cumplimiento 66%—. Partido en dos
aguanta en 73%, con la influencia subiendo del 38% al 47% y el solape entre
opciones cayendo del 63% al 43%.

Los tags originales **no se tocaron**: `premium` sigue alimentando la burbuja
de «Huele carísimo». El eje viaja aparte, igual que `school` y `lasts`.

De paso murió `riskSignal`, que puntuaba `rotation` y `high-stock` —niveles del
almacén de Miami, que no dicen nada de lo que hay aquí— y una lista de marcas
de la que **ocho de nueve no existen en este inventario** (Tom Ford, Versace,
Dior, Chanel, Prada, Mancera, Creed, Carolina Herrera), además de premiar como
«menos visto» justo a las marcas más vistas del mundo.

### El orden lo decide cuántas respuestas cumple

Antes ordenaba solo por encaje, que mezcla dos cosas distintas: cuántas
respuestas cumple y cuán específicamente las reclama. El resultado era que un
perfume que fallaba una respuesta se ponía por delante de otro que no fallaba
ninguna. **Pasaba en el 17% de los perfiles; ahora es 0%.**

### La puntuación dice algo

Era un ratio comprimido en la banda 61-97: nunca bajaba de 73 y la mediana era
87. Un perfume que fallaba dos de tres cosas salía con un 84% igual de
convincente que uno perfecto. Ahora el grueso del número son las respuestas que
cumple de verdad y el encaje fino mueve los últimos quince puntos. **Baja
hasta 31%, la mediana es 85 y el 44% de los resultados sale por debajo de 80.**

> Esto es un cambio visible. Los porcentajes bajos van a aparecer, y después de
> meses viendo 80-90 se leen como un fallo. No lo son.

### El resultado dice lo que NO cumple, y por qué

Existía ese aviso, pero vivía en el reverso detrás de «¿Por qué este?», así que
nadie lo veía. Ahora va en la cara de delante y nombra **la opción que la
persona tocó**, no la dimensión interna:

> **Pediste de diseñador, que se note mucho y floral.** Este no cumple esas,
> pero es lo más cercano que tenemos.

Debajo va el motivo, que es lo que evita que se lea como un fallo del motor:

> En lo que tenemos, **a lo seguro** y **que se note mucho** no van juntos.
>
> En lo que tenemos, **día a día** y **que se note mucho** casi nunca van juntos.

Lo calcula `engine.porQueNo(clave, respuestas)`: cuenta cuántos perfumes
cumplen esa respuesta y busca **cuál de las otras** estrangula el pool. Esa
otra es la que se nombra. No hay ni una frase cableada: la pareja sale del
catálogo en vivo.

**La frase dice una sola cosa y usa las palabras que él marcó.** Antes decía
*«De los perfumes para el día a día, los que además encajan con que se note
mucho no cuadraban con el resto»*: una subordinada metida dentro de una
partitiva, tres cosas que sostener en la cabeza para llegar al final. Quien
hace un test de perfumes en el móvil no está para eso. Lo único que hay que
transmitir es que las dos cosas que pidió no conviven en el inventario, y eso
cabe en una línea.

> Se dice con `LABELS` —la respuesta tal como la tocó— y no con una forma
> contable. Hubo un mapa `PLURALES` («florales», «para el día a día», «que se
> notan mucho») que existía solo para sostener la frase larga; al acortarla se
> quedó sin uso y se borró.

**El género no es un fallo, es un matiz.** Cuando «para quién» sale
incumplido, el ganador es **siempre** un unisex: `eligibleGenders()` solo deja
competir a los del género pedido y a los unisex, así que no hay otra forma de
fallarlo (comprobado: 87 perfiles fallan género y en los 87 el ganador es
unisex). Decirle *«pediste hombre y este no lo cumple»* es delatar un detalle
de implementación y, peor, desaconsejar un perfume que le hemos enseñado a
propósito. Ahora dice:

> Pediste **hombre** y este es **unisex**, así que también te puede servir.

«Te puede servir» y no «te sirve igual»: los unisex de este catálogo incluyen
perfumes que tiran claramente a un lado, y eso ya salió en pruebas con
personas. El género tampoco cuenta para elegir la frase de apertura, o abrir
con «se deja una cosa» le daría la razón al revés.

Dos reglas de la implementación, las dos aprendidas rompiéndolas:

- **Se explica solo UNA**, la que más pesa de las que fallan. Tres motivos
  encadenados dejan de ser una explicación y son una lista de excusas.
- **Cuando no hay cuello de botella claro, se calla.** Si el cruce más
  estrecho todavía deja más de 4 candidatos, no se inventa una razón. Cubre
  el **94%** de los fallos; el 6% restante se queda sin motivo a propósito,
  porque un motivo falso es peor que ninguno.

### La escuela filtra, no puntúa

Es una elección categórica que se verifica de un vistazo, igual que el género.
Como dimensión blanda fallaba el 10% de las veces. Ahora filtra, con repliegue
si dejara menos de 12 candidatos. **Las seis combinaciones de escuela×género
están al 100%**, porque la única que no podía estarlo —`unisex + diseñador`, de
la que no hay ni un perfume— ya no se puede contestar: la interfaz la apaga.

> Este repliegue de 12 candidatos es el que hacía fallar la escuela sin avisar.
> Con `unisex` no llegaba a 12 de diseñador (había 0), así que el filtro se
> caía y salía un árabe. Si algún día se toca `MINIMO_ESCUELA`, comprobar que
> no reabre ese agujero por otro lado.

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
| ¿Cuánto quieres que te dure? | **¿Ligero o con presencia?** | ver abajo |
| A lo seguro / Algo menos visto / Que llame la atención | **A lo seguro / Que llame la atención** | las tres se pisaban (§2) |
| hints con cifras de stock | **hints sin una sola cifra** | ver abajo |

**La de duración era una pregunta trampa.** Nadie contesta «quiero que se me
vaya rápido», así que todo el mundo marcaba «todo el día» y los 47 perfumes
ligeros del catálogo no salían nunca. Fui a ver qué significa `light` de verdad:
se calcula contando notas de fondo contra notas volátiles, o sea que quiere
decir **más fresco y menos denso**, no «peor». Ahora la pregunta es sobre cuánto
pesa, y el ligero se presenta por lo que gana —se puede repetir sin que se
acumule— y no por lo que pierde.

### Ninguna opción promete lo que no hay (21 de septiembre)

Auditando las ocho preguntas contra el inventario aparecieron tres cosas que
prometían de más. Las tres están arregladas.

**«De diseñador» era imposible al pedir unisex.** Los 21 unisex del catálogo
son todos árabes, así que el 100% de las veces llegaba un árabe con un «pediste
de diseñador» tachado debajo. Ahora la opción se apaga y se dice por qué.

No hay una lista de casos prohibidos: `engine.catalogoDe(clave, valor,
respuestas)` le pregunta al inventario cuántos perfumes podrían cumplir esa
opción con lo ya contestado, y si da cero la interfaz la desactiva. **El día
que entre un unisex de diseñador, la opción se enciende sola.** Si cambias de
idea y vuelves atrás, `limpiarSinCatalogo()` borra la respuesta que se quedó
sin catálogo, para que no siga guardada e invisible.

**El hint de «salir de noche» prometía «oud, cuero, tabaco, café».** Esos cuatro
acordes son dominantes en **nueve perfumes de 122**, y solo el 8% de quien pedía
noche recibía alguno. Lo grave no era prometer de más: quien no quiere cuero
leía eso y no marcaba «noche» aunque fuera su respuesta. El hint no describía
mal la salida, **corrompía la entrada**. Lo que la opción mueve de verdad es la
presencia (proyecta fuerte 29% → 39%, con cuerpo 59% → 71%), no las notas.
Reescrito desde lo que llega: del 8% al 67%.

**Y ningún hint dice cuánto stock hay.** Se probó a explicar en «Para quién»
que marcar «Unisex» estrecha el catálogo, y para decirlo había que soltar
cifras: *«16 perfumes, y los 16 son árabes»*, *«son 71 de los 111 que
tenemos»*. Eso es un dato de almacén. Al cliente no le sirve para elegir y le
pone a pensar en nuestro inventario en vez de en su perfume.

Así que «Para quién» se quedó **sin hints**: hombre, mujer y unisex se
entienden solos, y todo lo que se podía añadir eran cuentas. Lo que pasa por
dentro —que hombre y mujer arrastran también los unisex— es problema del
motor. Y la consecuencia que sí le afecta se le dice cuando le afecta: al
llegar a la escuela, «de diseñador» aparece apagada con su motivo.

> **Regla: un hint nunca lleva cifras.** Describe a qué huele y para qué
> sirve, y se acaba. Quedan 19 hints en 22 opciones, y las tres sin hint son
> las de «Para quién». Hay una comprobación en el cierre de §7.

### Los enlaces compartidos sobreviven a quitar una opción

El código de la URL es la **posición** de la opción, así que pasar «La elección»
de tres opciones a dos habría cambiado en silencio lo que reconstruye cada
enlace ya enviado: el índice 1 (que era «algo menos visto») habría pasado a
significar otra cosa, y el 2 no existiría.

Por eso una pregunta puede declarar `legacy`, una tabla de índices antiguos.
«La elección» lleva `['safe', 'strong', 'strong']`. **Si alguna vez quitas o
reordenas opciones de una pregunta, esto no es opcional.**

**Y se quitaron las generalizaciones sobre escuelas.** El texto decía que los
árabes son más dulces y fuertes y los de diseñador más discretos. Medido sobre
el propio catálogo: **el 68% de los árabes no son de presencia fuerte**, el 44%
son frescos, y en amaderados los dos grupos están iguales (43% y 46%). Lo único
que separa de verdad es el cuerpo, 75% frente a 35%. El texto dice eso ahora.

---

## 4. La pantalla de resultado

El orden de bloques es: **tarjeta → los dos botones → alternativas → lo que no
tenemos → migas**, con un aviso fijo al pie que invita a bajar.

### El párrafo que habla: tres capas que no se pisan

El texto bajo el nombre va en tres párrafos, y cada uno hace una cosa
distinta. Se rehízo el 21 de septiembre porque se contradecían entre sí.

1. **El veredicto** (`advice`). Abre según **cuántas respuestas falla**, no
   según el porcentaje. Iba por porcentaje, y la banda media (82-91%) fallaba
   una respuesta de media pero tres de sus cinco frases no lo reconocían:
   «Este es el que mejor te encaja ahora mismo» encabezaba un resultado y dos
   centímetros más abajo el aviso decía qué se dejaba. Peor era la banda
   baja, que cubría del 31% al 76% con el mismo texto. Ahora es 0 / 1 / 2 /
   3 o más, y las medianas salen ordenadas: 99%, 86%, 71%, 52%.
2. **Qué falla** (`loQueNoCumple`), nombrando la opción que tocó.
3. **Por qué** (`motivoDe`), diciendo con qué chocó su respuesta.

   Sin cifras y en una sola frase: *«En lo que tenemos, a lo seguro y que se
   note mucho no van juntos»*. Ver §4 para las dos versiones que tuvo antes y
   por qué ninguna servía.

Y dos cosas del párrafo en sí:

- **La primera cláusula habla del perfume, no de la respuesta.** Antes todas
  eran sobre lo que el cliente pidió («como querías», «para llevarlo a
  diario») y se podían pegar igual a cualquier otro frasco que cumpliera lo
  mismo. Ahora abre con sus dos acordes dominantes, que es lo único que solo
  vale para ese.
- **Cada cláusula tiene tres formas de decirse**, elegidas con un hash de
  (perfume + respuestas + cláusula): estable al recargar, distinta entre
  cláusulas del mismo párrafo. Con una sola forma, «viene de perfumería
  árabe, como querías» salía con esas seis palabras exactas en el 38% de los
  resultados. **Párrafos distintos: de 295 a 1.971** sobre 2.304 perfiles, y
  de 3 cláusulas a 2 (media de 130 caracteres), porque debajo hay ahora otros
  dos párrafos.

> **Ninguna razón puede presumir de algo que el aviso da por incumplido.**
> Salió de una pantalla real: 87% de afinidad, el párrafo decía «aguanta una
> jornada de oficina sin cansar» y dos líneas más abajo «Pediste día a día.
> Este no lo cumple». El perfume se llevaba el elogio de justo lo que le
> acababan de negar.
>
> Pasaba porque cada cláusula traía su propia prueba casera en vez de
> preguntarle al motor: la de momento se disparaba si el perfume tenía
> **cualquier** etiqueta de ocasión (uno de noche recibía el elogio de
> diario), la de clima miraba a qué huele y no su etiqueta de clima, y la de
> concentración leía `conc` —lo que dice el frasco— mientras `unmet()` lee
> `lasts`, que es la duración medida. **Medido: se contradecían en el 21% de
> los perfiles.** Ahora todas van detrás del mismo `cumple(dim)`, que es
> `unmet()`. Cero contradicciones, y solo 1 párrafo de 2.304 pierde su
> segunda cláusula.

> **Cada respuesta va en su propia negrita, no la lista entera en una.** Dos
> etiquetas llevan «y» dentro —«fresco y limpio» y «ligero y fresco»— así que
> al unirlas con otra «y» salía *«Pediste ligero y fresco y calor»*, que se lee
> como tres cosas. En negrita por separado se ve dónde acaba cada una, sin
> tocar las etiquetas: tienen que seguir diciendo lo mismo que la opción de la
> pregunta.

> Regla que se rompió y hubo que reponer: **ninguna cláusula lleva «y», comas
> ni dos puntos dentro.** Se cosen con «y», así que una conjunción dentro
> produce «abre fresco Y se asienta en limpio Y se lleva bien todos los
> días». Y de las tres formas de la cláusula de acorde se descarta la que
> empiece con el mismo verbo que la siguiente, o sale «Es amaderado con
> aromático debajo y ES ligero para llevarlo a diario».

- **La imagen central se arma, no se compone.** Componer una foto por producto
  —el frasco entre peras— no escala a miles de referencias. Ahora se junta la
  foto plana del frasco, que ya tenemos de los 111, con las fotos de sus notas,
  que se reutilizan en decenas de productos.
- **Las fotos de nota ya están**: 207 reales, y el **99,8%** de las menciones
  del catálogo (1.055 de 1.057) tiene su propia imagen.
  - Las **20** que siguen siendo marcador generado son exactamente las que ya
    tenían uno cuando se encargaron las fotos, así que la tanda que llegó era
    el hueco, no la lista entera. Y son las notas **más repetidas**: almizcle
    57 veces, vainilla 47, ámbar 47, sándalo 37, pachulí 35. **Juntas, 519 de
    las 1.057 menciones: una de cada dos piezas que se ven en pantalla sigue
    siendo un marcador.** Son, con diferencia, las que más se ganarían.
  - Más las **12 de familia**, que salen en los círculos de acorde de todos
    los resultados.
  - El catálogo escribe una nota de dos formas, «cítrico» (7 veces) y
    «cítricos» (1). Las dos apuntan a la misma foto; sin ese alias la singular
    caía al marcador.
  - La cadena de respaldo es **nota → familia → color**, así que se pueden
    subir de una en una sin que la pantalla se rompa.
- **Las burbujas salen de los datos del perfume**, no son frases fijas. Regla
  que no se rompe: no se presume de nada que el perfume no traiga en sus datos.
- **Cristal en las burbujas**: el frasco se ve por detrás. Contraste medido,
  9,13:1 sobre la foto y 5,1:1 en el peor caso posible.
- **Valoración de 5 estrellas** que registra la nota como evento `rating`.
- **Segunda capa** (`faltantes()`): los 7.541 de Fragrantica, para «lo que pide
  tu perfil y no tenemos».

### Por qué ese panel recomendaba perfumes que nadie conoce

Dos causas, la primera nuestra.

**Al pasar el riesgo a campo propio (`p.risk`), estas filas se quedaron sin
él.** El motor preguntaba por `p.risk`, `descomprimir()` no lo ponía, y los
7.532 perfumes de referencia fallaban esa pregunta el **100%** de las veces.
O sea que «a lo seguro» no ordenaba nada en este panel. Arreglado: el eje sale
de los **votos de Fragrantica**, que es el mismo «cuánta gente lo lleva» que
`build-catalog.py` calcula para el inventario propio, solo que medido mucho
mejor. Mitad más votada, «a lo seguro»; el resto, «que llame la atención».

Medido sobre 160 perfiles: los fallos del #1 caen de **2,16 a 1,19**, y la
mediana de votos de lo recomendado al pedir «a lo seguro» sube de **677 a
1.489**. Al pedir «que llame la atención» baja a 362, que ahí es lo correcto.

| pides | antes | ahora |
|---|---|---|
| a lo seguro | Jul Et Mad, The Different Company, Eisenberg | Moschino Uomo, Jimmy Choo Man Ice, A&F First Instinct |
| que llame la atención | *lo mismo* | Bentley Silverlake, Franck Olivier, Azzaro Club |

**Y el conjunto está dominado por lo desconocido**, así que sin señal de
popularidad se cae ahí por construcción: de los 7.532, la mediana tiene **607
votos** y solo el **2% pasa de 10.000**. El umbral de entrada son 250 votos
(`minVotos` en el JSON).

> Probé además usar los votos como último desempate en `rank()`. **No sirve
> de nada**: entre `raw` y `microTieBreaker` casi nunca hay empates exactos,
> así que el desempate no llega a dispararse. No se añadió.

### Lo que sigue mal en esa capa

`descomprimir()` aplana dos campos para las 7.532 filas:

- **`school: 'designer'`** para todas. **225 perfumes son de casa árabe** y
  están etiquetados como de diseñador: 75 de Lattafa, 31 de Armaf, 30 de
  Rasasi, 19 de Al Haramain… Así que quien pide «árabe» falla esa pregunta
  en todo el panel. Se arreglaría derivándolo de la marca con la misma lista
  `ARABIC_HOUSES` de `build-catalog.py`, que habría que compartir entre los
  dos scripts.
- **`conc: 'lasting'`** para todas, pero esto es inofensivo: el motor prefiere
  `lasts`, que sí viene real y reparte 4.379 ligeros y 3.153 con cuerpo.

---

## 5. Estado de los datos

- **122 productos**: 111 perfumes y 11 sets. El motor usa solo los 111.
- **Un perfume sin foto**: Flavia Ampario.
- `stock: 1` en los 122. Es una bandera de «está en el inventario», **no una
  cantidad**. Si se vende el último, este archivo no se entera.
- **Cero perfumes unisex de diseñador.** Los 21 unisex son todos árabes. Ya no
  hace fallar nada porque la opción se apaga, pero sigue siendo un hueco real
  del inventario.

### Campos derivados que calcula `build-catalog.py`

No están en la fuente: se calculan al construir y viajan en cada producto. El
motor no debe recalcularlos ni llevar listas que se desactualizan solas.

| campo | qué es | reparto actual |
|---|---|---|
| `school` | árabe o de diseñador, por marca | 71 / 51 |
| `conc` | lo que dice el frasco | 81 lasting, 35 light, 6 max |
| `lasts` | duración medida (fondo + estela + concentración) | se prefiere a `conc` |
| `kind` | perfume, set o body spray | 111 / 11 |
| `risk` | mitad de más consenso / mitad de menos | 61 / 61 |

### Los cuellos de botella, medidos

De los 111 que compiten, cuántos cumplen dos cosas a la vez. Esto es lo que
decide qué respuestas se pueden servir y cuáles no:

| huelen a… | son | y además proyectan |
|---|---|---|
| fresco | 45 | 11 |
| dulce | 57 | 17 |
| amaderado | 28 | 7 |
| **floral** | **21** | **2** |

**Dos frascos.** Esa es la única razón de que «floral» esté en 83% y no en 95%,
y no se arregla tocando el motor: quien pide floral y que se note está pidiendo
uno de dos. Si entran dos o tres florales con presencia, ese número sube solo.
- Sin arreglar: los dos sets de Armaf tienen acordes idénticos copiados; el
  mismo término convive con y sin tilde (`citrico`/`cítrico`), corregido al
  pintar y no en los datos; `elegante` e `intenso` figuran como acordes sin ser
  familias olfativas.

### Los acordes repetidos los creaba la normalización

`frag_merge.canon()` unifica sinónimos: `marino` → `acuatico`, `almizclado` →
`limpio`. Cuando un perfume traía los dos términos, acababa con el mismo acorde
dos veces. La fuente estaba bien; el duplicado nacía al canonizar.

Se veía en pantalla: Odyssey Bahamas Tropical pintaba el chip «acuático» dos
veces, y el párrafo de Jovan Black Musk llegó a decir **«huele limpio sobre
limpio»**. Ahora `sin_repetir()` limpia justo después de `canon()`, conservando
la **primera** aparición, que es la que manda porque los acordes vienen
ordenados por dominancia.

> Esto puede tirar un perfume fuera del match sin que nadie se entere: con
> menos de dos acordes `baseEligible()` lo descarta, y al quitar un repetido
> uno de tres se queda en dos y uno de dos en uno. `build-catalog.py` ahora
> los lista al construir. Hoy no hay ninguno.

### Cómo se añade o cambia una foto de nota

Dejar el original en `assets/notas/` con el nombre de la nota (sin tildes y
con guiones: `nuez-moscada.jpg`) y correr:

```
npm i sharp && node scripts/optimizar-notas.mjs
```

Escribe `assets/img/notas/<nombre>.webp` a **340×425**, que es lo que hace
falta: la pieza más grande de la tira mide **97×112 CSS** y los círculos de
acorde **73×73**, medido sobre la interfaz real, así que 340 cubre una
pantalla 3x (291) con margen.

**Antes de escalar corta el 12% de abajo.** Las fotos vienen con el nombre de
la nota quemado en la imagen, en blanco sobre la esquina inferior izquierda, y
la tarjeta pinta encima su propia etiqueta: el nombre salía dos veces, una
torcida respecto a la otra. Medido sobre las 207, el texto empieza siempre
entre el **91,2% y el 91,7%** de la altura —salen de la misma plantilla—, así
que el 12% se lo lleva entero con unos 40 px de margen y el encuadre no se
resiente: lo que se pierde es el borde de abajo, donde nunca está el motivo.

> Si la próxima tanda de fotos viene **sin** el texto quemado, hay que bajar
> `RECORTE_INFERIOR` a 0 o se estará tirando un 12% de imagen buena.

**Los masters no van al repositorio** (`.gitignore`) ni al deploy
(`.vercelignore`): son 37 MB que nadie descarga. Guárdalos aparte.

| | antes | ahora |
|---|---|---|
| carpeta servida | 37 MB | **5,6 MB** |
| por imagen | ~160 KB | **22 KB** |
| lo que baja una visita | ~900 KB | **138 KB** |

> Si añades una nota nueva hay que declararla en el mapa `IMAGENES` de
> `notas.js`. **La clave lleva espacios y el archivo guiones** (`'nuez
> moscada'` → `nuez-moscada.webp`), porque la clave es lo que devuelve
> `pelado()` sobre el nombre de la nota. Por eso el bloque se genera desde
> `data/catalog.json` y no a mano.

> Las imágenes de FAMILIA viven en su propio mapa, `IMAGENES_FAMILIA`. Estaban
> en el mismo objeto que las notas, y `ambar` es a la vez nombre de nota y de
> familia: la entrada de familia pisaba a la de nota, así que `ambar.jpg`
> estaba en el repositorio y no se veía nunca, en las 47 menciones que tiene.

### Para añadir una imagen propia de producto

Guardarla como `assets/img/<part>.png` y correr `python3 scripts/build-catalog.py`.
Manda el archivo: lo que esté en esa carpeta gana sobre la foto de Shopify.
Acepta `.png`, `.webp`, `.jpg` y `.jpeg`.

---

## 5 bis. El voto de las estrellas

**Ninguna estrella se habia guardado nunca.** El panel no mostraba satisfaccion
porque no habia nada que mostrar: la base rechazaba cada voto con

```
HTTP 401 · new row violates row-level security policy for table "cm_votes"
```

Falta la politica de INSERT sobre `cm_votes`. La tabla y los permisos si estan
— `select` con la llave anon devuelve 200 y cero filas, que es lo correcto —,
solo falta esa politica. Se creaba en `03_votos_y_admin.sql` y se volvia a
crear en `05_arreglo.sql`, asi que aquella corrida no llego o algo la deshizo.

Se corrio `supabase/06_voto_rechazado.sql` y eso quedo arreglado. **Pero el
voto seguia dando 401**, y la causa era otra encima de la primera.

### El upsert no funciona con RLS y sin politica de SELECT

Medido contra produccion con el mismo cuerpo, cambiando solo la forma:

| lo que se manda | respuesta |
|---|---|
| INSERT pelado | **409** clave foranea — o sea, la RLS deja pasar |
| INSERT + `merge-duplicates` | 401 |
| `on_conflict` + `ignore-duplicates` (DO NOTHING) | 401 |
| `on_conflict` + `merge-duplicates` (DO UPDATE) | 401 |
| PATCH a ciegas | **204** — tambien deja pasar |

Con RLS activa y sin politica de SELECT, PostgREST responde 401 a **cualquier**
`on_conflict`, hasta al DO NOTHING. Darle esa politica abriria la tabla de
votos a la llave anon, que es publica y esta a la vista en `track.js`.

**Asi que se rodea: nada de upsert.** `track.js` hace INSERT y, si el indice
unico devuelve `23505`, UPDATE por `match_client_id`. Sigue habiendo un voto
por resultado —lo garantiza el indice, igual que antes— y no hay que abrir
nada ni correr mas SQL.

Probado con Chrome headless contra un servidor que imita a la base de verdad
(indice unico, y 401 a cualquier `on_conflict`):

| caso | llamadas | queda en la base |
|---|---|---|
| votar 4 y cambiar a 2 | `POST 4` → `PATCH 2` | un voto de 2 |
| ya habia voto de otra carga | `POST`→23505 → `PATCH 4` | un voto de 4 |
| la base rechaza | `POST`→401, y «Reintentar» reintenta | nada |

### Como comprobarlo sin ensuciar la base

Mandando el voto con un `session_id` que no existe. La RLS se evalua antes que
la clave foranea, asi que la respuesta distingue los dos casos y **no se
escribe ninguna fila** en ninguno:

- **401 `new row violates row-level security policy`** → falta la politica.
- **409 clave foranea** → la politica esta bien; la sesion es la que no existe,
  que es lo esperado en una prueba.

Hay que mandarlo **sin** `on_conflict` y **sin** `Prefer: resolution=`, o el
401 dira lo mismo por el otro motivo y no se distingue nada.

```
curl -i -X POST "$URL/rest/v1/cm_votes?on_conflict=match_client_id" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON" \
  -H "Content-Type: application/json" \
  -H "Prefer: resolution=merge-duplicates,return=minimal" \
  -d '{"session_id":"00000000-0000-4000-8000-000000000001",
       "match_client_id":"00000000-0000-4000-8000-000000000001","stars":5}'
```

### La pantalla ya no miente

El fallo estaba tapado: `trackVote()` se mandaba y nadie miraba la respuesta,
asi que las estrellas se encendian igual y la persona creia haber votado.
Ahora `trackVote()` devuelve una promesa que resuelve a `true` o `false`, y la
fila de valoracion tiene cuatro estados que los cuenta:

| estado | texto | estrellas | al lado |
|---|---|---|---|
| `limpio` | ¿Qué te parece este match? | se pueden tocar | — |
| `guardando` | Guardando tu voto… | bloqueadas | — |
| `guardado` | Votación guardada | bloqueadas | **Modificar** |
| `fallo` | No se pudo guardar tu voto | bloqueadas | **Reintentar** |

Votado = bloqueado, porque un roce volvia a votar y el upsert reescribia el
voto bueno. Se bloquea con `disabled` y no con `pointer-events: none`, para que
tampoco se llegue con el teclado. «Modificar» devuelve al estado `limpio`
dejando las estrellas encendidas: se ve lo que se habia puesto.

Probado con Chrome headless recorriendo el test entero y simulando las dos
respuestas de Supabase: con 201 pasa a «Votación guardada» y un segundo toque
no cambia nada; con 401 pasa a «No se pudo guardar» y «Reintentar» remanda el
mismo voto. El `trackEvent('rating')` se manda una sola vez, en el voto, no en
el reintento.

**Ojo con el MCP de Supabase:** apunta a `dzhaguanqvijuqglwlox`, que NO es el
proyecto de Caché Match (`jxdisdkaduzpzqtcpgiv`). Cualquier migracion aplicada
por ahi va a la base equivocada.

### Las fotos de nota: como van y que falta

`assets/notas/` son los masters (900x1125, fuera de git). `assets/img/notas/`
es lo que sirve el navegador, y sale de correr:

```
npm i sharp && node scripts/optimizar-notas.mjs
```

El script dice ahora, al terminar, cuantas salieron **nuevas**, cuantas
**redibujadas** (mismo nombre, master distinto) y cuantas quedaron iguales.
Sin eso no habia forma de saber que habia cambiado en una carpeta de 254.

**Dos archivos con el mismo nombre.** `ámbar.jpg` y `ambar.jpg` dan el mismo
slug, igual que `nuez moscada.jpg` y `nuez-moscada.jpg`. Antes el segundo
pisaba al primero en silencio y se quedaron cinco fotos de 66 KB del 17/09
encima de las nuevas de 230 KB. Ahora gana **la mas reciente** y se avisa en
pantalla. Conviene borrar el duplicado viejo del master cuando salga el aviso.

**Cobertura hoy: 228 fotos para 239 notas distintas, el 98,6% de las 1.104
menciones.** Se mide con el modulo de verdad, no con una copia de sus reglas:

```js
import { IMAGENES, IMAGENES_FAMILIA } from './assets/js/notas.js';
// una nota esta cubierta si IMAGENES[pelado(nota)] existe
```

Las 11 que faltan son 16 menciones, y seis de ellas —dulce, amaderado,
limpio, verde, floral, frutal— son palabras de ACORDE que se colaron en la
lista de notas: ya caen en la imagen de familia, que es la misma idea. Las
cinco de verdad son **ahumado (2), elegante (2), resinas (1), cremoso (1) y
fresco (1)**.

**Los acordes no llevan foto.** Un acorde es una abstraccion —"cítrico",
"amaderado", "dulce"— y ponerle una imagen concreta es mentir sobre lo que
significa. Ademas salia desigual: catorce acordes se llaman igual que una
nota, asi que **54 de los 420 circulos** del catalogo pescaban la foto de la
nota y los otros 366 quedaban en color plano. Ahora el circulo de acorde lleva
el color de su familia y nada mas.

Con eso se fueron tambien `IMAGENES_FAMILIA` y las doce `f-*.webp`, que solo
existian para rellenar esos circulos y eran manchas de color generadas, no
fotografias.

**`imagenDeNota()` devuelve null cuando no hay foto.** Antes caia en la imagen
de familia y al final en una neutra, asi que NUNCA devolvia null — y los dos
`.filter(n => imagenDeNota(n))` de `ui.js` no filtraban nada. La tira de la
imagen compartible se llenaba de manchas grises creyendo que eran fotos.

**Las dos tiras:**

| donde | que pinta |
|---|---|
| `.shot-notas`, en la imagen compartible | NOTAS con foto, y nada mas |
| `.acordes`, en el frente de la tarjeta | los `accords`, en color plano |

`piezasDeLaTira()` ya no rellena con acordes: con las 228 fotos de nota, 121
de los 122 perfumes llegan a tres piezas y 112 a cuatro. El unico que se queda
corto —y por tanto sin tira, que es como estaba pensado que degradara— es el
set mini de Valentino Born In Roma, que trae una sola nota con foto.

### La sesion y el voto sobreviven a navegar y a recargar

Tres fallos distintos que juntos ensuciaban todos los datos del panel.

**1. Cada visita dejaba una sesion vacia.** La fila de `cm_sessions` se
escribia al CARGAR la pagina. Quien entraba y se iba sin tocar nada dejaba una
fila sin un solo `question_view`, y `cm_admin_sesiones` la clasifica como
`sin empezar`. Ahora la fila se escribe **cuando pasa algo**: `abrirSesion()`
la crea la primera vez que hay que grabar un evento, un match o un voto.
Medido: abrir la portada y no tocar nada escribe **cero** filas.

**2. Una persona sola dejaba DOS sesiones.** Al dar el nombre se llamaba a
`newSession()`, y ahi dentro `if (queue.length) flush()` escribia la sesion
saliente solo para vaciarle la cola. Esa fila se quedaba sin pasos: otra vez
`sin empezar`. Ahora, **si la sesion de ahora no ha escrito nada todavia, se
reusa** en vez de abrir otra; ademas es lo correcto de fondo, porque lo que
hay en la cola lo hizo la misma persona antes de escribir su nombre. Solo se
abre una sesion nueva cuando la anterior ya tiene algo escrito, que es el caso
de «Hacer otro match». Medido: una pasada completa escribe **una** fila.

**3. El voto se perdia al navegar y al recargar.** La pantalla del resultado
se monta entera cada vez que se cambia una respuesta o se asciende una
alternativa, y cada montaje abria un `match_client_id` nuevo. Votabas un
perfume, mirabas otro, volvias al primero y las estrellas estaban en blanco;
y si volvias a votar, entraba como un SEGUNDO voto del mismo perfume en la
misma pasada.

Ahora `ui.js` lleva `votos`, un mapa **por perfume**: `sku -> { estrellas,
matchId }`. Al pintar un resultado, `restaurarVoto()` deja la fila como estaba
para ese perfume. Y como se guarda el `match_client_id` con el que se voto, la
revisita **reescribe aquel voto** en vez de abrir otro.

**4. Y aun asi se colaban votos repetidos.** El `match_client_id` se apuntaba
**al votar**. Si el mapa se perdia por lo que fuera —otra pestaña, pasados los
minutos, modo privado— el siguiente voto del mismo perfume salia con un match
nuevo y entraba como una fila mas. De ahi los tres votos del mismo perfume en
el panel.

Ahora se apunta **al pintar** (`anotarMatch()`), y solo la primera vez. Todos
los votos de un perfume dentro de una pasada van contra el mismo match, asi
que el indice unico de `cm_votes` obliga a que sean uno: el primer POST lo
crea y los demas devuelven `23505` y se vuelven UPDATE. No depende de que la
pantalla se acuerde de nada.

**Donde se guarda: `localStorage`, con ventana de 10 minutos que se renueva
sola.** Estaba en `sessionStorage`, que es **por pestaña**: abrir el resultado
en otra pestaña abria sesion nueva y el voto salia en blanco. Con
`localStorage` la misma persona lo es en todas sus pestañas. La ventana se
renueva con cada cosa que se graba; si el equipo se queda quieto diez minutos,
el siguiente que llegue empieza limpio, que es lo que hace falta en la tienda
cuando se pasa el mismo telefono de mano en mano. Los votos cuelgan del id de
sesion, asi que al caducar se van solos.

En modo privado los `try/catch` lo dejan todo en memoria: se pierde aguantar
la recarga, nada mas.

**Probado con Chrome headless, recorriendo el test de verdad:**

| paso | antes | ahora |
|---|---|---|
| abrir la portada y no tocar nada | 1 sesion fantasma | **0 sesiones** |
| una pasada completa | 2 sesiones, una en blanco | **1 sesion** |
| votar 5, ascender otro, volver | 0 estrellas | **5 estrellas** |
| recargar | 0 estrellas | **5 estrellas** |
| abrir la misma URL en otra pestaña | 0 estrellas, sesion nueva | **5 estrellas**, misma sesion |
| votar el mismo perfume 4 veces | 4 filas | **1 fila**, 1 INSERT y 3 UPDATE |
| 11 minutos quieta y recargar | seguia la misma | sesion nueva y fila en blanco |

Al final quedan dos filas de voto, una por perfume, y ni duplicados ni
huerfanos.

**Cuidado al medir esto con un arnes:** los eventos salen en lotes de 1,5 s y
cada envio renueva la ventana. Envejecer el `ts` a mano sin esperar antes a
que salga el lote da un falso negativo — me paso, y la caducidad parecia rota
cuando funcionaba.

### Recargar no es un intento nuevo

`Cada match, uno por uno` se llenaba de filas `shared_link`: al recargar, el
enlace del resultado se vuelve a abrir y `renderResult` registraba otro match.
Tres recargas, tres filas, todas con el mismo perfume y la misma afinidad.

Ahora `mismoResultado()` compara **el perfume Y las respuestas**. Si las dos
cosas coinciden con algo ya registrado en esta pasada, es la misma pantalla:
se recupera aquel `match_client_id` —el que tiene atado el voto— y no se
escribe nada. Si se cambia una respuesta y vuelve a ganar el mismo perfume, la
huella cambia y si se registra, porque es otra recomendacion.

La huella es el codigo de `encode()`, el mismo que va en el enlace
compartible: no hay que inventar otra forma de resumir las respuestas.

**Cuidado con ese `codigo` al tocar `votos`:** al votar se reescribia la
entrada del perfume sin el, y entonces la PRIMERA recarga despues de votar no
reconocia la pantalla y colaba un match de mas. Hay que conservarlo con
`...previo`.

Medido: tres recargas seguidas dejan **una** fila de match y el voto sigue en
pantalla; cambiar una respuesta deja dos, que es lo correcto.

### Lo que hace «Quién ha probado»

`estrellas_promedio` es `avg(stars)` de **todos** los votos de esa persona, de
perfumes distintos incluidos, y `satisfaccion_pct` es el porcentaje de sus
votos con 4 estrellas o mas. Con votos de 3, 3, 5 y 1 salen 3,0 estrellas y un
25% de satisfaccion. Es «que tal le fue a esta persona en general», no la nota
de un perfume; la nota por perfume esta en «Que recomienda el motor».

### Cambiar un voto no cambiaba nada, y la pantalla decia que si

Votar 5, cambiar a 3, «Votación guardada», y en el panel seguia el 5.

**Falta la politica de UPDATE sobre `cm_votes`. Y eso no da error.** Con RLS
activa, si una sentencia no tiene ninguna politica que la permita, Postgres no
se queja: simplemente no encuentra ninguna fila que tocar. El UPDATE responde
204 igual que si hubiera funcionado.

Por eso las pruebas anteriores lo dieron por bueno. Un PATCH devolvia 204 y se
tomo por «la politica esta» cuando lo unico que probaba era que la sentencia
se dejaba correr. **Un 204 de UPDATE no dice nada por si solo.** Hay que pedir
la cuenta:

```
Prefer: return=minimal,count=exact     ->  cabecera Content-Range
```

Medido asi contra produccion el 22/09/2026, con un filtro que coincide con
TODOS los votos: total **cero**. Y el INSERT da 409 de clave foranea, o sea
que insertar si se puede. Insertar si y actualizar no: por eso el primer voto
de cada perfume llegaba al panel y los cambios no.

**Arreglo: correr `supabase/09_voto_arreglo_completo.sql`**, que sustituye al
06 y al 08: quita duplicados si los hubiera, crea el indice unico si falta,
crea las dos politicas y lo verifica todo en la misma corrida.

**Y no insistir desde el cliente.** Se probo que, si el UPDATE no toca nada,
`parchearVoto()` insertara la fila. Fue peor: a `parchearVoto()` solo se llega
cuando la fila YA existe —o la insertamos nosotros, o el INSERT dio `23505`—,
asi que insertar otra vez no repara nada; crea un voto duplicado del mismo
resultado. Sin el indice unico esa fila se queda, el panel une los votos al
match por `match_client_id` y acaba enseñando el viejo para siempre mientras
la pantalla dice que guardo el nuevo. Cero filas es un fallo y se dice.

**Y la pantalla ya no miente.** `parchearVoto()` mira cuantas filas toco. Cero
puede ser que la fila no exista todavia —y entonces la crea— o que la base no
deje actualizarla, y eso se reconoce porque el INSERT devuelve `23505`. En ese
caso dice «No se pudo guardar tu voto» y ofrece reintentar, ademas de dejar en
la consola que hay que correr el 08.

**Y habia una segunda mentira, esta en la pantalla.** `votar()` apuntaba las
estrellas en el mapa `votos` —y en `localStorage`— **antes** de saber si el
servidor las aceptaba. O sea que el mapa recordaba lo que la persona QUISO
votar, no lo que se guardo. El aviso de fallo salia bien, pero al volver a esa
pantalla `restaurarVoto()` leia el mapa y pintaba «Votación guardada» con la
nota nueva, mientras el panel seguia con la vieja. Ahora las estrellas se
apuntan **solo cuando el servidor confirma**; el `matchId` si se apunta antes,
porque eso es identidad y no opinion.

Regla: **lo que la pantalla recuerda tiene que ser lo que hay en la base, no
lo que se intento.**

Probado contra un servidor que imita las dos bases, incluyendo volver a la
pantalla despues del fallo:

| base | al cambiar a 2 | tras recargar | llamadas |
|---|---|---|---|
| sin politica de UPDATE | «No se pudo guardar» | **5 estrellas**, las de verdad | `POST 5` → `PATCH 0 filas` → `POST 23505` |
| con la politica | «Votación guardada» | **2 estrellas** | `POST 5` → `PATCH 2` |

**Cuidado al escribir comentarios sobre esto:** poner `*/0` —el valor real de
la cabecera— dentro de un bloque `/** ... */` cierra el comentario y rompe el
archivo. Paso.

### El voto se guarda por una funcion, no escribiendo en la tabla

Esto costo varias rondas y la causa no era ninguna de las que parecia.

**Con TODO puesto, el UPDATE seguia tocando cero filas.** Medido el 22/09/2026
sobre las 48 filas que hay:

| | |
|---|---|
| politicas | INSERT y UPDATE, las dos con `anon+authenticated` |
| privilegios de `anon` | SELECT, INSERT, UPDATE |
| indice unico | existe |
| RLS | activa, sin forzar |
| `PATCH ?id=gte.0` | 204, **total 0** |

Ni mandando `stars=99`, que viola la restriccion, daba error: no llegaba a
ninguna fila.

**La razon: un `UPDATE ... WHERE` tiene que LEER las filas para filtrarlas, y
con RLS activa leer exige una POLITICA de SELECT, no solo el privilegio.**
`cm_votes` no tiene ninguna y es a proposito: la llave anon es publica y esta a
la vista en `track.js`, asi que abrir el SELECT deja los votos de todo el mundo
al alcance de cualquiera. Sin poder leer, el WHERE no encuentra nada que
actualizar — y no da error, porque la RLS filtra en silencio.

**La salida es `cm_votar`, una funcion SECURITY DEFINER** (`supabase/11_votar_
por_funcion.sql`). Corre con los permisos de su dueño, la RLS no le aplica y
hace el upsert de verdad. No devuelve ninguna fila, asi que la tabla sigue
cerrada a lectura. El navegador manda un POST a `/rest/v1/rpc/cm_votar` y ya:
desaparece el baile de INSERT-y-si-falla-PATCH, y un voto por resultado lo
garantiza el `ON CONFLICT`.

Probado con Chrome headless contra las dos situaciones:

| | votar 5, cambiar a 2, a 4, recargar, cambiar a 1 |
|---|---|
| con la funcion | `INSERT 5 · UPDATE 2 · UPDATE 4 · UPDATE 1` → **una fila, valor 1** |
| sin la funcion | «No se pudo guardar» las cuatro veces, cero filas |

**Lo que hay que recordar de aqui:** un `204` de UPDATE contra PostgREST no
dice nada. Hay que pedir `Prefer: count=exact` y mirar `Content-Range`. Y en
una tabla con RLS y sin politica de SELECT, **escribir se puede y actualizar
no**, por muchos privilegios y politicas de UPDATE que se pongan.

### Que archivo de supabase/ hay que correr

Se acumularon varios persiguiendo el fallo del voto. El estado a 22/09/2026:

| archivo | que hacer |
|---|---|
| `01`, `03`, `04`, `05` | ya corridos, son la base del esquema |
| `06_voto_rechazado` | ya corrido; arreglo la politica de INSERT que faltaba |
| `07_limpiar_basura` | **opcional**, cuando se quiera limpiar lo viejo |
| `08_voto_no_se_actualiza` | **NO correr** — camino equivocado |
| `09_voto_arreglo_completo` | ya corrido; dejo el indice unico y quito 9 votos duplicados |
| `10_solo_la_politica` | **NO correr** — camino equivocado |
| `11_votar_por_funcion` | **ESTE es el que arregla el voto** |

El 08 y el 10 crean la politica de UPDATE, y eso NO arregla nada: se comprobo
con la politica ya puesta y el UPDATE seguia tocando cero filas. Se quedan
como registro, con un aviso arriba, porque el razonamiento equivocado es facil
de repetir.

### Limpiar lo que ensuciaron esos fallos

Los arreglos valen de aqui en adelante; lo ya guardado sigue sucio. Para eso
esta `supabase/07_limpiar_basura.sql`, que **borra y no se puede deshacer**,
asi que va en partes y no se corre de golpe:

1. **Mirar** — tres consultas que no tocan nada: cuantas sesiones estan
   completamente vacias, cuantos votos sobran y como cambiaria la media de
   estrellas al quitarlos. Correr esto primero.
2. **Sesiones** — borra las que no tienen ni un evento, ni un match, ni un
   voto. Exige mas de una hora de antiguedad: una sesion recien abierta puede
   estar mandando todavia su primer lote, y borrarla se llevaria por delante
   lo que viene detras.
3. **Votos** — deja uno por perfume y persona, el mas reciente: es la ultima
   opinion, y lo que habria quedado si el fallo no hubiera existido.

Las partes 2 y 3 van comentadas a proposito. Hay que descomentarlas a mano.

**La media de estrellas va a cambiar** al correr la parte 3, porque la de
ahora cuenta los repetidos. La consulta 1.2 dice de antemano cuanto.

Comprobado que las dos versiones —la que se entrega y la de los dos DELETE
activos— parsean como Postgres. No se ha corrido contra la base: eso lo hace
quien mire los numeros primero.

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

Dos que la auditoría del 21 de septiembre concreta:

- **Florales con presencia.** Hay 21 florales y solo 2 proyectan. Es el cuello
  de botella más estrecho del catálogo (§5).
- **Unisex de diseñador.** Cero. Mientras sean cero, esa opción sigue apagada.

**Lo siguiente de las preguntas**, por lo que dan:

1. **«A lo seguro» está en 63% y «ligero» en 60%.** Son ahora las dos
   respuestas que más se piden y menos se dan. Sin mirar a fondo todavía.
2. **El clima no elige nada.** Influye un 40%, sus opciones «calor» y «ni frío
   ni calor» devuelven el mismo #1 el 69% de las veces, y solapa un 74% con la
   pregunta del olor: estás preguntando dos veces lo mismo. **Es la que hay que
   quitar si alguna vez se baja de ocho preguntas a siete.**
3. **La estela sigue siendo la más cara de servir.** Está en 82% global pero
   «que te pregunten qué traes» en 66%, y el techo está cerca: forzando que el
   ganador proyecte, los fallos en el resto suben de 1,43 a 1,67. No es un
   error del motor, es que son 29 perfumes de 111.

---

## 6 ter. El embed: `cache-match.html`

El archivo unico que se incrusta en otra pagina lo genera:

```
python3 scripts/build-standalone.py
```

**Estaba roto del todo y no daba ninguna pista.** Al abrirlo salia la portada y
nada mas; en consola, un solo `SyntaxError: Cannot use import statement outside
a module`. Dos causas:

1. **`notas.js` no estaba en `MODULES`.** Se añadio despues de escribir el
   script, y `engine.js` y `ui.js` importan de ella. Sin `colorDeNota` ni
   `imagenDeNota`, el resultado reventaba al pintarse.
2. **Un `import` de varias lineas sobrevivia al filtro.** `strip_modules()`
   iba linea a linea con una expresion que exige `from '...'` al final, asi
   que de

   ```js
   import { trackEvent, trackMatch,
            trackVote } from './track.js';
   ```

   se iba la primera linea y la segunda quedaba suelta. Ahora los `import` se
   quitan sobre el texto entero antes de recorrerlo.

**Y las rutas pasan a ser absolutas contra produccion.** El archivo lleva el
catalogo dentro, pero NO las 227 fotos de nota —serian 7 MB en base64—, ni la
marca, ni el fondo. Incrustado en otra pagina, `assets/img/notas/rosa.webp` se
resuelve contra ESE dominio y da 404: el resultado salia sin una sola foto.
Ademas el CSS se inlinea en el HTML, asi que sus `url('../img/…')` —relativas
a `assets/css/`— apuntaban un nivel por encima de la pagina.

`BASE` esta al principio del script. Si el dominio de produccion cambia, se
cambia ahi.

**OJO: el embed de la tienda NO es este archivo.** `cacheperfume.com/pages/match`
lleva un **iframe** a `https://cach-match.vercel.app/`, asi que lo que se
despliega llega al embed solo. `cache-match.html` es para mandar por correo o
abrir con doble clic, y ese si es una copia que hay que regenerar a mano.

Comprobado con Chrome sobre el archivo generado: 99% con su parrafo, los
acordes, y las 4 fotos de nota cargando. Cero errores en consola.

## 6 bis. PUSHEAR NO DESPLIEGA

El proyecto de Vercel **no esta conectado a GitHub** (esa integracion pide plan
de pago para este caso). Un `git push` sube el codigo al repositorio y **deja
produccion exactamente como estaba**. Para que un arreglo llegue a
match.cacheperfume.com hay que correr:

```
bash scripts/deploy-vercel.sh
```

Esto se llevo por delante media tarde: se arreglaron cuatro cosas, se
pusheo cada una, y todas seguian fallando en produccion porque nadie habia
desplegado. Si algo "sigue pasando" despues de un arreglo, **lo primero que
hay que mirar es si se desplego**, no el codigo.

El token va en `.vercel-token` (esta en `.gitignore`) o en `VERCEL_TOKEN`. Sin
el, el script no hace nada y lo dice.

**El dominio de produccion es `cach-match.vercel.app`.** Es el unico que tiene
el proyecto: la cuenta de Vercel no tiene ningun dominio propio dado de alta,
y `match.cacheperfume.com` NO apunta aqui. Si alguna vez se prueba ahi y "no
cambia nada", es porque eso lo sirve otra cosa.

**El `.vercelignore` no lo lee este script.** Ese archivo solo vale cuando el
despliegue lo arma Vercel; aqui la lista la hace un `find` del propio script.
Por eso se publicaron una vez los 42 MB de masters de `assets/notas/` pese a
estar listados ahi. Ahora se podan con `-prune`: de 512 archivos a 256, y lo
que sirve el navegador son las 227 webp de `assets/img/notas/`, 5,4 MB.

### El script no corria en macOS

Usaba `sha1sum` y `stat -c%s`, que son de GNU. En macOS `stat -c` no existe:

```
stat: illegal option -- c
```

Y como el script lleva `set -e`, eso mataba el despliegue **en el primer
archivo**. Ahora elige la forma que toque una sola vez, al principio, y sirve
en los dos sistemas. De paso deja fuera los `.DS_Store`, que se subian: 512
archivos pasan a 510.

## 6 quater. La tira de acordes se envuelve en escritorio

Nueve perfumes del catalogo tienen **cinco** acordes. La tira lleva
`overflow-x: auto` con `scrollbar-width: none`, asi que con cinco piezas se
salia **71px por la derecha en una ventana de 1440** y no habia barra. Con el
dedo se desliza; con raton no hay forma. El quinto acorde no existia para quien
entrara desde un ordenador.

En escritorio pasa a `flex-wrap: wrap`. Medido de 960 a 1920px: siempre entran
**cuatro por fila** y la quinta empieza la segunda, porque la tarjeta es un
lienzo de proporciones fijas que escala con `--u`. Por eso el separador de la
quinta se apaga con `nth-child(n + 5)`, que aqui es exacto y no una
aproximacion. Y como el catalogo no pasa de cinco acordes, no hay sexta.

En movil se queda el deslizamiento: ahi el gesto se descubre solo.

## 6 quinquies. El parrafo del resultado desaparecia en el embed

En la tienda salia todo menos la frase que explica POR QUE ese perfume — «Con
lo que nos contaste…». Lo escondia una regla del propio CSS:

```css
@media (min-width: 960px) and (max-height: 780px) {
  .advice { display: none; }   /* lo primero que sobra cuando falta alto */
}
```

En escritorio, con menos de 780px de **alto**, fuera el parrafo. Y el embed es
un iframe mas bajo que la pantalla, asi que caia siempre del lado malo.

**La regla ya no hacia falta.** Medido de 780 a 560px de alto con el parrafo
puesto: el ultimo boton sigue quedando a unos 100px del borde. Nada se salia.
Era de una maqueta anterior, de cuando la tarjeta no escalaba con `vh`.

Lo que hay que aprender de aqui: **esconder contenido "por si no cabe" envejece
mal**. La maqueta cambia, la regla se queda, y el dia que salta se lee como un
fallo y no como una decision — nadie va a buscar un `display: none` a 900
lineas de distancia. Si vuelve a faltar alto, lo que sobra son los margenes.

## 6 sexies. Compartir: por que no hacia nada y como quedo

**No hacia nada por culpa del iframe.** El embed de la tienda lo incrusta con
`allow="clipboard-write"` y **sin `web-share`**. Medido dentro de la pagina:

```
navigator.share                          -> existe
featurePolicy.allowsFeature('web-share') -> false
allowedFeatures()                        -> ['clipboard-write']
```

`navigator.canShare()` NO mira los permisos del marco: responde que si,
`share()` falla con NotAllowedError, y el plan B —descargar el PNG— tambien
esta bloqueado en un iframe de otro dominio. Entre las dos cosas, tocar
Compartir no producia nada.

Dos arreglos, y el segundo es el que hace falta de verdad:

1. **En la tienda**, añadir `web-share` al iframe:
   `allow="clipboard-write; web-share"`. Eso devuelve la hoja de compartir
   nativa del movil. Es cosa del tema de Shopify, no de este repositorio.
2. **Aqui**, no fiarse. Ahora se consulta `allowsFeature('web-share')` antes
   de intentarlo, y cuando no se puede se abre un panel con la imagen:
   descargar en escritorio y «mantén pulsada la imagen» en movil. Funciona en
   todas partes, tambien dentro del iframe.

### La imagen y el texto juntos: solo por Web Share

**Ningun enlace de compartir admite adjuntar un archivo.** `wa.me`,
`twitter.com/intent` y `facebook.com/sharer` llevan texto y direcciones, nada
mas. Es de las plataformas, no de aqui.

El unico camino que manda **el frame generado y el mensaje en un solo envio**
es `navigator.share({ files, text })`, que abre la hoja del sistema. Ya esta
puesto y probado: con el permiso concedido sale `cache-match.png` de ~730 KB
—la pieza 1080x1920— con el texto completo.

**Y hoy no se toma**, porque el iframe de la tienda lleva
`allow="clipboard-write"` y le falta `web-share`. Basta con cambiarlo a:

```html
allow="clipboard-write; web-share"
```

Con eso, tocar Compartir en movil abre la hoja del sistema y WhatsApp recibe
imagen y texto juntos. Sin eso se cae al panel, que solo puede mandar texto.

**Y si no se puede tocar el tema, hay rodeo.** Dentro del marco bloqueado, el
panel enseña arriba un boton macizo, **«Enviar con la imagen»**: abre la MISMA
pantalla con el mismo resultado —el enlace lleva su hash— en una pestaña
propia, donde no hay iframe, el permiso viene dado y la hoja del sistema se
abre sin pedirle nada a nadie. Debajo de los iconos va una linea: «Los de abajo
mandan solo el enlace».

Estaba primero como un enlace pequeño al final y no servia: la gente tocaba el
icono de WhatsApp —que solo puede llevar texto— y le llegaba el mensaje sin la
pieza. **Si la via buena no se ve, no existe.**

Solo sale cuando hace falta: si el marco lo permite, este panel ni llega a
abrirse.

Mientras tanto la primera direccion del mensaje es la ficha del perfume, y esa
si trae `og:image` en Shopify: WhatsApp enseña al menos el frasco como vista
previa.

### El panel de compartir: sin botones que mientan

**No hay barra de redes, y es a proposito.** La hubo —WhatsApp, X, Facebook,
Instagram— hecha con sus enlaces oficiales (`wa.me`, `twitter.com/intent`,
`facebook.com/sharer`). Todos tienen el mismo techo: **llevan texto y
direcciones, nunca un archivo**. Ninguna red admite adjuntos por URL. Asi que
tocar el icono de WhatsApp mandaba el mensaje SIN la pieza, que es justo lo que
la persona esperaba que fuera con el.

**Un boton que promete compartir y manda media cosa es peor que no tenerlo.**

Lo unico que envia imagen y texto JUNTOS es la hoja del sistema
(`navigator.share` con archivos). El panel ofrece eso, y lo demas son dos
utilidades que no prometen nada:

| situacion | que se ofrece |
|---|---|
| se puede compartir con archivos | **no se abre el panel**: va directo a la hoja del sistema |
| dentro de un iframe que lo bloquea | «Enviar con la imagen» → abre el mismo resultado en una pestaña propia, donde si se puede |
| escritorio sin Web Share | «Guarda la imagen y adjúntala donde quieras» |
| siempre | Guardar imagen · Copiar enlace |

**A la politica de permisos solo se le hace caso si CONOCE `web-share`.** Esta
fue la causa de que no saliera nada en Android: `allowsFeature('web-share')`
devuelve `false` cuando el rasgo no esta en la lista del navegador, y eso no
significa «prohibido» sino «no se de que me hablas». Hay navegadores que
comparten perfectamente y no lo tienen registrado. Tomando ese `false` por un
no, se saltaba el camino nativo en navegadores donde funcionaba.

`marcoDejaCompartir()` mira primero `features()`: si `web-share` no esta en la
lista, se ignora la politica y se intenta. Si no le dejan, `share()` lanza y se
cae al panel — que es lo que hay que hacer con una duda: probar.

**Probado los cinco casos:**

| navegador | resultado |
|---|---|
| Android Chrome, politica sin `web-share` | hoja del sistema, 718 KB |
| Android Chrome, politica con `web-share` | hoja del sistema, 718 KB |
| iPhone Safari, sin `featurePolicy` ni `canShare` | hoja del sistema, 718 KB |
| escritorio, `share` si pero archivos no | panel con guardar y copiar |
| navegador sin Web Share | panel con guardar y copiar |

**Con `?debug=1` el panel dice que ve el navegador:** `share`, `canShare`,
archivos, politica, si esta en un marco y si es un navegador incrustado. Cuando
alguien reporta «no me sale nada para WhatsApp», eso lo responde en una linea
desde su propio telefono.

**No exigir `navigator.canShare`.** Se exigia, y dejaba fuera a medio mundo:
Safari tiene `share` desde hace años pero `canShare` **solo desde la 16.4**. En
un iPhone algo mayor se saltaba el camino nativo aunque hubiera funcionado, y
la persona acababa en el panel con solo «guardar» y «copiar» — sin ninguna
forma de mandarlo a WhatsApp. Ahora `canShare` se consulta **solo si esta**, y
como veto, no como requisito: si no se puede, `share()` lanza y se cae al
panel. Probar no cuesta nada; no probar costaba la funcion entera.

**Safari en iPhone no implementa `document.featurePolicy`.** Dentro de un
iframe que bloquea `web-share` no hay forma de saberlo de antemano:
`canShare()` dice que si y solo se descubre al intentarlo, cuando `share()`
lanza `NotAllowedError`. Y ese es justo el caso de la tienda en un iPhone.

Por eso el boton se ofrece igual y, **si falla, se convierte en el rodeo** en
vez de dejar un error y nada mas. Dejar a alguien mirando un boton que no hace
nada es peor que no ofrecerlo.

Cuidado al tocar ese manejador: **es `async`, y pasado el `await` el evento ya
se reciclo**, asi que `e.currentTarget` es `null`. El boton hay que guardarlo
antes. Sin eso el reemplazo no ocurria y no se notaba en ninguna prueba que no
llegara a pulsarlo.

**El mensaje** lleva el perfume por su nombre y su ficha en la tienda:

> Conseguí mi match ideal, es el **Cr7 Fearless**, lo puedes conseguir en Caché
> `cacheperfume.com/products/…`. Descubre cuál es el tuyo en
> `cacheperfume.com/pages/match`.

Los enlaces apuntan a **cacheperfume.com**, no al despliegue: lo que se
comparte tiene que llevar a la tienda. 113 de los 122 perfumes tienen ficha
propia; los otros nueve se quedan sin esa frase en vez de mandar a una pagina
que no existe.

**Lo que desbloquea el camino bueno dentro de la tienda** es una palabra en el
iframe de `sections/match`:

```html
allow="clipboard-write; web-share"
```

Con eso, compartir desde el embed abre la hoja del sistema y WhatsApp recibe el
frame de 1080x1920 y el mensaje en un solo envio. Comprobado simulando el
permiso: entrega `cache-match.png` de ~730 KB con el texto completo.

**La X va FIJA a la ventana, no dentro de la caja.** Estaba dentro y el panel
hace scroll: al desplazarse se iba de vista, y con la imagen por encima se veia
cortada y por detras.

**En escritorio la vista previa va a 64rem y limitada por alto.** La captura de
escritorio es apaisada, y en la caja de 26rem —la buena para la pieza vertical
de movil— salia diminuta.

### Safari no pinta imagenes dentro de `foreignObject`

En iPhone la imagen compartida llegaba con su texto y sus fondos y **sin una
sola foto**: ni el frasco, ni las notas, ni los acordes, ni las alternativas.
Es un fallo viejo de WebKit y no hay forma de rodearlo desde el SVG, ni
siquiera incrustando las fotos como `data:`.

**Asi que no se le pide al SVG que las pinte.** `capturar()` mide donde cae
cada imagen, la quita del clon, rasteriza el SVG —que se queda con lo que si
sabe hacer: texto, fondos y bordes— y despues las dibuja sobre el lienzo con
`drawImage`, que funciona en todas partes. Se respeta el `object-fit` y se
recorta con la forma del contenedor que la recorta en pantalla, que es donde
esta el redondeo y no en la imagen.

**Y hay una pasada mas de texto, por orden de capas.** Como las fotos se pintan
sobre el lienzo ya rasterizado, tapan lo que el SVG hubiera puesto en su sitio:
las etiquetas de la tira —LAUREL, MANZANA ROJA— desaparecian. Se apuntan los
textos que se solapan con alguna imagen, se vacian del clon y se repintan al
final con su tipografia, su separacion entre letras y su sombra.

**La marca del avatar se coloca con numeros.** Iba centrada por un `grid`, y al
convertir el pseudo-elemento en un hijo de verdad quedaba descolgada fuera del
circulo. Ahora va `position:absolute` con left y top calculados.

Si algun dia se añade algo que se pinte ENCIMA de una foto y no sea texto
plano, habra que mirarlo aqui: el orden de capas se rompe en ese punto.

### La imagen ahora es la pantalla, capturada

Antes se dibujaba una pieza aparte de 1080x1920 en canvas
(`share-card.js`), medida contra una maqueta de referencia. El problema no
era como se veia: **vivia en paralelo**. La pantalla se rediseño y la tarjeta
se quedo diciendo «Tu match perfecto», con estrellas doradas y sin los
acordes — nada de lo que la persona acababa de leer. Ese modulo se retira.

`assets/js/captura.js` convierte el resultado TAL COMO SE VE: la maqueta de
escritorio en escritorio y la de movil en movil. Clona el nodo, le pega los
estilos calculados, mete las fotos y la tipografia como `data:`, y lo pinta
en un `<canvas>` a traves de un SVG con `<foreignObject>`. Sin librerias.

**Las tres cosas que hay que saber si se toca:**

- Los estilos hay que **calcularlos y pegarlos uno a uno**. Dentro del SVG no
  existen las hojas de la pagina: un clon a secas sale sin maquetar.
- Las imagenes tienen que ir como `data:`. Una URL externa no carga dentro
  del SVG, y aunque cargara dejaria el canvas contaminado y sin exportar.
- **`foreignObject` no respeta `backface-visibility` ni las rotaciones 3D.**
  La cara de detras de la tarjeta salia ENCIMA y con el texto en espejo, y la
  de delante no salia. Por eso `aplanar()` tira `.face-b` y le quita las
  transformaciones a la de delante. Cualquier efecto 3D que se añada a la
  pantalla habra que aplanarlo ahi tambien.

Se quitan de la captura las estrellas de votar y los botones: una imagen para
WhatsApp con un boton de «Compartir mi match» dentro parece una captura mal
hecha, y las estrellas vacias se leen como una valoracion de cero.

### Lo que la imagen lleva de mas que la pantalla

Dos cosas que existen **solo en la imagen**, porque solo ahi hacen falta:

- **Un margen alrededor** (56px en escritorio, 24px en movil). En pantalla el
  borde de la ventana ya hace de marco; en una imagen suelta, sin el, el
  contenido va pegado al filo.
- **«Lo que nos dijiste»**: las ocho respuestas en dos columnas. En pantalla no
  hacen falta —la persona acaba de contestarlas— pero en una imagen que va a
  ver alguien de fuera son lo que le da sentido al numero: un «87% de
  afinidad» solo no dice con QUE encaja. Y de paso llenan el hueco que quedaba
  bajo los acordes.

Dos detalles de como esta hecho, que no son caprichos:

- **El bloque se añade DESPUES de pegar los estilos.** No tiene pareja en el
  original, asi que el recorrido en paralelo se desalinearia y todo lo que
  viene detras saldria con los estilos del vecino. Por eso lleva sus estilos
  en linea.
- **El alto se MIDE, no se hereda del nodo.** El bloque y el margen cambian
  cuanto ocupa; heredando el alto del original, la imagen salia cortada por
  abajo. Se monta fuera de la vista, se mide y se quita.
- Las respuestas llevan mayuscula **solo en la primera letra**. Con
  `text-transform: capitalize` salia «Día A Día» y «Fresco Y Limpio».

### Los pseudo-elementos NO se clonan

La marca del avatar —el circulo que dice CACHÉ en la cabecera del post— salia
vacia en la imagen compartida. La pagina la pinta con `.post-ava::before` y una
mascara sobre `marca.svg`, y **`cloneNode` copia elementos, no
pseudo-elementos**; los estilos tambien se pegan elemento a elemento. Asi que
todo lo que se dibuje con `::before` o `::after` desaparece de la captura sin
avisar.

`pintarMascaras()` lo arregla: lee el pseudo-elemento del original con
`getComputedStyle(el, '::before')`, se trae el SVG de la mascara, le mete
dentro una regla que lo pinta del `color` que tenia —la mascara solo usa la
silueta, el color lo ponia `currentColor`— y lo cuelga como `<img>` de verdad
en la copia.

**Si algo mas de la pantalla se dibuja con un pseudo-elemento, habra que
mirarlo aqui.** No falla: simplemente no sale.

De paso se quitan de la captura el campo de comentario y el globo de «Deja tu
feedback», que entraron con el panel de comentarios: dentro de una imagen que
se manda por WhatsApp se leen como una captura de pantalla, no como una pieza.

### En movil la imagen es formato historia, 1080x1920

**Recortando la pantalla no se llegaba.** Medido a 342 de ancho, el objetivo
son 608 de alto y la pantalla mide 1008 sin los botones. Quitando el titular,
el «Consíguelo en Caché», el parrafo Y los acordes todavia quedan 761. Lo
unico que cabia era quitar la foto, que es justo lo que se comparte.

Asi que en movil se COMPONE una pieza de 360x640 —que a escala 3 son 1080x1920
exactos— con lo que de verdad vende: la cabecera del post con el avatar y
`cacheperfume`, la foto con su tira de notas, la marca, el nombre, la
afinidad, **la descripcion**, **los acordes con sus ilustraciones**, **los
otros tres que tambien le quedan** y la firma. «Lo que nos dijiste» se queda
solo en escritorio: en una historia ocupa el sitio de lo que interesa a quien
la ve, que es el perfume.

En escritorio se sigue capturando la pantalla tal cual, que ahi si cabe y
queda bien.

**El frasco tambien se dimensiona al final, contra el marco ya medido.** Ocupa
el 88% de su alto, asi que crece cuando hay sitio y nunca se sale. Con un alto
fijo se cortaba: el marco encoge cuando la descripcion es larga y el frasco se
quedaba con la medida de antes.

**El alto de la foto se MIDE al final: se come todo lo que sobre.** Se monta
la pieza, se mide cuanto ocupa el texto y a la foto se le da el resto, con
topes de 170 y 300. Asi la pieza llena siempre los 640 y no queda aire suelto:
una descripcion larga encoge la foto, una corta la agranda — que es justo lo
que se quiere en una historia.

Se probo antes a repartir el sobrante con separadores flexibles a los lados de
los acordes, y no valia: el hueco seguia viendose, solo que partido en dos.

**El frasco se centra en el hueco que deja la TIRA, no en los 360.** La columna
de notas ocupa la izquierda; centrando sobre el ancho total el frasco quedaba
escorado con un claro a la derecha.

**El frasco del match se coloca EXACTAMENTE como los tres de abajo:** caja
`position:relative` e imagen `position:absolute` con `left`, `top`, `width` y
`height` en pixeles. Nada de flex, nada de `transform`, nada de `auto`.

Costo tres vueltas llegar aqui, y la leccion es una: **en el movil de la
tienda solo sobrevive lo que va con numeros.** Con `width:auto` la imagen
salia de tamaño cero; con `translate(-50%,-50%)` se iba fuera del recorte;
centrando con flex tampoco aparecia. Los tres frascos de abajo salieron bien
desde el primer dia, y son los unicos que estaban puestos asi. Cuando algo de
la pieza no salga, copiar como estan hechos ellos.

**El frasco del match lleva ancho Y alto en pixeles, nunca `auto`.** Es lo que
de verdad hacia que no saliera en movil: el rasterizador necesita conocer el
tamaño natural de la imagen para resolver un `width: auto`, y cuando no lo
conoce lo resuelve a CERO — la imagen esta, ocupa nada, no se ve. La pista
estuvo siempre delante: los tres frascos de abajo salian bien, y esos llevan
ancho y alto puestos a mano. La proporcion se saca del frasco que ya esta
cargado en la pantalla, asi que no hay que esperar a que descargue nada.

**Regla de la pieza: nada de `auto` y nada de `transform`.** Todo con medidas
explicitas y colocado con flex. Lo que se deje al navegador es lo que se
pierde al rasterizar, y se pierde en silencio.

**El frasco del match se centra con FLEX, nunca con `transform`.** Esa fue la
causa de que no cargara en movil: las transformaciones se pierden al
rasterizar en algunos navegadores, y sin el `translate(-50%,-50%)` la imagen
se iba fuera del marco recortado. La pista estaba en que los tres frascos de
abajo SI salian: esos no llevan transform. Regla para la pieza: nada de
transformaciones, se colocan las cosas con flex.

**El texto lleva `overflow: hidden` de red.** Con cuatro acordes —los hay— el
rotulo «También te quedan» caia encima de las etiquetas. Ahora, si un perfume
trae mas de lo previsto, lo de abajo se recorta en vez de montarse.

**Los otros tres van con su foto.** Sin ellas quedaba un hueco blanco enorme
entre los acordes y el pie: la pieza mide 640 fijos y el texto no llegaba a
llenarlos. Tres frascos mas lo llenan y de paso enseñan producto, que es de lo
que va la imagen.

**Si una foto no se deja descargar, hay un segundo camino.** `aDatos()` prueba
primero con `fetch` y, si falla, carga la imagen como `<img crossOrigin>` y la
saca de un canvas. Hay navegadores —Safari en iPhone sobre todo— donde el
`fetch` a otro dominio falla aunque la imagen se este viendo en pantalla, y
entonces el frasco desaparecia de la imagen compartida y quedaba un hueco
blanco. Se reporto desde un movil mientras en escritorio salia bien.

**El avatar se CLONA de la pantalla, no se construye.** Un `<img>` con
`marca.svg` puesto a mano no llega a rasterizarse dentro del SVG. Clonando el
elemento de verdad, `pintarMascaras()` lo reconoce y le cuelga el SVG ya
coloreado — el mismo camino por el que sale bien en escritorio.

**Tres cosas que costaron y conviene no repetir:**

- **El clon de `.post-shot` no vale dentro del SVG.** El frasco desaparecia y
  la tira de notas cambiaba de tamaño. Ese bloque trae `mix-blend-mode`,
  unidades de contenedor (`cqw`) y posiciones que dependen de su sitio en la
  pantalla. La foto de la historia se construye a mano, con medidas fijas.
- **`mix-blend-mode` se rasteriza a NADA dentro del SVG.** Las fotos de frasco
  llevan `multiply` para quitarse el recuadro blanco. En la captura de la
  pantalla funciona; en una pieza compuesta hay que apagarlo **en ese
  elemento** y poner el fondo blanco. Se probo a apagarlo para toda la
  captura y fue peor: el escritorio salio con un rectangulo blanco detras del
  frasco.
- **`position: fixed` en el nodo de origen deja el canvas vacio.** El clon
  heredaba el `fixed` del banco donde se monta la pieza, salia del flujo, el
  envoltorio medía cero y `toBlob` devolvia null. El error, «canvas vacio», no
  apuntaba a nada de esto. `capturar()` ahora fuerza `position: static` en la
  raiz del clon.

Las medidas de la pieza estan ajustadas al hueco de 640: foto 256, frasco 218,
notas de 58x50. Al tocar una hay que mirar que la firma siga saliendo — con la
foto a 286 se salia por abajo, recortada por el `overflow`.

Medido: escritorio 2782x1830, movil 1080x1920 exactos. Comprobado ademas que
en pantalla no aparece nada de esto: se compone aparte, nunca en el DOM real.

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
- **Ninguna cifra que vea el cliente se escribe a mano.** Los hints y los
  motivos del resultado salen de `catalog.json` en vivo, así que cambian solos
  al reconstruir. Si aparece un número literal en un texto de `questions.js`
  que no venga del catálogo, es deuda: ese es el mecanismo exacto por el que el
  hint de «salir de noche» acabó prometiendo cuatro acordes que casi no
  tenemos.
- **Una opción sin catálogo detrás se apaga, no se esconde.** Desaparecer una
  opción que estaba hace un momento se lee como un fallo de la página. Y la
  pregunta de si hay catálogo se la hace al inventario (`catalogoDe`), nunca a
  una lista de casos escrita a mano.
- **El HTML de la portada tiene que traer ya los valores finales.** El `<h1>`
  decía «Nueve preguntas» y el total de perfumes iba vacío; el JS los corregía
  al terminar el fetch de `catalog.json`, así que se veía el número viejo y el
  salto. Regla: lo que dependa solo de `questions.js` se escribe **antes** del
  `await` (no hace falta la red), lo que dependa del catálogo se sella en
  `index.html` desde `build-catalog.py` — `sellar_portada()` — y el JS solo
  reescribe el nodo **si cambió**. Tocar el nodo con el mismo texto también
  repinta. El separador de millar del sello es el de `toLocaleString('es-MX')`,
  que es **coma**: con punto volvería el parpadeo pasando de mil perfumes.

- **Antes de quitar o reordenar opciones de una pregunta, mirar `legacy`.** El
  enlace compartido codifica la posición, no el valor.

### Comprobación rápida de que nada se descuajeringó

```
node --check assets/js/engine.js assets/js/questions.js assets/js/ui.js
python3 scripts/build-catalog.py          # reconstruye y reporta repartos
```

Y que la portada no parpadee — el HTML servido y el DOM ya cargado tienen que
decir lo mismo; si difieren, eso es exactamente lo que ve el usuario:

```
curl -s localhost:8000/index.html | grep data-catalog-count
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --virtual-time-budget=6000 --dump-dom http://localhost:8000/index.html \
  | grep data-catalog-count
```

Y que las 22 opciones siguen completas y **sin cifras**:

```js
// node -e, importando questions.js
for (const q of QUESTIONS) for (const o of q.options) {
  if (o.hint && /\d/.test(o.hint))             faltan.push('hint con cifra: ' + o.value);
  if (o.value !== 'none' && !LABELS[o.value])   faltan.push('sin label: '      + o.value);
}
```

`LABELS` sí es obligatorio en todas: de ahí salen el resumen del perfil, el
aviso y el motivo. El `hint` no, porque «Para quién» no lleva.
