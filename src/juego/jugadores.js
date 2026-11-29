/* Nativa Online — JUGADORES: los demás, en el mundo oficial.
   Sólo hace algo con ?oficial (si no, NV.jugadores existe pero no está activo y no cambia nada: modo solitario intacto).

   El personaje propio se mueve en el acto (anticipa); su posición libre (metros con decimales), su ángulo y si corre se mandan cada 50 ms
   mientras cambien. El servidor valida velocidad, tramo y colisión con las reglas del juego y corrige lo que no valga (servidor/presencia.js).
   El combate lo decide el servidor (servidor/combate.js): acá se pide el golpe (J.atacar) y los resultados llegan a NV.mando.alServidor. Los demás jugadores son personajes comunes de NV.personajes, creados con NV.nuevoPersonaje y movidos con
   NV.avanzarPersonaje: el motor de personajes, las animaciones y el dibujo son los de siempre, sin tocarlos.
   Los pasos ajenos llegan con la red a tirones; se encolan y se dan al ritmo del juego (un metro cada 186 ms) para que se vean fluidos.
   Es temporal: cada conexión estrena personaje (id y nombre nuevos) y no hay progreso individual guardado. */
(function(NV){
  const J=NV.jugadores={activo:false,yo:null,remotos:new Map(),alPaso(){},alIniciar(){},bienvenida(){},recibir(){},desconectado(){}};
  if(!(NV.oficial&&NV.oficial.activo)) return;
  J.activo=true;

  const PASO_MS=186;                           // el mismo de jugar.js
  let epoca=0, mia=null, dentro=false, pendiente=null, bucle=false, env=null;      // env: lo último que se le mandó al servidor {x,y,a,c}
  const r2=v=>Math.round(v*100)/100;
  const ANG={sur:0,este:Math.PI/2,norte:Math.PI,oeste:3*Math.PI/2};
  const aviso=t=>{ if(typeof bubble==='function') bubble(t); };
  const enviar=m=>NV.oficial.enviar&&NV.oficial.enviar(m);
  const angPropio=()=>NV.jugadorC?NV.jugadorC.ang:(ANG[facing]||0);

  /* ---------- el personaje propio ---------- */
  /* poner a quien juega donde dice el servidor (al entrar, o cuando lo corrige) */
  J.correcciones=0;                           // cuántas veces el servidor corrigió la posición (lo mira pruebas/chrome-combate.js)
  function colocarMe(p,mensaje){
    J.correcciones++;
    me.x=Math.round(p.x); me.y=Math.round(p.y); if(p.mirando) facing=p.mirando;
    NV.desdeX=undefined; NV.desdeY=undefined;
    NV.fino=(Number.isInteger(p.x)&&Number.isInteger(p.y))?null:{x:p.x,y:p.y};      // con decimales: se queda donde dice el servidor
    if(NV.jugadorC&&p.ang!=null) NV.jugadorC.ang=p.ang;
    mia={x:me.x,y:me.y}; env={x:p.x,y:p.y,a:p.ang==null?angPropio():p.ang,c:0}; if(p.e!==undefined) epoca=p.e;
    if(typeof detenerRuta==='function') detenerRuta();
    if(typeof dejarDeCaminar==='function') dejarDeCaminar();
    if(NV.jugadorC&&NV.control) NV.control.parar(NV.jugadorC,Date.now());          // el servidor corrigió la posición: se cancela la orden en curso
    NV.camDirecta=true; if(typeof programarCuadro==='function') programarCuadro(); setTimeout(()=>{ NV.camDirecta=false; if(typeof programarCuadro==='function') programarCuadro(); },120);
    if(mensaje) aviso(mensaje);
  }
  /* lo llama move() de jugar.js después de cada paso (y después de pisar un umbral) */
  J.alPaso=function(){
    if(!J.activo||!mia||!NV.oficial.listo) return;
    if(NV.escena){ if(!dentro){ dentro=true; enviar({t:'escena',dentro:true}); } return; }
    if(dentro){ dentro=false; mia={x:me.x,y:me.y}; enviar({t:'escena',dentro:false,x:me.x,y:me.y}); return; }
    /* el movimiento (libre o por casillas) lo manda el muestreador de abajo */
  };
  /* cada 50 ms: si la posición, el ángulo o la carrera cambiaron, se manda el estado al servidor (movimiento libre) */
  function muestrear(){
    if(!J.activo||!mia||!NV.oficial.listo||typeof me==='undefined'||NV.escena||dentro||!env) return;
    if(NV.jugadorC&&(NV.jugadorC.vivo===false)) return;
    const f=NV.fino||{x:me.x,y:me.y}, a=angPropio(), c=NV.corriendo?1:0;
    if(Math.hypot(f.x-env.x,f.y-env.y)<0.004&&Math.abs(Math.atan2(Math.sin(a-env.a),Math.cos(a-env.a)))<0.02&&c===env.c) return;
    if(Math.hypot(f.x-env.x,f.y-env.y)>4.5){ enviar({t:'reaparecer'}); env={x:f.x,y:f.y,a:a,c:c}; return; }      // un salto que no es andar (Mayús+R): lo decide el servidor
    enviar({t:'mover',l:1,x:r2(f.x),y:r2(f.y),a:r2(a<0?a+2*Math.PI:a),e:epoca,c:c});
    env={x:r2(f.x),y:r2(f.y),a:a,c:c}; mia={x:me.x,y:me.y};
  }
  setInterval(muestrear,50);
  /* pedir un golpe (el servidor decide) */
  J.atacar=function(id){ if(J.activo&&NV.oficial.listo) enviar({t:'atacar',obj:id}); };
  /* lo que no es un paso (Mayús+R, salir de una cueva por un botón…) se detecta aparte */
  setInterval(()=>{
    if(!J.activo||!mia||!NV.oficial.listo||typeof me==='undefined') return;
    if(!NV.escena&&dentro){ dentro=false; mia={x:me.x,y:me.y}; enviar({t:'escena',dentro:false,x:me.x,y:me.y}); return; }
    if(NV.escena&&!dentro){ dentro=true; enviar({t:'escena',dentro:true}); return; }
  },300);

  /* ---------- los demás ---------- */
  function agregar(j){
    quitar(j.id);
    /* con el motor de cuerpos: el otro jugador es un control "externo" (mando.js): el servidor manda su posición, su ángulo y sus golpes */
    const ent=NV.mando&&NV.mando.remoto?NV.mando.remoto(j,'jugador'):null;
    if(ent){ ent.p._remoto=j.id; ent.p._libre=true; J.remotos.set(j.id,ent.p); if(typeof programarCuadro==='function') programarCuadro(); return; }
    const p=NV.nuevoPersonaje({arte:null,nombre:j.nombre,alto:1.75,x:j.x,y:j.y,mirando:j.mirando||'sur',pasoMs:PASO_MS});
    p._remoto=j.id; p._cola=[]; NV.personajes.push(p); J.remotos.set(j.id,p); if(typeof programarCuadro==='function') programarCuadro();
  }
  function quitar(id){
    const p=J.remotos.get(id); if(!p) return;
    if(p._libre){ NV.mando.quitarRemoto(id); J.remotos.delete(id); if(typeof programarCuadro==='function') programarCuadro(); return; }
    const i=NV.personajes.indexOf(p); if(i>=0) NV.personajes.splice(i,1);
    J.remotos.delete(id); if(typeof programarCuadro==='function') programarCuadro();
  }
  function limpiar(){ for(const id of Array.from(J.remotos.keys())) quitar(id); if(NV.mando&&NV.mando.remotos) for(const id of Array.from(NV.mando.remotos.keys())) NV.mando.quitarRemoto(id); }
  function teletransportar(p,x,y,mirando){ p._cola.length=0; p.x=x; p.y=y; p.desdeX=undefined; p.desdeY=undefined; p.ultimoPaso=0; if(mirando) p.mirando=mirando; }

  /* un lazo propio, sólo mientras alguien se mueve: da los pasos encolados al ritmo del juego y pide cuadros */
  function lazo(){
    bucle=false; const ahora=Date.now(); let vivo=false;
    for(const p of J.remotos.values()){
      if(p._libre){ if(ahora-(p.ultimoPaso||0)<(p.pasoMs||120)+120) vivo=true; continue; }
      if(p._cola.length){
        p.pasoMs=p._cola.length>=3?110:PASO_MS;                    // si se atrasó, apura un poco para alcanzar
        if(ahora-(p.ultimoPaso||0)>=p.pasoMs-8){
          const s=p._cola.shift(), dx=s.x-p.x, dy=s.y-p.y;
          if(Math.abs(dx)+Math.abs(dy)===1) NV.avanzarPersonaje(p,dx,dy,ahora); else teletransportar(p,s.x,s.y,s.mirando);
        }
      }
      if(p._cola.length||ahora-(p.ultimoPaso||0)<p.pasoMs+60) vivo=true;
    }
    if(typeof programarCuadro==='function') programarCuadro();
    if(vivo) despertar();
  }
  function despertar(){ if(!bucle){ bucle=true; requestAnimationFrame(lazo); } }

  /* ---------- lo que llega del servidor ---------- */
  J.bienvenida=function(m){
    limpiar(); J.yo=m.yo||null; dentro=false;
    for(const j of (m.jugadores||[])) agregar(j);
    for(const e of (m.enemigos||[])) if(NV.mando&&NV.mando.remoto) NV.mando.remoto(e,'enemigo');
    if(J.yo&&NV.mando&&NV.mando.aplicarYo) NV.mando.aplicarYo(J.yo);
    if(J.yo){ if(NV.oficial.listo) colocarMe(J.yo); else pendiente=J.yo; }
  };
  J.alIniciar=function(){ if(pendiente){ const p=pendiente; pendiente=null; colocarMe(p); } };
  J.desconectado=function(){ limpiar(); J.yo=null; dentro=false; };
  J.recibir=function(m){
    switch(m.t){
      case 'j+': if(m.j&&(!J.yo||m.j.id!==J.yo.id)) agregar(m.j); break;
      case 'j-': quitar(m.id); break;
      case 'mov': {
        const p=J.remotos.get(m.id); if(!p) break;
        if(p._libre){ NV.mando.moverRemoto(m.id,m.x,m.y,m.ang,m.c,m.salto); despertar(); break; }
        p.mirando=m.mirando||p.mirando;
        if(m.salto) teletransportar(p,m.x,m.y,m.mirando); else p._cola.push({x:m.x,y:m.y,mirando:m.mirando});
        despertar(); break; }
      case 'atq': case 'atq-no': case 'golpe': case 'muerte': case 'renace': case 'ens': case 'eq':
        if(NV.mando&&NV.mando.alServidor) NV.mando.alServidor(m);
        if(typeof programarCuadro==='function') programarCuadro();
        break;
      case 'pos':
        colocarMe(m,m.motivo==='obra'?'El suelo cambió bajo tus pies: te llevaron a un lugar libre.'
                  :m.motivo==='escena'||m.motivo==='inicio'?null
                  :'Algo te frenó en el camino.');
        break;
    }
  };
})(window.NV);
