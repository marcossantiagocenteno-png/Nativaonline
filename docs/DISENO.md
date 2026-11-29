# Nativa Online — documento de diseño

> Este documento manda sobre el código. Si el código lo contradice, el código está mal.
> Toda sesión de trabajo (humana o con Claude) empieza leyendo esto.
> Estado actual del proyecto (etapas, arquitectura, pendientes, requisitos para publicar, próxima etapa): `docs/ESTADO.md`.

---

## 1. La tesis

La misión del juego es **proteger el Bosque Eterno**. No hay misiones encadenadas,
no hay botín, no hay barras de experiencia. Se cuida: animales, plantas, nativas.
Se ahuyenta cazadores, se desarman trampas, se equilibran especies, se pelea con
los lobos de la niebla cuando no queda otra.

Consecuencia de diseño, no negociable: **el mundo es el contenido**. Lo que hay
que construir no son enemigos ni objetos, es una simulación que se desequilibra
sola. Si la simulación respira, el juego existe aunque no haya nada más.

---

## 2. La regla de los números ocultos

El motor tiene dos capas y **la de abajo nunca le habla al jugador**.

- **Capa de simulación**: calcula daño, durabilidad, heridas, hambre, frío, veneno,
  poblaciones. Trabaja con números.
- **Capa sensorial**: es lo único que el jugador percibe. Traduce todo a cuerpo y
  mundo: la nativa cojea, el arco se siente flojo, la respiración se acorta, la
  lanza se traba al clavarse, el agua está más fría que ayer.

Nunca aparece un número de daño, de vida, de defensa ni de durabilidad. Ni en la
interfaz, ni en un menú, ni en un mensaje. Las armas y armaduras **casi no se
diferencian en daño**; se diferencian en cuánto duran. El jugador tiene que darse
cuenta solo.

Si un día aparece un `32/50` en pantalla, el juego dejó de ser este juego.

---

## 3. Las nativas

Dos clases, sin estadísticas visibles:

| | arma | ritmo | defensa |
|---|---|---|---|
| **Guardiana** | arco, flecha y daga | rápida | poca |
| **Centinela** | lanza, escudo y armadura | lenta | mucha |

La diferencia se siente al moverse y al recibir un golpe, nunca se lee.

**La muerte es permanente.** Se muere y se empieza de nuevo.

Estados del cuerpo, todos sensoriales y ninguno severo de más: heridas, veneno,
calor, frío, hambre.

---

## 4. Lumivaâri

La comunicación con NPC y con otros jugadores es **muy limitada** y ocurre en
Lumivaâri. El jugador aprende el significado de las palabras jugando; sin
entenderlas no puede intercambiar objetos.

Regla para que sea un acertijo y no un muro: **cada palabra entra con una pista no
verbal**. La NPC señala el objeto, lo levanta, lo ofrece, mira al cielo. Si la
palabra llega sola, el jugador abandona.

El jugador tiene un glosario que se llena solo con lo que va deduciendo.

---

## 5. La luz de lunas

**Se borró todo el sistema de astros** (decisión de Marcos, 22/11): no hay día ni noche,
sol, lunas que se muevan, fases, eclipses, estaciones, calendario, mareas, lluvia,
tormentas, relámpagos ni niebla por hora, y tampoco la ventana de astros ni el reloj de
la pantalla. Los archivos `astro.js`, `cielo.js`, `mareas.js`, `clima.js` y `astros.js`
dejaron de existir. La razón: de noche el juego se tapaba en negro y ya no se veía
nada que jugar.

**Toda la luz del juego está en `src/luz-de-lunas/luz.js`** (carpeta con guiones y sin
espacios para que el enlace del cargador no se rompa). Es una sola tabla, `LUZ_LUNAS`:
cantidad de luz y tono, dirección y largo de las sombras, el brillo fijo que se
refleja en el agua quieta, cuántas estrellas se reflejan y si hay luciérnagas. **Desde
el 22/11 la luz es de día** (pedido de Marcos): toda la luz, tono apenas cálido, sombras
cortas hacia el este, sin estrellas ni luciérnagas. Los valores de la luz de noche
anterior quedan anotados en el comentario de cabecera de `luz.js`. Se cambia la tabla y cambia el juego; nada
más decide la luz. Todo el dibujo lee `NV.luz` (ya multiplicada por la cantidad) y las
sombras de los paneles leen `NV.LUZ_LUNAS.sombra`. `NV.cieloEnPalabras()` devuelve una
sola frase.

**Lo que queda del clima es el viento: un motor global** (`src/mundo/viento.js`, `NV.viento`).
Un solo sistema que da dirección (siempre de ESTE a OESTE; x crece al este, así que empuja a
-x), intensidad local, velocidad de la corriente y fase del ciclo. Pasto, árboles, hojas, polvo
y chispas lo consultan; nada tiene viento propio. Ciclo de 20 s que se repite sin saltos:
**0-12 s calma** (quieto; cada 4 a 8 s un grupito disperso se inclina apenas), **12-15 s brisa**
(sube a 0,30), **15-18 s ráfaga** (máximo, con una onda que cruza el terreno), **18-20 s
reposo** (baja hasta 0). La corriente viaja: lo que está más al este recibe cada fase antes, y
cada sector de 1,7 m tiene su intensidad y su desfase. El perfil elegido es el **A, muy sutil y
natural** (los perfiles B y C siguen en la demo). Cada tipo de vegetación se registra con sus
propiedades (`NV.viento.registrar(nombre,{amp,lag,inercia,expo,oscila})`): pasto, tronco, rama,
hoja, arbusto, flor y cultivo ya existen, y un tipo nuevo no toca el motor. Lo pesado llega tarde
y no se detiene de golpe. La demo para comparar está en `preview/viento.html`. Reloj: `NV.tViento`,
en segundos, lo suma el tictac del juego. El pasto parte de la textura aprobada y el viento solo
la inclina hacia el oeste, nunca hacia el este. Lo demás —lluvia, niebla, mal tiempo— no existe,
y el mar está siempre en calma. Las hojas caen como en primavera y derivan hacia el oeste; las
luciérnagas salen siempre sobre el pasto.

**Cómo se probó.** Las pruebas del sistema viejo se borraron (`astro`, `eclipses`,
`tormenta`, `mareas-clima`; la hoguera de `niebla-fuego` pasó a `hoguera.js`). Las demás
dejaron de fijar la hora. Si se vuelve a un sistema de luz con hora, esta sección es el
lugar donde hay que escribirlo otra vez.

## 6. El sandbox

El mundo corre sin el jugador. Los NPC tienen tareas propias de mantenimiento del
bosque y las cumplen o no: *la general Myrella Robles lidera un ataque contra los
lobos de la niebla en el sector tal*.

Consecuencias reales:

- Los animales **pueden extinguirse**.
- Si nadie frena a los lobos, **la niebla avanza**, cubre el bosque y llega a la
  ciudad.
- Si eso pasa, el servidor se apaga un día y todo se reinicia.

**Pendiente de decidir:** qué sobrevive al reinicio. Un reinicio que borra todo
castiga; uno que deja huella —ruinas, memoria del bosque, nativas que nacen
sabiendo algo— construye mitología.

---

## 7. El mapa por paneles

El mundo es una cuadrícula de paneles de **100 × 100 metros**. El claro es el
**0:0**. Se nombran con ejes cartesianos: **x crece al este, y crece al norte**.

```
              (0:1) norte
   (-1:0) oeste   [0:0] claro   (1:0) este
              (0:-1) sur
```

Hacia adentro del código la y crece al sur, que es como se dibuja la pantalla.
Las dos coordenadas conviven y se traducen en un solo lugar: `src/mundo/paneles.js`.

**El ruido se muestrea en coordenadas del mundo, no del panel**, así que el
terreno cruza las costuras sin un escalón. Medido en el borde oeste del claro:
cero cambios de tipo en 27 puntos de la juntura.

Los cinco paneles de prueba:

| | nombre | qué hay |
|---|---|---|
| **0:0** | El claro | pasto, arroyo con brazo al este, la hoguera |
| **-1:0** | El bosque viejo | árboles un 55% más altos, un lago, cuatro ruinas de muro, el árbol místico, y una pared de roca viva en el borde oeste que cierra el mundo |
| **1:0** | El acantilado | el brazo del arroyo se ensancha y ahonda hasta el filo. De tierra adentro al mar: tierra pelada, el filo de roca, **el vacío de la caída**, la rompiente y el mar abierto |
| **0:1** | El filo del desierto | bosque frondoso y un corte abrupto, serpenteante, a dunas |
| **0:-1** | Los pinos fríos | pinos que ralean hacia el sur —148 en la mitad norte contra 3 en la sur— y nieve que gana terreno |

**Dos senderos cruzan el mundo entero**, uno de este a oeste y otro de norte a
sur, y se cortan en el claro. Están definidos en coordenadas del mundo, así que
pasan de un panel al siguiente sin juntura: medido, cero desajustes en la costura.
Son de tierra pisada en el medio y de hierba gastada en los bordes, que es como se
hace un sendero de verdad: no lo dibuja nadie, lo gasta el que pasa. Ningún árbol
nace encima. **Donde el sendero cruza el arroyo del claro, el fondo sube y hay un
vado**; en el acantilado no, porque allá el río ya es ancho y hondo y cortar el
paso es lo que corresponde.

**La proporción de pasto largo se mezcla en las costuras.** Cada bioma quería la
suya (`UMBRAL_G` en `generar.js`: 0,38 el desierto, 0,56 los pinos, 0,44 el bosque
viejo...) y entre dos paneles saltaba en seco: la costura del desierto tenía un
escalón de 48,8 puntos de pasto largo, peor que cualquier punto natural del prado
(el máximo medido dentro de un panel es 37,5). Ahora el umbral de cada panel es el
suyo en el centro y se acerca al del vecino en los 24 m (`BANDA_G`) pegados a la
costura; en la costura los dos lados valen lo mismo. Escalones medidos en franjas
de 3 m: 5,6 desierto, 11,5 pinos, 1,3 bosque viejo, 2,7 acantilado, todos dentro de
lo que ocurre en cualquier otro lugar del prado.

- Es sólo dibujo del suelo: **no consume el azar del generador**. Se comprobó con
  una huella de los árboles y piedras de los nueve paneles tomada antes del
  cambio: idéntica.
- El claro usaba otra escala de ruido (0,055) que los demás paneles (0,05), así que
  aunque el umbral coincidiera, el dibujo no continuaba al cruzar. Ahora es la misma.
- El corte del desierto **sigue siendo abrupto**, porque el diseño lo pide así.

**La densidad de árboles también se mezcla en las costuras** (decisión de Marcos:
"suavizar bosques"). `densidadArboles(gx,gy,L)` usa el mismo `mezclaPanel` que el
pasto largo, sobre `DENSIDAD_ARBOL`; ya no se pasa `densidad:` a cada llamada de
`arboles()`. Razón media entre un lado y el otro de la costura, contando franjas de
10 m: 2,0× antes, 1,5× ahora (el desierto contra el claro pasó de 2,6× a 1,2×).
Queda una costura más marcada, la del acantilado (2,3×), que tiene otras causas
(río, sendero, `hasta`) y está por investigar.

- **El bosque se sorteó de nuevo una sola vez**: el generador es secuencial, así que
  cambiar cuántos árboles nacen cambia todos. Es la única razón válida para volver
  a tomar la `HUELLA` de `pruebas/costuras.js`.
- Las pruebas que dependían de un árbol concreto (caminar, orilla, fuego-luz,
  costuras) ahora **construyen su propia escena** con árboles sintéticos. Un test no
  debe depender del bosque generado.

Cada panel se genera de su propia semilla derivada de la del mundo, y queda en
memoria. Todavía no guarda lo que cambia: eso llega cuando haya algo que cambiar.

Siguiente paso cuando el mundo esté listo: **10 × 10 paneles**.

---

## 8. Físicas

Simples pero bien logradas: viento, oscuridad, niebla, lluvia, agua, fuego,
movimiento, pelea.

Nota técnica importante: **niebla y fuego son la misma maquinaria** —algo que se
propaga por una grilla y reacciona al viento y a la humedad—. Conviene construirlos
juntos.

---

## 9. El motor de dibujo

### Proyección

La cámara mira el suelo **inclinada**. El eje este-oeste se dibuja ancho y el
norte-sur comprimido; lo que tiene altura se levanta sobre su casilla y tapa lo que
queda detrás. Eso da la profundidad: 2.5D sin tres dimensiones.

**El zoom es continuo**: no hay niveles ni escalones, y se puede dejar en
cualquier punto del rango que se le permite al jugador. La escala completa del
motor va de 9 a 72 metros de ancho de pantalla, pero **el jugador sólo recorre del
20 al 40 % de ella**, de 13,6 a 20,7 m (ver más abajo). El truco es que el zoom
**no cambia el tamaño de la letra —que se queda siempre en unos 7,5 píxeles—
sino cuántas letras entran en un metro**: de 42 caracteres por metro bien de
cerca a 6 bien de lejos. Así el mundo crece y se achica sin saltos, y la cantidad
de caracteres en pantalla se mantiene en unos 65.000, de modo que acercarse no
cuesta más que alejarse.

| ancho visible | caracteres por metro | filas por metro | fondo visible |
|---|---|---|---|
| 9 m (0 %, fuera del rango del jugador) | 42 | 14 | 12 m |
| **13,6 m (20 %, el más cerca)** | 27 | 9 | 19 m |
| **16,8 m (30 %, donde arranca)** | 22 | 7 | 24 m |
| **20,7 m (40 %, el más lejos)** | 18 | 6 | 28 m |
| 48 m (fuera del rango) | 8 | 3 | 59 m |
| 72 m (100 %, fuera del rango) | 6 | 2 | 99 m |

(Medido con una pantalla de 1.200 px de ancho.)

#### El rango del jugador: ±15 % del zoom estándar (28 m)

**Esto manda sobre todo lo que sigue en esta sección.** El zoom estándar es de **28 metros a
lo ancho** (`ZOOM_BASE` en `lienzo.js`), sacado de la muestra de referencia: ahí una persona
mide unos 55 px de alto en una pantalla de 1.200 px de ancho, y en este motor eso son 28 m
(con 13 caracteres y 4 filas por metro). El juego arranca ahí y el jugador sólo puede
acercarse o alejarse un 15 %: de 23,8 a 32,2 m (`ZOOM_MARGEN`). `NV.ZOOM.uso` da ese rango en
porcentaje de la escala logarítmica de 9 a 72 m (47 % a 61 %). Lo que sigue habla del rango
anterior, del 20 al 40 %, y queda como historia.

#### (histórico) El rango del jugador: del 20 al 40 % del zoom

Cerca del mínimo (9 m) la letra se ve como un bloque y no hay terreno que mirar;
cerca del máximo (72 m) cada cosa queda en un puñado de celdas y el mundo se
vuelve un mapa. Ni uno ni otro sirve para jugar, así que el motor conserva la
escala completa —9 a 72 m— pero `zoomAbsoluto` sólo deja llegar a una ventana de
ella (`ZOOM_USO` en `lienzo.js`, expuesta como `NV.ZOOM`).

**El porcentaje se mide en escala logarítmica**, no lineal, porque así lee el ojo
un zoom (pasar de 10 a 9 m se siente igual que de 40 a 36). Con la escala
lineal el 20–40 % habría sido de 21,6 a 34,2 m; con la logarítmica es de 13,6 a
20,7 m. Si se quisiera lo otro, cambia la función `enEscala` y nada más.

- El juego **arranca en el medio del rango**, 16,8 m (30 %). Antes arrancaba a
  21 m, que ahora es el tope lejano. Con 7 filas por metro en vez de 6, el
  personaje gana un 17 % de filas, que es de donde sale el detalle.
- La partida guardada con un zoom viejo (45 m, por ejemplo) se recorta al tope al
  cargar; no hace falta migrar nada.
- En una pantalla angosta manda el tope de la pantalla si es menor
  (`metrosMaximos`), pero nunca baja del mínimo del rango.
- La rueda del ratón, `+`/`-` y el pellizco no cambiaron, y ahora recorren un
  rango más corto: de punta a punta son unos siete clics de rueda, y a las
  pruebas de suavidad (`zoom.js`, `suave.js`) les corresponde el nuevo rango.

**Los caracteres por metro son enteros; los píxeles por metro no.** Esa es la
distinción que hace que el zoom se sienta continuo y no a escalones. Cuántas
letras se escriben por metro tiene que ser un número entero —media letra no se
escribe—, pero lo que el ojo mide es cuántos píxeles ocupa un metro, y eso puede
moverse de a poco.

El error estaba en la **altura** de celda, que se calculaba a partir del ancho.
Como las filas por metro también se redondean, cuando pasaban de 2 a 3 el metro
pasaba de medir dos filas a medir tres y el terreno se estiraba un 50% en un
solo cuadro; después 3→4 era 33%, 4→5 era 25%, y al alejarse esos saltos caen uno
encima del otro. Ahora la altura de celda se calcula al revés —de los píxeles por
metro, dividida por las filas por metro—, así la escala vertical del mundo es
continua y lo que cambia con el redondeo es cuánto se solapan las letras entre
filas: textura, no geometría. Medido en todo el rango, el salto mayor pasó del
**18,3% al 1%**.

Dos cuidados más. Los caracteres por metro se eligen con **histéresis**: justo en
el límite entre dos valores el redondeo iba y venía cuadro a cuadro y la textura
titilaba. Y el acercamiento se amortigua en **escala logarítmica**, no en metros,
porque pasar de 40 a 36 metros y de 10 a 9 se sienten igual; con techo de
velocidad del 4,5% por cuadro, así que por más rápido que se gire la ruedita el
zoom planea hasta el destino en vez de resolverse de un salto. Catorce clics de
golpe se recorren en 35 cuadros, y antes se resolvían en 25 con tirones del 15%.

Las filas por metro son siempre un tercio de los caracteres por metro: de ahí
sale la inclinación de la cámara, y se mantiene igual en todo el rango.

**Nada de esto se le muestra al jugador.** No hay botones de nivel ni números: se
acerca con la rueda, el pellizco o las teclas `+` y `−`, y se queda donde lo
dejen.

**La cámara persigue al jugador, no salta con él.** Guarda su posición con
decimales y el dibujo se corre los píxeles que falten, así que caminar se ve como
un desplazamiento y no como un parpadeo de metro en metro. Cuando la cámara
alcanza al jugador y el zoom llega a su destino, el lazo de dibujo se apaga solo
y el juego vuelve a su latido lento.

Altura: 1,7 filas por cada fila de fondo. Norte arriba, sur abajo, este a la derecha.

**Todo se mide en metros, nunca en filas.** Una brizna mide 45 cm a 1,20 m; el motor
traduce a filas según el nivel. Si algo se escribe en filas fijas, se desfasa al
cambiar de zoom.

### La grilla apretada

El paso de la grilla es **menor que el tamaño del glifo**: 70% del ancho del
carácter y 54% de su alto. Los caracteres se montan unos sobre otros y forman
textura en vez de leerse como letras. Ese solape es lo que hace que de lejos se vea
pasto y de cerca se descubra que son letras.

### Luz

El sol está **al este y bajo**. Todo lo alto tira su sombra hacia el oeste, con
largo proporcional a su altura, y se desvanece hacia la punta. La cara este de los
objetos está iluminada, la oeste casi negra, con **filo duro** entre las dos: un
degradado suave convierte cualquier cosa en una bolita.

Las sombras no solo oscurecen: **ralean**. Lo que está en sombra baja un escalón en
su rampa de densidad.

### Las esquinas del mundo

El mundo eran cinco paneles en cruz, pero la cámara se mueve dentro del
rectángulo que los contiene: caminando en diagonal se llegaba a donde no hay
panel y la pantalla quedaba negra. Las cuatro esquinas continúan lo que tienen
al lado, y cada cosa sigue por donde corresponde: **el corte del desierto y la
nieve corren de este a oeste**, así que vienen del norte y del sur; **la costa
corre de norte a sur**, así que viene del este. Las dos esquinas de la derecha
llevan las dos cosas.

El arenal del oeste, la costa seca, los pinos del oeste y la costa helada.
Medido: 1.849 puntos repartidos dentro de los límites de la cámara, ninguno sin
suelo.

### Las cuatro reglas del diccionario

1. **Mayúscula** es grande, cerca o denso. **Minúscula** es chico, lejos o ralo.
2. Cada material es una **rampa ordenada de ralo a tupido**; la luz elige el escalón.
3. El extremo ralo de toda rampa es `.` y `,` y eso se comparte. La identidad vive
   en el **extremo denso**, que sí es exclusivo dentro de su capa.
4. Entre capas distintas —suelo, sotobosque, copa— un glifo puede repetirse: la
   altura y el color ya los separan.

### Diccionario en uso

**Suelo**

| material | glifos | nota |
|---|---|---|
| pasto corto | `° *` | `°` rala, `*` tupida |
| pasto largo | `\|` cuerpo, `/` `\` inclinadas | base recta, se curva al subir |
| pasto seco | `\|` tendido, familia hoja | el filo del desierto |
| pasto nevado | `° *` de manto, con briznas que asoman | entre el pasto y la nieve |
| arena de río | `. : ° ;` con onda corta | grano fino |
| arena de mar | `. : ° =` mojada y oscura | la desembocadura |
| barro | `: , - = ~` con charcos y costra | la orilla que se moja y se seca |
| guijarral | `. : ° o c` | la orilla del río |
| canto de mar | `: ° o c O` más grueso | donde el oleaje revuelve |
| agua somera | `. - ~` | se vadea |
| corriente | `- ~ =` | se vadea |
| lago | `_ = ~` quieto | el bosque viejo |
| mar abierto | `~ = _` con marejada | el acantilado |

**Objetos**

| material | glifos | nota |
|---|---|---|
| piedra, cuatro texturas | granito `o a 0 e 8 9 & # @` · arenisca `- : o 8 %` · pulido `: o 0 8` · basalto `c o a % 8 # H B` | en sombra cada una tiene su rampa propia |
| estrato | `=` y `~`, con filo `°` arriba y socavón `_` abajo | exclusivo: la arenisca perdió el `=` del grano para no tapárselo |
| grieta | `\| !` casi negro | |
| roca madre | `. : ^ A M` más `# %` y vetas `/ \` | estratos horizontales y dos tonos de piedra en manchas |
| tierra | `. , - _ =` con terrones `o` y guijas `°` | grano grueso |
| el vacío | casi nada: `.` y `:` sueltos sobre negro | la caída del acantilado |
| tronco en pie | `t h H` | el camino viejo: árbol místico y arbustos |
| ramas | `y Y` | |
| tronco caído | `h H` | tendido de este a oeste |
| estructura: hueso | `. : - i n N` | extremo denso `N`, exclusivo; fisuras `:` en hueso viejo |
| estructura: hierro (armas y armadura) | `. : - x X Z` | extremo denso `Z`; el óxido sube con edad y humedad |
| estructura: tierra (madriguera, guarida) | `. , ; : o O` | extremo denso `O`; la boca es vacío oscuro |

**Corteza** (una por especie; es el extremo denso y por eso es exclusiva)

| especie | placa | surco | nudo | refleja |
|---|---|---|---|---|
| pino | `H # %` | `\|` | `0 o` | normal |
| encino | `H % #` | `\|` | `@ 0` | menos: es oscura |
| álamo | `l \| I` | `-` | `o 0` | más: es lisa y clara, con lenticelas `-` |

**Copas**

| especie | follaje | borde | silueta |
|---|---|---|---|
| pino | `. : ; * A #` | `. : ^` | cónica, por pisos |
| encino | `. , o e 8 @` | `. , \` o` | ancha y redonda |
| álamo | `. " v o 8` | `. " v` | columnar, se mece mucho |

**Problema abierto**: el álamo y el encino comparten `8` en el extremo denso, y
la regla 3 pide que el extremo denso sea exclusivo dentro de la capa. Viene de
cuando se eligieron las rampas. `pruebas/arboles.js` lo informa en cada corrida.
Cambiarlo cambia la textura del álamo tupido, que Marcos ya aprobó, así que la
decisión es suya: queda anotado, no arreglado a escondidas.

### Los quince modelos de piedra

Un árbol es tronco más follaje. Una roca es otra cosa: **masa con caras
planas**. Lo que la hace leer como piedra y no como globo es que cada cara
reciba su propia luz —constante dentro de la cara— y que el filo entre dos caras
se vea. Un degradado suave da un almohadón; un escalón da una piedra.

| medida | los tres |
|---|---|
| chicas, medio metro o menos | canto rodado · lajas apiladas · piedra angulosa partida |
| medias, uno a uno y medio | bloque facetado con liquen · piedra hendida en dos · canto medio enterrado |
| grandes, dos a tres | bloque errático de techo plano · roca en voladizo · peñasco de estratos inclinados |
| gigantes del pie de monte, cuatro a siete y medio | torreón de grietas verticales · mole de lomo pulido · amontonamiento de bloques |
| acantilados de la costa | estratos horizontales · columnas fracturadas · repisas y derrumbe |

