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
/* Muestras por celda. Más muestras = bordes que se encienden de a poco al
   moverse en vez de saltar; el costo crece con el cuadrado. */
const SSX=3, SSY=3;
/* De menos a más tinta, igual que sprites.js (regla 2 del diccionario). */
const RAMPA=' .,:;-=+ilt/\\|%#@';
/* La luz de la figura en el espacio de la cámara: del este y de arriba, como la
   sombra que se estira al oeste. */
const LUZ=(()=>{ const x=0.55,y=0.70,z=0.45,n=Math.hypot(x,y,z); return [x/n,y/n,z/n]; })();

/* ───────── lo que se puede elegir ───────── */

/* Proporciones por edad, en fracciones de la altura total. cab = alto de la
   cabeza; tronco = hombros a cadera; hombro y cadera = medio ancho. */
const EDADES={
  nino:       {nombre:'niño',        cab:0.190, cuello:0.020, tronco:0.300, hombro:0.100, cadera:0.080, alto:[0.8,1.1]},
  adolescente:{nombre:'adolescente', cab:0.160, cuello:0.030, tronco:0.310, hombro:0.112, cadera:0.090, alto:[1.1,1.5]},
  adulto:     {nombre:'adulto',      cab:0.145, cuello:0.030, tronco:0.320, hombro:0.120, cadera:0.098, alto:[1.2,1.6]}
};
const COMPLEXIONES={delgada:0.88, media:1.00, fuerte:1.14};
const PEINADOS=['corto','largo','coleta','trenza'];
const SEXOS=['mujer','hombre'];

/* El tono de piel va de cobre claro a cobre oscuro; el pelo, de negro a
   castaño muy oscuro. Siempre dentro de lo propio de las nativas. */
const PIEL_A=[198,130,86], PIEL_B=[134,80,52];
const PELO_A=[22,18,21],   PELO_B=[54,37,29];
const TUNICA=[236,232,218], CORDON=[158,128,92], OJO=[24,17,15];
const mezcla=(A,B,t)=>[A[0]+(B[0]-A[0])*t, A[1]+(B[1]-A[1])*t, A[2]+(B[2]-A[2])*t];

const limitar=(v,a,b)=>v<a?a:v>b?b:v;
const num=(v,d)=>(typeof v==='number'&&isFinite(v))?v:d;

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
    puesto:Object.assign({torso:'tunica_blanca'},cfg.puesto||{})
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
  tunica_blanca:{ranura:'torso',nombre:'túnica blanca',color:TUNICA}
};

/* ───────── el muñeco: de un cuerpo y un movimiento a volúmenes ───────── */

let LISTA=[], NL=0, K=1, CF=1, SF=0;   // por cuadro: volúmenes, escala (m), giro de la cámara
const pool=[];
function nuevoVol(){ return {cx:0,cy:0,cz:0,qxx:0,qyy:0,qzz:0,qxy:0,qxz:0,qyz:0,rm:0,r:0,g:0,b:0,sesgo:0}; }

/* de modelo a cámara: primero el giro hacia donde mira, luego la inclinación */
function aCamara(x,y,z,o){
  const x1=x*CF+z*SF, z1=-x*SF+z*CF;
  o[0]=x1; o[1]=y*CT-z1*ST; o[2]=y*ST+z1*CT;
}
const tmp=[0,0,0], tmpA=[0,0,0], tmpB=[0,0,0], tmpC=[0,0,0];

function vol(){ if(NL===pool.length) pool.push(nuevoVol()); return pool[NL++]; }

