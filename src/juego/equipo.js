/* Nativa Online — equipo: prendas y armas que se ponen sobre el cuerpo por ranuras y puntos de anclaje.
   Reglas en docs/MOTOR-PERSONAJES.md. Sin dependencias ni compilación.

   Un objeto del inventario tiene una DEFINICIÓN (en CAT): qué ranura ocupa, de qué color es, qué atributos
   suma y cómo se arma. Se arma con los mismos volúmenes que el cuerpo, colgado de los puntos de anclaje de su
   esqueleto (cabeza, hombros, torso, cintura, espalda, manos, pies), así que se mueve con cada parte, respeta la
   profundidad (el cuerpo y la prenda comparten el mismo z-buffer: la mano tapa la empuñadura y el brazo tapa la capa)
   y mira a donde mira el cuerpo. Equipar o quitar es cambiar una ranura: no se arma ninguna copia del personaje.

   Ranuras: base · torso · piernas · botas · guantes · cinturon · capa · casco · mano_d (arma principal) ·
   mano_i (arma secundaria) · accesorio. Cada objeto sólo declara la suya; los cuerpos compatibles comparten objetos
   porque el objeto se arma contra los anclajes, no contra un cuerpo concreto.

   Todo está en metros (fracciones de la altura del cuerpo, como en cuerpo.js). Ningún número llega al jugador. */
