/* Nativa Online — cuerpo: el motor de personajes (fase 1).
   Reglas en docs/DISENO.md. Sin dependencias ni compilación.

   Un personaje con CUERPO no es un dibujo: es un muñeco que el motor arma y
   mueve por código. Se hace de volúmenes simples (elipsoides) colgados de un
   esqueleto de articulaciones; se mira desde el ángulo que toque, se
   rasteriza a la grilla de celdas del juego y el resultado pasa por la misma
   conversión a glifos que el arte de sprites.js (el glifo lo elige el brillo,
   el color va con su cobertura, cada celda lleva fondo y contorno). Así las
   ocho direcciones y cualquier zoom salen de UN solo modelo, y la ropa y el
   equipo son piezas que se enganchan al cuerpo, no dibujos aparte.

   Todo se mide en METROS. La altura del cuerpo es la altura de la persona; el
   motor la traduce a filas con NV.HPM() en cada cuadro. Ningún número llega al
   jugador: aquí sólo hay forma, color y movimiento.

   Fase 1: cuerpo base, túnica blanca, ocho direcciones, reposo con vida y un
   andar provisional (la fase 2 lo afina y agrega correr). La ropa se pone por
   RANURAS (ver PRENDAS): la túnica es la prenda de la ranura "torso"; el
   resto del equipo entra después por la misma puerta. */