/* elipsoide con medios ejes rx, ry, rz (en alturas) y giro psi sobre la vertical */
function E(cx,cy,cz,rx,ry,rz,psi,col,sesgo){
  const c=Math.cos(psi||0), s=Math.sin(psi||0), v=vol();
  aCamara(cx*K,cy*K,cz*K,tmp); v.cx=tmp[0]; v.cy=tmp[1]; v.cz=tmp[2];
  const wx=1/(rx*K*rx*K), wy=1/(ry*K*ry*K), wz=1/(rz*K*rz*K);
  aCamara(c,0,-s,tmpA); aCamara(0,1,0,tmpB); aCamara(s,0,c,tmpC);
  v.qxx=wx*tmpA[0]*tmpA[0]+wy*tmpB[0]*tmpB[0]+wz*tmpC[0]*tmpC[0];
  v.qyy=wx*tmpA[1]*tmpA[1]+wy*tmpB[1]*tmpB[1]+wz*tmpC[1]*tmpC[1];
  v.qzz=wx*tmpA[2]*tmpA[2]+wy*tmpB[2]*tmpB[2]+wz*tmpC[2]*tmpC[2];
  v.qxy=wx*tmpA[0]*tmpA[1]+wy*tmpB[0]*tmpB[1]+wz*tmpC[0]*tmpC[1];
  v.qxz=wx*tmpA[0]*tmpA[2]+wy*tmpB[0]*tmpB[2]+wz*tmpC[0]*tmpC[2];
  v.qyz=wx*tmpA[1]*tmpA[2]+wy*tmpB[1]*tmpB[2]+wz*tmpC[1]*tmpC[2];
  v.rm=Math.max(rx,ry,rz)*K; v.r=col[0]; v.g=col[1]; v.b=col[2]; v.sesgo=(sesgo||0)*K;
}
/* huso entre dos puntos: miembros, mechones. r = grosor; ext = cuánto sobresale en las puntas */
function S(x0,y0,z0,x1,y1,z1,r,col,sesgo,ext){
  let ux=x1-x0, uy=y1-y0, uz=z1-z0; const L=Math.hypot(ux,uy,uz)||1e-6;
  ux/=L; uy/=L; uz/=L;
  const rl=L/2+r*(ext==null?0.55:ext), v=vol();
  aCamara((x0+x1)/2*K,(y0+y1)/2*K,(z0+z1)/2*K,tmp); v.cx=tmp[0]; v.cy=tmp[1]; v.cz=tmp[2];
  aCamara(ux,uy,uz,tmpA);
  const wl=1/(rl*K*rl*K), ws=1/(r*K*r*K), d=wl-ws;
  v.qxx=ws+d*tmpA[0]*tmpA[0]; v.qyy=ws+d*tmpA[1]*tmpA[1]; v.qzz=ws+d*tmpA[2]*tmpA[2];
  v.qxy=d*tmpA[0]*tmpA[1]; v.qxz=d*tmpA[0]*tmpA[2]; v.qyz=d*tmpA[1]*tmpA[2];
  v.rm=rl*K; v.r=col[0]; v.g=col[1]; v.b=col[2]; v.sesgo=(sesgo||0)*K;
}

const rotX=(x,z,psi)=>x*Math.cos(psi)+z*Math.sin(psi);
const rotZ=(x,z,psi)=>-x*Math.sin(psi)+z*Math.cos(psi);

/* Arma los volúmenes del cuerpo c en la pose pedida.
   m: {t (s), mov (0 reposo … 1 andando), ciclo (zancadas enteras), sem (fase propia)} */
