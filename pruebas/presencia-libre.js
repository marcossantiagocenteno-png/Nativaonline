// Movimiento libre (metros con decimales) en el servidor: velocidad, colisión, ángulo, ráfaga y época. Colisión REAL del juego, reloj simulado.
const {cargarMundo}=require('../servidor/cargar-mundo.js');
const {crearPresencia}=require('../servidor/presencia.js');
let bien=0,mal=0; const ok=(c,t)=>{ if(c) bien++; else { mal++; console.log('MAL:',t); } };
const NV=cargarMundo(); let reloj=1000;
const P=crearPresencia({NV,ahora:()=>reloj,aleatorio:(()=>{ let s=7; return ()=>{ s=(s*16807)%2147483647; return s/2147483647; }; })()});
const ini=NV.panel(0,0).inicio, k=NV.atributos.calcular({});
const vC=k.vCaminar, vR=k.vCorrer;
ok(vR>vC&&Math.abs(vC-1000/186)<0.01,'velocidades base: caminar 1 m/186 ms, correr más rápido');

const A=P.entrar(); let e=A.epoca;
ok(Number.isFinite(A.ang)&&A.mirando==='sur','nace mirando al sur (ángulo 0)');
/* avanzar a velocidad de marcha, en pasos de 50 ms, hacia el este: se acepta todo */
let x=A.x, aceptados=0;
for(let i=0;i<20;i++){ reloj+=50; x+=vC*0.05; const r=P.moverLibre(A.id,x,A.y,Math.PI/2,e,reloj,false); if(r.ok) aceptados++; }
ok(aceptados===20,'caminar con velocidad de marcha se acepta siempre ('+aceptados+'/20)');
ok(A.mirando==='este'&&Math.abs(A.ang-Math.PI/2)<0.01,'el ángulo enviado fija hacia dónde mira (este)');
ok(Math.abs(A.x-x)<0.011,'la posición del servidor tiene decimales (no se redondea a casilla)');

/* velocidad: ir al doble de lo permitido sostenido → rechazo 'rapido' y época sube */
let rech=null; e=A.epoca;
for(let i=0;i<40&&!rech;i++){ reloj+=50; x+=vC*2*0.05; const r=P.moverLibre(A.id,x,A.y,null,e,reloj,false); if(r.rechazo) rech=r.rechazo; }
ok(rech==='rapido','al doble de velocidad se rechaza ('+rech+')');
ok(A.epoca===e+1,'la corrección sube la época');
ok(P.moverLibre(A.id,x+0.1,A.y,null,e,reloj,false).ignorado,'lo que venía con la época vieja se descarta sin responder');

/* correr: la velocidad de carrera sólo se acepta si dice que corre */
const B=P.entrar(); let eb=B.epoca, xb=B.x, okC=0;
for(let i=0;i<20;i++){ reloj+=50; xb+=vR*0.05; if(P.moverLibre(B.id,xb,B.y,Math.PI/2,eb,reloj,true).ok) okC++; }
ok(okC===20,'correr a velocidad de carrera con c=1 se acepta ('+okC+'/20)');
const C=P.entrar(); let ec=C.epoca, xc=C.x, malC=null;
for(let i=0;i<40&&!malC;i++){ reloj+=50; xc+=vR*0.05; const r=P.moverLibre(C.id,xc,C.y,null,ec,reloj,false); if(r.rechazo) malC=r.rechazo; }
ok(malC==='rapido','correr diciendo que camina se rechaza');

/* salto grande y datos raros */
const D=P.entrar(); let ed=D.epoca;
ok(P.moverLibre(D.id,D.x+50,D.y,null,ed,reloj+10000,false).rechazo==='lejos','un salto de 50 m se rechaza aunque pase tiempo');
ed=D.epoca; ok(P.moverLibre(D.id,NaN,D.y,null,ed,reloj,false).rechazo==='formato','NaN se rechaza');
ed=D.epoca; ok(P.moverLibre(D.id,'1',D.y,null,ed,reloj,false).rechazo==='formato','texto en lugar de número se rechaza');

/* ráfaga: tras mucho tiempo parado no se acumulan más de 3 m */
const F=P.entrar(); let ef=F.epoca; reloj+=60000;
ok(P.moverLibre(F.id,F.x+5.5,F.y,null,ef,reloj,false).rechazo==='lejos'||P.moverLibre(F.id,F.x+3.2,F.y,null,F.epoca,reloj,false).rechazo,'estar parado no da derecho a teletransportarse (ráfaga limitada)');

/* colisión: una pared de roca a 4 m; no se atraviesa aunque la velocidad alcance */
const G=P.entrar(); G.x=ini.x+20; G.y=ini.y+20; G.metros=3; G.tMetros=reloj;
NV.mundo.editar({t:'suelo',x:G.x+2,y:G.y,m:'M'});
reloj+=3000; let eg=G.epoca;
const r=P.moverLibre(G.id,G.x+3,G.y,null,eg,reloj,false);
ok(r.rechazo==='solido','no se atraviesa una pared aunque se salte por encima ('+(r.rechazo||'aceptado')+')');
reloj+=3000; ok(P.moverLibre(G.id,G.x+1,G.y,null,G.epoca,reloj,false).ok,'y sí se puede ir a la casilla libre de antes de la pared');

/* estado: caído o muerto no se mueve */
const H=P.entrar(); H.estado='muerto'; reloj+=3000;
ok(P.moverLibre(H.id,H.x+0.5,H.y,null,H.epoca,reloj,false).rechazo==='inmovil','un muerto no se mueve');

/* publica incluye ángulo, corre y estado */
const pub=P.publica(A); ok('ang' in pub&&'corre' in pub&&pub.estado==='vivo','lo público lleva ángulo, carrera y estado');
console.log(bien+' bien, '+mal+' mal'); process.exit(mal?1:0);
