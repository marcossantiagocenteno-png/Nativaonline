// Combate oficial del servidor, sin red: reloj simulado, colisión real. El cliente sólo pide; el servidor decide.
const {cargarMundo}=require('../servidor/cargar-mundo.js');
const {crearPresencia}=require('../servidor/presencia.js');
const {crearCombate}=require('../servidor/combate.js');
let bien=0,mal=0; const ok=(c,t)=>{ if(c) bien++; else { mal++; console.log('MAL:',t); } };
const NV=cargarMundo(); let reloj=10000;
const azarFijo=v=>()=>v;                       // azar controlado: 0.9 = no esquiva, daño medio
function montar(op){
  const P=crearPresencia({NV,ahora:()=>reloj,aleatorio:(()=>{ let s=7; return ()=>{ s=(s*16807)%2147483647; return s/2147483647; }; })()});
  const msgs=[], privados=[];
  const C=crearCombate(Object.assign({NV,presencia:P,ahora:()=>reloj,azar:azarFijo(0.9),emitir:m=>msgs.push(m),aCliente:(id,m)=>privados.push([id,m])},op||{}));
  const avanzar=(ms,paso)=>{ paso=paso||50; for(let i=0;i<ms;i+=paso){ reloj+=paso; C.tick(reloj); } };
  const jugador=perfil=>{ const j=P.entrar(perfil); C.alEntrar(j,perfil); return j; };
  return {P,C,msgs,privados,avanzar,jugador,de:t=>msgs.filter(m=>m.t===t)};
}
const juntar=(j,o,d)=>{ o.x=j.x+d; o.y=j.y; };            // coloca al enemigo a d metros al este del jugador

