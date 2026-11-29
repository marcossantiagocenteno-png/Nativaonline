// El cuerpo de los personajes (src/juego/cuerpo.js): forma, ocho direcciones, ropa por ranuras, movimiento sin saltos
// y que no cambie nada del juego mientras no se active con ?muneco.
const cargar=require('./cargar.js');
const m=cargar('module.exports={NV:window.NV};');
const NV=m.NV, C=NV.cuerpo; const ok=[],mal=[]; const probar=(t,c)=>(c?ok:mal).push(t);

probar('el motor existe y está registrado', !!C&&NV.motores.ids().indexOf('cuerpo')>=0);
probar('ocho direcciones', C.DIRECCIONES.length===8);

/* un cuerpo siempre es válido y dentro de lo propio de la gente */
const c0=C.nuevo({edad:'raro',sexo:'x',alto:99,tono:5,pelo:-3,peinado:'rojo',complexion:'gigante'});
probar('un cuerpo con datos malos se corrige', c0.edad==='adolescente'&&c0.alto<=1.5&&c0.tono===1&&c0.pelo===0&&C.PEINADOS.indexOf(c0.peinado)>=0&&C.COMPLEXIONES[c0.complexion]);
probar('la ropa base es la túnica blanca', c0.puesto.torso==='tunica_blanca');
probar('alturas por edad: niños, adolescentes y adultos', C.rangoAltura('nino')[1]<=1.1&&C.rangoAltura('adolescente')[0]>=1.1&&C.rangoAltura('adulto')[1]===1.6);
const n1=C.deNombre('Myrella'), n2=C.deNombre('Myrella'), n3=C.deNombre('Otra');
probar('el mismo nombre da el mismo cuerpo', JSON.stringify(n1)===JSON.stringify(n2));
probar('nombres distintos pueden dar cuerpos distintos', JSON.stringify(n1)!==JSON.stringify(n3));

const CPM=24, HPM=13.6;
const vista=(c,dir,mov,ciclo,t)=>{ const q=C.celdas(c,{t:t||1,mov:mov||0,ciclo:ciclo||0,sem:0.3},CPM,HPM,C.ANGULOS[dir]); return {cols:q.cols,filas:q.filas,cc:q.cc,fp:q.filaPie,g:q.g.slice(),col:q.col.slice()}; };
const llenas=q=>{ let n=0; for(const g of q.g) if(g) n++; return n; };
const huella=q=>q.g.join(',')+'|'+q.col.join(',');
const limpio=q=>q.g.every(g=>g===0||(g>=32&&g<127))&&q.col.every(v=>v>=0&&v<=0xFFFFFF);

const base=C.nuevo({edad:'adolescente',sexo:'mujer',alto:1.4,peinado:'largo'});
const V={}; for(const d of C.DIRECCIONES) V[d]=vista(base,d);
probar('cada dirección dibuja algo y es válida', C.DIRECCIONES.every(d=>llenas(V[d])>40&&limpio(V[d])));
probar('de frente y de espaldas no se ven igual', huella(V.sur)!==huella(V.norte));
probar('de perfil, este y oeste son espejo en tamaño', Math.abs(llenas(V.este)-llenas(V.oeste))<=Math.max(4,llenas(V.este)*0.12));
probar('las ocho vistas son distintas entre sí', new Set(C.DIRECCIONES.map(d=>huella(V[d]))).size===8);

/* la altura es la de la persona: más alto, más filas */
const filasOcupadas=q=>{ let a=1e9,b=-1; for(let r=0;r<q.filas;r++) for(let k=0;k<q.cols;k++) if(q.g[r*q.cols+k]){ a=Math.min(a,r); b=Math.max(b,r); } return b-a+1; };
const hBajo=filasOcupadas(vista(C.nuevo({alto:1.15}),'sur')), hAlto=filasOcupadas(vista(C.nuevo({alto:1.5}),'sur'));
probar('más alto en metros, más filas', hAlto>hBajo+2);
const hMedido=filasOcupadas(V.sur);
probar('una persona de 1,4 m ocupa 1,4 × HPM filas (con tolerancia)', Math.abs(hMedido-1.4*HPM)<=3);