La categoría la elige la altura y la variante la semilla. Las doce primeras
llevan **silueta**: un perfil que va de la base izquierda, sube por arriba y
baja a la base derecha, en fracciones del alto.

**La silueta se parte en cadena izquierda y cadena derecha.** El punto más alto
la corta en dos y para cada fila se interpola una x en cada cadena. Tomar el
mínimo y el máximo de todos los cortes, que es lo primero que se hizo, rellena
las concavidades y mata el voladizo. Con cadenas el voladizo existe: medido, la
masa de la roca en voladizo mide 29 celdas en lo más ancho y 20 al pie.

**El grano va en dos octavas**: un manchón grande que le da forma y un temblor
celda a celda que lo desarma. Con una sola octava en bloques, la piedra salía a
cuadros, con tiradas de tres glifos iguales seguidos. Medido, el largo medio de
una tirada quedó entre 1,55 y 1,69 celdas.

**La silueta se lee por el color, no por un contorno.** Antes se dibujaba con un
paréntesis en cada fila y salía un caño. Ahora el oeste va casi negro y el este
encendido: medido, el tercio este de una piedra es tres veces más brillante que
el oeste.

**El filo entre caras se quiebra fila a fila.** Derecho era una raya de regla.

Las gigantes **ocupan lo que miden**: una de seis metros es casi ocho de ancho,
así que se marca todo su pie como macizo y no se puede pasar por adentro. En un
bosque cerrado casi nunca hay ocho metros libres seguidos, así que se insiste
hasta diez veces por cada gigante que se quiera plantar.

#### El acantilado: muro sintetizado

Los acantilados no llevan silueta dibujada a mano. Un muro de dieciséis metros
son más de doscientos caracteres de ancho, y una silueta a mano ahí da un panel
plano con tres bandas. Se sintetizan, y se dibujan en **tajadas**: una por cada
metro de norte a sur, cada una subiendo los metros que le toca. El ruido se
muestrea en coordenadas **del mundo** a lo largo del eje del filo, así que dos
tajadas vecinas calzan y la cara sale continua, sin que se note el molde —medido,
el salto mayor entre vecinas es de 0 a 6 filas sobre paredes de 7 a 12 metros—.
Donde el ruido sube hay un contrafuerte que recibe luz, donde baja hay una
canaleta en sombra: eso es lo que le da volumen a una pared.

Estratos y repisas van a altura **absoluta**. Atados a una fracción del borde de
arriba, que varía tajada a tajada, se corrían de fila en fila y se deshacían en
una franja de basura.

**Problema abierto: no hay dónde ponerlos todavía.** El dibujo está hecho y
probado, pero el filo de la costa corre norte-sur, y la cámara mira al norte: de
cualquier pared norte-sur se ve el canto este o el oeste, nunca la cara. Y la
cara del acantilado de la costa queda **por debajo** del filo, así que desde la
meseta no se ve: se ve el borde de roca y después el vacío. Una cara de
acantilado sólo se ve en esta proyección si mira al **sur**, hacia la cámara, lo
que pide una de dos cosas: que la costa doble y haya un tramo que corra
este-oeste, o que se pueda caminar por la playa al pie del paredón. Las dos son
decisiones de mundo, de Marcos, no de código.

### Los nueve modelos de árbol

Cada especie tiene **tres modelos**, y el árbol elige el suyo por su semilla.
Están en `MODELOS`, en el diccionario, y se miden en **fracciones del alto**, no
en metros: el generador sortea la altura y el modelo se estira solo, así el
mismo modelo sirve para un pino joven y para uno del bosque viejo.

| especie | los tres |
|---|---|
| pino | joven cerrado hasta abajo · adulto de fuste limpio · viejo descopado |
| encino | copa en dos lóbulos · bifurcado desde abajo · viejo de copa despareja |
| álamo | columnar joven · adulto de copa en llama · ladeado por el viento |

Un modelo dice: el grosor del tronco al pie, cuánto mide la copa a lo ancho,
hasta dónde sube el tronco antes de abrirse (la **horqueta**), hasta dónde sigue
la guía central afinándose, cuánto se corre el eje, a qué alturas quedaron
**nudos** —cicatrices de ramas caídas— y a qué alturas hay una **rama seca**.
Después, según la especie: el pino reparte sus ramas en **pisos** que caen, el
encino lleva una rama y una mancha de follaje por **lóbulo**, y el álamo apila
manchas angostas en **columna**.

Cuatro cosas hacen el realismo:

**La corteza son crestas verticales.** El glifo lo elige la columna, no la
celda, y se mantiene varias filas seguidas; cada tanto se corta y empieza otra.
Antes se sorteaba celda por celda y salía estática. El surco va más oscuro que
la cresta. Medido: la corteza repite el glifo de su columna en el 58% de las
filas en el álamo y el 84% en el pino; con ruido celda por celda eso daría un
tercio.

**Los nudos** llevan reborde: oscuro en el centro, con un filo claro arriba
donde pega la luz y una sombra abajo. Es lo que los hace leer como bulto.

**Las ramas tienen grosor que se afina**: dos o tres celdas junto a la horqueta,
una en la punta. Entran en la mancha de follaje y mueren adentro, así lo que
queda a la vista por debajo de la copa es corto y no un abanico de barras.

**El follaje son manchas separadas con cielo entre medio**, y los huecos se
agrupan por bloques en vez de salir salpicados como sal y pimienta. Cada especie
tiene su densidad: la aguja del pino es masa tupida y oscura, la hoja del álamo
es rala. Medido, la caja de la copa queda llena entre el 30% y el 46% según la
especie.

**El orden de dibujo hace el trabajo sin llevar cuenta de nada.** Dentro de una
capa, lo último que se escribe tapa lo anterior. Así que primero va el tronco de
arriba de la horqueta y las ramas; después el follaje, que los tapa donde es
tupido y los deja asomar por sus huecos —y eso es exactamente cómo se ve el
esqueleto de un árbol—; y al final el tronco de abajo de la horqueta y los
nudos, que no los tapa nada porque son lo que sostiene al árbol.

El follaje es el lazo más caliente del juego: una copa son miles de celdas y hay
decenas de copas por cuadro. Sin cuidado costaba 31 ms por cuadro contra los
16 de antes. Tres tablas lo bajaron a 19: la caída de densidad indexada por la
distancia **al cuadrado** (se evita una raíz por celda), la curva de cada
especie resuelta de antemano (eran dos `Math.pow` por celda, lo que más costaba)
y el azar de los huecos sorteado por bloque y por fila en vez de por celda.

**Reservado** (acordado, fuera del mundo actual): musgo `° o`, tierra `° *`,
hojarasca `v u`, charco `- = ~`, helecho `f F`, zarza `x X`, hongos `n m`,
juncos `! j`, flores `*`.

### El agua

El agua no es una textura: es una **superficie con altura**. Todo sale de un
campo de olas —la suma de dos o tres sinusoides que viajan, más ruido para que
el frente no salga peinado— y de ahí se deducen las tres cosas que la hacen
leer como agua:

- la **altura** elige el glifo: cresta tupida, valle liso;
- la **pendiente hacia el este** decide dónde pega el reflejo del sol;
- la **espuma** aparece donde la cresta es alta **y** empinada a la vez.

Sólo alta da una tela corrugada. Y el reflejo es lo que más vende el agua: sin
él, cualquier campo de ondas parece tela. Eso era exactamente el agua de antes,
una sinusoide de densidad sin brillo.

Nueve estados: agua tranquila, orilla de lago, somera, río, río profundo, mar en
calma, mar con olas, mar con tormenta y la rompiente. El mar está siempre en
`mar-calma`: sin lluvia ni marea no hay nada que lo revuelva.

El agua se resuelve **celda por celda**, no por metro: es lo que le da la onda
continua. Para que eso no cueste el cuadro, el motor lleva una tabla de 1.024
senos; el error de redondeo es menor que el salto entre dos glifos.

#### La orilla es un campo, no una letra por metro

El mundo guarda una letra de suelo por metro, así que la costa salía en
escalones de un metro. Ahora la orilla se **calcula**: se arma una máscara por
metro (agua = 1), se suaviza con el filtro binomial [1,3,3,1] en cada eje sobre
cuatro metros, y dentro de cada metro el valor se interpola. La costa es el
contorno en 0,5, con un poco de ruido **del mundo** para que no salga de regla.
Medido en tres pendientes: irregularidad de 0,31–0,35 m a 0,13–0,16 m, y el
salto mayor entre columnas vecinas de 0,84–0,98 m a 0,12–0,19 m.

La distancia al borde se saca en **metros** (el valor del campo dividido por la
norma de su gradiente, con piso en 0,12), no en unidades del campo: en unidades
del campo la franja de espuma engordaba en las diagonales.

- **Espuma**: banda de 0,13 a 0,22 m del lado del agua. Con 6 filas por metro
  son una o dos filas: es fina a propósito.
- **Arena mojada**: 0,24 m del lado de tierra, a 0,72 de luz. Medido, la tierra
  pegada al borde recibe el 74 % de la luz de la de más adentro.
- **No hay orilla donde hay caída**: si una `V` cae en el 3×3, no se calcula (la
  base de un acantilado no es playa).

#### Reflejos en el agua

Los árboles, rocas y la hoguera se reflejan en el agua. Cuando un objeto
reflejable se dibuja, el lienzo **graba** lo que `put` escribe (`NV.grabar`,
tope de 60.000 casillas por cuadro); después `dibujarReflejo` lo espeja respecto
de la fila de su base, **sólo sobre metros de agua**, en la capa 1 (entre el
suelo y los objetos).

- Las olas lo cortan y lo corren de lado; se apaga hacia la punta (`f` va de 0,85
  a 0,25 del pie a la copa).
- El color se enfría y se oscurece, y el brillo propio del agua se escala por la
  luz ambiente: de noche no hay reflejo más claro que el árbol.
- La capa 1 la lava la **niebla**, igual que lava el agua de al lado. Por eso la
  prueba la apaga: si no, la niebla tapa lo que se quiere medir.

**Lo que no hace**: el personaje no se refleja (no pasa por `drawTree`); no hay
luz direccional, así que el reflejo no depende de dónde esté el sol; los valores
de brillo (0,34/0,44/0,62 y los desfases 4/9/18) son estimados a ojo, no medidos
contra nada.

#### Dónde van los acantilados: las mesetas

Con altura real (ver "La altura", más abajo) el problema de arriba se resolvió **sin
cambiar la costa**: los acantilados son los bordes de **mesetas**, tierra alta de unos 5 m
repartida por el mundo, y se ven porque la cámara mira al norte y el borde sur de una meseta
mira hacia ella. Un borde de meseta baja hacia el sur como **pared** (`duro`, 1,2 m de ancho:
se dibuja de roca y no se pisa) o como **rampa** (`suave`, 24 m: se dibuja de suelo y se
sube andando), según un ruido que cambia a lo largo del borde (`MESETA` en `paneles.js`).

- Una meseta es donde un ruido de unos 45 m pasa de `corte` (0,63): alrededor del 8 % del
  mundo es meseta alta. El claro del centro (a menos de 60 m del punto de partida) no tiene.
- **Qué es pared lo decide un solo número**, `MESETA.pared` = 0,6 m de desnivel por metro:
  el metro es sólido (`NV.paredEn`, incluido en `NV.solidoEn`) y la cara se dibuja de roca
  (`caraDeRoca`). Lo que se ve como pared no se pisa y lo que se pisa no se ve como pared.
  La rampa más empinada que se camina llega a 0,6; por eso `suave` es 24 y no 9.
- **La cara es la roca madre** (`M`, glifos `. : ^ A M`) en **estratos a altura absoluta**
  (no se corren de columna a columna) y dos tonos de piedra en manchones.
- Medido: desde 68 % de los puntos de meseta se baja caminando. El resto son **mesetas
  aisladas**, rodeadas de pared por todos lados: quedan de escenografía. No es un error, pero
  si molesta se arregla forzando una rampa por meseta.
- La caída al mar de la costa este (`V`, el vacío) sigue como estaba: es un vacío, no un
  acantilado con altura.
- `pruebas/acantilados.js`.

**Agua quieta (referencia: la prueba de reflejo de Ansenjeo).** El agua casi siempre
está calmada: negra, rala, con rayitas horizontales sueltas, y solo se arruga un poco.
Cada estado del agua lleva `reposo` (0 a 1) en `OLAS`: achata la ola (menos contraste de
glifo y de luz) y la hace más lenta (el tiempo se escala por `reposo`). Con `reposo` de
0,6 o menos el agua además se oscurece (×0,72) y deja vacío entre el 36 y el 52 % de las
celdas. El mar siempre es `mar-calma`. Los reflejos de
los objetos se cortan y se corren mucho menos (umbral 0,93 y 0,6 celdas, antes 0,78 y
1,4). **Estrellas:** el agua quieta refleja siempre el cielo, con puntitos `. :` pálidos
fijos en el mundo y un titilar lento; cuántas salen lo dice `LUZ_LUNAS.estrellas`.
**Luna en el agua:** el agua quieta lleva un disco de glifos claros (`: o 8 #`) de unos
4 × 2 m, cortado en franjas que se mueven despacio. Se ancla a la CÁMARA, no al mundo,
en el sitio y con la fuerza que da `LUZ_LUNAS.luna` (ya no sale ni se pone). Falta, de la
muestra, la línea fina de espuma solo en la orilla (hoy sigue la banda de `espumar`).

### La textura del suelo

El suelo se sorteaba celda por celda: cada celda sacaba su densidad de un hash
propio. Eso da **estática**. La arena de verdad tiene ondas, la tierra tiene
terrones y grietas, el pasto crece en matas y la nieve se acumula en manchones,
y un hash por celda no puede dar nada de eso, porque todas esas cosas son
**coherencia espacial**.

Ahora la densidad sale de un ruido suave de dos octavas —un manchón grande que
le da forma y un temblor fino que lo desarma— más lo que cada material tenga
propio: la onda de la arena, el terrón y la grieta de la tierra, el charco y la
costra del barro, el calibre del canto rodado, la mata del pasto y el manto de
la nieve.

**El ruido se muestrea en metros del mundo, no en celdas.** En celdas la textura
cambiaba de tamaño con el zoom —porque los caracteres por metro cambian— y
además quedaba estirada tres veces a lo alto, porque un metro son CPM columnas
pero sólo RPM filas.

Dos cosas que hay que recordar al agregar un material:

- **El largo de una onda va en metros.** Puesto en celdas da un período de dos
  caracteres, que no se lee como onda sino como alternancia.
- **El umbral de una grieta tiene que ser chico.** Una grieta es una línea fina:
  con 0,06 toma una celda de cada diez y la tierra queda enrejada.

Medido: el largo medio de una tirada de glifos iguales va de 2,4 celdas en la
arena de río a 9,4 en la duna, donde la tirada larga *es* la onda. Y el pasto
sale con un desvío del 13% de briznas entre un metro y otro, en vez de parejo
como una cancha.

#### El relieve: lomas que sólo se ven por la luz

El mundo es plano —ningún panel guarda altura— y un suelo plano se ve igual de
iluminado en todas partes: ahí se notaba que el paisaje quedó atrás de
Myrella, que sí tiene luz de lado. El relieve es un campo de altura suave
(`NV.relieveEn`, dos octavas, onda de unos 28 m, en **metros del mundo**) que
**no cambia dónde se camina ni dónde va nada**: sólo decide cuánta luz recibe
cada metro de tierra. La pendiente que sube hacia el este mira al oeste, de
espaldas al sol, y queda en penumbra; la que baja hacia el este se ilumina
(`NV.luzRelieve`, de 0,72 a 1,28, promedio 1,00).

- El agua **no lo usa**: sus ondas ya llevan su propia luz.
- Se consulta **una vez por metro**, igual que el resto de la luz del suelo.
- Medido en un pasto parejo: lo que mira al oeste queda al 90 % de la
  luminosidad sin relieve, y lo que mira al este sube al 120 %. Entre metros
  vecinos el salto mayor es de 0,088, así que no hay escalones.

Los valores `ganancia`, `piso` y `techo` están en `RELIEVE` y son estimados.

#### La altura: el relieve hecho geometría (etapa 1: se dibuja, no se camina)

El relieve de arriba sólo sombreaba. Ahora el mismo campo **sube** el terreno:
`NV.alturaEn(x,y)` da **metros sobre el agua**, siempre ≥ 0, de 0 a unos 2,1 m
(`NV.ALTURA`: `amp` 5, `ribera0` 2 m, `ribera1` 14 m). Se aplana hacia el agua —cero a
menos de 2 m de una orilla, entero a más de 14— para que playas, riberas y el nivel
del agua queden como estaban. Se interpola entre metros enteros: en 25 cm no salta más
de 6 cm. La luz de la ladera y la altura salen del mismo campo, así que cuentan lo mismo.

**Cómo se dibuja.** Cada columna de celdas de cada metro sube `altura × HPM` filas
(`fijarAlza`, medido en la línea media del metro; `colAlza` en el motor). Todo lo que
se escribe con `put` pasa por ese desplazamiento: el suelo por columna, y cada objeto,
personaje y marcador de destino por un `alzaR` fijo, medido donde está parado.

- **Cara de la pendiente.** Donde el terreno baja hacia el sur queda un hueco entre un
  metro y el siguiente; `rellenarFrente` lo llena con el mismo suelo estirado hacia
  abajo (filas del propio metro, de atrás hacia adelante, para no repetir una raya).
  Donde sube hacia el sur, el de al sur simplemente tapa.
- **Orden de pintado.** La regla de capas (`fbL`) dejaba pasar a un árbol por delante de
  una loma que está al sur. Ahora cada celda guarda además la fila de metros que la
  escribió (`fbO`, `ordR`) y manda primero eso: lo del sur tapa lo del norte aunque sea de
  otra capa; dentro de una fila siguen valiendo las capas. Las pasadas de pantalla
  (lluvia, niebla) escriben con el orden máximo. El reflejo se escribe con el orden de la
  fila del agua donde cae, si no el agua de esa fila lo borraría.
- **La vista sube con el jugador** (`NV.camAlz`, amortiguado al 12 % por cuadro). Sin
  eso, al trepar una loma el jugador se iría hacia el borde de arriba. Se aplica entero
  en filas (`liftR`) y la parte fraccionaria en píxeles (`desplaceY`).
- **Metros de más.** Al norte se dibujan los que baja la vista, y al sur los que sube la
  loma más alta de la franja de abajo (se muestrea). En un llano son dos de cada lado.
- **Tocar la pantalla** (`NV.casillaEn`) deshace todo esto: busca el metro **más al sur**
  cuya franja (más su cara) contiene la celda, porque es el que se ve.
- La grabadora de reflejos anota las filas **sin** alza ni vista; el reflejo vive en el
  espacio sin desplazar. Consecuencia conocida: el reflejo de algo sobre una loma
  sale como si estuviera al nivel del agua. Cerca del agua la altura es cero, así que no
  se nota.
- Costo medido: un cuadro cuesta alrededor de un 10 % más que antes de la altura.

**Qué NO hace todavía (etapa 2):** no cambia dónde se camina, ni la velocidad, ni la
colisión: Myrella sube y baja la loma pero el paso es el mismo, y la sombra de un
árbol no sigue la pendiente. Los acantilados son los bordes de las mesetas (ver más arriba). Las pruebas que
miden otra cosa sobre un suelo inventado fijan `NV.alturaEn=()=>0`; la altura tiene la
suya (`pruebas/altura.js`).

#### Detalle suelto: flores, guijarros y hojarasca

Un pasto de pura brizna es un verde parejo que no tiene nada que mirar de cerca,
y con el zoom nuevo (13,6 a 20,7 m) se mira de bastante cerca. El pasto corto lleva
ahora tres detalles, el pasto largo y el seco dos (`DET` y `detalle` en el
diccionario):

| detalle | glifo | color | dónde |
|---|---|---|---|
| flores | `+` | `flor` (rosa) o `hoja` (ocre) | pasto corto |
| guijarros | `o` | `piedra` | pasto corto, largo y seco |
| hojarasca | `,` | `hoja` o `hongo` | pasto corto, largo y seco |

- **Salen en manchas**, de un solo color cada una, con un ruido en metros del
  mundo (la mancha de flores mide unos 2,6 m, la de guijarros 4,5). Medido contra
  la misma cantidad repartida al azar: el índice de dispersión por metro es de
  2,6 contra 1,0 en las flores, 2,3 contra 1,1 en los guijarros y 3,9 contra 0,9
  en la hojarasca.
- **La densidad es por metro cuadrado, no por celda.** Por celda, acercar el zoom
  llenaba el prado de flores. Medido en los mismos metros a los dos extremos del
  zoom: 1,43 contra 1,44 flores por m², 0,19 contra 0,18 guijarros, 1,36 contra 1,41
  de hojarasca.
- **No van en los metros que tocan otro material.** Ahí las celdas pueden ser de
  la arena o del agua de al lado y una flor en el agua no se puede. Se comprobó
  con una costa: cero detalles en el agua y cero en el metro que la toca, y sí en
  el metro de al lado.
- Siguen la luz: de noche una flor pasa de luminosidad 150 a 29.
- Glifos por la regla 3: `+` no lo usaba ningún suelo, `o` ya era la identidad
  del guijarral y `,` es el extremo ralo compartido.
- Cuesta lo mismo que no tenerlo: 10,2 ms contra 10,8 ms un cuadro de pasto, medido
  en el navegador simulado.

**Lo que no es**: son celdas del suelo, no objetos. No se pisan ni se pueden
recoger, y no se mecen con el viento como las briznas. Un primer ajuste tuvo
manchas que casi no se formaban (flores a 0,30 por m² en vez de 4): `tex2` se
concentra cerca de 0,5 y casi ninguna celda llegaba al centro de la mancha. Por
eso existe `borde`, que fija qué tan rápido satura.

### El borde entre dos materiales

Éste es el defecto que más se nota y el que ninguna textura arregla, porque no
está en la textura sino **en dónde se toma la decisión**.

El motor decide el material por **metro**: `sueloEn` devuelve una letra por
metro y después se rellenan las CPM×RPM celdas de ese metro con ella. Mientras
la orilla es recta no se nota. En cuanto el río dobla, el borde sale como una
**escalera de un metro de paso**: diez o catorce caracteres por escalón.

La salida: en los metros que tocan a otro material —y sólo en ésos, que son
pocos— se decide **celda por celda**. Cerca del límite se sortea entre el
material propio y el del vecino, con probabilidad según de qué lado cae la
celda. El borde deja de ser una línea y se vuelve una franja entreverada de unos
centímetros, que es como se entreveran de verdad la arena y el guijarral. Del
lado del pasto, el material de al lado asoma por debajo de las briznas.

Medido sobre la orilla del arroyo del claro: decidiendo por metro, el **100%**
de los bordes cae clavado justo donde empieza un metro, porque es ahí donde
cambia la letra. Decidiendo por celda, el 13%, contra el 8% que daría el puro
azar. El borde se soltó de la grilla.

**El metro sigue mandando** para caminar y para el camino que busca el personaje.
Lo que cambia es sólo quién decide el color de cada letra.

Las tres filas de material que hacen falta —la de arriba, la propia y la de
abajo— se traen una vez por fila. Preguntándolas de nuevo por celda, el cuadro
pasaba de 24 a 31 ms, porque cada consulta busca su panel.

### Los personajes

Un personaje es **cualquier cosa que se para en una casilla**, se dibuja con un
sprite, camina, mira hacia un lado y tiene nombre: el jugador, una nativa, un
lobo, un animal. Todo lo que costó afinar vive en `src/juego/personajes.js` y
no en el dibujo del jugador, así que **un personaje nuevo nace con todo hecho**:

- se dibuja entre casillas, interpolando el paso;
- la animación avanza por distancia caminada y funde un cuadro con el siguiente;
- lleva contorno, para despegarse del pasto;
- lleva sombra propia, que se estira al oeste;
- recibe la luz del cielo, la de las lunas y la del fuego que tenga cerca, y
  nunca se apaga del todo;
- lleva su nombre encima;
- y si el arte no cargó, se dibuja una figura de respaldo.

Un personaje es un objeto llano —`{arte, nombre, alto, x, y, desdeX, desdeY,
ultimoPaso, pasoMs, andado, mirando, zancada, color}`— y `NV.personajes` es la
lista de los que no son el jugador. El bucle de dibujo los pone en la fila que
les toca, igual que a los árboles, así que el que está más al sur tapa al que
está más al norte. El jugador es uno más: `jugar.js` lleva su estado y el
dibujo lo refleja.

#### Hacia dónde mira

**No se saca del último paso.** Un camino en diagonal sale en escalera —este,
norte, este, norte— y mirando sólo el último paso la dirección cambia cada 186
ms, así que el dibujo alterna entre el juego de poses del este y el del norte
sin parar. Eso es lo que se ve como poses sueltas que no vienen a cuento.

Se mira el desplazamiento **neto de los últimos cuatro pasos**, que en una
escalera apunta en diagonal y se queda quieto en el eje que más manda, con
**histéresis** —cuesta más salir del eje en el que ya está que quedarse— porque
una escalera perfecta empata y sin eso oscila. Y **darse vuelta cambia en el
acto**: es deliberado, y sin esa salida el personaje camina de espaldas tres
pasos hasta que la ventana se da vuelta.

