/* Nativa Online — control del personaje: máquina de estados, órdenes por clic y giro.
   Reglas en docs/MOTOR-PERSONAJES.md. Sin dependencias ni compilación.

   Esto es LÓGICA, no dibujo: decide qué hace el personaje (reposo, giro, caminar, correr,
   atacar, golpeado, caer, morir, levantarse, agacharse, recoger, sentarse) y cuándo. El
   dibujo lee el resultado de pose() y lo representa; el servidor sigue siendo el que manda
   sobre posiciones y combate: este módulo sólo PIDE pasos y ataques por la puerta `io`.

   Un controlador se crea con io, que es todo lo que toca del mundo:
     io.pos()                       → {x,y} la casilla en la que está (autoritativa)
     io.paso(dx,dy,t,durMs)         → intenta un paso de un metro; true si se dio
     io.camino(ax,ay,bx,by)         → lista de casillas {x,y} (sin la de partida) o null
     io.objetivo(obj)               → {x,y,vivo} de un blanco (o null si ya no existe)
     io.atacar(obj,info)            → pide un ataque al que decide (servidor); no resuelve nada
     io.recoger()                   → pide recoger lo que hay a los pies
   y se le da el reloj en cada tick(ahora) (ms), así se prueba sin navegador.

   Giro. Quieto, darse vuelta es una ACCIÓN: el cuerpo gira de a poco (por el lado corto,
   con arranque y frenada suaves, en giroMs por media vuelta) y mientras gira no se mueve.
   Caminando, el cuerpo toma las curvas sin parar (sigue la dirección general del camino,
   no cada escalón de la grilla).

   Ángulos: 0 = mira al sur (a la cámara), crece hacia el este (π/2), norte = π. */
