#!/usr/bin/env python3
"""
Sustituye los datos de plantilla del deck por los datos reales de Fragrantica.

El CSV original venia con notas y acordes asignados por plantilla: 705 productos
compartian notas identicas y 316 productos de 111 marcas distintas compartian
las mismas 9 etiquetas. Eso hacia que el motor midiera un catalogo inventado.

Este modulo reemplaza, para los 111 perfumes verificados a mano:
  - notes   <- notas reales
  - accords <- acordes reales
  - la etiqueta de presencia (soft/medium/strong/intense) <- estela real
  - las etiquetas de estilo y clima <- derivadas de los acordes reales

Precedencia de la presencia: tag-corrections.tsv (revision del equipo, que olio
el perfume) gana sobre Fragrantica, y Fragrantica gana sobre la plantilla.
"""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "fragrantica-data.tsv")

PRESENCE = {"soft", "medium", "strong", "intense"}

# Sinonimos que se colaron al transcribir: se normalizan a una sola forma.
CANON = {
    "especias": "especiado", "afrutado": "frutal", "marino": "acuatico",
    "acuático": "acuatico", "almizclado": "limpio", "cálido": "calido",
    "amaderado": "amaderado", "cítrico": "citrico", "aromático": "aromatico",
}

# Los 84 acordes de Fragrantica, al vocabulario que ya usa el motor.
ACORDE_FRAGRANTICA = {
    "woody": "amaderado", "citrus": "citrico", "aromatic": "aromatico",
    "sweet": "dulce", "fruity": "frutal", "powdery": "atalcado",
    "floral": "floral", "warm spicy": "especiado", "white floral": "floral",
    "fresh spicy": "especiado", "amber": "ambarado", "vanilla": "vainilla",
    "musky": "limpio", "green": "verde", "rose": "rosa", "fresh": "fresco",
    "patchouli": "amaderado", "leather": "cuero", "earthy": "amaderado",
    "aquatic": "acuatico", "lavender": "aromatico", "oud": "oud",
    "iris": "atalcado", "yellow floral": "floral", "soft spicy": "especiado",
    "balsamic": "ambarado", "tropical": "tropical", "violet": "floral",
    "ozonic": "acuatico", "animalic": "cuero", "tuberose": "floral",
    "marine": "acuatico", "herbal": "aromatico", "caramel": "caramelo",
    "cinnamon": "especiado", "smoky": "ahumado", "mossy": "chipre",
    "almond": "almendra", "tobacco": "tabaco", "coconut": "coco",
    "lactonic": "cremoso", "honey": "dulce", "aldehydic": "atalcado",
    "nutty": "almendra", "cherry": "cereza", "cacao": "cacao",
    "coffee": "cafe", "salty": "salado", "anis": "especiado",
    "chocolate": "cacao", "rum": "dulce", "whiskey": "dulce",
    "mineral": "salado", "cannabis": "verde", "camphor": "aromatico",
    "champagne": "frutal", "conifer": "verde", "beeswax": "dulce",
    "sand": "salado", "savory": "especiado", "wine": "frutal",
    "vodka": "fresco", "coca-cola": "dulce", "soapy": "limpio",
    "alcohol": "fresco", "sour": "citrico", "bitter": "verde",
    "gourmand": "gourmand", "creamy": "cremoso", "spicy": "especiado",
    "oriental": "ambarado", "spice": "especiado",
    # sin equivalente util: metallic, vinyl, asphault, clay, terpenic,
    # plastic, hot iron, oily, rubber, paper, gasoline, industrial glue,
    # brown scotch tape. Se descartan en vez de forzarlos.
}

# Etiquetas de estilo que lee el motor (VOCAB.style en engine.js) y los
# acordes que las justifican.
STYLE = {
    "fresh":    {"fresco", "citrico", "acuatico", "verde", "aromatico", "tropical"},
    "clean":    {"limpio", "atalcado", "salado"},
    "sweet":    {"dulce", "cereza", "caramelo"},
    "fruity":   {"frutal", "coco"},
    "floral":   {"floral", "rosa", "atalcado", "chipre"},
    "woody":    {"amaderado", "cuero", "tabaco", "incienso", "oud", "ahumado"},
    "gourmand": {"gourmand", "cremoso", "cafe", "café", "cacao", "vainilla",
                 "caramelo", "almendra", "coco"},
    "amber":    {"ambarado", "calido"},
}

