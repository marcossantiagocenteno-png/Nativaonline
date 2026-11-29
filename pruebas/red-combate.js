// Integración cliente-servidor del motor de personajes: DOS CLIENTES INDEPENDIENTES conectados a la vez por WebSocket.
// Movimiento libre, ocho direcciones, combate oficial, daño, muerte, atributos, equipo y persistencia (reiniciando el servidor).
// Cada cliente tiene su propia vista, armada sólo con lo que le llega por la red; al final se compara con la verdad del servidor.
let WebSocket; try{ WebSocket=require('../servidor/node_modules/ws'); }catch(e){ console.log('OMITIDA: falta `npm install` dentro de servidor/'); process.exit(0); }
const fs=require('fs'), os=require('os'), path=require('path');
const {iniciarServidor}=require('../servidor/red.js');
const {verificarCarpeta}=require('../servidor/personajes.js');
const sesionAdmin=require('./sesion.js');
let bien=0,mal=0; const ok=(c,t)=>{ if(c) bien++; else { mal++; console.log('MAL:',t); } };
const dormir=ms=>new Promise(r=>setTimeout(r,ms));
const ADMIN='clave-de-admin-de-prueba-0123456789';
const tok=n=>'token-de-invitado-de-prueba-'+String(n).padStart(6,'0');
const PI=Math.PI, cerca=(a,b,e)=>Math.abs(a-b)<=(e||0.011);

async function conectar(puerto,token,admin){
  const sesion=admin?await sesionAdmin(puerto,ADMIN):undefined;
  return new Promise((res,rej)=>{
    const ws=new WebSocket('ws://127.0.0.1:'+puerto);
    const C={ws,msgs:[],vista:new Map(),yo:null,epoca:0,enemigos:new Map(),eventos:[],errores:[],cerrado:null,esperas:[]};
    ws.on('message',d=>{
      const m=JSON.parse(d.toString()); C.msgs.push(m);
      if(m.t==='bienvenida'){ C.rol=m.rol; C.yo={...m.yo}; C.epoca=m.yo.e; C.vista=new Map(m.jugadores.map(j=>[j.id,{...j}])); C.enemigos=new Map((m.enemigos||[]).map(e=>[e.id,{...e}])); }
      else if(m.t==='j+') C.vista.set(m.j.id,{...m.j});
      else if(m.t==='j-') C.vista.delete(m.id);
      else if(m.t==='mov'){ const j=C.vista.get(m.id); if(j){ j.x=m.x; j.y=m.y; j.mirando=m.mirando; j.ang=m.ang; j.corre=!!m.c; } }
      else if(m.t==='pos'){ Object.assign(C.yo,{x:m.x,y:m.y,mirando:m.mirando,ang:m.ang}); C.epoca=m.e; C.mis={x:m.x,y:m.y}; }      // el cliente acepta la verdad del servidor, como colocarMe()
      else if(m.t==='ens'){ for(const e of m.l){ const q=C.enemigos.get(e.id); if(q){ q.x=e.x; q.y=e.y; q.ang=e.ang; q.estado=e.e; q.v=e.v; } } }
      else if(m.t==='golpe'){ const o=m.o===C.yo.id?C.yo:(C.vista.get(m.o)||C.enemigos.get(m.o)); if(o){ o.v=m.v; if(!m.vivo) o.estado='muerto'; } }
      else if(m.t==='muerte'){ const o=m.id===C.yo.id?C.yo:(C.vista.get(m.id)||C.enemigos.get(m.id)); if(o) o.estado='muerto'; }
      else if(m.t==='renace'){ const o=m.id===C.yo.id?C.yo:(C.vista.get(m.id)||C.enemigos.get(m.id)); if(o){ o.estado='vivo'; o.v=1; o.x=m.x; o.y=m.y; } }
      else if(m.t==='eq'){ const o=m.id===C.yo.id?C.yo:C.vista.get(m.id); if(o){ o.equipo=m.equipo; } }
      else if(m.t==='error') C.errores.push(m);
      if(['atq','atq-no','golpe','muerte','renace','eq'].includes(m.t)) C.eventos.push(m);
      for(const e of C.esperas.slice()) if(e.f(m)){ C.esperas.splice(C.esperas.indexOf(e),1); e.r(m); }
    });
    ws.on('close',c=>{ C.cerrado=c; }); ws.on('error',e=>{ if(!C.abierto) rej(e); });
    ws.on('open',()=>{ C.abierto=true; C.enviar=m=>ws.send(JSON.stringify(m));
      C.esperar=(f,ms)=>new Promise(r=>{ const ya=C.msgs.find(f); if(ya) return r(ya); const e={f,r}; C.esperas.push(e); setTimeout(()=>{ const i=C.esperas.indexOf(e); if(i>=0){ C.esperas.splice(i,1); r(null); } },ms||3000); });
      /* mi posición anticipada (como el juego: se mueve en el acto y se avisa) */
      C.mis={x:0,y:0}; 
      C.enviar({t:'hola',v:1,token:admin?tok(0):token,sesion});
      C.esperar(m=>m.t==='bienvenida').then(()=>{ C.mis={x:C.yo.x,y:C.yo.y}; res(C); });
    });
  });
}
const hasta=async(f,ms)=>{ const t=Date.now(); while(Date.now()-t<(ms||3000)){ if(f()) return true; await dormir(10); } return !!f(); };
/* camina `m` metros en línea recta hacia el este (o el ángulo dado) a `v` m/s, en tramos de 50 ms, como el juego con su movimiento libre */
async function caminar(C,ang,metros,v,corre){
  const dx=Math.sin(ang), dy=Math.cos(ang); let hecho=0;
  while(hecho<metros-1e-9){
    const d=Math.min(v*0.05,metros-hecho); hecho+=d; C.mis.x+=dx*d; C.mis.y+=dy*d;
    C.enviar({t:'mover',l:1,x:C.mis.x,y:C.mis.y,a:ang,e:C.epoca,c:corre?1:0}); await dormir(50);
  }
}

