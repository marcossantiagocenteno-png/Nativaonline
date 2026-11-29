// El aparejo de celdas, las acciones y el vestir (src/juego/aparejo.js, acciones.js, arquero.js).
const cargar=require('./cargar.js');
const m=cargar('module.exports={NV:window.NV};');
const NV=m.NV, A=NV.aparejo; const ok=[],mal=[]; const probar=(t,c)=>(c?ok:mal).push(t);
const pk=NV.PACKS.arquero;
const f0=A.decodificar(pk,'idle_front',0), ex=A.extremos(f0);
const cuenta=f=>{ let n=0; for(const v of f.c) if(v) n++; return n; };
probar('el cuadro se decodifica con sus celdas', cuenta(f0)>500&&ex.bot>ex.top+35);

const r90=A.rotar(f0,Math.PI/2);
probar('girar 90° acuesta la figura (más ancha que alta)', r90.cols>r90.rows*2&&cuenta(r90)>cuenta(f0)*0.4);
probar('girar 0° no cambia nada', A.rotar(f0,0)===f0);
const glifosV=new Set(); for(let i=0;i<f0.g.length;i++) if(f0.c[i]) glifosV.add(f0.g[i]);
const glifosR=new Set(); for(let i=0;i<r90.g.length;i++) if(r90.c[i]) glifosR.add(r90.g[i]);
probar('girar sólo usa glifos del pack (más los trazos)', [...glifosR].every(g=>glifosV.has(g)||[45,47,92,124].includes(g)));
const cz=A.cizalla(f0,ex.top,ex.bot,6);
probar('inclinar mueve la cabeza y deja los pies', cz.cols>f0.cols&&cuenta(cz)===cuenta(f0));
const co=A.comprimir(f0,ex.top+20,ex.top+40,0.5);
probar('agachar baja la cabeza y conserva los pies', A.extremos(co).top>ex.top+5&&A.extremos(co).bot===ex.bot);
const esp=A.espejo(A.espejo(f0)); let igual=true; for(let i=0;i<f0.g.length;i++) if(esp.c[i]!==f0.c[i]||esp.g[i]!==f0.g[i]) igual=false;
probar('espejar dos veces devuelve el original', igual);

/* colores */
const azul=A.recolorear(pk,{ropa:{h:215,l:1.1}});
let cambia=0; for(let i=0;i<pk.paleta.length;i++) if(A.zona(pk.paleta[i])==='ropa'&&azul.paleta[i].join()!==pk.paleta[i].join()) cambia++;
probar('recolorear cambia la ropa y no toca el original', cambia>20&&A.zona(pk.paleta[60])!==undefined&&pk.paleta[60].join()===NV.PACKS.arquero.paleta[60].join());
const pielO=A.recolorear(pk,{piel:{r:100,g:60,b:40}});
let pielCambia=0; for(let i=0;i<pk.paleta.length;i++) if(A.zona(pk.paleta[i])==='piel'&&pielO.paleta[i][0]<pk.paleta[i][0]) pielCambia++;
probar('la piel puede oscurecerse', pielCambia>3);

/* acciones: el reloj es falso y cada escena parte de un instante propio */
let base=1000000; const real=Date.now; Date.now=()=>base*1000;
const p={mirando:'este',andado:0,zancada:5.1}, exE=A.extremos(A.decodificar(pk,'idle_right',0));
const en=(t,and,pp)=>{ const antes=base; base=antes+t; const q=NV.acciones.cuadro(pk,pp||p,and,{tp:0.3},base); base=antes; return q; };
const nueva=()=>{ base+=100; };
const huella=q=>q.f.cols+'x'+q.f.rows+':'+q.f.c.slice(0,3000).join('')+q.f.g.slice(0,3000).join('');
probar('sin acción, quieta: cuadro del pack', en(0,false).f.cols===pk.cols);
nueva(); NV.acciones.iniciar(p,'golpear');
probar('golpear se mueve en el tiempo', huella(en(0.15,false))!==huella(en(0.3,false)));
en(0.8,false); probar('golpear termina solo', NV.acciones.actual(p)==='');
nueva(); NV.acciones.iniciar(p,'recoger'); const rc=en(0.45,false);
probar('recoger agacha la figura', A.extremos(rc.f).top>exE.top+4);
en(1.2,false);
nueva(); NV.acciones.iniciar(p,'morir');
const cae=en(0.3,false), tend=en(1.4,false), tend2=en(5,false);
probar('caer inclina y tendida queda acostada', huella(cae)!==huella(en(0,false))&&tend.f.cols>tend.f.rows*1.5&&huella(tend)===huella(tend2));
probar('morir no se levanta solo', NV.acciones.actual(p)==='morir');
NV.acciones.revivir(p); en(1.0,false);
probar('revivir la levanta', NV.acciones.actual(p)==='');
nueva(); NV.acciones.iniciar(p,'sentarse'); en(0.5,false);
probar('sentarse deja la figura sentada hasta levantarse', NV.acciones.actual(p)==='sentado');
const sen=en(0.5,false); probar('sentada se ve más baja', A.extremos(sen.f).top>exE.top+4);
nueva(); NV.acciones.iniciar(p,'sentarse'); en(0.5,false); probar('sentarse otra vez, la levanta', NV.acciones.actual(p)==='');
const c1=en(0,true), pc={mirando:'este',andado:0,zancada:5.1,corriendo:true}, c2=en(0,true,pc);
probar('correr inclina hacia adelante (más ancho que andar)', c2.f.cols>c1.f.cols);

/* vestir */
const q=NV.arquero.crear({ropa:'azul',tono:0.2,pelo:'negro',nombre:'Nueva'});
probar('crear un personaje con aspecto', q.aspecto.ropa==='azul'&&q.nombre==='Nueva');
Date.now=real;
console.log(ok.length+' bien, '+mal.length+' mal'); mal.forEach(x=>console.log('  MAL: '+x));
process.exit(mal.length?1:0);
