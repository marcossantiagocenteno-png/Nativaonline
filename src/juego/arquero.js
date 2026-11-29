/* Nativa Online — el ARQUERO: el pack de glifos de Marcos dibujado tal cual.
   Los glifos y colores vienen del artista (src/arte/arquero.js, hecho con taller/pack2glifos.py) y no se reconvierten por
   brillo: una celda del pack es una celda del mundo. Es el aspecto por defecto del jugador mientras no haya más arte.
   Regla de color del pack: letra = color*1,6+34, fondo = color*0,32, y luego la luz del personaje.
   Direcciones: el pack trae cuatro (frente, espalda, izquierda, derecha). Es el aspecto por defecto del jugador (el que
   Marcos trabajó en otra herramienta); ?motor=cuerpo usa el cuerpo por código y ?sinmuneco ninguno de los dos. */
(function(NV){
  let activo=false;
  try{ const q=location.search||''; activo=!/[?&]sinmuneco(=|&|$)/.test(q)&&!/[?&]motor=cuerpo/.test(q); }catch(err){ /* Node: apagado */ }
  const ESTADO=new WeakMap();
  const DIR={norte:'back',sur:'front',este:'right',oeste:'left'};
  const FILAS=46;                        // alto con que cuenta el nombre, en filas

  function pack(n){ return NV.PACKS&&NV.PACKS[n||'arquero']; }
  function hex(s,i){ return parseInt(s.substr(i*2,2),16); }

  /* el cuadro que toca: andando, por distancia recorrida (los pies no patinan); quieto, por reloj */
  function cuadro(pk,p,andando,P,e,ahora){
    const dir=DIR[p.mirando]||'front';
    if(andando){
      const A=pk.anims['walk_'+dir], rec=(p.andado||0)-1+(P?P.tp:0), ciclo=rec/(p.zancada||5.1);
      return {A:A,i:(((Math.floor(ciclo*A.n))%A.n)+A.n)%A.n};
    }
    const A=pk.anims['idle_'+dir];
    return {A:A,i:Math.floor(ahora*A.fps+e.fase)%A.n};
  }

  /* Un personaje es una PILA de packs: p.pack (el cuerpo, 'arquero' si no dice) y p.capas (ropa, armas, pelo…), cada uno con
     su nombre en NV.PACKS y en el mismo formato y rejilla. Se dibujan en orden; una celda de arriba tapa la de abajo. */
  NV.dibujarPack=function(p,andando,P,bc,br,luz){
    if(!NV.put||!NV.fondoArte||!NV.packc) return false;
    const pila=[p.pack||'arquero'].concat(p.capas||[]).map(pack).filter(Boolean);
    if(!pila.length) return false;
    let e=ESTADO.get(p); if(!e){ e={fase:Math.floor(Math.random()*8)}; ESTADO.set(p,e); }
    const ahora=Date.now()/1000;
    for(const pk of pila) pintar(pk,p,andando,P,bc,br,luz,e,ahora);
    p._filas=FILAS;
    return true;
  };
  function pintar(pk,p,andando,P,bc,br,luz,e,ahora){
    const q=cuadro(pk,p,andando,P,e,ahora);
    const ch=q.A.chars[q.i], co=q.A.color[q.i], pal=pk.paleta, L=luz;
    const kr=L.r/1.34, kg=L.g/1.34, kb=L.b/1.34, c0=bc-pk.ancla[0], r0=br-pk.ancla[1];
    for(let r=0;r<pk.rows;r++){
      const fila=ch[r], cf=co[r];
      for(let c=0;c<pk.cols;c++){
        const ix=hex(cf,c); if(!ix) continue;
        const rgb=pal[ix-1], g=fila.charCodeAt(c);
        NV.fondoArte(c0+c,r0+r,NV.packc(rgb[0]*0.32*kr,rgb[1]*0.32*kg,rgb[2]*0.32*kb));
        if(g!==32) NV.put(c0+c,r0+r,g,NV.packc(Math.min(255,rgb[0]*1.6+34)*kr,Math.min(255,rgb[1]*1.6+34)*kg,Math.min(255,rgb[2]*1.6+34)*kb));
      }
    }
  }
  NV.arquero={activo:()=>activo, activar:v=>{ activo=v!==false; },
              usa:p=>activo&&!p.arte&&!!pack()};
})(window.NV);
