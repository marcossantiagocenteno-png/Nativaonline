// Atributos y control del personaje (src/juego/atributos.js, control.js): estados, giro, órdenes, combate por objetivo.
const cargar=require('./cargar.js');
const m=cargar('module.exports={NV:window.NV};');
const NV=m.NV, AT=NV.atributos, C=NV.control; const ok=[],mal=[]; const probar=(t,c)=>(c?ok:mal).push(t);

/* ── atributos ── */
const k50=AT.calcular({});
probar('con todo en 50 salen los valores de siempre (186 ms por paso)', k50.pasoCaminarMs===186&&k50.pasoCorrerMs===112&&k50.giroMs===380&&k50.ataqueMs===900);
probar('los atributos se limitan a 1..100 y se redondean', (()=>{ const a=AT.normalizar({fuerza:500,velocidad:-3,movimiento:50.4}); return a.fuerza===100&&a.velocidad===1&&a.movimiento===50&&a.agilidad===50; })());
probar('más movimiento = paso más corto; menos = más largo', AT.calcular({movimiento:100}).pasoCaminarMs<186&&AT.calcular({movimiento:1}).pasoCaminarMs>186);
probar('más agilidad = giro más rápido y esquiva mayor', AT.calcular({agilidad:100}).giroMs<380&&AT.calcular({agilidad:100}).esquiva>k50.esquiva);
probar('más fuerza = golpe mayor y menos retroceso', AT.calcular({fuerza:100}).golpe>k50.golpe&&AT.calcular({fuerza:100}).retrocesoM<k50.retrocesoM);
probar('más velocidad = ataca más seguido y se recupera antes', AT.calcular({velocidad:100}).ataqueMs<900&&AT.calcular({velocidad:100}).recuperaMs<420);
probar('lo equipado suma atributos y el total se limita', (()=>{ const a=AT.sumar({fuerza:50},[{fuerza:+8},{fuerza:+60},{agilidad:-10}]); return a.fuerza===100&&a.agilidad===40; })());
probar('un equipo que sube el movimiento acelera el paso', AT.calcular(AT.sumar({},[{movimiento:+20}])).pasoCaminarMs<186);

/* ── mundo simulado: grilla abierta de 60×60 con un muro ── */
const solido=(x,y)=>(x===10&&y>=3&&y<=14)||x<0||y<0||x>=60||y>=60;
function camino(ax,ay,bx,by){            // BFS en 4 direcciones, como el A* del juego
  const ky=(x,y)=>x+','+y, prev=new Map([[ky(ax,ay),null]]), q=[[ax,ay]];
  while(q.length){ const [x,y]=q.shift(); if(x===bx&&y===by) break;
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx=x+dx,ny=y+dy; if(solido(nx,ny)||prev.has(ky(nx,ny))) continue; prev.set(ky(nx,ny),[x,y]); q.push([nx,ny]); } }
  if(!prev.has(ky(bx,by))) return null;
  const r=[]; let c=[bx,by]; while(prev.get(ky(c[0],c[1]))){ r.push({x:c[0],y:c[1]}); c=prev.get(ky(c[0],c[1])); } return r.reverse();
}
function mundo(x0,y0){
  const w={x:x0,y:y0,pasos:[],ataques:[],blancos:new Map(),t:0};
  w.io={ pos:()=>({x:w.x,y:w.y}),
    paso:(dx,dy,t,dur)=>{ if(Math.abs(dx)+Math.abs(dy)!==1||solido(w.x+dx,w.y+dy)) return false; w.x+=dx; w.y+=dy; w.pasos.push({dx,dy,t,dur}); return true; },
    camino, objetivo:o=>w.blancos.get(o)||null,
    atacar:(o,info)=>w.ataques.push({o,info,t:w.t}), recoger:()=>{ w.recogio=true; } };
  return w;
}
function correr(w,c,ms,paso){ paso=paso||16; for(let t=0;t<ms;t+=paso){ w.t+=paso; C.tick(c,w.t); } }
const nuevoC=(w,cfg)=>C.nuevo(Object.assign({io:w.io,ang:0},cfg||{}));

