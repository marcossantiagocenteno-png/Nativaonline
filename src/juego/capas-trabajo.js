/* Nativa Online — el worker de las capas. Hornea piezas fuera del hilo del juego.
   Carga los mismos tres archivos que el juego (no hay un segundo motor) y contesta con celdas ya hechas. */
self.window=self;
(function(){
  const q=self.location.search||'';
  importScripts('capas-geo.js'+q,'capas-cuerpo.js'+q,'capas-hornear.js'+q);
  const H=self.NV.capasHornear;
  self.onmessage=function(e){
    const m=e.data;
    if(m.t==='clip'){ H.registrar(m.clave,m.poses); return; }
    if(m.t==='job'){
      const t0=performance.now(), res=H.hornear(m.job), ms=performance.now()-t0, tr=[];
      for(const r of res){ if(r.sprite){ tr.push(r.sprite.ch.buffer,r.sprite.rgb.buffer,r.sprite.z.buffer); }
        if(r.bloq){ tr.push(r.bloq.dm.buffer,r.bloq.cv.buffer); } }
      self.postMessage({t:'listo',id:m.id,res:res,ms:ms},tr);
    }
  };
})();