/* todo lo elegible dibuja */
let todos=true;
for(const e of Object.keys(C.EDADES)) for(const s of C.SEXOS) for(const p of C.PEINADOS) for(const cx of Object.keys(C.COMPLEXIONES)){
  const q=vista(C.nuevo({edad:e,sexo:s,peinado:p,complexion:cx,tono:0.7,pelo:0.9}),'noreste',0.5,0.3);
  if(llenas(q)<30||!limpio(q)) todos=false;
}
probar('edades × sexos × peinados × complexiones: todos dibujan y son válidos', todos);
probar('el peinado cambia lo que se ve', huella(vista(C.nuevo({peinado:'corto'}),'norte'))!==huella(vista(C.nuevo({peinado:'largo'}),'norte')));
probar('el tono de piel cambia el color', huella(vista(C.nuevo({tono:0}),'sur'))!==huella(vista(C.nuevo({tono:1}),'sur')));

/* sin dividir por cero ni NaN en tamaños extremos */
let sano=true; for(const [cp,hp] of [[1,1.7],[3,3.4],[6,3.4],[48,27.2]]){ const q=vista(base,'sur'); try{ const z=C.celdas(base,{t:0,mov:0,ciclo:0,sem:0},cp,hp,0); if(!z.g.every(g=>g===0||(g>=32&&g<127))) sano=false; }catch(e){ sano=false; } }
probar('zooms extremos no rompen', sano);

/* reposo con vida: se mueve poco, pero se mueve */
const r0=vista(base,'sur',0,0,0), r1=vista(base,'sur',0,0,2.6), r2=vista(base,'sur',0,0,0);
probar('en reposo hay movimiento leve con el tiempo', huella(r0)!==huella(r1));
probar('el reposo es determinista', huella(r0)===huella(r2));
probar('el reposo no cambia el tamaño de la figura', Math.abs(llenas(r0)-llenas(r1))<=llenas(r0)*0.15);

/* andar: los pies siguen en el suelo y el paso no da saltos de golpe */
let piesBien=true, saltoMax=0, prev=null;
for(let i=0;i<=40;i++){
  const q=vista(base,'este',1,i/40);
  let ult=-1; for(let r=0;r<q.filas;r++) for(let k=0;k<q.cols;k++) if(q.g[r*q.cols+k]) ult=r;
  if(Math.abs(ult-q.fp)>1) piesBien=false;
  if(prev){ let d=0,t=0; for(let j=0;j<q.g.length;j++){ if(q.g[j]||prev.g[j]) t++; if(!!q.g[j]!==!!prev.g[j]) d++; } saltoMax=Math.max(saltoMax,d/Math.max(1,t)); }
  prev=q;
}
probar('al andar, el punto más bajo está en la fila de los pies', piesBien);
probar('al andar, de un cuadro al siguiente cambia una parte chica de las celdas', saltoMax<0.35);
probar('andar y reposo se ven distintos', huella(vista(base,'este',1,0.25))!==huella(vista(base,'este',0,0)));

/* enganche con el dibujo de personajes */
const puestas=[]; NV.put=(c,r,g,col)=>{ puestas.push([c,r,g]); }; NV.fondoArte=()=>{};
const ctx={RPM:4,camX:0,camY:0,sombra(){},halo(){},capa(){},put:()=>{}};
NV.CPM=()=>CPM; NV.HPM=()=>HPM;
const p=NV.nuevoPersonaje({nombre:'Prueba',alto:1.75,x:3,y:3});
p.ultimoPaso=0;
NV.dibujarPersonaje(p,1,0,ctx);
const sinCuerpo=puestas.length;
probar('sin activar, un personaje sin arte no se dibuja con cuerpo (el juego sale como siempre)', sinCuerpo===0&&!p.cuerpo);
C.activar(true);
const hecho=NV.dibujarPersonaje(p,1,0,ctx);
probar('activado, el personaje recibe cuerpo y se dibuja', hecho===true&&!!p.cuerpo&&puestas.length>40);
probar('el cuerpo fija la altura del personaje', Math.abs(p.alto-p.cuerpo.alto)<1e-9);
C.activar(false);

console.log(ok.length+' bien, '+mal.length+' mal'); mal.forEach(x=>console.log('  MAL: '+x));
process.exit(mal.length?1:0);