Medido: una escalera al noreste, cero cambios de dirección en ocho pasos; una
vuelta en U, uno solo.

#### La luz de un personaje

Tres cosas se suman, y ninguna estaba:

**La de la luz de lunas, con piso.** Nunca baja de 0,16: el personaje se ve
oscurecido, no desaparecido. Sin piso, a 0,07 de luz ambiente la figura era un
agujero negro.

**Ganancia de 1,34.** El arte viene con colores oscuros —verdes y ocres de
bosque— mientras que el suelo se pinta con los escalones más claros de su
familia. Sin ganancia el personaje queda la mitad de brillante que el pasto y
se lee como una sombra. No es aclararlo: es compensar que compite contra una
paleta que ya está en su escalón más alto.

**La del fuego.** Se mira el calor donde está parado —continuo, con `calorEn`, así
que caminando no salta al cruzar de un metro a otro— y se suma luz anaranjada, con
tope. El calor crudo llega a 2,4 al lado de la hoguera; sumado tal cual
multiplicaría la luz por más de uno y medio. Medido: de noche, al lado de la
hoguera el rojo pasa de 0,21 a 0,83, y queda casi el doble que el azul.

**El resplandor propio suma, no multiplica**, y es más fuerte cuanto más oscuro
está: 0,156 de noche contra 0,058 de día. Un seis por ciento de casi nada sigue
siendo casi nada, y de noche es justo cuando hace falta.

### El arte: de imagen a glifos

El arte de los personajes y las criaturas entra como **imagen**, no como ASCII,
y la diferencia manda. Un pack ASCII viene dibujado a un solo tamaño; al
achicarlo se deshace, porque **un glifo no se promedia**. Una imagen se achica
sola y se convierte a glifos al tamaño que haga falta, así el mismo dibujo sirve
de cerca y de lejos. Es lo que hace `src/motor/sprites.js`.

En la imagen van separadas **dos cosas que el ASCII trae pegadas**: el color de
la celda, en RGB, y la cobertura de su glifo, en el canal alfa. Al achicar, el
color se promedia pesado por su cobertura. Si se hornea la tinta dentro del
color, la figura se oscurece dos veces y queda un boceto apagado: fue el primer
intento y no servía.

El glifo lo elige el **brillo**, no el glifo que traía el original, como manda
la regla 2 del diccionario. El arte que llega de fuera usa los glifos como
decoración, y por eso se lee como ruido en vez de como volumen.

**Cada celda de un sprite se pinta con fondo además de letra.** Un glifo ralo
deja la celda casi vacía: el fondo es lo que le da masa a la figura. Sin él, un
personaje dibujado con puntos y comas no se ve sobre el negro. El fondo de
pantalla entera se probó y se descartó por costo; acá son los mil rectángulos de
un personaje y no los sesenta mil de la pantalla.

**La animación avanza por distancia caminada, no por reloj**: una zancada entera
cada 2,4 metros. Atada al reloj, las piernas van a su ritmo mientras el
personaje patina por el pasto.

**El personaje se dibuja entre casillas.** Camina de a un metro, pero dibujarlo
saltando un metro entero son dieciocho columnas de un cuadro al otro: no camina,
desaparece y reaparece más allá. Se guarda de qué casilla salió y el dibujo
interpola con el tiempo transcurrido del paso. Medido: a lo largo de un paso se
dibuja en once columnas distintas, con saltos de 1,7 columnas en vez de 18.

Y la fase de la animación incluye esa misma fracción. Contando sólo los metros
enteros, la pose se congelaba 186 ms y después saltaba una pose y media de
golpe: eso era el pie que se teletransportaba a la pierna extendida.

El lazo de dibujo sigue corriendo mientras el personaje está entre dos
casillas, aunque la cámara ya haya llegado.

**Un cuadro se funde con el siguiente.** La fase es continua, no un número de
cuadro: el motor dibuja la pose de ahora entera y la siguiente con
transparencia. Un sprite salta de pose en pose, y a esta resolución eso se lee
como si el personaje desapareciera y apareciera en otro lado. Fundidos, las
celdas se encienden y se apagan de a poco. La mezcla va en cuartos para que la
memoria no se dispare, y la memoria se limpia cuando cambia el tamaño pedido.

**El color NO se divide por la cobertura al leerlo.** `getImageData` ya devuelve
el color sin premultiplicar: el navegador mezcla en premultiplicado al achicar y
lo deshace al leer. Volver a dividirlo por el alfa —que es lo que hay que hacer
en una herramienta que mezcla a mano, y de ahí vino el error— lo multiplica por
dos y medio y deja al personaje gris claro.

Por lo mismo, **el piso de la cobertura en la hoja no puede ser bajo**: con alfa
chico, el redondeo de ocho bits que deshace el navegador se amplifica y salen
motas casi blancas por toda la figura. El piso es 0,42.

**La figura lleva contorno.** Las celdas vacías que tocan una celda dibujada se
limpian, así entre el personaje y el pasto queda una línea de fondo y la silueta
se despega en vez de confundirse con la hierba. Y lleva un resplandor del 6% en
un radio corto, apenas para remarcarla; más que eso parece que lleva linterna.

**En reposo se está QUIETA.** Una persona parada no se balancea sin parar: se
queda quieta un rato largo y de golpe cambia el peso de pie o mira a un costado.
El ciclo dura catorce segundos y el 74% es el primer cuadro, sin moverse. El
pack viene con ocho cuadros de reposo pensados para encadenarse a cinco por
segundo, y así se lee como si girara sobre sí misma.

**Los ocho cuadros se usan casi siempre.** Se habían recortado a dos y cuatro
para matar el temblor que daban los movimientos chicos del reposo al redondearse
a celdas enteras, pero eso lo resuelve la fundición: fundidos, las celdas se
encienden y se apagan de a poco en vez de prender y apagar. Sólo por debajo de
doce filas se recortan, donde ni fundiendo alcanza.

**La sombra del personaje** es una mancha a los pies que se estira al oeste
sobre varias filas y se afina con la distancia. De una sola fila y tres metros
de largo, como estaba, se leía como una barra gris tirada en el pasto.

El arte lleva su propio sello en el cargador —`?a=1`, que se sube a mano al
regenerarlo— porque pesa cientos de kilos y pedirlo con la hora, como al código,
lo bajaría entero en cada carga.

`taller/pack2hoja.py` convierte un pack `ascii-sprite-v1` en la hoja de imagen
más su manifiesto. Lo que el pack traiga flojo se corrige ahí: una curva de tono
levanta los claros y deja los oscuros, así la figura se despega del fondo.

### La interfaz

Dos reglas de forma, y la primera pesa más que todo lo demás.

**El mundo llega a los bordes.** No hay encabezado ni pie. Una página web tiene
encabezado, contenido y pie; un juego ocupa la pantalla entera y flota sus
paneles encima, pegados a las esquinas. Mientras el lienzo estuvo metido entre
dos barras, esto se leyó como un sitio por más que el color fuera el correcto.
Arriba a la izquierda, dónde estás y el viento; arriba a la derecha, el
mapa; abajo a la izquierda, la ayuda; abajo a la derecha, el botón
de información.

**Nada redondo, nada suelto.** Esquinas cuadradas, filetes de un píxel, letra de
nueve a once y relleno de dos a cuatro. La densidad es parte del aspecto: un
panel que respira es un widget, uno apretado es un HUD.

La interfaz sigue siendo HTML y no se dibuja adentro del lienzo. Se puede hacer
que el HTML parezca la grilla, y así se conservan los botones que se pueden
tocar, el texto nítido y —sobre todo— que un cambio de interfaz llegue al
instante sin esperar los diez minutos de la caché.

**Lo que no se copia de otros juegos del género**: el HUD lleno de números —vida,
maná, nivel, experiencia—. Acá no se muestran por diseño, y eso no es una
carencia: las esquinas dicen otras cosas, que son más difíciles de hacer bien y
más propias de este mundo.

**Pendiente**: el oro todavía hace de estructura. Tiene que bajar a acento —gris
apenas visible para los marcos, oro sólo para lo que está activo o lo que
importa— porque la escena es oscura con destellos cálidos, y el fuego, el sol
bajo y el tinte rojo del eclipse son información. Si el marco ya es dorado, esa
señal compite con la decoración.

### Color

**El multiplicador del brillo tiene techo** (1,18). Cuando la luz pasa de uno,
`step()` ya elige el escalón más claro de la familia; si además se sigue
multiplicando, el color se va a blanco y se pierde el dibujo. Pasaba con la cara
iluminada de las rocas, que llegaba a 1,67, y con el personaje, al que se le
aplicaba una curva de tono que la hoja ya traía.

**Toda textura se indexa en coordenadas DEL OBJETO, nunca de la pantalla.** Es
la trampa que más veces cayó. El grano de la piedra usaba la columna y la fila
de pantalla: al caminar, los manchones se arrastraban por encima de la roca, y
al hacer zoom la piedra parecía otra. Lo mismo vale para el muro del acantilado
—que se mide a lo largo del filo y en metros de altura— y para el suelo, cuyo
ruido va en metros del mundo. `pruebas/rocas.js` dibuja la misma piedra desde
dos cámaras y exige que salga idéntica.

Cuatro familias —verde, corteza, piedra, arena, agua— con **cuatro escalones de luz
cada una**. Nada de degradado continuo: el degradado ensucia y confunde.

**Referencia de atmósfera: bosque antiguo, frío y oscuro** (Ansenjeo). Los verdes
son azul-verdosos casi negros y **solo el escalón más alto de cada familia llega a
menta**; así el pasto claro resalta contra la sombra en vez de que todo sea verde
medio. Cortezas, tierra y hojarasca se desaturan hacia gris pardo; la piedra se
enfría hacia gris azulado. El suelo tiene más contraste (`lp` va de 0,58 a 1,38:
charcos de sombra y claros) y las puntas de las briznas llevan más luz que la
mata (×1,3 contra ×0,95). La arena es gris azulado de luna y el hongo gigante pálido y frío: eran lo único
beige que quedaba. La piedra mezcla dígitos y letras (`a e 9 & @`) en el medio de
la rampa, como la piedra de la referencia; el extremo denso sigue siendo
exclusivo (regla 3). Las sombras de árboles y rocas son más largas y hondas
(`0,16 + 0,66·d` en `calcularSombras`, antes `0,32 + 0,58·d`).
Los troncos son más gruesos (×1,7 encino, ×1,5 pino, ×1,35 álamo) y las copas
más ralas (`umbral` y `gamma` subidos en pino y encino): el bosque viejo se lee
por el fuste ancho, no por la copa. El árbol místico (`hueso`) es pálido de luna.
Hay dos menhires en los gigantes (`gig-4`, `gig-5`): columnas angostas de 5 a 6 m.
Las briznas largas tienen la base oscura (×0,55) y la punta clara (×1,3), y el
suelo bajo el pasto va a ×0,62: lo claro son las briznas, no el piso. En el
generador, `circuloMenhires` planta, en cerca de la mitad de los paneles, cuatro o
cinco menhires en rueda floja; usa su propio generador por panel y va después de
los árboles, así que no mueve nada de lo que ya estaba (`pruebas/costuras.js`
cambió su huella solo en las rocas).
**La orla de la piedra.** En la referencia cada columna tiene una línea oscura
finísima que la separa del pasto (celdas casi negras, glifos tenues encima). En
`drawRoca` cada fila pone una celda `ORLA` (casi negra) a cada lado de la silueta
y otra sobre el filo de arriba; la masa la pisa por dentro. Solo piedras: árboles,
muros de acantilado y personajes no la llevan (el personaje ya trae su contorno).
**Manchas de tierra.** En el pasto, un ruido de unos cinco metros (`mancha` en
`drawGroundRow`) ralea la mata hasta un 78 % y deja asomar tierra (`. : °`, familia
`tierra`). La coma queda fuera a propósito: es la hojarasca del detalle y
`pruebas/detalle.js` la cuenta. **Musgo en la piedra:** las rocas llevan musgo al
pie (`° * ;`, familia `musgo`) que sube entre el 16 y el 36 % de su alto y se ralea
hacia arriba; se mide en coordenadas de la piedra, no de la pantalla.
**Puntitos claros** en el pasto: tres veces más que antes (9 de cada 140 franjas,
antes 3), en dos tonos y con algunos en `*`. Fijos, sin parpadeo: la prueba de que el
suelo queda quieto lo exige.
**Pino y álamo, al estilo de la muestra.** Ya no son corteza marrón y follaje verde:
son una sola masa oscura de letras y dígitos altos (`1 l i t f I j` ralos, `k b d h B R 6 4`
densos; el álamo con `! |` y `9`), tenues, con motas claras de piedra y la orla casi
negra que los despega del pasto (`drawArbolGlifo`). La silueta sale del mismo modelo
de antes (`m.pisos`, `m.columna`, `m.grosor`, `m.ancho`): el pino es tronco angosto bajo
una copa en pisos de borde dentado, el álamo una columna en llama, y el pie se abre.
Los glifos están en `SPECIES[...].glifos`. También el encino (copa de lóbulos, con
huecos de cielo, motas verde menta) y el árbol místico (masa pálida, modelo propio
en `SPECIES.mistico.modelo`) se dibujan así: `drawArbol` quedó sin uso para estas
cuatro especies y los arbustos siguen por el camino viejo. Para que la masa no
iguale a todas, cada especie lleva su familia y su `tono` en `glifos`: el pino es
el más hondo (0,85, verde-azul casi negro), el encino verde con motas menta (1,05),
el álamo gris pálido (1,15) y el místico el más claro (1,20, motas de nieve). La orla
negra también rodea los troncos caídos y los arbustos; el muro del acantilado no la
lleva: se dibuja en tajadas de un metro que se pisan, y una orla por tajada
cortaría la pared con rayas horizontales. Todo el azar sale de la
semilla del árbol y de la celda.
Si algo se ve «primavera», casi siempre es un verde
saturado de brillo medio: bajarlo, no subir otro color.

### Viento

Una **onda que viaja**: entra por el este y tarda en cruzar, con un ruido lento de
intensidad encima, de modo que hay momentos calmos y momentos racheados. Cada brizna
tiene además su **propia inclinación**, sorteada al nacer y fija. El viento solo
empuja al conjunto.

Las briznas nacen dispersas dentro del metro y con la base repartida en la
profundidad. Si nacen alineadas, el pasto se lee como un campo arado.

---

### Partículas

`src/juego/particulas.js`: cuatro cosas que flotan en el aire, y ninguna lleva número ni
medidor; se leen por lo que hacen.

| qué | cuándo sale | de dónde | cómo se mueve |
|---|---|---|---|
| **hojas** | encinos y álamos (los pinos no); siempre como en primavera (poco) | de la copa de cada árbol en la vista | caen, el viento las lleva hacia el oeste y se mecen |
| **polvo** | sólo con viento racheado, sobre arena y tierra | celdas de 4 m del mundo | rasante, rápido, en rachas |
| **chispas** | de cada hoguera, siempre | del fuego | suben hasta unos 3,5 m, se van de lado y pasan de blanco-naranja a rojo apagado |
| **luciérnagas** | siempre (el mundo vive de noche), sobre pasto y orillas | celdas de 5 m | vagan despacio y se encienden y apagan |

- **No guardan estado.** Cada partícula es una función del reloj: dado el instante y la semilla
  de su ranura (un árbol, una celda, una hoguera) se sabe dónde está y cuánto le queda de
  vida, igual que la lluvia. No hay nada que crezca, limpiar ni sincronizar, y una prueba puede
  pedir el mismo instante dos veces y obtener lo mismo.
- **Viven en metros** `(x, y, z)`, no en filas, así que el zoom no cambia dónde están.
- **Siguen el terreno**: se dibujan con la altura del suelo de ahí (`alzaR`) y con el orden de
  pintado de su fila, de modo que una loma o un árbol más al sur las tapa.
- Las chispas y las luciérnagas **emiten luz propia** (no se atenúan con la hora del día); las
  hojas y el polvo se pintan con la paleta del suelo y se apagan de noche con todo lo demás.
- El número de partículas se acota (hojas: 160 como mucho) y escala con `calidad`, así que en una
  máquina lenta baja solo.
- Pendiente: las chispas no alumbran lo que tienen cerca, y no hay nieve ni cenizas de volcán.
  `pruebas/particulas.js`; `pruebas/cargar.js` las arranca apagadas (`NV.particulas=false`), porque dependen del reloj y casi todas las pruebas comparan cuadros; `particulas.js` las enciende.

## 8 bis. Cómo se camina

Tres formas, y las tres conviven:

- **Flechas o WASD**, un paso por pulsación. Mantener apretado camina sin parar,
  un paso cada 130 ms.
- **Tocar la pantalla**: el personaje va caminando hasta ahí, las veces que haga
  falta, rodeando lo que no se puede pisar. Una marca verde late en el destino
  mientras va. Cualquier orden manual corta la marcha.
- **Tocar lo que se tiene al lado** no camina: lo explora, igual que la tecla `E`.

No hay cruceta en pantalla: el toque la reemplaza, y la pantalla queda limpia.

**La interfaz es negra, blanca y de oro viejo**, y nada más: el lienzo tiene todos
los colores del bosque y la interfaz no le compite.

**La barra de información.** Un botón redondo con una `i`, abajo a la derecha
dentro de la escena, abre una barra de cajones justo encima. Al abrir un cajón, la barra se repliega y aparece un cuadro en el medio
de la pantalla, con fondo negro, letras blancas y marco blanco, con una `×` arriba
a la derecha para cerrarlo. Por ahora hay un solo cajón, *Controles*; los cuadros
se declaran en `CUADROS`, dentro de `src/juego/jugar.js`, y agregar uno es sumar
una entrada ahí y un cajón en el marcado.

El camino se busca con A* sobre la grilla de metros, en cuatro direcciones, igual
que camina el personaje. Si el toque cae sobre algo sólido, se busca la casilla
pisable más cercana.

**Cada terreno cuesta lo suyo de andar**, y de ahí sale una conducta que no está
programada: el personaje **usa los senderos solo**. No hay ninguna regla que diga
"seguir el camino"; simplemente andar por tierra pisada es más barato que abrirse
paso entre el pasto alto.

| terreno | coste |
|---|---|
| tierra pisada | 0,55 |
| hierba corta | 0,95 |
| guijarral | 1,05 |
| arena | 1,15 |
| duna | 1,3 |
| pasto alto | 1,45 |
| nieve | 1,5 |
| agua somera | 1,9 |
| corriente | 2,8 |

Medido sobre tres travesías largas del claro: el 35% del recorrido termina yendo
por el sendero, sin que nadie se lo indique.

**La cuesta también cuesta** (`COSTE_SUBIDA` 2,5, `COSTE_BAJADA` 0,6, por metro de
altura ganada o perdida en un paso). Subir pesa y bajar casi no: una loma de 2 m
equivale a unos cinco pasos de más, así que un paso bajo cercano le gana a trepar, y
uno lejano no. Es sólo la **ruta**: la velocidad del paso y la colisión no cambian.
Con 4 el sendero dejaba de ser conveniente (el sendero generado no conoce las lomas y
sube por ellas); con 2,5 sigue pasando lo de antes (30 % por sendero). `pruebas/cuesta.js`.

## 9 bis. El reloj y el guardado

**El mundo ya no tiene reloj astronómico** (ver la sección 5): no hay hora, fecha, fases
ni clima compartido; el juego se ve siempre igual. Lo que sigue corriendo son las
animaciones (viento, agua, fuego).

El bosque tampoco se sortea: se genera de una semilla, así que es idéntico siempre.

**Lo que se guarda** es la partida de quien juega: dónde está, hacia dónde mira, su
nivel de zoom y si tenía el mapa abierto. Vive en el navegador, así que vuelve
donde lo dejó en ese dispositivo. Al volver, el juego le dice cuánto tiempo pasó
afuera. Con `Mayús + R` se vuelve al claro de partida.

El guardado se descarta solo si cambia la semilla del mundo o si la posición ya no
es pisable: así, cuando el mundo cambie, nadie aparece dentro de un tronco.

**Pendiente:** un guardado de verdad, en servidor, para cuando haya varios
jugadores, muerte permanente y un bosque que recuerda.

## 10. Orden de trabajo

1. Paneles y ciclo de día y noche. Base de todo.
2. Clima y estaciones.
3. Animales: el primer sistema vivo.
4. Niebla y fuego, juntos.
5. Nativas, NPC con tareas propias, Lumivaâri.
6. Lobos y combate, que son consecuencia de lo anterior.
7. Multijugador, mucho después.

**Nota sobre el multijugador:** un mundo compartido, con niebla global, eventos que
corren solos y un servidor que se apaga, ya no es una página estática. Necesita un
servidor de verdad. Todo lo anterior se construye en solitario; el servidor llega
cuando el juego ya sea bueno para uno solo.

### El personaje del jugador y los árboles (22/11)