(async()=>{
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nativa-cmb-'));
const opciones=()=>({dir,puerto:0,host:'127.0.0.1',adminTokens:[ADMIN],retrasoLoginMs:0,reaparecenJugadorMs:700,reaparecenEnemigoMs:900,combateCadaMs:50,
  enemigos:[{rel:true,x:9,y:6,nombre:'Dummy',ia:false},{rel:true,x:-9,y:-6,nombre:'Matón',ia:true,atributos:{fuerza:95,velocidad:80}}]});
let S=await iniciarServidor(opciones());
const NV=S.mundo.NV, P=S.presencia, K=NV.combate;
const dummy=()=>S.combate.enemigo('e1'), maton=()=>S.combate.enemigo('e2');

/* ===== 1. dos clientes entran: cada uno ve al otro y a los enemigos ===== */
const A=await conectar(S.puerto,null,true), B=await conectar(S.puerto,tok(1));
ok(A.yo.id!==B.yo.id&&A.rol==='admin'&&B.rol==='jugador','dos clientes con identidades distintas (admin y jugador)');
await hasta(()=>A.vista.has(B.yo.id)&&B.vista.has(A.yo.id));
ok(A.vista.has(B.yo.id)&&B.vista.has(A.yo.id),'cada cliente ve al otro');
ok(A.enemigos.size===2&&B.enemigos.size===2,'y los dos reciben los enemigos del servidor');
ok(A.yo.atributos&&A.yo.atributos.fuerza===50&&A.yo.v===1&&Number.isFinite(A.yo.ang),'la bienvenida trae atributos, vida (fracción) y ángulo');

/* para que el matón (IA) no moleste en la primera parte lo dejamos lejos: está a unos 11 m del inicio y ve a 8 m */

/* ===== 2. movimiento libre: A camina y B lo ve con decimales y orientación ===== */
const ang0=PI/2;                                           // este
await caminar(A,ang0,3.3,P.moverLibre?5.0:5.0,false);
await hasta(()=>{ const v=B.vista.get(A.yo.id); return v&&cerca(v.x,P.get(A.yo.id).x); });
const vA=B.vista.get(A.yo.id), sA=P.get(A.yo.id);
ok(cerca(vA.x,sA.x)&&cerca(vA.y,sA.y),'B ve a A exactamente donde lo tiene el servidor');
ok(Math.abs(sA.x-Math.round(sA.x))>0.001||Math.abs(sA.y-Math.round(sA.y))>0.001,'la posición no está cuantizada a casillas (hay decimales)');
ok(cerca(vA.ang,PI/2)&&vA.mirando==='este','B ve la orientación real de A (este, π/2)');
ok(A.msgs.filter(m=>m.t==='pos').length===0,'el servidor no corrigió a A: caminó a velocidad legítima');

/* ===== 3. ocho direcciones: A gira en el lugar a cada una y B las recibe ===== */
const ocho=[['sur',0],['sureste',PI/4],['este',PI/2],['noreste',3*PI/4],['norte',PI],['noroeste',5*PI/4],['oeste',3*PI/2],['suroeste',7*PI/4]];
let giros=0;
for(const [,a] of ocho){ A.enviar({t:'mover',l:1,x:A.mis.x,y:A.mis.y,a,e:A.epoca,c:0}); await hasta(()=>{ const v=B.vista.get(A.yo.id); return v&&cerca(v.ang,a,0.02); },1000)&&giros++; }
ok(giros===8,'B recibió las ocho orientaciones reales de A en el lugar ('+giros+'/8)');
ok(cerca(B.vista.get(A.yo.id).ang,7*PI/4,0.02),'(la última fue el suroeste, 7π/4: no se redondea a cuatro direcciones)');

/* ===== 4. el servidor manda sobre la velocidad ===== */
const e0=A.epoca, antes={x:P.get(A.yo.id).x,y:P.get(A.yo.id).y}, tIni=Date.now();
for(let i=0;i<30;i++){ A.mis.x+=0.5; A.enviar({t:'mover',l:1,x:A.mis.x,y:A.mis.y,a:PI/2,e:A.epoca,c:0}); await dormir(20); }   // 25 m/s
await hasta(()=>A.msgs.some(m=>m.t==='pos'&&m.motivo==='rapido'));
await dormir(400);                                          // que lleguen todas las correcciones
A.msgs.length; 
const tFin=Date.now()-tIni;
const corr=A.msgs.filter(m=>m.t==='pos'&&m.motivo==='rapido').pop(); const nCorr=A.msgs.filter(m=>m.t==='pos'&&m.motivo==='rapido').length;
ok(corr&&corr.motivo==='rapido'&&corr.e>e0,'ir demasiado rápido: el servidor lo corrige con época nueva');
{ const vC=K.derivar({},{}).vCaminar, tope=3+1.2*vC*(tFin/1000)+0.3, hizo=Math.hypot(P.get(A.yo.id).x-antes.x,P.get(A.yo.id).y-antes.y);
  ok(hizo<=tope&&hizo<12,'y no avanzó más de lo que permiten la ráfaga y la velocidad ('+hizo.toFixed(1)+' m de un tope de '+tope.toFixed(1)+', pidió 15)'); }
ok(nCorr>=1,'cada intento de ir más rápido se corrige ('+nCorr+' correcciones para 30 mensajes a 25 m/s); mandar mensajes inválidos no regala metros');
A.mis={x:corr.x,y:corr.y}; { const sp=P.get(A.yo.id); A.mis={x:sp.x,y:sp.y}; }
await hasta(()=>{ const v=B.vista.get(A.yo.id); return v&&cerca(v.x,P.get(A.yo.id).x); }); ok(cerca(B.vista.get(A.yo.id).x,P.get(A.yo.id).x),'B ve a A donde lo dejó el servidor');
/* correr: Mayús permite más velocidad, pero sólo diciendo que corre */
const eAntes=A.epoca; await caminar(A,PI,3,K.derivar({},{}).vCorrer*0.95,true); await dormir(100);
ok(A.epoca===eAntes,'correr a velocidad de carrera con c=1 se acepta');

/* ===== 5. combate oficial contra el dummy, con los dos clientes ===== */
dummy().x=A.mis.x+5; dummy().y=A.mis.y;                  // lejos
A.enviar({t:'atacar',obj:'e1'}); await A.esperar(m=>m.t==='atq-no',1000);
ok(A.msgs.some(m=>m.t==='atq-no'&&m.motivo==='lejos'),'atacar desde lejos: el servidor lo rechaza (sólo se lo dice a A)');
ok(!B.msgs.some(m=>m.t==='atq-no'),'B no recibe rechazos ajenos');
dummy().x=A.mis.x+1.1; dummy().y=A.mis.y;
const nA0=A.msgs.length, nB0=B.msgs.length;
A.enviar({t:'atacar',obj:'e1'});
await hasta(()=>A.msgs.some(m=>m.t==='golpe')&&B.msgs.some(m=>m.t==='golpe'));
const gA=A.msgs.filter(m=>m.t==='golpe')[0], gB=B.msgs.filter(m=>m.t==='golpe')[0];
ok(gA&&gB&&gA.a===A.yo.id&&gA.o==='e1'&&JSON.stringify(gA)===JSON.stringify(gB),'los dos clientes reciben el MISMO resultado del golpe');
ok(B.msgs.slice(nB0).some(m=>m.t==='atq'&&m.id===A.yo.id),'B vio empezar el golpe de A (animación)');
ok(gA.esq||(gA.v<1&&dummy().vida<dummy().vidaMax),'si no esquivó, el servidor le bajó la vida');
/* B se suma y entre los dos lo matan; el cliente nunca decide: sólo pide */
B.mis={x:B.yo.x,y:B.yo.y};
let pedidos=0; const t0=Date.now();
while(dummy().estado!=='muerto'&&Date.now()-t0<30000){
  for(const C of [A,B]){ const j=P.get(C.yo.id); j.x=dummy().x-1.0-(C===B?0.3:0); j.y=dummy().y; }
  A.enviar({t:'atacar',obj:'e1'}); B.enviar({t:'atacar',obj:'e1'}); pedidos+=2; await dormir(300);
}
await hasta(()=>A.msgs.some(m=>m.t==='muerte'&&m.id==='e1')&&B.msgs.some(m=>m.t==='muerte'&&m.id==='e1'));
ok(dummy().estado==='muerto','el dummy murió por golpes decididos por el servidor');
ok(A.msgs.some(m=>m.t==='muerte'&&m.id==='e1')&&B.msgs.some(m=>m.t==='muerte'&&m.id==='e1'),'los dos clientes reciben la muerte');
ok(A.enemigos.get('e1').estado==='muerto'&&B.enemigos.get('e1').estado==='muerto','las dos vistas lo muestran muerto');
const golpesDe=C=>C.msgs.filter(m=>m.t==='golpe'&&m.o==='e1').map(m=>JSON.stringify(m));
ok(golpesDe(A).join()===golpesDe(B).join(),'la secuencia completa de golpes es idéntica en los dos clientes');
A.enviar({t:'atacar',obj:'e1'}); await A.esperar(m=>m.t==='atq-no'&&m.motivo==='sin-blanco',1000);
ok(A.msgs.some(m=>m.t==='atq-no'&&m.motivo==='sin-blanco'),'atacar a un muerto se rechaza');
await hasta(()=>A.enemigos.get('e1').estado==='vivo'&&B.enemigos.get('e1').estado==='vivo',4000);
ok(A.enemigos.get('e1').estado==='vivo'&&B.enemigos.get('e1').v===1,'el dummy renace y los dos lo ven con la vida entera');

/* ===== 6. daño y muerte de un jugador (el matón con IA) ===== */
const mA=P.get(A.yo.id), mB=P.get(B.yo.id);
mA.x=maton().sx+4; mA.y=maton().sy; A.mis={x:mA.x,y:mA.y};      // A se pone a la vista del matón (cerca de donde nació: no lo suelta)
mB.x=mA.x+30; mB.y=mA.y+30; B.mis={x:mB.x,y:mB.y};              // B se aparta: el matón va por A
maton().x=mA.x+4; maton().y=mA.y;
await hasta(()=>A.msgs.some(m=>m.t==="golpe"&&m.a==="e2"&&m.o===A.yo.id),8000);
ok(A.msgs.some(m=>m.t==='golpe'&&m.a==='e2'&&m.o===A.yo.id),'el matón persigue a A y lo golpea (IA del servidor, mismas reglas)');
ok(B.msgs.some(m=>m.t==='golpe'&&m.a==='e2'&&m.o===A.yo.id),'B también ve a A recibir el golpe');
ok(A.yo.v<1&&A.yo.v===B.vista.get(A.yo.id).v,'A y B coinciden en cuánta vida le queda a A (fracción)');
await hasta(()=>A.msgs.some(m=>m.t==='muerte'&&m.id===A.yo.id),20000);
ok(A.msgs.some(m=>m.t==='muerte'&&m.id===A.yo.id)&&B.msgs.some(m=>m.t==='muerte'&&m.id===A.yo.id),'A muere por golpes del servidor y los dos clientes lo saben');
ok(P.get(A.yo.id).estado==='muerto','el servidor lo da por muerto');
const ePos=A.epoca; A.mis.x+=0.3; A.enviar({t:'mover',l:1,x:A.mis.x,y:A.mis.y,a:0,e:A.epoca,c:0});
await hasta(()=>A.msgs.some(m=>m.t==='pos'&&m.motivo==='inmovil'),1500);
ok(A.msgs.some(m=>m.t==='pos'&&m.motivo==='inmovil'),'un muerto que intenta moverse es devuelto a su sitio');
A.enviar({t:'atacar',obj:'e2'}); await A.esperar(m=>m.t==='atq-no'&&m.motivo==='muerto',1000);
ok(A.msgs.some(m=>m.t==='atq-no'&&m.motivo==='muerto'),'un muerto no puede atacar');
await hasta(()=>A.msgs.some(m=>m.t==='renace'&&m.id===A.yo.id)&&B.msgs.some(m=>m.t==='renace'&&m.id===A.yo.id),4000);
ok(A.msgs.some(m=>m.t==='renace'&&m.id===A.yo.id)&&B.msgs.some(m=>m.t==='renace'&&m.id===A.yo.id),'A renace y los dos lo ven');
ok(A.msgs.some(m=>m.t==='pos'&&m.motivo==='renace'&&m.e>ePos),'A recibe su posición de renacimiento con época nueva');
ok(P.get(A.yo.id).vida===P.get(A.yo.id).vidaMax&&P.get(A.yo.id).estado==='vivo','y con la vida entera');
maton().ia=false; maton().x=mA.x+40; maton().y=mA.y+40;      // se apaga para lo que sigue

/* ===== 7. atributos y equipo (los fija el servidor; el cliente sólo los pide) ===== */
B.enviar({t:'dar',id:'espada_hierro',n:1}); await B.esperar(m=>m.t==='error'&&m.n===1,1000);
ok(B.errores.some(e=>e.n===1&&e.codigo==='permiso'),'un invitado no puede darse objetos');
B.enviar({t:'equipar',equipo:{mano_d:'espada_hierro'},n:2}); await B.esperar(m=>m.t==='error'&&m.n===2,1000);
ok(B.errores.some(e=>e.n===2&&e.codigo==='permiso'),'ni equipar un objeto que no tiene en el inventario');
A.enviar({t:'equipar',equipo:{casco:'espada_hierro'},n:3}); await A.esperar(m=>m.t==='error'&&m.n===3,1000);
ok(A.errores.some(e=>e.n===3&&e.codigo==='invalida'),'ni un objeto en la ranura equivocada');
A.enviar({t:'equipar',equipo:{mano_d:'espada_hierro'},n:4}); await A.esperar(m=>m.t==='error'&&m.n===4,1000);
ok(A.errores.some(e=>e.n===4&&e.codigo==='permiso'),'ni siquiera el admin se pone lo que no tiene todavía');
A.enviar({t:'dar',id:'espada_hierro',n:5}); await A.esperar(m=>m.t==='ok'&&m.n===5,1000);
A.enviar({t:'dar',id:'armadura_hierro',n:6}); await A.esperar(m=>m.t==='ok'&&m.n===6,1000);
ok(A.msgs.some(m=>m.t==='ok'&&m.n===5)&&A.msgs.some(m=>m.t==='ok'&&m.n===6),'el admin se da una espada y una armadura (el servidor las anota en su inventario)');
const velAntes=K.derivar(P.get(A.yo.id).atributos,P.get(A.yo.id).equipo);
A.enviar({t:'equipar',equipo:{mano_d:'espada_hierro',torso:'armadura_hierro'},n:7});
await hasta(()=>A.msgs.some(m=>m.t==='eq')&&B.msgs.some(m=>m.t==='eq'));
ok(A.msgs.some(m=>m.t==='eq'&&m.arma==='espada')&&B.msgs.some(m=>m.t==='eq'&&m.id===A.yo.id&&m.equipo.mano_d==='espada_hierro'),'los dos clientes reciben el cambio de equipo de A');
const jA=P.get(A.yo.id), velDespues=K.derivar(jA.atributos,jA.equipo);
ok(jA.arma==='espada'&&velDespues.golpe>velAntes.golpe&&velDespues.pasoCaminarMs>velAntes.pasoCaminarMs,'el servidor recalcula con las mismas fórmulas: más golpe, más lento por la armadura');
/* el límite de velocidad del movimiento libre ahora es el de A con armadura: más bajo */
ok(velDespues.vCaminar<velAntes.vCaminar,'y la velocidad máxima que le exige al movimiento libre bajó');
/* la espada pega más que las manos, con el mismo azar (fuerza distinta) */
dummy().estado='vivo'; dummy().vida=dummy().vidaMax; dummy().x=jA.x+1.5; dummy().y=jA.y;
let dano=0;
for(let i=0;i<6&&!dano;i++){
  dummy().vida=dummy().vidaMax; dummy().estado='vivo'; jA.x=dummy().x-1.5; jA.y=dummy().y; jA.estado='vivo'; jA.tListo=0; A.mis={x:jA.x,y:jA.y};
  const n=A.msgs.filter(m=>m.t==='golpe'&&m.a===A.yo.id).length;
  A.enviar({t:'atacar',obj:'e1'});
  await hasta(()=>A.msgs.filter(m=>m.t==='golpe'&&m.a===A.yo.id).length>n,2500);
  dano=dummy().vidaMax-dummy().vida; await dormir(1300);
}
ok(dano>11,'con espada y armadura de hierro un golpe hace más que el puñetazo base de 11 ('+dano+')');

/* ===== 8. persistencia: se guarda en disco y sobrevive a un reinicio del servidor ===== */
const pkA=Object.keys(S.personajes?{}:{}).length||null;
S.personajes.guardarPendientes();
const reg0=(()=>{ const f=fs.readdirSync(path.join(dir,'personajes')).filter(n=>/^[0-9a-f]{12}\.json$/.test(n)); return f.map(n=>JSON.parse(fs.readFileSync(path.join(dir,'personajes',n),'utf8'))); })();
S.personajes.guardarPendientes();
S.personajes.actualizar(S.personajes.obtener ? (reg0.find(r=>r.equipo&&r.equipo.mano_d)||reg0[0]).id : '',{atributos:{fuerza:80,velocidad:60,movimiento:50,agilidad:50}});
S.personajes.guardarPendientes();
const posFinal={x:P.get(A.yo.id).x,y:P.get(A.yo.id).y,ang:P.get(A.yo.id).ang};
A.ws.close(); B.ws.close(); await dormir(200);
const regA=(()=>{ const f=fs.readdirSync(path.join(dir,'personajes')).filter(n=>/^[0-9a-f]{12}\.json$/.test(n)); return f.map(n=>JSON.parse(fs.readFileSync(path.join(dir,'personajes',n),'utf8'))).find(r=>r.equipo&&r.equipo.mano_d); })();
ok(!!regA,'en disco quedó el personaje de A con su equipo');
ok(regA&&regA.equipo.mano_d==='espada_hierro'&&regA.equipo.torso==='armadura_hierro'&&regA.atributos.fuerza===80,'equipo y atributos guardados');
ok(regA&&Math.abs(regA.x-posFinal.x)<0.011&&Math.abs(regA.y-posFinal.y)<0.011&&Number.isFinite(regA.ang),'la posición libre (con decimales) y el ángulo se guardaron');
ok(regA&&regA.inventario.some(i=>i.id==='espada_hierro')&&regA.inventario.some(i=>i.id==='armadura_hierro'),'y el inventario con lo que el servidor le dio');
const v=verificarCarpeta(dir); ok(v.ok&&v.cantidad>=2,'la auditoría de los respaldos (verificarCarpeta) valida los personajes nuevos ('+v.cantidad+' personajes, '+v.problemas.length+' problemas)');
await S.cerrar();

/* reinicio con la misma carpeta: A vuelve con todo */
S=await iniciarServidor(opciones());
const A2=await conectar(S.puerto,null,true), B2=await conectar(S.puerto,tok(1));
ok(A2.yo.atributos&&A2.yo.atributos.fuerza===80&&A2.yo.equipo&&A2.yo.equipo.mano_d==='espada_hierro','al volver (servidor reiniciado) A recupera atributos y equipo');
ok(Math.abs(A2.yo.x-posFinal.x)<0.6&&Math.abs(A2.yo.y-posFinal.y)<0.6,'y aparece donde estaba (con decimales, o junto si el sitio se ocupó)');
await hasta(()=>B2.vista.has(A2.yo.id));
const vv=B2.vista.get(A2.yo.id); ok(vv&&vv.equipo&&vv.equipo.mano_d==='espada_hierro'&&vv.atributos.fuerza===80,'B ve a A con su equipo y atributos guardados');
const kA=K.derivar(A2.yo.atributos,A2.yo.equipo), kS=S.presencia.get(A2.yo.id).k||K.derivar(S.presencia.get(A2.yo.id).atributos,S.presencia.get(A2.yo.id).equipo);
ok(kA.vidaMax===kS.vidaMax&&kA.golpe===kS.golpe,'cliente y servidor calculan los mismos valores con las mismas fórmulas');
ok(S.presencia.get(A2.yo.id).vida===S.presencia.get(A2.yo.id).vidaMax,'la vida no se guarda: se vuelve entero');
A2.ws.close(); B2.ws.close(); await dormir(100);
await S.cerrar();
fs.rmSync(dir,{recursive:true,force:true});
console.log(bien+' bien, '+mal+' mal'); process.exit(mal?1:0);
})().catch(e=>{ console.error('la prueba terminó sin llegar al final:',e); process.exit(1); });