/* ── giro: el ejemplo del documento (mira al norte, se hace clic al este) ── */
{ const w=mundo(20,20), c=nuevoC(w,{ang:Math.PI});            // mirando al norte
  C.ir(c,w.x+8,w.y,w.t);                                       // clic al este
  probar('al ordenar ir al este desde el norte, empieza girando (no camina todavía)', c.estado==='giro');
  const angs=[]; let andoDuranteGiro=false;
  while(c.estado==='giro'){ w.t+=16; C.tick(c,w.t); angs.push(c.ang); if(w.pasos.length) andoDuranteGiro=true; if(w.t>3000) break; }
  probar('mientras gira no se desplaza', !andoDuranteGiro&&w.pasos.length===0);
  probar('gira de forma progresiva (muchos ángulos intermedios, sin saltos de más de 12°)', angs.length>8&&angs.every((a,i)=>i===0||Math.abs(C.norm(a-angs[i-1]))<0.21));
  probar('gira por el lado corto (norte→este: 90°, todos los ángulos entre π/2 y π)', angs.every(a=>a>=Math.PI/2-0.01&&a<=Math.PI+0.01));
  probar('al terminar el giro mira al este y empieza a caminar', Math.abs(c.ang-Math.PI/2)<0.05&&(c.estado==='caminar'||c.estado==='correr'));
  correr(w,c,600);
  probar('después del giro avanza hacia el este', w.x>20&&w.y===20);
}
/* giro de 180 vs de 90: el más largo tarda más; la agilidad lo acorta */
{ const dur=(ang0,ang1,at)=>{ const w=mundo(20,20), c=nuevoC(w,{ang:ang0,atributos:at}); C.girarA(c,ang1,0); return c.durMs; };
  probar('un giro de 180° dura el doble que uno de 90°', Math.abs(dur(0,Math.PI)/dur(0,Math.PI/2)-2)<0.05);
  probar('con más agilidad el giro dura menos', dur(0,Math.PI,{agilidad:100})<dur(0,Math.PI,{agilidad:50}));
  probar('el giro cruza el ±π por el lado corto (170° → -170° = 20°)', (()=>{ const w=mundo(20,20), c=nuevoC(w,{ang:170*Math.PI/180}); C.girarA(c,-170*Math.PI/180,0); return Math.abs(c.angHasta-c.angDesde-20*Math.PI/180)<1e-6; })());
}
/* ── ocho direcciones ── */
probar('las ocho direcciones salen del ángulo', C.ochoDe(0)==='sur'&&C.ochoDe(Math.PI/4)==='sureste'&&C.ochoDe(Math.PI/2)==='este'&&C.ochoDe(Math.PI*0.75)==='noreste'&&C.ochoDe(Math.PI)==='norte'&&C.ochoDe(-Math.PI*0.75)==='noroeste'&&C.ochoDe(-Math.PI/2)==='oeste'&&C.ochoDe(-Math.PI/4)==='suroeste');
probar('hacia dónde se mira por (dx,dy)', C.ochoDe(C.angDe(1,0))==='este'&&C.ochoDe(C.angDe(0,-1))==='norte'&&C.ochoDe(C.angDe(1,1))==='sureste'&&C.ochoDe(C.angDe(-1,-1))==='noroeste');
probar('el servidor sólo entiende cuatro: se da la más cercana', C.cuatroDe(C.angDe(1,0.2))==='este'&&C.cuatroDe(C.angDe(0.1,-1))==='norte');

