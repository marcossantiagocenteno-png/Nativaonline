/* Nativa Online — APAREJO DE CELDAS.
   Mueve, dobla y gira el arte de un pack ascii-sprite-v1 SIN cambiarle el estilo: trabaja con las celdas del artista
   (glifo + color de paleta), nunca con una imagen. Así una caída, una agachada o una carrera salen de la misma arquera.
   Un cuadro es {cols,rows,ac,ar,g,c}: g = código del glifo, c = índice de paleta (0 = vacío), (ac,ar) = el punto de los pies.
   La celda mide 7×14 px; las rotaciones se hacen en píxeles y el glifo de trazo se vuelve a elegir según el nuevo ángulo. */
(function(NV){
  const CW=7, CH=14;

  function nuevo(cols,rows,ac,ar){ return {cols:cols,rows:rows,ac:ac,ar:ar,g:new Uint8Array(cols*rows),c:new Uint8Array(cols*rows)}; }

  /* cuadro desde un pack: se decodifica una vez y se guarda en el pack */
  function decodificar(pk,anim,i){
    const clave=anim+'#'+i; pk._dec=pk._dec||{};
    if(pk._dec[clave]) return pk._dec[clave];
    const A=pk.anims[anim], ch=A.chars[i], co=A.color[i];
    const f=nuevo(pk.cols,pk.rows,pk.ancla[0],pk.ancla[1]);
    for(let r=0;r<pk.rows;r++) for(let c=0;c<pk.cols;c++){
      const ix=parseInt(co[r].substr(c*2,2),16); if(!ix) continue;
      f.c[r*pk.cols+c]=ix; f.g[r*pk.cols+c]=ch[r].charCodeAt(c);
    }
    return (pk._dec[clave]=f);
  }

  /* hasta dónde llega la figura: primera y última fila con algo */
  function extremos(f){
    let top=-1, bot=-1;
    for(let r=0;r<f.rows;r++) for(let c=0;c<f.cols;c++) if(f.c[r*f.cols+c]){ if(top<0) top=r; bot=r; break; }
    return {top:top<0?0:top,bot:bot<0?f.rows-1:bot};
  }

  /* el mismo cuadro corrido: sólo cambia dónde se pone, no se copia nada */
  function mover(f,dx,dy){ return {cols:f.cols,rows:f.rows,ac:f.ac-dx,ar:f.ar-dy,g:f.g,c:f.c}; }

  function espejo(f){
    const o=nuevo(f.cols,f.rows,f.cols-1-f.ac,f.ar);
    const sw={47:92,92:47};
    for(let r=0;r<f.rows;r++) for(let c=0;c<f.cols;c++){
      const a=r*f.cols+c, b=r*f.cols+(f.cols-1-c);
      o.c[b]=f.c[a]; o.g[b]=sw[f.g[a]]||f.g[a];
    }
    return o;
  }

  /* inclinación: de la fila r0 (arriba) a la r1 (pies) la figura se corre hasta dxTop celdas, con los pies quietos.
     Las filas altas se corren más (curva suave), como un cuerpo que se inclina desde la cintura. */
  function cizalla(f,r0,r1,dxTop){
    const pad=Math.ceil(Math.abs(dxTop))+2, o=nuevo(f.cols+2*pad,f.rows,f.ac+pad,f.ar);
    for(let r=0;r<f.rows;r++){
      const u=r>=r1?0:r<=r0?1:(r1-r)/(r1-r0), dx=Math.round(dxTop*u*u*(3-2*u));
      for(let c=0;c<f.cols;c++){ const a=r*f.cols+c; if(!f.c[a]) continue; const b=r*o.cols+c+pad+dx; o.c[b]=f.c[a]; o.g[b]=f.g[a]; }
    }
    return o;
  }

  /* agachada: las filas [ra,rb] se juntan a la fracción k de su alto; lo de arriba baja y los pies quedan donde estaban */
  function comprimir(f,ra,rb,k){
    const n=rb-ra+1, quita=Math.round(n*(1-Math.max(0.2,Math.min(1,k)))), n2=n-quita;
    if(quita<=0) return f;
    const o=nuevo(f.cols,f.rows,f.ac,f.ar);
    const copia=(rs,rd)=>{ if(rd<0||rd>=f.rows) return; for(let c=0;c<f.cols;c++){ const a=rs*f.cols+c; if(f.c[a]){ o.c[rd*f.cols+c]=f.c[a]; o.g[rd*f.cols+c]=f.g[a]; } } };
    for(let r=0;r<ra;r++) copia(r,r+quita);
    for(let j=0;j<n2;j++) copia(ra+Math.min(n-1,Math.floor((j+0.5)*n/n2)),ra+quita+j);
    for(let r=rb+1;r<f.rows;r++) copia(r,r);
    return o;
  }

  /* trazo según su ángulo (grados, 0 = horizontal, y hacia arriba) */
  function trazo(a){ a=((a%180)+180)%180; return (a<22.5||a>=157.5)?45:a<67.5?47:a<112.5?124:92; }
  const ANG={124:90,45:0,47:45,92:135};

  /* giro de theta radianes en sentido de las agujas del reloj, alrededor de los pies. El lienzo de salida se ajusta al
     resultado. Se muestrea en píxeles (4 puntos por celda) y gana el glifo que más veces cae; los trazos giran con la figura. */
  function rotar(f,theta,pivC,pivR){
    if(Math.abs(theta)<1e-3) return f;
    const px=(pivC==null?f.ac:pivC)+0.5, py=(pivR==null?f.ar:pivR)+0.5;     // pivote en celdas (centro de la celda de los pies)
    const cs=Math.cos(theta), sn=Math.sin(theta);
    /* las cuatro esquinas del cuadro, giradas, dan el tamaño del lienzo */
    let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
    for(const [cx,cy] of [[0,0],[f.cols,0],[0,f.rows],[f.cols,f.rows]]){
      const X=(cx-px)*CW, Y=(cy-py)*CH, rx=X*cs-Y*sn, ry=X*sn+Y*cs;
      x0=Math.min(x0,rx); x1=Math.max(x1,rx); y0=Math.min(y0,ry); y1=Math.max(y1,ry);
    }
    const ac=Math.ceil(-x0/CW)+1, ar=Math.ceil(-y0/CH)+1, cols=ac+Math.ceil(x1/CW)+2, rows=ar+Math.ceil(y1/CH)+2;
    const o=nuevo(cols,rows,ac,ar), cuenta=new Map();
    const grados=theta*180/Math.PI;
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
      cuenta.clear(); let mejor=0, mn=0, mg=0;
      for(let k=0;k<4;k++){
        const dX=(c-ac+0.25+0.5*(k&1))*CW, dY=(r-ar+0.25+0.5*(k>>1))*CH;      // punto en píxeles, respecto a los pies
        const sX=dX*cs+dY*sn, sY=-dX*sn+dY*cs;                                   // giro inverso
        const sc=Math.floor(px+sX/CW), sr=Math.floor(py+sY/CH);
        if(sc<0||sr<0||sc>=f.cols||sr>=f.rows) continue;
        const a=sr*f.cols+sc; if(!f.c[a]) continue;
        const clave=f.c[a]*256+f.g[a], n=(cuenta.get(clave)||0)+1; cuenta.set(clave,n);
        if(n>mn){ mn=n; mejor=clave; }
      }
      if(mn<1) continue;
      const ix=Math.floor(mejor/256); let g=mejor%256;
      if(ANG[g]!==undefined) g=trazo(ANG[g]-grados);
      o.c[r*cols+c]=ix; o.g[r*cols+c]=g;
    }
    return o;
  }

  /* ---------- colores: la ropa, la piel y el pelo salen de la paleta, no de las celdas ---------- */
  function hls(r,g,b){
    r/=255; g/=255; b/=255; const mx=Math.max(r,g,b), mn=Math.min(r,g,b), l=(mx+mn)/2; let h=0, s=0;
    if(mx!==mn){ const d=mx-mn; s=l>0.5?d/(2-mx-mn):d/(mx+mn);
      h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4; h*=60; }
    return [h,l,s];
  }
  function rgb(h,l,s){
    h=((h%360)+360)%360/360; const q=l<0.5?l*(1+s):l+s-l*s, p=2*l-q, t=x=>{ x=(x+1)%1; return x<1/6?p+(q-p)*6*x:x<0.5?q:x<2/3?p+(q-p)*(2/3-x)*6:p; };
    return s===0?[l*255,l*255,l*255]:[t(h+1/3)*255,t(h)*255,t(h-1/3)*255];
  }
  /* zona de un color de la paleta de la arquera: ropa (verdes), piel (cálidos claros y saturados), pelo/cuero (cálidos
     oscuros), tela clara (neutros claros). Lo demás (cian, grises, oscuros) no se toca. */
  function zona(c){
    const [h,l,s]=hls(c[0],c[1],c[2]);
    if(h>=70&&h<=135&&s>=0.10) return 'ropa';
    if(h>=10&&h<=40&&s>=0.28) return l>=0.36?'piel':'pelo';
    if(h>=20&&h<=55&&s<0.28&&l>=0.34) return 'tela';
    return '';
  }
  /* cfg: {ropa:{h,s,l}, piel:{r,g,b}|tono 0..1, pelo:{r,g,b}, tela:{h,s,l}}; devuelve un pack nuevo con otra paleta */
  function recolorear(pk,cfg){
    cfg=cfg||{};
    const pal=pk.paleta.map(c=>{
      const z=zona(c), [h,l,s]=hls(c[0],c[1],c[2]);
      if(z==='ropa'&&cfg.ropa){ const k=cfg.ropa; return rgb(k.h!=null?k.h+(h-100)*0.35:h,Math.max(0,Math.min(1,l*(k.l==null?1:k.l))),Math.max(0,Math.min(1,s*(k.s==null?2.2:k.s)))); }
      if(z==='tela'&&cfg.tela){ const k=cfg.tela; return rgb(k.h!=null?k.h+(h-36)*0.5:h,Math.max(0,Math.min(1,l*(k.l==null?1:k.l))),Math.max(0,Math.min(1,Math.max(s,0.0)*(k.s==null?1:k.s)+(k.s0||0)))); }
      if(z==='piel'&&cfg.piel){ const k=cfg.piel, f=[k.r/156,k.g/104,k.b/69]; return [Math.min(255,c[0]*f[0]),Math.min(255,c[1]*f[1]),Math.min(255,c[2]*f[2])]; }
      if(z==='pelo'&&cfg.pelo){ const k=cfg.pelo, f=l/0.26; return [Math.min(255,k.r*f),Math.min(255,k.g*f),Math.min(255,k.b*f)]; }
      return c;
    });
    const o=Object.assign({},pk); o.paleta=pal.map(c=>[Math.round(c[0]),Math.round(c[1]),Math.round(c[2])]); o._dec={}; return o;
  }

  NV.aparejo={CW:CW,CH:CH,nuevo:nuevo,decodificar:decodificar,extremos:extremos,mover:mover,espejo:espejo,cizalla:cizalla,
              comprimir:comprimir,rotar:rotar,recolorear:recolorear,zona:zona,trazo:trazo};
})(window.NV);