function armar(c,m){
  NL=0;
  const A=EDADES[c.edad], cm=COMPLEXIONES[c.complexion], mujer=c.sexo==='mujer';
  const sh=A.hombro*(mujer?0.95:1.07)*cm, hp=A.cadera*(mujer?1.05:0.96)*cm, gr=cm;      // medios anchos
  const pierna=1-A.cab-A.cuello-A.tronco, yAnk=0.035;
  const yHip0=pierna, yHom0=pierna+A.tronco, yCue0=yHom0+A.cuello*0.5, yCab0=yHom0+A.cuello+A.cab/2;
  const L1=(yHip0-yAnk)/2, L2=L1, brazoA=A.tronco*0.56, brazoB=A.tronco*0.52;
  const pielC=mezcla(PIEL_A,PIEL_B,c.tono), peloC=mezcla(PELO_A,PELO_B,c.pelo);
  const tunC=PRENDAS[c.puesto.torso]?PRENDAS[c.puesto.torso].color:TUNICA;
  const t=m.t, mov=m.mov, sem=m.sem, th=m.ciclo*Math.PI*2;
  const quieto=1-mov;

  /* ── reposo con vida: respira, cambia el peso, mira a un lado, se mece ── */
  const resp=Math.sin(t*1.7+sem);
  const peso=0.6*Math.sin(t*0.45+sem*1.3)+0.4*Math.sin(t*0.17+sem*2.1);
  const mira=0.5*Math.sin(t*0.31+sem)+0.35*Math.sin(t*0.83+sem*3);
  const meceX=Math.sin(t*1.1+sem*0.7)*0.6+Math.sin(t*0.53+sem)*0.4;      // pelo y tela, de lado
  const meceZ=Math.sin(t*0.9+sem*1.9)*0.5;                               // pelo y tela, adelante y atrás

  /* ── andar provisional ── */
  const sn=Math.sin(th), cs=Math.cos(th);
  const pierI=quieto*(0.03*peso)+mov*(0.62*sn),  pierD=quieto*(-0.03*peso)+mov*(-0.62*sn);
  const rodI=quieto*(0.05+0.05*Math.max(0,peso))+mov*(0.08+0.9*Math.pow(Math.max(0,cs),1.5));
  const rodD=quieto*(0.05+0.05*Math.max(0,-peso))+mov*(0.08+0.9*Math.pow(Math.max(0,-cs),1.5));
  const brazI=quieto*(0.05+0.02*resp)+mov*(-0.55*sn),  brazD=quieto*(0.05+0.02*resp)+mov*(0.55*sn);
  const abre=quieto*(0.10+0.015*resp)+mov*0.12;
  const codo=quieto*0.18+mov*(0.55+0.25*Math.max(0,cs));
  const giroT=mov*0.10*sn+quieto*0.04*peso, giroC=quieto*0.30*mira+mov*(-0.10*sn);   // torso y cabeza
  const inclina=mov*0.08;                                                         // el tronco se echa hacia adelante
  const desplaza=quieto*0.012*peso;                                               // el peso pasa de una cadera a la otra
  const lag=mov*Math.sin(th-1.2)+quieto*meceX*0.6;                                 // el pelo y la tela se retrasan

  /* ── los pies tocan el suelo: el cuerpo baja lo que haga falta ── */
  const ankY=(a,k)=>yHip0-L1*Math.cos(a)-L2*Math.cos(a-k);
  const baja=-(Math.min(ankY(pierI,rodI),ankY(pierD,rodD))-yAnk);
  const yHip=yHip0+baja;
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
  const P=[0,0,0], Q2=[0,0,0];
  const hipPt=(x,y,z,o)=>{ o[0]=rotX(x,z,hipPsi)+desplaza; o[1]=y+baja; o[2]=rotZ(x,z,hipPsi); };

  /* piernas: muslo oculto bajo la túnica, pierna y pie a la vista */
  for(const lado of [1,-1]){
    const a=lado>0?pierI:pierD, k=lado>0?rodI:rodD;
    hipPt(lado*hp*0.62,yHip0,0,P);
    const kx=P[0], ky=P[1]-L1*Math.cos(a), kz=P[2]+L1*Math.sin(a);
    const ax=kx, ay=ky-L2*Math.cos(a-k), az=kz+L2*Math.sin(a-k);
    S(P[0],P[1],P[2],kx,ky,kz,0.046*gr,pielC,0,0.4);
    S(kx,ky,kz,ax,ay,az,0.038*gr,pielC,0,0.4);
    E(ax,ay-0.012,az+0.034,0.030*gr,0.022,0.066,hipPsi,pielC,0);
  }

  /* la túnica: pecho, cordón, faldón en tres vuelos y mangas cortas */
  const yCint=yHip0+A.tronco*0.18;
  tp(0,(yHip0+yHom0)/2+0.01,0,P);
  E(P[0],P[1],P[2],sh*0.90+0.012,A.tronco*0.54,(mujer?0.050:0.056)*gr+0.010,giroT,tunC,0);
  tp(0,yCint,0,P);
  E(P[0],P[1],P[2],hp*1.02+0.015,0.011,(mujer?0.044:0.049)*gr+0.013,giroT,CORDON,0.002);
  const yDob=yHip0*0.5+0.03;                         // el borde llega a la rodilla
  const vuelos=[[yHip0-0.01,1.05,0.00],[(yHip0+yDob)/2,1.28,0.5],[yDob+0.02,1.52,1.0]];
  for(const [vy,anchoK,cola] of vuelos){
    hipPt(0,vy,0,P);
    const bx=P[0]+(lag*0.022+meceX*0.006*quieto)*cola*cola, bz=P[2]+(meceZ*0.012*quieto-mov*0.012*Math.abs(sn))*cola*cola;
    E(bx,P[1]+(cola>0?0:0),bz,hp*anchoK+0.016,0.062+cola*0.012,(mujer?0.058:0.052)*anchoK*gr+0.016,hipPsi,tunC,cola*0.001);
  }
  /* mangas y brazos */
  for(const lado of [1,-1]){
    const b=lado>0?brazI:brazD;
    tp(lado*(sh+0.004),yHom0-0.022,0,P);
    const ex=P[0]+lado*Math.sin(abre)*brazoA, ey=P[1]-Math.cos(b)*Math.cos(abre)*brazoA, ez=P[2]+Math.sin(b)*Math.cos(abre)*brazoA;
    const f=b+codo, wx=ex+lado*Math.sin(abre)*0.5*brazoB, wy=ey-Math.cos(f)*brazoB, wz=ez+Math.sin(f)*brazoB;
    S(P[0],P[1],P[2],ex,ey,ez,0.039*gr+0.008,tunC,0.002,0.5);              // manga
    S(ex,ey,ez,wx,wy,wz,0.031*gr,pielC,0,0.45);                              // antebrazo
    E(wx+lado*0.002,wy-0.013,wz+0.008,0.024,0.028,0.022,0,pielC,0);          // mano
  }

  /* cuello y cabeza */
  tp(0,yCue0,0,P); E(P[0],P[1],P[2],0.030*gr,A.cuello*0.9+0.014,0.030*gr,giroT,pielC,0);
  tp(0,yCab0,0,Q2);
  const hx=Q2[0], hy=Q2[1], hz=Q2[2], psi=giroT+giroC;
  const rx=A.cab*0.45, ry=A.cab*0.52, rz=A.cab*0.47;
  E(hx,hy,hz,rx,ry,rz,psi,pielC,0);
  const hpt=(dx,dy,dz,o)=>{ o[0]=hx+rotX(dx,dz,psi); o[1]=hy+dy; o[2]=hz+rotZ(dx,dz,psi); };
  /* ojos rasgados: dos óvalos bajos y anchos, en la cara */
  for(const lado of [1,-1]){
    hpt(lado*rx*0.46,ry*0.04,rz*0.90,P);
    E(P[0],P[1],P[2],rx*0.17,ry*0.065,rz*0.10,psi+lado*0.08,OJO,0.006);
  }
  /* el pelo: liso, entre negro y castaño muy oscuro */
  hpt(0,ry*0.14,-rz*0.08,P);
  E(P[0],P[1],P[2],rx*1.07,ry*0.92,rz*1.09,psi,peloC,0.004);
  const ancla=(dy,dz,o)=>hpt(0,dy,dz,o);
  if(c.peinado==='corto'){
    hpt(0,-ry*0.15,-rz*0.55,P); E(P[0],P[1],P[2],rx*0.93,ry*0.60,rz*0.60,psi,peloC,0.003);
  } else if(c.peinado==='largo'){
    ancla(-ry*0.55,-rz*0.55,P);
    E(P[0]+lag*0.028,P[1]-A.cab*0.28,P[2]+meceZ*0.012*quieto-mov*0.02*Math.abs(sn),rx*0.96,ry*1.95,rz*0.50,psi,peloC,0.003);
  } else if(c.peinado==='coleta'){
    ancla(ry*0.05,-rz*0.95,P); const ox=P[0], oy=P[1], oz=P[2];
    E(ox,oy,oz-0.004,rx*0.33,ry*0.30,rz*0.28,psi,peloC,0.004);
    S(ox,oy,oz,ox+lag*0.060,oy-A.cab*1.05,oz-0.030+meceZ*0.012*quieto-mov*0.022*Math.abs(sn),rx*0.30,peloC,0.003,0.5);
  } else {   // trenza: cuatro tramos que se retrasan uno tras otro
    ancla(-ry*0.20,-rz*0.88,P); let ox=P[0], oy=P[1], oz=P[2];
    for(let i=0;i<4;i++){
      const nx=ox+lag*0.018*(i+1)*0.8, ny=oy-A.cab*0.27, nz=oz-0.006*(i+1)+meceZ*0.006*quieto-mov*0.006*Math.abs(sn);
      S(ox,oy,oz,nx,ny,nz,rx*0.26-i*rx*0.025,peloC,0.003,0.7); ox=nx; oy=ny; oz=nz;
    }
  }
}

