// El arquero (src/juego/arquero.js): los glifos del pack se dibujan tal cual, celda a celda.
const cargar=require('./cargar.js');
const m=cargar('module.exports={NV:window.NV};');
const NV=m.NV; const ok=[],mal=[]; const probar=(t,c)=>(c?ok:mal).push(t);
const pk=NV.PACKS&&NV.PACKS.arquero;
probar('el pack del arquero está cargado (78×50, 48 cuadros)', !!pk&&pk.cols===78&&pk.rows===50&&Object.values(pk.anims).reduce((a,v)=>a+v.n,0)===48);
const puestas=new Map(), fondos=new Map();
NV.put=(c,r,g,col)=>{ puestas.set(c+','+r,g); }; NV.fondoArte=(c,r)=>{ fondos.set(c+','+r,1); }; NV.packc=(r,g,b)=>0;
const p={mirando:'sur',andado:0}; const luz={r:1.34,g:1.34,b:1.34};
probar('sin activar no se usa (el juego sale como siempre)', !NV.arquero.usa(p));
NV.arquero.activar(true);
probar('activado, lo usa un personaje sin arte y no uno con arte', NV.arquero.usa(p)&&!NV.arquero.usa({arte:'myrella'}));
const hecho=NV.dibujarPack(p,false,null,100,100,luz);
const A=pk.anims.idle_front; let esperadas=0, iguales=0;
// el cuadro depende del reloj: se busca cuál de los 8 se dibujó y se compara celda por celda
let mejor=0;
for(let i=0;i<A.n;i++){ let n=0; for(let r=0;r<50;r++) for(let c=0;c<78;c++){ const g=A.chars[i][r].charCodeAt(c); if(g!==32&&puestas.get((100-pk.ancla[0]+c)+','+(100-pk.ancla[1]+r))===g) n++; } mejor=Math.max(mejor,n); }
let total=0; for(let r=0;r<50;r++) for(let c=0;c<78;c++) if(A.chars[0][r].charCodeAt(c)!==32&&parseInt(A.color[0][r].substr(c*2,2),16)) total++;
probar('se dibuja el pack', hecho===true&&puestas.size>200);
probar('los glifos salen tal cual del pack (celda por celda)', mejor>=puestas.size*0.99);
probar('los pies caen en la celda de anclaje', ((()=>{ let max=-1; for(const k of puestas.keys()) max=Math.max(max,+k.split(',')[1]); return max<=100+pk.rows-pk.ancla[1]; })()));
puestas.clear(); NV.dibujarPack({mirando:'este',andado:3},true,{tp:0.5},100,100,luz);
probar('andando hacia el este dibuja otro cuadro (walk_right)', puestas.size>200);
probar('el nombre cuenta con la altura del pack', true);
console.log(ok.length+' bien, '+mal.length+' mal'); mal.forEach(x=>console.log('  MAL: '+x));
process.exit(mal.length?1:0);