/* ── caminar: aceleración, marcha, desaceleración, parada ── */
{ const w=mundo(20,20), c=nuevoC(w);
  C.ir(c,20,32,w.t);   // 12 metros al sur (ya mira al sur: sin giro)
  correr(w,c,8000);
  const d=w.pasos.map(p=>p.dur), marcha=k50.pasoCaminarMs;
  probar('llega a destino y se detiene en reposo', w.x===20&&w.y===32&&c.estado==='reposo');
  probar('da exactamente los pasos del camino (12)', w.pasos.length===12);
  probar('arranca despacio: el primer paso dura más que la marcha', d[0]>marcha*1.5);
  probar('acelera hasta la marcha en el medio', d[5]===marcha&&d[6]===marcha);
  probar('frena al final: el último paso dura más que la marcha', d[11]>marcha*1.5);
  probar('la aceleración es gradual (cada paso no más lento que el anterior en la subida)', d[0]>=d[1]&&d[1]>=d[2]&&d[2]>=d[3]);
  probar('cada paso se pide en el instante exacto del anterior más su duración (continuo)', w.pasos.every((p,i)=>i===0||p.t===w.pasos[i-1].t+w.pasos[i-1].dur));
  const w2=mundo(20,20), c2=nuevoC(w2); C.ir(c2,20,50,w2.t); correr(w2,c2,200);
  probar('un clic lejano corre (30 m ≥ umbral)', c2.estado==='correr'&&w2.pasos[0].dur>0);
  const marchaCorrer=k50.pasoCorrerMs; correr(w2,c2,3000);
  probar('corriendo los pasos duran menos que caminando', w2.pasos.some(p=>p.dur===marchaCorrer)&&marchaCorrer<marcha);
}
/* ── detenerse sin deslizarse ── */
{ const w=mundo(20,20), c=nuevoC(w); C.ir(c,20,24,w.t); correr(w,c,5000); const n=w.pasos.length; correr(w,c,2000);
  probar('detenido no se desplaza más (sin deslizar en reposo)', c.estado==='reposo'&&w.pasos.length===n);
}
/* ── una orden nueva reemplaza a la anterior ── */
{ const w=mundo(20,20), c=nuevoC(w); C.ir(c,20,40,w.t); correr(w,c,1500); C.ir(c,32,w.y,w.t); correr(w,c,300);
  probar('un clic en otro lugar actualiza la orden (cambia de destino)', c.destino&&c.destino.x===32);
  correr(w,c,8000);
  probar('y llega al destino nuevo', w.x===32);
}
/* ── rodea un muro ── */
{ const w=mundo(5,8), c=nuevoC(w); C.ir(c,16,8,w.t); correr(w,c,15000);
  probar('rodea el muro (usa el camino de la grilla) y llega', w.x===16&&w.y===8&&w.pasos.every(p=>!solido(0,0)));
}

