/* Nativa Online — mando: une el control de personajes (control.js) con el juego.
   Reglas en docs/MOTOR-PERSONAJES.md. Sin dependencias ni compilación.

   Hace cuatro cosas, y ninguna decide nada del mundo:
     1. Le da al jugador su CONTROL y su cuerpo (casilla autoritativa = `me`; los pasos pasan por move() de jugar.js,
        que sigue avisando al servidor, y el servidor sigue validando cada uno).
     2. Traduce el clic: sobre un enemigo = atacarlo; sobre el terreno = ir hasta ahí (correr si está lejos o con Mayús).
     3. Mueve a los demás personajes con control (enemigos de prueba) con las mismas reglas que al jugador.
     4. Resuelve los golpes SÓLO en el modo de prueba (solitario con ?campo). En el modo oficial el cliente no resuelve
        nada: pide el ataque y representa lo que el servidor diga (hoy el servidor no tiene enemigos: ver MOTOR-PERSONAJES.md).

   El clic sobre el terreno ya existía (jugar.js: irHacia); acá lo reemplaza por el control, que gira antes de caminar,
   acelera y frena, y puede cambiar de orden a mitad de camino. Las flechas y WASD siguen existiendo sólo con ?teclado. */
(function(NV){
  const C=()=>NV.control, now=()=>Date.now();
  const lista=[];                    // los controlados que no son el jugador: {id,p,ctl,vida,agresivo,casa,proxIA,muertoT}
  let jugador=null;                  // {p,ctl,vida,muertoT}
  const q=(typeof location!=='undefined'&&location.search)||'';
  const CAMPO=/[?&]campo(=|&|$)/.test(q);

  const OFI=()=>!!(NV.oficial&&NV.oficial.activo);
  const libre=(x,y)=>!!NV.sueloEn(x,y)&&!NV.solidoEn(x,y);
  const ocupada=(x,y,salvo)=>{
    if(me&&me.x===x&&me.y===y&&salvo!=='yo') return true;
    for(const e of lista) if(e!==salvo&&e.p.x===x&&e.p.y===y) return true;
    return false;
  };
  function cercana(x0,y0,salvo){
    for(let r=0;r<10;r++) for(let dy=-r;dy<=r;dy++) for(let dx=-r;dx<=r;dx++){
      if(Math.max(Math.abs(dx),Math.abs(dy))!==r) continue;
      if(libre(x0+dx,y0+dy)&&!ocupada(x0+dx,y0+dy,salvo)) return {x:x0+dx,y:y0+dy};
    }
    return {x:x0,y:y0};
  }

  /* ───── el jugador ───── */
  function vestirJugador(p){
    if(!NV.cuerpo||!NV.control) return;
    if(!p.cuerpo) p.cuerpo=NV.cuerpo.nuevo({sexo:'mujer',edad:'adolescente',alto:1.40,peinado:'largo',tono:0.45,pelo:0.3,complexion:'media'});
    p.alto=p.cuerpo.alto; p.atributos=p.atributos||{};
    if(!p.control){
      const ctl=NV.control.nuevo({ang:facing==='norte'?Math.PI:facing==='este'?Math.PI/2:facing==='oeste'?-Math.PI/2:0,atributos:p.atributos,
        io:{
          pos:()=>NV.fino?{x:NV.fino.x,y:NV.fino.y}:{x:me.x,y:me.y},
          mover:(dx,dy)=>NV.moverFino(dx,dy),                           // movimiento libre: metros con decimales (el servidor valida cada tramo)
          linea:(a,b,c2,d)=>NV.lineaLibre(a,b,c2,d),
          paso:(dx,dy,t,dur)=>{ NV.corriendo=jugador&&jugador.ctl.estado==='correr'; return move(dx,dy,t,dur); },
          camino:(ax,ay,bx,by)=>buscarCamino(Math.round(ax),Math.round(ay),Math.round(bx),Math.round(by)),
          objetivo:o=>entidad(o),
          atacar:(o,info)=>combate.golpe(jugador,o,info),
          /* en el modo oficial el golpe se le PIDE al servidor; él decide si llega, cuándo y cuánto */
          empezarAtaque:(o)=>{ if(OFI()&&o&&o.oficial&&NV.jugadores&&NV.jugadores.atacar) NV.jugadores.atacar(o.id); },
          recoger:()=>{ /* aún no hay objetos en el suelo: el gesto se hace igual */ }
        }});
      p.control=ctl; NV.jugadorC=ctl;
      jugador={p:p,ctl:ctl,vida:100,muertoT:0};
      if(yoPendiente) aplicarYo(yoPendiente);
      NV.equipo&&NV.equipo.alCambiar(p);
    }
  }
  const entidad=e=>{
    if(!e||!e.p) return null;
    if(e===jugador) return NV.fino?{x:NV.fino.x,y:NV.fino.y,vivo:jugador.ctl.vivo}:{x:me.x,y:me.y,vivo:jugador.ctl.vivo};
    return {x:e.p.x,y:e.p.y,vivo:e.ctl.vivo};
  };

  /* ───── enemigos y compañeros de prueba ───── */
  function nuevoControlado(cfg){
    const p=NV.nuevoPersonaje({arte:null,nombre:cfg.nombre,alto:1.4,x:cfg.x,y:cfg.y,mirando:'sur'});
    p.cuerpo=NV.cuerpo.nuevo(cfg.cuerpo); p.alto=p.cuerpo.alto; p.atributos=cfg.atributos||{};
    const e={id:cfg.nombre,p:p,vida:100,agresivo:!!cfg.agresivo,casa:{x:cfg.x,y:cfg.y},proxIA:now()+1500,muertoT:0,ctl:null};
    e.ctl=NV.control.nuevo({ang:cfg.ang||0,atributos:p.atributos,io:{
      pos:()=>({x:p.x,y:p.y}),
      paso:(dx,dy,t,dur)=>{
        const nx=p.x+dx, ny=p.y+dy;
        if(!libre(nx,ny)||ocupada(nx,ny,e)) return false;
        p.pasoMs=dur; NV.avanzarPersonaje(p,dx,dy,t); p.mirando=NV.control.cuatroDe(e.ctl.ang); return true;
      },
      camino:(ax,ay,bx,by)=>buscarCamino(ax,ay,bx,by),
      objetivo:o=>entidad(o),
      atacar:(o,info)=>combate.golpe(e,o,info),
      recoger:()=>{}
    }});
    p.control=e.ctl; lista.push(e); NV.personajes.push(p);
    if(cfg.equipo) for(const id of cfg.equipo) NV.equipo.poner(p,id);
    return e;
  }

  /* ───── combate de prueba ─────
     El resultado de un golpe lo decide quien manda sobre el combate. Hoy ese papel lo hace ESTA función, pero sólo en el
     modo de prueba (solitario con ?campo): en ?oficial no existe, y el cliente sólo pide el ataque. Los números (vida, daño)
     nunca llegan al jugador: se ven sólo como reacción del cuerpo. */
  const combate={
    activo:()=>CAMPO&&!(NV.oficial&&NV.oficial.activo),
    golpe(atacante,blanco,info){
      if(!combate.activo()) return;                                 // en el modo oficial: el servidor decide (aún no implementado)
      if(!blanco||blanco.ctl.vivo===false) return;
      const a=atacante===jugador?{x:me.x,y:me.y}:{x:atacante.p.x,y:atacante.p.y};
      const b=blanco===jugador?{x:me.x,y:me.y}:{x:blanco.p.x,y:blanco.p.y};
      const d=Math.hypot(b.x-a.x,b.y-a.y), ar=(C().ARMAS[atacante.ctl.arma]||C().ARMAS.manos);
      if(d>ar.alcance+0.75) return;                                 // se alejó antes del impacto: falla
      const calc=blanco.ctl.calc;
      if(Math.random()<calc.esquiva) return;                        // esquivó
      blanco.vida-=info.golpe*(0.8+0.4*Math.random());
      const desde=C().angDe(a.x-b.x,a.y-b.y);                       // de dónde vino el golpe (visto desde el golpeado)
      C().recibirGolpe(blanco.ctl,now(),desde,info.golpe);
      if(blanco.vida<=0){ blanco.vida=0; blanco.muertoT=now(); C().morir(blanco.ctl,now()); }
    }
  };

  /* ───── cada cuadro ───── */
  function tickIA(e,ahora){
    const ctl=e.ctl;
    if(!ctl.vivo){ if(e.muertoT&&ahora-e.muertoT>7000){ e.vida=100; e.muertoT=0; const c=cercana(e.casa.x,e.casa.y,e); e.p.x=c.x; e.p.y=c.y; e.p.desdeX=undefined; C().revivir(ctl,ahora); } return; }
    if(ahora<e.proxIA) return;
    e.proxIA=ahora+400+Math.random()*500;
    const yo=jugador&&jugador.ctl.vivo?{x:me.x,y:me.y}:null;
    const d=yo?Math.hypot(yo.x-e.p.x,yo.y-e.p.y):1e9;
    if(e.agresivo&&yo&&d<8){ if(ctl.blanco!==jugador) C().atacar(ctl,jugador,ahora); return; }
    if(ctl.blanco&&(!yo||d>=12)){ C().parar(ctl,ahora); }
    if(ctl.estado==='reposo'&&!ctl.blanco&&Math.random()<0.18){
      const c=cercana(e.casa.x+Math.round((Math.random()-0.5)*8),e.casa.y+Math.round((Math.random()-0.5)*8),e);
      C().ir(ctl,c.x,c.y,ahora);
    }
  }
  NV.personajesTick=function(ahora){
    if(!jugador) return;
    /* el jugador: su control, y el rumbo que usa el resto del juego (guardado, mirar, red) sale de su ángulo */
    const j=jugador;
    if(j.ctl.vivo===false&&!j.muertoT) j.muertoT=ahora;
    if(!OFI()&&j.muertoT&&ahora-j.muertoT>6000){ j.muertoT=0; j.vida=100; C().revivir(j.ctl,ahora); }      // en el modo oficial renace cuando el servidor lo dice
    C().tick(j.ctl,ahora);
    facing=C().cuatroDe(j.ctl.ang);
    if(!j.ctl.ruta&&!j.ctl.blanco&&NV.destino&&!(j.ctl.estado==='caminar'||j.ctl.estado==='correr'||j.ctl.estado==='giro')) NV.destino=null;
    NV.corriendo=j.ctl.estado==='correr';
    for(const e of lista){
      if(e.oficial){ if(e.vistoT&&ahora-e.vistoT>260&&e.ctl.movExt) C().externo(e.ctl,{mov:false}); }     // sin mensajes nuevos: quedó quieto
      else tickIA(e,ahora);
      C().tick(e.ctl,ahora);
    }
  };
  NV.personajesActivos=function(){
    if(!jugador) return false;
    if(C().activo(jugador.ctl)) return true;
    const t=now();
    for(const e of lista){
      if(!e.oficial) return true;                                    // la escena de prueba (?campo): siempre en marcha
      if(C().activo(e.ctl)||t-(e.p.ultimoPaso||0)<(e.p.pasoMs||120)+120) return true;
    }
    return false;
  };

  /* ───── el clic ───── */
  /* qué enemigo hay bajo la pantalla (col, fil son celdas de pantalla) */
  function enemigoEn(col,fil){
    const CPM=NV.CPM(), HPM=NV.HPM(), RPM=NV.medidas().RPM, ES=NV.cuerpo?NV.cuerpo.escala():1, t=now();
    let mejor=null, md=1e9;
    for(const e of lista){
      if(!e.ctl.vivo||e.tipo==='jugador') continue;
      const P=NV.posPersonaje(e.p,t), K=e.p.cuerpo?e.p.cuerpo.alto:1.4;
      const alza=Math.round(NV.alturaEn(P.x+0.5,P.y+0.5)*HPM);
      const bc=(P.x-camX)*CPM+CPM/2, br=(P.y-camY)*RPM+RPM-1-alza+(NV.liftFila||0);
      const media=Math.max(3,0.30*K*CPM*ES), alto=1.10*K*HPM*ES;
      if(Math.abs(col-bc)<=media&&fil<=br+2&&fil>=br-alto){
        const d=Math.hypot(col-bc,(fil-(br-alto/2))*0.6);
        if(d<md){ md=d; mejor=e; }
      }
    }
    return mejor;
  }
  /* devuelve true si el clic ya está atendido */
  function clic(col,fil,casilla,shift){
    if(!jugador) return false;
    const t=now(), e=enemigoEn(col,fil);
    if(e){ C().atacar(jugador.ctl,e,t); NV.destino=null; if(typeof hide==='function') hide(); return true; }
    if(Math.abs(casilla.x-me.x)<=1&&Math.abs(casilla.y-me.y)<=1) return false;       // lo de al lado se mira
    let gx=casilla.x, gy=casilla.y;
    if(NV.solidoEn(gx,gy)){
      let h=null;
      for(let r=1;r<=4&&!h;r++) for(let j=-r;j<=r&&!h;j++) for(let i=-r;i<=r;i++){
        if(Math.max(Math.abs(i),Math.abs(j))!==r) continue;
        if(NV.sueloEn(gx+i,gy+j)&&!NV.solidoEn(gx+i,gy+j)){ h={x:gx+i,y:gy+j}; break; }
      }
      if(!h){ bubble('Por ahí no se puede llegar.'); return true; }
      gx=h.x; gy=h.y;
    }
    if(typeof detenerRuta==='function') detenerRuta();
    if(C().ir(jugador.ctl,gx,gy,t,{correr:!!shift})){ NV.destino=jugador.ctl.destino||{x:gx,y:gy}; if(!jugador.ctl.ruta){ bubble('No encuentro cómo llegar hasta ahí.'); NV.destino=null; } }
    return true;
  }

  /* ───── el modo oficial: lo que manda el servidor ─────
     El servidor decide los golpes, el daño, la muerte, los atributos y el equipo (servidor/combate.js). Acá sólo se REPRESENTA:
     cada personaje ajeno (otro jugador, un enemigo) es un control "externo": el servidor dice hacia dónde mira y si anda, y los golpes
     llegan como mensajes. Nada de lo que se hace acá cambia vida, daño ni objetos. */
  let yoPendiente=null;
  const remotos=new Map();                         // id del servidor → entrada de `lista`
  const hash=t=>{ let h=2166136261; for(let i=0;i<t.length;i++){ h^=t.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; };
  /* un cuerpo distinto por jugador (sale del id: todos lo ven igual) */
  function cuerpoDeId(id){
    const h=hash(id), sexo=(h&1)?'mujer':'hombre', pe=sexo==='mujer'?['largo','trenza','coleta']:['corto','coleta','corto'];
    return {sexo:sexo,edad:'adolescente',alto:1.34+((h>>3)%14)/100,complexion:['delgada','media','fuerte'][(h>>6)%3],peinado:pe[(h>>8)%3],tono:0.2+((h>>11)%60)/100,pelo:((h>>17)%90)/100};
  }
  /* el equipo que dice el servidor: se pone en las ranuras y el control recalcula con las mismas fórmulas */
  function aplicarEquipoEn(p,equipo,atributos){
    if(!p.cuerpo||!NV.equipo) return;
    p.atributos=atributos||p.atributos||{};
    const q=Object.assign({},p.cuerpo.puesto);
    for(const k of NV.equipo.RANURAS) if(k!=='base') delete q[k];
    p.cuerpo.puesto=q;
    for(const id of Object.values(equipo||{})) NV.equipo.poner(p,id);
    NV.equipo.alCambiar(p);
  }
  function aplicarYo(yo){
    if(!yo) return;
    if(!jugador){ yoPendiente=yo; return; }
    yoPendiente=null; aplicarEquipoEn(jugador.p,yo.equipo,yo.atributos);
    if(yo.ang!=null&&jugador.ctl.estado==='reposo') jugador.ctl.ang=yo.ang;
  }
  function remoto(info,tipo){
    if(!NV.cuerpo||!NV.control||!NV.cuerpo.activo()) return null;
    quitarRemoto(info.id);
    const esEn=tipo==='enemigo';
    const p=NV.nuevoPersonaje({arte:null,nombre:info.nombre,alto:1.4,x:info.x,y:info.y,mirando:'sur'});
    p.cuerpo=NV.cuerpo.nuevo(esEn?{sexo:'hombre',edad:'adolescente',alto:1.42,complexion:'media',peinado:'coleta',tono:0.8,pelo:0.4}:cuerpoDeId(info.id));
    p.alto=p.cuerpo.alto; p.atributos=info.atributos||{}; p.pasoMs=120;
    const e={id:info.id,p:p,vida:100,tipo:tipo,oficial:true,casa:null,proxIA:0,muertoT:0,ctl:null,vistoT:0};
    e.ctl=NV.control.nuevo({ang:info.ang||0,atributos:p.atributos,io:{pos:()=>({x:p.x,y:p.y}),objetivo:()=>null,atacar:()=>{},camino:()=>null,paso:()=>false,recoger:()=>{}}});
    p.control=e.ctl; NV.control.externo(e.ctl,{ang:info.ang||0,mov:false,salto:true});
    lista.push(e); NV.personajes.push(p); remotos.set(info.id,e);
    aplicarEquipoEn(p,info.equipo,info.atributos);
    if(info.estado==='muerto') NV.control.morir(e.ctl,now());
    return e;
  }
  function quitarRemoto(id){
    const e=remotos.get(id); if(!e) return;
    const i=lista.indexOf(e); if(i>=0) lista.splice(i,1);
    const k=NV.personajes.indexOf(e.p); if(k>=0) NV.personajes.splice(k,1);
    remotos.delete(id);
  }
  /* una posición nueva del servidor: se interpola desde donde se VE ahora hasta ahí, en lo que tarda en llegar la siguiente */
  function moverRemoto(id,x,y,ang,corre,salto){
    const e=remotos.get(id); if(!e) return;
    const p=e.p, t=now();
    if(salto){ p.x=x; p.y=y; p.desdeX=undefined; p.desdeY=undefined; p.ultimoPaso=0; p.segL=1; C().externo(e.ctl,{ang:ang,mov:false,salto:true}); e.vistoT=0; return; }
    const v=NV.posPersonaje(p,t), L=Math.hypot(x-v.x,y-v.y);
    const dt=e.vistoT?Math.max(50,Math.min(300,t-e.vistoT)):120;
    p.desdeX=v.x; p.desdeY=v.y; p.x=x; p.y=y; p.andado=(p.andado||0)+L; p.segL=L||1; p.ultimoPaso=t; p.pasoMs=dt;
    p.mirando=C().cuatroDe(ang==null?e.ctl.ang:ang);
    C().externo(e.ctl,{ang:ang==null?undefined:ang,mov:L>0.004,corre:!!corre});
    if(L>0.004) e.vistoT=t; else if(!e.vistoT) e.vistoT=0;
  }
  const entradaDe=id=>(jugador&&NV.jugadores&&NV.jugadores.yo&&id===NV.jugadores.yo.id)?jugador:remotos.get(id);
  /* lo que el servidor cuenta del combate */
  function alServidor(m){
    const t=now();
    switch(m.t){
      case 'atq': {
        const e=remotos.get(m.id); if(!e) return;                          // el golpe propio ya se está animando (lo pidió este cliente)
        C().forzarAtaque(e.ctl,t,{ang:m.ang,arma:m.arma,ciclo:m.ciclo}); break; }
      case 'atq-no':
        if(jugador&&m.motivo!=='pronto') C().parar(jugador.ctl,t);         // el servidor no lo aceptó: se cancela el intento (en 'pronto' basta con esperar al siguiente ciclo)
        break;
      case 'golpe': {
        const e=entradaDe(m.o); if(!e) return;
        if(!m.esq) C().recibirGolpe(e.ctl,t,C().norm((m.ang||0)+Math.PI),10*(m.f||1));
        if(!m.vivo&&e.ctl.vivo) C().morir(e.ctl,t);
        break; }
      case 'muerte': { const e=entradaDe(m.id); if(e&&e.ctl.vivo) C().morir(e.ctl,t); break; }
      case 'renace': {
        const e=entradaDe(m.id); if(!e) return;
        if(e!==jugador) moverRemoto(m.id,m.x,m.y,e.ctl.ang,false,true);
        C().revivir(e.ctl,t); break; }
      case 'ens':
        for(const q of (m.l||[])){
          const e=remotos.get(q.id); if(!e) continue;
          moverRemoto(q.id,q.x,q.y,q.ang,false,false);
          if(q.e==='muerto'&&e.ctl.vivo) C().morir(e.ctl,t);
        }
        break;
      case 'eq': { const e=entradaDe(m.id); if(e) aplicarEquipoEn(e.p,m.equipo,e.p.atributos); break; }
    }
  }

  /* ───── la escena de prueba (?campo): dos personajes distintos, un enemigo y todo el equipo a mano ───── */
  function montarCampo(){
    if(!CAMPO||!NV.cuerpo||lista.length) return;
    const b=cercana(me.x+6,me.y,null);
    nuevoControlado({nombre:'Aldric',x:b.x,y:b.y,ang:-Math.PI/2,
      cuerpo:{sexo:'hombre',edad:'adolescente',alto:1.48,complexion:'fuerte',peinado:'corto',tono:0.6,pelo:0.15},
      equipo:['armadura_hierro','casco_hierro','espada_hierro','botas_cuero','cinturon_cuero']});
    const m=cercana(me.x-6,me.y+3,null);
    nuevoControlado({nombre:'Mira',x:m.x,y:m.y,ang:Math.PI/2,
      cuerpo:{sexo:'mujer',edad:'adolescente',alto:1.32,complexion:'delgada',peinado:'trenza',tono:0.25,pelo:0.7},
      equipo:['capa_roja','lanza_madera','botas_cuero','guantes_cuero','amuleto']});
    const l=cercana(me.x+3,me.y-9,null);
    nuevoControlado({nombre:'Bandido',x:l.x,y:l.y,ang:0,agresivo:true,
      cuerpo:{sexo:'hombre',edad:'adolescente',alto:1.42,complexion:'media',peinado:'coleta',tono:0.8,pelo:0.4},
      equipo:['armadura_cuero','capucha_cuero','daga_hierro','botas_cuero']});
  }

  NV.mando={vestirJugador:vestirJugador,clic:clic,montarCampo:montarCampo,combate:combate,lista:lista,
    jugador:()=>jugador,campo:CAMPO,nuevoControlado:nuevoControlado,enemigoEn:enemigoEn,
    remoto:remoto,quitarRemoto:quitarRemoto,moverRemoto:moverRemoto,alServidor:alServidor,aplicarYo:aplicarYo,remotos:remotos};

  if(NV.motores) NV.motores.registrar({id:'mando',nombre:'Mando del jugador (clic en terreno o enemigo, enemigos de prueba, combate de prueba)',estado:'integrado',
    archivo:'src/juego/mando.js',prueba:'pruebas/mando.js'});
})(window.NV);
