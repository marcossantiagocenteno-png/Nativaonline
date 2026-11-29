/* Nativa Online — VISTA DE DETALLE: el personaje ampliado.
   En el mundo cada celda mide ~3 px y una persona ocupa unas 11 filas: el detalle del cuerpo no cabe. Esta ventana lo
   dibuja con el mismo motor (NV.cuerpo) pero con celdas de 7×14 px y unas 30–45 filas, que es donde el estilo de trazo
   (docs/DISENO.md, "El estilo de trazo") luce. No cambia nada del mundo. Se abre con V y se cierra con Esc o con V.
   Mientras esté abierta las teclas son suyas: ← → giran al personaje, ↑ ↓ cambian el zoom, Espacio alterna reposo/andar. */
(function(NV){
  const CW=7, CH=14;
  const ZOOMS=[[24,'medio'],[40,'cerca'],[56,'muy cerca']];
  let panel=null, lienzo=null, ctx=null, info=null, abierto=false, raf=0;
  const est={dir:0,zoom:1,andar:false,cuerpo:null,sexo:'mujer',peinado:'largo',accion:'reposo',puesto:{},t0:0};
  const ACCIONES=['reposo','correr','atacar:tajo','atacar:golpe','atacar:estocada','atacar:punzada','atacar:disparo','golpeado','recoger','agacharse','caer','tendido','levantarse','sentarse','sentado'];

  function cuerpo(){
    const C=NV.cuerpo; if(!C) return null;
    return C.nuevo({edad:'adolescente',sexo:est.sexo,alto:1.4,peinado:est.peinado,complexion:'media',tono:0.45,pelo:0.3,puesto:est.puesto});
  }
  function boton(texto,al){ const b=document.createElement('button'); b.textContent=texto; b.onclick=al; return b; }
  function selector(op,al,valor){
    const s=document.createElement('select');
    for(const v of op){ const o=document.createElement('option'); o.value=v; o.textContent=v; if(v===valor) o.selected=true; s.appendChild(o); }
    s.onchange=()=>al(s.value); return s;
  }
  function montar(){
    const st=document.getElementById('stage')||document.body;
    panel=document.createElement('div'); panel.id='detalle';
    const cab=document.createElement('div'); cab.id='detCab';
    const t=document.createElement('span'); t.textContent='DETALLE DEL PERSONAJE'; cab.appendChild(t);
    cab.appendChild(boton('×',cerrar)); panel.appendChild(cab);
    const caja=document.createElement('div'); caja.id='detCaja';
    lienzo=document.createElement('canvas'); lienzo.id='detLienzo'; caja.appendChild(lienzo); panel.appendChild(caja);
    const fila=document.createElement('div'); fila.className='fila';
    fila.appendChild(boton('◀',()=>girar(-1))); fila.appendChild(boton('▶',()=>girar(1)));
    const bAnd=boton('reposo',()=>{ est.andar=!est.andar; bAnd.textContent=est.andar?'andar':'reposo'; });
    fila.appendChild(bAnd);
    fila.appendChild(boton('zoom −',()=>{ est.zoom=Math.max(0,est.zoom-1); }));
    fila.appendChild(boton('zoom +',()=>{ est.zoom=Math.min(ZOOMS.length-1,est.zoom+1); }));
    panel.appendChild(fila);
    const f2=document.createElement('div'); f2.className='fila';
    f2.appendChild(selector(NV.cuerpo.SEXOS,v=>{ est.sexo=v; est.cuerpo=cuerpo(); },est.sexo));
    f2.appendChild(selector(NV.cuerpo.PEINADOS,v=>{ est.peinado=v; est.cuerpo=cuerpo(); },est.peinado));
    panel.appendChild(f2);
    /* equipo: se cambia una ranura, el cuerpo es el mismo */
    const f3=document.createElement('div'); f3.className='fila';
    for(const ran of ['casco','torso','mano_d','capa','botas']){
      const ids=['—'].concat(Object.keys(NV.equipo.CAT).filter(id=>NV.equipo.CAT[id].ranura===ran));
      f3.appendChild(selector(ids,v=>{ if(v==='—') delete est.puesto[ran]; else est.puesto[ran]=v; NV.equipo[v==='—'?'quitar':'poner']({cuerpo:est.cuerpo},v==='—'?ran:v); est.cuerpo.puesto=Object.assign({base:'tunica_blanca'},est.puesto); },'—'));
    }
    panel.appendChild(f3);
    const f4=document.createElement('div'); f4.className='fila';
    f4.appendChild(selector(ACCIONES,v=>{ est.accion=v; est.t0=Date.now(); },est.accion));
    panel.appendChild(f4);
    info=document.createElement('div'); info.id='detInfo'; panel.appendChild(info);
    for(const ev of ['keydown','keyup']) panel.addEventListener(ev,e=>e.stopPropagation());
    panel.addEventListener('contextmenu',e=>e.preventDefault());
    st.appendChild(panel); ctx=lienzo.getContext('2d');
  }
  function girar(d){ const n=NV.cuerpo.DIRECCIONES.length; est.dir=(est.dir+d+n)%n; }

  /* ahora mismo ocupa el cuadro: gira suave como en el juego */
  let angVis=0, tUlt=0;
  function dibujar(){
    if(!abierto) return;
    const C=NV.cuerpo, ahora=Date.now()/1000, dt=tUlt?Math.min(0.1,ahora-tUlt):0; tUlt=ahora;
    const meta=C.ANGULOS[C.DIRECCIONES[est.dir]];
    let d=meta-angVis; d-=Math.PI*2*Math.round(d/(Math.PI*2)); angVis+=d*(1-Math.exp(-dt*14));
    const cpm=ZOOMS[est.zoom][0], rpm=Math.max(2,Math.round(cpm/3)), hpm=rpm*1.7;
    const [ac,an]=est.accion.split(':'); const marchando=est.andar||ac==='correr';
    const ciclo=NV.control&&NV.control.DURACION, dur=({atacar:900,golpeado:420,recoger:1100,agacharse:350,caer:700,levantarse:950,sentarse:700}[ac])||1000;
    const u=Math.min(1,((Date.now()-est.t0)%(dur+400))/dur);
    const acc=(ac==='reposo'||ac==='correr')?null:{accion:ac,u:(ac==='tendido'||ac==='sentado')?1:u,anim:an||'golpe',impacto:NV.control.ARMAS[({tajo:'espada',golpe:'manos',estocada:'lanza',punzada:'daga',disparo:'arco'})[an]||'manos'].impacto};
    const q=C.celdas(est.cuerpo,{t:ahora,mov:marchando?1:0,corre:ac==='correr'?1:0,ciclo:(ahora*(ac==='correr'?1.5:1.05))%1,sem:0.3,acc:acc},cpm,hpm,angVis);
    const w=q.cols*CW, h=q.filas*CH;
    if(lienzo.width!==w||lienzo.height!==h){ lienzo.width=w; lienzo.height=h; }
    ctx.clearRect(0,0,w,h);
    ctx.font='11.5px monospace'; ctx.textBaseline='middle'; ctx.textAlign='center';
    for(let r=0;r<q.filas;r++) for(let c=0;c<q.cols;c++){
      const i=r*q.cols+c, gl=q.g[i]; if(!gl) continue;
      const v=q.col[i], R=(v>>16)&255, G=(v>>8)&255, B=v&255, X=c*CW, Y=r*CH;
      /* la regla del pack del arquero: letra = color*1,6+34, fondo = color*0,32 */
      ctx.fillStyle='rgb('+(R*0.32|0)+','+(G*0.32|0)+','+(B*0.32|0)+')'; ctx.fillRect(X,Y,CW,CH);
      ctx.fillStyle='rgb('+Math.min(255,R*1.6+34|0)+','+Math.min(255,G*1.6+34|0)+','+Math.min(255,B*1.6+34|0)+')';
      ctx.fillText(String.fromCharCode(gl),X+CW/2,Y+CH/2);
    }
    info.textContent=C.DIRECCIONES[est.dir]+' · '+ZOOMS[est.zoom][1]+' · '+q.filas+' filas';
    raf=requestAnimationFrame(dibujar);
  }
  function abrir(){
    if(abierto||!NV.cuerpo) return;
    if(!panel) montar();
    if(!est.cuerpo) est.cuerpo=cuerpo();
    abierto=true; tUlt=0; panel.classList.add('show'); raf=requestAnimationFrame(dibujar);
  }
  function cerrar(){ abierto=false; if(panel) panel.classList.remove('show'); cancelAnimationFrame(raf); }
  NV.detalle={abrir,cerrar,abierto:()=>abierto,alternar:()=>abierto?cerrar():abrir()};

  if(typeof addEventListener==='function'){
    addEventListener('keydown',e=>{
      const k=(e.key||'').toLowerCase();
      if(abierto){
        if(k==='escape'||k==='v'){ cerrar(); e.preventDefault(); e.stopPropagation(); }
        else if(k==='arrowleft'){ girar(-1); e.preventDefault(); e.stopPropagation(); }
        else if(k==='arrowright'){ girar(1); e.preventDefault(); e.stopPropagation(); }
        else if(k==='arrowup'){ est.zoom=Math.min(ZOOMS.length-1,est.zoom+1); e.preventDefault(); e.stopPropagation(); }
        else if(k==='arrowdown'){ est.zoom=Math.max(0,est.zoom-1); e.preventDefault(); e.stopPropagation(); }
        else if(k===' '){ est.andar=!est.andar; e.preventDefault(); e.stopPropagation(); }
      } else if(k==='v'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/INPUT|SELECT|TEXTAREA/.test((e.target&&e.target.tagName)||'')){
        abrir(); e.preventDefault();
      }
    },true);     // en captura: antes de que el juego lea las flechas
  }
})(window.NV);
