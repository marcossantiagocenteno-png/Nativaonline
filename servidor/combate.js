/* Nativa Online — COMBATE OFICIAL: el servidor decide los golpes. El cliente sólo pide y representa.

   Qué decide el servidor (todo):
     · quién puede atacar a quién (objetivo vivo, no uno mismo; a otros jugadores sólo si `pvp`);
     · alcance (con una tolerancia por la demora de la red), ritmo (un golpe cada ciclo según los atributos y el arma) y estado de quien ataca;
     · el instante del impacto (una fracción del ciclo, según el arma): el golpe se resuelve ENTONCES, con las posiciones de ese momento;
     · esquiva, daño y vida, con las fórmulas de src/juego/atributos.js y las reglas de src/juego/combate.js (el mismo código del cliente);
     · golpeado (se interrumpe lo que hacía y no se mueve durante su recuperación), muerte y reaparición.
   El cliente manda `{t:'atacar',obj}`; el servidor avisa a TODOS lo que pasó:
     atq    {id,obj,arma,ang,ciclo}            alguien empieza un golpe (todos lo ven comenzar)
     atq-no {obj,motivo}                       (sólo a quien pidió) no se pudo: lejos, pronto, muerto…
     golpe  {a,o,esq,v,vivo,ang}               el resultado: esquivó o no, qué fracción de vida le queda (v, sin números absolutos) y si sigue vivo
     muerte {id}   renace {id,x,y,v}           morir y volver
     ens    {l:[{id,x,y,ang,e,v}]}             los enemigos que se movieron
   Los enemigos viven acá: tienen atributos y equipo como cualquiera, siguen al jugador más cercano que esté a la vista y lo atacan por las mismas
   reglas que un jugador (no tienen un camino especial para hacer daño). Con `enemigos:[]` no hay ninguno.

   Tiempo: todo cuelga de un reloj inyectable y de `tick(t)` (cada ~100 ms en el servidor real, a mano en las pruebas): nada usa setTimeout suelto,
   así las pruebas son deterministas. Ningún número del combate llega a la pantalla del jugador (DISENO.md, sección 2). */
'use strict';

const TOL_ATAQUE=0.6, TOL_IMPACTO=1.0;          // metros: lo que se perdona por la demora de la red al pedir el golpe y al caer el impacto
const REAPARECE_JUGADOR_MS=6000, REAPARECE_ENEMIGO_MS=15000;
const VISTA_ENEMIGO=8, SOLTAR_ENEMIGO=16;        // a qué distancia ve a un jugador, y a qué distancia de su sitio deja de perseguir
const AVISO_ENEMIGOS_MS=150;
const PI=Math.PI, r2=v=>Math.round(v*100)/100;
const angHacia=(dx,dy)=>Math.atan2(dx,dy);      // 0 = sur, π/2 = este, π = norte (convenio de control.js)

