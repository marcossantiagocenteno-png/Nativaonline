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
- **Movimiento libre.** El cliente manda `{t:'mover',l:1,x,y,ang,corre}` cada 50 ms con decimales. El servidor (`presencia.moverLibre`) valida velocidad (cubeta por metro, ráfaga 3 m, margen 1,2×, velocidad derivada de atributos y equipo), choca por tramos cada 0,25 m (máx. 6 m) y, si rechaza, corrige y sube la época. Un rechazo nunca rellena la ráfaga. Estando muerto, golpeado o atacando, los mensajes quietos se ignoran.
- **Orientación.** `ang` (0 sur, π/2 este, π norte) viaja por la red; los demás jugadores y enemigos se ven en las ocho direcciones con control "externo" dirigido por el servidor.
- **Combate oficial** (`servidor/combate.js`, reglas compartidas en `src/juego/combate.js`). El cliente solo pide `{t:'atq',obj}`. El servidor elige objetivo, comprueba alcance, ciclo, impacto, daño, muerte y recuperación, y difunde `atq / atq-no / golpe / muerte / renace`. Enemigos con IA propia. Reaparición: jugadores 6 s, enemigos 15 s.
- **Atributos y equipo.** Guardados en `servidor/personajes.js` (con suma de control, incluidos en los respaldos). El equipo solo sale del inventario del servidor; `dar` es un atajo de administración para pruebas. Los atributos modifican velocidad, alcance y daño por las mismas fórmulas de `atributos.js`.
- El retroceso por golpe es visual; la posición verdadera la decide el servidor.

## Pruebas
`pruebas/presencia-libre.js`, `combate.js`, `combate-servidor.js`, `red-combate.js` (dos clientes WebSocket) y `chrome-combate.js` (dos Chrome reales y servidor: movimiento, giros, combate, muerte, reaparición, equipo, reinicio con persistencia).

## Lo que NO está terminado (sin disimular)
1. Movimiento con teclado (`?teclado`) sigue por pasos; el movimiento libre es por clic.
2. Los jugadores no se pueden atacar entre sí (PvP apagado por defecto); solo enemigos.
3. La vida no se guarda al reiniciar (se reaparece con vida completa).
4. Los atributos solo los fija el servidor; no hay subida de nivel ni reparto.
5. `dar` es un atajo de administración provisional.
6. Animaciones por esqueleto, no dibujadas a mano; la arquera sigue con 4 vistas dibujadas (faltan las diagonales).
7. Falta arte de objetos hecho a mano (hoy se arman con volúmenes).
8. Faltan `pruebas/atributos.js` y `pruebas/mando.js`; `pruebas/chrome-jugadores.js` está desactualizada.
9. `respaldos-memoria` tiene 2 fallos que ya existían en 0afbd99. `respaldos` solo pasa si los archivos nuevos están agregados a git (copia solo lo que git sigue).
10. Pruebas visuales en Chrome real; el juicio estético es de Marcos.