(function(){
const NV=window.NV;
const RANURAS=['base','torso','piernas','botas','guantes','cinturon','capa','casco','mano_d','mano_i','accesorio'];

const HIERRO=[150,156,166], HIERRO2=[104,110,122], BRONCE=[176,138,70], CUERO=[112,76,46], CUERO2=[78,52,32], ROJO=[150,40,38], MADERA=[120,86,52], FILO=[206,212,220];
const norm3=(x,y,z)=>{ const l=Math.hypot(x,y,z)||1; return [x/l,y/l,z/l]; };

/* la dirección de un arma sujeta con la mano `a`: sigue al antebrazo, algo levantada, así acompaña el golpe */
function dirArma(a,sube){
  const px=0, py=a.dz, pz=-a.dy;                 // el perpendicular en el plano de adelante-arriba
  return norm3(a.dx*0.85+px*sube, a.dy*0.85+py*sube, a.dz*0.85+pz*sube);
}
/* un arma que sale de la mano: empuñadura, guarda y hoja, todo en la dirección d, desde el puño */
function filo(x,E,S,a,d,largo,ancho,col,guarda){
  const [dx,dy,dz]=d, cx=a.x-dx*0.045, cy=a.y-dy*0.045, cz=a.z-dz*0.045;
  S(cx,cy,cz,a.x+dx*0.03,a.y+dy*0.03,a.z+dz*0.03,0.013,CUERO2,0.002,0.6);                         // puño
  E(a.x+dx*0.05,a.y+dy*0.05,a.z+dz*0.05,guarda,0.012,0.014,0,BRONCE,0.004);                       // guarda
  S(a.x+dx*0.06,a.y+dy*0.06,a.z+dz*0.06,a.x+dx*(0.06+largo),a.y+dy*(0.06+largo),a.z+dz*(0.06+largo),ancho,col,0.003,0.15,{spec:0.35,dureza:30});
}

/* ───────── el catálogo ───────── */
const CAT={
  casco_hierro:{ranura:'casco',nombre:'casco de hierro',color:HIERRO,cubrePelo:true,atributos:{agilidad:-3},
    construir:(c,x)=>{ const h=x.ANC.cabeza, E=x.E, S=x.S, K=x.K;
      const o=(dx,dy,dz,out)=>{ out[0]=h.x+x.rotX(dx,dz,h.psi); out[1]=h.y+dy; out[2]=h.z+x.rotZ(dx,dz,h.psi); }, P=[0,0,0];
      o(0,h.ry*0.30,0,P); E(P[0],P[1],P[2],h.rx*1.10,h.ry*0.78,h.rz*1.14,h.psi,HIERRO,0.002,{spec:0.5,dureza:28});                // cúpula
      o(0,h.ry*0.24,0,P); E(P[0],P[1],P[2],h.rx*1.16,h.ry*0.075,h.rz*1.20,h.psi,HIERRO2,0.004);                                  // aro
      o(0,h.ry*0.62,-h.rz*0.05,P); E(P[0],P[1],P[2],h.rx*0.12,h.ry*0.20,h.rz*1.00,h.psi,BRONCE,0.004);                            // cresta
      o(0,h.ry*0.02,h.rz*0.80,P); E(P[0],P[1],P[2],h.rx*0.07,h.ry*0.42,h.rz*0.07,h.psi,HIERRO2,0.004);                           // nasal
      for(const l of [1,-1]){ o(l*h.rx*0.98,-h.ry*0.12,-h.rz*0.02,P); E(P[0],P[1],P[2],h.rx*0.10,h.ry*0.60,h.rz*0.70,h.psi,HIERRO,0.003); }  // carrilleras
    }},
  capucha_cuero:{ranura:'casco',nombre:'capucha de cuero',color:CUERO,cubrePelo:false,atributos:{movimiento:+2},
    construir:(c,x)=>{ const h=x.ANC.cabeza, E=x.E, P=[0,0,0];
      const o=(dx,dy,dz,out)=>{ out[0]=h.x+x.rotX(dx,dz,h.psi); out[1]=h.y+dy; out[2]=h.z+x.rotZ(dx,dz,h.psi); };
      o(0,h.ry*0.18,-h.rz*0.20,P); E(P[0],P[1],P[2],h.rx*1.14,h.ry*0.92,h.rz*1.20,h.psi,CUERO,0.002); }},
  armadura_cuero:{ranura:'torso',nombre:'armadura de cuero',color:CUERO,atributos:{agilidad:-2,fuerza:+3},
    construir:(c,x)=>{ const T=x.ANC.torso, H=x.ANC.hombros, W=x.ANC.cintura, E=x.E, S=x.S, P=[0,0,0];
      E(T.x,T.y+0.01,T.z+0.004,T.ancho*0.98+0.012,x.A.tronco*0.40,T.fondo*1.10+0.010,T.giro,CUERO,0.003,{ray:115/x.K,amp:0.10});            // peto
      E(T.x,T.y-0.02,T.z+T.fondo*0.62,T.ancho*0.62,0.020,0.016,T.giro,CUERO2,0.004);                                                      // costura
      for(const l of [1,-1]){ E(H.x+l*(H.ancho+0.010),H.y-0.002,H.z,0.060,0.034,0.056,0,CUERO2,0.003); }                                   // hombreras
      E(W.x,W.y-0.050,W.z,W.ancho*1.10+0.018,0.050,W.fondo*1.02+0.014,W.giro,CUERO,0.002,{ray:140/x.K,amp:0.08});                            // faldón corto
    }},
  armadura_hierro:{ranura:'torso',nombre:'armadura de hierro',color:HIERRO,atributos:{fuerza:+6,agilidad:-6,movimiento:-4},
    construir:(c,x)=>{ const T=x.ANC.torso, H=x.ANC.hombros, W=x.ANC.cintura, E=x.E, S=x.S;
      E(T.x,T.y+0.012,T.z+0.006,T.ancho*1.00+0.016,x.A.tronco*0.44,T.fondo*1.16+0.014,T.giro,HIERRO,0.004,{spec:0.5,dureza:26});          // peto
      for(let i=-1;i<=1;i++) E(T.x,T.y+i*0.045,T.z+T.fondo*1.05,T.ancho*0.9,0.008,0.012,T.giro,HIERRO2,0.005);                            // bandas
      for(const l of [1,-1]){ E(H.x+l*(H.ancho+0.014),H.y,H.z,0.070,0.040,0.064,0,HIERRO,0.004,{spec:0.5,dureza:26}); }                     // hombreras
      for(const l of [-1,0,1]) E(W.x+l*W.ancho*0.7,W.y-0.060,W.z+0.004,W.ancho*0.40,0.060,W.fondo*1.00+0.020,W.giro,HIERRO2,0.004);       // faldones
    }},
  capa_roja:{ranura:'capa',nombre:'capa roja',color:ROJO,atributos:{},
    construir:(c,x)=>{ const B=x.ANC.espalda, H=x.ANC.hombros, E=x.E, S=x.S;
      const largo=x.yHom0*0.62, lag=x.lag*0.05+x.meceX*0.006*x.quieto, sac=(x.sacude*1.4)-x.mov*0.04;
      E(H.x,H.y-0.01,B.z-0.020,H.ancho+0.020,0.030,0.030,B.giro,ROJO,0.003);                                                              // broche de hombros
      for(const f of [-1,-0.5,0,0.5,1]){                                                                                                  // cinco paños que cuelgan y se retrasan
        S(B.x+f*H.ancho*0.9,B.y,B.z-0.016,B.x+f*H.ancho*1.15+lag*(0.6+Math.abs(f)),B.y-largo,B.z-0.050+sac*(0.8+0.4*Math.abs(f)),0.040,
          x.mezcla(ROJO,[90,20,24],Math.abs(f)*0.4),0.004,0.2,{ray:120/x.K,amp:0.10}); }
    }},
  botas_cuero:{ranura:'botas',nombre:'botas de cuero',color:CUERO,atributos:{movimiento:+3},
    construir:(c,x)=>{ const S=x.S, E=x.E;
      for(const l of ['i','d']){ const p=x.ANC.pie[l], g=x.gr;
        S(p.kx,p.ky,p.kz,p.ax,p.ay,p.az,0.032*g,CUERO,0.003,0.2);                                                                         // caña
        E(p.ax,p.ay-0.012,p.az+0.045,0.040*g,0.026,0.078,x.hipPsi,CUERO2,0.003);                                                          // pie
        E(p.kx,p.ky,p.kz+0.004,0.040*g,0.020,0.040,0,CUERO,0.003); } }},
  guantes_cuero:{ranura:'guantes',nombre:'guantes de cuero',color:CUERO,atributos:{fuerza:+1},
    construir:(c,x)=>{ const E=x.E, S=x.S; for(const l of ['manoI','manoD']){ const a=x.ANC[l];
      S(a.x-a.dx*0.02,a.y-a.dy*0.02,a.z-a.dz*0.02,a.x+a.dx*0.10,a.y+a.dy*0.10,a.z+a.dz*0.10,0.026*x.gr,CUERO2,0.003,0.5); } }},
  cinturon_cuero:{ranura:'cinturon',nombre:'cinturón de cuero',color:CUERO2,atributos:{},
    construir:(c,x)=>{ const W=x.ANC.cintura, E=x.E; E(W.x,W.y,W.z,W.ancho*1.04+0.020,0.020,W.fondo*0.96+0.014,W.giro,CUERO2,0.004);
      E(W.x,W.y,W.z+W.fondo*0.96+0.016,0.026,0.020,0.008,W.giro,BRONCE,0.006); }},
  amuleto:{ranura:'accesorio',nombre:'amuleto',color:BRONCE,atributos:{velocidad:+2},
    construir:(c,x)=>{ const T=x.ANC.torso, H=x.ANC.hombros, E=x.E;
      E(T.x,T.y+x.A.tronco*0.18,T.z+T.fondo*1.02+0.012,0.018,0.022,0.010,T.giro,BRONCE,0.006,{spec:0.4,dureza:20}); }},
  /* armas: cada una declara su alcance, su estilo (control.js ARMAS) y cómo se ve */
  espada_hierro:{ranura:'mano_d',nombre:'espada de hierro',color:HIERRO,arma:'espada',atributos:{fuerza:+4},
    construir:(c,x)=>{ const a=x.ANC.manoD; filo(x,x.E,x.S,a,dirArma(a,0.5),0.42,0.016,FILO,0.034); }},
  daga_hierro:{ranura:'mano_d',nombre:'daga de hierro',color:HIERRO,arma:'daga',atributos:{velocidad:+4},
    construir:(c,x)=>{ const a=x.ANC.manoD; filo(x,x.E,x.S,a,dirArma(a,0.45),0.19,0.011,FILO,0.022); }},
  lanza_madera:{ranura:'mano_d',nombre:'lanza',color:MADERA,arma:'lanza',atributos:{movimiento:-2},
    construir:(c,x)=>{ const a=x.ANC.manoD, d=dirArma(a,0.9), S=x.S, E=x.E;
      S(a.x-d[0]*0.40,a.y-d[1]*0.40,a.z-d[2]*0.40,a.x+d[0]*0.80,a.y+d[1]*0.80,a.z+d[2]*0.80,0.011,MADERA,0.002,0.1);                     // asta
      E(a.x+d[0]*0.86,a.y+d[1]*0.86,a.z+d[2]*0.86,0.016,0.060,0.016,0,FILO,0.004,{spec:0.35,dureza:30}); }},   // punta
  arco_madera:{ranura:'mano_i',nombre:'arco',color:MADERA,arma:'arco',atributos:{agilidad:+2},
    construir:(c,x)=>{ const a=x.ANC.manoI, E=x.E, S=x.S;
      E(a.x,a.y,a.z+0.02,0.012,0.30,0.050,0,MADERA,0.003,{spec:0.1,dureza:12});                                                           // el arco
      S(a.x,a.y+0.28,a.z+0.01,a.x,a.y-0.28,a.z+0.01,0.003,[210,204,186],0.001,0.1); }}                                                    // la cuerda
};

/* ───────── equipar sin reconstruir el cuerpo ───────── */
const ranuraDe=id=>CAT[id]?CAT[id].ranura:null;
function poner(p,id){
  const d=CAT[id]; if(!d) return false;
  if(!p.cuerpo) return false;
  p.cuerpo.puesto=Object.assign({},p.cuerpo.puesto); p.cuerpo.puesto[d.ranura]=id;       // sólo cambia la ranura: el cuerpo es el mismo
  alCambiar(p); return true;
}
function quitar(p,ranura){
  if(!p.cuerpo||ranura==='base') return false;
  const q=Object.assign({},p.cuerpo.puesto); delete q[ranura]; p.cuerpo.puesto=q;
  alCambiar(p); return true;
}
/* lo equipado, como lista de definiciones */
function puestos(p){
  const r=[]; if(!p.cuerpo) return r;
  for(const k of RANURAS){ const id=p.cuerpo.puesto&&p.cuerpo.puesto[k]; if(id&&CAT[id]) r.push(CAT[id]); }
  return r;
}
/* los atributos del personaje: los suyos más lo que aporta lo equipado */
function atributos(p){
  const base=p.atributos||{}, mods=puestos(p).map(d=>d.atributos);
  return NV.atributos?NV.atributos.sumar(base,mods):base;
}
/* el arma principal (la de la ranura mano_d, o las manos) */
function armaDe(p){
  const id=p.cuerpo&&p.cuerpo.puesto&&p.cuerpo.puesto.mano_d, d=id&&CAT[id];
  return (d&&d.arma)||'manos';
}
/* el arma cambia, o los atributos: se avisa al control del personaje para que recalcule */
function alCambiar(p){
  if(p.control){ p.control.arma=armaDe(p); if(NV.control&&NV.atributos) NV.control.recalcular(p.control,p.atributos,puestos(p).map(d=>d.atributos)); }
}
/* lo llama cuerpo.js al armar: construye cada prenda puesta, en el orden de las ranuras (la capa va atrás, las armas al final) */
function construir(c,x){
  const pu=c.puesto||{};
  for(const k of RANURAS){ const id=pu[k], d=id&&CAT[id]; if(d&&d.construir) d.construir(c,x); }
}

NV.equipo={RANURAS:RANURAS,CAT:CAT,poner:poner,quitar:quitar,puestos:puestos,atributos:atributos,armaDe:armaDe,construir:construir,ranuraDe:ranuraDe,alCambiar:alCambiar};

if(NV.motores) NV.motores.registrar({id:'equipo',nombre:'Equipo del personaje (ranuras, puntos de anclaje, prendas y armas)',estado:'integrado',
  archivo:'src/juego/equipo.js',prueba:'pruebas/equipo.js'});
})();
