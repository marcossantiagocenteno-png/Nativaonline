/* Laboratorio del cuerpo: las ocho direcciones del muñeco, con sus controles.
   Sólo muestra; no cambia nada del juego. Colores: negro, blanco y oro viejo. */
(function(){
const C=window.NV.cuerpo;
const ORO='#b8923a';
document.body.style.cssText='margin:0;background:#000;color:#fff;font:14px/1.4 system-ui,sans-serif';
const panel=document.createElement('div');
panel.style.cssText='padding:12px;border-bottom:1px solid '+ORO+';display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center';
document.body.appendChild(panel);
const lienzo=document.createElement('canvas'); lienzo.style.cssText='display:block;margin:8px auto;background:#2a4a26';
document.body.appendChild(lienzo);

const est={edad:'adolescente',sexo:'mujer',peinado:'largo',complexion:'media',tono:0.45,pelo:0.3,alto:1.4,
           accion:'reposo',zoom:'24',luz:1};
function selector(etq,clave,opciones){
  const l=document.createElement('label'); l.textContent=etq+' ';
  const s=document.createElement('select'); s.style.cssText='background:#000;color:#fff;border:1px solid '+ORO;
  for(const [v,t] of opciones){ const o=document.createElement('option'); o.value=v; o.textContent=t; if(String(est[clave])===String(v)) o.selected=true; s.appendChild(o); }
  s.onchange=()=>{ est[clave]=s.value; if(clave==='edad'){ const r=C.rangoAltura(est.edad); est.alto=(r[0]+r[1])/2; barra.min=r[0]; barra.max=r[1]; barra.value=est.alto; rotulo(); } };
  l.appendChild(s); panel.appendChild(l);
}
function deslizador(etq,clave,min,max,paso){
  const l=document.createElement('label'); l.textContent=etq+' ';
  const s=document.createElement('input'); s.type='range'; s.min=min; s.max=max; s.step=paso; s.value=est[clave];
  s.oninput=()=>{ est[clave]=+s.value; if(clave==='alto') rotulo(); };
  l.appendChild(s); panel.appendChild(l); return s;
}
selector('Edad','edad',Object.keys(C.EDADES).map(k=>[k,C.EDADES[k].nombre]));
selector('Sexo','sexo',C.SEXOS.map(s=>[s,s]));
selector('Peinado','peinado',C.PEINADOS.map(s=>[s,s]));
selector('Cuerpo','complexion',Object.keys(C.COMPLEXIONES).map(s=>[s,s]));
deslizador('Piel','tono',0,1,0.01); deslizador('Pelo','pelo',0,1,0.01);
const barra=deslizador('Altura','alto',0.8,1.6,0.01); const dato=document.createElement('span'); panel.appendChild(dato);
function rotulo(){ dato.textContent=(+est.alto).toFixed(2)+' m'; } rotulo();
selector('Movimiento','accion',[['reposo','reposo'],['andar','andar']]);
selector('Zoom','zoom',[['13','lejos'],['24','medio'],['40','cerca']]);
{ const r=C.rangoAltura(est.edad); barra.min=r[0]; barra.max=r[1]; }

const CW=7, CH=14;
function ciclo(){
  const cpm=+est.zoom, rpm=Math.max(2,Math.round(cpm/3)), hpm=rpm*1.7, esc=cpm>=40?1:cpm>=24?1.5:2;
  const cuerpo=C.nuevo(est), ahora=Date.now()/1000, mov=est.accion==='andar'?1:0, cic=(ahora*1.05)%1;
  const dirs=C.DIRECCIONES, ancho=Math.ceil(0.34*cuerpo.alto*cpm)*2+1+3, alto=Math.ceil(1.12*cuerpo.alto*hpm)+7;
  const w=Math.floor(ancho*CW*esc), h=Math.floor(alto*CH*esc);
  lienzo.width=w*4+20; lienzo.height=h*2+30;
  const g=lienzo.getContext('2d'); g.textBaseline='middle'; g.textAlign='center'; g.font=Math.round(11.5*esc)+'px monospace';
  dirs.forEach((d,k)=>{
    const q=C.celdas(cuerpo,{t:ahora,mov:mov,ciclo:cic,sem:0.3},cpm,hpm,C.ANGULOS[d]);
    const ox=(k%4)*w+10+Math.floor((w-q.cols*CW*esc)/2), oy=Math.floor(k/4)*h+24;
    g.fillStyle='#fff'; g.font='12px sans-serif'; g.fillText(d,(k%4)*w+10+w/2,(Math.floor(k/4))*h+12); g.font=Math.round(11.5*esc)+'px monospace';
    for(let r=0;r<q.filas;r++) for(let c=0;c<q.cols;c++){
      const i=r*q.cols+c, gl=q.g[i]; if(!gl) continue;
      const v=q.col[i], R=(v>>16)&255, G=(v>>8)&255, B=v&255, X=ox+c*CW*esc, Y=oy+r*CH*esc;
      g.fillStyle='rgb('+Math.min(255,R*0.38*1.34|0)+','+Math.min(255,G*0.38*1.34|0)+','+Math.min(255,B*0.38*1.34|0)+')'; g.fillRect(X,Y,CW*esc,CH*esc);
      g.fillStyle='rgb('+Math.min(255,R*1.42|0)+','+Math.min(255,G*1.42|0)+','+Math.min(255,B*1.42|0)+')'; g.fillText(String.fromCharCode(gl),X+CW*esc/2,Y+CH*esc/2);
    }
  });
  requestAnimationFrame(ciclo);
}
ciclo();
})();