**Myrella sin arte.** El jugador ya no usa `NV.ARTE.myrella`: se crea con `arte:null` y se
dibuja el monito de `figuraRespaldo` en `dibujar.js`, de palitos y blanco (`O` de cabeza, `|`
de cuerpo, `/` `\` en brazos y piernas), de 1,75 m. Al caminar las piernas se abren y se
cierran con cada paso. El archivo `src/arte/myrella.js` y el motor de arte (`sprites.js`) se
dejan donde están, sin tocar, porque se van a reutilizar para reconstruirla y sus pruebas
(`sprites.js`, `personajes.js`) los miden; el jugador simplemente no los usa.

**Sin árboles.** `NV.CONFIG.arboles=false` (en `base.js`) es el estado del juego: los árboles
(`k:'arbol'`, las cuatro especies, el místico incluido) se generan igual y se quitan al final
de cada panel, junto con la casilla que ocupaban, para que el azar de las piedras y de todo
lo demás no se mueva. Siguen los arbustos, los troncos caídos y las piedras. Con
`arboles:true` vuelven tal cual estaban. Las pruebas que miden árboles ponen
`global.__arboles=true` antes de cargar (`pruebas/cargar.js` lo aplica justo después de
`base.js`); `pruebas/sinarboles.js` comprueba que no quede ninguno y que nada más se mueva.

## Pasto único

- **La luz ya no es una pausa sino la única luz** (ver la sección 5): el interruptor
  `NV.CONFIG.luzFija` y `LUZ_FIJA` de `cielo.js` desaparecieron con el sistema de astros.
- **Un solo pasto, hecho sólo de `|`, `/` y `\`.** Los materiales `g`, `G`, `h` y `n` se
  dibujan con la misma definición. Cada brizna es una columna de esos tres glifos (la
  inclinación decide cuál, y el viento la mece), de 0,16 a 0,66 m (pasto corto), en uno de tres tonos de
  verde (oscuro, medio, claro) con la base en sombra y la punta clara. Hay más briznas donde
  la fila está iluminada y menos en la sombra (la luz de la fila escala la cantidad). El
  verde es frío (azulado) sin llegar a turquesa. No hay alfombra de
  relleno: el fondo oscuro se ve entre las briznas. Una de cada siete remata en una flor
  blanca (`@`, `e` u `o`) y hay puntitos sueltos de los mismos glifos. El detalle del
  suelo en el pasto es sólo la flor `+`; los guijarros y la hojarasca ya no se dibujan ahí.
- Las manchas de tierra del pasto quedan apagadas (`MANCHAS_DE_TIERRA` en `dibujar.js`).


## Pasto compacto (22/11, variante C: el pasto definitivo)

El pasto largo (`mt.largo` o tipo `G`) ya no son briznas: es una superficie continua de marcas
chicas. Casi cada celda (96 %) lleva un caracter de `: ; ' ` - ~ " ! i , .` y encima van trazos
`| / \` de 1 a 3 caracteres, nunca más. Seis tonos azulados y apagados (bosque, musgo triste,
verde grisáceo, oliva casi gris, reflejo claro, gris), con manchas de tono y luminosidad de varios
metros. Las flores `@ e o` ya no salen de las puntas ni sueltas: van en grupitos de 3 a 6, en 1 de
cada 9 baldosas de 6 m. El código está en `dibujar.js` (`PC_*`, `floresDelMetro`); el origen y las
variantes A y B, en `preview/pasto.html`. El detalle `+` de `DET.flores` no se tocó.

El pasto anterior (briznas largas, alfombra de `|`, manchas de tierra, puntitos sueltos y los tres
tonos por brizna) se borró del código: no queda otro camino de dibujo para el pasto.

El pasto compacto ya no se mece con un seno propio: su inclinación sale del motor de viento global (sección 5).

## Arquitectura del mundo editable (preparación del Modo Dios)

Esta sección fija **cómo se prepara** el juego para un futuro editor permanente del mundo. No hay
editor todavía, ni mapa final: sólo las costuras para que ambos entren sin tocar lo que ya anda.

**Regla madre.** El mundo = lo que genera la semilla (`claro-01`) **más** un archivo de ediciones.
Las ediciones son *datos puros* y no saben que existe el Modo Dios: el editor las escribe, el
juego las lee. El mapa jamás depende del estado del editor (el estado del editor vivirá aparte,
en `NV.editor`). Sin ediciones el juego sale idéntico: lo vigila `node pruebas/dorado.js`.

### Piezas

| Pieza | Dónde | Qué es |
|---|---|---|
| Lista de módulos | `src/modulos.js` | El único lugar donde se declara el orden de carga. Lo leen `index.html` y `pruebas/cargar.js`. |
| Registro de motores | `src/motor/registro.js` → `NV.motores` | Catálogo con un contrato común para luz, viento y los que vienen. |
| Ediciones del mundo | `src/mundo/ediciones.js` → `NV.mundo` | Carga, valida, aplica, edita (con inversa para deshacer), exporta e importa. |
| Archivo del mundo | `src/mundo/mundo-datos.js` → `NV.MUNDO_DATOS` | Datos. Vive como script porque `index.html` tiene que abrirse sin servidor (nada de `fetch`). Hoy está vacío. |
| Borrador | `localStorage['nativa.mundo.v1']` | Lo que el editor guarda mientras trabaja. **Separado** del guardado del jugador (`nativa.guardado.v1`). |
| Enganches | `paneles.js` | Tres: `aplicar(p)` tras generar un panel, `defDe(k)` para paneles definidos por datos, y `deltaAltura` en la altura. Sin ediciones no hacen nada. |

### El contrato de un motor

Un motor se da de alta con `NV.motores.registrar({id, nombre, estado, archivo, preview, prueba, caras})`.
Las caras son opcionales: `generar` (datos deterministas), `dibujar` (pinta en el búfer),
`ambiente(x,y,t)` (consulta) y `editor` (parámetros y herramientas que ofrece al Modo Dios).
`estado` es `integrado`, `en-dibujar` (aún vive dentro de `dibujar.js`) o `pendiente`.
Cada motor trae su `preview` y su `prueba`, para poder probarlo solo. Hoy están dados de alta
`luz`, `viento` y `pasto` (este último extraído de `dibujar.js` a `src/juego/pasto.js`, con sus
parámetros —cobertura, trazo, zona— en `NV.pasto.cfg`, y su prueba propia `pruebas/pasto.js`). Agua, árboles,
caminos, empedrado, vegetación y rocas se extraen **uno por uno** igual, con el test dorado como red, y cada uno
se registra al salir.

### El formato del archivo (formato 2)

```
{formato:2, semilla:'claro-01',
 paneles:{ 'pi,pj':{ def:{bioma,nombre,esq?}, suelo:[[x,y,'d'],..],
                     objetos:{agregar:[{x,y,k,h,..}], quitar:[[x,y],..]},
                     alturas:[[x,y,metros],..] } },
 rasgos:[{id,tipo,puntos:[[x,y],..],ancho,material}],
 caminos:[{id,tipo:'camino',puntos:[[x,y],..],camino:{familia,params,vs,anchos,semTrazado,semTextura,fin,sectores}}]}
```

Formato 2 (23/11): aparece `caminos`, los del motor de caminos. El 1 se lee y se sube solo (`MIGRACIONES[1]`, sin caminos).
Los `rasgos` son líneas de una letra de material (suelo plano); los `caminos` NO tocan paneles ni terreno: se pintan encima del
suelo en cada cuadro, así que agregar o quitar uno no regenera nada.

Coordenadas del interior del juego (x al este, **y al sur**), en metros. Orden de aplicación por
panel: rasgos (caminos, ríos) → pinceladas de suelo → objetos (quitar, agregar). Las alturas son una
diferencia sobre el relieve. El archivo sale ordenado y estable, para que git muestre sólo lo que cambió.
Cambiar el formato exige subir `FORMATO` y escribir su migración en `MIGRACIONES`.

### Qué falta (y no se hace aún)

El editor mismo; mover los archivos de `src/` a su carpeta final; extraer agua/árboles de
`dibujar.js`; que los rasgos de río afecten la altura del agua; una pantalla para exportar.

## Fluidez del movimiento (22/11)

El recorrido se sentía a tirones por cuatro causas que se sumaban; medidas en `pruebas/fluidez.js`
(reloj virtual, mismo ciclo que el juego) y comprobadas en Chrome real:

1. **La cámara perseguía la casilla de destino**, que cambia de a un metro por paso, y no el punto donde
   se dibuja al personaje. El escenario avanzaba en pulsos, uno por paso. Ahora sigue al personaje tal
   como se ve. Rugosidad del avance caminando en recta: 66 % → 0 %.
2. **El suavizado de la cámara era "30 % por cuadro"**, o sea dependía de cuántos cuadros hubiera. Ahora se
   mide en tiempo (`CAM_TAU`, 0,07 s; `ALZ_TAU` para la altura).
3. **Los pasos los daba un `setInterval`**, que llega tarde cuando los cuadros saturan el hilo: en Chrome
   real el personaje daba 9 pasos en 3,5 s en vez de 19. Ahora los da el lazo de cuadros en su instante
   exacto (`marcapasos`, `avanzarPasos`) y cada paso empieza donde terminó el anterior (`move(dx,dy,tIdeal)`);
   un giro a mitad de paso sale de donde se ve al personaje, sin salto.
4. **El ambiente (viento, agua, fuego, follaje) saltaba cada 160–340 ms** y entre un salto y otro quedaba
   congelado. Ahora su reloj (`NV.tAmb`, `NV.tViento`) corre en tiempo real y continuo (`relojAmbiente`),
   con la misma velocidad de antes (0,11 por cada latido base).

Además hay **un solo lazo de cuadros** (`programarCuadro`/`cuadro`): antes el lazo del movimiento y el de la
animación podían dibujar en el mismo cuadro, que costaba el doble. Y se quitó el tope de 26 ms entre
cuadros, que dejaba la pantalla en ~30 por segundo aunque el monitor diera 60.

**Lo que NO cambia:** casillas de a un metro, ritmo de 186 ms por paso, controles y mecánicas. Por eso un
camino en diagonal sigue siendo una escalera (el personaje sólo anda por ejes): la cámara la suaviza pero no
la vuelve recta; eso pediría movimiento diagonal real, que es una decisión de mecánica.

**Lo que queda, medido:** en Chrome sin aceleración, un cuadro cuesta ~150 ms y el 82 % es pintar texto
(≈45 000 llamadas a `fillText` por cuadro, una por cada tramo de un mismo color; el pasto varía de color
casi celda por celda). El cálculo del cuadro es el resto (~27 ms). Bajar ese costo de verdad exige
guardar el suelo ya pintado y moverlo, en vez de repintarlo entero cada cuadro: un cambio de arquitectura
que se decide aparte.

## Modo Dios: herramienta de objetos (22/11)

Archivo: `src/juego/editor.js` (`NV.editor`). Es sólo interfaz de edición: no sabe dibujar nada. La paleta
sale de la cara `objetos` que cada motor registra (`catalogo`, `crear`, `variar`; ver `src/mundo/objetos.js`:
árboles, rocas, troncos). Un motor nuevo con esa cara aparece solo en la paleta, sin tocar el editor.

**Entrar / salir:** `Shift+G` (otra vez para salir) o abrir el juego con `?dios` en el enlace. No hay botón en
el juego normal.

**Controles dentro del modo:**
- Clic en la paleta elige qué poner; segundo clic en el terreno lo coloca ahí (sigue activo para poner más; `Esc` suelta).
- `Ctrl` + clic izquierdo sobre un objeto: lo cambia por otra variante real (otra semilla; en rocas, otro molde),
  misma posición y escala. Tiene prioridad sobre colocar.
- Clic derecho sobre un objeto: elimina sólo ese. `Ctrl` + clic derecho (Mac) no hace nada.
- `Ctrl+Z` / `Ctrl+Shift+Z` (o `Ctrl+Y`) y botones: deshacer / rehacer (hasta 300 pasos; regenerar es una sola operación `lote`).
- Resaltado dorado sobre el objeto apuntado, vista previa tintada del que se va a poner (roja si no cabe), marcador en la casilla y mensaje al pie de la paleta.

**Cómo se apunta:** el lienzo lleva un búfer `fbP` (id de objeto por celda, sólo activo con `NV.pick(true)`). Colocar usa
la casilla bajo el cursor; eliminar y regenerar usan la silueta dibujada. Si la vista previa tapa un objeto, se
busca por casilla.

**Persistencia:** todo pasa por `NV.mundo.editar()`. Cada cambio se guarda en el borrador local (`nativa.mundo.v1`)
y al reentrar sigue ahí. Para publicarlo, botón "Exportar": baja `mundo-datos.js`; reemplaza `src/mundo/mundo-datos.js`.
Cada operación sobre objetos invalida un solo panel (16 ms) en vez de los 9 vecinos (124 ms), y libera/marca su huella en `occ`.

**Límites actuales:** no hay arbustos, flores, ramas ni decoración como objetos; la hoguera sale de `p.fuego`, no se coloca.
Árboles manuales permitidos aunque `CONFIG.arboles=false`.

Prueba: `node pruebas/editor.js`.

## Motor de caminos, tierra y empedrados (23/11)

Archivo: `src/juego/caminos.js` (`NV.caminos`). Laboratorio: `preview/caminos.html`. Prueba: `node pruebas/caminos.js`.
Registrado como motor `caminos`, estado `en-dibujar`. **Integrado el 23/11** como herramienta del Modo Dios (Marcos eligió
probar las 12 variantes sobre el mapa real; la variante final sigue siendo decisión suya). Prueba del motor: `pruebas/caminos.js`;
prueba de la integración: `pruebas/caminos-juego.js`.

**En el juego.** (1) *Datos:* operación `{t:'camino',id,datos|null}` en `NV.mundo.editar`; su inversa es lo que había, así sirve para
crear, editar y borrar, y el deshacer es el de siempre. (2) *Suelo:* `drawGroundRow` pregunta `NV.caminos.deMetro(mx,my)` y, sólo en
los metros que algún camino toca (y que no son agua), pinta con `celdaRed` encima del suelo y del pasto de ese metro; sin caminos
el cuadro es idéntico (el dorado lo vigila). (3) *Editor:* `src/juego/editor-caminos.js`, la pestaña "caminos" del Modo Dios.
`NV.casillaEn` ahora devuelve también `wx,wy` (el punto exacto del mundo, con fracción).

**Controles (pestaña caminos): lápiz.** Se mantiene el clic izquierdo en el terreno y se arrastra: el camino sigue la mano (un punto
cada ~0,6 m, con una pasada de suavizado contra el temblor) y se cierra al soltar; un clic sin arrastrar en vacío no deja nada. `[` y
`]` (o `-` / `+`, o los botones) cambian el ancho, también con el clic apretado: vale para los puntos que vienen. Clic sobre un camino
lo elige y los botones de familia (4) y variante (natural, media, detallada) lo cambian: son las 12 variantes; con uno elegido,
`[` `]` escalan todo. Shift + arrastrar desde un camino hace nacer un ramal (mismo material y textura que el padre, se afila).
Alt + arrastrar dibuja uno nuevo aunque haya otro debajo (para cruzarlos). Ctrl+clic sobre un camino: otra textura, mismo trazado.
Clic derecho sobre un camino o Supr: borrar. Esc mientras se dibuja: cancelar. Ctrl+Z / Ctrl+Shift+Z deshacen y rehacen todo.
Mientras se dibuja, el camino se ve provisional en el suelo (id `__trazo`, que no es del mundo y `sincronizar` no toca).

**Independiente del lienzo.** El motor no pinta: para una casilla (metros del mundo) devuelve si la cubre y, si la cubre, el glifo
y el color (`NV.caminos.sal.g/.c`). Quien pinte hace el `put()`. El laboratorio lo usa con **el pasto real** (`pasto.js`, sin
tocarlo) alrededor, en el mismo orden que `drawGroundRow`: por metro de norte a sur, primero el pasto y encima el camino, así los
trazos del pasto del metro de más al sur se montan sobre el borde del camino. Integrar es repetir ese orden en los metros que
tocan un camino (la rama `mezclar` de `drawGroundRow`).

**Tres capas.** Trazado (puntos de control → línea suave con meandro y ancho variable, con índice de rejilla de 4 m) → campo
(distancia al eje, ancho y posición ahí, borde con ruido) → superficie (glifo y color por familia).

**Cuatro familias**, cada una con valores propios (`FAMILIAS[f].def`) y sólo los parámetros que le sirven (`parametrosDe(f)`;
`separacion` es sólo del empedrado). Los doce de la lista del brief más `detalle`:
anchura, variación de anchura, irregularidad de bordes, densidad de textura, tamaño de piedras, variación del tamaño,
separación entre piedras, distribución de partículas, variación de tonalidades, desgaste, intensidad de las transiciones,
nivel de irregularidad, nivel de detalle, y las dos semillas. `pruebas/caminos.js` comprueba que **cada uno cambia lo que se dibuja**.
Las tres variantes del laboratorio (natural, intermedia, detallada) son `detalle` 0/1/2 más un poco de densidad y partículas:
el nivel de detalle prende capas (roderas y canalitos, labio del borde, grietas, relieve y musgo en las juntas…).

**Tierra:** manchas de tono, centro compactado, piedritas sueltas o incrustadas, bordes que se deshilachan en pasto. **Empedrado:**
adoquines por diagrama de potencia (rejilla jitterizada con radio propio por piedra, sin mosaico), junta por la diferencia entre la
piedra más cercana y la segunda, relieve por altura relativa entre vecinas, tono por piedra y por manchones, y el borde del camino
sigue el contorno de las piedras (se decide por piedra, no por casilla).

**Dos semillas:** `semTrazado` manda sobre el recorrido, el ancho y la silueta gruesa del borde; `semTextura`, sobre la piel.
Regenerar la textura no mueve el eje ni el ancho. Todo sale de la semilla y de coordenadas del mundo, nunca del reloj: no parpadea
al caminar. El grano fino usa el índice de celda (`cx,cy`, como el pasto), así que se reacomoda al cambiar el zoom pero queda fijo
al moverse.

**Coordenada estable.** Cada punto de control guarda `vs` (metros de recorrido al crearlo, que no cambian). El meandro, el ancho, la
textura a lo largo y los sectores cuelgan de ella, no de la distancia desde el inicio: mover, insertar o quitar un punto sólo cambia
los tramos vecinos y **la caja que devuelve la edición es la única zona que hay que redibujar**.

**Edición (lo que el Modo Dios usará sin reconstruir el motor):** `moverPunto`, `insertarPunto`, `quitarPunto`, `fijarAncho` (ancho
por punto: dibujar con ancho variable), `cambiarFamilia`, `fijarParametro`, `regenerarTextura`, `sectorear` / `quitarSector` (un tramo
de otra familia, con mezcla), `fijarFin` (`redondo`, `afila`, `plaza`), `bifurcar(padre,f,hacia)` (nace sobre el eje del padre con su
ancho), `agregar` / `quitar` en la red (`NV.caminos.red`, índice de 16 m; una intersección es dos caminos y el borde se funde con un
mínimo suave). `aDatos` / `deDatos` guardan y leen un camino. Las herramientas se declaran en la cara `editor` del registro.

**Lo que quedó al integrar.** El formato subió a 2 con `caminos` (ver "El formato del archivo"); `validarCamino` revisa la estructura
(la familia se comprueba al armar el camino, porque el archivo se lee antes de que cargue el motor). Los glifos nuevos del suelo:
`0` y `8` (extremo denso de la piedra, exclusivo del empedrado por la regla 3); la tierra reutiliza `. , : ; - _ =`. `NV.caminos.sincronizar`
pone la red al día con los datos del mundo y sólo rehace lo que cambió.

**Costo medido:** ~0,4 µs por casilla consultada en el laboratorio. En el juego simulado, ocho caminos largos a la vista suman ~35 ms por
cuadro sobre ~30 ms del suelo sin ellos (en Node, no en un navegador): el pendiente de guardar el suelo ya pintado sigue abierto y es
el que lo bajaría. `deMetro` ya descarta los metros lejos del eje con la grilla de 4 m de cada camino.

## Entorno compartido y motor de árboles (23/11, laboratorio)

**`NV.entorno` (`src/motor/entorno.js`)** es la única capa por la que un motor recibe viento, luz, sombra proyectada y
contorno. No reemplaza a `viento.js` ni a `luz.js`: los lee. Un motor se declara con
`NV.entorno.conectar(id,{viento:[tipos],luz,sombra,contorno})`.
- `viento(tipo,x,y,t)` → `{mov,osc,I,f}` (memoizado por cuadro). `luz()` → `{amb,r,g,b,dx,dy,porMetro,L,firma}`, `L` = vector al sol.
- `sobreCara(ne,ns,nu,luz)` ilumina una normal; `huella(cuerpos,luz,opt)` da la sombra en el suelo de elipsoides, con
  desplazamiento por altura (`despl`) para que siga al viento; `contorno.silueta(G,w,h)` marca la orla de 1 celda por fuera.
- **Proveedor simulado**: `NV.entorno.usar(NV.entorno.simulado({viento:{valor,ciclo},luz:{...}}))` — así cada motor se prueba solo.
  `usar(null)` vuelve al real. `ajustarLuz/ajustarViento` son los parámetros para el Modo Dios (motor `entorno`, cara `editor`).
- Las direcciones de sombra del juego no se tocaron (árboles y rocas al este, personaje al oeste).

**`NV.arbolado` (`src/juego/arbolado.js`)**: pino, encino, álamo y árbol seco × pequeño/mediano/grande, tres variantes por familia,
deterministas por semilla. Copas = masas elipsoidales con z-buffer, normales, autosombra, grumos y bordes deshilachados; troncos,
ramas y raíces como tramos con radio. Sólo usa glifos del diccionario. El viento sólo corre celdas (tronco, rama, hoja), la sombra
sale de las mismas masas ya corridas, y el contorno (glifo 35, `ORLA`) se calcula sobre la silueta ya movida. Estado `pendiente`,
sin cara `objetos`: **no está en el juego ni en la paleta del Modo Dios**. Integrarlo (fase 4) toca `drawTree`, `calcularSombras` y el
catálogo de objetos y requiere autorización. Laboratorio: `preview/arbolado.html`. Pruebas: `pruebas/entorno.js`, `pruebas/arbolado.js`.

## Motor de rocas y formaciones (23/11, laboratorio)

**`NV.rocoso` (`src/juego/rocoso.js`)** es un motor nuevo e independiente; no reemplaza ni toca el motor de piedra del juego
(`NV.ROCAS`, `drawRoca`). Recibe luz, sombra y contorno de `NV.entorno`; no recibe viento. Estado `pendiente`, sin cara `objetos`:
**no está en el juego ni en la paleta del Modo Dios**. Integrarlo (tocaría `drawRoca`, `generar.js` y el catálogo de objetos)
necesita tu autorización.
- **Roca** = spec chica y determinista `{mat,tam,forma,estado:{musgo,liquen,humedad,erosion,enterrada},sem,escala,yaw}` + un sólido
  (elipsoide, facetas por planos de corte, cavidades, hendidura, ledges y rugosidad). Cada celda lanza un rayo con la inclinación de
  cámara del juego (RPM/HPM); de ahí salen normal, oclusión, sombra propia y contacto con el suelo. Diez formas, tres tamaños.
- **Seis materiales con estructura propia**: granito (dos juegos de juntas + fleco mineral), caliza (estratos suaves + cavidades),
  arenisca (estratos con `=` y erosión por viento), basalto (columnas + poros), pizarra (láminas finas), rojiza (bandas fuertes). Las
  grietas son la intersección de la superficie con planos de junta reales, así que siguen la estructura. Extremo denso exclusivo por material.
- **Estados** (musgo, líquen, humedad, enterrada): se reparten por lo que la roca ya sabe (sombra, cavidades, base, cerca de grietas) con
  puntillado, no con manchas pegadas; la tierra al pie y el pasto se funden por probabilidad.
- **Formaciones** (acantilado, pared, risco, escalonada, erosionada, macizo, pie de monte, ladera): mismo sólido con otra receta
  (estratos que retroceden por dureza, bloques de frente, columnas, canaletas, derrumbe, cavidades, cima con relieve, bloques que emergen).
  Se dibujan por **tramos de 64 columnas**; el sólido es global, así que `invalidarFormacion(F,u0,u1)` rehace sólo lo tocado.
- **Agrupaciones**: `grupo(tipo,sem,opt)` (pequeño, alrededor de un árbol, bloques apilados, pie de monte, río, ladera, peñascos), por azar
  con separación según tamaño; `perturbacion()` da la estela en la corriente sin tocar el motor de agua.
- Costo medido en laboratorio (Node, una vez, luego en caché): roca grande ≈ 20–45 ms; pared de 30 m ≈ 1,2 s en total. **Pendiente antes de
  integrar**: rasterizar tramos sólo en la ventana visible y fuera del hilo del cuadro.
- Laboratorio: `preview/rocoso.html` (muestrario de las doce, materiales, banco con controles reales, agrupaciones, formaciones, favoritas
  guardadas como receta). Pruebas: `pruebas/rocoso.js`.

## La ventana de diseño del Modo Dios (23/11)

**Qué es.** Un motor con cara `creador` puede ser diseñado a mano desde el Modo Dios: se elige "Roca (diseñar)" o
"Formación (diseñar)" en la paleta y se abre una ventana con la vista previa (la dibuja el **mismo motor** que dibuja el
juego) y las perillas reales del motor. `src/juego/creador.js` es la ventana; no sabe de rocas: lee el descriptor.

**El contrato (`caras.creador`)**: `campos(id)` (lista de perillas: `sel`, `rng` con `auto`, `chk`; ruta tipo `estado.musgo`),
`nuevo(id)` (receta inicial, recuerda el último diseño), `variar(receta)` (otra semilla), `aObjeto(receta)` (el objeto del
mundo), `deObjeto(objeto)` (receta e id), `previa(receta,{pan,rapido})` (escena: tamaño en metros, zoom y piezas a pintar),
`recordar`, `resumen`, `titulo`. `NV.motores.registrar` lo valida.

**El objeto del mundo**: `{k:'rocoso', r:receta, h, s, fx, fy}`. La receta es el `spec` del motor tal cual (se exporta en
`mundo-datos.js` sin tocar el formato 2); `fx,fy` son los metros que ocupa a cada lado (la formación ocupa todo su ancho).
El dibujo lo hace `src/juego/puente-motores.js` (puente: entrega al motor la cámara, el búfer y la bruma del juego); el sólido
de cada receta se cachea. El juego sin ediciones **no cambia**: lo vigila el dorado.

**Cómo se usa**: *nuevo*: paleta → perillas → "colocar" → clic en el terreno (la vista previa en el cursor es la pieza exacta;
la siguiente sale con otra semilla y las mismas perillas). *Editar*: clic sobre una pieza puesta (sin nada elegido) → perillas →
"aplicar" (un solo paso de deshacer). Ctrl+clic regenera, clic derecho elimina, como siempre.

**Detalles que importan**: la sombra la proyecta el motor al dibujar (el mapa de sombras del panel ignora `rocoso`); una
formación ancha cuyo centro queda fuera de pantalla se sigue dibujando (`NV.mundo.margenAncho()` agranda la búsqueda de
objetos sólo si hay piezas anchas); la caché de la luz se redondea para que el paso de la hora no rehaga cada roca en cada cuadro;
durante el arrastre de una perilla la vista previa de una formación va a media resolución y se completa al soltar.
Pruebas: `pruebas/rocoso-juego.js` (rocas) y `pruebas/arbolado-juego.js` (árboles).

**Árboles diseñados** (`NV.arbolado`, objeto `{k:'arbolnv', r:{fam,tam,sem,alto?,variante?}}`): misma ventana con familia, tamaño, altura, variante y una perilla de viento sólo para la vista previa. En el juego se mueven con el viento real, proyectan su sombra y no tocan los árboles de siempre (`k:'arbol'`).

### Cambios del 23/11 (tarde): paleta, borrado, formaciones verticales, topes y mundo limpio

**La paleta sólo ofrece lo que se diseña.** Los árboles y rocas genéricos (`arbol:*`, `roca:*`) llevan
`oculto:true` en su catálogo: `armarPaleta` no los dibuja, pero siguen en el registro para que lo ya puesto en
otras sesiones se pueda regenerar y borrar. Queda: Tronco caído, Árbol (diseñar), Roca (diseñar), Formación
(diseñar) y Tope (diseñar).

**Borrar lo de otra sesión.** El clic derecho primero usa el búfer de apuntado; si no cae en un pixel del
objeto, busca el objeto cuya huella (`fx`,`fy`) cubre la casilla (`E.objetoEnHuella`). La ventana de diseño tiene
un botón **borrar** que elimina el objeto que se está editando (un solo paso de deshacer). El clic sobre un
objeto sin nada elegido también abre la ventana por la huella.

**Formaciones chicas y verticales.** El largo va de 3 a 48 m y hay una perilla de **fondo** (m). La perilla
**orientación** elige `sur` (horizontal, cara al sur: como siempre), `este` u `oeste`: un muro que corre de norte a
sur con la cara hacia ese lado. `verticalizar()` (rocoso.js) no reescribe el sólido: lo envuelve, cambiando de marco
(`z+L` es la coordenada a lo largo del muro; `U` pasa a ser la profundidad). Con la cámara de frente un plano que
mira al este se ve **de canto**, así que una vertical lleva un talud base (la cara echada hacia atrás, −0.3 de
inclinación, que la perilla suma o resta) y lo que se lee son los escalones de cada estrato. Detalles:
- El objeto guarda `dy = fy` y `NV.objetosEn` entrega `oy = y + dy`: la fila **desde la que se dibuja**, la punta
  sur del muro. La lista se ordena por `oy`; `dibujar.js` dibuja por `oy` y, tras el último renglón, dibuja los muros
  cuya punta sur quedó más allá de la última fila pero cuyo cuerpo todavía se ve (`NV.mundo.margenAlto()`).
- En el juego el muro se centra en su largo: la punta sur queda media longitud al sur de `(x,y)`.
- Las rocas sueltas al pie van del lado de la cara.
- Límite conocido: el respaldo (el lado opuesto a la cara) es un corte plano; de frente casi no se ve.

**TOPE.** `{k:'tope', fx, fy}`: un rectángulo de casillas (1 a 41 de ancho y de largo, siempre impar: va centrado)
que cuenta como sólido (`OCUPAN`), así que nadie lo cruza. **No se dibuja en el juego**; en Modo Dios es una trama
dorada con borde (`NV.dibujarTope`), por encima del suelo. Se diseña en la ventana (ancho y largo), se edita con un
clic, se borra con clic derecho. No tiene sombra ni glifo en el mapa general. Motor: `src/juego/topes.js`.

**Mundo limpio.** El mundo de partida es **un solo panel de pasto** (`bioma:'pasto'`, panel 0:0 "El claro"): sin
árboles, piedras, agua, senderos, hoguera ni otros paneles. El punto de inicio es el centro (50,50). La semilla pasó
de `bosque-02` a `claro-01`: así el borrador del navegador y la partida guardada del mundo anterior se descartan
solos (`cargarBorrador` y la partida comparan la semilla). Los biomas viejos siguen en `generar.js`: el editor puede
definir un panel con cualquiera de ellos (operación `panel`). Para las pruebas, `global.__viejo=true` (antes de
`cargar()`) restaura los nueve paneles y la semilla vieja (`CONFIG.mundoViejo`): así `dorado.js` sigue cuidando los
motores sobre el mundo rico, sin cambios en la huella. `pruebas/limpio.js` vigila el mundo nuevo. Queda el relieve
suave de luz (ver "relieve"): no es un objeto ni cambia dónde se camina.

## Terreno y vegetación por sectores (integrado)

Motor: `src/juego/terreno.js` (`NV.terreno`). Modo Dios: `src/juego/editor-terreno.js` (pestaña "terreno"). Laboratorio: `preview/terreno.html`.
Pruebas: `pruebas/terreno.js` (motor) y `pruebas/terreno-juego.js` (mundo, dibujo, editor).

- **No es otro motor de pasto.** Es una capa de configuración territorial: sectores rectangulares en metros del mundo
  (`{x,y,w,h,terreno,pasto,flores,relieve,visual,trans,sem,historial}`) que, por celda, deciden con qué perillas se llama al `pastoFranja`
  real (`NV.pasto.cfg`) y transforman lo que dibuja envolviendo `put` sólo durante esa llamada (altura, tono, estado, nieve).
  `pasto.js` no se modificó. Con la configuración neutra (o sin sectores) el resultado es idéntico glifo por glifo.
- **En el dibujo** (`dibujar.js`): un metro de pasto que algún sector toca lo dibuja `NV.terreno.dibujarMetro` (suelo del terreno, pasto real ajustado, flores).
  Sin sectores no se mira nada y `dorado` no se mueve. Luz y viento son los globales: entran por `luz` y `dPasto` del metro.
- **En el mundo:** `terreno:[...]` en `mundo-datos.js`, operación `{t:'terreno',id,datos|null}` (su inversa es lo que había: sirve para
  crear, editar, borrar y deshacer). Sin azar al reabrir: cada sector lleva su semilla.
- **Terrenos:** 20, cada uno con su textura y su rampa de glifos; `veg` y una máscara por terreno hacen que el pasto no crezca donde no cabe.
- **Transiciones:** peso 0..1 por celda según la distancia al borde (gradual, irregular, orgánica, definida) y ancho en metros. Lo continuo
  se mezcla; lo discreto (terreno, estado, color de flor) lo decide un solo sector por celda con ruido coherente.
- **Modo Dios:** arrastrar sobre suelo vacío crea un sector (metros enteros); clic lo elige; arrastrarlo lo mueve; Supr o clic derecho lo borra.
  Con uno elegido los controles lo editan (en vivo mientras se mueven, se guardan al soltar); sin elegir editan el "pincel".
  Regenerar (otra semilla, sólo ese sector), anterior (hasta 12 configuraciones), copiar/pegar configuración y preajustes.
- **Relieve:** sólo visual (luz y profundidad). Como geometría real (altura que se camina) NO está: tocaría `NV.alturaEn` y el caminar;
  queda para cuando se pida expresamente.
- **Aislamiento:** cada metro sólo consulta los sectores que lo tocan (más su ancho de transición); editar o regenerar uno no mueve los demás.
- **Flores (revisado):** son las del pasto de siempre (una celda, glifos `@ e o`, mismo brillo; las roja y amarilla son del mismo brillo que la blanca).
  Cada sector elige abundancia (0–4: cuántas baldosas llevan grupo, no el tamaño de las flores), colores, disposición y una **zona** dentro del
  sector (rectángulo en metros, relativo a él) donde se limitan. La disposición "natural" con los valores por defecto es exactamente el reparto del pasto real.
- **Sin solapes:** crear, mover o cambiar el tamaño de un sector recorta lo que tenía debajo (cada sector tocado se parte en hasta cuatro rectángulos
  con su misma configuración y lo cubierto desaparece). Todo va en un solo paso de deshacer (`lote`).
- **Interfaz del Modo Dios:** ventana a la derecha, con pestañas (Objetos · Caminos · Terreno), filas "etiqueta · control" en dos columnas
  (la de terreno), y botones abajo (deshacer, rehacer, exportar, salir). Misma paleta negro/blanco/oro viejo, letra de 11 px.
- **Glifos de las flores en sectores:** blanca = `e` y `@`; roja y amarilla = cruz chiquita `+` y punto `.`. (Un sector sin tocar sigue usando el pasto real, que
  dibuja sus flores blancas con `@ e o`; en cuanto se cambia algo del sector, pasan a `e @`.)
- **Zoom libre en el Modo Dios:** `NV.zoomLibre(true)` al entrar (rueda o + / −) permite de 9 m a 200 m de ancho de vista; al salir vuelve al margen de siempre.

## Motor global de fluidez

**Diagnóstico (Chrome real, sin GPU):** el 78 % del tiempo de cada cuadro era `fillText` (~45 000 tramos de texto) y su armado; los motores gráficos suman ~10 %. Por eso el cuello no estaba en los motores.

- `src/motor/pincel.js` — pintor de glifos que reemplaza a `fillText` en `flush`. Modo por defecto `cpu`: mezcla cada glifo en memoria desde una lista dispersa de píxeles (atlas por tamaño, 4 fases horizontales para posiciones fraccionarias) y sube el cuadro con un `putImageData`. No depende de la GPU. Modo `gl` (WebGL2 instanciado) disponible con `?pincel=gl`; `?pincel=texto` vuelve al pintor de siempre. Si algo falla, `flush` cae al pintor de texto.
- `src/motor/fluidez.js` — `NV.fluidez`: medidor permanente que sólo observa (FPS, intervalo, variación, respuesta a controles, tiempo por motor y por sector de 8×8 m, tirones con su culpable). Muestrea los motores 1 de cada 24 cuadros; apagable (`apagado`).
- `src/juego/editor-fluidez.js` — pestaña "Fluidez" del Modo Dios: panel con gráfica y diagnósticos, refresco 2 veces por segundo sólo con la pestaña abierta.
- Medido antes → después: caminando 9,4 → ~42 FPS; zoom con rueda 25 → 54 FPS. Ningún motor gráfico se modificó.
- Pendiente (necesita autorización): el ajuste automático `calidad` de `dibujar.js` baja el dibujo con tirones; choca con "no sacrificar calidad". Zoom centrado en el cursor: la cámara sigue al personaje, así que sólo tendría sentido en Modo Dios.

**Revisión del ciclo central (escena vacía).** `pruebas/chrome-movimiento.js` (Chrome real, necesita puppeteer-core) mide la cadencia con que el juego dibuja de verdad en seis movimientos: horizontal, vertical, diagonal, zoom acercando, zoom alejando y zoom con movimiento. Hallazgos: el ciclo (`jugar.js cuadro`), la cámara (`dibujar.js`, seguimiento por tiempo con desplazamiento subpíxel) y el reloj ambiente ya van por tiempo real, y con la escena vacía (sin pasto, detalle, árboles ni rocas) dibujan a 60 FPS parejos (desviación < 1 ms). El entrecortado salía de pintar texto: una pantalla con pasto son ~45 000 celdas por cuadro. Se probó fijar una cadencia por divisores del vsync y se descartó: bajaba de ~48 a 30 FPS sin mejorar la regularidad medida. El medidor se corrigió: ya no cronometra una a una las funciones que se llaman miles de veces por cuadro (metía un tirón cada 24 cuadros). Quedan fuera, por pedir autorización: el pasto (~18 % del cuadro) y ~8 MB de basura por cuadro que genera `drawGroundRow`.

**Basura de memoria y pasto (medido, imagen idéntica según `pruebas/dorado.js`).** En el juego normal se creaban ~8 MB de basura por cuadro, casi todo en el detalle del suelo (`prepararDetalle`/`detallar` en `dibujar.js`): recalculaban 32 valores de ruido por metro y detalle en cada cuadro y pasaban números decimales como argumentos ~45 000 veces. Ahora los valores de mancha se guardan por metro (`_detCache`, límite de 40 000 metros, se vacía si cambia la semilla) y una compuerta entera (`detalleToca`) evita llamar a `detallar` en las celdas donde no hay nada. Recolecciones de memoria en 3 s caminando: 727 → ~180. `pasto.js`: lo que no cambia de una celda a otra de la franja se calcula una vez, con las mismas operaciones en el mismo orden. `pincel.js`: tabla directa de glifos ASCII y desplazamientos de píxel precalculados por ancho de lienzo (sin división por píxel).

**Sectores de terreno: caché por metro (el cuello de botella real del Modo Dios con sectores).** Con tres sectores en pantalla el juego iba a ~3 FPS (330 ms por cuadro en el mundo): `perfilEn` (listas, objetos, cierres y decenas de llamadas a ruido) se llamaba por celda en cada cuadro aunque los sectores no cambian. Ahora `entradaMetro`/`pCelda` en `terreno.js` guardan por metro el perfil de cada celda, las muestras por franja, las flores y el sector dominante, y se invalidan solos si cambia la versión de los sectores (`M.v`), la cuadrícula (`CPM`/`RPM`) o se pasan de 90 000 celdas. La luz, el calor y el viento NO se guardan. También se guardan por sector `esNeutro` (antes serializaba a JSON en cada llamada) y por celda los tres factores de luz del relieve. Resultado medido en Chrome real: 2,8 → ~31 FPS. `pruebas/dorado-sectores.js` compara contra una huella grabada con el código ANTERIOR (incluye cambiar, mover y quitar un sector); `pruebas/chrome-sectores.js` mide en Chrome real.

**Mover el mapa en Modo Dios (Espacio + arrastrar).** `editor.js` (`iniciarPaneo`/`moverPaneo`/`finPaneo`) desplaza la cámara en metros mediante `NV.camLibre`, que `dibujar.js` suma a lo que seguiría al personaje y recorta a los límites del mundo (devolviendo el recorte al desplazamiento, para que no se acumule más allá del borde). Mientras se arrastra, `NV.camDirecta` apaga el suavizado de la cámara y el terreno queda pegado al cursor. El personaje no se mueve y no se edita nada. Inicio vuelve al personaje; salir de Modo Dios lo limpia. El Espacio no activa botones con foco ni se come las teclas dentro de campos de texto o controles. Prueba: `pruebas/editor-mapa.js`.

## Ampliar el mundo en Modo Dios (parcelas de 100 × 100 m)

**La parcela es el panel, y mide 100 × 100 m.** Se probó con 1 km (`LADO=1000`): los motores corrían, pero cada panel pasaba a
1 millón de casillas (~12 MB) y los biomas ricos, escritos para 100 m, quedaban chicos y caros de generar. Como los motores no se
tocan, la parcela se queda en el tamaño para el que están hechos. Cambiar `LADO` en `paneles.js` sigue siendo todo lo que haría
falta para probar otro.

**Mundo nuevo.** El 0:0 es una parcela de pasto liso; el inicio es su centro (50,50). La semilla es `claro-03`: los borradores y
partidas de mundos anteriores (100 m con otra semilla, o el intento de 1 km) se descartan solos. `mundo-datos.js` está vacío.

**Nombres cartesianos.** Cada parcela se llama `x:y`, con x al este e y al **norte** (`NV.nombreDe`, `NV.desdeNombre`): 0:0, 1:0, 0:1,
-1:0… Adentro del motor la y sigue creciendo al sur; la traducción vive sólo en `paneles.js`.

**En el editor.** Clic en el vacío **junto a una parcela** (por un lado) marca su borde con cruces doradas y pregunta
"¿Expandir? Terreno x:y · 100 × 100 m" con Sí / No (teclas S/Enter y N/Esc). Sí agrega un panel de pasto con la operación `panel`
(con deshacer y rehacer, y va en el archivo del mundo). Lejos de tierra avisa que no se puede. La cámara libre deja 60 m de margen
más allá del borde para poder llegar al vacío.

Pruebas: `pruebas/ampliar.js`, `pruebas/limpio.js`.

## Zoom lejano: el tablero cubre toda la pantalla

Con el zoom libre del Modo Dios (hasta 200 m) el tablero pedía más de 150 000 celdas y `layout()` lo **encogía**: el mundo se dibujaba en
una ventana arrinconada y el resto de la pantalla quedaba vacío. `aplicarEscala` ahora escribe más grueso hasta que quepa, en este orden:
menos caracteres por metro (CPM de 6 hasta 3), luego **una sola fila por metro (RPM 1)** y, en pantallas enormes, CPM 2 o 1. Encoger queda
sólo como último recurso. La primera versión (sólo bajar CPM a 3) no alcanzaba: a 200 m el tablero cubría el 80% del ancho y el alto.

Medido en Chrome a 200 m en cuatro tamaños de ventana (1345×554, 1920×950, 2560×1300, 3840×2000): CPM 3, RPM 1 y el tablero cubre el
escenario completo; recorriendo todo el zoom a 2560×1300 no hubo un solo cuadro sin cubrir. A zoom normal nada cambia (la huella dorada
sigue igual). Sin GPU, a 200 m el juego va de ~18 FPS (1345×554) a ~9 (3840×2000): pinta mucha superficie.

## Parcela: Añadir / Remover (Modo Dios)

Bajo las pestañas hay una fila **Parcela** con dos botones (`#diosParcela`):
- **Añadir** (el de siempre y el que está armado al entrar): clic en el vacío junto a una parcela → "¿Expandir?" Sí / No.
- **Remover**: clic sobre una parcela → "¿Quitar? Parcela x:y · 100 × 100 m" Sí / No. No deja quitar la última parcela ni la que pisa el
  personaje. Se puede deshacer y rehacer, y viaja en el archivo del mundo.

Quitar es la operación `panel` con `def:{bioma:'vacio'}`. `panel()` devuelve null para un panel `vacio` (así `sueloEn`, `solidoEn` y el
dibujo lo tratan como fuera del mundo) y `limites()` lo ignora. Lo que dice el archivo del mundo ahora **manda** sobre lo de fábrica
(`defDe(k)||BIOMAS[k]`), por eso también se puede quitar el 0:0 y deshacerlo (`def:null` lo devuelve). Lo editado dentro de una parcela
quitada no se borra: vuelve si la parcela se vuelve a añadir. Prueba: `pruebas/quitar.js`.

## Aguas continentales (integradas al juego y al Modo Dios)

`src/juego/aguas.js` (`NV.aguas`), laboratorio `preview/aguas.html` + `preview/aguas.js`, pruebas `pruebas/aguas.js`.
Charcos, lagos, lagunas, arroyos, riachuelos, ríos, ríos profundos y cascadas. **El mar no entra**: tendrá motor propio; este
no asume que el agua es plana ni que el borde es una costa. Marcos aprobó las muestras del laboratorio y el motor quedó integrado. Registrado como `aguas`, estado `integrado`.

**Cómo es un cuerpo.** Datos puros (`NV.aguas.crear(tipo, spec)`): `poligono` (lagos, lagunas, charcos) o `curso:{puntos,anchos}`
(arroyos y ríos), `prof`, `claridad`, `opacidad`, `tono`, `ondas`, `viento`, `reflejo`, `irreg`, `humedad`, `vel`, `piedras`, `sem`.
La cascada es `{x,y,ancho,alto,intensidad}`. Todo en metros. De esos datos el motor arma un **campo** (4 muestras por metro):
profundidad, distancia con signo a la orilla, corriente (m/s) y coordenadas de cauce. Cambiar forma o velocidad llama a
`A.tocar(c)` y el campo se rehace solo; no hay que reconstruir el río.

**Superficie.** Ondas de viento (3 senoides que viajan hacia el oeste, con memoria de ~3 s: el agua tarda en levantarse y en
calmarse), patrón de corriente que viaja con el flujo (dos fases cruzadas), proa y estela de las piedras, anillos por golpes
(contacto, cascadas, lluvia). De la altura y la pendiente salen glifo, color, destello, espuma y la deformación del reflejo.

**Profundidad y color.** Cinco tramos (muy somero verdoso, somero celeste, medio azul, profundo oscuro, muy profundo). El fondo
se ve con `exp(-prof/claridad)·(1-opacidad)`: arena, grava y piedras en agua clara; nada en agua honda.

**Reflejos.** Lo que se dibuja se graba (`{c,r,glifo,color,filaBase}`) y se espeja respecto de la fila de su base (la cámara es
oblicua: un objeto de `h` filas sobre su base refleja `h` filas debajo). La pendiente de la ola de la celda desvía el reflejo, la
agitación y la tormenta lo apagan, la niebla lo borra. El cielo y las nubes se reflejan por rayo. La intensidad del reflejo
(Fresnel, claridad) es una aproximación estilizada, **no medida contra ninguna referencia**.

**Conexiones (sólo lee).** Viento: `NV.entorno.viento('agua',…)`, tipo registrado con `NV.viento.registrar` (no hay segundo
viento; la corriente nunca depende de él). Luz: `NV.entorno.luz()`. Clima: **no existe un motor de clima en el proyecto**; la
interfaz que el agua necesita es `A.usarClima(()=>({lluvia,tormenta,niebla,nubes}))` (0 a 1); el laboratorio la simula con
deslizadores. Personaje y cosas que caen: `A.actor(estado,cuerpos,x,y,t,vel)` decide entrar, caminar, correr, quieto, salir;
`A.golpe(cuerpos,x,y,fuerza,t)` sirve para piedras, objetos o lo que venga. Nunca hay ondas fuera del agua.

**Datos del mundo.** `A.datosMundo(cuerpos)` / `A.desdeMundo(obj)` (formato 1) guardan todo lo estático; la corriente y las ondas se
recalculan al cargar. Lo que falta para el Modo Dios (pestaña "Editor de aguas continentales"): dibujar contorno, trazar cauce,
arrastrar puntos, parámetros, regenerar sector, eliminar. El laboratorio (Banco) ya hace todo eso sobre estos mismos datos, así
que el editor del juego es una piel sobre una API probada.

**En el juego.** `src/modulos.js` carga `juego/aguas` (antes de `puente-motores`) y `juego/editor-aguas`. `dibujar.js` (`pintarAguas`) pinta el
agua DESPUÉS de las filas de suelo y objetos, sólo sobre celdas de suelo (`fbL===0`: un objeto o un personaje nunca se pisa) y al
nivel del terreno bajo el centro del cuerpo (una masa de agua es plana). Los objetos y personajes cercanos al agua se graban con la
segunda grabadora de `lienzo.js` (`NV.grabarAgua(on,filaBase)`), que anota cada casilla escrita con la fila de los pies; con esos datos el motor
espeja. Las sombras de árboles y rocas del puente (`sombrear`) llenan `NV.aguaSombra`, y el agua las toma. El tiempo es `NV.tViento`.
Sin agua en el mundo el cuadro es idéntico al de antes (`dorado`). El jugador y los demás personajes pasan por `A.actor`: ondas sólo al pisar agua.

**En el mundo.** Op `{t:'agua',id,datos}` (datos:null borra; la inversa es lo que había: sirve para crear, editar, mover y deshacer). Se guarda
en la lista `aguas` del archivo del mundo (aditiva: los mundos viejos no la traen). Cargar un mundo llama a `NV.aguas.sincronizar`, que
conserva los cuerpos que no cambiaron. El agua vuelve a moverse sola al cargar.

**Modo Dios, pestaña "Aguas".** Elegir tipo; contorno por clics (cierra con Intro, doble clic o clic en el primer punto); recorrido por clics
(Intro termina); cascada de un clic. Clic en un cuerpo lo elige; arrastrar un punto lo mueve, arrastrar el cuerpo lo desplaza, Mayús+clic
en el borde agrega un punto, clic derecho en un punto lo quita, clic derecho en el cuerpo o Supr lo borra. Controles en vivo: profundidad,
claridad, opacidad, tono, ondas, respuesta al viento, reflejo, velocidad de corriente (0 = reposo), ancho, irregularidad, humedad y
pendiente de la orilla, altura/ancho/intensidad/espuma de la cascada; "regenerar sector", "invertir corriente". Un lago puede pasar
a laguna o charco (y un arroyo a río), pero no a un río: eso se traza nuevo. Pruebas: `pruebas/aguas.js`, `pruebas/aguas-juego.js`.

**Límites conocidos.** El agua es plana al nivel de su centro: en una ladera el suelo seguirá su pendiente y el agua no. Una lámina de
cascada se pinta sobre lo que haya detrás (incluido un personaje parado detrás). Un lago o charco no tiene corriente propia (sólo
arroyos y ríos). Si hay varios cuerpos con alturas de terreno distintas se pintan en grupos por altura. El costo se midió sólo en un
Chrome sin GPU.

### Forma, lápiz y entierro

- **Los puntos son de control, no la forma.** `suave` (0–1) pasa una curva Catmull-Rom por los puntos del contorno o del recorrido; 0 es poligonal. Los cuerpos guardados antes de esto no tienen `suave` y siguen poligonales.
- **Sinuosidad** (`sinuosidad`, sólo cursos): desplaza el recorrido de lado con ruido lento a lo largo del cauce. Se apaga en los extremos para que el río empiece y termine donde se lo puso.
- **Irregularidad de bordes** (`irreg`): ruido de tres escalas (grande y sinuoso, medio, fino) sobre la orilla; la escala grande crece con el tamaño del cuerpo.
- **Entierro** (`entierro`, metros): el agua queda hundida; en la orilla norte se pinta una barranca de tierra que baja hasta el agua. No toca `NV.alturaEn` ni el terreno: es sólo el dibujo.
- **Lápiz** (Modo Dios > Aguas > "lápiz"): se arrastra sobre el suelo; al soltar, el trazo se simplifica (Douglas-Peucker) y se vuelve contorno (cuerpos quietos, se cierra solo) o recorrido (cursos, corre en el sentido en que se dibujó). Esc cancela. "puntos" sigue disponible.

### Orilla: rocas, pastos y lirios

- **Rocas (del motor de rocas, `NV.rocoso`).** `NV.aguas.decorar(cuerpo,semO)` sortea dónde poner rocas: en la orilla (hasta ~1,8 m de la costa) y dentro del agua (donde es poco honda). Cada una es una receta del motor de rocas (material, tamaño, forma, musgo, líquen, humedad, enterrada). **No las dibuja el agua**: el Modo Dios las coloca como objetos `{k:'rocoso'}` reales, así que se editan, se regeneran con Ctrl+clic y se borran como cualquier roca. Al crear un cuerpo se ponen solas, en la misma operación que el agua (un solo deshacer). El cuerpo guarda `marcas:[[x,y]…]` con las casillas que puso, para "regenerar orilla" (quita las suyas y sortea otras) y "quitar rocas". Saltea las casillas donde ya hay otro objeto. Borrar el agua o moverla **no** mueve ni borra las rocas.
- **Perillas** (en el cuerpo, valen por tipo): `orillaRocas`, `orillaDentro`, `musgoRocas` (sólo se aplican al regenerar la orilla; llevan `*`), `pasto` y `lirios` (se ven en vivo).
- **Rocas dentro del agua.** `NV.aguas.nivelEn(x,y)` da hasta dónde llega el agua a una roca metida en ella; `puente-motores` se lo pasa al motor de rocas (`nivelAgua`), que la moja hasta ahí. El agua no pinta sobre las casillas con objeto, y la roca se refleja como las demás.
- **Pastos, juncos y lirios los dibuja el agua** (`plantaDe`, `pintarPlanta`, `hojaLirio`): la franja de tierra junto a la orilla (humedad + 1,6 m) lleva briznas `\ | /` y juncos `! j` en matas (ruido por metro, no parejo), que se inclinan con el viento; los lirios son hojas `o`/`O` verdes y algún `*` de flor en matas sobre agua quieta y somera, sólo en cuerpos estancados.
- Cuerpos guardados antes de esto: no tienen `marcas` ni las perillas nuevas; toman los valores del tipo (pastos y lirios aparecen; las rocas sólo si se pulsa "regenerar orilla").

### Fondo propio del agua (23/11)

- **El agua tiene color de fondo.** Quien dibuja pasa `sc.fondo(col,fila,color)` (en el juego es `NV.fondoArte`, el mismo que usan los sprites; en el laboratorio, un búfer). El motor pone un fondo por celda de agua y **los glifos quedan sólo para lo que se ve de verdad**: crestas y valles de las olas, destellos, espuma, reflejos, piedras del fondo, lirios. El resto de la celda va vacío (`32`). Si quien dibuja no pasa `fondo`, se pinta como antes (todo con glifos): así las pruebas y cualquier otro llamador siguen igual.
- **Perillas** (por cuerpo, en el panel): `fondo` (0 azul marino ↔ 1 azul claro) y `fondoInt` (0 casi gris ↔ 1,5 muy saturado). El tono verde↔azul (`tono`) mueve el matiz del fondo y la profundidad lo oscurece (`claridad` decide con qué rapidez). Sólo toma una parte del color de lo reflejado y de la luz: el fondo no es el cielo. La niebla y el día/noche sí lo afectan.
- **Piedras y rocas dentro del agua** también llevan fondo (el color promedio del cuerpo), para que no queden huecos negros alrededor de sus glifos.
- Un glifo nunca es más oscuro que su propio fondo (se sube hasta que se lea).
- Costo: el fondo es un rectángulo por celda de agua en pantalla (`fArte`); un lago que llena la pantalla son decenas de miles. Medir antes de agrandar.

### Confluencias, plantas visibles y rocas en vivo (23/11, noche)

- **Uniones (`NV.aguas.unir(lista)`).** Si el final de un arroyo o río cae en otro río o en un lago (o su principio nace ahí), el cauce se **prolonga con dos puntos de más** que lo hacen girar hacia la corriente del otro (confluencia) o abrirse en abanico (desembocadura en un lago; salida de un lago). Es sólo forma, calculada del conjunto: no se guarda. Se detecta con la geometría de control de cada cuerpo (no con los campos, para no depender unos de otros). El juego la llama con la lista entera antes de agrupar; el laboratorio, `pintar`.
- **Mezcla donde dos aguas se superponen** (`pintar`, pasada 1): manda la más honda, con un borde salpicado y no una raya; la altura de ola y la pendiente se promedian por profundidad; las corrientes se suman; y donde chocan en ángulo hay más agitación (espuma).
- **Pastos y juncos** ahora se pintan también en las casillas donde el suelo no tenía glifo, con más densidad (hasta 2 m de orilla) y más verde. Antes quedaban tapados por el suelo.
- **Rocas: huecos estables.** Cada roca es el k-ésimo hueco de la orilla o de adentro, con su propia semilla; los huecos sólo dependen de los anteriores. Así **subir la perilla agrega al final, bajarla quita del final, y el tamaño o el musgo cambian la roca de cada hueco sin moverla**. `rocasTam` es la altura típica pedida (m; por defecto 0,3–0,6 según el tipo: ya no salen peñascos en un lago chico) y `rocasVar` reparte tamaños chicos y grandes alrededor de ese. Se escoge la clase del motor de rocas y se escala a esa altura. `semOrilla` (lo cambia "regenerar orilla") es el azar de todo el cuerpo.
- **Perillas en vivo** (`editor-aguas.js`, `rocasEnVivo`): `orillaRocas`, `orillaDentro`, `rocasTam`, `rocasVar`, `musgoRocas` se aplican a poco de moverlas (antes de soltar), comparando con las rocas ya puestas (`opsRocas`: cambia sólo las que cambiaron de receta, quita las que sobran, agrega las que faltan, no pisa otros objetos), y al soltar los pasos se juntan en **uno solo de deshacer** (`E.pilaLargo`, `E.colapsarPila`).

## Seleccionar objetos (Modo Dios, 23/11)

En la fila **Parcela** hay un tercer modo, junto a Añadir y Remover: **Seleccionar objetos**. Se arrastra un rectángulo sobre el terreno (en la pestaña Objetos) y todo objeto cuya casilla cae adentro queda seleccionado (teñido de oro; el rectángulo se ve de trazos). Mayús suma a lo ya seleccionado. **Supr / Retroceso o el botón "Borrar"** elimina todo de una vez, en **un solo paso de deshacer**; Esc suelta la selección. Clic derecho sigue borrando un solo objeto. Se selecciona por la casilla del objeto (`x,y`), no por su pie: una formación ancha cuyo centro queda fuera no entra. No incluye cuerpos de agua (esos se eligen en la pestaña Aguas). Código: `src/juego/editor.js` (`iniciarSel`, `moverSel`, `finSel`, `borrarSel`).

### Ondas de los pasos en el agua (23/11)

El jugador ya generaba ondas al pisar agua (`AG.actor`), pero eran físicas y diminutas (~1 cm, 28 cm de largo): nunca cruzaban el umbral donde la superficie pone glifo, así que casi no se veían. Ahora los golpes del actor llevan `vis` (0..1): además de la altura real suman una cresta/valle "de dibujo" (`o.rs` → `o.h`, ganancia ×5 sobre `amp·ondas` del cuerpo) que se abre ~2 m y se apaga con `dec·2.2`. Las ondas son más largas (0,42–0,62 m) para que el muestreo de filas (cuatro por metro) no las deshaga. Cascadas y lluvia no llevan `vis` y no cambian. Prueba: `aguas-juego` ("caminando por el agua se dibuja una estela").

## Motor de estructuras y ruinas (laboratorio, 23/11)

**Estado: sólo laboratorio.** `src/juego/estructuras.js` está en `modulos.js` (se carga y se prueba) pero el juego **no lo usa**: no está en la paleta del Modo Dios ni en `objetos.js`. Se integra cuando Marcos revise `preview/estructuras.html` y lo apruebe. No toca ni reemplaza rocoso, arbolado, pasto ni aguas.

**Esta tanda (14 tipos, 5 agrupaciones):** muro de piedra, muro de ladrillo, pared caída, cerca de piedra, columna, pilar, arco, escalera, chimenea, puerta, ventana, cerca de madera, puente, pozo. Agrupaciones: ruina, casa, pozo antiguo, cercado, puente roto. **No están todavía:** madera caída y troncos (A), campamentos (D), cuevas (F), objetos abandonados (G), estatuas y altares (H), complementos naturales (I), generación ambiental aleatoria, partes que reaccionan al viento, cuevas caminables.

**Arquitectura (la de rocas y árboles).** Un objeto es una *spec* chica y determinista `{tipo,mat,sem,semD,semV,escala,yaw,inclinacion,largo,alto,grosor,edad,deterioro,tono,lum,sat,estado:{musgo,liquen,humedad,vegetacion,tierra,hojas,quemadura,enterrada}}` más un sólido por distancia que cada celda recorre con un rayo a la inclinación de cámara del juego. La spec es lo único que se guarda (`aObjeto`/`deObjeto`, JSON); el dibujo siempre se regenera.

**Perillas separadas.**
- `edad` → juntas comidas, aristas redondas, tono lavado, hundimiento. No quita piezas.
- `deterioro` → qué bloques faltan (primero arriba y en las puntas), corona bajada, núcleo a la vista, escombro al pie, inclinación. Tiene su propia semilla `semD`.
- `semV` sólo decide dónde va el musgo y la vegetación; cambiarla no mueve nada de lo demás.
- `sem` decide la forma. `regenerar(spec,'forma'|'deterioro'|'vegetacion'|'todo')` sortea una sola.

**Edición.** `editar(spec,cambios)` devuelve `{spec,tocado:{forma,deterioro,pintado}}` sin mutar la original. Si sólo cambió apariencia o estado, el sólido y los rayos se reutilizan (caché por forma y por resolución). `plantilla(tipo,cambios)` modifica el *generador*: vale para lo que se cree después con `nuevo(tipo,sem)`, nunca para lo ya colocado. `variar(spec)` da otra forma de la misma familia.

**Agrupaciones.** `grupo(id,sem,{deterioro,edad})` → lista de partes `{id,spec,x,y}`; `descomponer` las separa para editar cada una (las demás no se mueven); `pintarGrupo` las dibuja ordenadas por y.

**Interfaces con los otros sistemas (ya definidas, aún sin cablear al juego):**
- Luz y sombra: `NV.entorno.luz` y `E.huella`; contorno: `E.contorno.silueta` (conectado como `estructuras`).
- Oclusión y profundidad: se pinta por `y` creciente como el resto de los objetos; el laboratorio lo prueba con un árbol y una roca delante.
- Zoom: todo está en metros; el motor traduce a celdas según CPM/RPM del contexto.
- Mundo: `aObjeto(spec)→{k:'estructura',e,h,s}`; `paraPaleta` entrega las entradas para la paleta del Modo Dios; `NV.motores.registrar({id:'estructuras',estado:'pendiente'})` expone la cara `editor`.

**Limitaciones conocidas.** Sin viento. Las tablas del puente y la cuerda del pozo son sólidos, no partes que se muevan. La vegetación sobre las piezas es sombreado, no plantas del motor de pasto. Los 14 tipos se midieron en 6–134 ms por estructura en frío (después, caché); en el juego real con cientos aún no se midió.

**Laboratorio:** `preview/estructuras.html` con vistas Muestrario (10 categorías × 3 variantes), Envejecer y deteriorar (matriz 4×4), Banco (controles reales, editar objeto vs generador, referencia, copias, semillas por capa, estadísticas de caché), Agrupaciones, Oclusión y distancia, y Favoritas (se guarda la receta). Pruebas: `node pruebas/estructuras.js`.


### Restos animales (categoría E, 23/11)

Once tipos nuevos en `Restos animales`: cráneo, costillas, cuernos, colmillos, huesos enterrados, esqueleto pequeño / mediano / grande, nido abandonado, madriguera y guarida. Materiales nuevos: `hueso` (rampa `. : - i n N`, fisuras con la edad) y `tierra` (`. , ; : o O`). Mismas perillas que el resto: edad, deterioro, estado (musgo, vegetación, tierra, enterrada), tono, luminosidad, saturación, y semillas separadas de forma, deterioro y vegetación.

- **Esqueleto = composición articulada**, no huesos sueltos: columna con cola, caja torácica (un arco por costilla, de un lado o de los dos), pelvis, cuatro patas de tres huesos abiertas sobre el suelo y cráneo en la punta del cuello. La proporción sale de `largo` (0,55 m pequeño, 1,7 m mediano, 4,2 m grande); el grande puede traer cuernos y colmillos (`cuernos` / `colmillos` fuerzan o quitan).
- **Deterioro lo desarma de verdad:** primero faltan piezas, después las que quedan se corren, se giran sobre el suelo y las costillas se abren. Con `deterioro` 0 está entero; cerca de 1, es un esqueleto incompleto y desordenado. `estado.enterrada` lo hunde en el suelo; `vegetacion`, `musgo` y `tierra` lo cubren.
- **Nido:** cuenco de ramitas entrecruzadas con cáscaras (material secundario `hueso`). **Madriguera / guarida:** montículo de tierra con la boca al sur, borde levantado y tierra sacada; la guarida es más grande y trae huesos en la entrada. El deterioro achica y rellena la boca.
- Se hacen con las mismas interfaces (`crear`, `editar`, `regenerar`, `aObjeto`, grupos) y entran al muestrario del laboratorio.

**Limitaciones de esta tanda:** sólo cuadrúpedos (nada de aves, serpientes ni peces); los huesos son estilizados (más gruesos que los reales) para que se vean a 13 columnas por metro; los dientes no se dibujan, salvo colmillos; la boca de la madriguera es un vacío oscuro, no un túnel con interior; no hay agrupaciones nuevas de restos (por ejemplo una guarida con su esqueleto).


### Humanos, gigantes, dragones, serpientes, batalla, tótem y círculo (23/11, noche)

Siete tipos más en `Restos animales`, con las mismas perillas y semillas.

- **Esqueleto humano** (1,7 m): columna, caja torácica en anillos, pelvis, brazos de tres huesos más mano, piernas con fémur, tibia, peroné y pie, y cráneo humano (bóveda redonda, cara corta, mandíbula). **De gigante:** el mismo esqueleto a escala 5,4 m con huesos más gruesos; `ciclope` (o 40% al azar) le deja una sola órbita grande.
- **Esqueleto de dragón** (9 m): columna con púas, cuello con curva, cola larga que se afina con púas, caja torácica grande, cuatro patas, **alas de huesos** (brazo, antebrazo, cuatro dedos largos y garra) y cráneo largo con cuernos (`cuernos:false` los quita).
- **Serpiente gigante** (12 m): cadena de vértebras sobre una curva en S que engorda a la mitad, un par de costillas cada dos vértebras y cráneo plano con colmillos.
- **Restos de batalla:** calaveras humanas, huesos largos y costillas (hueso); escudos de madera con su centro de hierro, algunos partidos por el deterioro; lanzas con cabeza de hierro, rotas en dos cuando el deterioro sube; flechas clavadas y tiradas; yelmo, peto, grebas y una espada rota. Usa **tres materiales por objeto** (`mat` base, `matB` secundario, `matC` terciario): hueso, hierro y madera.
- **Tótem de huesos:** pilar de madera (o de piedra con `mat:'sillar'`) con cráneos alternados a los lados, dos travesaños de huesos con cadenas de huesos colgando, y un cráneo grande con cuernos arriba. El deterioro tumba cráneos al pie y inclina el pilar.
- **Círculo ritual:** huesos largos puestos punta con punta en un círculo, de 4 a 8 cráneos (o `radios`) mirando al centro con un hueso hacia cada uno, y al centro dos huesos cruzados y un cráneo con cuernos. El deterioro corre y quita huesos.

Cambios del motor: cráneos por especie (bestia, humano, dragón, serpiente), piezas nuevas (caja girada, disco para escudos con corte, cascarón hueco para yelmos y petos), material `hierro` con óxido, tercer material, y costillas en anillo para el humano.

**Limitaciones:** los escudos y las placas son planos o ligeramente curvos; no hay sangre ni telas ni cuerdas (el tótem cuelga huesos, no ataduras); las flechas y lanzas son finas y a escala lejana quedan en pocas celdas; el esqueleto humano a zoom lejano se reduce a unas pocas celdas, como todo lo chico. No hay agrupaciones de estos restos todavía.

## Motor de cuevas y Umbrales (24/11)

**Estado: integrados al juego desde la sección «Sub-mundos» de más abajo.** Lo que sigue describe los motores tal como se hicieron en el laboratorio; antes de esa integración eran **sólo laboratorio**. `src/juego/cuevas.js` y `src/juego/umbrales.js` están en `modulos.js` (se cargan y se prueban) pero el juego **no los usa**: ni la paleta del Modo Dios, ni `objetos.js`, ni el bucle de `jugar.js`. Se integran con la autorización de Marcos. Laboratorio: `preview/cuevas.html` (Muestrario · Banco con linterna · Umbrales). Pruebas: `pruebas/cuevas.js` (93), `pruebas/umbrales.js` (41).

**La decisión: una cueva es un sub-nivel, no un hueco en el mapa.** El mapa guarda una sola altura por punto; una cueva necesita techo y aire. Cada cueva es una escena aparte, con su propia luz, y se entra y se sale por umbrales. Una boca de afuera lleva a una cueva; la cueva sale de su semilla, así que no hay que guardarla.

**Cómo es el motor.** Misma arquitectura que rocas y estructuras: una *spec* chica y determinista `{tipo,mat,sem,semD,semV,escala,largo,ancho,alto,corte,salidas,edad,tono,lum,sat,estado:{musgo,humedad,charcos,cristales,derrumbe}}` y un sólido por distancia que cada celda recorre con un rayo a la inclinación de cámara del juego. El plano son rejillas de 20 cm (distancia al aire, altura del suelo, altura del corte) sobre las que viven: roca, suelo, agua (una lámina que aparece donde el suelo queda por debajo), estalagmitas y columnas de calcita, bloques caídos y racimos de cristal. Los rayos se calculan por **bandas de 16 filas y sólo cuando se piden**: una cueva de 80 m cuesta lo que se ve.

**Es un corte, y se dice.** Con la cámara del juego una pared de 4 m taparía 7 m de suelo detrás. Por eso la roca se dibuja sólo hasta `corte` (a la altura de la cintura) y el techo no se dibuja: no se ven estalactitas. `alto` es la altura real (escala los espeleotemas y es lo que usará quien camine adentro). Un pasillo muy angosto (la grieta) se ve más por sus paredes que por su suelo.

**Tipos (6):** galería, cámara, grieta, caverna, cueva con lago, bifurcación. Materiales (4): caliza, basalto, arenisca, hielo. Glifos: roca `M`, suelo `O`, calcita `Y`, cristal `&`, agua `=` (extremo denso exclusivo en su capa); el musgo reutiliza los glifos del juego.

**Perillas.** `edad` → más calcita (no cambia el trazado). `derrumbe` → bloques caídos y escombro al pie; usa su semilla `semD`. `charcos`, `cristales` → cuántos. `musgo` y `humedad` sólo pintan (el sólido y los rayos se reutilizan); el musgo crece hacia las bocas, donde llega el día. `regenerar(spec,'forma'|'derrumbe'|'vegetacion'|'todo')`, `editar` (dice qué capa tocó), `plantilla`, `variar`, `aObjeto`/`deObjeto` → `{k:'cueva',c,s}`.

**Luz.** La cueva no usa el sol: cada boca deja entrar el día, los racimos grandes de cristal alumbran y quien llama pasa sus luces en `ctx.luces` (la linterna de quien camina). La luz estática se hornea una vez por resolución, con **línea de vista sobre el plano**: la roca corta la luz (comprobado). Las dinámicas se suman al pintar, con la misma línea de vista. `ctx.oscuridad` (0 = todo a la vista, para editar; 1 = la cueva de verdad) y `ctx.memoria` (cuánto se adivina sin luz).

**Lo que Umbrales y quien camine van a leer de la cueva** (ya implementado, sin cablear): `entradas(S)` → `[{id,x,z,dx,dz,r}]` (la boca y hacia dónde sale), `luces(S)`, `suelo(S,x,z)` → `{libre,aire,agua,honda,y}`, `libre(S,x,z)`, `rejilla(S,paso)` (pisables, para buscar caminos). Se comprobó que las bocas de cada tipo están en suelo libre y que se conectan caminando.

**Umbrales (`NV.umbrales`).** No dibuja nada ni sabe cómo es ningún interior: sabe qué puntos hay, a qué mapa lleva cada uno y si se puede cruzar.
- **La regla:** un umbral sin mapa elegido **no se cruza**. Tampoco si el mapa elegido no existe, no tiene puertas, la puerta ya no está o el umbral está cerrado. En todos esos casos actúa como tope (`bloqueaPaso(mapa,x,y)`) y devuelve un motivo y una frase **sin números** (`mensaje`).
- Un umbral: `{id,mapa,x,y,dx,dy,radio,tipo:'entrada'|'salida'|'paso',abierto,destino:{mapa,umbral?}|null}`. `dx,dy` es la dirección en que se cruza. Al llegar, quien camina aparece delante de la puerta de destino, mirando hacia adentro y fuera de su círculo: no vuelve a disparar el que lo trajo.
- API: `registrarMapa`, `registrar`, `elegirMapa(id,mapa,puerta?)`, `vincular(a,b)` (ida y vuelta), `desvincular`, `abrir`, `puede`, `detectar`, `bloqueaPaso`, `cruzar`, `paso(j)` (se llama en cada paso de quien camina: `j={mapa,x,y}`, se actualiza solo), `alCruzar`/`alBloquear`, `exportar`/`importar` (JSON), `aObjeto`/`deObjeto`.
- **`desdeCueva(mapaId,S)`** registra el interior como mapa y una salida por cada boca (sin destino hasta que se las ate). Así los interiores se agregan sin rehacer nada: se registra su mapa, se ata cada boca de afuera con `vincular`, y listo. La z de la cueva y la y de los umbrales son el mismo eje (hacia el sur).

**Qué falta para meterlo al juego (requiere autorización):** (1) que `jugar.js` llame a `paso(j)` y a `bloqueaPaso` al caminar; (2) una escena de interior que dibuje `NV.cuevas.pintar` en vez del tablero del mundo y use `suelo`/`libre` para caminar y `luces` + la linterna; (3) colocar y vincular umbrales desde el Modo Dios; (4) guardar el mapa actual en la partida.

**Limitaciones:** es un corte sin techo (no hay estalactitas ni lo que cuelga); pasillos muy angostos se leen por sus paredes; los interiores son una sola sala o galería por spec (varias cuevas conectadas entre sí se hacen con varios mapas y umbrales, no con una spec grande); sin objetos dentro (huesos, campamentos, ruinas: el motor de estructuras ya los dibuja, falta decidir cómo se colocan); sin viento; sin agua que corra (el agua tiene brillo y ondas pero es quieta); el laboratorio no se probó en celular.

## Sub-mundos: el Umbral, la entrada de cueva y el interior (24/11)

**Qué hay.** Tres piezas nuevas y cuatro enganches mínimos en código viejo:
- `src/juego/bocacueva.js` — **Entrada de cueva (exterior)**, objeto `{k:'bocacueva', r:{mat,ancho,alto,boca,edad,musgo,sem}, fx, fy:0, hx}`. Una pared de roca vista de frente (mira al sur) con un arco oscuro al pie. Es sólida (`OCUPAN`) **salvo el hueco del arco**: `hx` le dice a `huella()` (ediciones.js) que las casillas de la fila del frente con `|dx|<=hx` quedan libres. `ancho` y `boca` son impares (cuentan casillas). La imagen de cada receta se hornea una vez por resolución. Ventana de diseño: roca, ancho, altura, boca, desgaste, musgo. Va en la paleta como «Entrada de cueva (diseñar)».
- `src/juego/subescenas.js` — **el Umbral** y el interior. Objeto `{k:'umbral', r:{nombre, mundo:'cueva', dir, cueva:spec}}`. **La receta de la cueva vive dentro del objeto**: viaja en el archivo del mundo (`mundo-datos.js`) y en el borrador, y el deshacer de siempre la trae de vuelta. No cambió `FORMATO`: un objeto agregado puede llevar lo que quiera.
- `NV.mundo.objetosDe(k)` (ediciones.js) — los objetos agregados de un tipo; de ahí salen el registro de umbrales y el listado.

**El flujo en el Modo Dios.** Paleta › **Umbral** › clic en el mapa → pregunta *«Nombre del sub-mapa»* (por defecto: el nombre del panel y la casilla, `El claro 48,45`) y *«Su mundo es»* (hoy sólo **cueva**; la lista `MUNDOS` en subescenas.js es donde entran los próximos) → **crear** coloca el umbral con una **cueva aleatoria** (6 intentos, se queda con una que se pueda recorrer caminando de a un metro: `caminable()`). Clic sobre el umbral → la ventana de diseño: nombre, hacia dónde se entra, tipo de cueva, roca, escala, desgaste y el estado (musgo, humedad, charcos, cristales, derrumbe); «otra semilla» cambia la cueva. Si el clic cae sobre el hueco de una entrada de cueva, el umbral se coloca **una casilla detrás** (adentro): así el personaje entra por el arco y el muro lo tapa.
- Botón **mundos** (pie del Modo Dios): un cuadro con el mundo principal y cada sub-mundo: nombre, tipo, **cuadrante** (panel `pi:pj`) y casilla; un clic sobre uno lleva la vista hasta él.
- El umbral es **invisible en el juego**; el Modo Dios lo dibuja como un aro dorado con su nombre.

**Cruzar.** El registro de `NV.umbrales` se reconstruye desde los objetos cada vez que el mundo cambia. Cada umbral registra su mapa (`sub:x,y`) y una puerta de afuera (`sub:x,y:fuera`); el interior (`desdeCueva`) y la **boca obligatoria** se arman la primera vez que alguien se acerca (`materializar`) y se **vinculan** con la de afuera. Un umbral que no lleva a ningún lado **frena el paso** (`bloquea`, llamado desde `move`). Pisar la puerta de afuera deja al personaje dentro, en la casilla libre más cercana a la boca, mirando hacia adentro; pisar la boca deja al personaje afuera, delante de la entrada, mirando hacia afuera. El guardado, estando adentro, guarda **la casilla de afuera** (al reabrir el juego se aparece frente a la entrada).

**Adentro, el juego es el mismo.** El personaje camina por casillas de un metro con el mismo `move`, las mismas rutas por toque y la misma cámara. Al entrar se **cambian** `NV.sueloEn`, `NV.solidoEn` y `NV.alturaEn` por las de la cueva (`NV.cuevas.suelo/libre`: suelo `d`, agua baja `a`, honda `P`, roca `M`) y al salir se devuelven; afuera no cuestan nada, y por eso `pruebas/dorado.js` sigue «todo igual». Quién dibuja el cuadro: `draw_` llama a `NV.subescenas.dibujarEscena()` si `NV.escena` existe: cámara propia (misma suavidad), la cueva con `NV.cuevas.pintar` (linterna en `ctx.luces`, oscuridad 0,45, memoria 0,15), el embudo de luz del día que entra por la boca (se abre hacia afuera y se apaga con la distancia) y el personaje. `tictac` y `drawMap` ignoran los paneles del mundo mientras se está adentro.

**Enganches en código viejo (todos con la escena apagada son una comparación):** `dibujar.js` (despacho `bocacueva`/`umbral` y el desvío a `dibujarEscena`), `jugar.js` (`move` → `bloquea` y `alPisar`; `guardar`; `tictac`; `drawMap`), `editor.js` (la entrada de paleta con `alColocar` pregunta antes de colocar; el Modo Dios no se abre adentro), `creador.js` (campo de texto `txt` y `alCambiar` en un selector), `ediciones.js` (`bocacueva` en `OCUPAN`, `hx` en `huella`, `objetosDe`), `interfaz.js` (cuadro `umbralAsk`, cuadro `mundos`, botón `mundos`).

**Limitaciones.** Una cueva por umbral y una sola boca (`salidas:1` forzada); adentro es un corte sin techo y los objetos del sur (estalagmitas, columnas) no tapan los pies del personaje; no hay otros personajes ni viento adentro; las galerías angostas pueden no recorrerse por casillas de un metro (la ventana de diseño avisa «tiene tramos angostos»); la primera vez que se entra, hornear la luz de la cueva tarda un instante; la entrada de cueva sólo mira al sur. El nombre por defecto lleva la casilla (números) y se muestra tal cual en el cuadro de arriba: se puede cambiar al crear. Probado en Chrome de escritorio, no en el teléfono. Pruebas: `pruebas/subescenas.js`.

**Ajustes del mismo día (salir y Modo Dios adentro).** (1) El umbral de la boca interior ya no cuelga de un punto de la boca: se apoya en **la casilla libre más cercana** (radio de una casilla), así siempre hay una casilla que se puede pisar; antes, en algunas cuevas, ese punto quedaba entre casillas o pegado a la roca y no se podía salir. `pruebas/subescenas.js` entra y sale de 20 cuevas al azar. (2) **El Modo Dios se abre adentro**: la paleta y las parcelas se esconden y aparece el panel «Sub-mundo» con *editar esta cueva* (la misma ventana de diseño; al aplicar, la cueva se rehace en el lugar sin sacar a nadie) y *salir de la cueva*; la cámara libre (Espacio + arrastrar) y deshacer/rehacer funcionan. Adentro no se colocan objetos: el motor de cuevas todavía no tiene objetos propios.

### Entradas de cueva en 3D (24/11, tarde) — reemplaza el arco plano

La entrada ya no es una pared dibujada de frente: es una masa de roca en 3D con un túnel tallado, dibujada con la misma cámara del juego (un rayo por casilla de pantalla, como las rocas y las cuevas). Por eso se ve igual de frente, en tres cuartos o de lado: sólo gira la masa. Vive en `src/juego/bocacueva.js`.

- **Receta** `{tipo, cara, mat, ancho, alto, prof, boca, forma, pasto, rocas, veg, edad, musgo, sem}`, todo en metros.
- **tipo**: `muro` (pared de roca), `monticulo` (loma de pasto con la roca asomando alrededor de la boca), `penasco` (varias rocas amontonadas).
- **cara**: `sur` (de frente), `sureste` y `suroeste` (tres cuartos), `este` y `oeste` (de lado). De lado la cara va ladeada 20° hacia la cámara: con la cámara mirando al norte una cara que mira al este queda exactamente de canto y la boca no se vería. La masa se corre al norte para que la boca quede en su extremo sur y nada caiga al sur del punto de entrada.
- **forma de la boca**: arco redondo, irregular, baja y ancha, alta y angosta. Siempre hay boca: es el hueco por donde se entra y por donde se sale. Adentro oscurece con la profundidad.
- **alrededor**: pasto, rocas sueltas, arbustos y enredadera, musgo y desgaste. Los árboles de alrededor se ponen con las herramientas de árboles de siempre.
- **El cuerpo**: `occ` son las casillas sólidas, sacadas de la propia forma (`mundo/ediciones.js huella` las usa cuando existen); la casilla de afuera y el camino hasta el umbral quedan siempre libres. `um` es la casilla del túnel donde va el Umbral y `dirIn` la dirección en que se cruza (incluye diagonales: `noreste`, `noroeste`).
- **Umbral automático**: al colocar la entrada, el editor llama a `trasColocar` y se abre la pregunta del Umbral ya apuntando adentro del túnel, con el nombre por defecto y la dirección de entrada. Salir es el mismo punto.
- **Dibujo**: la imagen se hornea por bandas de filas, sólo las visibles, con un presupuesto de ~18 ms por cuadro; lo que falta se ve en el cuadro siguiente. Lo que cae al sur del ancla sube su prioridad de dibujo para que el suelo de esas filas no lo tape.
- Las entradas colocadas con la versión anterior (arco plano) hay que volver a colocarlas.

## Multijugador (rama `multijugador`, 24/11)

Decisiones aprobadas: servidor en la PC y la red local durante el desarrollo, preparado para mudarse a un alojamiento permanente; WebSocket con la librería `ws` (la única dependencia, sólo del servidor; el juego sigue sin dependencias); persistencia con diario de operaciones e instantáneas, escritura atómica y respaldos, fuera del código y detrás de una interfaz `almacen` (SQLite después); el modo solitario no cambia; escenas compartidas para las cuevas (la colisión interior multijugador se pospone, la arquitectura no). Cuentas y selección de personajes: al final; mientras, identidades temporales de prueba por el mismo apretón de manos que usará la autenticación.

Punto de restauración: etiqueta `antes-multijugador` (= `6537e0e`, el último commit de `main` antes de esto) y un respaldo de datos y repositorio en `../respaldos/`.

### Etapa 1 — el servidor carga el mundo sin pantalla
- `servidor/cargar-mundo.js` evalúa los módulos de `NV_MODULOS_SERVIDOR` (declarada en `src/modulos.js`) con el mismo código del cliente. Cada llamada devuelve un mundo aparte. No usa DOM ni `window` global.
- Todo módulo de `NV_MODULOS` está en `NV_MODULOS_SERVIDOR` (decide estado: terreno, rocas, agua, topes, ediciones…) o en `NV_MODULOS_SOLO_CLIENTE` (dibuja, personajes, editor, escenas, interfaz). `pruebas/servidor-mundo.js` falla si un módulo nuevo no está en una de las dos. `index.html` y `pruebas/cargar.js` no leen esas listas: el cliente no cambia.
- Algunos motores (rocas, árboles, topes, entradas de cueva) traen sus funciones de dibujo en el mismo archivo que su estado; quedan cargadas pero sin lienzo nadie las llama. Separarlas es un trabajo de limpieza posible, no necesario.
- Prueba de paridad: cliente completo y servidor reciben las mismas ediciones (suelo, altura, rocas, formaciones, entradas de cueva, topes, agua, caminos, quitar objeto) y dan la misma respuesta en 25 921 casillas, y el mundo exportado es idéntico.
- Pendiente para la etapa de escenas: `NV.subescenas` (cuevas) es de cliente; el servidor necesitará su parte de estado (quién está en qué escena, colisión interior) separada del dibujo y de la interfaz.

### Etapa 2 — el almacén del mundo oficial (principio central)

**El Modo Dios edita el MUNDO OFICIAL, no una copia del navegador.** La única fuente de verdad es el servidor; GitHub guarda el código y el mundo base (la semilla), el servidor guarda el estado definitivo. Acá se construyó la parte del servidor que guarda y protege ese estado; todavía no hay conexión con el cliente (etapas siguientes).

- `servidor/almacen.js`: el DIARIO (un renglón por cambio: secuencia, hora, autor, operación, inversa y huella del mundo resultante; sólo se agrega, cada renglón lleva su suma), las INSTANTÁNEAS (el mundo entero en una versión; una versión escrita no se pisa) y los RESPALDOS (copias completas con fecha y motivo). Escritura atómica (temporal + fsync + renombrar), candado contra dos procesos, reparación de un último renglón cortado (la cola se guarda aparte) y negativa a abrir si hay un renglón dañado en el medio. La interfaz es asíncrona y sólo pide el contrato: una versión SQLite entra sin tocar nada más (`pruebas/almacen.js` es el contrato).
- `servidor/mundo-oficial.js`: un mundo nuevo nace de la generación base actual, sin ediciones (versión 0). `aplicar(op, autor)` valida y aplica entera o no aplica (un lote que falla a la mitad se deshace), anota en el diario y numera; las ediciones simultáneas se hacen en serie. `reconstruir(n)`, `restaurar(n)` (crea una versión nueva y respalda antes: la historia no se borra), `copiaCompleta()` / `importarCopia()` (la copia se rechaza si no da su huella o es de otra semilla), `auditar()` (rehace todo el diario desde cada instantánea y compara todas las huellas).
- **Protección ante actualizaciones del código:** al abrir, el servidor rehace el diario desde la última instantánea y compara la huella de cada paso. Si el código nuevo da otro resultado para algún cambio ya guardado, NO arranca y dice cuál; el diario y las instantáneas no se tocan. (La huella de colisión del mundo entero para aprobar cambios de apariencia llega en una etapa próxima.)
- `src/mundo/huella.js` (cliente y servidor): `NV.canonico`, `NV.sha256` (a mano, igual al de Node) y `NV.huella`. Es lo que después permitirá comprobar en el Modo Dios que PC y teléfono tienen exactamente los mismos datos.
- Los datos viven en `datos/` (o en `NATIVA_DATOS`), que git ignora: el código nunca los pisa.
- Los motores, el Modo Dios, el modo solitario y la huella dorada no cambiaron.

## Multijugador — Etapa 3: servidor de red (rama multijugador)

`servidor/red.js` (WebSocket + HTTP), `servidor/identidad.js` (identidad y permisos), `servidor/iniciar.js` (arranque). Única dependencia del
proyecto: `ws` 8.23.0 (subido desde 8.18.0 por CVE-2026-48779, agotamiento de memoria con fragmentos diminutos), sólo en `servidor/package.json`. El juego sigue sin dependencias y el cliente todavía no se toca.

**Protocolo v1** (JSON): `hola{token,desde?,huella?}` → `bienvenida{modo:'completo'|'incremental'}`; `editar{n,op}` → `ok{n,seq,huella}`
y a los demás `op{seq,op,autor,huella}`; `restaurar{n,version}` → todos reciben `mundo{...}`; errores con código
(`version, token, permiso, invalida, formato, desconocido, ritmo, orden`). HTTP: `GET /salud`, `GET /copia` y `POST /importar` (estos dos con
`Authorization: Bearer <clave>`).

**Reglas**: sólo el servidor decide (un jugador que intenta editar recibe `permiso` y nada cambia; una edición inválida no se guarda ni se difunde);
las ediciones se aplican en serie y cada una recibe una versión única; la reconexión es incremental sólo si la versión y la huella del cliente
coinciden con el diario, si no recibe el mundo entero; topes de tamaño (256 KB), de ritmo (60 msg/s), de conexiones y de cola lenta; latidos;
lista de orígenes (`NATIVA_ORIGENES`). La clave de administrador vive sólo en `NATIVA_ADMIN_TOKEN` (servidor); se compara por huella y nunca se
escribe en registros ni respuestas. Cuentas y personajes sólo cambiarán `identidad.autenticar`.

Arranque local: `cd servidor && npm install && NATIVA_ADMIN_TOKEN=<clave de 16+ caracteres> node iniciar.js` (puerto 8787, datos en `datos/`, ignorado por git).
Prueba: `node pruebas/red.js` (se omite si falta `npm install`).

## Multijugador — Etapa 4: el cliente en modo oficial (rama multijugador)

**Cómo se activa.** Sólo con `?oficial` en el enlace (`?oficial=wss://servidor` para elegir servidor; sin valor usa `NV.SERVIDOR_OFICIAL`, que se fija al publicar,
o `ws://<mismo host>:8787` en desarrollo). Sin `?oficial`, `index.html` es el modo solitario de siempre: el módulo `juego/oficial.js` se carga y no hace nada
(`NV.oficial.activo=false`), no abre ninguna conexión y el borrador local funciona igual. Pasar el enlace de siempre al modo oficial es una decisión de una etapa posterior.

**Archivos tocados.** `src/juego/oficial.js` (nuevo), `src/juego/editor.js` (la compuerta), `src/juego/jugar.js` (una línea de arranque), `src/juego/interfaz.js` (el panel),
`src/style.css`, `src/modulos.js`. Ningún motor, ni de terreno, agua, rocas, árboles, viento, luz, movimiento o cámara, se tocó.

**La compuerta.** Todo cambio del Modo Dios pasaba ya por tres puntos de `editor.js` (`hacer`, `deshacer`, `rehacer`). Ahora los tres llaman a `aplicarAlMundo(op)`:
en solitario es `NV.mundo.editar` (igual que antes); en modo oficial es `NV.oficial.editar`, que aplica la edición acá en el acto, la manda al servidor y deja que éste decida.
Si el servidor la rechaza, o la huella no coincide con la suya, el cliente baja el mundo oficial entero y descarta lo deshecho/rehecho (ya no vale).

**Reglas del modo oficial.**
- El mundo se baja ANTES de generar el primer panel. El borrador local y `mundo-datos.js` no se leen ni se escriben.
- Sin conexión, o sin clave de administrador, el Modo Dios es de solo lectura (también deshacer/rehacer): no se guarda nada para mandarlo después.
- Se guarda una réplica del último estado oficial (`nativa.oficial.v1`) para abrir rápido y ver el mundo sin conexión. No es fuente de verdad: se verifica por huella al abrirla y
  el servidor la comprueba al conectar (si no coincide, manda el mundo entero). Sin réplica ni servidor se ve el mundo base vacío, no uno inventado.
- Reconexión automática con espera creciente; incremental si coincide la huella, completa si no. Latido propio para detectar conexiones muertas.
- Si el mundo cambia bajo los pies del personaje, se lo corre a la casilla libre más cercana.
- Dentro del Modo Dios se ve el estado, la versión y el código (huella) del mundo; fuera, sólo palabras («mundo oficial · sin conexión · solo lectura»), nunca números.

**La clave de administrador.** Es la variable `NATIVA_ADMIN_TOKEN` del servidor: no está en el código, ni en el enlace, ni en GitHub, ni en ninguna respuesta del servidor
(`node pruebas/produccion.js` lo vigila). Se escribe en el panel del Modo Dios («clave»), se prueba contra el servidor y sólo se recuerda en ese dispositivo (`nativa.admin.v1`)
si el servidor la acepta como de administrador; «olvidar» la borra. Mientras se escribe, el teclado no mueve al personaje ni abre nada. En producción viaja siempre cifrada (wss/https).
El panel ofrece además «copia» (baja la copia completa) e «importar» (reemplaza el mundo oficial por una copia, con confirmación y respaldo previo del servidor). El botón «exportar»
del Modo Dios baja la copia completa del servidor en modo oficial.

**Restringir el origen antes de publicar (obligatorio).** El navegador manda siempre la cabecera `Origin` (esquema + dominio, sin ruta). Para GitHub Pages:
`NODE_ENV=production NATIVA_ORIGENES=https://marcossantiagocenteno-png.github.io NATIVA_ADMIN_TOKEN=<clave de 16+ caracteres> NATIVA_DATOS=<volumen persistente> node servidor/iniciar.js`.
Con `NODE_ENV=production` el servidor se niega a arrancar sin `NATIVA_ORIGENES` o sin clave, y no acepta conexiones web sin origen (`/salud` sí responde sin origen, para el control de vida
del alojamiento). Dejarlo abierto (sin lista) es sólo para desarrollo. La lista protege contra páginas ajenas; la autoridad sigue siendo la clave de administrador. Pages es https: el servidor
tiene que estar detrás de TLS (wss://), lo que dan los alojamientos con HTTPS propio.

**Pruebas.** `node pruebas/produccion.js` (clave fuera de los archivos; el servidor publicado exige orígenes) y `NODE_PATH=/tmp/pp/node_modules node pruebas/chrome-oficial.js`
(Chrome real: solitario intacto, administrador y jugador, clave escrita con el teclado, edición/deshacer vía servidor, reconexión incremental, solo lectura sin conexión,
reinicio del servidor, restaurar, importar con confirmación, copia, arranque sin servidor con y sin réplica, origen no permitido).

### Decisiones tomadas tras la etapa 4 (para las etapas siguientes)
- **Réplica local del último mundo oficial: se conserva.** Sirve para ver el mundo sin conexión. Es sólo de lectura: nunca modifica ni sustituye el mundo del servidor
  (se verifica por huella al abrirla y el servidor la revisa al conectar). Cómo probar el modo oficial a ojo: `docs/PROBAR-OFICIAL.md`.
- **Pantalla inicial (hecha en la etapa 6, ver abajo):** dos accesos. **Invitado**: entra al mundo compartido como jugador normal, sin permisos de administrador, con un
  personaje temporal. **Administrador**: acceso protegido por contraseña, con permisos para usar el Modo Dios. Sin cuentas definitivas ni progreso individual guardado.
  Esa pantalla sólo reemplazará lo que hoy hacen `?oficial` y el botón «clave» (la identidad ya llega al servidor por `identidad.autenticar`, que es lo único que cambiará).
- **Orden de trabajo:** primero conexión y sincronización de jugadores; la pantalla inicial y las identidades después.

## Multijugador — Etapa 5: jugadores conectados y sincronizados (rama multijugador)

**Qué hay.** `servidor/presencia.js` (jugadores temporales y validación), mensajes nuevos en `servidor/red.js` (`mover`, `escena`, `reaparecer`, `resync`; `j+`, `j-`, `mov`, `pos`;
la `bienvenida` trae `yo` y `jugadores`), `src/juego/jugadores.js` (cliente) y dos enganches en `jugar.js`. Sin `?oficial` el módulo existe pero no está activo: modo solitario intacto.

**Reglas.**
- **Identidad temporal:** cada conexión estrena personaje. `id` interno al azar (`j` + 12 hex), independiente del nombre visible (`Viajero-XXXX`) y de la identidad del dispositivo. Al desconectarse
  desaparece de todos los clientes; al reconectarse se estrena otro y nace de nuevo cerca del inicio: no hay progreso que recuperar. Con `?oficial` el cliente tampoco guarda posición ni zoom (`jugar.js`).
- **Nacer:** el primero en la casilla de partida; los siguientes, en la casilla libre y desocupada más cercana (anillos, al azar dentro de cada anillo, sin agua somera si se puede).
- **El servidor manda:** el cliente anticipa el paso y lo avisa; el servidor lo valida con `NV.sueloEn`/`NV.solidoEn` (el mismo código del juego, cargado en el servidor; no hay una segunda colisión)
  y con el ritmo (186 ms por paso, margen de 20 % y ráfaga de 4). Lo que no vale se corrige con `pos`, que sube la época del jugador; los pasos que ya venían en camino con la época vieja se descartan
  sin responder. Los jugadores no se bloquean entre sí al caminar (pueden superponerse); sólo al nacer o ser reubicados se busca una casilla desocupada.
- **Obras:** tras cada edición, restauración o importación el servidor revisa a todos; a quien quedó dentro de un obstáculo lo corre a la casilla libre más cercana, se lo dice a él (`pos`, con aviso) y a
  los demás (`mov` con `salto`).
- **Cuevas:** al entrar a una cueva el jugador sale de la vista de los demás; al salir vuelve cerca de donde estaba (el servidor lo corrige si es lejos o inválido). Cuevas compartidas: etapa posterior.
- **Los ajenos:** son personajes de `NV.personajes` creados con `NV.nuevoPersonaje` y movidos con `NV.avanzarPersonaje`; los pasos llegan a tirones y se encolan para darlos al ritmo del juego. No se tocó el motor
  de personajes, ni las animaciones ni el dibujo. El sprite es el del jugador (monito) con el nombre encima; mi propio personaje conserva el nombre de siempre.
- **Mundo y presencia:** pedir el mundo entero otra vez ahora es el mensaje `resync` (no corta la conexión ni cambia de personaje). Se retiró del cliente la reubicación local por obras: la decide el servidor.
- **Pendiente a propósito:** filtrar por zona de interés (hoy se avisa a todos; el punto de entrada es `avisarJugadores`), jugadores compartidos dentro de cuevas, apariencias y la pantalla inicial.

**Pruebas.** `node pruebas/presencia.js` (reglas, sin red), `node pruebas/red-jugadores.js` (siete clientes por red), `pruebas/chrome-jugadores.js` (tres Chrome independientes).

## Multijugador — Etapa 6: identidad visual, portada y acceso Invitado / Administrador (rama multijugador)

**Dirección artística (de la portada del libro «Nativa: Los lobos de la niebla»; referencia para etapas futuras, aplicada hoy sólo a la portada del juego).**
- *Atmósfera:* bosque de noche, pelado, con neblina; misterio y tensión contenida, con melancolía. Nada épico ni brillante: ni castillos, ni dragones, ni metal pulido, ni runas fluorescentes.
- *Color:* casi todo azul-negro y gris pizarra azulado; una sola luz fría, lila-violeta, que viene de arriba y del centro (la niebla). Lo cálido es escaso y vale mucho: piel, marcas ocres,
  verde salvia de la ropa y el oro del nombre. Paleta desaturada, un acento cálido por zona.
- *Luz:* claroscuro de poca luz general; rostros apenas iluminados de frente; bordes que se pierden en viñeta; árboles como siluetas.
- *Personajes (para futuros diseños):* gente seria, contenida, con marcas rituales pintadas en la piel (rayas ocres en mejillas, línea vertical en el labio), trenzas largas, capuchas, pañuelos
  y cuellos tejidos con motivos geométricos, cuero y lino; flechas, colgantes de garra o piedra rojiza. Siluetas legibles por la capucha, la trenza o el pañuelo. Sin armaduras.
- *Criaturas:* animales reales y grandes (lobos de pelaje denso, ojos pálidos) que comparten el bosque y presionan desde el borde del encuadre; amenaza natural, no monstruo de videojuego.
- *Materiales:* corteza negra y húmeda, pelaje, cuero, lino y lana, hierba mojada, pétalos pálidos flotando.
- *Composición:* triángulo con el personaje principal en el vértice inferior central; ramas que forman un arco sobre el título; peso a la derecha (criaturas) contra las figuras de la izquierda.
- *Marco (de la segunda imagen):* filete fino, borde punteado y esquinas en abanico de rayos, en el oro del juego.
- *Cómo se aplicó:* ver «Portada» abajo. Los colores de la interfaz no cambian (negro, blanco, oro viejo): el violeta y los azules grisáceos viven sólo en el arte de fondo de la portada.

**Portada (`src/juego/portada.js`, marcado en `interfaz.js`, reglas al final de `style.css`).**
- `index.html` (sin parámetros) abre la portada. Con `?solitario` o `?oficial` no hace nada y el juego arranca como siempre. En la portada el juego **no** arranca detrás
  (`jugar.js`: una línea). Los botones y el campo son elementos reales; no hay imágenes: el fondo es un lienzo (cielo con resplandor lila, tres planos de árboles pelados generados con una semilla fija,
  neblina que deriva, pétalos y hierba hechos de glifos, y de vez en cuando un par de ojos pálidos en la oscuridad), el marco y el título son SVG (el título lleva un filtro que le da el borde gastado).
  Se detiene con la pestaña oculta y respeta `prefers-reduced-motion`. Sin tipografías externas.
- **Invitado** → recarga con `?oficial` y borra cualquier sesión de administrador de la pestaña. **Administrador** → muestra el campo; la contraseña se manda UNA vez a `POST /entrar`;
  con la sesión que devuelve el servidor guarda `{s, u}` en `sessionStorage` (sólo esa pestaña) y recarga con `?oficial`. **Modo solitario (sin servidor)** → enlace a `?solitario`.
- La portada consulta `GET /salud` (cada 12 s mientras está abierta): dice si el mundo oficial responde y, si el servidor no tiene clave de administrador configurada (`admin:false`), lo dice con el nombre de
  la variable (`NATIVA_ADMIN_TOKEN`) y no deja intentar. Los errores se leen en la propia portada: «Contraseña incorrecta», «Demasiados intentos. Espera N minutos…», «No se pudo contactar con el servidor».
- **A qué servidor se conecta** lo decide `src/juego/destino.js` (`NV.destino.elegir`), una sola regla para la portada y el modo oficial:
  1. Un servidor pedido en el enlace (`?servidor=…` en la portada, `?oficial=…` en el juego) sólo se acepta si la **página** está en un entorno de prueba (abierta como archivo `file:`, en `localhost` o en una
     red privada: 127/8, 10/8, 172.16/12, 192.168/16, 169.254/16, `::1`, `fc00::/7`, `fe80::/10`) **y** el servidor pedido también es `localhost` o de red privada (sólo literales: un nombre cualquiera podría
     apuntar a Internet). En una página pública, con o sin https, el parámetro se ignora: un enlace no puede mandar a nadie —ni su contraseña— a un servidor ajeno.
  2. Si no, `NV.SERVIDOR_OFICIAL`. 3. Si tampoco hay y la página es de prueba, el servidor del propio equipo (puerto 8787). 4. Si nada de eso, el servidor oficial está **pendiente**.
  Una página https sólo acepta `wss://`.
- **`NV.SERVIDOR_OFICIAL` es configuración PENDIENTE.** Está definida, vacía y marcada en `destino.js`; no se rellena hasta publicar el servidor (y entonces con `wss://…`). Mientras esté vacía, una página
  publicada no se conecta a nada: la portada dice «El servidor oficial todavía no está disponible. Mientras tanto puedes jugar en Modo solitario.», desactiva el acceso de administrador, «Invitado» avisa en vez de
  navegar, no se hace ninguna petición ni se abre ningún WebSocket, y `?oficial` en el juego se detiene con el mismo aviso. El modo solitario no se toca. La sesión guardada también lleva la dirección del
  servidor que la emitió y el cliente no la manda a otro.

**Autenticación (servidor).**
- **La contraseña** (`NATIVA_ADMIN_TOKEN`, mínimo 16 caracteres; una contraseña más corta se rechaza al arrancar, no se ignora en silencio) se comprueba sólo en `POST /entrar`
  (`identidad.entrar`): hash SHA-256 y comparación en tiempo constante contra todas las claves. Nunca se devuelve, se registra ni se guarda en el navegador.
- **La sesión** (`servidor/sesiones.js`) es `s1.<datos>.<firma>`; firma HMAC-SHA256 con **otra clave** (`NATIVA_SESION_CLAVE`, mínimo 32 caracteres, que no puede ser ni contener la contraseña).
  Los datos: id de usuario al azar, rol, vencimiento (12 h), identificador único (para revocarla) y una marca derivada de la contraseña vigente. Por eso una sesión alterada, de otra clave de firma, vencida,
  cerrada, o emitida con otra contraseña, no vale. Cambiar `NATIVA_SESION_CLAVE` cierra todas las sesiones; cambiar `NATIVA_ADMIN_TOKEN` también. Cada sesión lleva además su hora de emisión (`i`).
- **Las sesiones cerradas siguen cerradas tras un reinicio.** `POST /salir` apunta el identificador y el vencimiento de la sesión (nunca la sesión ni su firma) en `sesiones-revocadas.json`, dentro de la
  carpeta de datos del servidor (`NATIVA_DATOS`, el volumen persistente), con escritura atómica (archivo temporal, `fsync` y renombrar). Al arrancar se lee y se descartan las entradas vencidas (una sesión vencida
  ya no vale por sí sola); también se poda al revocar. Si el archivo existe pero está dañado no se puede saber qué estaba cerrado: se aparta como `sesiones-revocadas.json.danado-<hora>` y, por seguridad, dejan de
  valer **todas** las sesiones emitidas antes de ese arranque (el administrador entra de nuevo). Si la revocación no se puede escribir en disco, `/salir` responde 500 `revocacion-no-guardada` (no finge) y la sesión queda
  cerrada en memoria mientras el servidor siga encendido. **Requisito del alojamiento:** la carpeta de datos tiene que sobrevivir a los reinicios; en un disco efímero, cada reinicio revive las sesiones cerradas que
  aún no hayan vencido (máximo 12 h) salvo que se cambie `NATIVA_SESION_CLAVE`.
- **El token crudo ya no da poder.** `hola.token` es sólo la identidad temporal de invitado y siempre da rol `jugador`, por largo o parecido a una contraseña que sea (se probó). `hola.sesion` es lo
  único que da rol `admin`. Tampoco sirve como `Bearer` de `/copia` e `/importar`: ahí se manda la sesión. Una sesión que vence con la conexión abierta deja de poder editar y restaurar (error `sesion`).
- **Freno de intentos:** por **bloque de red**, 5 fallos en 10 minutos bloquean (429 con `Retry-After`; mientras dura ni la contraseña buena entra). El bloque es la dirección completa en IPv4 y el **/64** en IPv6
  (quien tiene una red IPv6 propia dispone de millones de direcciones dentro de su /64; una IPv4 escrita como `::ffff:a.b.c.d` cuenta como la IPv4). El intento se cuenta **antes** de la demora, así que 30 peticiones
  simultáneas no suman más de 5 comprobaciones; la demora es la misma con acierto y con fallo (400 ms). La cuenta vive en memoria (se reinicia al reiniciar el servidor) y no hay límite global: con una contraseña
  larga y al azar (`generar-claves.js`) basta; un atacante con muchas redes distintas sigue necesitando adivinarla.
  **Condiciones para `NATIVA_CONFIAR_PROXY=1`.** Por defecto está **apagada**, ningún archivo del servidor la enciende y la dirección sale de la conexión: `X-Forwarded-For` se ignora porque cualquiera puede escribirla.
  Encendida, el freno usa el **último** elemento de `X-Forwarded-For`. Sólo es correcto si se cumplen las TRES condiciones: (1) hay **exactamente un** proxy delante del servidor; (2) ese proxy **añade al final** de
  la cabecera la dirección real de quien se conectó (y no la reemplaza por la del anterior ni la deja intacta); (3) el servidor **no se puede alcanzar sin pasar por ese proxy** (de lo contrario cualquiera se conecta
  directo y escribe la cabecera que quiera). Si falla (1) o (2), todos los visitantes comparten una sola cuenta (cinco fallos de cualquiera bloquean a todos, incluido el administrador) o el freno se esquiva; si falla (3), se
  esquiva por completo. No se supone cómo funciona el proxy de ningún proveedor: **al elegir alojamiento hay que comprobar esas tres condiciones con ese proveedor antes de encender la variable** (p. ej. enviando una
  petición con una cabecera inventada y viendo qué le llega al servidor).
- **Cerrar sesión:** `POST /salir` revoca la sesión (de forma persistente, ver arriba) y corta la conexión de administrador abierta; el botón «cerrar sesión» del Modo Dios lo usa y vuelve a la portada.
- **Producción:** `NODE_ENV=production` exige `NATIVA_ORIGENES`, `NATIVA_ADMIN_TOKEN` y `NATIVA_SESION_CLAVE`. En desarrollo, sin `NATIVA_SESION_CLAVE` se usa una al azar por arranque (las sesiones no
  sobreviven a un reinicio; las revocaciones se guardan igual). `node servidor/generar-claves.js` imprime dos valores al azar (contraseña y clave de firma); no guarda nada.
- **HTTP nuevo:** `POST /entrar {clave} → {sesion, vence}`, `POST /salir`, y `GET /salud` ahora trae `admin` (sólo sí o no). Mensaje WebSocket nuevo: `hola.sesion`; código de error nuevo: `sesion` (cierre 4004).

**Lo que cambió en lo existente.** `oficial.js`: sin formulario ni almacenamiento de la contraseña (se borra la clave `nativa.admin.v1` si una versión anterior la dejó), usa la sesión; el panel del Modo Dios cambia el
botón «clave» por «cerrar sesión». Las pruebas que entraban con la contraseña como token ahora entran con sesión (`pruebas/sesion.js`); las de Chrome que abren `index.html` sin parámetros ahora llevan `?solitario`.
No se tocó ningún motor, ni el Modo Dios (más allá de ese botón), ni la presencia, ni la persistencia del mundo.

**Pendiente a propósito:** elegir alojamiento y publicar el servidor (rellenar `NV.SERVIDOR_OFICIAL` con `wss://…`, variables de entorno, comprobar las tres condiciones de `NATIVA_CONFIAR_PROXY` si hay proxy, volumen persistente para la carpeta de datos); cuentas definitivas; el nombre propio del personaje; aplicar la dirección
artística a personajes, criaturas y escenarios.

**Cierre de la etapa (auditoría).** Persistencia de revocaciones (`pruebas/revocadas.js`), freno por /64 y condiciones de proxy (`pruebas/freno.js`), regla única de destino y servidor pendiente (`pruebas/destino.js`,
`pruebas/chrome-https.js`: página publicada simulada, sin tráfico y sin WebSocket mientras esté pendiente; modo solitario sin red).

**Pruebas.** `node pruebas/acceso.js` (servidor: contraseña, sesiones, falsificaciones, freno, registros), `pruebas/produccion.js`, `pruebas/chrome-portada.js` (portada en cinco tamaños, Invitado, Administrador, solitario, reconexión).


---
## Multijugador — Etapa 7: respaldos automáticos (rama multijugador, 24/11)

Estudio previo (en la conversación, sin código): comparación de alojamientos gratuitos, investigación de Oracle Cloud Always Free y diseño del respaldo. **Decisiones aprobadas por Marcos:** empezar con Oracle Always Free; respaldos fuera de Oracle en **Backblaze B2 con tres buckets** y Object Lock en modo Compliance; **cifrado `age`** con la clave maestra fuera de GitHub y de Oracle; copias **cada 6 horas** (retención 2 días), **diarias** (7) y **semanales** (28); **DuckDNS** para empezar. Detalle completo, claves, riesgos y pasos manuales en `docs/RESPALDOS.md`; migración de nombre en `docs/DOMINIO.md`.

- **Qué se respalda: la carpeta de datos, no `GET /copia`.** `/importar` descarta el historial (medido: 1 de 12 versiones); la carpeta restaura 12 de 12 con la misma huella.
- **Copia consistente sin cooperación del servidor y sin interrumpirlo:** sólo lectura, en orden (meta → instantáneas → extras → **diario al final**, cortado en el último salto de línea). El orden no se da por bueno: cada copia se audita con el código del propio servidor, se exige que abrirla no cambie nada, y su versión y huella se comparan con el diario vivo; si no pasa, se reintenta y, si sigue sin pasar, **no se sube nada** y hay alerta.
- **Tres buckets (decisión que modifica la propuesta inicial de dos):** la retención por defecto de Object Lock es por bucket y se quieren tres periodos exactos (2 / 7 / 28 días). Con dos habría que alargar las copias de 6 h a ~8 días. La seguridad contra borrados es la misma; tres cuestan un bucket más que verificar.
- **Ninguna credencial puede borrar:** la clave de escritura es de lista blanca (`writeFiles`); la limpieza la hacen las reglas de ciclo de vida de B2 al vencer Compliance. `verificar-b2.js` comprueba todas las reglas de cada bucket contra el servicio real (aún no hecho).
- **Sin la clave maestra en GitHub:** un *canario* sintético, cifrado sólo para una clave «verificador», se restaura cada semana fuera de Oracle; los respaldos reales se vigilan sin descifrar (sumas, cabeceras, destinatarios, huella verificada contra el mundo vivo). El ensayo con la clave maestra es humano y trimestral.
- **Sin secretos en el respaldo:** lista de nombres permitidos (lo desconocido ni se lee) + escaneo de todo el paquete + aborto si aparece el valor exacto de un secreto conocido. `NATIVA_ADMIN_TOKEN` y `NATIVA_SESION_CLAVE` **no** están en los respaldos.
- **Restaurar** (`restaurar.js`) nunca pisa datos ni toca un servidor vivo; abre el mundo con el código y el Node que viajan dentro del respaldo. `node_modules` **no** viaja: tras restaurar hace falta `npm ci --omit=dev` en `servidor/`.
- **Pruebas:** `node pruebas/respaldos.js` (con un B2 simulado y un escritor concurrente). **No se modificó** ni el servidor, ni los motores, ni el almacén en esta etapa.

## Multijugador — Etapa 8 (preparación): despliegue sin contratar nada (rama multijugador, 24/11)

**Decisiones aprobadas:** (1) el servidor escucha sólo en la propia máquina: **`NATIVA_HOST=127.0.0.1`**; (2) el cliente y la vigilancia se publican **sin fusionar `multijugador` en `main`** (propuesta en `docs/PUBLICACION.md`, sin cambiar configuración de GitHub); (3) se prepara el despliegue completo en local y en simulación.

- **`NATIVA_HOST`** (`servidor/iniciar.js`; `red.js` ya aceptaba `host`): dirección en la que escucha el servidor. Por defecto `0.0.0.0` (como siempre). Acepta una IP o `localhost`; cualquier otra cosa se rechaza al arrancar. Con `NATIVA_CONFIAR_PROXY=1` y sin `NATIVA_HOST` cerrado, avisa. Con `127.0.0.1` la **condición 3** de `NATIVA_CONFIAR_PROXY` (el servidor no se alcanza sin pasar por el proxy) se cumple sin depender del cortafuegos. Las condiciones 1 y 2 siguen comprobándose con el proxy real (`operaciones/despliegue/probar-proxy.js`). Prueba: `pruebas/host.js`. Único cambio en el servidor de esta etapa; no toca la lógica de red, jugadores ni almacén.
- **Unidad del juego** (`operaciones/systemd/nativa-juego.service`): `NODE_ENV=production`, `NATIVA_HOST=127.0.0.1`, aislamiento de systemd (sólo escribe en la carpeta de datos), tiempo para apagarse limpio. Los secretos viven en `/etc/nativa/juego.env` (0600), nunca en la unidad ni en los respaldos.
- **Despliegue repetible** (`operaciones/despliegue/instalar.sh`): usuarios, carpetas y permisos, **código en un commit exacto (SHA de 40 caracteres, no una rama)**, `npm ci --omit=dev`, plantillas de configuración sin secretos, unidades y Caddyfile validado. No enciende nada sin `--habilitar`, y se niega si los secretos están incompletos. No instala Node ni Caddy por su cuenta.
- **Verificación posterior** (`verificar-despliegue.js`): `/salud`, certificado y redirección, orígenes, WebSocket, y que el puerto del juego no se alcanza desde fuera.
- **Pruebas locales:** `pruebas/despliegue.js` (guion en simulación, verificación contra un servidor de producción local y uno mal configurado, cuatro proxys simulados, `publicar.sh` contra un remoto local) y `pruebas/host.js`. **No probado en una máquina real:** `apt`, `useradd`, `systemctl`, `caddy validate`, `npm ci` y clonación desde GitHub; el comportamiento real de Caddy con `X-Forwarded-For`; certificados de Let's Encrypt para `duckdns.org`; el cortafuegos de Oracle.
- **Siguen abiertas:** tipo de VM de Oracle (la AMD Micro de 1 GB es justa para juego + Caddy + auditoría del respaldo), región, cómo publicar el cliente (recomendado: rama `publicado`) y dónde correr la vigilancia (recomendado: repositorio aparte), y pasar o no a Pay As You Go. Ver `docs/DESPLIEGUE.md`.

## El cuerpo de los personajes (29/11, fase 1, rama `personajes-motor`)

Decisiones tomadas con Marcos antes de escribir código (documento "Motor de personajes — decisiones de diseño").

**Qué es.** Un personaje con *cuerpo* no es un dibujo: es un muñeco que el motor arma y mueve por código
(`src/juego/cuerpo.js`, `NV.cuerpo`). La imagen de referencia es sólo guía de estilo y proporción. Hace falta que el
mismo modelo sirva para ocho direcciones y cualquier zoom, y que la ropa y el equipo se pongan *encima* del cuerpo base,
como en cualquier RPG.

**Cómo se dibuja.** Volúmenes simples (elipsoides) colgados de un esqueleto de articulaciones, vistos desde un poco arriba.
Cada cuadro se rasteriza a la grilla con tres muestras por celda y pasa por la misma conversión que `sprites.js`: el glifo
lo elige el brillo, el color va con su cobertura, cada celda lleva fondo y contorno. Todo en metros; la altura del cuerpo es
la de la persona y el motor la traduce a filas con `NV.HPM()`. Sin dependencias, script clásico, nada se muestra como número.

**Quiénes hay.** Hombres y mujeres, niños y adultos; el personaje del jugador es adolescente. Se elige pelo, peinado (corto,
largo, coleta, trenza), tono de piel, altura y tipo de cuerpo (delgada, media, fuerte), siempre dentro de lo propio de la
gente del bosque: pelo liso entre negro y castaño muy oscuro, ojos rasgados, piel cobriza. Alturas (propuesta, ajustable):
niños 0,8–1,1 m; adolescentes 1,1–1,5 m; adultos 1,2–1,6 m.

**Ropa y equipo.** Ropa base: túnica blanca, sin cuerpo desnudo a la vista. El equipo entra por ranuras (cabeza, torso,
piernas, pies, manos, espalda o capa, carcaj, arma principal, escudo); hoy sólo existe la del torso con la túnica
(`NV.cuerpo.PRENDAS`). Las prendas no muestran desgaste visible. Cómo se *siente* la durabilidad (regla de la sección 2)
y los materiales se resuelven con el motor de ítems, no acá.

**Movimiento.** Ocho direcciones. Giro suave (darse vuelta lleva una fracción de segundo, sin saltos), mezcla continua entre
reposo y andar, y un reposo con vida —respira, cambia el peso, mira a un lado, el pelo y la tela se mecen—, distinto del
reposo estático de los sprites. Acciones previstas, todas menos saltar: caminar, correr, golpear, escudarse, tensar y
disparar el arco, recibir un golpe, recoger, sentarse, y morir (la muerte es permanente). La Guardiana y la Centinela tendrán
cada una su andar, no sólo otra velocidad.

**Fases.** 1) cuerpo, túnica, ocho direcciones y reposo con vida (hecha; el andar es provisional). 2) esqueleto afinado,
caminar y correr. 3) acciones. 4) edades, peinados y equipo por capas completos. Después, conectar con el inventario del
servidor para que los demás jugadores vean el equipo, y elegir/guardar el aspecto al crear el personaje.