# Clima. Un acorde puede empujar a dos climas contiguos; ninguno a los tres.
CLIMATE = {
    "heat": {"fresco", "citrico", "acuatico", "verde", "aromatico", "tropical",
             "limpio", "salado"},
    # "amaderado" y "aromatico" quedan fuera a proposito: el primero esta en 49
    # de 111 perfumes y el segundo ya empuja a "heat", asi que incluirlos hacia
    # que 96 de 111 dijeran "templado" y la pregunta de clima no separara nada.
    "warm": {"floral", "frutal", "rosa", "atalcado", "especiado", "cereza",
             "coco"},
    "cool": {"ambarado", "gourmand", "cuero", "tabaco", "oud", "incienso",
             "ahumado", "calido", "chipre"},
    # Lo goloso (gourmand, vainilla, cafe, caramelo, cremoso, almendra) se
    # saco de "frio" porque ya lo lee la pregunta de caracter: con ellos
    # dentro, "Frio" y "Calido" apuntaban al mismo perfume el 92% de las
    # veces y una de las dos preguntas sobraba. Sin ellos, 59%.
    # "dulce" no entra en "cool": un frutal dulce es de calor, no de frio.
    # Incluirlo empujaba a 22 perfumes a reclamar los tres climas a la vez.
}

# Las CLAVES (woody, sweet...), que son las etiquetas que lee el motor. Tomar
# aqui los valores -- los acordes en español -- dejaba las etiquetas de estilo
# de la plantilla sin borrar, mezcladas con las derivadas: Odyssey Marshmallow
# figuraba como amaderado sin tener una sola nota de madera.
ALL_STYLE = set(STYLE) | {"elegant"}   # "elegant" ya no se deriva: se borra
ALL_CLIMATE = set(CLIMATE)


def canon(a):
    a = a.strip().lower()
    return CANON.get(a, a)


def sin_repetir(acordes):
    """Quita repetidos conservando el ORDEN, que es la dominancia.

    Los repetidos no vienen de la fuente: los crea canon(). Bahamas trae
    "acuático, frutal, fresco, marino" y marino -> acuatico, asi que acababa
    con acuatico dos veces; Jovan trae "almizclado, limpio, atalcado" y
    almizclado -> limpio. En pantalla salia el chip duplicado, y el parrafo
    del resultado llego a decir "huele limpio sobre limpio".

    Se queda la PRIMERA aparicion: los acordes vienen de Fragrantica
    ordenados por dominancia y el primer puesto es el que se huele.
    """
    visto, fuera = set(), []
    for a in acordes:
        if a in visto:
            continue
        visto.add(a)
        fuera.append(a)
    return fuera


def leer(path=DATA):
    filas = {}
    for line in open(path, encoding="utf-8"):
        if line.startswith("#") or line.startswith("part\t") or not line.strip():
            continue
        part, notas, acordes, estela, fuente = line.rstrip("\n").split("\t")
        filas[part] = {
            "notes":   [n.strip() for n in notas.split(",") if n.strip()],
            "accords": sin_repetir([canon(a) for a in acordes.split(",") if a.strip()]),
            "estela":  estela.strip(),
            "fuente":  fuente.strip(),
        }
    return filas


def estilos(accords):
    """Etiquetas de estilo que el perfume se gana por sus acordes reales."""
    a = set(accords)
    return {tag for tag, disparan in STYLE.items() if a & disparan}