(function(){
const NV=window.NV;

/* La cámara mira desde un poco arriba: lo que está más cerca se ve más abajo. */
const TILT=0.30, CT=Math.cos(TILT), ST=Math.sin(TILT);
/* El estilo de dibujo es el del pack del arquero (docs/DISENO.md, "El estilo de trazo"): las letras de relleno salen del
   brillo —`. , : ; i l t 1 f L C 0 G O`, de menos a más— y cerca de la mitad de las celdas son TRAZOS (`| / \ -`) que
   siguen la forma: bordes, pliegues y anillos alrededor de los miembros. */
const RAMPA_BRILLO=[[0.09,'.'],[0.11,','],[0.15,':'],[0.20,';'],[0.26,'i'],[0.32,'l'],[0.37,'t'],[0.43,'1'],
                    [0.50,'f'],[0.58,'L'],[0.65,'C'],[0.73,'0'],[0.79,'G'],[0.82,'O']];
/* La luz de la figura en el espacio de la cámara: del este y de arriba, como la
   sombra que se estira al oeste. */
const LUZ=(()=>{ const x=0.55,y=0.70,z=0.45,n=Math.hypot(x,y,z); return [x/n,y/n,z/n]; })();

/* ───────── lo que se puede elegir ───────── */

/* Proporciones por edad, en fracciones de la altura total. cab = alto de la
   cabeza; tronco = hombros a cadera; hombro y cadera = medio ancho. */
const EDADES={
  nino:       {nombre:'niño',        cab:0.200, cuello:0.020, tronco:0.300, hombro:0.100, cadera:0.080, alto:[0.8,1.1]},
  adolescente:{nombre:'adolescente', cab:0.198, cuello:0.030, tronco:0.300, hombro:0.138, cadera:0.106, alto:[1.1,1.5]},
  adulto:     {nombre:'adulto',      cab:0.155, cuello:0.030, tronco:0.320, hombro:0.120, cadera:0.098, alto:[1.2,1.6]}
};
const COMPLEXIONES={delgada:0.88, media:1.00, fuerte:1.14};
const PEINADOS=['corto','largo','coleta','trenza'];
const SEXOS=['mujer','hombre'];

/* El tono de piel va de cobre claro a cobre oscuro; el pelo, de negro a
   castaño muy oscuro. Siempre dentro de lo propio de las nativas. */
const PIEL_A=[204,140,88], PIEL_B=[150,96,58];
const PELO_A=[74,58,52],   PELO_B=[108,80,60];
const TUNICA=[190,184,162], CORDON=[150,120,84], OJO=[26,19,17];
const mezcla=(A,B,t)=>[A[0]+(B[0]-A[0])*t, A[1]+(B[1]-A[1])*t, A[2]+(B[2]-A[2])*t];

const limitar=(v,a,b)=>v<a?a:v>b?b:v;
const num=(v,d)=>(typeof v==='number'&&isFinite(v))?v:d;

/* Ranuras de equipo: base (la túnica sencilla, siempre), torso (armadura o camisa), piernas, botas, guantes, cinturon,
   capa, casco, mano_d (arma principal), mano_i (arma secundaria), accesorio. Lo de afuera sólo dice qué hay puesto en cada una. */
const RANURAS=['base','torso','piernas','botas','guantes','cinturon','capa','casco','mano_d','mano_i','accesorio'];
function ponerRanuras(p){
  const o={base:'tunica_blanca'};
  for(const k in (p||{})){
    if(k==='torso'&&p[k]==='tunica_blanca'){ o.base='tunica_blanca'; continue; }   // el formato de la fase 1
    if(RANURAS.indexOf(k)>=0) o[k]=p[k];
  }
  return o;
}

/* Un cuerpo es un objeto llano que el servidor podrá guardar tal cual. */
function nuevo(cfg){
  cfg=cfg||{};
  const edad=EDADES[cfg.edad]?cfg.edad:'adolescente';
  const E=EDADES[edad];
  return {
    edad:edad,
    sexo:SEXOS.indexOf(cfg.sexo)>=0?cfg.sexo:'mujer',
    alto:limitar(num(cfg.alto,(E.alto[0]+E.alto[1])/2),E.alto[0],E.alto[1]),
    complexion:COMPLEXIONES[cfg.complexion]?cfg.complexion:'media',
    tono:limitar(num(cfg.tono,0.45),0,1),
    pelo:limitar(num(cfg.pelo,0.3),0,1),
    peinado:PEINADOS.indexOf(cfg.peinado)>=0?cfg.peinado:'largo',
    /* lo puesto, por ranura. La túnica blanca es la ropa base. */
    puesto:ponerRanuras(cfg.puesto)
  };
}

/* Un cuerpo repartido según un nombre: el mismo nombre da el mismo cuerpo en
   todas las pantallas, sin que nadie tenga que mandarlo. Mientras el jugador
   no elija el suyo (eso viene después) es lo que se ve. */
function hashNombre(s){ let h=2166136261; s=String(s||''); for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h>>>0; }
function deNombre(nombre){
  const h=hashNombre(nombre), r=k=>((h>>>(k*5))&31)/31;
  return nuevo({edad:'adolescente',sexo:(h&1)?'hombre':'mujer',alto:1.18+0.30*r(1),
    complexion:['delgada','media','media','fuerte'][(h>>>3)&3],tono:r(2),pelo:r(3),peinado:PEINADOS[(h>>>7)&3]});
}

/* ───────── la prenda: ranuras ─────────
   Una prenda declara qué ranura ocupa, qué partes del cuerpo oculta y cómo se
   arma. La túnica es la única de la fase 1; las armaduras entrarán igual. */
const PRENDAS={
  tunica_blanca:{ranura:'base',nombre:'túnica blanca',color:TUNICA}
};
/* una prenda: las de la ropa base viven acá; el resto (cascos, armaduras, armas…) en NV.equipo.CAT (src/juego/equipo.js) */
const prenda=id=>PRENDAS[id]||(NV.equipo&&NV.equipo.CAT[id])||null;

/* ───────── el muñeco: de un cuerpo y un movimiento a volúmenes ───────── */

let LISTA=[], NL=0, K=1, CF=1, SF=0;   // por cuadro: volúmenes, escala (m), giro de la cámara
const pool=[];
function nuevoVol(){ return {cx:0,cy:0,cz:0,qxx:0,qyy:0,qzz:0,qxy:0,qxz:0,qyz:0,rm:0,r:0,g:0,b:0,sesgo:0,c2:null,lo:-9,hi:9,ray:0,amp:0,fase:0,spec:0,dureza:20,ax:0,ay:1,az:0}; }
/* opciones de un volumen: c2 = segundo color, que se usa por debajo de lo (o por encima de hi), medidos en fracción
   de su alto; ray/amp = rayas finas (mechones, hilos) que se mueven con el volumen */
function opciones(v,o,ryK){
  if(!o){ v.c2=null; v.ray=0; v.amp=0; v.fase=0; v.spec=0; return; }
  v.fase=o.fase||0; v.spec=o.spec||0; v.dureza=o.dureza||20;
  v.c2=o.c2||null; v.lo=o.lo==null?-9:o.lo*ryK/v.rm; v.hi=o.hi==null?9:o.hi*ryK/v.rm; v.ray=o.ray||0; v.amp=o.amp||0;
}

/* de modelo a cámara: primero el giro hacia donde mira, luego la inclinación */
let FI=0, FL=0;      // caída: giro de todo el cuerpo sobre los talones (hacia atrás) y cuánto se levanta para no hundirse en el suelo
function aCamara(x,y,z,o,dir){
  if(FI){ const cz=Math.cos(FI), sz=Math.sin(FI), z0=z*cz-y*sz; y=y*cz+z*sz+(dir?0:FL); z=z0; }
  const x1=x*CF+z*SF, z1=-x*SF+z*CF;
  o[0]=x1; o[1]=y*CT-z1*ST; o[2]=y*ST+z1*CT;
}
const tmp=[0,0,0], tmpA=[0,0,0], tmpB=[0,0,0], tmpC=[0,0,0];

function vol(){ if(NL===pool.length) pool.push(nuevoVol()); return pool[NL++]; }

/* elipsoide con medios ejes rx, ry, rz (en alturas) y giro psi sobre la vertical */
function E(cx,cy,cz,rx,ry,rz,psi,col,sesgo,o){
  const c=Math.cos(psi||0), s=Math.sin(psi||0), v=vol();
  aCamara(cx*K,cy*K,cz*K,tmp); v.cx=tmp[0]; v.cy=tmp[1]; v.cz=tmp[2];
  const wx=1/(rx*K*rx*K), wy=1/(ry*K*ry*K), wz=1/(rz*K*rz*K);
  aCamara(c,0,-s,tmpA,1); aCamara(0,1,0,tmpB,1); aCamara(s,0,c,tmpC,1); v.ax=tmpB[0]; v.ay=tmpB[1]; v.az=tmpB[2];
  v.qxx=wx*tmpA[0]*tmpA[0]+wy*tmpB[0]*tmpB[0]+wz*tmpC[0]*tmpC[0];
  v.qyy=wx*tmpA[1]*tmpA[1]+wy*tmpB[1]*tmpB[1]+wz*tmpC[1]*tmpC[1];
  v.qzz=wx*tmpA[2]*tmpA[2]+wy*tmpB[2]*tmpB[2]+wz*tmpC[2]*tmpC[2];
  v.qxy=wx*tmpA[0]*tmpA[1]+wy*tmpB[0]*tmpB[1]+wz*tmpC[0]*tmpC[1];
  v.qxz=wx*tmpA[0]*tmpA[2]+wy*tmpB[0]*tmpB[2]+wz*tmpC[0]*tmpC[2];
  v.qyz=wx*tmpA[1]*tmpA[2]+wy*tmpB[1]*tmpB[2]+wz*tmpC[1]*tmpC[2];
  v.rm=Math.max(rx,ry,rz)*K; v.r=col[0]; v.g=col[1]; v.b=col[2]; v.sesgo=(sesgo||0)*K; opciones(v,o,ry*K);
}
/* huso entre dos puntos: miembros, mechones. r = grosor; ext = cuánto sobresale en las puntas */
function S(x0,y0,z0,x1,y1,z1,r,col,sesgo,ext,o){
  let ux=x1-x0, uy=y1-y0, uz=z1-z0; const L=Math.hypot(ux,uy,uz)||1e-6;
  ux/=L; uy/=L; uz/=L;
  const rl=L/2+r*(ext==null?0.55:ext), v=vol();
  aCamara((x0+x1)/2*K,(y0+y1)/2*K,(z0+z1)/2*K,tmp); v.cx=tmp[0]; v.cy=tmp[1]; v.cz=tmp[2];
  aCamara(ux,uy,uz,tmpA,1); v.ax=tmpA[0]; v.ay=tmpA[1]; v.az=tmpA[2];
  const wl=1/(rl*K*rl*K), ws=1/(r*K*r*K), d=wl-ws;
  v.qxx=ws+d*tmpA[0]*tmpA[0]; v.qyy=ws+d*tmpA[1]*tmpA[1]; v.qzz=ws+d*tmpA[2]*tmpA[2];
  v.qxy=d*tmpA[0]*tmpA[1]; v.qxz=d*tmpA[0]*tmpA[2]; v.qyz=d*tmpA[1]*tmpA[2];
  v.rm=rl*K; v.r=col[0]; v.g=col[1]; v.b=col[2]; v.sesgo=(sesgo||0)*K; opciones(v,o,r*K);
}

const rotX=(x,z,psi)=>x*Math.cos(psi)+z*Math.sin(psi);
const rotZ=(x,z,psi)=>-x*Math.sin(psi)+z*Math.cos(psi);

/* La pose del esqueleto en un instante: sale sólo del tiempo y de la acción, sin tocar ningún dibujo.
   La usan armar() (el cuerpo dibujado a volúmenes) y las capas modulares (src/juego/capas.js). */
function posar(m){
  const t=m.t, mov=m.mov, sem=m.sem, th=m.ciclo*Math.PI*2, corre=m.corre||0;
  const quieto=1-mov;
  /* ── reposo con vida: respira, cambia el peso, mira a un lado, se mece ── */
  const resp=Math.sin(t*1.7+sem);
  const peso=0.6*Math.sin(t*0.45+sem*1.3)+0.4*Math.sin(t*0.17+sem*2.1);
  const mira=0.5*Math.sin(t*0.31+sem)+0.35*Math.sin(t*0.83+sem*3);
  const meceX=Math.sin(t*1.1+sem*0.7)*0.6+Math.sin(t*0.53+sem)*0.4;      // pelo y tela, de lado
  const meceZ=Math.sin(t*0.9+sem*1.9)*0.5;                               // pelo y tela, adelante y atrás

  /* ── andar provisional ── */
  const sn=Math.sin(th), cs=Math.cos(th);
  let pierI=quieto*(0.03*peso)+mov*((0.62+0.38*corre)*sn),  pierD=quieto*(-0.03*peso)+mov*(-(0.62+0.38*corre)*sn);
  let rodI=quieto*(0.05+0.05*Math.max(0,peso))+mov*((0.08+0.9*Math.pow(Math.max(0,cs),1.5))*(1+0.65*corre)+0.25*corre);
  let rodD=quieto*(0.05+0.05*Math.max(0,-peso))+mov*((0.08+0.9*Math.pow(Math.max(0,-cs),1.5))*(1+0.65*corre)+0.25*corre);
  let brazI=quieto*(0.05+0.02*resp)+mov*(-(0.55+0.35*corre)*sn),  brazD=quieto*(0.05+0.02*resp)+mov*((0.55+0.35*corre)*sn);
  let abre=quieto*(0.10+0.015*resp)+mov*0.12;
  let codo=quieto*0.18+mov*(0.55+0.25*Math.max(0,cs)+1.0*corre);
  let giroT=mov*0.10*sn+quieto*0.04*peso, giroC=quieto*0.30*mira+mov*(-0.10*sn);   // torso y cabeza
  let inclina=mov*(0.08+0.22*corre);                                                         // el tronco se echa hacia adelante
  let desplaza=quieto*0.012*peso;                                               // el peso pasa de una cadera a la otra
  const lag=mov*Math.sin(th-1.2)+quieto*meceX*0.6;                                 // el pelo y la tela se retrasan
  const sacude=meceZ*0.012*quieto-mov*0.02*Math.abs(sn);                           // adelante y atrás


  /* ── acciones: la pose sale del esqueleto, no de deformar un dibujo ──
     m.acc = {accion,u,anim,impacto} que da el control (src/juego/control.js). Cada acción mueve las mismas articulaciones
     que el andar: muslos, rodillas, tronco, hombros, codos. Los brazos pueden ir cada uno por su lado. */
  let abreI=abre, abreD=abre, codoI=codo, codoD=codo;
  FI=0; FL=0;
  if(m.acc&&m.acc.accion){
    const ac=m.acc, u=ac.u, AC=ac.accion;
    const lerp=(a,b,k)=>a+(b-a)*k, clamp01=v=>v<0?0:v>1?1:v, ease=v=>{ v=clamp01(v); return v*v*(3-2*v); };
    /* interpola una lista de claves [u, valor…] */
    const kf=(uu,K)=>{ if(uu<=K[0][0]) return K[0].slice(1); for(let i=1;i<K.length;i++) if(uu<=K[i][0]){ const a=K[i-1], b=K[i], k=ease((uu-a[0])/(b[0]-a[0])); return a.slice(1).map((v,j)=>lerp(v,b[j+1],k)); } return K[K.length-1].slice(1); };
    const piernas=(a,k,d)=>{ pierI=lerp(pierI,a,d); pierD=lerp(pierD,a,d); rodI=lerp(rodI,k,d); rodD=lerp(rodD,k,d); };
    const brazos=(bI,bD,aI,aD,cI,cD,d)=>{ brazI=lerp(brazI,bI,d); brazD=lerp(brazD,bD,d); abreI=lerp(abreI,aI,d); abreD=lerp(abreD,aD,d); codoI=lerp(codoI,cI,d); codoD=lerp(codoD,cD,d); };
    if(AC==='atacar'){
      const imp=ac.impacto||0.5, an=ac.anim;
      /* claves: [u, b_der, abre_der, codo_der, torsión, inclinación, b_izq, codo_izq, zancada] */
      const TAB={
        golpe:  [[0,0.1,0.15,0.9,0,0,0.5,1.6,0],[imp*0.75,-0.8,0.30,1.9,0.35,-0.06,0.9,1.9,0.1],[imp,1.5,0.10,0.15,-0.40,0.14,0.8,1.9,0.35],[Math.min(0.95,imp+0.18),1.45,0.10,0.2,-0.35,0.12,0.8,1.9,0.35],[1,0.1,0.15,0.9,0,0,0.5,1.6,0]],
        tajo:   [[0,0.1,0.15,0.5,0,0,0.1,0.3,0],[imp*0.8,2.7,0.20,0.9,0.30,-0.10,0.3,0.6,-0.1],[imp,0.4,0.15,0.4,-0.40,0.20,0.3,0.6,0.35],[Math.min(0.95,imp+0.2),0.3,0.15,0.3,-0.35,0.18,0.3,0.6,0.35],[1,0.1,0.15,0.5,0,0,0.1,0.3,0]],
        punzada:[[0,0.1,0.15,0.6,0,0,0.5,1.5,0],[imp*0.7,0.6,0.15,1.9,0.15,-0.02,0.6,1.7,0.05],[imp,1.5,0.10,0.15,-0.25,0.10,0.6,1.7,0.30],[Math.min(0.95,imp+0.15),1.45,0.10,0.2,-0.2,0.08,0.6,1.7,0.30],[1,0.1,0.15,0.6,0,0,0.5,1.5,0]],
        estocada:[[0,0.4,0.12,0.9,0,0,0.5,0.9,0],[imp*0.75,0.45,0.12,1.7,0.20,-0.03,0.9,1.4,0.1],[imp,1.35,0.08,0.20,-0.20,0.16,1.35,0.30,0.45],[Math.min(0.95,imp+0.2),1.3,0.08,0.25,-0.18,0.14,1.3,0.35,0.45],[1,0.4,0.12,0.9,0,0,0.5,0.9,0]],
        disparo:[[0,0.8,0.12,1.0,0.4,0,1.45,0.12,0],[imp*0.8,1.35,0.12,1.9,0.5,0,1.5,0.10,0.05],[imp,1.4,0.12,0.9,0.5,0,1.5,0.10,0.05],[Math.min(0.97,imp+0.12),1.3,0.12,1.0,0.45,0,1.5,0.10,0.05],[1,0.8,0.12,1.0,0.4,0,1.45,0.12,0]]
      };
      const v=kf(u,TAB[an]||TAB.golpe);
      brazD=v[0]; abreD=v[1]; codoD=v[2]; giroT=v[3]; inclina=v[4]; brazI=v[5]; codoI=v[6]; abreI=0.12;
      piernas(0,0,0);
      pierI=0.35*v[7]*(an==='disparo'?0:1); pierD=-0.18*v[7]; rodI=0.18*v[7]+0.05; rodD=0.30*v[7]+0.05;
      giroC=-giroT*0.5;
    } else if(AC==='golpeado'){
      const e=Math.sin(Math.PI*Math.pow(clamp01(u),0.65));
      inclina=-0.34*e; giroC=0.25*e; giroT=0.18*e; piernas(0.25,0.55,e*0.8);
      brazos(-0.7,-0.5,0.55,0.45,0.9,0.7,e);
    } else if(AC==='caer'||AC==='tendido'||AC==='muerto'||AC==='levantarse'){
      let ph, flail=0, sup=0;                                  // ph: cuánto se ha caído (0 de pie … 1 tendido); sup: sentarse a medias al levantarse
      if(AC==='caer'){ ph=Math.pow(clamp01(u),1.7); flail=Math.sin(Math.PI*clamp01(u)); const rebote=u>0.85?Math.sin((u-0.85)/0.15*Math.PI)*0.05:0; ph=Math.min(1,ph)-rebote; }
      else if(AC==='levantarse'){ ph=1-ease(u); sup=Math.sin(Math.PI*clamp01(u)); }
      else ph=1;
      FI=ph*Math.PI/2*0.98; FL=0.075*K*Math.sin(Math.min(1,ph)*Math.PI/2);
      /* en el aire: brazos al aire y rodillas flojas; tendido: miembros sueltos; al levantarse: se apoya y encoge las piernas */
      const flo=AC==='muerto'?0.5:AC==='tendido'?0.35:0;
      piernas(0.18+0.65*sup+0.20*flail,0.35+1.2*sup+0.5*flail,1);
      brazos(-0.5*flail-0.1*sup,-0.55*flail-0.1*sup,0.6*flail+flo*0.9+0.5*sup,0.65*flail+flo*0.95+0.5*sup,0.7*flail+0.2+0.8*sup,0.8*flail+0.25+0.8*sup,1);
      inclina=0.45*sup-0.1*flail; giroC=AC==='muerto'?0.55:0.2*flail;
      giroT=AC==='muerto'?0.12:0;
    } else if(AC==='agacharse'||AC==='agachado'||AC==='alzarse'||AC==='recoger'){
      let d=AC==='agachado'?1:AC==='agacharse'?ease(u):AC==='alzarse'?1-ease(u):1-Math.pow(Math.abs(2*clamp01(u)-1),3);
      piernas(1.0,2.0,d); inclina=lerp(inclina,0.55*d+(AC==='recoger'?0.10:0),1);
      if(AC==='recoger'){ const baja=clamp01(1-Math.abs(2*u-1)*1.4), alza=ease((u-0.5)*2);
        brazos(0.5,1.3*baja+0.2*alza,0.15,0.10,1.0,0.2+1.2*alza,Math.max(baja,alza));
      } else brazos(0.5,0.5,0.15,0.15,1.2,1.2,d);
    } else if(AC==='sentarse'||AC==='sentado'||AC==='ponerseDePie'){
      const d=AC==='sentado'?1:AC==='sentarse'?ease(u):1-ease(u);
      piernas(1.5,2.7,d); inclina=0.05*d+(AC==='ponerseDePie'?0.35*Math.sin(Math.PI*clamp01(u)):0);
      brazos(0.9,0.9,0.12,0.12,0.5,0.5,d);
    }
  }
  return {t,mov,sem,th,corre,quieto,resp,peso,mira,meceX,meceZ,sn,cs,pierI,pierD,rodI,rodD,brazI,brazD,abre,codo,giroT,giroC,inclina,desplaza,lag,sacude,abreI,abreD,codoI,codoD};
}

/* Arma los volúmenes del cuerpo c en la pose pedida.
   m: {t (s), mov (0 reposo … 1 andando), ciclo (zancadas enteras), sem (fase propia)} */
const ESCLERA=[206,196,182], BLANCO=[220,216,206], RIBETE=[186,148,96], SANDALIA=[92,62,40], SANDALIA2=[128,92,58], LABIO=[150,84,70], CEJA_K=0.9;
function armar(c,m){
  NL=0;
  const A=EDADES[c.edad], cm=COMPLEXIONES[c.complexion], mujer=c.sexo==='mujer';
  const sh=A.hombro*(mujer?0.95:1.07)*cm, hp=A.cadera*(mujer?1.05:0.96)*cm, gr=cm;      // medios anchos
  const pierna=1-A.cab-A.cuello-A.tronco, yAnk=0.035;
  const yHip0=pierna, yHom0=pierna+A.tronco, yCue0=yHom0+A.cuello*0.5, yCab0=yHom0+A.cuello+A.cab/2;
  const L1=(yHip0-yAnk)/2, L2=L1, brazoA=A.tronco*0.56, brazoB=A.tronco*0.52;
  const pielC=mezcla(PIEL_A,PIEL_B,c.tono), peloC=mezcla(PELO_A,PELO_B,c.pelo);
  const pielClara=mezcla(pielC,[255,205,170],0.14), pielRoja=mezcla(pielC,[170,70,52],0.30);
  const pBase=prenda(c.puesto.base), pTorso=c.puesto.torso?prenda(c.puesto.torso):null, pCasco=c.puesto.casco?prenda(c.puesto.casco):null;
  const tunC=pTorso&&pTorso.color?pTorso.color:(pBase?pBase.color:TUNICA);
  const P0=posar(m);
  let {t,mov,sem,th,corre,quieto,resp,peso,mira,meceX,meceZ,sn,cs,pierI,pierD,rodI,rodD,brazI,brazD,abre,codo,giroT,giroC,inclina,desplaza,lag,sacude,abreI,abreD,codoI,codoD}=P0;
  const rayasPelo={ray:520/K,amp:0.13,spec:0.32,dureza:16};
  const pliegues={ray:115/K,amp:0.10}, pliegues2={ray:150/K,amp:0.08,fase:1.3};
  const pielSpec={spec:0.05,dureza:12};


  /* ── los pies tocan el suelo: el cuerpo baja lo que haga falta ── */
  const ankY=(a,k)=>yHip0-L1*Math.cos(a)-L2*Math.cos(a-k);
  const baja=-(Math.min(ankY(pierI,rodI),ankY(pierD,rodD))-yAnk);
  const respira=resp*0.0035*quieto+Math.abs(sn)*0.004*mov;
  const hipPsi=-giroT*0.7;

  /* un punto del tronco (y>yHip): gira con el torso, se inclina y se desplaza */
  const tp=(x,y,z,o)=>{
    const dy=y-yHip0;
    const xx=rotX(x,z,giroT), zz=rotZ(x,z,giroT);
    o[0]=xx+desplaza*(1-dy*0.4)-peso*0.004*quieto*dy;
    o[1]=y+baja+(dy>0?respira*dy:0);
    o[2]=zz+inclina*dy;
  };
  const P=[0,0,0], Q2=[0,0,0], R2=[0,0,0];
  const ANC={pie:{}};      // puntos de anclaje del esqueleto: lo que se pone encima los lee (src/juego/equipo.js)
  const hipPt=(x,y,z,o)=>{ o[0]=rotX(x,z,hipPsi)+desplaza; o[1]=y+baja; o[2]=rotZ(x,z,hipPsi); };

  /* ── piernas: muslo bajo la túnica; pantorrilla, tobillo, pie con sandalia ── */
  for(const lado of [1,-1]){
    const a=lado>0?pierI:pierD, k=lado>0?rodI:rodD;
    hipPt(lado*hp*0.62,yHip0,0,P);
    const kx=P[0], ky=P[1]-L1*Math.cos(a), kz=P[2]+L1*Math.sin(a);
    const ax=kx, ay=ky-L2*Math.cos(a-k), az=kz+L2*Math.sin(a-k);
    const mx=kx+(ax-kx)*0.38, my=ky+(ay-ky)*0.38, mz=kz+(az-kz)*0.38;
    S(P[0],P[1],P[2],kx,ky,kz,0.050*gr,pielC,0,0.4);
    E(kx,ky,kz+0.005,0.036*gr,0.034,0.034,0,pielC,0.001);                        // rodilla
    S(kx,ky-0.01,kz,mx,my,mz,0.041*gr,pielC,0,0.35);                              // pantorrilla
    S(mx,my,mz,ax,ay,az,0.028*gr,pielC,0,0.35);                                   // caña
    E(ax,ay,az,0.026*gr,0.026,0.026,0,pielC,0);                                   // tobillo
    ANC.pie[lado>0?'i':'d']={ax:ax,ay:ay,az:az,kx:kx,ky:ky,kz:kz,cx:P[0],cy:P[1],cz:P[2]};
    const pie=(dx,dy,dz,o)=>{ o[0]=ax+rotX(dx,dz,hipPsi); o[1]=ay+dy; o[2]=az+rotZ(dx,dz,hipPsi); };
    pie(0,-0.021,0.040,R2); E(R2[0],R2[1],R2[2],0.036*gr,0.009,0.074,hipPsi,SANDALIA,0);       // suela
    pie(0,-0.007,0.034,R2); E(R2[0],R2[1],R2[2],0.030*gr,0.019,0.060,hipPsi,pielC,0.001);      // empeine
    pie(0,-0.013,0.090,R2); E(R2[0],R2[1],R2[2],0.027*gr,0.012,0.024,hipPsi,pielClara,0.001);  // dedos
    pie(0,-0.002,0.028,R2); E(R2[0],R2[1],R2[2],0.033*gr,0.007,0.013,hipPsi,SANDALIA2,0.002);  // correa
    pie(0,-0.004,-0.012,R2); E(R2[0],R2[1],R2[2],0.030*gr,0.010,0.010,hipPsi,SANDALIA2,0.002); // talón
  }

  /* ── la túnica: pecho, hombros, cuello con ribete, cordón con nudo, faldón con pliegues y mangas ── */
  const zP=(mujer?0.050:0.056)*gr+0.010;
  tp(0,(yHip0+yHom0)/2+0.01,0,P);
  E(P[0],P[1],P[2],sh*0.90+0.012,A.tronco*0.54,zP,giroT,tunC,0,pliegues);
  tp(0,yHom0-0.012,0,P);
  E(P[0],P[1],P[2],sh*0.98,0.030,zP*0.90,giroT,tunC,0);                         // hombros
  /* escote en V con ribete, adelante, y cuello alto atrás */
  tp(-0.040*gr,yHom0-0.006,zP*0.72,P); tp(0,yHom0-0.082,zP*0.97,Q2); tp(0.040*gr,yHom0-0.006,zP*0.72,R2);
  S(P[0],P[1],P[2],Q2[0],Q2[1],Q2[2],0.0085,RIBETE,0.004,0.5);
  S(R2[0],R2[1],R2[2],Q2[0],Q2[1],Q2[2],0.0085,RIBETE,0.004,0.5);
  tp(0,yHom0+0.002,-zP*0.55,P); E(P[0],P[1],P[2],0.044*gr,0.010,0.016,giroT,RIBETE,0.004);
  const yCint=yHip0+A.tronco*0.18;
  tp(0,yCint,0,P);
  E(P[0],P[1],P[2],hp*1.02+0.015,0.011,zP*0.92+0.003,giroT,CORDON,0.002);       // cordón
  const yDob=yHip0*0.5+0.03;                                                     // el borde llega a la rodilla
  const vuelos=[[yHip0-0.01,0.98,0.00],[yHip0-0.075,1.04,0.30],[(yHip0+yDob)/2,1.12,0.62],[yDob+0.015,1.24,1.00]];
  let k4=0;
  for(const [vy,anchoK,cola] of vuelos){
    hipPt(0,vy,0,P);
    const bx=P[0]+(lag*0.022+meceX*0.006*quieto)*cola*cola, bz=P[2]+(meceZ*0.012*quieto-mov*0.012*Math.abs(sn))*cola*cola;
    const ult=++k4===vuelos.length;
    E(bx,P[1],bz,hp*anchoK+0.016,0.062+cola*0.012,(mujer?0.058:0.052)*anchoK*gr+0.016,hipPsi,tunC,cola*0.001,
      ult?{c2:RIBETE,lo:-0.62,ray:pliegues.ray,amp:pliegues.amp}:pliegues2);                                            // el borde de abajo lleva ribete
  }
  /* pliegues: cinco por delante y cinco por detrás, de la cintura al borde */
  for(const cara of [1,-1]) for(const f of [-0.8,-0.4,0,0.4,0.8]){
    const wob=cara*0.5+f; hipPt(f*hp*0.85,yHip0-0.04,cara*(mujer?0.058:0.052)*gr,P);
    hipPt(f*hp*1.22,yDob+0.03,cara*(mujer?0.070:0.064)*gr,Q2);
    const cola=1, dx=(lag*0.022+meceX*0.006*quieto)*cola, dz=(meceZ*0.012*quieto-mov*0.012*Math.abs(sn))*cola;
    S(P[0],P[1],P[2],Q2[0]+dx,Q2[1],Q2[2]+dz,0.007,tunC,0.003,0.2);
  }
  /* el nudo del cordón, a un lado, con dos cabos que cuelgan y se mecen */
  tp(0.050*gr,yCint-0.004,zP*0.95+0.004,P);
  E(P[0],P[1],P[2],0.014,0.014,0.012,0,CORDON,0.004);
  S(P[0],P[1],P[2],P[0]+0.006+lag*0.016,P[1]-0.115,P[2]+0.022+sacude,0.0055,CORDON,0.004,0.6);
  S(P[0],P[1],P[2],P[0]-0.008+lag*0.012,P[1]-0.085,P[2]+0.018+sacude,0.0055,CORDON,0.004,0.6);

  /* ── brazos: manga con puño de ribete, antebrazo, mano con dedos y pulgar ── */
  for(const lado of [1,-1]){
    const b=lado>0?brazI:brazD, abre=lado>0?abreI:abreD, codo=lado>0?codoI:codoD;
    tp(lado*(sh+0.004),yHom0-0.022,0,P);
    E(P[0],P[1],P[2],0.044*gr,0.044,0.044,0,tunC,0.002);                          // hombro
    const ex=P[0]+lado*Math.sin(abre)*brazoA, ey=P[1]-Math.cos(b)*Math.cos(abre)*brazoA, ez=P[2]+Math.sin(b)*Math.cos(abre)*brazoA;
    const f=b+codo, wx=ex+lado*Math.sin(abre)*0.5*brazoB, wy=ey-Math.cos(f)*brazoB, wz=ez+Math.sin(f)*brazoB;
    S(P[0],P[1],P[2],ex,ey,ez,0.040*gr+0.008,tunC,0.002,0.45,pliegues2);                      // manga
    const px=P[0]+(ex-P[0])*0.86, py=P[1]+(ey-P[1])*0.86, pz=P[2]+(ez-P[2])*0.86;
    S(px,py,pz,ex,ey,ez,0.040*gr+0.011,RIBETE,0.003,0.2);                           // puño
    const mx=ex+(wx-ex)*0.45, my=ey+(wy-ey)*0.45, mz=ez+(wz-ez)*0.45;
    S(ex,ey,ez,mx,my,mz,0.032*gr,pielC,0,0.4);
    S(mx,my,mz,wx,wy,wz,0.024*gr,pielC,0,0.4);
    /* mano: palma, cuatro dedos juntos algo curvados, pulgar al frente */
    let dx=wx-ex, dy=wy-ey, dz=wz-ez; const dl=Math.hypot(dx,dy,dz)||1; dx/=dl; dy/=dl; dz/=dl;
    ANC[lado>0?'manoI':'manoD']={x:wx,y:wy,z:wz,dx:dx,dy:dy,dz:dz,ex:ex,ey:ey,ez:ez,sx:P[0]};
    const hp1=(d,ox,oy,oz,o)=>{ o[0]=wx+dx*d+ox; o[1]=wy+dy*d+oy; o[2]=wz+dz*d+oz; };
    hp1(0,0,0,0,P); hp1(0.050,0,0,0,Q2);
    S(P[0],P[1],P[2],Q2[0],Q2[1],Q2[2],0.021*gr,pielC,0.001,0.5);                    // palma
    hp1(0.052,0,0,0,P); hp1(0.100,-lado*0.007,0,0.014,Q2);
    S(P[0],P[1],P[2],Q2[0],Q2[1],Q2[2],0.015*gr,pielC,0.001,0.4);                    // dedos
    hp1(0.014,-lado*0.010,0,0.014,P); hp1(0.056,-lado*0.014,0,0.026,Q2);
    S(P[0],P[1],P[2],Q2[0],Q2[1],Q2[2],0.0095*gr,pielClara,0.002,0.4);               // pulgar
  }

  /* ── cuello y cabeza: cráneo, mandíbula, orejas, nariz, cejas, ojos rasgados, boca ── */
  tp(0,yCue0,0,P); E(P[0],P[1],P[2],0.032*gr,A.cuello*0.9+0.016,0.031*gr,giroT,pielC,0);
  tp(0,yCab0,0,Q2);
  const hx=Q2[0], hy=Q2[1], hz=Q2[2], psi=giroT+giroC;
  const rx=A.cab*0.50, ry=A.cab*0.57, rz=A.cab*0.52;
  E(hx,hy+ry*0.10,hz,rx,ry*0.92,rz,psi,pielC,0,pielSpec);                                  // cráneo
  const hpt=(dx,dy,dz,o)=>{ o[0]=hx+rotX(dx,dz,psi); o[1]=hy+dy; o[2]=hz+rotZ(dx,dz,psi); };
  ANC.cabeza={x:hx,y:hy,z:hz,psi:psi,rx:rx,ry:ry,rz:rz};
  hpt(0,-ry*0.36,rz*0.10,P); E(P[0],P[1],P[2],rx*0.80,ry*0.62,rz*0.82,psi,pielC,0,pielSpec);   // mandíbula y mentón
  const surf=(dx,dy)=>rz*Math.sqrt(Math.max(0.0,1-(dx*dx)/(rx*rx)-(dy*dy)/(ry*ry)));
  for(const lado of [1,-1]){
    hpt(lado*rx*0.98,-ry*0.05,-rz*0.05,P); E(P[0],P[1],P[2],0.011,0.026,0.015,psi,pielC,0.001);          // oreja
    hpt(lado*rx*0.46,ry*0.04,surf(rx*0.46,ry*0.04)*0.99,P);
    E(P[0],P[1],P[2],rx*0.20,ry*0.080,rz*0.10,psi+lado*0.10,ESCLERA,0.004);                                // esclera
    hpt(lado*rx*0.46,ry*0.04,surf(rx*0.46,ry*0.04)*1.00,P);
    E(P[0],P[1],P[2],rx*0.095,ry*0.078,rz*0.10,psi+lado*0.10,OJO,0.009);                                  // iris
    hpt(lado*rx*0.49,ry*0.065,surf(rx*0.49,ry*0.065)*1.01,P);
    E(P[0],P[1],P[2],rx*0.028,ry*0.022,rz*0.03,psi,BLANCO,0.013);                                           // brillo
    hpt(lado*rx*0.46,ry*0.115,surf(rx*0.46,ry*0.115)*1.00,P);
    E(P[0],P[1],P[2],rx*0.23,ry*0.020,rz*0.07,psi+lado*0.12,mezcla(pielC,OJO,0.55),0.011);                // párpado y pestañas
    hpt(lado*rx*0.50,-ry*0.20,surf(rx*0.50,-ry*0.20)*0.98,P);
    E(P[0],P[1],P[2],rx*0.20,ry*0.12,rz*0.07,psi,mezcla(pielC,[190,84,64],0.26),0.003);                    // mejilla
    hpt(lado*rx*0.46,ry*0.27,surf(rx*0.46,ry*0.27)*0.99,P);
    E(P[0],P[1],P[2],rx*0.25,ry*0.042,rz*0.07,psi+lado*0.16,peloC,0.006);                                  // ceja
    hpt(lado*rx*0.075,-ry*0.285,surf(rx*0.075,-ry*0.285)*1.03,P);
    E(P[0],P[1],P[2],rx*0.034,ry*0.026,rz*0.04,psi,mezcla(pielC,OJO,0.5),0.008);                           // ventana de la nariz
  }
  hpt(0,-ry*0.18,surf(0,-ry*0.18)*1.02,P); E(P[0],P[1],P[2],rx*0.12,ry*0.15,rz*0.14,psi,pielClara,0.005,pielSpec);   // nariz
  hpt(0,-ry*0.455,surf(0,-ry*0.455)*0.99,P); E(P[0],P[1],P[2],rx*0.19,ry*0.022,rz*0.08,psi,mezcla(LABIO,OJO,0.25),0.006);  // labio de arriba
  hpt(0,-ry*0.515,surf(0,-ry*0.515)*0.98,P); E(P[0],P[1],P[2],rx*0.16,ry*0.030,rz*0.08,psi,LABIO,0.006,{spec:0.18,dureza:10}); // labio de abajo
  /* el pelo: liso, entre negro y castaño muy oscuro; tapa la coronilla y deja la cara libre */
  const sinPelo=!!(pCasco&&pCasco.cubrePelo);
  if(!sinPelo){
  const ancla=(dy,dz,o)=>hpt(0,dy,dz,o);
  hpt(0,ry*0.30,-rz*0.22,P);
  E(P[0],P[1],P[2],rx*1.07,ry*0.80,rz*1.18,psi,peloC,0.001,rayasPelo);
  const flequillo=c.peinado!=='coleta';
  if(flequillo){ hpt(0,ry*0.58,rz*0.55,P); E(P[0],P[1],P[2],rx*0.90,ry*0.20,rz*0.42,psi,peloC,0.002,rayasPelo); }
  if(c.peinado==='corto'){
    hpt(0,-ry*0.12,-rz*0.55,P); E(P[0],P[1],P[2],rx*0.95,ry*0.62,rz*0.62,psi,peloC,0.003,rayasPelo);
    for(const lado of [1,-1]){ hpt(lado*rx*0.90,ry*0.28,rz*0.10,P); E(P[0],P[1],P[2],rx*0.16,ry*0.38,rz*0.40,psi,peloC,0.004); }
  } else if(c.peinado==='largo'){
    ancla(-ry*0.55,-rz*0.55,P);
    E(P[0]+lag*0.028,P[1]-A.cab*0.28,P[2]+sacude,rx*0.98,ry*1.95,rz*0.52,psi,peloC,0.003,rayasPelo);
    for(const lado of [1,-1]){   // mechones laterales que enmarcan la cara y caen sobre el pecho
      hpt(lado*rx*0.93,ry*0.34,rz*0.18,P); hpt(lado*rx*0.86,-ry*1.30,rz*0.12,Q2);
      S(P[0],P[1],P[2],Q2[0]+lag*0.012,Q2[1],Q2[2]+sacude*0.5,rx*0.20,peloC,0.004,0.5,rayasPelo);
    }
    ancla(-ry*1.75,-rz*0.55,P);   // puntas: tres mechones que se retrasan distinto
    for(let i=-1;i<=1;i++) S(P[0]+i*rx*0.45,P[1]+ry*0.5,P[2],P[0]+i*rx*0.45+lag*(0.036+i*0.008),P[1]-ry*0.9,P[2]+sacude*(1+i*0.3),rx*0.26,peloC,0.003,0.5,rayasPelo);
  } else if(c.peinado==='coleta'){
    ancla(ry*0.05,-rz*0.95,P); const ox=P[0], oy=P[1], oz=P[2];
    E(ox,oy,oz-0.004,rx*0.36,ry*0.32,rz*0.30,psi,peloC,0.004);
    E(ox,oy-ry*0.18,oz-0.004,rx*0.30,ry*0.07,rz*0.28,psi,RIBETE,0.006);                                       // la liga
    S(ox,oy-ry*0.2,oz,ox+lag*0.060,oy-A.cab*1.15,oz-0.030+sacude,rx*0.32,peloC,0.003,0.5,rayasPelo);
    S(ox+0.008,oy-ry*0.2,oz,ox+0.008+lag*0.075,oy-A.cab*1.00,oz-0.024+sacude*1.2,rx*0.20,peloC,0.003,0.5,rayasPelo);
    for(const lado of [1,-1]){ hpt(lado*rx*0.92,ry*0.22,rz*0.10,P); E(P[0],P[1],P[2],rx*0.14,ry*0.36,rz*0.38,psi,peloC,0.004); }
  } else {   // trenza: cinco tramos que se retrasan uno tras otro, con liga al final
    ancla(-ry*0.20,-rz*0.88,P); let ox=P[0], oy=P[1], oz=P[2];
    for(let i=0;i<5;i++){
      const nx=ox+lag*0.016*(i+1)*0.8, ny=oy-A.cab*0.24, nz=oz-0.006*(i+1)+meceZ*0.006*quieto-mov*0.006*Math.abs(sn);
      S(ox,oy,oz,nx,ny,nz,rx*0.27-i*rx*0.020,peloC,0.003,0.7,{ray:900/K,amp:0.18}); ox=nx; oy=ny; oz=nz;
    }
    E(ox,oy-0.004,oz,rx*0.20,0.010,rx*0.20,0,RIBETE,0.006);
    for(const lado of [1,-1]){ hpt(lado*rx*0.92,ry*0.22,rz*0.10,P); E(P[0],P[1],P[2],rx*0.14,ry*0.36,rz*0.38,psi,peloC,0.004); }
  }
  }
  /* ── lo equipado: cada prenda se arma sobre los anclajes del esqueleto y se mueve con él ── */
  if(NV.equipo){
    tp(0,yHip0+A.tronco*0.5,0,P); ANC.torso={x:P[0],y:P[1],z:P[2],ancho:sh,fondo:zP,giro:giroT};
    tp(0,yCint,0,P); ANC.cintura={x:P[0],y:P[1],z:P[2],ancho:hp,fondo:zP*0.92,giro:giroT};
    tp(0,yHom0-0.05,-zP*0.9,P); ANC.espalda={x:P[0],y:P[1],z:P[2],giro:giroT};
    tp(0,yHom0-0.01,0,P); ANC.hombros={x:P[0],y:P[1],z:P[2],ancho:sh};
    NV.equipo.construir(c,{E:E,S:S,K:K,mezcla:mezcla,ANC:ANC,tp:tp,hpt:hpt,rotX:rotX,rotZ:rotZ,A:A,sh:sh,hp:hp,gr:gr,zP:zP,mujer:mujer,
      yHip0:yHip0,yHom0:yHom0,yCint:yCint,yDob:yDob,lag:lag,sacude:sacude,meceX:meceX,quieto:quieto,mov:mov,giroT:giroT,hipPsi:hipPsi,psi:psi,
      pielC:pielC,peloC:peloC,tunC:tunC,acc:m.acc||null,t:t});
  }
}

/* ───────── de volúmenes a celdas ───────── */

/* azar estable: la misma celda, relativa a los pies, da siempre el mismo número entre 0 y 1 (los trazos no parpadean) */
function azar(a,b,sal){ let h=Math.imul(a+1013,73856093)^Math.imul(b+977,19349663)^Math.imul(sal,83492791); h^=h>>>13; h=Math.imul(h,1274126177); h^=h>>>16; return (h>>>0)/4294967296; }
const KC=0.82;
const B={W:0,H:0,zb:null,cb:null,ib:null,nb:null,cL:null,cN:null,cI:null,cC:null,g:null,col:null,borde:null,tam:''};
/* La luz: una llave cálida del este y de arriba, un ambiente frío que viene del cielo y un contraluz que recorta la
   silueta. Los colores del cuerpo se miden contra eso, no contra un gris plano. */
const CALIDA=[1.06,0.95,0.78], FRIA=[0.70,0.88,1.06];
const MEDIO=(()=>{ const x=LUZ[0],y=LUZ[1],z=LUZ[2]+1,n=Math.hypot(x,y,z); return [x/n,y/n,z/n]; })();

/* El cuerpo c visto en la pose m, a CPM columnas y HPM filas por metro.
   Devuelve {cols,filas,cc,filaPie,g,col,borde}: cc es la columna del centro y
   filaPie la fila de los pies, para que el que dibuja los ponga donde toca.
   Cuanto más cerca (más filas), más muestras por celda y más sombras de contacto. */
function celdas(c,m,CPM,HPM,ang){
  K=c.alto; CF=Math.cos(ang); SF=Math.sin(ang);
  armar(c,m);
  const ancho=(m.acc&&(m.acc.accion==='caer'||m.acc.accion==='tendido'||m.acc.accion==='muerto'||m.acc.accion==='levantarse'))?1.0:0.34;   // tendido ocupa más a lo ancho (cae de espaldas: se extiende casi su altura hacia un lado)
  const medio=Math.max(2,Math.ceil(ancho*K*CPM)), cols=medio*2+1, cc=medio;
  const arriba=Math.max(4,Math.ceil(1.12*K*HPM)+1), abajo=2, filas=arriba+abajo;
  const SS=filas>=30?4:3, SSX=SS, SSY=SS;
  const tam=cols+'x'+filas+'x'+SS;
  if(B.tam!==tam){
    B.tam=tam; B.W=cols; B.H=filas;
    B.zb=new Float32Array(cols*SSX*filas*SSY); B.cb=new Float32Array(cols*SSX*filas*SSY*3);
    B.ib=new Uint8Array(cols*SSX*filas*SSY); B.nb=new Int8Array(cols*SSX*filas*SSY*3);
    B.cL=new Float32Array(cols*filas); B.cN=new Float32Array(cols*filas*3); B.cI=new Uint8Array(cols*filas); B.cC=new Float32Array(cols*filas);
    B.g=new Uint16Array(cols*filas); B.col=new Int32Array(cols*filas); B.borde=new Uint8Array(cols*filas);
  }
  const zb=B.zb, cb=B.cb, SW=cols*SSX, SH=filas*SSY;
  zb.fill(-1e9);
  const KY=HPM/CT;                                // filas por metro de "arriba" en cámara
  for(let i=0;i<NL;i++){
    const v=pool[i], rm=v.rm;
    let u0=Math.floor(((v.cx-rm)*CPM+cc+0.5)*SSX-0.5), u1=Math.ceil(((v.cx+rm)*CPM+cc+0.5)*SSX-0.5);
    let v0=Math.floor((arriba-(v.cy+rm)*KY)*SSY-0.5),  v1=Math.ceil((arriba-(v.cy-rm)*KY)*SSY-0.5);
    if(u0<0) u0=0; if(v0<0) v0=0; if(u1>SW-1) u1=SW-1; if(v1>SH-1) v1=SH-1;
    const a=v.qzz;
    for(let vv=v0;vv<=v1;vv++){
      const sy=(arriba-(vv+0.5)/SSY)/KY, dy=sy-v.cy;
      for(let uu=u0;uu<=u1;uu++){
        const sx=((uu+0.5)/SSX-0.5-cc)/CPM, dx=sx-v.cx;
        const b=v.qxz*dx+v.qyz*dy, cq=v.qxx*dx*dx+2*v.qxy*dx*dy+v.qyy*dy*dy-1, disc=b*b-a*cq;
        if(disc<0) continue;
        const w=(-b+Math.sqrt(disc))/a, z=v.cz+w+v.sesgo, idx=vv*SW+uu;
        if(z<=zb[idx]) continue;
        zb[idx]=z;
        const nx=v.qxx*dx+v.qxy*dy+v.qxz*w, ny=v.qxy*dx+v.qyy*dy+v.qyz*w, nz=v.qxz*dx+v.qyz*dy+v.qzz*w;
        const il=1/(Math.hypot(nx,ny,nz)||1), ux=nx*il, uy=ny*il, uz=nz*il;
        const lam=ux*LUZ[0]+uy*LUZ[1]+uz*LUZ[2], dif=lam>0?lam:0;
        const cielo=0.5+0.5*uy;                                              // lo que mira hacia arriba recibe más cielo
        const borde=Math.pow(1-(uz>0?uz:0),3)*Math.max(0,ux*0.80+uy*0.55);  // contraluz: sólo en el filo que mira a la luz
        let R=v.r, G=v.g, Bq=v.b;
        if(v.c2){ const q=dy/v.rm; if(q<v.lo||q>v.hi){ R=v.c2[0]; G=v.c2[1]; Bq=v.c2[2]; } }
        let amb=0.50+0.16*cielo, key=0.60;
        if(v.amp){ const f=1+v.amp*Math.sin(dx*v.ray+v.fase); amb*=f; key*=f; }
        let brillo=0;
        if(v.spec){ const hh=ux*MEDIO[0]+uy*MEDIO[1]+uz*MEDIO[2]; if(hh>0) brillo=v.spec*Math.pow(hh,v.dureza)*255; }
        const o=idx*3; B.ib[idx]=i+1; B.nb[o]=Math.round(ux*127); B.nb[o+1]=Math.round(uy*127); B.nb[o+2]=Math.round(uz*127);
        cb[o]=R*(amb*FRIA[0]+key*dif*CALIDA[0])+borde*22+brillo*0.6;
        cb[o+1]=G*(amb*FRIA[1]+key*dif*CALIDA[1])+borde*26+brillo*0.6;
        cb[o+2]=Bq*(amb*FRIA[2]+key*dif*CALIDA[2])+borde*34+brillo*0.6;
      }
    }
  }
  /* sombras de contacto: una muestra se oscurece si, cerca de ella, hay algo más adelante (bajo el mentón, el flequillo,
     el brazo contra el torso, los pliegues). Sólo de cerca, donde se ven. */
  if(filas>=18){
    const r1=Math.max(1,Math.round(0.011*K*CPM*SSX)), r2=Math.max(r1+1,Math.round(0.030*K*CPM*SSX));
    const umb=0.004*K, tope=0.060*K;
    for(let vv=0;vv<SH;vv++) for(let uu=0;uu<SW;uu++){
      const idx=vv*SW+uu, z=zb[idx];
      if(z<-1e8) continue;
      let oc=0;
      for(let k=0;k<2;k++){
        const r=k?r2:r1, pe=k?0.35:0.65;
        for(let d=0;d<8;d++){
          const du=(d===0||d===4||d===5)?r:(d===1||d===6||d===7)?-r:0, dv=(d===2||d===4||d===6)?r:(d===3||d===5||d===7)?-r:0;
          const U=uu+du, V=vv+dv;
          if(U<0||V<0||U>=SW||V>=SH) continue;
          const zn=zb[V*SW+U]-z;
          if(zn>umb) oc+=pe*(zn>tope?1:zn/tope);
        }
      }
      const f=1-Math.min(0.40,oc*0.045), o=idx*3;
      cb[o]*=f; cb[o+1]*=f; cb[o+2]*=f;
    }
  }
  /* cada celda: lo que cubren sus muestras, el color de las que tocó, hacia dónde mira su superficie y de qué volumen es */
  const g=B.g, col=B.col, borde=B.borde, tot=SSX*SSY, cL=B.cL, cN=B.cN, cI=B.cI, cC=B.cC;
  for(let r=0;r<filas;r++) for(let q=0;q<cols;q++){
    let n=0, sr=0, sg=0, sb=0, mx=0, my=0, mz=0, zmax=-1e9, id=0;
    for(let b=0;b<SSY;b++){
      const base=((r*SSY+b)*SW+q*SSX);
      for(let a=0;a<SSX;a++){
        const idx=base+a;
        if(zb[idx]>-1e8){
          n++; sr+=cb[idx*3]; sg+=cb[idx*3+1]; sb+=cb[idx*3+2];
          mx+=B.nb[idx*3]; my+=B.nb[idx*3+1]; mz+=B.nb[idx*3+2];
          if(zb[idx]>zmax){ zmax=zb[idx]; id=B.ib[idx]; }
        }
      }
    }
    const i=r*cols+q, cov=n/tot;
    if(cov*255<58){ g[i]=0; col[i]=0; cC[i]=0; continue; }
    /* igual que sprites.js: el color es el de lo que se tocó, atenuado por la cobertura */
    /* el pack del arquero vive en brillos medios (letra típica 'l i t ;', brillo ~0,3) y reserva `f L C 0 G` para las luces:
       bajo todo a esa escala y aplano el color en escalones (zonas planas, como su paleta de 255 colores). */
    const fa=(0.80+0.20*cov)*KC, Q=18, R=Math.min(255,Math.round(sr/n*fa/Q)*Q), G=Math.min(255,Math.round(sg/n*fa/Q)*Q), Bl=Math.min(255,Math.round(sb/n*fa/Q)*Q);
    col[i]=(Math.round(R)<<16)|(Math.round(G)<<8)|Math.round(Bl);
    cL[i]=(R*0.3+G*0.59+Bl*0.11)/255*(0.55+0.45*cov);
    const m=Math.hypot(mx,my,mz)/(127*n)||0;         // 1 = superficie lisa; menos = curva o quebrada
    cN[i*3]=mx/(127*n); cN[i*3+1]=my/(127*n); cN[i*3+2]=mz/(127*n); cI[i]=id; cC[i]=cov+(1-m)*0.001;
  }
  /* la letra: casi la mitad de las celdas son trazos que siguen la forma; el resto, la letra de su brillo */
  const pxX=CPM*7, pxY=KY*14;                       // píxeles por metro de ancho y de alto: la celda es el doble de alta
  for(let r=0;r<filas;r++) for(let q=0;q<cols;q++){
    const i=r*cols+q;
    if(!cC[i]){ g[i]=0; continue; }
    const cov=Math.min(1,cC[i]), L=cL[i];
    let cont=0;
    for(let d=0;d<4;d++){
      const rr=r+(d===2?-1:d===3?1:0), qq=q+(d===0?-1:d===1?1:0);
      if(rr<0||qq<0||rr>=filas||qq>=cols||!cC[rr*cols+qq]) continue;
      const dl=Math.abs(cL[rr*cols+qq]-L); if(dl>cont) cont=dl;
    }
    /* El pintor de trazo: tres reglas, en este orden, y ninguna es azar.
       1. FILO: la celda toca el vacío o a otra parte de otro color → trazo a lo largo del borde (el contorno del artista).
       2. PLIEGUE: en tela, rayas periódicas a lo largo de la caída (`|l|i|tt|`); en pelo, mechones muy juntos.
       3. RELLENO: la letra de su brillo, con un poco de variedad entre vecinas de la rampa. */
    const v=pool[cI[i]-1];
    const lg=(vx,vy)=>{                              // trazo para un vector en PÍXELES (y hacia abajo)
      if(Math.hypot(vx,vy)<1e-6) return '|';
      let a=Math.atan2(-vy,vx)*180/Math.PI; a=((a%180)+180)%180;
      return (a<22.5||a>=157.5)?'-':a<67.5?'/':a<112.5?'|':'\\';
    };
    const mismo=(rr,qq)=>{                           // ¿la vecina es de lo mismo? (misma pieza o color parecido)
      if(rr<0||qq<0||rr>=filas||qq>=cols||!cC[rr*cols+qq]) return 0;
      const w=pool[cI[rr*cols+qq]-1];
      return (cI[rr*cols+qq]===cI[i]||Math.abs(w.r-v.r)+Math.abs(w.g-v.g)+Math.abs(w.b-v.b)<60)?1:0;
    };
    let gx=0, gy=0, borde1=0;
    for(let dr=-1;dr<=1;dr++) for(let dq=-1;dq<=1;dq++){
      if(!dr&&!dq) continue;
      const m=mismo(r+dr,q+dq), w=(dr&&dq)?1:2;
      gx+=dq*m*w; gy+=dr*m*w; if(!m&&(!dr||!dq)) borde1=1;
    }
    let gl=0;
    if(borde1&&azar(q-cc,r-arriba,1)<0.88){
      gl=lg(-gy/14,gx/7).charCodeAt(0);              // el borde: perpendicular al gradiente de "lo mismo"
    } else if(v.ray>0){
      const dxc=q+0.5-(cc+v.cx*CPM), dyc=r+0.5-(arriba-v.cy*KY);
      let ax=v.ax*CPM, ay=-v.ay*KY; const al=Math.hypot(ax,ay)||1; ax/=al; ay/=al;
      const peloK=v.ray*K>300;                       // mechones (≥300) o pliegues de tela
      const per=peloK?2.1:3.5, s0=-dxc*ay+dyc*ax, along=dxc*ax+dyc*ay;
      const ph=s0/per+(peloK?0:0.55*Math.sin(along*0.30+v.fase*4+(cI[i]*1.7)));
      const f=ph-Math.floor(ph);
      if(f<(peloK?0.55:0.30)) gl=lg(ax*7,ay*14).charCodeAt(0);
    }
    if(!gl){
      /* relleno: letra por brillo; la tela en sombra baja a `: ;` y la luz sube a `f L C 0` */
      let k=0, dm=9; for(let e=0;e<RAMPA_BRILLO.length;e++){ const dd=Math.abs(RAMPA_BRILLO[e][0]-L); if(dd<dm){ dm=dd; k=e; } }
      const h=azar(q-cc,r-arriba,2); k+=h<0.22?-1:h>0.78?1:0;
      k=Math.max(0,Math.min(RAMPA_BRILLO.length-1,k)); gl=RAMPA_BRILLO[k][1].charCodeAt(0);
    }
    g[i]=gl;
  }
  /* el contorno: celdas vacías que tocan una dibujada, para despegar la silueta */
  for(let r=0;r<filas;r++) for(let q=0;q<cols;q++){
    const i=r*cols+q;
    if(g[i]){ borde[i]=0; continue; }
    borde[i]=((q>0&&g[i-1])||(q<cols-1&&g[i+1])||(r>0&&g[i-cols])||(r<filas-1&&g[i+cols]))?1:0;
  }
  return {cols:cols,filas:filas,cc:cc,filaPie:arriba-1,g:g,col:col,borde:borde};
}

/* ───────── hacia dónde mira ───────── */

/* 0 = de frente a la cámara (sur); crece hacia el este. Ocho direcciones. */
const ANGULOS={sur:0, sureste:Math.PI/4, este:Math.PI/2, noreste:3*Math.PI/4, norte:Math.PI,
               noroeste:-3*Math.PI/4, oeste:-Math.PI/2, suroeste:-Math.PI/4};
const DIRECCIONES=Object.keys(ANGULOS);

/* ───────── dibujar un personaje con cuerpo ───────── */

const anim=new WeakMap();   // estado propio de cada personaje: giro, mezcla reposo/andar, fase
function estadoDe(p){
  let e=anim.get(p);
  if(!e){ e={ang:ANGULOS[p.mirando]!==undefined?ANGULOS[p.mirando]:0,mov:0,ult:0,sem:(hashNombre(p.nombre||'')%6283)/1000}; anim.set(p,e); }
  return e;
}

/* Dibuja al personaje p (con p.cuerpo) con los pies en (bc, br). Devuelve true. */
NV.dibujarCuerpo=function(p,andando,P,bc,br,luz){ /* andando se puede reemplazar si hay control */
  if(!NV.put||!NV.fondoArte||!NV.packc) return false;
  const e=estadoDe(p), ahora=Date.now()/1000;
  const dt=e.ult?limitar(ahora-e.ult,0,0.1):0; e.ult=ahora;
  /* gira por el camino corto y sin saltos: darse vuelta lleva una fracción de segundo */
  /* con un CONTROL (src/juego/control.js) el ángulo, la acción y la marcha las manda él: no se suaviza nada acá */
  const ctl=p.control&&NV.control?NV.control.pose(p.control,Date.now()):null;
  let acc=null, corre=0;
  if(ctl){
    e.ang=ctl.ang; andando=ctl.andando; corre=ctl.corre?1:0; acc=ctl;
  } else {
    const meta=ANGULOS[p.mirando]!==undefined?ANGULOS[p.mirando]:e.ang;
    let d=meta-e.ang; d=d-Math.PI*2*Math.round(d/(Math.PI*2));
    e.ang+=d*(1-Math.exp(-dt*14));
    corre=p.corriendo?1:0;
  }
  e.mov+=((andando?1:0)-e.mov)*(1-Math.exp(-dt*10));
  e.corre=(e.corre||0)+(corre-(e.corre||0))*(1-Math.exp(-dt*8));
  const rec=(p.andado||0)-(P?(P.L||1):1)+(P?P.tp*(P.L||1):0);          // metros caminados (el tramo actual cuenta según lo que mida)
  const ciclo=rec/((p.zancada||5.1)*(1+0.35*e.corre));
  const CPM=NV.CPM(), HPM=NV.HPM();
  const ES=escala;     // el cuerpo se dibuja ES veces más grande que el mundo: con 11 filas no cabe el detalle
  const cel=celdas(p.cuerpo,{t:ahora,mov:e.mov,ciclo:ciclo,sem:e.sem,corre:e.corre,acc:acc},CPM*ES,HPM*ES,e.ang);
  /* el empuje de un golpe corre al personaje un poco, sólo en pantalla: la posición verdadera la sigue dando el servidor */
  let ox=0, oy=0;
  if(ctl&&ctl.empuje&&(ctl.empuje.x||ctl.empuje.y)){ const rpm=(NV.medidas&&NV.medidas().RPM)||HPM/1.7; ox=Math.round(ctl.empuje.x*CPM); oy=Math.round(ctl.empuje.y*rpm); }
  const c0=bc+ox-cel.cc, r0=br+oy-cel.filaPie, L=luz;
  for(let r=0;r<cel.filas;r++) for(let c=0;c<cel.cols;c++){
    const i=r*cel.cols+c, g=cel.g[i];
    if(!g){
      /* contorno oscuro: separa la figura del pasto ruidoso (fondo propio, sin letra) */
      if(cel.borde[i]){ NV.fondoArte(c0+c,r0+r,NV.packc(5*L.r,7*L.g,6*L.b)); NV.put(c0+c,r0+r,32,0); }
      continue;
    }
    const v=cel.col[i];
    /* la regla del pack: letra = color*1,6+34, fondo = color*0,32, y luego la luz. La luz del personaje ya trae la ganancia
       de 1,34 que compensa el arte oscuro; este arte viene con sus colores neutros, así que se la quito. */
    const kr=L.r/1.34, kg=L.g/1.34, kb=L.b/1.34, R0=(v>>16)&255, G0=(v>>8)&255, B0=v&255;
    NV.fondoArte(c0+c,r0+r,NV.packc(R0*0.32*kr,G0*0.32*kg,B0*0.32*kb));
    NV.put(c0+c,r0+r,g,NV.packc(Math.min(255,R0*1.6+34)*kr,Math.min(255,G0*1.6+34)*kg,Math.min(255,B0*1.6+34)*kb));
  }
  return true;
};

/* ¿Los personajes sin arte reciben un cuerpo? Sólo con ?muneco en la dirección,
   mientras Marcos lo mira; sin eso el juego sale como siempre. */
let escala=3.8;
try{ const m=/[?&]escala=([0-9.]+)/.exec(location.search||''); if(m) escala=Math.min(4,Math.max(1,+m[1])); }catch(err){ /* sin navegador */ }
let activo=false;
/* En el navegador está encendido (rama personajes-motor, para que Marcos lo pruebe); ?sinmuneco lo apaga. En Node (pruebas)
   sigue apagado, así la huella dorada no se mueve. */
try{ activo=!/[?&]sinmuneco(=|&|$)/.test(location.search||''); }catch(err){ /* sin navegador (pruebas en Node) */ }

NV.cuerpo={posar,
  nuevo:nuevo, deNombre:deNombre, celdas:celdas, EDADES:EDADES, COMPLEXIONES:COMPLEXIONES,
  PEINADOS:PEINADOS, SEXOS:SEXOS, PRENDAS:PRENDAS, ANGULOS:ANGULOS, DIRECCIONES:DIRECCIONES,
  escala:()=>escala, ponerEscala:v=>{ escala=Math.min(4,Math.max(1,+v||1)); },
  activo:()=>activo, activar:v=>{ activo=v!==false; },
  /* altura posible, en metros, según edad (propuesta del documento; ajustable) */
  rangoAltura:edad=>EDADES[edad]?EDADES[edad].alto.slice():null,
  /* el cuerpo de un personaje, si lo tiene o si el motor está activo */
  de:p=>{
    if(p.cuerpo) return p.cuerpo;
    if(activo&&!p.arte){ p.cuerpo=deNombre(p.nombre); p.alto=p.cuerpo.alto; return p.cuerpo; }
    return null;
  }
};

if(NV.motores) NV.motores.registrar({id:'cuerpo',nombre:'Cuerpo de los personajes (muñeco, ropa y equipo por ranuras)',estado:'integrado',
  archivo:'src/juego/cuerpo.js',preview:'preview/cuerpo.html',prueba:'pruebas/cuerpo.js'});
})();
