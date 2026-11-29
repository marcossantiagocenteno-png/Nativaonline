# Motor de personajes (rama `personajes-motor`)

## Auditoría (lo que había)
- Movimiento: por casillas de 1 m, cuatro direcciones, un paso cada 186 ms (`move()` en `jugar.js`). El clic ya caminaba con A* (`buscarCamino`).
- Servidor (`servidor/presencia.js`): valida cada paso (1 casilla, libre, ritmo con 20 % de margen y ráfaga de 4). Es la autoridad de posiciones.
- No había enemigos ni combate. El jugador era la arquera (pack de 4 direcciones) o el muñeco por código.
- Fallo propio corregido: correr con Mayús daba pasos de 112 ms y el servidor los habría rechazado. Ahora el paso lleva `c:1` y el servidor lo cobra con su propio ritmo (`pasoCorrerMs`).

## Módulos
| módulo | qué hace |
|---|---|
| `atributos.js` | fuerza, velocidad, movimiento, agilidad (1–100). Con todo en 50 salen los valores de siempre. Tabla `EFECTOS` y `CONFIG` = único lugar del balance. También lo carga el servidor. |
| `control.js` | máquina de estados (reposo, giro, caminar, correr, atacar, golpeado, caer, tendido, muerto, levantarse, agacharse, recoger, sentarse…), órdenes por clic, giro por el lado corto con duración configurable, aceleración/frenada por pasos, combate por objetivo (gira → se acerca → se detiene → ataca; el impacto se pide en el instante del golpe). No dibuja ni resuelve daño. |
| `cuerpo.js` | cuerpo desde plantilla (sexo, edad, altura, complexión, piel, peinado). Modelo 3D en esqueleto: las ocho direcciones son rotaciones reales. Acciones por articulaciones (no deformando un dibujo). Puntos de anclaje: cabeza, hombros, torso, cintura, espalda, manos, pies. |
| `equipo.js` | ranuras (base, torso, piernas, botas, guantes, cinturón, capa, casco, mano_d, mano_i, accesorio). Un objeto = definición + atributos + cómo se arma sobre los anclajes. Equipar cambia una ranura; no copia al personaje. |
| `mando.js` | clic sobre enemigo = atacar; sobre terreno = ir (corre si está a ≥ 14 m o con Mayús). Escena de prueba `?campo`. |

## Cómo probar en el juego
`index.html?solitario&campo` — tres personajes (Aldric, Mira, Bandido) además de la jugadora. Clic en terreno, clic en un enemigo, `V` abre el editor (cuerpo, equipo, animaciones, ocho direcciones). Las flechas y las teclas F/G/H… solo existen con `?teclado` / `?pruebas`. La arquera de Marcos sigue con `?arquera` (4 direcciones).

## Autoridad del servidor
- Posiciones y ritmo: del servidor (sin cambios, salvo el coste de un paso de carrera).
- Combate: el cliente solo **pide** el ataque. En `?campo` (solitario) se resuelve localmente como PRUEBA y está apagado en `?oficial`. El servidor aún no tiene enemigos ni mensaje de ataque: está por hacer.
- El retroceso por golpe es solo visual (un desplazamiento en pantalla); la casilla verdadera no cambia.

## Lo que NO está terminado (sin disimular)
1. Movimiento libre diagonal: sigue siendo una grilla de 1 m con 4 direcciones por el protocolo del servidor. El cuerpo SÍ se orienta en 8 direcciones y gira de forma continua, pero la trayectoria es de escalera. Libre exigiría cambiar el protocolo (posiciones decimales y velocidad validada).
2. Los otros jugadores (modo oficial) no usan el control: giran en 4 direcciones. Hay que mandar el ángulo por la red.
3. Las animaciones son poses por esqueleto, interpoladas con claves; no hay cuadros dibujados a mano. Caída, levantarse y golpes son funcionales, pero un artista las mejoraría.
4. La arquera tiene 4 vistas dibujadas. Para ocho hacen falta: noreste, sureste, suroeste, noroeste (reposo y caminar, 8 + 4 cuadros). No se simulan.
5. Falta arte de objetos hechos a mano (cascos, armaduras, armas): hoy se arman con volúmenes.
6. Atributos del jugador no se guardan en el servidor; el servidor usa los valores base.
7. Pruebas visuales: capturas hechas en Chrome real (ver `pruebas/`), el juicio estético es de Marcos.
