/* Nativa Online — capas, parte 3: HORNEAR. De una pose (esqueleto) a las celdas de cada pieza, capa por capa.
   Es el único código pesado y no toca el juego: recibe datos y devuelve datos. Lo corre un worker (capas-trabajo.js) o,
   si el navegador no puede levantar workers (index.html abierto como archivo), el propio juego en pedacitos.
   Una pieza horneada = un sprite de celdas + su resumen de profundidad (bloques) para que las que van encima la oclusionen
   sin tener que volver a dibujar las de abajo. */
(function(root){
'use strict';
const NV=root.NV||(root.NV={});
const G=NV.capasGeo, C=NV.capasCuerpo;

const CLIPS=new Map();                    // clave del clip → {n, poses, rigs, sec:{pieza:[cuadro]}}

/* registra un clip: sus poses (una por cuadro) vienen ya traducidas al esqueleto de las capas */
function registrar(clave,poses){
  if(CLIPS.has(clave)) return CLIPS.get(clave);
  const d={clave:clave,n:poses.length,poses:poses,rigs:poses.map(P=>C.makeRig(P)),sec:{}};
  CLIPS.set(clave,d); return d;
}
/* la simulación propia de una pieza sobre todo el clip (pelo, falda, capa, bolsa): igual para cualquiera que la lleve */
function secundario(d,it){
  if(!it.sim) return null;
  if(d.sec[it.id]) return d.sec[it.id];
  const s=it.sim, ch=new C.Chains(s.rest,s.stiff,s.damp,s.grav);
  const xfs=d.rigs.map(r=>({yaw:r.yaw[s.group],off:[0,r.bob,0],lean:r.lean,tronco:!!s.tronco}));
  let out=ch.run(xfs,[0,0,0],4,2);
  if(s.post) out=out.map((f,i)=>s.post(f,d.rigs[i]));
  return d.sec[it.id]=out;
}

/* una pieza, un cuadro, una vista: la malla se dibuja en su propia capa y se pasa a celdas.
   acum: lo que ya dibujaron las piezas de abajo (sólo sirve para oscurecer lo que queda pegado a ellas) */
function hornearPieza(d,id,f,v,flags,acum){
  const it=C.ITEMS[id], rig=d.rigs[f], sc=new G.Scene();
  sc.yaw=rig.yaw; sc.lean=rig.lean;
  const sec=it.sim?secundario(d,it)[f]:null;
  it.build(sc,rig,sec,flags);
  const R=G.render(sc,v*Math.PI/8); if(!R) return null;
  G.ocluir(R,acum,13,.55);
  const sprite=G.aCeldas(R,it.lid,.33,0), bloq=G.bloques(R);
  return {id:id,sprite:sprite,bloq:bloq};
}

/* trabajo: {clip,f,v,flags:[…],capas:[ids a hornear, en orden],bajos:[bloques de las de abajo]} → [{id,sprite,bloq}] */
function hornear(job){
  const d=CLIPS.get(job.clip); if(!d) throw new Error('clip sin registrar: '+job.clip);
  const ac=new G.Acum(); for(const b of (job.bajos||[])) ac.sumar(b);
  const flags=new Set(job.flags||[]), out=[];
  for(const id of job.capas){
    const r=hornearPieza(d,id,job.f,job.v,flags,ac);
    if(r){ ac.sumar(r.bloq); out.push(r); } else out.push({id:id,sprite:null,bloq:null});
  }
  return out;
}

NV.capasHornear={registrar:registrar,hornear:hornear,hornearPieza:hornearPieza,CLIPS:CLIPS,secundario:secundario};
})(typeof window!=='undefined'?window:self);