def climas(accords):
    """Climas donde el perfume funciona de verdad."""
    a = set(accords)
    hits = {c for c, disparan in CLIMATE.items() if a & disparan}
    if hits >= {"heat", "cool"}:
        # aguanta calor y frio: templado esta en medio, no puede quedar fuera.
        # Quedarse con los tres no es un fallo: el motor divide el credito por
        # el numero de valores reclamados, asi que un versatil real pierde
        # frente a un especialista, que es justo lo que queremos.
        hits.add("warm")
    return hits or {"warm"}


def aplicar(producto, fila, presencia_revisada=None):
    """Devuelve el producto con notas, acordes y etiquetas reales."""
    producto["notes"] = list(fila["notes"])
    producto["accords"] = list(fila["accords"])

    presencia = presencia_revisada or fila["estela"]
    base = [t for t in producto.get("tags", [])
            if t not in PRESENCE and t not in ALL_STYLE and t not in ALL_CLIMATE
            and t not in OCCASION_TAGS and t not in RISK_TAGS]
    # Clima y duracion VOTADOS (Fragrantica) mandan sobre los deducidos de los
    # acordes cuando la fila los trae; ver build-catalog.climas_votados.
    clima = fila.get("climas") or climas(fila["accords"])
    tags = (set(base) | {presencia} | estilos(fila["accords"])
            | clima | ocasiones(fila["accords"], presencia, fila.get("noche"))
            | riesgos(fila["accords"], presencia, producto.get("school")))
    producto["tags"] = sorted(tags)
    producto["fragSource"] = fila["fuente"]
    # `conc` se conserva tal cual: es un hecho del frasco y se le muestra al
    # cliente. `lasts` es como se comporta, y es lo que usa el motor.
    producto["lasts"] = fila.get("lasts") or duracion(fila["accords"], presencia, producto.get("conc"))
    return producto


# ------------------------------------------------------------ ocasion -----
# Las etiquetas de ocasion del CSV tambien venian de plantilla: marcaban
# "daily" en 95 de 111 perfumes y dejaban a 9 sin ninguna ocasion, asi que
# "oficina" y "fiesta" solo se cumplian la mitad de las veces. Aqui se
# derivan de la estela y los acordes reales, que es informacion que si
# distingue un perfume de otro.

NOCTURNO = {"oud", "cuero", "tabaco", "ahumado", "incienso"}
# Lo amable se puede llevar cualquier dia; lo sobrio es lo que funciona en
# una oficina; el azucar es justo lo que ahi sobra.
AMABLE = {"fresco", "citrico", "frutal", "dulce", "floral", "limpio",
          "acuatico", "cremoso", "tropical", "coco", "cereza", "rosa"}
SOBRIO_OFICINA = {"fresco", "citrico", "limpio", "aromatico", "amaderado",
                  "verde", "atalcado", "chipre", "salado", "acuatico"}
AZUCAR = {"dulce", "frutal", "gourmand", "cremoso", "caramelo", "cereza",
          "coco", "cacao"}
DULCE = {"gourmand", "dulce", "cremoso", "vainilla", "caramelo", "cafe",
         "café", "cacao", "almendra", "cereza", "ambarado"}
# Lo que acerca a alguien: calidez y cuerpo, no dulzor a secas.
# Cita y fiesta se separan por el color del perfume, no por su volumen:
# la cita es calidez clara y cercana, la fiesta es densidad oscura. Cuando
# las dos leian los mismos acordes daban el mismo perfume el 72% de las
# veces; asi, el 44%.
MAGNETICO = {"ambarado", "gourmand", "vainilla", "caramelo", "cremoso",
             "floral", "rosa", "cereza", "almendra"}
# Lo que se pone la gente para salir de noche: densidad, no volumen.
FIESTA = {"oud", "cuero", "tabaco", "ahumado", "incienso", "cafe", "café",
          "cacao", "ambarado"}


