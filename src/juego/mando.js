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
          pos:()=>({x:me.x,y:me.y}),
          paso:(dx,dy,t,dur)=>{ NV.corriendo=jugador&&jugador.ctl.estado==='correr'; return move(dx,dy,t,dur); },
          camino:(ax,ay,bx,by)=>buscarCamino(ax,ay,bx,by),
          objetivo:o=>entidad(o),
          atacar:(o,info)=>combate.golpe(jugador,o,info),
          recoger:()=>{ /* aún no hay objetos en el suelo: el gesto se hace igual */ }
        }});
      p.control=ctl; NV.jugadorC=ctl;
      jugador={p:p,ctl:ctl,vida:100,muertoT:0};
      NV.equipo&&NV.equipo.alCambiar(p);
    }
  }
  const entidad=e=>{
    if(!e||!e.p) return null;
    if(e===jugador) return {x:me.x,y:me.y,vivo:jugador.ctl.vivo};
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
    if(j.muertoT&&ahora-j.muertoT>6000){ j.muertoT=0; j.vida=100; C().revivir(j.ctl,ahora); }
    C().tick(j.ctl,ahora);
    facing=C().cuatroDe(j.ctl.ang);
    if(j.ctl.estado!=='correr'&&j.ctl.estado!=='caminar') NV.corriendo=false;
    if(!j.ctl.ruta&&!j.ctl.blanco&&NV.destino&&!(j.ctl.estado==='caminar'||j.ctl.estado==='correr'||j.ctl.estado==='giro')) NV.destino=null;
    for(const e of lista){ tickIA(e,ahora); C().tick(e.ctl,ahora); }
  };
  NV.personajesActivos=function(){
    if(!jugador) return false;
    if(lista.length) return true;
    return C().activo(jugador.ctl);
  };

  /* ───── el clic ───── */
  /* qué enemigo hay bajo la pantalla (col, fil son celdas de pantalla) */
  function enemigoEn(col,fil){
    const CPM=NV.CPM(), HPM=NV.HPM(), RPM=NV.medidas().RPM, ES=NV.cuerpo?NV.cuerpo.escala():1, t=now();
    let mejor=null, md=1e9;
    for(const e of lista){
      if(!e.ctl.vivo) continue;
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
    jugador:()=>jugador,campo:CAMPO,nuevoControlado:nuevoControlado,enemigoEn:enemigoEn};

  if(NV.motores) NV.motores.registrar({id:'mando',nombre:'Mando del jugador (clic en terreno o enemigo, enemigos de prueba, combate de prueba)',estado:'integrado',
    archivo:'src/juego/mando.js',prueba:'pruebas/mando.js'});
})(window.NV);