/* ───────── de volúmenes a celdas ───────── */

const B={W:0,H:0,zb:null,cb:null,cuadro:null,g:null,col:null,borde:null,tam:''};

/* El cuerpo c visto en la pose m, a CPM columnas y HPM filas por metro.
   Devuelve {cols,filas,cc,filaPie,g,col,borde}: cc es la columna del centro y
   filaPie la fila de los pies, para que el que dibuja los ponga donde toca. */
function celdas(c,m,CPM,HPM,ang){
  K=c.alto; CF=Math.cos(ang); SF=Math.sin(ang);
  armar(c,m);
  /* el cuadro: media anchura 0,34 alturas (brazos y pelo en movimiento) y un
     poco de aire arriba y abajo */
  const medio=Math.max(2,Math.ceil(0.34*K*CPM)), cols=medio*2+1, cc=medio;
  const arriba=Math.max(4,Math.ceil(1.12*K*HPM)+1), abajo=2, filas=arriba+abajo;
  const tam=cols+'x'+filas;
  if(B.tam!==tam){
    B.tam=tam; B.W=cols; B.H=filas;
    B.zb=new Float32Array(cols*SSX*filas*SSY); B.cb=new Uint8ClampedArray(cols*SSX*filas*SSY*3);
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
        const lam=(nx*LUZ[0]+ny*LUZ[1]+nz*LUZ[2])/(Math.hypot(nx,ny,nz)||1);
        const s=0.54+0.60*(lam>0?lam:0), o=idx*3;
        cb[o]=v.r*s; cb[o+1]=v.g*s; cb[o+2]=v.b*s;
      }
    }
  }
  /* cada celda: lo que cubren sus muestras y el color de las que tocó */
  const g=B.g, col=B.col, borde=B.borde, nR=RAMPA.length-1, tot=SSX*SSY;
  for(let r=0;r<filas;r++) for(let q=0;q<cols;q++){
    let n=0, sr=0, sg=0, sb=0;
    for(let b=0;b<SSY;b++){
      const base=((r*SSY+b)*SW+q*SSX)*1;
      for(let a=0;a<SSX;a++){
        const idx=base+a;
        if(zb[idx]>-1e8){ n++; sr+=cb[idx*3]; sg+=cb[idx*3+1]; sb+=cb[idx*3+2]; }
      }
    }
    const i=r*cols+q, cov=n/tot;
    if(cov*255<58){ g[i]=0; col[i]=0; continue; }
    /* igual que sprites.js: el color es el de lo que se tocó, atenuado por la
       cobertura; el glifo lo elige el brillo */
    const fa=0.80+0.20*cov, R=sr/n*fa, G=sg/n*fa, Bl=sb/n*fa;
    const lum=(R*0.3+G*0.59+Bl*0.11)/255;
    const tt=Math.pow(lum*(0.45+0.55*cov),0.78);
    g[i]=RAMPA.charCodeAt(Math.min(nR,(tt*RAMPA.length)|0))||32;
    col[i]=(Math.round(R)<<16)|(Math.round(G)<<8)|Math.round(Bl);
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
NV.dibujarCuerpo=function(p,andando,P,bc,br,luz){
  if(!NV.put||!NV.fondoArte||!NV.packc) return false;
  const e=estadoDe(p), ahora=Date.now()/1000;
  const dt=e.ult?limitar(ahora-e.ult,0,0.1):0; e.ult=ahora;
  /* gira por el camino corto y sin saltos: darse vuelta lleva una fracción de segundo */
  const meta=ANGULOS[p.mirando]!==undefined?ANGULOS[p.mirando]:e.ang;
  let d=meta-e.ang; d=d-Math.PI*2*Math.round(d/(Math.PI*2));
  e.ang+=d*(1-Math.exp(-dt*14));
  e.mov+=((andando?1:0)-e.mov)*(1-Math.exp(-dt*10));
  const rec=(p.andado||0)-1+(P?P.tp:0);
  const ciclo=rec/(p.zancada||5.1);
  const CPM=NV.CPM(), HPM=NV.HPM();
  const cel=celdas(p.cuerpo,{t:ahora,mov:e.mov,ciclo:ciclo,sem:e.sem},CPM,HPM,e.ang);
  const c0=bc-cel.cc, r0=br-cel.filaPie, L=luz;
  for(let r=0;r<cel.filas;r++) for(let c=0;c<cel.cols;c++){
    const i=r*cel.cols+c, g=cel.g[i];
    if(!g){ if(cel.borde[i]) NV.put(c0+c,r0+r,32,0); continue; }
    const v=cel.col[i];
    const rr=((v>>16)&255)*L.r, gg=((v>>8)&255)*L.g, bb=(v&255)*L.b;
    NV.fondoArte(c0+c,r0+r,NV.packc(rr*0.38,gg*0.38,bb*0.38));
    NV.put(c0+c,r0+r,g,NV.packc(rr*1.06,gg*1.06,bb*1.06));
  }
  return true;
};

/* ¿Los personajes sin arte reciben un cuerpo? Sólo con ?muneco en la dirección,
   mientras Marcos lo mira; sin eso el juego sale como siempre. */
let activo=false;
try{ activo=/[?&]muneco(=|&|$)/.test(location.search||''); }catch(err){ /* sin navegador (pruebas en Node) */ }

NV.cuerpo={
  nuevo:nuevo, deNombre:deNombre, celdas:celdas, EDADES:EDADES, COMPLEXIONES:COMPLEXIONES,
  PEINADOS:PEINADOS, SEXOS:SEXOS, PRENDAS:PRENDAS, ANGULOS:ANGULOS, DIRECCIONES:DIRECCIONES,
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