**Cómo se ve hoy.** Con `?muneco` en la dirección, los personajes sin arte (el jugador y los demás conectados) reciben un
cuerpo repartido según su nombre; sin eso el juego sale exactamente como antes (la huella dorada no se movió). El laboratorio
es `preview/cuerpo.html`. Prueba: `node pruebas/cuerpo.js`.

### El estilo de trazo y la vista de detalle (29/11)

- **El estilo de trazo (cambia la regla anterior "el glifo lo elige el brillo", sólo para el cuerpo).** Marcos aprobó el dibujo
  del pack del arquero: casi la mitad de las celdas son trazos `| / \ -` que siguen la forma (bordes, pliegues, anillos
  de brazos y piernas) y el resto son letras de relleno por brillo (`. , : ; i l t 1 f L C 0 G O`). Colores planos por
  zona, letra = color×1,6+34, fondo = color×0,32. Vive en `celdas()` de `src/juego/cuerpo.js`; el azar de los trazos es
  estable por celda (no parpadea). Los demás sprites siguen con la conversión por brillo de `sprites.js`.
- **Por qué no hay "grilla fina" en el mundo.** El motor mantiene la celda en ~3 px de ancho a cualquier zoom; una grilla
  más fina daría letras de 1–2 px. Con el zoom permitido, una persona mide unas 11 filas. El detalle se ve en la
  **vista de detalle** (`src/juego/detalle.js`, tecla V): el mismo cuerpo con celdas de 7×14 px y 30–55 filas; ← → giran,
  ↑ ↓ zoom, Espacio alterna reposo/andar. Es la base de la pantalla de creación de personaje.