(function(){
const NV=window.NV;

const PI=Math.PI, DOSPI=PI*2;
/* ocho direcciones, en el orden del ángulo: k·45° desde el sur */
const OCHO=['sur','sureste','este','noreste','norte','noroeste','oeste','suroeste'];
const lim=(v,a,b)=>v<a?a:v>b?b:v;
const norm=a=>a-DOSPI*Math.round(a/DOSPI);            // a (-π, π]
const angDe=(dx,dy)=>Math.atan2(dx,dy);               // y crece hacia el sur
const octante=a=>((Math.round(a/(PI/4))%8)+8)%8;
const ochoDe=a=>OCHO[octante(a)];
const cuatroDe=a=>{ const o=octante(a); return (o===0||o===1)?'sur':(o===2||o===3)?'este':(o===4||o===5)?'norte':'oeste'; };   // lo que entiende el servidor
const suave=u=>u*u*(3-2*u);

/* estados donde se acepta una orden nueva en el acto, y los que la dejan en espera */
const LIBRES={reposo:1,giro:1,caminar:1,correr:1,agachado:1,sentado:1};
const DURACION={          // ms; lo que depende de atributos se calcula aparte
  recoger:1100, caer:700, levantarse:950, sentarse:700, ponerseDePie:600, agacharse:350, alzarse:350
};

/* lo que declara un arma: alcance (m), multiplicador de duración, en qué fracción del ciclo cae el impacto y qué anima */
const ARMAS=NV.combate.ARMAS;      // la tabla vive en juego/combate.js (la comparte el servidor)

function nuevo(cfg){
  cfg=cfg||{};
  const io=cfg.io;
  const C={
    io:io, arma:cfg.arma||'manos',
    calc:NV.atributos?NV.atributos.calcular(cfg.atributos):null,   // se recalcula al cambiar atributos o equipo
    umbralGiro:cfg.umbralGiro==null?0.60:cfg.umbralGiro,            // rad: más que esto desde el reposo = giro antes de caminar (~34°)
    umbralCorrer:cfg.umbralCorrer==null?14:cfg.umbralCorrer,        // m: un clic más lejos que esto corre
    estado:'reposo', t0:0, durMs:0,
    ang:cfg.ang==null?0:cfg.ang, angDesde:0, angHasta:0,
    ruta:null, destino:null, prox:0, pasosDados:0, pasosTotal:0, marcha:'caminar',
    blanco:null, replanT:0, blancoPos:null,
    pendiente:null, impactoHecho:false,
    v:0, _tMov:0, externo:false, angMeta:0, movExt:false, correExt:false,
    empuje:{x:0,y:0}, empujeT:-1, empujeAng:0, retroceso:0,
    vivo:true, nGolpes:0
  };
  return C;
}

const A=()=>NV.atributos;
function recalcular(c,atributos,mods){
  if(!A()) return;
  c.calc=A().calcular(A().sumar(atributos,mods));
}
/* con los valores finales que calcula el servidor: atributos propios + lo equipado, por las mismas fórmulas (juego/combate.js) */
function recalcularEquipo(c,atributos,equipo){
  if(!NV.combate) return;
  c.arma=NV.combate.armaDe(equipo); c.calc=NV.combate.derivar(atributos,equipo);
}
/* la duración de un paso: arranca despacio, llega a la marcha y frena al final (aceleración y desaceleración) */
function duracionPaso(c,i,restan,corre){
  const k=c.calc, base=corre?k.pasoCorrerMs:k.pasoCaminarMs;
  const R=Math.max(1,k.rampaPasos), K=k.arranqueK-1;
  const arr=Math.max(0,1-i/R), fre=Math.max(0,1-(restan-1)/R);
  return Math.round(base*(1+K*Math.max(arr,fre)));
}

function entrar(c,estado,ahora,dur){ c.estado=estado; c.t0=ahora; c.durMs=dur||0; }
/* empieza un giro hacia el ángulo a (si ya mira ahí, no hace falta) */
function girarA(c,a,ahora){
  const d=norm(a-c.ang);
  if(Math.abs(d)<0.02){ c.ang=a; return false; }
  c.angDesde=c.ang; c.angHasta=c.ang+d;
  entrar(c,'giro',ahora,Math.max(60,c.calc.giroMs*Math.abs(d)/PI));
  return true;
}
function parar(c){ c.ruta=null; c.destino=null; c.blanco=null; c.pasosDados=0; c.pasosTotal=0; }

/* la dirección general del camino: hacia el punto más lejano (dentro de la vista corta) al que se llega en línea casi recta */
function rumboRuta(c){
  const p=c.io.pos(), r=c.ruta; if(!r||!r.length) return c.ang;
  const n=Math.min(r.length,5);
  let sx=0,sy=0,w=0;
  for(let i=0;i<n;i++){ const f=1/(1+i*0.5); sx+=(r[i].x-p.x)/(i+1)*f; sy+=(r[i].y-p.y)/(i+1)*f; w+=f; }
  if(!sx&&!sy) return c.ang;
  return angDe(sx/w,sy/w);
}

/* ───────── movimiento libre ─────────
   Un control cuyo `io` trae `mover` NO anda por casillas: avanza en metros con decimales, acelera y frena de verdad (atributos: acelMs, frenoMs,
   vCaminar, vCorrer) y sigue una ruta de puntos. La ruta sale del buscador de caminos (que trabaja con casillas) y se ENDEREZA: de cada punto se
   salta al más lejano al que se llega en línea recta sin tocar nada sólido. Quien decide si ese movimiento vale es el servidor (presencia.js). */
const libreIo=c=>!!(c.io&&c.io.mover);
function enderezar(c,cam){
  const io=c.io; if(!libreIo(c)||!io.linea||cam.length<2) return cam;
  const p=io.pos(), r=[]; let desde={x:p.x,y:p.y}, i=0;
  while(i<cam.length){
    let j=cam.length-1;
    while(j>i&&!io.linea(desde.x,desde.y,cam[j].x,cam[j].y)) j--;
    r.push({x:cam[j].x,y:cam[j].y}); desde=cam[j]; i=j+1;
  }
  return r;
}
const largoRuta=(c,p)=>{ let d=0,x=p.x,y=p.y; for(const w of c.ruta){ d+=Math.hypot(w.x-x,w.y-y); x=w.x; y=w.y; } return d; };
/* un cuadro de marcha libre. Devuelve false si hay que terminar (llegó o se trabó). */
function marchaLibre(c,ahora){
  const io=c.io, k=c.calc, dt=Math.max(0,Math.min(100,ahora-(c._tMov||ahora))); c._tMov=ahora;
  const vmax=c.estado==='correr'?k.vCorrer:k.vCaminar;
  const aA=vmax/(k.acelMs/1000), aF=vmax/(k.frenoMs/1000);
  let p=io.pos();
  const D=largoRuta(c,p);
  if(D<0.03){ c.ruta=[]; c.v=0; return false; }
  const vObj=Math.max(0.6,Math.min(vmax,Math.sqrt(2*aF*D)));            // frena para llegar justo (con un mínimo, para no arrastrarse)
  c.v=c.v<vObj?Math.min(vObj,c.v+aA*dt/1000):Math.max(vObj,c.v-aF*dt/1000);
  let paso=c.v*dt/1000;
  while(paso>1e-6&&c.ruta.length){
    const w=c.ruta[0], d=Math.hypot(w.x-p.x,w.y-p.y);
    const m=Math.min(d,paso), ux=d>0?(w.x-p.x)/d:0, uy=d>0?(w.y-p.y)/d:0;
    const q=io.mover(ux*m,uy*m);
    if(!q){ c.v=0; return false; }                                          // algo sólido: no se avanza
    const hecho=Math.hypot(q.x-p.x,q.y-p.y); p=q; paso-=m;
    if(hecho<m*0.4){ c.v=0; return false; }                                 // sólo se pudo una parte: está contra una pared
    if(m>=d-1e-6) c.ruta.shift();
  }
  c.pasosDados++;
  return true;
}

/* ───────── órdenes ───────── */

/* Se pide algo que no se puede hacer ahora: se guarda (sólo la última) y se hace al terminar lo que está en curso. */
function aceptar(c,orden,ahora){
  if(!c.vivo&&orden.t!=='revivir') return false;
  if(LIBRES[c.estado]||(c.estado==='atacar'&&!c.impactoHecho)){ aplicar(c,orden,ahora); return true; }
  c.pendiente=orden; return true;
}
function aplicar(c,o,ahora){
  c.pendiente=null;
  const io=c.io;
  if(c.estado==='atacar') parar(c);
  switch(o.t){
    case 'ir': {
      parar(c);
      const p=io.pos(), cam=io.camino(p.x,p.y,o.x,o.y);
      if(!cam||!cam.length){ if(c.estado!=='reposo') entrar(c,'reposo',ahora); return false; }
      c.ruta=enderezar(c,cam.slice()); c.destino={x:o.x,y:o.y}; c.pasosTotal=cam.length; c.pasosDados=0;
      c.marcha=(o.correr||cam.length>=c.umbralCorrer)?'correr':'caminar';
      if(c.estado==='agachado'||c.estado==='sentado'){ c.pendiente=null; salirDe(c,ahora); c.pendiente=o; return true; }
      arrancar(c,ahora); return true;
    }
    case 'atacar': {
      parar(c); c.blanco=o.obj; c.replanT=0; c.blancoPos=null;
      if(c.estado==='agachado'||c.estado==='sentado'){ salirDe(c,ahora); c.pendiente=o; return true; }
      acercar(c,ahora); return true;
    }
    case 'parar': parar(c); if(c.estado==='caminar'||c.estado==='correr'||c.estado==='giro') entrar(c,'reposo',ahora); return true;
    case 'recoger': parar(c); entrar(c,'recoger',ahora,DURACION.recoger); c.impactoHecho=false; return true;
    case 'agacharse': parar(c); entrar(c,'agacharse',ahora,DURACION.agacharse); return true;
    case 'levantarse': if(c.estado==='agachado'||c.estado==='sentado') salirDe(c,ahora); return true;
    case 'sentarse': parar(c); entrar(c,'sentarse',ahora,DURACION.sentarse); return true;
    case 'caer': parar(c); entrar(c,'caer',ahora,DURACION.caer); return true;
    case 'morir': parar(c); c.vivo=false; entrar(c,'caer',ahora,DURACION.caer); c.morira=true; return true;
    case 'revivir': c.vivo=true; c.morira=false; parar(c); c.pendiente=null; entrar(c,'levantarse',ahora,DURACION.levantarse); return true;
  }
  return false;
}
function salirDe(c,ahora){
  if(c.estado==='sentado') entrar(c,'ponerseDePie',ahora,DURACION.ponerseDePie);
  else entrar(c,'alzarse',ahora,DURACION.alzarse);
}
/* de la ruta ya calculada a caminar: si hay que girar primero, gira; si no, arranca */
function arrancar(c,ahora){
  const objetivo=rumboRuta(c);
  if(Math.abs(norm(objetivo-c.ang))>c.umbralGiro){ c.giroLuego=true; girarA(c,objetivo,ahora); }
  else empezarMarcha(c,ahora);
}
function empezarMarcha(c,ahora){
  c.giroLuego=false;
  entrar(c,c.marcha,ahora,0);
  c.prox=ahora;     // el primer paso sale ya (marcha por casillas)
  c.v=0; c._tMov=ahora;   // marcha libre: arranca de quieto y acelera
}

/* perseguir a un blanco: ruta hasta quedar dentro del alcance; al llegar, girar y atacar */
function acercar(c,ahora){
  const io=c.io, o=io.objetivo(c.blanco);
  if(!o||o.vivo===false){ parar(c); entrar(c,'reposo',ahora); return; }
  const p=io.pos(), d=Math.hypot(o.x-p.x,o.y-p.y), ar=ARMAS[c.arma]||ARMAS.manos;
  c.blancoPos={x:o.x,y:o.y}; c.replanT=ahora;
  if(d<=ar.alcance){ prepararAtaque(c,ahora,o); return; }
  const cam=io.camino(p.x,p.y,o.x,o.y);
  if(!cam||!cam.length){ parar(c); entrar(c,'reposo',ahora); return; }
  cam.pop();                               // la casilla del blanco no se pisa
  if(!cam.length){ prepararAtaque(c,ahora,o); return; }
  c.ruta=enderezar(c,cam); c.pasosTotal=cam.length; c.pasosDados=0; c.marcha=cam.length>=c.umbralCorrer?'correr':'caminar';
  if(c.estado==='caminar'||c.estado==='correr'){ /* sigue andando: la ruta nueva sustituye a la vieja */ }
  else arrancar(c,ahora);
}
function prepararAtaque(c,ahora,o){
  const p=c.io.pos(), a=angDe(o.x-p.x,o.y-p.y);
  c.ruta=null;
  if(Math.abs(norm(a-c.ang))>0.2){ c.ataqueLuego=true; girarA(c,a,ahora); }
  else empezarAtaque(c,ahora);
}
function empezarAtaque(c,ahora){
  c.ataqueLuego=false; c.impactoHecho=false;
  const ar=ARMAS[c.arma]||ARMAS.manos;
  entrar(c,'atacar',ahora,Math.round(c.calc.ataqueMs*ar.ataque));
  if(c.io.empezarAtaque) c.io.empezarAtaque(c.blanco,c.ang);          // en el modo oficial: se le pide el golpe al servidor (él decide)
}

/* ───────── el paso del tiempo ───────── */
function tick(c,ahora){
  const io=c.io;
  /* un personaje que NO controla este cliente (otro jugador, un enemigo del servidor): el servidor dice hacia dónde mira y si anda;
     acá sólo se suaviza el giro y se elige la pose. Las acciones (atacar, golpeado, caer…) siguen su curso por el mismo camino de siempre. */
  if(c.externo&&(c.estado==='reposo'||c.estado==='caminar'||c.estado==='giro'||c.estado==='correr')){
    const dt=Math.max(0,Math.min(100,ahora-(c._tAng||ahora))); c._tAng=ahora;
    const d=norm(c.angMeta-c.ang), vmax=PI/c.calc.giroMs*dt*1.6;
    c.ang=norm(c.ang+lim(d,-vmax,vmax));
    const e=c.movExt?(c.correExt?'correr':'caminar'):'reposo';
    if(c.estado!==e) entrar(c,e,ahora,0);
    return;
  }
  /* el ángulo sigue al camino mientras se anda: gira sin parar, a la velocidad de giro del personaje */
  if(c.estado==='caminar'||c.estado==='correr'){
    const meta=rumboRuta(c), d=norm(meta-c.ang);
    const dt=Math.max(0,Math.min(100,ahora-(c._tAng||ahora))); c._tAng=ahora;
    const vmax=PI/c.calc.giroMs*dt*1.6;
    c.ang=norm(c.ang+lim(d,-vmax,vmax));
  } else c._tAng=ahora;

  switch(c.estado){
    case 'giro': {
      const u=lim((ahora-c.t0)/c.durMs,0,1);
      c.ang=norm(c.angDesde+(c.angHasta-c.angDesde)*suave(u));
      if(u>=1){
        c.ang=norm(c.angHasta);
        if(c.giroLuego&&c.ruta) empezarMarcha(c,ahora);
        else if(c.ataqueLuego&&c.blanco){
          const o=io.objetivo(c.blanco);
          if(o&&o.vivo!==false) empezarAtaque(c,ahora); else { parar(c); entrar(c,'reposo',ahora); }
        } else entrar(c,'reposo',ahora);
      }
      break;
    }
    case 'caminar': case 'correr': {
      if(c.blanco){      // el blanco se movió: se vuelve a calcular a lo sumo cada 350 ms
        const o=io.objetivo(c.blanco);
        if(!o||o.vivo===false){ parar(c); entrar(c,'reposo',ahora); break; }
        const p=io.pos(), ar=ARMAS[c.arma]||ARMAS.manos;
        if(Math.hypot(o.x-p.x,o.y-p.y)<=ar.alcance && c.pasosDados>0 && ahora>=c.prox){ prepararAtaque(c,ahora,o); break; }
        if(ahora-c.replanT>350 && (!c.blancoPos||c.blancoPos.x!==o.x||c.blancoPos.y!==o.y)) acercar(c,ahora);
      }
      if(c.estado!=='caminar'&&c.estado!=='correr') break;
      if(!c.ruta||!c.ruta.length){ if(!c.blanco){ parar(c); entrar(c,'reposo',ahora); } else acercar(c,ahora); break; }
      if(libreIo(c)){
        if(c.blanco){                                   // persiguiendo: al quedar dentro del alcance, se frena y se ataca
          const o=io.objetivo(c.blanco), p=io.pos(), ar=ARMAS[c.arma]||ARMAS.manos;
          if(o&&Math.hypot(o.x-p.x,o.y-p.y)<=ar.alcance*0.9){ c.v=0; c.ruta=null; prepararAtaque(c,ahora,o); break; }
        }
        const sigue=marchaLibre(c,ahora);
        if(!sigue){
          if(c.blanco){ acercar(c,ahora); }             // llegó al final de la ruta pero el blanco se movió: se vuelve a calcular
          else { parar(c); c.v=0; entrar(c,'reposo',ahora); }
        }
        break;
      }
      let n=0;
      while(c.ruta&&c.ruta.length&&ahora>=c.prox&&n<2){
        const p=io.pos(), s=c.ruta[0];
        const dx=Math.sign(s.x-p.x), dy=Math.sign(s.y-p.y), restan=c.ruta.length;
        const dur=duracionPaso(c,c.pasosDados,restan,c.marcha==='correr');
        c.ruta.shift();
        const ok=io.paso(dx,dy,c.prox,dur);
        n++;
        if(!ok){ parar(c); entrar(c,'reposo',ahora); break; }
        c.pasosDados++; c.prox+=dur;
      }
      if(c.estado==='caminar'||c.estado==='correr'){
        if(c.ruta&&!c.ruta.length&&ahora>=c.prox){
          if(c.blanco){ acercar(c,ahora); }
          else { parar(c); entrar(c,'reposo',ahora); }
        }
      }
      break;
    }
    case 'atacar': {
      const ar=ARMAS[c.arma]||ARMAS.manos, u=(ahora-c.t0)/c.durMs;
      const o=c.blanco?io.objetivo(c.blanco):null;
      if(!c.impactoHecho&&u>=ar.impacto){
        c.impactoHecho=true;
        if(o&&o.vivo!==false) io.atacar(c.blanco,{arma:c.arma,golpe:c.calc.golpe,ang:c.ang});
      }
      if(u>=1){
        if(c.pendiente){ const p=c.pendiente; c.pendiente=null; entrar(c,'reposo',ahora); aplicar(c,p,ahora); break; }
        const o2=c.blanco?io.objetivo(c.blanco):null;
        if(o2&&o2.vivo!==false){
          const p=io.pos();
          if(Math.hypot(o2.x-p.x,o2.y-p.y)>ar.alcance) acercar(c,ahora);       // se alejó: se lo persigue
          else prepararAtaque(c,ahora,o2);                                      // sigue atacando
        } else { parar(c); entrar(c,'reposo',ahora); }
      }
      break;
    }
    case 'golpeado': {
      if(ahora-c.t0>=c.durMs){ entrar(c,'reposo',ahora); salir(c,ahora); }
      break;
    }
    case 'recoger': {
      const u=(ahora-c.t0)/c.durMs;
      if(!c.impactoHecho&&u>=0.5){ c.impactoHecho=true; if(io.recoger) io.recoger(); }
      if(u>=1){ entrar(c,'reposo',ahora); salir(c,ahora); }
      break;
    }
    case 'agacharse': if(ahora-c.t0>=c.durMs) { entrar(c,'agachado',ahora); } break;
    case 'sentarse':  if(ahora-c.t0>=c.durMs) { entrar(c,'sentado',ahora); } break;
    case 'alzarse': case 'ponerseDePie': if(ahora-c.t0>=c.durMs){ entrar(c,'reposo',ahora); salir(c,ahora); } break;
    case 'caer': {
      if(ahora-c.t0>=c.durMs){
        if(c.morira){ entrar(c,'muerto',ahora); c.morira=false; }
        else entrar(c,'tendido',ahora,1000);
      }
      break;
    }
    case 'tendido': if(ahora-c.t0>=c.durMs) entrar(c,'levantarse',ahora,DURACION.levantarse); break;
    case 'levantarse': if(ahora-c.t0>=c.durMs){ entrar(c,'reposo',ahora); salir(c,ahora); } break;
  }
  /* el empuje de un impacto se apaga solo */
  if(c.empujeT>=0){
    const u=(ahora-c.empujeT)/260;
    if(u>=1){ c.empuje.x=0; c.empuje.y=0; c.empujeT=-1; }
    else { const k=c.retroceso*Math.sin(Math.PI*Math.min(1,u))*(1-u*0.4); c.empuje.x=Math.sin(c.empujeAng)*-k; c.empuje.y=Math.cos(c.empujeAng)*-k; }
  }
}
/* lo que quedó esperando se hace cuando termina lo que estaba en curso */
function salir(c,ahora){
  if(c.pendiente&&c.vivo){ const p=c.pendiente; c.pendiente=null; aplicar(c,p,ahora); }
}

/* Un golpe recibido (lo avisa quien decide el combate; acá sólo se representa). `desdeAng` = de dónde vino. */
function recibirGolpe(c,ahora,desdeAng,fuerza){
  if(!c.vivo||c.estado==='caer'||c.estado==='tendido'||c.estado==='levantarse'||c.estado==='muerto') return false;
  parar(c);
  c.impactoHecho=true;
  c.empujeAng=desdeAng==null?c.ang+PI:desdeAng;    // el empuje va en sentido contrario al de donde vino
  c.retroceso=c.calc.retrocesoM*lim((fuerza||10)/10,0.5,2);
  c.empujeT=ahora;
  entrar(c,'golpeado',ahora,c.calc.recuperaMs);
  c.nGolpes++;
  return true;
}

/* Lo que el dibujo necesita, en cualquier instante. u va de 0 a 1 dentro de la acción en curso. */
function pose(c,ahora){
  const u=c.durMs>0?lim((ahora-c.t0)/c.durMs,0,1):0;
  const k=c.calc||{};
  const andando=c.estado==='caminar'||c.estado==='correr';
  return {
    accion:c.estado, u:u, ang:c.ang, mirando:cuatroDe(c.ang), mirando8:ochoDe(c.ang),
    andando:andando, corre:c.estado==='correr', arma:c.arma, empuje:c.empuje,
    vivo:c.vivo, anim:(ARMAS[c.arma]||ARMAS.manos).anim,
    impacto:(ARMAS[c.arma]||ARMAS.manos).impacto
  };
}
/* los otros personajes: el servidor dice hacia dónde miran y si andan */
function externo(c,o){
  c.externo=true; c.angMeta=o.ang==null?c.angMeta:o.ang; c.movExt=!!o.mov; c.correExt=!!o.corre;
  if(o.salto) c.ang=c.angMeta;
}
/* alguien empezó un golpe (lo avisa el servidor): se representa sin decidir nada */
function forzarAtaque(c,ahora,o){
  if(!c.vivo) return false;
  parar(c); c.pendiente=null; c.arma=o.arma||c.arma; if(o.ang!=null) c.ang=norm(o.ang);
  c.impactoHecho=false; c.blanco=null; c.ruta=null;
  entrar(c,'atacar',ahora,o.ciclo||Math.round(c.calc.ataqueMs*(ARMAS[c.arma]||ARMAS.manos).ataque));
  return true;
}
/* ¿hay algo que pida cuadros? */
const activo=c=>!(c.estado==='reposo'||c.estado==='muerto'||c.estado==='agachado'||c.estado==='sentado')||c.empujeT>=0;

NV.control={
  nuevo:nuevo, tick:tick, pose:pose, activo:activo, recalcular:recalcular, recalcularEquipo:recalcularEquipo,
  ir:(c,x,y,ahora,o)=>aceptar(c,{t:'ir',x:x,y:y,correr:o&&o.correr},ahora),
  atacar:(c,obj,ahora)=>aceptar(c,{t:'atacar',obj:obj},ahora),
  parar:(c,ahora)=>aceptar(c,{t:'parar'},ahora),
  recoger:(c,ahora)=>aceptar(c,{t:'recoger'},ahora),
  agacharse:(c,ahora)=>aceptar(c,{t:'agacharse'},ahora),
  levantarse:(c,ahora)=>aceptar(c,{t:'levantarse'},ahora),
  sentarse:(c,ahora)=>aceptar(c,{t:'sentarse'},ahora),
  caer:(c,ahora)=>aceptar(c,{t:'caer'},ahora),
  morir:(c,ahora)=>aceptar(c,{t:'morir'},ahora),
  revivir:(c,ahora)=>{ if(!c.vivo||c.estado==='muerto'||c.estado==='tendido'){ c.pendiente=null; return aplicar(c,{t:'revivir'},ahora); } return false; },
  recibirGolpe:recibirGolpe, girarA:girarA, externo:externo, forzarAtaque:forzarAtaque,
  duracionPaso:duracionPaso, ARMAS:ARMAS, OCHO:OCHO, DURACION:DURACION,
  angDe:angDe, ochoDe:ochoDe, cuatroDe:cuatroDe, norm:norm
};

if(NV.motores) NV.motores.registrar({id:'control',nombre:'Control del personaje (estados, giro, órdenes por clic, combate por objetivo)',estado:'integrado',
  archivo:'src/juego/control.js',prueba:'pruebas/control.js'});
})();
