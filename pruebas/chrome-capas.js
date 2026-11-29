// El personaje de capas EN CHROME REAL, dentro del juego: tiempo de carga, 16 vistas, caminar/correr/atacar, ponerse y quitarse
// equipo (cuánto tarda en verse), FPS mientras se hornea de fondo. Modo 'archivo' (index.html abierto como archivo: sin workers) o
// 'http' (servidor local: con workers).   NODE_PATH=/tmp/pp/node_modules node pruebas/chrome-capas.js [archivo|http] [carpeta de capturas]
let pp; try{ pp=require('puppeteer-core'); }catch(e){ console.log('puppeteer-core no está instalado: prueba omitida'); process.exit(0); }
const fs=require('fs'), path=require('path'), http=require('http');
const CHROME=process.env.CHROME||'/usr/bin/google-chrome', MODO=process.argv[2]||'archivo', SAL=process.argv[3]||'/tmp/nativa-capas';
fs.mkdirSync(SAL,{recursive:true});
const RAIZ=path.resolve(__dirname,'..'), esp=ms=>new Promise(r=>setTimeout(r,ms));
let bien=0, mal=0; const ok=(c,t)=>{ if(c) bien++; else { mal++; console.log('MAL:',t); } };
(async()=>{
  let srv=null, url;
  if(MODO==='http'){
    const tipos={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'};
    srv=http.createServer((rq,rs)=>{ const f=path.join(RAIZ,decodeURIComponent(rq.url.split('?')[0])==='/'?'index.html':decodeURIComponent(rq.url.split('?')[0]));
      if(!f.startsWith(RAIZ)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ rs.writeHead(404); rs.end(); return; }
      rs.writeHead(200,{'Content-Type':tipos[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(rs); });
    await new Promise(r=>srv.listen(0,'127.0.0.1',r)); url='http://127.0.0.1:'+srv.address().port+'/index.html';
  } else url='file://'+path.join(RAIZ,'index.html');
  const b=await pp.launch({executablePath:CHROME,headless:'new',userDataDir:process.env.PERFIL||undefined,args:['--no-sandbox','--allow-file-access-from-files','--window-size=1100,720']});
  const p=await b.newPage(); await p.setViewport({width:1100,height:720}); const errores=[];
  p.on('pageerror',e=>errores.push(e.message)); p.on('console',m=>{ if(m.type()==='error'&&!/404/.test(m.text())) errores.push('console: '+m.text()); });
  const t0=Date.now();
  await p.goto(url+'?solitario&campo',{waitUntil:'load'});
  await p.waitForFunction(()=>window.NV&&NV.jugadorP&&NV.capas,{timeout:30000});
  await p.waitForFunction(()=>NV.capas.msCarga!==undefined,{timeout:240000}).catch(()=>{});
  const carga=await p.evaluate(()=>({ms:NV.capas.msCarga,st:NV.capas.estadisticas()}));
  console.log('['+MODO+'] carga hasta tener las 16 vistas de reposo: '+(carga.ms==null?'NO TERMINÓ':(carga.ms/1000).toFixed(1)+' s')+' · workers: '+carga.st.workers+' (usa worker: '+carga.st.usaWorker+')');
  ok(carga.ms!=null,'las 16 vistas de reposo se hornean y la pantalla de carga se va');
  const foto=async(nombre,clip)=>{ await esp(250); await p.screenshot({path:SAL+'/'+MODO+'-'+nombre+'.png',clip:clip||{x:415,y:130,width:300,height:300}}); };
  /* dónde está el personaje en pantalla: el centro del lienzo */
  await foto('reposo');
  /* 16 vistas: gira en el lugar */
  const vistas=[];
  for(let k=0;k<16;k++){ await p.evaluate(k=>{ NV.jugadorC.ang=k*Math.PI/8; },k); await esp(260); await p.screenshot({path:SAL+'/'+MODO+'-vista-'+String(k).padStart(2,'0')+'.png',clip:{x:465,y:165,width:200,height:220}});
    vistas.push(await p.evaluate(()=>NV.capas.visible(NV.jugadorP))); }
  ok(vistas.every(Boolean),'las 16 vistas de reposo están listas al terminar la carga ('+vistas.filter(Boolean).length+'/16)');
  await p.evaluate(()=>{ NV.jugadorC.ang=0; });
  /* fluidez */
  const medir=async(nombre,fn)=>{ await p.evaluate(()=>NV.fluidez.reiniciar()); await fn(); let f=await p.evaluate(()=>Array.from(NV.fluidez.serie())); f=f.slice(0,-1);
    if(f.length<5){ console.log('  '+nombre.padEnd(34)+'sin cuadros'); return null; }
    const c=[...f].sort((a,b)=>a-b), m=f.reduce((a,x)=>a+x,0)/f.length; const r={fps:1000/m,p95:c[Math.floor(c.length*.95)],max:c[c.length-1],n:f.length};
    console.log('  '+nombre.padEnd(34)+'FPS '+r.fps.toFixed(1).padStart(5)+' · p95 '+r.p95.toFixed(0).padStart(4)+' ms · peor '+r.max.toFixed(0).padStart(4)+' ms ('+r.n+' cuadros)'); return r; };
  const mover=async(teclas,ms)=>{ for(const k of teclas) await p.keyboard.down(k); await esp(ms); for(const k of teclas) await p.keyboard.up(k); };
  await medir('quieto, horneando de fondo',()=>esp(2500));
  await medir('caminando (con el horneado en curso)',()=>mover(['ArrowRight'],3500));
  await foto('caminar');
  await esp(1500);
  const e1=await p.evaluate(()=>NV.capas.estadisticas()); console.log('  ... piezas horneadas hasta ahora: '+e1.capasHorneadas+' · conjuntos armados: '+e1.compuestos+' · cola: '+e1.cola);
  /* correr (Mayús + flecha) */
  await p.keyboard.down('Shift'); await medir('corriendo',()=>mover(['ArrowDown'],3000)); await foto('correr'); await p.keyboard.up('Shift');
  /* todo horneado: cuánto tarda el plan completo (reposo, caminar, correr y el ataque del arma) y secuencias de capturas del juego real */
  if(process.env.PLAN){
    await p.evaluate(()=>{ NV.equipo.poner(NV.jugadorP,'espada_hierro'); });
    const tp=Date.now(); let ult=-1;
    for(;;){ const a=await p.evaluate(()=>NV.capas.avancePlan()); if(a.hechos>=a.total||Date.now()-tp>1500000) break; if(a.hechos!==ult){ ult=a.hechos; } await esp(3000); }
    const ap=await p.evaluate(()=>NV.capas.avancePlan()); console.log('  horneado de fondo completo (reposo 8 cuadros, caminar, correr y ataque con espada, 16 vistas): '+ap.hechos+'/'+ap.total+' cuadros-vista en '+Math.round((Date.now()-tp)/1000)+' s tras la carga, con '+(await p.evaluate(()=>NV.capas.estadisticas().workers))+' worker(s)');
    const secuencia=async(nombre,n,accion,pausa)=>{ await accion(); for(let i=0;i<n;i++){ await p.screenshot({path:SAL+'/'+MODO+'-seq-'+nombre+'-'+String(i).padStart(2,'0')+'.png',clip:{x:490,y:195,width:150,height:170}}); if(pausa) await esp(pausa); } };
    await p.keyboard.down('ArrowRight'); await secuencia('caminar',10,async()=>{ await esp(300); },0); await p.keyboard.up('ArrowRight');
    await p.keyboard.down('Shift'); await p.keyboard.down('ArrowRight'); await secuencia('correr',10,async()=>{ await esp(500); },0); await p.keyboard.up('ArrowRight'); await p.keyboard.up('Shift');
    await esp(600);
    await secuencia('ataque',8,async()=>{ await p.evaluate(()=>{ const c=NV.jugadorC; c.ang=Math.PI/2; NV.control.forzarAtaque(c,Date.now(),{ang:c.ang,arma:NV.equipo.armaDe(NV.jugadorP)}); }); },0);
  }
  /* equipo: ponerse y quitarse; cuánto tarda en verse la pieza nueva */
  const equipar=async(id,quitar)=>{ const t=Date.now();
    await p.evaluate((id,q)=>{ const p=NV.jugadorP; window.__t0=performance.now(); window.__listo=null; if(q) NV.equipo.quitar(p,NV.equipo.ranuraDe(id)); else NV.equipo.poner(p,id); NV.equipo.alCambiar&&NV.equipo.alCambiar(p);
      const f=()=>{ if(NV.capas.visible(p)) window.__listo=performance.now()-window.__t0; else requestAnimationFrame(f); }; setTimeout(f,40); },id,!!quitar);
    await p.waitForFunction(()=>window.__listo!=null,{timeout:60000}).catch(()=>{}); return p.evaluate(()=>window.__listo); };
  const tiempos={};
  await p.evaluate(()=>{ NV.jugadorC.ang=0; });
  for(const [id,nom] of [['armadura_cuero','armadura de cuero'],['capa_roja','capa'],['espada_hierro','espada'],['casco_hierro','casco'],['botas_cuero','botas'],['guantes_cuero','guantes'],['cinturon_cuero','cinturón']]){
    tiempos[nom]=await equipar(id,false); await foto('equipo-'+nom.replace(/ /g,'_')); }
  console.log('  tiempo hasta ver la pieza puesta (ms): '+JSON.stringify(tiempos));
  ok(Object.values(tiempos).every(v=>v!=null),'cada pieza puesta termina viéndose');
  const quita={};
  for(const [id,nom] of [['capa_roja','capa'],['espada_hierro','espada'],['casco_hierro','casco']]){ quita[nom]=await equipar(id,true); await foto('sin-'+nom); }
  console.log('  tiempo hasta ver la pieza quitada (ms, vuelve del caché): '+JSON.stringify(quita));
  /* armadura de hierro + espada, y ataque */
  await equipar('armadura_hierro',false); await equipar('espada_hierro',false); await equipar('capa_roja',false); await foto('equipado');
  await p.evaluate(()=>{ NV.jugadorC.ang=0; });
  const ataque=await p.evaluate(()=>new Promise(res=>{ const c=NV.jugadorC; const t0=performance.now(); NV.control.forzarAtaque(c,Date.now(),{ang:c.ang,arma:NV.equipo.armaDe(NV.jugadorP)}); const seen=new Set(); const f=()=>{ const e=NV.capas.estado(NV.jugadorP); if(e&&e.clip) seen.add(e.clip+':'+e.f+(e.exacto?'':'*')); if(performance.now()-t0<1400) requestAnimationFrame(f); else res(Array.from(seen)); }; f(); }));
  console.log('  ataque: cuadros vistos (* = cuadro retenido, aún sin hornear): '+ataque.join(' '));
  await esp(300);
  const fin=await p.evaluate(()=>NV.capas.estadisticas());
  console.log('  total piezas horneadas '+fin.capasHorneadas+' en '+Math.round(fin.msBake)+' ms de trabajo ('+Math.round(fin.msBake/Math.max(1,fin.capasHorneadas))+' ms/pieza) · conjuntos '+fin.compuestos+' ('+Math.round(fin.msComponer/Math.max(1,fin.compuestos)*10)/10+' ms c/u)');
  ok(errores.length===0,'sin errores en la página'+(errores.length?': '+errores.slice(0,3).join(' | '):''));
  console.log(bien+' bien, '+mal+' mal'); await b.close(); if(srv) srv.close(); process.exit(mal?1:0);
})();