- **Escala del cuerpo en el mundo (29/11).** Con `?escala=2` el cuerpo se dibuja 2× más grande que el mundo (~25 filas en vez
  de ~11); por defecto es 3,2 (el doble de 1,6, a pedido de Marcos: ~42 filas, como el pack del arquero); `?escala=1..4` lo cambia. Sólo cambia el dibujo: la huella, la colisión y el paso
  son los de siempre. El nombre sube con él.
- **Encendido en la rama (29/11).** En `personajes-motor` el navegador carga el cuerpo para todo personaje sin arte (el jugador);
  `?sinmuneco` lo apaga. En Node queda apagado: la huella dorada no cambia. En `main` sigue sin existir.

### El arquero de Marcos como aspecto del jugador (29/11)

Marcos prefirió su pack `archer_sprites.json` al cuerpo por código: no logré igualar su limpieza con un muñeco 3D. Ahora el
jugador (todo personaje sin `arte`) se dibuja con **sus glifos tal cual**: `taller/pack2glifos.py` convierte el pack a
`src/arte/arquero.js` (glifos y colores del artista, sin reconvertir por brillo) y `src/juego/arquero.js` los pone celda a celda,
1 celda del pack = 1 celda del mundo (43 filas de alto), con su regla de color (letra = c×1,6+34, fondo = c×0,32) y la luz del
personaje. Cuatro direcciones (frente, espalda, izquierda, derecha); andar por distancia recorrida, reposo por reloj.
**Esto sí cambia la regla de "el glifo lo elige el brillo", sólo para este pack.** Prueba: `node pruebas/arquero.js`.
- Marcos pidió después un MOTOR que llegue a ese estilo, así que el arquero queda sólo de referencia (`?motor=arquero`); por defecto vuelve el cuerpo por código (`src/juego/cuerpo.js`); `?sinmuneco` apaga los dos.
- El cuerpo por código queda como base para ropa por capas, edades y sexo; el arquero no tiene capas ni ocho direcciones.

