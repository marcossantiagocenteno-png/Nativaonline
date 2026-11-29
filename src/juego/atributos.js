/* Nativa Online — atributos de los personajes (1 a 100).
   Reglas en docs/MOTOR-PERSONAJES.md. Sin dependencias ni compilación.

   Cuatro atributos: fuerza, velocidad, movimiento, agilidad. Valen de 1 a 100 y 50 es
   "el de siempre": con todo en 50 TODAS las fórmulas dan exactamente los valores que el
   juego ya tenía (186 ms por paso, etc.). Así esto no cambia el equilibrio del juego: es
   la estructura, con las perillas a la vista, para diseñar las reglas después.

   Todo el cálculo vive acá y en ninguna otra parte (ni en las animaciones ni en el
   combate): EFECTOS dice qué atributo gobierna cada efecto y con cuánta fuerza (k), y
   CONFIG da los valores base. Para cambiar el balance se cambia esta tabla.

   Este módulo también lo carga el SERVIDOR (decide cuántos pasos puede dar alguien, y de
   cuánto es un golpe): el cliente nunca decide eso, sólo lo representa.

   Lo equipado modifica los atributos con `mods` (sumas, p. ej. {fuerza:+8}); el resultado
   se limita a 1..100. */
(function(){
const NV=window.NV;

const NOMBRES=['fuerza','velocidad','movimiento','agilidad'];
const BASE=50, MIN=1, MAX=100;

/* valores base (con todo en 50) */
const CONFIG={
  pasoCaminarMs:186,      // = PASO_MS de jugar.js y servidor/presencia.js
  pasoCorrerMs:112,       // correr: 0,6 del paso (lo que ya hacía Mayús)
  acelMs:520,             // en cuánto tiempo se llega de quieto a la marcha (aceleración)
  frenoMs:420,            // y en cuánto se frena desde la marcha (desaceleración)
  giroMs:380,             // un giro de 180°
  ataqueMs:900,           // un ciclo de ataque (de un golpe al siguiente)
  golpe:10,               // fuerza de un golpe (unidad de la regla de combate, no se muestra)
  esquiva:0.05,           // probabilidad de esquivar
  recuperaMs:420,         // en recuperarse de un impacto
  retrocesoM:0.6,         // cuánto lo empuja un impacto
  vida:100                // resistencia (unidad de la regla de combate, no se muestra)
};

/* Qué atributo gobierna cada efecto. valor = base × (1 + (atributo−50)/50 × k).
   k>0 : más atributo, más efecto. Para tiempos (ms) el efecto se DIVIDE (más atributo = menos tiempo). */
const EFECTOS={
  vida:           {attr:'fuerza',     k:0.40},   // más fuerza, más aguante
  velocidadPaso:  {attr:'movimiento', k:0.60},   // metros por segundo (el paso dura 1/velocidad)
  rampa:          {attr:'agilidad',   k:0.50},   // arrancar y frenar más rápido
  giro:           {attr:'agilidad',   k:0.60},   // giro más rápido
  ataque:         {attr:'velocidad',  k:0.60},   // ataca más seguido
  golpe:          {attr:'fuerza',     k:0.80},   // pega más fuerte
  esquiva:        {attr:'agilidad',   k:1.00},   // esquiva más
  recuperacion:   {attr:'velocidad',  k:0.50},   // se recupera antes
  retroceso:      {attr:'fuerza',     k:-0.30}   // más fuerza = lo empujan menos
};

const lim=(v,a,b)=>v<a?a:v>b?b:v;
const num=(v,d)=>(typeof v==='number'&&isFinite(v))?v:d;

/* un juego de atributos válido: los cuatro, enteros de 1 a 100 (lo que falta vale 50) */
function normalizar(a){
  const o={};
  for(const n of NOMBRES) o[n]=Math.round(lim(num(a&&a[n],BASE),MIN,MAX));
  return o;
}
/* sumar lo que aportan los objetos equipados (cada uno {atributo:delta}) */
function sumar(a,lista){
  const o=normalizar(a);
  for(const m of (lista||[])) if(m) for(const n of NOMBRES) if(typeof m[n]==='number') o[n]+=m[n];
  return normalizar(o);
}
/* factor multiplicador de un efecto para un juego de atributos: 1 en 50 */
function factor(a,efecto){
  const e=EFECTOS[efecto]; if(!e) return 1;
  const v=num(a&&a[e.attr],BASE);
  return Math.max(0.2,1+(v-BASE)/50*e.k);
}

/* Todo lo que depende de los atributos, calculado de una vez. `a` ya con lo equipado sumado. */
function calcular(a){
  a=normalizar(a);
  const C=CONFIG, f=n=>factor(a,n);
  return {
    atributos:a,
    pasoCaminarMs: Math.round(C.pasoCaminarMs/f('velocidadPaso')),
    pasoCorrerMs:  Math.round(C.pasoCorrerMs/f('velocidadPaso')),
    vCaminar:      1000/Math.round(C.pasoCaminarMs/f('velocidadPaso')),      // metros por segundo
    vCorrer:       1000/Math.round(C.pasoCorrerMs/f('velocidadPaso')),
    rampaPasos:    Math.max(1,Math.round(3/f('rampa'))),      // (paso a paso, mientras el movimiento no sea continuo)
    arranqueK:     1+(1.9-1)/f('rampa'),
    acelMs:        Math.round(C.acelMs/f('rampa')),
    frenoMs:       Math.round(C.frenoMs/f('rampa')),
    giroMs:        Math.round(C.giroMs/f('giro')),
    ataqueMs:      Math.round(C.ataqueMs/f('ataque')),
    golpe:         C.golpe*f('golpe'),
    esquiva:       lim(C.esquiva*f('esquiva'),0,0.75),
    recuperaMs:    Math.round(C.recuperaMs/f('recuperacion')),
    retrocesoM:    C.retrocesoM*f('retroceso'),
    vidaMax:       Math.round(C.vida*f('vida'))
  };
}

NV.atributos={NOMBRES:NOMBRES,BASE:BASE,MIN:MIN,MAX:MAX,CONFIG:CONFIG,EFECTOS:EFECTOS,
  normalizar:normalizar,sumar:sumar,factor:factor,calcular:calcular};

if(NV.motores) NV.motores.registrar({id:'atributos',nombre:'Atributos de los personajes (fuerza, velocidad, movimiento, agilidad: 1–100)',estado:'integrado',
  archivo:'src/juego/atributos.js',prueba:'pruebas/atributos.js'});
})();