#: Dia o noche por los votos de Fragrantica: r = (noche - dia) / (noche +
#: dia). La comunidad vota "dia" mucho mas que "noche" (la mediana del
#: catalogo es -0,19), asi que el corte no esta en 0. Entre los dos cortes el
#: perfume vale para las dos cosas, como templado en el clima.
DIA_CORTE, NOCHE_CORTE = -0.15, -0.05
#: La cita es de tarde-noche, no de noche cerrada: ni lo que se usa casi
#: solo de dia ni lo mas nocturno. Sin el tope de arriba "cita" y "noche"
#: daban el mismo #1 el 57% de las veces; con la banda, el 40%, y las dos se
#: siguen cumpliendo (87% y 86%). Medido con el banco exhaustivo.
CITA_MINIMO, CITA_MAXIMO = -0.5, 0.1


def ocasiones(accords, estela, noche=None):
    """Ocasiones donde el perfume funciona, segun estela y acordes reales.

    `noche` es el reparto de votos dia/noche (ver build-catalog.noche_votada).
    Si viene, dia y noche salen de ahi y no de los acordes."""
    a = set(accords)
    if noche is not None:
        return ocasiones_votadas(a, estela, noche)
    suave = estela in ("soft", "medium")
    fuerte = estela in ("strong", "intense")
    hits = set()

    # Diario y trabajo tienen que poder llevar a sitios distintos. Con las
    # reglas anteriores los 53 perfumes de trabajo eran TODOS tambien de
    # diario y ninguno era solo de trabajo: elegir "trabajo" no te llevaba a
    # ningun perfume nuevo, solo estrechaba. Ahora hay 20 que son solo de
    # diario y 9 que son solo de trabajo.
    #
    # Diario: algo amable, que se pueda llevar sin pensarlo.
    if suave and (a & AMABLE) and not (a & NOCTURNO) and "gourmand" not in a:
        hits.add("daily")
    # Trabajo: sobriedad, no suavidad. Un amaderado seco con cuerpo funciona
    # en una oficina; un frutal dulce y discreto, no.
    if (a & SOBRIO_OFICINA) and not (a & NOCTURNO) and not (a & AZUCAR) \
            and estela != "intense":
        hits.add("office")
    # Cita: calidez con cuerpo. Con "dulce" a secas la cita abarcaba 76 de
    # los 111 perfumes -- dos tercios del catalogo -- y no llevaba a ningun
    # perfume que no se alcanzara por otro camino.
    if (a & MAGNETICO) and estela in ("medium", "strong", "intense") \
            and "citrico" not in a:
        hits.add("date")
    # Fiesta y noche: el perfil, no la proyeccion. Derivarlo de la estela
    # hacia que esta opcion fuera un duplicado de "que pregunten que traes"
    # (83% de solapamiento) y que no llevara a ningun perfume propio.
    if (a & FIESTA) and estela != "soft":
        hits.update(("party", "night"))

    if not hits:
        # sin senal clara: la ocasion la marca la estela y nada mas
        hits.add("daily" if suave else "night")
    return hits


def ocasiones_votadas(a, estela, noche):
    """Dia y noche por votos; la cita sigue saliendo del perfil.

    Con los acordes "dia a dia" lo reclamaba el 79% del catalogo y casi no
    filtraba, y la regla de la cita excluia cualquier perfume con un acorde
    citrico: "citrico + cita" daba CERO perfumes. Fragrantica no vota citas,
    asi que la cita se queda en calidez con cuerpo, pero sin esa exclusion y
    con la condicion de que caiga en la franja de tarde-noche (oct. 2026)."""
    hits = set()
    # por debajo de DIA_CORTE es de dia, por encima de NOCHE_CORTE de noche,
    # y en medio de las dos
    if noche < NOCHE_CORTE:
        hits.add("daily")
    if noche > DIA_CORTE:
        hits.update(("party", "night"))
    if (a & MAGNETICO) and estela in ("medium", "strong", "intense") \
            and CITA_MINIMO <= noche <= CITA_MAXIMO:
        hits.add("date")
    return hits


OCCASION_TAGS = {"daily", "office", "date", "party", "night"}