### El pintor de trazo (29/11)

`celdas()` de `cuerpo.js` ya no elige trazos por azar: aplica tres reglas, en orden, copiadas de cómo está hecho el pack del
arquero. **Filo**: la celda que toca el vacío o a otra parte de otro color lleva un trazo a lo largo del borde (el contorno).
**Pliegue**: en tela, rayas periódicas (~3,5 celdas, con ondulación) a lo largo de la caída (`|l|i|tt|`); en pelo, mechones
muy juntos. **Relleno**: la letra del brillo, con variedad entre vecinas de la rampa. El color va en escalones planos y a brillo
medio (`KC`). El azar que queda es el hash estable por celda (no parpadea).

- **Vuelve el arquero por defecto (29/11).** El cuerpo por código no convenció ("no se entiende, no se ve"): el jugador vuelve a ser el arquero de Marcos, tal cual. `?motor=cuerpo` usa el cuerpo por código. Pendiente: saber con qué herramienta se hizo el arquero, para igualarla con un motor.
- **Packs en pila (29/11).** Marcos hace sus personajes con un generador de IA que entrega packs `ascii-sprite-v1` (ver ENGINE_SPEC). Cada personaje es una pila: `p.pack` (cuerpo, por defecto `arquero`) más `p.capas` (ropa, armas, pelo…), todos en la misma rejilla de 78×50 y con las mismas animaciones; se dibujan en orden y la celda de arriba tapa la de abajo. Alta de un pack nuevo: `python3 taller/pack2glifos.py pack.json nombre src/arte/nombre.js` y su línea en `src/modulos.js` (después de `arte/arquero`).

