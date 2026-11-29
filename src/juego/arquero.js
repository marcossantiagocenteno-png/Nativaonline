/* Nativa Online — el ARQUERO: el pack de glifos de Marcos dibujado tal cual.
   Los glifos y colores vienen del artista (src/arte/arquero.js, hecho con taller/pack2glifos.py) y no se reconvierten por
   brillo: una celda del pack es una celda del mundo. Es el aspecto por defecto del jugador mientras no haya más arte.
   Regla de color del pack: letra = color*1,6+34, fondo = color*0,32, y luego la luz del personaje.
   Direcciones: el pack trae cuatro (frente, espalda, izquierda, derecha). Es el aspecto por defecto del jugador (el que
   Marcos trabajó en otra herramienta); ?motor=cuerpo usa el cuerpo por código y ?sinmuneco ninguno de los dos. */
(function(NV){
  let activo=false;
  /* Ya no es el aspecto por defecto: el motor nuevo (cuerpo + control + equipo) trae cuerpos propios con ocho direcciones. La arquera de Marcos sigue disponible con ?arquera (sólo cuatro direcciones). */
  try{ const q=location.search||''; activo=/[?&]arquera(=|&|$)/.test(q)&&!/[?&]sinmuneco(=|&|$)/.test(q); }catch(err){ /* Node: apagado */ }
  const ESTADO=new WeakMap();
  const FILAS=46;                        // alto con que cuenta el nombre, en filas

  function pack(n,p){
    const pk=NV.PACKS&&NV.PACKS[n||'arquero']; if(!pk||!p||!p.aspecto||!NV.aparejo) return pk;
    /* cada aspecto distinto (piel, pelo, ropa) es el mismo pack con otra paleta; se guarda para no recalcularlo */
    const cfg=cfgDe(p.aspecto), clave=JSON.stringify(cfg);
    pk._var=pk._var||{}; return pk._var[clave]||(pk._var[clave]=NV.aparejo.recolorear(pk,cfg));
  }
  /* aspecto: {ropa:'verde'|'ocre'|'azul'|'rojo'|'morado'|'blanco', tono:0 (clara)…1 (oscura), pelo:'negro'|'castano'|'rubio'} */
  const ROPA={verde:null,ocre:{h:38,l:1.15},azul:{h:215,l:1.1},rojo:{h:2,s:2.6,l:1.05},morado:{h:285,l:1.0},blanco:{h:40,s:0.25,l:2.2}};
  const PELO={negro:{r:46,g:34,b:32},castano:{r:84,g:58,b:40},rubio:{r:150,g:116,b:64},pelirrojo:{r:140,g:62,b:34}};
  function cfgDe(a){
    const c={}, t=a.tono==null?null:Math.max(0,Math.min(1,a.tono));
    if(a.ropa&&ROPA[a.ropa]) c.ropa=ROPA[a.ropa];
    if(t!=null) c.piel={r:Math.round(176-56*t),g:Math.round(128-56*t),b:Math.round(96-50*t)};
    if(a.pelo&&PELO[a.pelo]) c.pelo=PELO[a.pelo];
    return c;
  }

  /* Un personaje es una PILA de packs: p.pack (el cuerpo, 'arquero' si no dice) y p.capas (ropa, armas, pelo…), cada uno con
     su nombre en NV.PACKS y en el mismo formato y rejilla. Se dibujan en orden; una celda de arriba tapa la de abajo. */
  NV.dibujarPack=function(p,andando,P,bc,br,luz){
    if(!NV.put||!NV.fondoArte||!NV.packc) return false;
    const pila=[p.pack||'arquero'].concat(p.capas||[]).map(n=>pack(n,p)).filter(Boolean);
    if(!pila.length) return false;
    let e=ESTADO.get(p); if(!e){ e={fase:Math.floor(Math.random()*8)}; ESTADO.set(p,e); }
    const ahora=Date.now()/1000;
    for(const pk of pila) pintar(pk,p,andando,P,bc,br,luz,e,ahora);
    p._filas=FILAS;
    return true;
  };
  function pintar(pk,p,andando,P,bc,br,luz,e,ahora){
    const q=NV.acciones.cuadro(pk,p,andando,P,ahora), f=q.f, pal=pk.paleta, L=luz, tn=q.tinte, tk=q.k||0;
    const kr=L.r/1.34, kg=L.g/1.34, kb=L.b/1.34, c0=bc-f.ac, r0=br-f.ar;
    for(let r=0;r<f.rows;r++) for(let c=0;c<f.cols;c++){
      const ix=f.c[r*f.cols+c]; if(!ix) continue;
      const rgb=pal[ix-1], g=f.g[r*f.cols+c];
      let br_=rgb[0]*0.32*kr, bg_=rgb[1]*0.32*kg, bb_=rgb[2]*0.32*kb;
      if(tk>0){ br_+=(tn[0]*255*0.32-br_)*tk; bg_+=(tn[1]*255*0.32-bg_)*tk; bb_+=(tn[2]*255*0.32-bb_)*tk; }
      NV.fondoArte(c0+c,r0+r,NV.packc(br_,bg_,bb_));
      if(g!==32){
        let fr=Math.min(255,rgb[0]*1.6+34)*kr, fg=Math.min(255,rgb[1]*1.6+34)*kg, fb=Math.min(255,rgb[2]*1.6+34)*kb;
        if(tk>0){ fr+=(tn[0]*255-fr)*tk; fg+=(tn[1]*255-fg)*tk; fb+=(tn[2]*255-fb)*tk; }
        NV.put(c0+c,r0+r,g,NV.packc(fr,fg,fb));
      }
    }
  }
  /* vestir y crear: NV.arquero.vestir(p,{ropa:'azul',tono:0.4,pelo:'negro'}); p.capas=['nombreDePack',…] pone ropa/armas encima */
  function vestir(p,a){ p.aspecto=Object.assign({},p.aspecto||{},a||{}); return p; }
  function crear(cfg){ const p=NV.nuevoPersonaje?NV.nuevoPersonaje({arte:null,nombre:(cfg&&cfg.nombre)||'',alto:1.75}):{}; p.capas=(cfg&&cfg.capas)||[]; return vestir(p,cfg); }
  NV.arquero={vestir:vestir,crear:crear,ROPA:Object.keys(ROPA),PELO:Object.keys(PELO),activo:()=>activo, activar:v=>{ activo=v!==false; },
              usa:p=>activo&&!p.arte&&!!pack()};
})(window.NV);
