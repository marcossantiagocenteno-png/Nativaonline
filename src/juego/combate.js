/* Nativa Online — COMBATE: las reglas de los golpes, compartidas por el cliente y el servidor (servidor/combate.js).
   Un solo código para decidir: el cliente lo usa para REPRESENTAR (alcance, estilo de golpe, tiempos) y el servidor para DECIDIR
   (¿llega?, ¿esquiva?, ¿cuánto daño?). Ningún número llega al jugador (DISENO.md, sección 2).

   · ARMAS: alcance (m), multiplicador de duración del ciclo (`ataque`), en qué fracción del golpe llega el impacto, animación y daño relativo.
   · OBJETOS: lo que el servidor sabe de cada objeto equipable (ranura, atributos, arma). Es la parte de datos de src/juego/equipo.js
     (que además sabe DIBUJARLO); pruebas/combate.js vigila que las dos tablas no se separen.
   · derivar(atributos, equipados): los valores finales de un personaje, con lo equipado sumado, por las fórmulas de atributos.js. */
(function(){
const NV=window.NV;

const ARMAS={
  manos:  {alcance:1.4, ataque:1.00, impacto:0.45, anim:'golpe',    dano:1.0},
  espada: {alcance:1.8, ataque:1.15, impacto:0.50, anim:'tajo',     dano:1.6},
  daga:   {alcance:1.3, ataque:0.70, impacto:0.40, anim:'punzada',  dano:0.8},
  lanza:  {alcance:2.8, ataque:1.30, impacto:0.55, anim:'estocada', dano:1.4},
  arco:   {alcance:9.0, ataque:1.50, impacto:0.70, anim:'disparo',  dano:1.1}
};

const OBJETOS={
  casco_hierro:    {ranura:'casco',     atributos:{agilidad:-3}},
  capucha_cuero:   {ranura:'casco',     atributos:{movimiento:2}},
  armadura_cuero:  {ranura:'torso',     atributos:{agilidad:-2,fuerza:3}},
  armadura_hierro: {ranura:'torso',     atributos:{fuerza:6,agilidad:-6,movimiento:-4}},
  capa_roja:       {ranura:'capa',      atributos:{}},
  botas_cuero:     {ranura:'botas',     atributos:{movimiento:3}},
  guantes_cuero:   {ranura:'guantes',   atributos:{fuerza:1}},
  cinturon_cuero:  {ranura:'cinturon',  atributos:{}},
  amuleto:         {ranura:'accesorio', atributos:{velocidad:2}},
  espada_hierro:   {ranura:'mano_d',    atributos:{fuerza:4},     arma:'espada'},
  daga_hierro:     {ranura:'mano_d',    atributos:{velocidad:4},  arma:'daga'},
  lanza_madera:    {ranura:'mano_d',    atributos:{movimiento:-2},arma:'lanza'},
  arco_madera:     {ranura:'mano_i',    atributos:{agilidad:2},   arma:'arco'}
};
const RANURAS=['base','torso','piernas','botas','guantes','cinturon','capa','casco','mano_d','mano_i','accesorio'];

/* `equipo` = {ranura: idObjeto}. Devuelve sólo lo válido (objeto conocido en SU ranura): lo demás se ignora. */
function limpiarEquipo(equipo){
  const o={}; if(!equipo||typeof equipo!=='object') return o;
  for(const k of RANURAS){ const id=equipo[k]; if(typeof id==='string'&&OBJETOS[id]&&OBJETOS[id].ranura===k) o[k]=id; }
  return o;
}
const objetosDe=equipo=>{ const e=limpiarEquipo(equipo), r=[]; for(const k of RANURAS) if(e[k]) r.push(OBJETOS[e[k]]); return r; };
/* el arma que se usa: la de la mano derecha; si no hay, la de la izquierda (el arco); si no, las manos */
function armaDe(equipo){
  const e=limpiarEquipo(equipo);
  for(const k of ['mano_d','mano_i']){ const o=e[k]&&OBJETOS[e[k]]; if(o&&o.arma) return o.arma; }
  return 'manos';
}
/* todo lo que depende de los atributos y de lo equipado: lo que usan las reglas de abajo (y la velocidad que le exige el servidor al movimiento) */
function derivar(atributos,equipo){
  const A=NV.atributos;
  return A.calcular(A.sumar(atributos,objetosDe(equipo).map(o=>o.atributos)));
}

/* ¿llega el golpe? distancia en metros entre los cuerpos. `tol` es la tolerancia por la demora de la red (el blanco se movió mientras tanto). */
const llega=(arma,dist,tol)=>dist<=(ARMAS[arma]||ARMAS.manos).alcance+(tol||0);
/* duración de un ciclo de ataque en ms, y el instante del impacto dentro de él */
const cicloMs=(k,arma)=>Math.round(k.ataqueMs*(ARMAS[arma]||ARMAS.manos).ataque);
const impactoMs=(k,arma)=>Math.round(cicloMs(k,arma)*(ARMAS[arma]||ARMAS.manos).impacto);
/* El resultado de un golpe. `u1`, `u2` son números al azar en [0,1) (el servidor pone el azar: acá no hay). Devuelve {esquiva, dano}. */
function resolver(atacante,arma,defensor,u1,u2){
  if(u1<defensor.esquiva) return {esquiva:true,dano:0};
  const a=ARMAS[arma]||ARMAS.manos;
  return {esquiva:false,dano:Math.max(1,Math.round(atacante.golpe*a.dano*(0.9+0.2*u2)))};
}

NV.combate={ARMAS,OBJETOS,RANURAS,limpiarEquipo,objetosDe,armaDe,derivar,llega,cicloMs,impactoMs,resolver};
if(NV.motores) NV.motores.registrar({id:'combate',nombre:'Reglas de combate compartidas (armas, objetos, daño)',estado:'integrado',archivo:'src/juego/combate.js',prueba:'pruebas/combate.js'});
})();