# ------------------------------------------------------------- riesgo -----
# "safe / premium / designer" eran etiquetas comerciales del CSV y estaban
# casi vacias: 8 productos premium y 3 designer sobre 111, asi que quien
# pedia "algo mas sofisticado" se quedaba sin catalogo el 69% de las veces.
# Peor: la tercera opcion apuntaba a "strong/intense", las mismas etiquetas
# que usa la pregunta de presencia, con lo que dos preguntas median lo mismo.
#
# Aqui el riesgo se lee del perfil olfativo, que es lo que de verdad lo
# decide: lo complaciente, lo elaborado y lo polarizante.

# "dulce" no entra en complaciente ni "amaderado"/"aromatico" en elaborado:
# son los tres acordes mas frecuentes del catalogo y los hacian reclamar a
# 92 de 111 perfumes, o sea, no decir nada.
COMPLACIENTE = {"fresco", "citrico", "limpio", "floral", "frutal",
                "acuatico", "atalcado", "cremoso", "coco", "tropical", "rosa"}
ELABORADO = {"chipre", "atalcado", "incienso", "ambarado", "especiado",
             "verde", "salado"}
POLARIZANTE = {"oud", "cuero", "tabaco", "ahumado", "cafe", "café", "cacao",
               "gourmand", "incienso", "almendra"}

RISK_TAGS = {"safe", "premium", "designer", "bold"}


def riesgos(accords, estela, escuela):
    """Que tan arriesgado es el perfume, segun su perfil real."""
    a = set(accords)
    hits = set()
    # El riesgo es el OLOR (comun o polarizante), no cuanto se nota: la
    # estela tiene su propia pregunta. Con ella aqui, ningun perfume que
    # proyecta podia ser "seguro" y quien pedia las dos cosas no tenia
    # respuesta (oct. 2026, catalogo completo).
    if (a & COMPLACIENTE) and not (a & {"oud", "cuero", "ahumado"}):
        hits.add("safe")
    # sofisticado: perfil elaborado, o una casa de diseñador, que es donde
    # el cliente busca ese registro
    if (a & ELABORADO) or escuela == "designer":
        hits.add("premium")
    if a & POLARIZANTE:
        hits.add("bold")
    return hits or {"safe"}


# ----------------------------------------------------------- duracion -----
# La pregunta "¿cuanto quieres que te dure?" leia la etiqueta del frasco
# (EDT / EDP / Parfum), que es un mal proxy: el 38% de los EDP del catalogo
# tienen perfil ligero y el 30% de los EDT tienen perfil pesado. Clinique
# Happy Heart es EDP y es un acuatico que se va; Bharara Rome Imagine es EDP
# y es un citrico. Uno de cada cuatro perfumes estaba clasificado al reves.
#
# Lo que hace durar un perfume esta en el fondo, no en la etiqueta. Aqui se
# combinan las tres señales que si lo deciden: los acordes de fondo, la
# concentracion (que cuenta, pero no manda) y la estela medida.

FONDO = {"ambarado", "oud", "cuero", "tabaco", "incienso", "ahumado",
         "vainilla", "caramelo", "gourmand", "cremoso", "cafe", "café",
         "cacao", "almendra", "amaderado", "chipre", "atalcado", "dulce"}
VOLATIL = {"citrico", "acuatico", "verde", "fresco", "aromatico", "salado",
           "tropical", "limpio"}


def duracion(accords, estela, conc):
    """'lasting' o 'light', segun como se comporta el perfume en la piel."""
    a = set(accords)
    puntos = len(a & FONDO) * 2 - len(a & VOLATIL)
    if conc in ("lasting", "max"):
        puntos += 1
    elif conc == "light":
        puntos -= 1
    if estela in ("strong", "intense"):
        puntos += 1
    elif estela == "soft":
        puntos -= 1
    # El umbral se calibro midiendo: con 2 el catalogo quedaba en 33 ligeros
    # y 78 duraderos, y al haber tan pocos ligeros siempre ganaba el mismo
    # (un perfume se llevaba el 8% de todos los perfiles). Con 3 el reparto
    # es 47/64, el share maximo vuelve al 6% y "ligero" se cumple el 76% de
    # las veces en vez del 61%.
    return "lasting" if puntos >= 3 else "light"
