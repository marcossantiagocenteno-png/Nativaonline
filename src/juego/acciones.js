/* Nativa Online — ACCIONES del personaje de glifos: caminar, correr, golpear, recoger, sentarse, caer, recibir un golpe, morir.
   Cada acción es una función del tiempo que parte de los cuadros REALES de la arquera (idle/walk, en la dirección a la que
   mira) y los dobla con el aparejo (src/juego/aparejo.js): inclinar, agachar, girar, empujar. Nada se dibuja de cero, así que
   el estilo es siempre el del artista.
     NV.acciones.iniciar(p,'golpear'|'recoger'|'caer'|'golpeado'|'morir'|'sentarse'|'levantarse')
     NV.acciones.revivir(p)         → de 'morir' a de pie
     NV.acciones.actual(p)          → nombre de la acción en curso o ''
   Correr no es una acción con fin: es p.corriendo=true mientras se anda (la tecla Mayús, en jugar.js). */
(function(NV){
  const A=()=>NV.aparejo;
  const DIR={norte:'back',sur:'front',este:'right',oeste:'left'};
  const SIGNO={este:1,oeste:-1,norte:0,sur:0};
  const ESTADO=new WeakMap();
  const DUR={golpear:0.50,recoger:0.95,golpeado:0.38,caer:2.1,sentarse:0.35,levantarse:0.35};
  const CAIDA=0.55, TENDIDO=1.0, PARARSE=0.55;      // caer: cae, queda tendida, se para

  const suave=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const e0=p=>{ let e=ESTADO.get(p); if(!e){ e={acc:'',t0:0,sentado:false,muerto:false,fase:Math.floor(Math.random()*8)}; ESTADO.set(p,e); } return e; };

  function iniciar(p,nombre){
    const e=e0(p), ahora=Date.now()/1000;
    if(e.muerto&&nombre!=='levantarse') return false;
    if(nombre==='sentarse'){ if(e.sentado) nombre='levantarse'; }
    if(e.acc&&e.acc!=='sentarse'&&e.acc!=='levantarse') return false;       // una a la vez
    if(nombre==='morir'){ e.muerto=true; nombre='caer'; e.fatal=true; } else e.fatal=false;
    e.acc=nombre; e.t0=ahora; e.lado=1;
    return true;
  }
  function revivir(p){ const e=e0(p); if(!e.muerto) return; e.muerto=false; e.acc='caer'; e.t0=Date.now()/1000-(CAIDA+TENDIDO); e.fatal=false; }
  function actual(p){ const e=ESTADO.get(p); return e?(e.muerto?'morir':e.acc||(e.sentado?'sentado':'')):''; }

  /* cuadro base: de pie, quieto o andando */
  function base(pk,p,andando,P,e,ahora){
    const dir=DIR[p.mirando]||'front';
    if(andando){
      const An=pk.anims['walk_'+dir], rec=(p.andado||0)-1+(P?P.tp:0);
      const ciclo=rec/(p.zancada||5.1)*(p.corriendo?1.55:1);
      return A().decodificar(pk,'walk_'+dir,(((Math.floor(ciclo*An.n))%An.n)+An.n)%An.n);
    }
    const An=pk.anims['idle_'+dir];
    return A().decodificar(pk,'idle_'+dir,Math.floor(ahora*An.fps+e.fase)%An.n);
  }

  /* memoria de cuadros ya doblados, para no recalcular una rotación 60 veces por segundo */
  function memo(pk,clave,fn){
    pk._memo=pk._memo||new Map();
    let f=pk._memo.get(clave);
    if(!f){ if(pk._memo.size>600) pk._memo.clear(); f=fn(); pk._memo.set(clave,f); }
    return f;
  }

  /* devuelve {f, tinte:[r,g,b] (0..1, hacia dónde se tiñe), k:cuánto} */
  function cuadro(pk,p,andando,P,ahora){
    const e=e0(p), ap=A(), sx=SIGNO[p.mirando]||0, dir=DIR[p.mirando]||'front';
    let t=ahora-e.t0, f, tinte=null, k=0;
    if(e.acc&&e.acc!=='sentarse'&&e.acc!=='levantarse'){
      const total=e.acc==='caer'?(e.fatal?CAIDA+TENDIDO:CAIDA+TENDIDO+PARARSE):DUR[e.acc];
      if(!e.muerto&&!e.fatal&&t>=total){ e.acc=''; }
      else if(e.fatal&&t>=CAIDA){ t=CAIDA; }
    }
    if(e.sentado&&!e.acc) { /* sentada y quieta */ }
    const b=base(pk,p,e.acc?false:andando,P,e,ahora), ex=ap.extremos(b), alto=ex.bot-ex.top;
    const fila=u=>ex.top+Math.round(alto*u), q4=x=>Math.round(x*2)/2;
    const acc=e.acc||(e.sentado?'sentado':'');

    if(!acc){
      if(andando&&p.corriendo){
        /* correr: inclinación hacia adelante y un rebote */
        const rec=(p.andado||0)-1+(P?P.tp:0), reb=Math.abs(Math.sin(rec/(p.zancada||5.1)*Math.PI*2))>0.5?1:0;
        const dx=sx*3;
        f=sx?ap.cizalla(b,fila(0.05),ex.bot,dx):b;
        f=ap.mover(f,0,-reb);
      } else f=b;
    } else if(acc==='golpear'){
      const u=t/DUR.golpear;
      /* 0–0.3 se echa atrás, 0.3–0.55 golpea hacia adelante, 0.55–1 vuelve */
      const dx=u<0.3?-3*suave(u/0.3):u<0.55?-3+12*suave((u-0.3)/0.25):9*(1-suave((u-0.55)/0.45));
      f=sx?ap.mover(ap.cizalla(b,fila(0.05),ex.bot,sx*Math.round(dx)),sx*Math.round(Math.max(0,dx)*0.3),0):ap.mover(b,0,Math.round(dx*0.35*(dir==='front'?1:-1)));
      if(u>0.3&&u<0.6){ tinte=[1,0.9,0.7]; k=0.25; }
    } else if(acc==='recoger'){
      const u=t/DUR.recoger, h=u<0.30?suave(u/0.30):u<0.62?1:1-suave((u-0.62)/0.38);
      const kk=Math.round((1-0.42*h)*20)/20, inc=Math.round(h*5);
      f=ap.comprimir(b,fila(0.45),fila(0.92),kk);
      f=sx?ap.cizalla(f,fila(0.2)+Math.round(alto*0.42*h),ex.bot,sx*inc):f;
    } else if(acc==='golpeado'){
      const u=t/DUR.golpeado, emp=Math.round(-3*Math.sin(Math.min(1,u*1.6)*Math.PI)*(1-u));
      f=sx?ap.mover(b,sx*emp,0):ap.mover(b,(Math.round(ahora*40)%2?1:-1)*(1-u)*1,emp<0?-emp:0);
      tinte=[1,0.15,0.1]; k=0.55*(1-u);
    } else if(acc==='sentarse'||acc==='levantarse'||acc==='sentado'){
      let h=1; if(acc==='sentarse') h=suave(t/DUR.sentarse); else if(acc==='levantarse') h=1-suave(t/DUR.sentarse);
      if(acc==='sentarse'&&t>=DUR.sentarse){ e.sentado=true; e.acc=''; h=1; }
      if(acc==='levantarse'&&t>=DUR.sentarse){ e.sentado=false; e.acc=''; h=0; }
      const kk=Math.round((1-0.52*h)*20)/20;
      f=h>0?ap.comprimir(b,fila(0.50),ex.bot,kk):b;
    } else if(acc==='caer'||acc==='morir'){
      let th;
      const hacia=sx?-sx:1;                              // de espaldas a donde mira; de frente o de espaldas, cae de lado
      if(t<CAIDA) th=90*(t/CAIDA)*(t/CAIDA);              // acelera como una caída
      else if(e.fatal||t<CAIDA+TENDIDO) th=90;
      else th=90*(1-suave((t-CAIDA-TENDIDO)/PARARSE));
      if(t>=CAIDA&&t<CAIDA+0.12&&!e.fatal) th=90-5*Math.sin((t-CAIDA)/0.12*Math.PI);   // el rebote
      const q=Math.round(th/3)*3*hacia;
      f=memo(pk,pk.nombre+'|caer|'+dir+'|'+q+'|'+b.c.length+'|'+ex.top,()=>ap.rotar(b,q*Math.PI/180));
      if(e.fatal&&t>=CAIDA){ tinte=[0,0,0]; k=0.0; }
    } else f=b;
    return {f:f,tinte:tinte,k:k};
  }

  NV.acciones={iniciar:iniciar,revivir:revivir,actual:actual,cuadro:cuadro,DUR:DUR};
})(window.NV);
