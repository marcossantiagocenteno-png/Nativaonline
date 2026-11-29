/* Nativa Online — capas, parte 4: el personaje de capas dentro del juego.
   Lee la MISMA pose que el cuerpo viejo (control.js manda el ángulo y la acción; cuerpo.js posar() saca el esqueleto), la
   traduce al esqueleto de las capas y dibuja las celdas ya horneadas. No hay dos motores: la geometría, el sombreado y los
   glifos viven en capas-geo/capas-cuerpo/capas-hornear y corren igual en el juego, en un worker y en las pruebas.

   Qué se guarda y por qué:  una PIEZA horneada (su malla, de un cuadro y una vista) es un sprite de celdas + un resumen de
   profundidad. La clave de cada pieza incluye las piezas de abajo (que la oscurecen) pero no las de arriba: quitar o cambiar
   una prenda sólo hornea esa y las que tiene encima. Las de abajo se reusan tal cual.

   Dieciséis vistas por personaje (theta = ángulo del control). Todo en metros; ningún número llega al jugador. */
(function(root){
'use strict';
const NV=root.NV||(root.NV={});
const G=NV.capasGeo, C=NV.capasCuerpo, H=NV.capasHornear;
const VISTAS=16, PASO=Math.PI/8, COLS=G.COLS, ROWS=G.ROWS, FILAS=46;
const hoy=()=>(typeof performance!=='undefined'?performance.now():Date.now());

let activo=false;
try{ activo=!/[?&](sincapas|muneco)(=|&|$)/.test(location.search||'')&&!/[?&]sinmuneco(=|&|$)/.test(location.search||''); }catch(err){ /* Node: apagado salvo que se active */ }

/* ───────── de la pose del motor a la pose de las capas ───────── */
const fpDe=a=>(a>=0?.38:.45)*Math.max(-1,Math.min(1,a/.62));
function poseLab(m,extra){
  const z=NV.cuerpo.posar(m), K=C.K, P=C.basePose();
  const ank=(a,k)=>[K.HIP_Y-K.L1*Math.cos(a)-K.L2*Math.cos(a-k), K.L1*Math.sin(a)+K.L2*Math.sin(a-k)];
  const aI=ank(z.pierI,z.rodI), aD=ank(z.pierD,z.rodD), bob=K.PIE_Y-Math.min(aI[0],aD[0]);
  P.bob=bob+(extra&&extra.bob||0);
  P.footL=[.040,K.PIE_Y,aI[1]]; P.liftL=aI[0]+bob-K.PIE_Y; P.fpL=fpDe(z.pierI);
  P.footR=[-.040,K.PIE_Y,aD[1]]; P.liftR=aD[0]+bob-K.PIE_Y; P.fpR=fpDe(z.pierD);
  const brazo=(b,ab,co,sx)=>{
    const el=[sx*Math.sin(ab)*K.A1,-Math.cos(b)*Math.cos(ab)*K.A1,Math.sin(b)*Math.cos(ab)*K.A1], f=b+co;
    const wr=[el[0]+sx*Math.sin(ab)*.5*K.A2,el[1]-Math.cos(f)*K.A2,el[2]+Math.sin(f)*K.A2];
    return [sx*K.SH_X+wr[0],K.SH_Y-.002+wr[1],wr[2]];
  };
  P.handL=brazo(z.brazI,z.abreI,z.codoI,1); P.handR=brazo(z.brazD,z.abreD,z.codoD,-1);
  P.yp=-.7*z.giroT; P.yc=z.giroT-P.yp; P.yh=z.giroC; P.lean=z.inclina;
  return P;
}

/* ───────── los clips: una lista de cuadros, cada cuadro una pose ───────── */
const N_CLIP={idle:8,walk:8,run:8,atk:10};
const nDe=k=>k==='idle'?N_CLIP.idle:k==='walk'?N_CLIP.walk:k==='run'?N_CLIP.run:N_CLIP.atk;
const POSES=new Map();
function posesDe(clave){
  let r=POSES.get(clave); if(r) return r;
  const n=nDe(clave), t=clave.split(':'), out=[];
  for(let f=0;f<n;f++){
    if(clave==='idle') out.push(poseLab({t:0,mov:0,ciclo:0,sem:0,corre:0},{bob:.0035*Math.sin(2*Math.PI*f/n)}));
    else if(clave==='walk') out.push(poseLab({t:0,mov:1,ciclo:f/n,sem:0,corre:0}));
    else if(clave==='run') out.push(poseLab({t:0,mov:1,ciclo:f/n,sem:0,corre:1}));
    else out.push(poseLab({t:0,mov:0,ciclo:0,sem:0,corre:0,acc:{accion:'atacar',u:f/(n-1),anim:t[1],impacto:+t[2]}}));
  }
  POSES.set(clave,out); return out;
}

/* ───────── el equipo del motor → las piezas ───────── */
const PIEZA={armadura_cuero:['peto_cuero'],armadura_hierro:['peto_acero','hombreras_acero','faldones_acero'],casco_hierro:['casco_acero'],
  capa_roja:['capa_lino'],botas_cuero:['grebas'],guantes_cuero:['brazales'],cinturon_cuero:['cinto_bolsa'],
  espada_hierro:['espada'],daga_hierro:['daga'],lanza_madera:['lanza'],arco_madera:['arco_espalda'],
  pantalon_bombacho:['pantalon_bombacho'],falda_larga:['falda_larga']};
const PENDIENTE_ID={amuleto:1,capucha_cuero:1};            // sin arte todavía en las capas: no se dibujan, y se dice
function piezasDe(puesto){
  puesto=puesto||{}; const ids=['cuerpo','cabello']; let inferior=null;
  if(puesto.base){ ids.push('camisa'); }
  for(const k of Object.keys(puesto)){ const e=puesto[k], ps=PIEZA[e]; if(!ps) continue; for(const id of ps) ids.push(id); if(C.ITEMS[ps[0]]&&C.ITEMS[ps[0]].slot==='inferior') inferior=ps[0]; }
  if(!inferior&&puesto.base) ids.push('falda_verde');
  const uniq=Array.from(new Set(ids)).filter(id=>C.ITEMS[id]);
  uniq.sort((a,b)=>C.ITEMS[a].z-C.ITEMS[b].z);
  const flags=[]; for(const id of uniq) for(const t of C.ITEMS[id].tags) if(flags.indexOf(t)<0) flags.push(t);
  const sinArte=Object.keys(puesto).map(k=>puesto[k]).filter(e=>PENDIENTE_ID[e]);
  return {ids:uniq,flags:flags,sinArte:sinArte};
}
function fichas(ids,flags){      // "cabello#casco": la pieza más la variante que le impone lo que lleva puesto
  return ids.map(id=>{ const n=C.ITEMS[id].needs.filter(t=>flags.indexOf(t)>=0); return n.length?id+'#'+n.join(''):id; });
}

/* ───────── cachés ───────── */
const CAPAS=new Map();            // clave de pieza → {sprite,bloq}
const COMP=new Map();             // clave de conjunto → {ch,rgb}
const EST={bakes:0,msBake:0,capasHorneadas:0,deDisco:0,hitCapa:0,hitComp:0,compuestos:0,msComponer:0,trabajos:0};
const kBase=(clip,f,v)=>clip+'|'+f+'|'+v;

/* ───────── trabajadores ───────── */
let pool=null, usarWorker=false, ocupados=0, nextId=1;
const PEND=new Map();             // id de trabajo → {job,resolver}
function iniciarPool(){
  if(pool) return;
  pool=[];
  try{
    if(typeof Worker==='undefined'||!/^https?:$/.test(location.protocol)) throw new Error('sin workers');
    const n=Math.max(1,Math.min(4,((navigator.hardwareConcurrency||2)-1)));
    const base=(document.currentScript&&document.currentScript.src)||'', q='?v='+Date.now();
    const url=new URL('src/juego/capas-trabajo.js',location.href).href+q;
    for(let i=0;i<n;i++){ const w=new Worker(url); w.vivo=true; w.ocupado=false; w.clips=new Set();
      w.onmessage=e=>alTerminar(w,e.data); w.onerror=e=>{ w.vivo=false; }; pool.push(w); }
    usarWorker=true;
  }catch(err){ pool=[]; usarWorker=false; }
}
function alTerminar(w,m){
  w.ocupado=false; ocupados--; const p=PEND.get(m.id); PEND.delete(m.id); if(p) p.resolver(m.res,m.ms); bombear();
}

/* ───────── memoria que sobrevive: IndexedDB ─────────
   Lo horneado se guarda para que la próxima vez no haya que volver a hacerlo. El FORMATO se sube cada vez que cambia la geometría,
   el sombreado o los glifos (si no, se vería lo viejo); ?sincache lo apaga. */
const FORMATO='f1';
let BD=null, bdEstado='cerrada', escribir=[], escribiendo=false;
try{ if(/[?&]sincache(=|&|$)/.test(location.search||'')) bdEstado='no'; }catch(err){ bdEstado='no'; }
let alAbrir=[];
function abierta(){ bdEstado=bdEstado==='abriendo'?'no':bdEstado; const q=alAbrir; alAbrir=[]; for(const f of q) f(); }
function abrirBD(){
  if(bdEstado!=='cerrada') return; bdEstado='abriendo';
  try{
    if(typeof indexedDB==='undefined'){ bdEstado='no'; abierta(); return; }
    const rq=indexedDB.open('nativa-capas',1);
    rq.onupgradeneeded=()=>{ rq.result.createObjectStore('c'); };
    rq.onsuccess=()=>{ BD=rq.result; bdEstado='lista'; abierta(); };
    rq.onerror=()=>{ bdEstado='no'; abierta(); };
    rq.onblocked=()=>{ bdEstado='no'; abierta(); };
  }catch(err){ bdEstado='no'; abierta(); }
}
function leerBD(claves){            // → promesa de {clave: {sprite,bloq}} de las que existan
  return new Promise(res=>{
    if(bdEstado!=='lista'){ res({}); return; }
    try{
      const st=BD.transaction('c','readonly').objectStore('c'), out={}; let n=claves.length; if(!n){ res(out); return; }
      for(const k of claves){ const g=st.get(FORMATO+'|'+k); g.onsuccess=()=>{ if(g.result) out[k]=g.result; if(--n===0) res(out); }; g.onerror=()=>{ if(--n===0) res(out); }; }
    }catch(err){ res({}); }
  });
}
function guardarBD(clave,val){
  if(bdEstado==='no') return; escribir.push([clave,val]);
  if(!escribiendo){ escribiendo=true; setTimeout(vaciarBD,400); }
}
function vaciarBD(){
  escribiendo=false; if(bdEstado!=='lista'){ if(bdEstado==='abriendo'||bdEstado==='cerrada'){ escribiendo=true; setTimeout(vaciarBD,500); } return; }
  const lote=escribir.splice(0,200); if(!lote.length) return;
  try{ const st=BD.transaction('c','readwrite').objectStore('c'); for(const [k,v] of lote) st.put(v,FORMATO+'|'+k); }catch(err){ /* sin espacio o sin permiso: sigue sin guardar */ }
  if(escribir.length){ escribiendo=true; setTimeout(vaciarBD,200); }
}
if(typeof document!=='undefined') abrirBD();                    // en Node (pruebas) no hay disco
const EVICCION=24000;
function recordar(clave,val){
  CAPAS.set(clave,val);
  if(CAPAS.size>EVICCION){ let n=0; for(const k of CAPAS.keys()){ CAPAS.delete(k); if(++n>=2000) break; } }
}

/* ───────── la cola de trabajos ───────── */
const COLA=[];                    // {clip,f,v,ids,flags,toks,urgente,prio}
const ENCOLADOS=new Set();        // claves de conjunto ya pedidas
let corriendo=0, enMarcha=false;
function hay(clave){ return CAPAS.has(clave); }
function claveCapa(clip,f,v,toks,i){ return kBase(clip,f,v)+'/'+toks.slice(0,i+1).join('+'); }
function faltaDesde(clip,f,v,toks){ for(let i=0;i<toks.length;i++) if(!hay(claveCapa(clip,f,v,toks,i))) return i; return -1; }

function pedir(clip,f,v,ids,flags,prio,otro){
  const toks=fichas(ids,flags), ck=kBase(clip,f,v)+'/'+toks.join('+');
  if(COMP.has(ck)||ENCOLADOS.has(ck)) { if(!otro) subir(ck,prio); return ck; }
  if(faltaDesde(clip,f,v,toks)<0) return ck;
  ENCOLADOS.add(ck);
  const job={clip:clip,f:f,v:v,ids:ids,flags:flags,toks:toks,ck:ck,prio:prio,otro:!!otro};
  if(bdEstado==='cerrada') abrirBD();
  if(bdEstado==='abriendo'){ if(!otro) leyendo++; alAbrir.push(()=>{ if(!otro) leyendo--; bdListoPara(job,otro); }); return ck; }
  bdListoPara(job,otro);
  return ck;
}
function bdListoPara(job,otro){
  const clip=job.clip,f=job.f,v=job.v,toks=job.toks;
  if(bdEstado==='lista'){                                   // ¿ya se hornearon en otra sesión?
    const claves=[]; for(let i=0;i<toks.length;i++){ const c=claveCapa(clip,f,v,toks,i); if(!hay(c)) claves.push(c); }
    if(!otro) leyendo++;
    leerBD(claves).then(r=>{ for(const k in r) CAPAS.set(k,r[k]); EST.deDisco+=Object.keys(r).length; if(!otro) leyendo--; encolar(job); });
  } else encolar(job);
}
let turno=0;
function siguiente(){            // dos de cada tres turnos para lo propio (jugador y su plan), uno para los demás personajes
  const iP=COLA.findIndex(j=>!j.otro), iO=COLA.findIndex(j=>j.otro); turno++;
  if(iP>=0&&(iO<0||turno%3)) return COLA.splice(iP,1)[0];
  if(iO>=0) return COLA.splice(iO,1)[0];
  return null;
}
let leyendo=0;                    // pedidos propios que esperan la respuesta de la memoria en disco
const propios=()=>{ let n=leyendo; for(const j of COLA) if(!j.otro) n++; return n; };
function encolar(job){
  if(faltaDesde(job.clip,job.f,job.v,job.toks)<0){ ENCOLADOS.delete(job.ck); return; }
  COLA.push(job); COLA.sort((a,b)=>a.prio-b.prio);
  if(job.otro){ let n=0; for(let i=COLA.length-1;i>=0;i--) if(COLA[i].otro&&++n>40){ ENCOLADOS.delete(COLA[i].ck); COLA.splice(i,1); } }   // los demás: sólo los 40 pedidos mejor puestos
  bombear();
}
function purgar(eqk){ for(let i=COLA.length-1;i>=0;i--){ const j=COLA[i]; if(j.prio<10&&j.toks.join('+')===eqk){ COLA.splice(i,1); ENCOLADOS.delete(j.ck); } } }
function subir(ck,prio){ for(const j of COLA) if(j.ck===ck){ if(prio<j.prio){ j.prio=prio; COLA.sort((a,b)=>a.prio-b.prio); } return; } }

function listaBajos(j,desde){ const out=[]; for(let i=0;i<desde;i++){ const c=CAPAS.get(claveCapa(j.clip,j.f,j.v,j.toks,i)); if(c&&c.bloq) out.push(c.bloq); } return out; }
function guardar(j,desde,res,ms){
  for(let k=0;k<res.length;k++){ const i=desde+k, r=res[k]; { const ck2=claveCapa(j.clip,j.f,j.v,j.toks,i), val={sprite:r.sprite,bloq:r.bloq}; recordar(ck2,val); if(r.sprite) guardarBD(ck2,val); } }
  EST.bakes++; EST.msBake+=ms; EST.capasHorneadas+=res.length;
}
function bombear(){
  if(enMarcha) return; enMarcha=true;
  try{
    if(usarWorker){
      for(const w of pool){
        if(!w.vivo||w.ocupado||!COLA.length) continue;
        const j=siguiente(); if(!j) break; const d=faltaDesde(j.clip,j.f,j.v,j.toks);
        if(d<0){ ENCOLADOS.delete(j.ck); continue; }
        if(!w.clips.has(j.clip)){ w.postMessage({t:'clip',clave:j.clip,poses:posesDe(j.clip)}); w.clips.add(j.clip); }
        const id=nextId++, job={clip:j.clip,f:j.f,v:j.v,flags:j.flags,capas:j.ids.slice(d),bajos:listaBajos(j,d)};
        w.ocupado=true; ocupados++; EST.trabajos++;
        PEND.set(id,{job:j,resolver:(res,ms)=>{ guardar(j,d,res,ms); ENCOLADOS.delete(j.ck); }});
        w.postMessage({t:'job',id:id,job:job});
      }
    } else if(COLA.length&&!corriendo){
      corriendo=1; setTimeout(pasoLocal,0);
    }
  } finally { enMarcha=false; }
}
/* sin workers: de a una pieza por turno, para no congelar el juego más de lo que cuesta una pieza */
let actual=null;
function pasoLocal(){
  corriendo=0;
  if(!actual){
    const j=siguiente(); if(!j) return;
    const d=faltaDesde(j.clip,j.f,j.v,j.toks); if(d<0){ ENCOLADOS.delete(j.ck); bombear(); return; }
    H.registrar(j.clip,posesDe(j.clip));
    const ac=new G.Acum(); for(const b of listaBajos(j,d)) ac.sumar(b);
    actual={j:j,d:d,i:d,ac:ac,res:[],ms:0};
  }
  const a=actual, j=a.j, t0=hoy();
  const dato=H.CLIPS.get(j.clip), flags=new Set(j.flags);
  const r=H.hornearPieza(dato,j.ids[a.i],j.f,j.v,flags,a.ac);
  if(r) a.ac.sumar(r.bloq);
  a.res.push(r||{id:j.ids[a.i],sprite:null,bloq:null}); a.ms+=hoy()-t0; a.i++;
  if(a.i>=j.ids.length){ guardar(j,a.d,a.res,a.ms); ENCOLADOS.delete(j.ck); actual=null; }
  if(actual||COLA.length){ corriendo=1; setTimeout(pasoLocal,0); }
}

/* ───────── armar el conjunto ───────── */
const BUF={ch:new Uint8Array(ROWS*COLS),rgb:new Uint8Array(ROWS*COLS*3),z:new Float32Array(ROWS*COLS)};
function conjunto(clip,f,v,ids,flags){
  const toks=fichas(ids,flags), ck=kBase(clip,f,v)+'/'+toks.join('+');
  let c=COMP.get(ck); if(c){ EST.hitComp++; return c; }
  if(faltaDesde(clip,f,v,toks)>=0) return null;
  const t0=hoy(), sps=[];
  for(let i=0;i<toks.length;i++){ const l=CAPAS.get(claveCapa(clip,f,v,toks,i)); EST.hitCapa++; if(l&&l.sprite) sps.push(l.sprite); }
  G.componer(sps,BUF);
  c={ch:BUF.ch.slice(),rgb:BUF.rgb.slice()}; COMP.set(ck,c); EST.compuestos++; EST.msComponer+=hoy()-t0;
  return c;
}

/* ───────── estado por personaje y elección del cuadro ───────── */
const ESTADO=new WeakMap();
const ANG={sur:0,sureste:Math.PI/4,este:Math.PI/2,noreste:3*Math.PI/4,norte:Math.PI,noroeste:5*Math.PI/4,oeste:3*Math.PI/2,suroeste:7*Math.PI/4};
const NO_ADAPTADAS={golpeado:1,caer:1,tendido:1,muerto:1,levantarse:1,agacharse:1,agachado:1,alzarse:1,recoger:1,sentarse:1,sentado:1,ponerseDePie:1};
const vistaDe=ang=>((Math.round(ang/PASO)%VISTAS)+VISTAS)%VISTAS;

/* el horneado de fondo, por tandas: primero lo que hace falta para empezar (reposo, 16 vistas), luego caminar, el resto del reposo,
   correr y el ataque del arma. Dentro de cada tanda, las vistas más cercanas a la que se está mirando van primero. */
const ORDEN_V=[0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8];
function tandas(arma){
  const t=[[['idle'],[0],10]], rango=n=>Array.from({length:n},(_,i)=>i);
  t.push([['walk'],rango(N_CLIP.walk),20]);
  t.push([['idle'],rango(N_CLIP.idle).slice(1),30]);
  if(arma) t.push([[arma],rango(N_CLIP.atk),35]);
  t.push([['run'],rango(N_CLIP.run),40]);
  return t;
}
const PLANES=new Map();       // clave del equipo → {tandas, hechos}
let ultPlan=0;
function avanzarPlan(eq,ids,flags,arma,maxCola,v0){
  if(propios()+ocupados>=maxCola) return;
  const ahoraMs=hoy(); if(ahoraMs-ultPlan<50) return; ultPlan=ahoraMs;
  const toks=fichas(ids,flags), k=toks.join('+')+'|'+(arma||''); let pl=PLANES.get(k);
  if(!pl){ pl={t:tandas(arma),listo:new Set()}; PLANES.set(k,pl); }
  for(const [clips,fs,pr] of pl.t) for(const clip of clips) for(const f of fs) for(const dv of ORDEN_V){
    for(const sg of (dv===0||dv===8?[1]:[1])){
      const v=((v0+dv)%VISTAS+VISTAS)%VISTAS, ck=kBase(clip,f,v)+'/'+k;
      if(pl.listo.has(ck)) continue;
      if(faltaDesde(clip,f,v,toks)<0){ pl.listo.add(ck); continue; }
      pedir(clip,f,v,ids,flags,pr+Math.abs(dv)*0.01);
      if(propios()+ocupados>=maxCola) return;
    }
  }
}
function inicialListo(ids,flags,v){ const t=fichas(ids,flags); return faltaDesde('idle',0,v,t)<0; }
function progresoInicial(ids,flags){ let n=0; for(let v=0;v<VISTAS;v++) if(inicialListo(ids,flags,v)) n++; return n; }

function armaClip(p,ctl){
  const arma=p.cuerpo&&p.cuerpo.puesto?NV.combate.armaDe(p.cuerpo.puesto):null;
  if(!arma||!NV.combate.ARMAS) return null;
  const A=NV.combate.ARMAS[arma]; return A?('atk:'+A.anim+':'+A.impacto):null;
}

/* dibuja un personaje con capas. Devuelve true si lo puso. */
function dibujar(p,andando,P,bc,br,luz){
  if(!NV.put||!NV.fondoArte||!NV.packc||!p.cuerpo) return false;
  iniciarPool();
  let e=ESTADO.get(p); if(!e){ e={ang:0,mov:0,corre:0,ult:0,mem:{}}; ESTADO.set(p,e); }
  const ahora=Date.now()/1000, dt=e.ult?Math.min(0.1,Math.max(0,ahora-e.ult)):0; e.ult=ahora;
  const ctl=p.control&&NV.control?NV.control.pose(p.control,Date.now()):null;
  let corre=0;
  if(ctl){ e.ang=ctl.ang; andando=ctl.andando; corre=ctl.corre?1:0; }
  else{
    const meta=ANG[p.mirando]!==undefined?ANG[p.mirando]:e.ang; let d=meta-e.ang; d=d-Math.PI*2*Math.round(d/(Math.PI*2));
    e.ang+=d*(1-Math.exp(-dt*14)); corre=p.corriendo?1:0;
  }
  e.mov+=((andando?1:0)-e.mov)*(1-Math.exp(-dt*10)); e.corre+=(corre-e.corre)*(1-Math.exp(-dt*8));
  const eq=piezasDe(p.cuerpo.puesto), ids=eq.ids, flags=eq.flags, v=vistaDe(e.ang);
  const rec=(p.andado||0)-(P?(P.L||1):1)+(P?P.tp*(P.L||1):0), ciclo=rec/((p.zancada||5.1)*(1+0.35*e.corre));
  const arma=armaClip(p,ctl);

  /* qué clip y qué cuadro */
  let clip='idle', f=0, pendiente=null;
  const ac=ctl&&ctl.accion;
  if(ac==='atacar'&&ctl.anim){
    clip='atk:'+ctl.anim+':'+ctl.impacto; f=Math.max(0,Math.min(N_CLIP.atk-1,Math.round((ctl.u||0)*(N_CLIP.atk-1))));
  } else if(ac&&NO_ADAPTADAS[ac]){ pendiente=ac; clip='idle'; f=0; }
  else if(e.mov>0.5){ clip=e.corre>0.5?'run':'walk'; const fr=((ciclo%1)+1)%1; f=Math.min(N_CLIP[clip]-1,Math.floor(fr*N_CLIP[clip])); }
  else { clip='idle'; const T=2*Math.PI/1.7; f=Math.floor(((ahora%T)/T)*N_CLIP.idle)%N_CLIP.idle; }

  /* lo urgente primero; el horneado de fondo, después */
  const esYo=p===NV.jugadorP||!NV.jugadorP;
  const eqk=fichas(ids,flags).join('+');
  if(e.eqk&&e.eqk!==eqk) purgar(e.eqk);                      // cambió de equipo: lo urgente que quedaba pedido con el equipo viejo ya no sirve
  e.eqk=eqk;
  pedir(clip,f,v,ids,flags,esYo?0:4,!esYo);
  if(esYo) avanzarPlan(eq,ids,flags,arma,usarWorker?pool.length*2:2,v);

  let c=conjunto(clip,f,v,ids,flags); e.exacto=!!c; e.clip=clip; e.f=f; e.v=v;
  if(!c){                                   // retener el cuadro más cercano del mismo clip y vista; si no hay, lo último que se dibujó
    const n=nDe(clip);
    for(let d=1;d<n&&!c;d++){ c=conjunto(clip,(f+d)%n,v,ids,flags)||conjunto(clip,(f-d+n)%n,v,ids,flags); if(c) break; }
    e.vis=!!c;
    if(!c) c=e.mem[v]||conjunto('idle',0,v,ids,flags);
    if(!c) for(let d=1;d<=VISTAS/2&&!c;d++) c=e.mem[(v+d)%VISTAS]||e.mem[(v-d+VISTAS)%VISTAS]||null;
  } else { e.mem[v]=c; e.vis=true; }
  if(!c){ p._filas=FILAS; return true; }              // todavía horneando (la pantalla de carga cubre este caso): ni se dibuja ni se pone el muñeco viejo
  const L=luz, kr=L.r/1.34, kg=L.g/1.34, kb=L.b/1.34, c0=bc-39, r0=br-48;
  for(let r=0;r<ROWS;r++) for(let cc=0;cc<COLS;cc++){
    const i=r*COLS+cc, g=c.ch[i]; if(!g) continue;
    const R0=c.rgb[3*i], G0=c.rgb[3*i+1], B0=c.rgb[3*i+2];
    NV.fondoArte(c0+cc,r0+r,NV.packc(R0*0.32*kr,G0*0.32*kg,B0*0.32*kb));
    NV.put(c0+cc,r0+r,g,NV.packc(Math.min(255,R0*1.6+34)*kr,Math.min(255,G0*1.6+34)*kg,Math.min(255,B0*1.6+34)*kb));
  }
  p._filas=FILAS;
  const marca=pendiente?('pendiente: '+pendiente):(eq.sinArte.length?'pieza sin arte':null);
  if(marca){ const col=NV.packc(214*L.r/1.34,178*L.g/1.34,96*L.b/1.34); for(let i=0;i<marca.length;i++) NV.put(bc-Math.floor(marca.length/2)+i,br+1,marca.charCodeAt(i),col); }
  return true;
}

/* para la pantalla de carga: cuántas de las 16 vistas de reposo del jugador están listas */
function progreso(p){
  p=p||NV.jugadorP; if(!p||!p.cuerpo) return {listas:0,total:VISTAS,ok:true};
  const eq=piezasDe(p.cuerpo.puesto); iniciarPool();
  for(let v=0;v<VISTAS;v++) pedir('idle',0,v,eq.ids,eq.flags,-1);
  const n=progresoInicial(eq.ids,eq.flags); return {listas:n,total:VISTAS,ok:n>=VISTAS};
}

/* la pantalla de carga: cubre el juego mientras las 16 vistas de reposo del jugador no estén horneadas (sin números: una barra) */
let cargado=false, pasosCarga=0;
function vigilarCarga(){
  if(typeof document==='undefined') return;
  const cv=document.getElementById('cargaCapas'), rl=document.getElementById('cargaRelleno'); if(!cv) return;
  if(!activo||!NV.jugadorP||!NV.jugadorP.cuerpo||!NV.cuerpo||!NV.cuerpo.de(NV.jugadorP)){ cv.classList.remove('show'); return; }
  if(cargado){ cv.classList.remove('show'); return; }
  const r=progreso(NV.jugadorP); pasosCarga++;
  if(!cargado&&!r.ok){ cv.classList.add('show'); rl.style.width=Math.round(100*r.listas/r.total)+'%'; }
  else { if(!cargado){ cargado=true; NV.capas.msCarga=Math.round(hoy()-t0Carga); } cv.classList.remove('show'); }
}
const t0Carga=hoy();
if(typeof setInterval!=='undefined'&&typeof document!=='undefined') setInterval(vigilarCarga,120);

/* cuánto del horneado de fondo (todas las vistas de reposo, caminar, correr y el ataque del arma) está hecho para un personaje */
function avancePlan(p){
  p=p||NV.jugadorP; const eq=piezasDe(p.cuerpo.puesto), toks=fichas(eq.ids,eq.flags), arma=armaClip(p); let hechos=0, total=0;
  for(const [clips,fs] of tandas(arma)) for(const clip of clips) for(const f of fs) for(let v=0;v<VISTAS;v++){ total++; if(faltaDesde(clip,f,v,toks)<0) hechos++; }
  return {hechos:hechos,total:total};
}
NV.dibujarCapas=dibujar;
NV.capas={avancePlan:avancePlan,activo:()=>activo,activar:v=>{ activo=v!==false; },VISTAS:VISTAS,progreso:progreso,piezasDe:piezasDe,posesDe:posesDe,poseLab:poseLab,vistaDe:vistaDe,
  exacto:p=>{ const e=ESTADO.get(p); return !!(e&&e.exacto); },visible:p=>{ const e=ESTADO.get(p); return !!(e&&e.vis); },estado:p=>ESTADO.get(p),
  cola:()=>COLA.slice(0,12).map(j=>(j.otro?'O ':'P ')+j.prio.toFixed(2)+' '+j.clip+':'+j.f+':'+j.v+' '+j.ids.length+'c'),
  estadisticas:()=>Object.assign({bd:bdEstado,pendBD:escribir.length,propios:propios(),otros:COLA.length-propios(),capas:CAPAS.size,conjuntos:COMP.size,cola:COLA.length,workers:pool?pool.length:0,usaWorker:usarWorker},EST),
  /* pruebas: hornea en el acto, sin cola */
  sincrono:(clip,f,v,ids,flags)=>{
    H.registrar(clip,posesDe(clip)); const toks=fichas(ids,flags), d=faltaDesde(clip,f,v,toks); if(d<0) return conjunto(clip,f,v,ids,flags);
    const t0=hoy(), j={clip:clip,f:f,v:v,toks:toks}, bajos=listaBajos(j,d);
    const res=H.hornear({clip:clip,f:f,v:v,flags:flags,capas:ids.slice(d),bajos:bajos}); guardar(j,d,res,hoy()-t0);
    return conjunto(clip,f,v,ids,flags);
  },
  limpiar:()=>{ CAPAS.clear(); COMP.clear(); ENCOLADOS.clear(); COLA.length=0; PLANES.clear(); }};
})(typeof window!=='undefined'?window:self);