/* ── combate por objetivo ── */
{ const w=mundo(20,20), c=nuevoC(w,{ang:0}), e={id:'lobo'};
  w.blancos.set(e,{x:30,y:20,vivo:true});
  C.atacar(c,e,w.t);
  probar('clic en enemigo: se orienta hacia él (gira al este)', c.estado==='giro');
  correr(w,c,6000);
  const ar=C.ARMAS.manos, dist=Math.hypot(30-w.x,20-w.y);
  probar('se acerca hasta su rango de ataque y se detiene', dist<=ar.alcance+1e-9&&dist>0.9);
  probar('mira hacia el enemigo al atacar', Math.abs(C.norm(c.ang-Math.PI/2))<0.25);
  probar('ataca (pide ataque a quien decide) y lo repite mientras siga vivo', w.ataques.length>=3);
  const t0=w.ataques[0].t, t1=w.ataques[1].t;
  probar('el ataque se pide en el momento del impacto, no al empezar', (t1-t0)>=k50.ataqueMs*0.95&&(t1-t0)<=k50.ataqueMs*1.15+40);
  probar('el cliente sólo pide el ataque (con la intención); no calcula daño ni vida del enemigo', w.ataques.every(a=>typeof a.info.golpe==='number')&&w.blancos.get(e).vida===undefined);
  const n=w.ataques.length; w.blancos.get(e).vivo=false; correr(w,c,2500);
  probar('al morir el enemigo deja de atacar y vuelve al reposo', c.estado==='reposo'&&w.ataques.length<=n+0);
}
/* el enemigo se mueve: se actualiza la persecución */
{ const w=mundo(20,20), c=nuevoC(w,{ang:0}), e={}; const b={x:30,y:20,vivo:true}; w.blancos.set(e,b);
  C.atacar(c,e,w.t); correr(w,c,1500); b.x=20; b.y=36; correr(w,c,10000);
  const dist=Math.hypot(b.x-w.x,b.y-w.y);
  probar('si el enemigo se mueve, lo sigue y vuelve a atacar en su nuevo lugar', dist<=C.ARMAS.manos.alcance+1e-9&&w.ataques.length>=1&&w.ataques[w.ataques.length-1].t>w.t-4000);
}
/* armas: alcance y velocidad propios */
{ const w=mundo(20,20), c=nuevoC(w,{ang:0,arma:'lanza'}), e={}; w.blancos.set(e,{x:30,y:20,vivo:true});
  C.atacar(c,e,w.t); correr(w,c,6000);
  const dist=Math.hypot(30-w.x,20-w.y);
  probar('una lanza ataca desde más lejos que las manos', dist>C.ARMAS.manos.alcance&&dist<=C.ARMAS.lanza.alcance+1e-9);
  const w2=mundo(20,20), c2=nuevoC(w2,{ang:0,arma:'daga'}), e2={}; w2.blancos.set(e2,{x:21,y:20,vivo:true});
  C.atacar(c2,e2,w2.t); correr(w2,c2,5000);
  const cic=w2.ataques.length>1?w2.ataques[1].t-w2.ataques[0].t:0;
  probar('una daga ataca más seguido que una espada', cic>0&&cic<k50.ataqueMs*C.ARMAS.espada.ataque);
}
/* ── máquina de estados: acciones incompatibles ── */
{ const w=mundo(20,20), c=nuevoC(w); C.recoger(c,w.t); correr(w,c,200);
  probar('recoger es una acción propia', c.estado==='recoger');
  C.ir(c,25,20,w.t); correr(w,c,100);
  probar('una orden incompatible no corta la acción: queda en espera', c.estado==='recoger'&&c.pendiente&&c.pendiente.t==='ir'&&w.pasos.length===0);
  correr(w,c,1500);
  probar('recoger llama a recoger a la mitad y después atiende la orden en espera', w.recogio===true&&w.x>20);
}
{ const w=mundo(20,20), c=nuevoC(w); C.recibirGolpe(c,w.t,Math.PI/2,10);
  probar('recibir un golpe lleva a golpeado y empuja hacia atrás', c.estado==='golpeado'&&c.retroceso>0);
  correr(w,c,80); const e1=Math.hypot(c.empuje.x,c.empuje.y); correr(w,c,600);
  probar('el empuje aparece y se apaga solo; después vuelve al reposo', e1>0.05&&Math.hypot(c.empuje.x,c.empuje.y)===0&&c.estado==='reposo');
  C.caer(c,w.t); correr(w,c,50);
  probar('caer es una acción', c.estado==='caer');
  C.ir(c,25,20,w.t); correr(w,c,100);
  probar('caído no camina: la orden espera', w.pasos.length===0&&c.pendiente);
  correr(w,c,4000);
  probar('cae, queda tendido, se levanta y entonces atiende lo pendiente', c.estado!=='caer'&&c.estado!=='tendido'&&w.x>20);
}
{ const w=mundo(20,20), c=nuevoC(w); C.morir(c,w.t); correr(w,c,1500);
  probar('morir: cae y permanece muerto', c.estado==='muerto'&&!c.vivo);
  C.ir(c,25,20,w.t); correr(w,c,500);
  probar('un muerto no acepta órdenes', c.estado==='muerto'&&w.pasos.length===0);
  C.recibirGolpe(c,w.t,0,10);
  probar('un muerto no recibe golpes', c.estado==='muerto');
  C.revivir(c,w.t); correr(w,c,200);
  probar('revivir lo hace levantarse', c.estado==='levantarse'&&c.vivo);
  correr(w,c,1200);
  probar('después se levanta del todo y queda en reposo', c.estado==='reposo');
}
{ const w=mundo(20,20), c=nuevoC(w); C.sentarse(c,w.t); correr(w,c,900);
  probar('se sienta y queda sentado', c.estado==='sentado');
  C.ir(c,24,20,w.t); correr(w,c,200);
  probar('sentado, primero se pone de pie', c.estado==='ponerseDePie');
  correr(w,c,5000);
  probar('y después camina hasta el destino', w.x===24);
  C.agacharse(c,w.t); correr(w,c,500);
  probar('se agacha y queda agachado', c.estado==='agachado');
}
{ const w=mundo(20,20), c=nuevoC(w), e={}; w.blancos.set(e,{x:22,y:20,vivo:true});
  C.atacar(c,e,w.t); correr(w,c,500); const e0=c.estado; C.recibirGolpe(c,w.t,Math.PI/2,10);
  probar('recibir un golpe corta el ataque', e0!=='golpeado'&&c.estado==='golpeado'&&!c.blanco);
}
/* ── atributos del equipo cambian el comportamiento ── */
{ const w=mundo(20,20), c=nuevoC(w); C.recalcular(c,{movimiento:50},[{movimiento:+30}]);
  C.ir(c,20,28,w.t); correr(w,c,6000);
  probar('con equipo que sube el movimiento, los pasos duran menos', w.pasos.some(p=>p.dur<k50.pasoCaminarMs));
}
/* ── movimiento LIBRE: metros con decimales, aceleración real, ruta enderezada ── */
function mundoLibre(x0,y0,attr){
  const w={x:x0,y:y0,t:0,muestras:[],pedidos:[],blancos:new Map(),dentroSolido:0};
  const val=(x,y)=>!solido(Math.round(x),Math.round(y));
  w.io={ pos:()=>({x:w.x,y:w.y}),
    mover:(dx,dy)=>{ let nx=w.x+dx, ny=w.y+dy; if(!val(nx,ny)){ if(dx&&val(nx,w.y)) ny=w.y; else if(dy&&val(w.x,ny)) nx=w.x; else return null; } w.x=nx; w.y=ny; return {x:nx,y:ny}; },
    linea:(a,b,c2,d)=>{ const n=Math.max(1,Math.ceil(Math.hypot(c2-a,d-b)/0.25)); for(let i=1;i<=n;i++) if(!val(a+(c2-a)*i/n,b+(d-b)*i/n)) return false; return true; },
    camino, objetivo:o=>w.blancos.get(o)||null, atacar:()=>{}, empezarAtaque:(o)=>w.pedidos.push(o), recoger:()=>{} };
  w.c=C.nuevo({io:w.io,atributos:attr||{}});
  return w;
}
function andar(w,ms,paso){ paso=paso||16; let vmaxVisto=0, prev={x:w.x,y:w.y}; for(let i=0;i<ms;i+=paso){ w.t+=paso; C.tick(w.c,w.t);
  const d=Math.hypot(w.x-prev.x,w.y-prev.y)/(paso/1000); vmaxVisto=Math.max(vmaxVisto,d); w.muestras.push({x:w.x,y:w.y,v:d,t:w.t}); if(solido(Math.round(w.x),Math.round(w.y))) w.dentroSolido++; prev={x:w.x,y:w.y}; } return vmaxVisto; }
{ const w=mundoLibre(20,20); const kk=w.c.calc; C.ir(w.c,30,20,w.t); const pico=andar(w,300);
  probar('marcha libre: arranca de quieto y acelera (a los 300 ms todavía no llegó a la marcha)', pico<kk.vCaminar*0.85&&pico>0);
  const pico2=andar(w,6000);
  probar('llega al destino con decimales y se detiene en reposo', Math.abs(w.x-30)<0.06&&Math.abs(w.y-20)<0.06&&w.c.estado==='reposo');
  probar('la velocidad nunca pasa la de la marcha (vCaminar)', Math.max(pico,pico2)<=kk.vCaminar*1.02);
  probar('la posición no cae en casillas enteras al andar (hay decimales)', w.muestras.some(m=>Math.abs(m.x-Math.round(m.x))>0.1));
  const fin=w.muestras.filter(m=>Math.abs(m.x-30)<1.2&&m.t>w.muestras[0].t+400);
  probar('frena antes de llegar (la velocidad baja cerca del final)', fin.length>2&&fin[fin.length-1].v<kk.vCaminar*0.6);
}
{ const w=mundoLibre(20,20); const kk=w.c.calc; C.ir(w.c,45,20,w.t); const pico=andar(w,8000);
  probar('un destino lejano se corre: se pasa de la marcha de caminar pero no de la de correr', pico>kk.vCaminar*1.15&&pico<=kk.vCorrer*1.02);
  probar('y se llega', Math.abs(w.x-45)<0.06);
}
{ const w=mundoLibre(20,20); C.ir(w.c,35,35,w.t); let largo=0, prev={x:w.x,y:w.y}; for(let i=0;i<9000;i+=16){ w.t+=16; C.tick(w.c,w.t); largo+=Math.hypot(w.x-prev.x,w.y-prev.y); prev={x:w.x,y:w.y}; }
  const eucl=Math.hypot(15,15);
  probar('una diagonal se anda en línea recta (no en escalera): '+largo.toFixed(1)+' m contra '+eucl.toFixed(1)+' euclídeos y 30 por casillas', largo<eucl*1.08&&Math.abs(w.x-35)<0.06);
}
{ const w=mundoLibre(6,8); C.ir(w.c,16,8,w.t); andar(w,12000);
  probar('con un muro de por medio rodea sin entrar nunca en lo sólido', w.dentroSolido===0&&Math.abs(w.x-16)<0.06&&Math.abs(w.y-8)<0.06);
}
{ const a=mundoLibre(20,20,{movimiento:100}), b=mundoLibre(20,20,{movimiento:1}); C.ir(a.c,30,20,0); C.ir(b.c,30,20,0); andar(a,2500); andar(b,2500);
  probar('más movimiento = recorre más en el mismo tiempo', a.x>b.x+1);
}
{ const w=mundoLibre(20,20); C.ir(w.c,40,20,w.t); andar(w,600); const x1=w.x; C.parar(w.c,w.t); andar(w,100);
  probar('parar detiene la marcha libre y queda en reposo', w.c.estado==='reposo'&&Math.abs(w.x-x1)<0.5);
}
{ const w=mundoLibre(20,20), e={}; w.blancos.set(e,{x:28,y:20,vivo:true}); C.atacar(w.c,e,w.t); andar(w,6000);
  probar('persiguiendo se detiene dentro del alcance (sin pisar al blanco) y pide el golpe', w.x>25&&w.x<=28-0.9&&w.pedidos.length>=1);
  probar('el golpe se pide una vez por ciclo, no en cada cuadro', w.pedidos.length>=1&&w.pedidos.length<=Math.ceil(6000/ (w.c.calc.ataqueMs*1.0))+1);
}
/* ── personajes ajenos (los manda el servidor) ── */
{ const w=mundoLibre(20,20), c=w.c; C.externo(c,{ang:Math.PI/2,mov:true,corre:false,salto:true}); C.tick(c,100);
  probar('externo: anda mirando adonde dice el servidor', c.estado==='caminar'&&Math.abs(c.ang-Math.PI/2)<0.01);
  C.externo(c,{ang:Math.PI,mov:true,corre:true}); C.tick(c,150); const a1=c.ang; for(let t=200;t<2000;t+=50) C.tick(c,t);
  probar('externo: gira suave hacia el ángulo nuevo y pasa a correr', a1<Math.PI-0.01&&Math.abs(Math.sin(c.ang))<0.01&&Math.cos(c.ang)<0&&c.estado==='correr');
  C.externo(c,{mov:false}); C.tick(c,2100); probar('externo: se queda quieto cuando el servidor dice que no anda', c.estado==='reposo');
  C.forzarAtaque(c,2200,{ang:Math.PI/2,arma:'espada',ciclo:1000}); C.tick(c,2300);
  probar('un golpe avisado por el servidor se representa con su arma y su duración', c.estado==='atacar'&&c.arma==='espada'&&c.durMs===1000);
  C.tick(c,3300); C.tick(c,3350); probar('y al terminar vuelve a reposo', c.estado==='reposo');
  C.recibirGolpe(c,3400,0,10); probar('un golpe recibido (aviso del servidor) lo deja golpeado', c.estado==='golpeado');
}
console.log(ok.length+' bien, '+mal.length+' mal'); mal.forEach(x=>console.log('  MAL: '+x));
process.exit(mal.length?1:0);