/* ---- un jugador pega a un enemigo ---- */
{
  const M=montar({enemigos:[{x:ini().x+6,y:ini().y+6,ia:false}]}); const e=M.C.enemigo('e1'), j=M.jugador();
  ok(M.C.enemigos().length===1&&M.C.enemigos()[0].v===1,'hay un enemigo, con la vida entera');
  juntar(j,e,5); let r=M.C.atacar(j.id,'e1',reloj); ok(r.rechazo==='lejos','a 5 m con las manos: lejos (decide el servidor, no el cliente)');
  ok(M.de('atq').length===0,'y no se avisa de ningún golpe');
  juntar(j,e,1.2); r=M.C.atacar(j.id,'e1',reloj); ok(r.ok&&M.de('atq').length===1,'a 1,2 m se acepta y se avisa a todos que empieza el golpe');
  ok(M.de('atq')[0].arma==='manos'&&Math.abs(M.de('atq')[0].ang-Math.PI/2)<0.01,'el golpe sale hacia el blanco (este = π/2)');
  ok(M.C.atacar(j.id,'e1',reloj+10).rechazo==='pronto','otro golpe antes de terminar el ciclo: se rechaza (ritmo del servidor)');
  ok(M.de('golpe').length===0,'el daño no ocurre al pedir el golpe, sino en el impacto');
  M.avanzar(300); ok(M.de('golpe').length===0,'a los 300 ms todavía no cayó el impacto (las manos pegan a la mitad del ciclo)');
  M.avanzar(300); const g=M.de('golpe');
  ok(g.length===1&&g[0].a===j.id&&g[0].o==='e1'&&!g[0].esq&&g[0].vivo,'cae el impacto y el servidor lo anuncia');
  ok(Math.abs(g[0].v-0.89)<0.011&&Math.abs(e.vida-89)<0.01,'un puñetazo base le saca 11 de 100 con ese azar (decidido por el servidor)');
  ok(e.estado==='golpeado','el golpeado queda en recuperación');
  M.avanzar(500); ok(e.estado==='vivo','y se recupera pasada su recuperación');
  ok(M.C.atacar(j.id,'e1',reloj).ok,'terminado el ciclo se puede golpear otra vez');
}
/* ---- esquiva: el azar lo pone el servidor ---- */
{
  const M=montar({azar:azarFijo(0.01),enemigos:[{x:ini().x+6,y:ini().y+6,ia:false}]}); const e=M.C.enemigo('e1'), j=M.jugador(); juntar(j,e,1);
  M.C.atacar(j.id,'e1',reloj); M.avanzar(1000);
  ok(M.de('golpe')[0].esq===true&&e.vida===e.vidaMax,'con azar bajo el enemigo esquiva y no pierde vida');
}
/* ---- el blanco se aleja antes del impacto ---- */
{
  const M=montar({enemigos:[{x:ini().x+6,y:ini().y+6,ia:false}]}); const e=M.C.enemigo('e1'), j=M.jugador(); juntar(j,e,1);
  M.C.atacar(j.id,'e1',reloj); M.avanzar(100); e.x+=6; M.avanzar(900);
  ok(M.de('golpe').length===1&&M.de('golpe')[0].fallo===true&&e.vida===e.vidaMax,'si se aleja antes del impacto, el golpe no llega');
}
/* ---- el arma y los atributos cambian el resultado (mismas fórmulas) ---- */
{
  const M=montar({enemigos:[{x:ini().x+6,y:ini().y+6,ia:false}]}); const e=M.C.enemigo('e1');
  const j=M.jugador({atributos:{fuerza:80},equipo:{mano_d:'espada_hierro'}}); juntar(j,e,1.7);
  ok(j.arma==='espada'&&j.k.golpe>10,'la espada y la fuerza 80 se aplican a quien entra');
  ok(M.C.atacar(j.id,'e1',reloj).ok,'la espada llega a 1,7 m');
  M.avanzar(1400); ok(e.vida<100-16,'y pega más que las manos ('+(100-e.vida)+' contra 10)');
  const M2=montar({enemigos:[{x:ini().x+6,y:ini().y+6,ia:false}]}); const j2=M2.jugador({equipo:{mano_d:'daga_hierro'}}), e2=M2.C.enemigo('e1'); juntar(j2,e2,1.6);
  juntar(j2,e2,2.2); ok(M2.C.atacar(j2.id,'e1',reloj).rechazo==='lejos','la daga no llega a 2,2 m (alcance 1,3 + tolerancia 0,6)');
  juntar(j2,e2,1.8); ok(M2.C.atacar(j2.id,'e1',reloj).ok,'y a 1,8 m sí (dentro de la tolerancia de la red)');
}
/* ---- datos que el cliente no puede falsear ---- */
{
  const M=montar({enemigos:[{x:ini().x+6,y:ini().y+6,ia:false}]}); const j=M.jugador(), e=M.C.enemigo('e1'); juntar(j,e,1);
  ok(M.C.atacar(j.id,'zzz',reloj).rechazo==='sin-blanco','un blanco que no existe se rechaza');
  ok(M.C.atacar(j.id,j.id,reloj).rechazo==='si-mismo','no se puede atacar uno mismo');
  ok(M.C.atacar('inventado','e1',reloj).rechazo==='muerto','quien no existe no ataca');
  const j2=M.jugador(); ok(M.C.atacar(j.id,j2.id,reloj).rechazo==='pvp','entre jugadores no se pega mientras el PvP esté apagado');
}
/* ---- muerte, reaparición y movimiento ---- */
{
  const M=montar({enemigos:[{x:ini().x+6,y:ini().y+6,ia:false,atributos:{fuerza:1}}]}); const e=M.C.enemigo('e1'), j=M.jugador({atributos:{fuerza:100}}); juntar(j,e,1);
  ok(e.vidaMax<70,'con fuerza 1 el enemigo aguanta poco ('+e.vidaMax+')');
  let golpes=0; while(e.estado!=='muerto'&&golpes<30){ if(M.C.atacar(j.id,'e1',reloj).ok) golpes++; M.avanzar(1100); }
  ok(e.estado==='muerto'&&golpes>=1&&golpes<=8,'tras '+golpes+' golpes muere');
  ok(M.de('muerte').length===1&&M.de('muerte')[0].id==='e1','se avisa la muerte a todos');
  ok(M.de('golpe').slice(-1)[0].vivo===false&&M.de('golpe').slice(-1)[0].v===0,'el último golpe dice que no sobrevive');
  ok(M.C.atacar(j.id,'e1',reloj).rechazo==='sin-blanco','un muerto no se puede atacar');
  M.avanzar(15500); ok(e.estado==='vivo'&&e.vida===e.vidaMax&&M.de('renace').some(m=>m.id==='e1'),'el enemigo renace a los 15 s con la vida entera');
}
{
  const M=montar({pvp:true}); const a=M.jugador({atributos:{fuerza:100},equipo:{mano_d:'espada_hierro'}}), b=M.jugador({atributos:{fuerza:1}});
  b.x=a.x+1; b.y=a.y; b.vida=5; const e0=b.epoca;
  ok(M.C.atacar(a.id,b.id,reloj).ok,'con PvP encendido un jugador puede atacar a otro');
  M.avanzar(1500);
  ok(b.estado==='muerto'&&M.de('muerte').some(m=>m.id===b.id),'el servidor decide que b murió');
  ok(M.P.moverLibre(b.id,b.x+0.2,b.y,null,b.epoca,reloj,false).rechazo==='inmovil','un muerto no se mueve (lo rechaza el movimiento libre)');
  M.avanzar(6200); ok(b.estado==='vivo'&&b.vida===b.vidaMax&&M.de('renace').some(m=>m.id===b.id),'a los 6 s renace');
  ok(M.privados.some(([id,m])=>id===b.id&&m.t==='pos'&&m.motivo==='renace'&&m.e>e0),'y su cliente recibe la posición verdadera con época nueva');
}
/* ---- golpeado: no se mueve durante la recuperación y se interrumpe su golpe ---- */
{
  const M=montar({pvp:true}); const a=M.jugador(), b=M.jugador(); b.x=a.x+1; b.y=a.y; a.x=a.x; 
  M.C.atacar(a.id,b.id,reloj); M.avanzar(100);               // a empieza un golpe (su impacto cae a los 450 ms)
  M.C.atacar(b.id,a.id,reloj); M.avanzar(400);               // b empieza el suyo 100 ms después (impacto a los 550 ms)
  ok(b.vida<b.vidaMax&&b.estado==='golpeado','el golpe de a llega primero y deja golpeado a b');
  M.avanzar(300); ok(a.vida===a.vidaMax,'y interrumpe el golpe de b: el suyo nunca cae');
  const r=M.P.moverLibre(b.id,b.x+0.1,b.y,null,b.epoca,reloj,false);
  ok(r.rechazo==='inmovil'||b.estado==='vivo','mientras está golpeado no se mueve');
}
/* ---- enemigos con IA: persiguen, atacan y matan por las mismas reglas ---- */
{
  const M=montar({enemigos:[{x:ini().x+5,y:ini().y,atributos:{fuerza:90}}]}); const j=M.jugador(), e=M.C.enemigo('e1');
  j.x=e.x-6; j.y=e.y;
  M.avanzar(200); const d0=Math.hypot(e.x-j.x,e.y-j.y);
  M.avanzar(2500); const d1=Math.hypot(e.x-j.x,e.y-j.y);
  ok(d1<d0,'un enemigo a la vista se acerca al jugador ('+d0.toFixed(1)+' → '+d1.toFixed(1)+' m)');
  M.avanzar(6000);
  ok(M.de('atq').some(m=>m.id==='e1')&&M.de('golpe').some(m=>m.a==='e1'&&m.o===j.id),'el enemigo ataca al jugador con la misma regla de golpe');
  ok(j.vida<j.vidaMax,'y le saca vida (decide el servidor)');
  ok(M.de('ens').length>0,'los movimientos del enemigo se difunden');
}
/* ---- enemigo que no ve a nadie vuelve a su sitio ---- */
{
  const M=montar({enemigos:[{x:ini().x+5,y:ini().y}]}); const e=M.C.enemigo('e1'); e.x+=4;
  M.avanzar(6000); ok(Math.hypot(e.x-e.sx,e.y-e.sy)<0.2,'sin nadie a la vista vuelve a donde nació');
}
function ini(){ return NV.panel(0,0).inicio; }
console.log(bien+' bien, '+mal+' mal'); process.exit(mal?1:0);