### El aparejo de celdas: la arquera se mueve, se viste y se cae (29/11)

Decisión de Marcos: el personaje tiene que verse EXACTAMENTE como su arquera (proporciones, nivel de detalle, glifos). Un muñeco
calculado no lo logró, así que el motor trabaja sobre el arte de ella y lo dobla sin cambiarle el estilo:
- `src/juego/aparejo.js` — operadores sobre celdas (glifo + índice de paleta): `rotar` (en píxeles; los trazos `| / \ -` se vuelven a
  elegir según el ángulo), `cizalla` (inclinar con los pies quietos), `comprimir` (agachar/sentar), `mover`, `espejo`, y
  `recolorear(pack,cfg)` (piel, pelo, ropa y tela por zonas de la paleta: verdes = ropa; cálidos claros = piel; cálidos oscuros = pelo/cuero).
- `src/juego/acciones.js` — acciones como funciones del tiempo sobre los cuadros reales (idle/walk) de la dirección a la que mira:
  `golpear` (se echa atrás, embiste, vuelve), `recoger` (se agacha e inclina), `golpeado` (empuje y destello rojo), `caer` (gira 90° acelerando,
  rebota, queda tendida y se para), `morir` (igual pero se queda), `sentarse`/`levantarse` (alterna), `correr` (p.corriendo: ciclo más rápido, inclinación y rebote).
- `src/juego/arquero.js` — dibuja la pila de packs con la acción y el aspecto (`NV.arquero.vestir(p,{ropa,tono,pelo})`, `NV.arquero.crear(cfg)`, `p.capas`).
- Teclas en el juego: **Mayús** corre (el paso dura 40 % menos; es lo único que toca el movimiento), **F** golpear, **G** recoger, **H** caerse,
  **J** recibir golpe, **K** sentarse/levantarse, **L** morir/revivir, **U** ropa, **I** pelo, **O** piel. Mientras hace una acción no camina.
- Límites: 4 direcciones (las del pack), una sola figura (femenina); hombres/niños/otras alturas piden packs nuevos del generador (mismo formato).
  Pruebas: `node pruebas/aparejo.js`.