function crearCombate(op){
  const NV=op.NV, ahora=op.ahora||Date.now, azar=op.azar||Math.random, pres=op.presencia, emitir=op.emitir||(()=>{}), aCliente=op.aCliente||(()=>{});
  const K=NV.combate, pvp=!!op.pvp;
  const rJug=op.reaparecenJugadorMs||REAPARECE_JUGADOR_MS, rEne=op.reaparecenEnemigoMs||REAPARECE_ENEMIGO_MS;
  const E=new Map();                             // enemigos por id
  const cola=[];                                 // acciones diferidas {t, f}
  let tUlt=null, tAviso=0, proximoE=1;
  const despues=(t,f)=>{ cola.push({t,f}); };

  /* ───────── una criatura cualquiera: jugador (de la presencia) o enemigo ───────── */
  const tipoDe=id=>E.has(id)?'enemigo':(pres.get(id)?'jugador':null);
  const ente=id=>E.get(id)||pres.get(id)||null;
  const vivo=e=>!!e&&e.estado!=='muerto'&&!e.oculto;
  function refrescar(e){
    e.k=K.derivar(e.atributos,e.equipo); e.arma=K.armaDe(e.equipo);
    const f=e.vidaMax?Math.max(0,e.vida)/e.vidaMax:1;
    e.vidaMax=e.k.vidaMax; e.vida=e.vidaMax*f;
  }
  const publicaEnemigo=e=>({id:e.id,nombre:e.nombre,x:r2(e.x),y:r2(e.y),ang:r2(e.ang),estado:e.estado,v:r2(Math.max(0,e.vida)/e.vidaMax),equipo:e.equipo||undefined,atributos:e.atributos});

  /* un jugador entra con su personaje (atributos y equipo guardados) o uno nuevo */
  function alEntrar(j,perfil){
    j.atributos=perfil&&perfil.atributos?Object.assign({},perfil.atributos):{};
    j.equipo=K.limpiarEquipo(perfil&&perfil.equipo);
    j.vidaMax=0; j.vida=0; refrescar(j); j.vida=j.vidaMax;         // vida llena al entrar (la vida no se guarda: se empieza entero)
    j.estado='vivo'; j.tListo=0; j.hasta=0; j.golpe=null;
  }
  /* equipo nuevo (ya validado y autorizado por quien llama, p. ej. contra el inventario) */
  function equipar(j,equipo){ j.equipo=K.limpiarEquipo(equipo); refrescar(j); return j.equipo; }

  /* ───────── atacar ───────── */
  function atacar(id,objId,t){
    t=t===undefined?ahora():t;
    const a=ente(id); if(!a||!vivo(a)) return {rechazo:'muerto'};
    const o=ente(objId); if(!o||!vivo(o)) return {rechazo:'sin-blanco'};
    if(o===a) return {rechazo:'si-mismo'};
    const tipoO=tipoDe(objId), tipoA=tipoDe(id);
    if(tipoO==='jugador'&&tipoA==='jugador'&&!pvp) return {rechazo:'pvp'};
    if(tipoO==='enemigo'&&tipoA==='enemigo') return {rechazo:'aliado'};
    if(a.estado==='golpeado') return {rechazo:'golpeado'};
    if(a.estado==='atacando'||t<(a.tListo||0)) return {rechazo:'pronto'};
    const d=Math.hypot(o.x-a.x,o.y-a.y);
    if(!K.llega(a.arma,d,TOL_ATAQUE)) return {rechazo:'lejos'};
    const ciclo=K.cicloMs(a.k,a.arma), imp=K.impactoMs(a.k,a.arma);
    a.estado='atacando'; a.hasta=t+ciclo; a.tListo=t+ciclo; a.ang=angHacia(o.x-a.x,o.y-a.y);
    if(a.mirando!==undefined) a.mirando=cuatro(a.ang);
    const golpe={}; a.golpe=golpe;
    emitir({t:'atq',id:a.id,obj:o.id,arma:a.arma,ang:r2(a.ang),ciclo});
    despues(t+imp,()=>impacto(a,o,golpe));
    despues(t+ciclo,()=>{ if(a.golpe===golpe){ a.golpe=null; if(a.estado==='atacando') a.estado='vivo'; } });
    return {ok:true,ciclo};
  }
  const cuatro=a=>{ a=((a%(2*PI))+2*PI)%(2*PI); return a<PI/4||a>=7*PI/4?'sur':a<3*PI/4?'este':a<5*PI/4?'norte':'oeste'; };

  /* el impacto: se resuelve con lo que haya AHORA (si el golpe se interrumpió, murió alguno o se alejó, no pasa nada) */
  function impacto(a,o,golpe){
    if(a.golpe!==golpe||!vivo(a)||a.estado!=='atacando') return;              // lo interrumpieron (golpeado) o murió
    if(!vivo(o)) return;
    const d=Math.hypot(o.x-a.x,o.y-a.y);
    if(!K.llega(a.arma,d,TOL_IMPACTO)){ emitir({t:'golpe',a:a.id,o:o.id,esq:true,fallo:true,v:r2(Math.max(0,o.vida)/o.vidaMax),vivo:true,ang:r2(a.ang)}); return; }
    const r=K.resolver(a.k,a.arma,o.k,azar(),azar());
    if(r.esquiva){ emitir({t:'golpe',a:a.id,o:o.id,esq:true,v:r2(Math.max(0,o.vida)/o.vidaMax),vivo:true,ang:r2(a.ang)}); return; }
    o.vida-=r.dano;
    if(o.vida<=0) return morir(o,a);
    /* recibe el golpe: se interrumpe lo que hacía y queda un rato sin poder moverse ni atacar */
    const rec=o.k.recuperaMs, t=tUlt==null?ahora():tUlt;
    o.estado='golpeado'; o.golpe=null; o.hasta=t+rec; o.tListo=Math.max(o.tListo||0,t+rec);
    const marca=o.hasta;
    despues(t+rec,()=>{ if(o.estado==='golpeado'&&o.hasta===marca) o.estado='vivo'; });
    emitir({t:'golpe',a:a.id,o:o.id,esq:false,v:r2(o.vida/o.vidaMax),vivo:true,ang:r2(a.ang),f:r2(Math.min(2,Math.max(0.5,a.k.golpe/10)))});
  }
  function morir(o,a){
    o.vida=0; o.estado='muerto'; o.golpe=null;
    emitir({t:'golpe',a:a?a.id:null,o:o.id,esq:false,v:0,vivo:false,ang:a?r2(a.ang):0});
    emitir({t:'muerte',id:o.id});
    const t=tUlt==null?ahora():tUlt;
    if(E.has(o.id)){ despues(t+rEne,()=>renaceEnemigo(o)); }
    else despues(t+rJug,()=>renaceJugador(o.id));
  }
  function renaceJugador(id){
    const j=pres.get(id); if(!j||j.estado!=='muerto') return;                  // se fue, o ya revivió
    j.vida=j.vidaMax; j.estado='vivo'; j.golpe=null; j.tListo=0;
    const r=pres.reaparecer(id,(tUlt==null?ahora():tUlt));               // vuelve cerca del punto de partida (sube la época: el cliente recibe `pos`)
    if(r&&r.ok) aCliente(id,{t:'pos',x:r.j.x,y:r.j.y,mirando:r.j.mirando,e:r.j.epoca,motivo:'renace'});
    const q=pres.get(id); emitir({t:'renace',id,x:r2(q.x),y:r2(q.y),v:1});
  }
  function renaceEnemigo(e){
    e.x=e.sx; e.y=e.sy; e.vida=e.vidaMax; e.estado='vivo'; e.golpe=null; e.tListo=0; e.objetivo=null;
    emitir({t:'renace',id:e.id,x:r2(e.x),y:r2(e.y),v:1});
  }

  /* ───────── enemigos ───────── */
  function crearEnemigo(d){
    const o=d.rel?NV.panel(0,0).inicio:{x:0,y:0}, px=Math.round(o.x+d.x), py=Math.round(o.y+d.y);      // `rel`: relativo al punto de partida del mundo
    const c=pres.cercana(px,py,null)||{x:px,y:py};
    const e={id:'e'+(proximoE++),nombre:d.nombre||'Bandido',x:c.x,y:c.y,sx:c.x,sy:c.y,ang:0,estado:'vivo',oculto:false,
      atributos:Object.assign({},d.atributos||{}),equipo:K.limpiarEquipo(d.equipo),vidaMax:0,vida:0,tListo:0,hasta:0,golpe:null,objetivo:null,ia:d.ia!==false,tMov:0,ultimo:''};
    refrescar(e); e.vida=e.vidaMax; E.set(e.id,e); return e;
  }
  for(const d of (op.enemigos||[])) crearEnemigo(d);

  function pasoEnemigo(e,dt,t){
    /* a quién persigue: el jugador vivo más cercano a la vista; lo suelta si se aleja mucho de donde nació */
    let mejor=null, md=VISTA_ENEMIGO;
    for(const j of pres.todos()){ if(!vivo(j)) continue; const d=Math.hypot(j.x-e.x,j.y-e.y); if(d<md){ md=d; mejor=j; } }
    if(e.objetivo&&vivo(e.objetivo)&&Math.hypot(e.objetivo.x-e.x,e.objetivo.y-e.y)<VISTA_ENEMIGO*1.5&&Math.hypot(e.x-e.sx,e.y-e.sy)<SOLTAR_ENEMIGO) mejor=e.objetivo;
    else if(mejor&&Math.hypot(e.x-e.sx,e.y-e.sy)>=SOLTAR_ENEMIGO) mejor=null;
    e.objetivo=mejor;
    if(e.estado==='golpeado'||e.estado==='atacando') return;
    let meta=mejor?{x:mejor.x,y:mejor.y}:{x:e.sx,y:e.sy}, d=Math.hypot(meta.x-e.x,meta.y-e.y);
    if(mejor){
      const ar=K.ARMAS[e.arma]||K.ARMAS.manos;
      if(d<=ar.alcance*0.9){ const dx=mejor.x-e.x, dy=mejor.y-e.y; e.ang=angHacia(dx,dy); atacar(e.id,mejor.id,t); return; }
    }
    if(d<0.05) return;
    const v=(mejor?e.k.vCaminar:e.k.vCaminar*0.7), paso=Math.min(d,v*dt/1000);
    const ux=(meta.x-e.x)/d, uy=(meta.y-e.y)/d;
    const intentar=(nx,ny)=>pres.libre(Math.round(nx),Math.round(ny));
    let nx=e.x+ux*paso, ny=e.y+uy*paso;
    if(!intentar(nx,ny)){ if(intentar(e.x+ux*paso,e.y)){ nx=e.x+ux*paso; ny=e.y; } else if(intentar(e.x,e.y+uy*paso)){ nx=e.x; ny=e.y+uy*paso; } else return; }
    e.ang=angHacia(nx-e.x,ny-e.y); e.x=nx; e.y=ny;
  }

  /* ───────── el reloj ───────── */
  function tick(t){
    t=t===undefined?ahora():t;
    const dt=tUlt==null?0:Math.min(500,t-tUlt); tUlt=t;
    /* lo diferido que ya toca, en orden de tiempo (lo que se programe durante esto se atiende en la vuelta siguiente si también ya toca) */
    for(let guardia=0;guardia<8;guardia++){
      const vencidas=cola.filter(q=>q.t<=t).sort((a,b)=>a.t-b.t); if(!vencidas.length) break;
      for(const q of vencidas){ cola.splice(cola.indexOf(q),1); q.f(); }
    }
    for(const e of E.values()){ if(e.estado==='muerto'||!e.ia) continue; pasoEnemigo(e,dt,t); }
    if(t-tAviso>=AVISO_ENEMIGOS_MS){
      tAviso=t; const l=[];
      for(const e of E.values()){
        const f=r2(e.x)+','+r2(e.y)+','+r2(e.ang)+','+e.estado;
        if(f!==e.ultimo){ e.ultimo=f; l.push({id:e.id,x:r2(e.x),y:r2(e.y),ang:r2(e.ang),e:e.estado,v:r2(Math.max(0,e.vida)/e.vidaMax)}); }
      }
      if(l.length) emitir({t:'ens',l});
    }
  }

  return {alEntrar,equipar,refrescar,atacar,tick,enemigos:()=>Array.from(E.values()).map(publicaEnemigo),enemigo:id=>E.get(id)||null,
    crearEnemigo,morir,pendientes:()=>cola.length,TOL_ATAQUE,TOL_IMPACTO};
}
module.exports={crearCombate,REAPARECE_JUGADOR_MS,REAPARECE_ENEMIGO_MS};
