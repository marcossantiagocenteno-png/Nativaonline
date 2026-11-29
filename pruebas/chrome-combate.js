// El motor de personajes integrado con el servidor, EN CHROME REAL: dos navegadores independientes (cada uno con su propia identidad) conectados
// a la vez. Movimiento libre por clic, ocho direcciones vistas por el otro, combate oficial (golpes, daño, muerte, renacer), equipo y persistencia.
//   NODE_PATH=/tmp/pp/node_modules node pruebas/chrome-combate.js        (deja capturas en /tmp/nativa-combate-*.png)
let pp; try{ pp=require('puppeteer-core'); }catch(e){ console.log('puppeteer-core no está instalado: prueba omitida'); process.exit(0); }
try{ require('../servidor/node_modules/ws'); }catch(e){ console.log('falta `npm install` dentro de servidor/: prueba omitida'); process.exit(0); }
const fs=require('fs'), os=require('os'), path=require('path');
const {iniciarServidor}=require('../servidor/red.js');
const sesionAdmin=require('./sesion.js');
const CHROME=process.env.CHROME||'/usr/bin/google-chrome';
const INDEX='file://'+path.resolve(__dirname,'..','index.html');
const ADMIN='clave-de-admin-de-chrome-0123456789', FIRMA='clave-de-firma-de-chrome-0123456789-abcdefghij';
let bien=0,mal=0; const ok=(c,t)=>{ if(c) bien++; else { mal++; console.log('MAL:',t); } };
const dormir=ms=>new Promise(r=>setTimeout(r,ms));
const PI=Math.PI;
(async()=>{
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nativa-cc-'));
const opciones=()=>({dir,puerto:0,host:'127.0.0.1',adminTokens:[ADMIN],claveSesion:FIRMA,retrasoLoginMs:0,reaparecenJugadorMs:2500,reaparecenEnemigoMs:60000,
  enemigos:[{rel:true,x:7,y:2,nombre:'Maniquí',ia:false},{rel:true,x:-60,y:-40,nombre:'Matón',ia:true,atributos:{fuerza:90,velocidad:80}}]});
let S=await iniciarServidor(opciones()); const NV=S.mundo.NV, P=S.presencia;
const br=await pp.launch({executablePath:CHROME,headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--window-size=1100,700']});
const errores=[];
async function abrir(ctx,admin){
  const p=await ctx.newPage(); await p.setViewport({width:1100,height:700}); p.on('pageerror',e=>errores.push(e.message));
  if(admin){ const ses=await sesionAdmin(S.puerto,ADMIN); await p.evaluateOnNewDocument((s,w)=>{ try{ sessionStorage.setItem('nativa.sesion.v1',JSON.stringify({s,u:w})); }catch(e){} },ses,'ws://127.0.0.1:'+S.puerto); }
  await p.goto(INDEX+'?oficial=ws://127.0.0.1:'+S.puerto,{waitUntil:'load'});
  await p.waitForFunction(()=>window.NV&&NV.jugadores&&NV.jugadores.yo&&NV.oficial.listo&&NV.mando&&NV.mando.jugador(),{timeout:25000}).catch(()=>{});
  return p;
}
const yo=p=>p.evaluate(()=>({id:NV.jugadores.yo.id,x:NV.fino?NV.fino.x:me.x,y:NV.fino?NV.fino.y:me.y,ang:NV.jugadorC.ang,est:NV.jugadorC.estado,vivo:NV.jugadorC.vivo,corr:NV.jugadores.correcciones,fino:!!NV.fino}));
const ajeno=(p,id)=>p.evaluate(id=>{ const e=NV.mando.remotos.get(id); if(!e) return null; const v=NV.posPersonaje(e.p,Date.now()); return {x:v.x,y:v.y,px:e.p.x,py:e.p.y,ang:e.ctl.ang,est:e.ctl.estado,vivo:e.ctl.vivo,ocho:NV.control.ochoDe(e.ctl.ang),arma:e.ctl.arma,mano:e.p.cuerpo.puesto.mano_d||null}; },id);
const hasta=async(f,ms)=>{ const t=Date.now(); while(Date.now()-t<(ms||8000)){ if(await f()) return true; await dormir(60); } return !!(await f()); };
/* a qué píxel cae un punto del mundo (como el juego lo dibuja), para hacer clic de verdad con el ratón */
const px=(p,x,y,alt)=>p.evaluate((x,y,alt)=>{ const CPM=NV.CPM(),m=NV.medidas(),r=document.querySelector('canvas').getBoundingClientRect();
  const alza=Math.round(NV.alturaEn(x+.5,y+.5)*NV.HPM()); const col=(x-camX)*CPM+CPM/2, fil=(y-camY)*m.RPM+m.RPM-1-alza+(NV.liftFila||0)-(alt||0);
  return {x:r.left+(NV.desplaceX||0)+col*cw, y:r.top+(NV.desplaceY||0)+fil*chh}; },x,y,alt);
const clic=async(p,x,y,alt,shift)=>{ const c=await px(p,x,y,alt); if(shift) await p.keyboard.down('Shift'); await p.mouse.click(c.x,c.y); if(shift) await p.keyboard.up('Shift'); };
const verdad=id=>P.get(id);

const cA=await br.createBrowserContext(), cB=await br.createBrowserContext();
const pA=await abrir(cA,true), pB=await abrir(cB,false);
const a0=await yo(pA), b0=await yo(pB);
ok(a0.id&&b0.id&&a0.id!==b0.id,'dos navegadores independientes, dos personajes');
await hasta(async()=>(await ajeno(pA,b0.id))&&(await ajeno(pB,a0.id)));
ok(!!(await ajeno(pA,b0.id))&&!!(await ajeno(pB,a0.id)),'cada navegador ve al otro jugador');
ok(await pA.evaluate(()=>NV.mando.remotos.size)===3&&await pB.evaluate(()=>NV.mando.remotos.size)===3,'y los dos ven a los dos enemigos del servidor');
await dormir(800);
const A0=await yo(pA), B0=await yo(pB);

/* ===== 1. movimiento libre por clic: A camina 9 m al oeste ===== */
await clic(pA,A0.x-9,A0.y);
await hasta(async()=>(await yo(pA)).est==='caminar'||(await yo(pA)).est==='giro',3000);
let muestrasB=[], vmax=0; const hist=[];
const t1=Date.now();
while(Date.now()-t1<9000){ const a=await yo(pA); const v=await ajeno(pB,a0.id); if(v) muestrasB.push(v); hist.push({x:a.x,y:a.y,t:Date.now()}); { const h0=hist.find(q=>Date.now()-q.t<=500); if(h0&&Date.now()-h0.t>=400){ vmax=Math.max(vmax,Math.hypot(a.x-h0.x,a.y-h0.y)/((Date.now()-h0.t)/1000)); } } if(a.est==='reposo'&&Math.hypot(a.x-(A0.x-9),a.y-A0.y)<0.2) break; await dormir(60); }
await dormir(500);
const A1=await yo(pA), sv=verdad(a0.id);
ok(Math.abs(A1.x-(A0.x-9))<0.2&&Math.abs(A1.y-A0.y)<0.2,'A llegó adonde hizo clic ('+A1.x.toFixed(2)+', '+A1.y.toFixed(2)+')');
ok(A1.fino||Math.abs(A1.x-Math.round(A1.x))>0.001,'y su posición no es de casilla entera (movimiento libre)');
ok(Math.hypot(sv.x-A1.x,sv.y-A1.y)<0.06,'el servidor tiene a A en el mismo punto que A (±0,06 m)');
const vb=await ajeno(pB,a0.id);
ok(Math.hypot(vb.px-sv.x,vb.py-sv.y)<0.06,'B ve a A en el punto del servidor');
ok(muestrasB.some(m=>Math.abs(m.x-Math.round(m.x))>0.1)&&muestrasB.length>10,'B ve a A moverse de forma continua ('+muestrasB.length+' muestras con decimales)');
ok(muestrasB.some(m=>m.est==='caminar'||m.est==='correr'),'B ve a A en pose de andar mientras camina');
ok(vmax<=NV.combate.derivar({},{}).vCaminar*1.15,'la velocidad de A (medida en ventanas de 0,5 s) no pasó la de caminar ('+vmax.toFixed(2)+' m/s de '+NV.combate.derivar({},{}).vCaminar.toFixed(2)+')');
ok(A1.corr===A0.corr,'el servidor no tuvo que corregir a A en todo el trayecto ('+(A1.corr-A0.corr)+' correcciones)');
await pB.screenshot({path:'/tmp/nativa-combate-1-movimiento.png'});

/* ===== 2. ocho direcciones: A camina 7 m hacia cada punto cardinal y B ve la orientación ===== */
const DIRS=[['sur',0,1],['sureste',1,1],['este',1,0],['noreste',1,-1],['norte',0,-1],['noroeste',-1,-1],['oeste',-1,0],['suroeste',-1,1]];
let vistas=0, detalle=[];
for(const [n,dx,dy] of DIRS){
  const k=Math.hypot(dx,dy), cur=await yo(pA);
  /* cada tramo vuelve hacia el centro de un cuadrado de 9 m para no salir de la vista */
  await clic(pA,cur.x+dx/k*6,cur.y+dy/k*6);
  const ok8=await hasta(async()=>{ const v=await ajeno(pB,a0.id); return v&&v.ocho===n&&(v.est==='caminar'||v.est==='correr'||v.est==='giro'); },6000);
  if(ok8) vistas++; else detalle.push(n+':'+(await ajeno(pB,a0.id)).ocho);
  await hasta(async()=>(await yo(pA)).est==='reposo',9000);
  await clic(pA,cur.x,cur.y); await hasta(async()=>(await yo(pA)).est==='reposo',9000);
}
ok(vistas===8,'B vio a A mirar en las OCHO direcciones ('+vistas+'/8 '+detalle.join(' ')+')');
await pB.screenshot({path:'/tmp/nativa-combate-2-direcciones.png'});

/* ===== 3. combate oficial: A ataca al maniquí del servidor ===== */
const man=()=>S.combate.enemigo('e1');
/* el maniquí debe quedar a la vista */
const posA=await yo(pA); man().x=posA.x+6; man().y=posA.y+1; man().sx=man().x; man().sy=man().y;
await dormir(500);
const nG0=S.combate.enemigos().length;
let golpesVistosB=0, reaccionB=false;
await clic(pA,man().x,man().y,18);
const t2=Date.now();
while(Date.now()-t2<40000&&man().estado!=='muerto'){
  const vm=await pB.evaluate(()=>{ const e=NV.mando.remotos.get('e1'); return e?e.ctl.estado:null; });
  if(vm==='golpeado') reaccionB=true;
  const va=await ajeno(pB,a0.id); if(va&&va.est==='atacar') golpesVistosB++;
  await dormir(80);
}
ok(man().estado==='muerto','A mató al maniquí por clic (cada golpe lo decidió el servidor)');
ok(golpesVistosB>0,'B vio a A en pose de ATACAR (el servidor avisó cada golpe)');
ok(reaccionB,'B vio al maniquí reaccionar al golpe (golpeado)');
await hasta(async()=>!(await pB.evaluate(()=>NV.mando.remotos.get('e1').ctl.vivo))&&!(await pA.evaluate(()=>NV.mando.remotos.get('e1').ctl.vivo)),3000);
ok(!(await pA.evaluate(()=>NV.mando.remotos.get('e1').ctl.vivo))&&!(await pB.evaluate(()=>NV.mando.remotos.get('e1').ctl.vivo)),'los dos navegadores muestran al maniquí muerto');
await pB.screenshot({path:'/tmp/nativa-combate-3-muerte-enemigo.png'});

/* ===== 4. daño y muerte de un jugador: el matón (IA del servidor) va por B ===== */
const mat=()=>S.combate.enemigo('e2');
const posB=await yo(pB); mat().x=posB.x+5; mat().y=posB.y; mat().sx=mat().x; mat().sy=mat().y; mat().objetivo=null;   // nace cerca de B, que es su blanco
await dormir(200);
let golpeadoB=false, golpeadoVistoPorA=false, muertoB=false, muertoVistoPorA=false;
const t3=Date.now();
while(Date.now()-t3<60000&&!(muertoB&&muertoVistoPorA)){
  const b=await yo(pB); if(b.est==='golpeado') golpeadoB=true; if(!b.vivo) muertoB=true;
  const vb2=await ajeno(pA,b0.id); if(vb2&&vb2.est==='golpeado') golpeadoVistoPorA=true; if(vb2&&!vb2.vivo) muertoVistoPorA=true;
  await dormir(60);
}
ok(golpeadoB,'B se vio golpeado por el matón (el servidor decidió el golpe)');
ok(golpeadoVistoPorA,'A vio a B golpeado');
ok(muertoB&&muertoVistoPorA&&verdad(b0.id).estado==='muerto','B murió y A lo vio morir (servidor: muerto)');
await pA.screenshot({path:'/tmp/nativa-combate-4-muerte-jugador.png'});
const bm=await yo(pB); const antes=verdad(b0.id);
await clic(pB,bm.x+4,bm.y); await dormir(800);
const bd=await yo(pB); ok(Math.hypot(bd.x-bm.x,bd.y-bm.y)<0.3,'muerto, B no puede caminar (el clic no lo mueve)');
mat().ia=false; mat().x=mat().sx+200;                                   // se lo aparta para que no lo mate otra vez
await hasta(async()=>(await yo(pB)).vivo&&(await ajeno(pA,b0.id)).vivo,12000);
ok((await yo(pB)).vivo&&(await ajeno(pA,b0.id)).vivo&&verdad(b0.id).estado==='vivo'&&verdad(b0.id).vida===verdad(b0.id).vidaMax,'B renace (servidor) y los dos navegadores lo muestran vivo y con la vida entera');
await dormir(800);
const br2=await yo(pB), svb=verdad(b0.id);
ok(Math.hypot(br2.x-svb.x,br2.y-svb.y)<0.06,'B reapareció en el punto que le dio el servidor');
await clic(pB,br2.x-4,br2.y); await hasta(async()=>{ const q=await yo(pB); return Math.hypot(q.x-(br2.x-4),q.y-br2.y)<0.25; },8000);
const bq=await yo(pB); ok(Math.hypot(bq.x-(br2.x-4),bq.y-br2.y)<0.25,'y vuelve a poder caminar');

/* ===== 5. equipo: el admin se da una espada (el servidor la anota) y se la pone; B la ve ===== */
await pA.evaluate(()=>{ NV.oficial.enviar({t:'dar',id:'espada_hierro',n:101}); NV.oficial.enviar({t:'dar',id:'casco_hierro',n:102}); });
await dormir(500);
await pA.evaluate(()=>NV.oficial.enviar({t:'equipar',equipo:{mano_d:'espada_hierro',casco:'casco_hierro'},n:103}));
const verEq=await hasta(async()=>{ const v=await ajeno(pB,a0.id); return v&&v.mano==='espada_hierro'&&v.arma==='espada'; },4000);
ok(verEq,'B ve a A con la espada en la mano (y su estilo de ataque)');
ok(await pA.evaluate(()=>NV.jugadorP.cuerpo.puesto.mano_d==='espada_hierro'&&NV.jugadorC.arma==='espada'),'A también la tiene puesta y su control usa el arma');
await pB.screenshot({path:'/tmp/nativa-combate-5-equipo.png'});
S.personajes.guardarPendientes();

/* ===== 6. persistencia: se cierran los navegadores y el servidor; vuelven con todo ===== */
const posFinal=verdad(a0.id); const pf={x:posFinal.x,y:posFinal.y};
await pA.close(); await pB.close(); await dormir(300);
await S.cerrar(); S=await iniciarServidor(opciones());
const pA2=await abrir(cA,true);                          // el MISMO navegador (misma identidad guardada), tras reiniciar el servidor
const a2=await yo(pA2);
ok(a2.id!==undefined&&Math.hypot(a2.x-pf.x,a2.y-pf.y)<1.5,'tras reiniciar el servidor, A reaparece donde estaba ('+a2.x.toFixed(1)+', '+a2.y.toFixed(1)+')');
ok(await pA2.evaluate(()=>NV.jugadorP&&NV.jugadorP.cuerpo.puesto.mano_d==='espada_hierro'&&NV.jugadorC.arma==='espada'),'y con su espada y su casco puestos (equipo persistente)');
ok(S.presencia.get(a2.id).equipo.mano_d==='espada_hierro'&&S.presencia.get(a2.id).arma==='espada','el servidor lo sabe (no sólo el cliente)');

ok(errores.length===0,'sin errores de JavaScript en ninguno de los navegadores'+(errores.length?': '+errores.slice(0,3).join(' | '):''));
await cA.close(); await cB.close(); await br.close(); await S.cerrar(); fs.rmSync(dir,{recursive:true,force:true});
console.log(bien+' bien, '+mal+' mal'); process.exit(mal?1:0);
})().catch(e=>{ console.error('la prueba terminó sin llegar al final:',e); process.exit(1); });
