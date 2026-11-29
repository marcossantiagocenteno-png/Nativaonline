// Reglas de combate compartidas (src/juego/combate.js): coherencia con el catálogo de equipo del cliente y reglas puras.
const cargar=require('./cargar.js');
const m=cargar('module.exports={NV:window.NV};'); const NV=m.NV, K=NV.combate;
const {cargarMundo}=require('../servidor/cargar-mundo.js'); const S=cargarMundo().combate;
let bien=0,mal=0; const ok=(c,t)=>{ if(c) bien++; else { mal++; console.log('MAL:',t); } };

/* la tabla del servidor es la del cliente (mismo archivo) y las dos describen el mismo catálogo */
ok(!!S&&S.OBJETOS&&JSON.stringify(S.OBJETOS)===JSON.stringify(K.OBJETOS),'el servidor carga el mismo combate.js');
const CAT=NV.equipo.CAT;
ok(Object.keys(CAT).sort().join()===Object.keys(K.OBJETOS).sort().join(),'OBJETOS y el catálogo de equipo tienen los mismos objetos');
for(const id of Object.keys(CAT)){
  const a=CAT[id], b=K.OBJETOS[id]; if(!b) continue;
  ok(a.ranura===b.ranura&&(a.arma||null)===(b.arma||null)&&JSON.stringify(a.atributos||{})===JSON.stringify(b.atributos||{}),'objeto '+id+': ranura, arma y atributos iguales en las dos tablas');
}
ok(Object.values(K.OBJETOS).every(o=>!o.arma||K.ARMAS[o.arma]),'toda arma de un objeto existe en ARMAS');

/* limpieza: lo que no es válido no cuenta */
ok(JSON.stringify(K.limpiarEquipo({casco:'espada_hierro',mano_d:'espada_hierro',torso:'nada',capa:5}))===JSON.stringify({mano_d:'espada_hierro'}),'un objeto en la ranura equivocada, desconocido o con tipo raro se ignora');
ok(K.armaDe({mano_d:'lanza_madera'})==='lanza'&&K.armaDe({mano_i:'arco_madera'})==='arco'&&K.armaDe({})==='manos','el arma sale de la mano derecha, o del arco en la izquierda, o son las manos');

/* derivar suma lo equipado por las fórmulas de siempre */
const k0=K.derivar({},{}), k1=K.derivar({},{mano_d:'espada_hierro',torso:'armadura_hierro'});
ok(k1.golpe>k0.golpe&&k1.vidaMax>k0.vidaMax,'espada y armadura de hierro suman fuerza (más golpe y más aguante)');
ok(k1.pasoCaminarMs>k0.pasoCaminarMs,'la armadura pesada hace más lento el paso (movimiento −4)');
ok(k0.vidaMax===100&&k0.golpe===10,'con todo en 50 valen los valores base');

/* alcance y tiempos */
ok(K.llega('espada',1.7,0)&&!K.llega('espada',1.9,0)&&K.llega('espada',1.9,0.2),'el alcance de la espada es 1,8 m más la tolerancia');
ok(K.llega('arco',8,0)&&!K.llega('manos',8,0),'el arco llega lejos y las manos no');
ok(K.cicloMs(k0,'daga')<K.cicloMs(k0,'lanza'),'la daga ataca más seguido que la lanza');
ok(K.impactoMs(k0,'espada')<K.cicloMs(k0,'espada'),'el impacto cae dentro del ciclo');

/* resolver: determinista con el azar dado */
const e=K.resolver(k0,'manos',{esquiva:0.05},0.01,0.5); ok(e.esquiva&&e.dano===0,'un azar bajo esquiva el golpe');
const g=K.resolver(k0,'manos',{esquiva:0.05},0.9,0.5); ok(!g.esquiva&&g.dano===10,'sin esquivar, un puñetazo base hace 10');
const g2=K.resolver(k1,'espada',{esquiva:0},0.9,0.5); ok(g2.dano>g.dano,'la espada con fuerza hace más daño que las manos');
console.log(bien+' bien, '+mal+' mal'); process.exit(mal?1:0);
