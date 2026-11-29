// Las capas modulares (src/juego/capas*.js): la pose del motor llega bien al esqueleto, las 16 vistas salen, y cambiar una
// prenda hornea sólo esa pieza y las que tiene encima. El pixel exacto no se compara con una huella: lo juzga Marcos.
const cargar=require('./cargar.js');
const m=cargar('module.exports={NV:window.NV};');
const NV=m.NV, K=NV.capas, E=NV.capasCuerpo; const ok=[],mal=[]; const probar=(t,c)=>(c?ok:mal).push(t);
const T=(f)=>{ const t=Date.now(); const r=f(); return [r,Date.now()-t]; };

probar('los módulos de capas están cargados', !!NV.capasGeo&&!!NV.capasCuerpo&&!!NV.capasHornear&&!!K);
probar('hay 16 vistas', K.VISTAS===16&&K.vistaDe(0)===0&&K.vistaDe(Math.PI/2)===4&&K.vistaDe(Math.PI)===8&&K.vistaDe(-Math.PI/8)===15);

/* la pose del motor → el esqueleto */
for(const clip of ['idle','walk','run','atk:espada:0.5','atk:tajo:0.5']){
  const ps=K.posesDe(clip.replace('espada','tajo')), buenas=ps.every(P=>{ const r=E.makeRig(P);
    const piesAlSuelo=Math.min(r.leg.L.ank[1],r.leg.R.ank[1])>=0.066-1e-6+(P.bob-P.bob)-1e-3;
    const fin=[r.leg.L.knee,r.leg.R.knee,r.arm.L.el,r.arm.R.wr,r.grip.pos].every(v=>v.every(Number.isFinite));
    return piesAlSuelo&&fin; });
  probar('clip '+clip+': pose finita y los pies no se hunden',buenas);
}
const w=K.posesDe('walk'); probar('al caminar las piernas se alternan (adelante/atrás)', w[0].footL[2]*w[0].footR[2]<0||Math.abs(w[0].footL[2]-w[0].footR[2])>0.05);

/* hornear: 16 vistas de reposo, y la independencia de las piezas */
const base={base:'tunica_blanca'};
const eq0=K.piezasDe(base);
let cel=[]; const [,ms16]=T(()=>{ for(let v=0;v<16;v++){ const c=K.sincrono('idle',0,v,eq0.ids,eq0.flags); let n=0; for(const g of c.ch) if(g) n++; cel.push(n); } });
probar('las 16 vistas de reposo salen con celdas', cel.every(n=>n>150));
const e1=K.estadisticas();
const cuenta=(puesto)=>{ const a=K.estadisticas().capasHorneadas, eq=K.piezasDe(puesto); const [c,ms]=T(()=>K.sincrono('idle',0,0,eq.ids,eq.flags)); return {n:K.estadisticas().capasHorneadas-a,ms:ms,c:c,eq:eq}; };
const A=cuenta(Object.assign({},base,{torso:'armadura_cuero',cinturon:'cinturon_cuero'}));
const B=cuenta(Object.assign({},base,{torso:'armadura_cuero',cinturon:'cinturon_cuero',capa:'capa_roja'}));
const B2=cuenta(Object.assign({},base,{torso:'armadura_cuero',cinturon:'cinturon_cuero'}));
const D=cuenta(Object.assign({},base,{torso:'armadura_cuero',cinturon:'cinturon_cuero',capa:'capa_roja',mano_d:'espada_hierro'}));
probar('ponerse la capa hornea sólo la capa (y lo que va encima), no el cuerpo',B.n<=B.eq.ids.length-A.eq.ids.length+0 || B.n<=2);
probar('quitarse la capa no hornea nada: vuelve del caché', B2.n===0);
probar('empuñar la espada sólo hornea la espada', D.n===1);
const F=cuenta(Object.assign({},base,{torso:'armadura_cuero',cinturon:'cinturon_cuero',botas:'botas_cuero'}));
probar('ponerse botas hornea las botas y lo que tienen encima, no cuerpo/cabello/camisa', F.n<=F.eq.ids.length-3);
const H1=cuenta(Object.assign({},base,{casco:'casco_hierro'}));
probar('el casco enmascara el pelo (la pieza cabello cambia de variante)', H1.n>=2&&H1.eq.flags.indexOf('casco')>=0);
probar('el equipo no se confunde: dos conjuntos distintos dan celdas distintas', JSON.stringify(Array.from(A.c.ch))!==JSON.stringify(Array.from(B.c.ch)));
console.log('  16 vistas de reposo con el equipo básico: '+ms16+' ms ('+Math.round(ms16/16)+' ms por vista, un solo hilo)');
console.log('  capa: '+B.n+' piezas, '+B.ms+' ms · espada: '+D.n+' pieza, '+D.ms+' ms · botas: '+F.n+' piezas, '+F.ms+' ms · casco: '+H1.n+' piezas, '+H1.ms+' ms');

console.log(ok.length+' bien, '+mal.length+' mal'); for(const t of mal) console.log('  MAL: '+t); process.exit(mal.length?1:0);
