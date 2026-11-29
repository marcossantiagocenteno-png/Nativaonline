/* Nativa Online — capas, parte 1: geometría, sombreado por material, rasterizador y conversión a glifos.
   Es el pipeline del laboratorio (mallas facetadas con UV → z-buffer → sombreado por píxel → oclusión entre capas → glifos
   por estructura local) escrito en JavaScript puro. Sin dependencias, script clásico, también corre en un worker.
   Una escena (Scene) es la malla de UNA pieza; render() la dibuja en su propia capa, con su propia profundidad.
   Todo en metros (la altura del personaje es 1). Ningún número llega al jugador. */
(function(root){
'use strict';
const NV=root.NV||(root.NV={});

const COLS=78, ROWS=50, CW=7, CH=14, K=2;          // la rejilla del pack del arquero: una celda del pack = una celda del mundo
const HW=COLS*CW*K, HH=ROWS*CH*K, ANX=39*CW*K, ANY=48*CH*K, UNIT=43*CH*K;
const PITCH=0.17;
const CPX=CW*K, CPY=CH*K;                         // píxeles por celda (14 × 28)

/* ───────── vectores (arreglos de 3) ───────── */
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2]);
const norm=a=>{ const n=len(a); return n>1e-9?[a[0]/n,a[1]/n,a[2]/n]:[a[0],a[1],a[2]]; };
const lerp=(a,b,t)=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t,a[2]*(1-t)+b[2]*t];
const rotY=(p,a)=>{ const c=Math.cos(a), s=Math.sin(a); return [p[0]*c+p[2]*s,p[1],-p[0]*s+p[2]*c]; };
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const sst=(a,b,x)=>{ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };

/* azar entero positivo (31 bits), estable: el mismo para la misma celda y capa */
function hsh(a,b,c,d){ return ((Math.imul(a,73856093)^Math.imul(b,19349663)^Math.imul(c,83492791)^Math.imul(d|0,-1640531535))&0x7fffffff); }

/* ───────── la escena de una pieza ───────── */
class Scene{
  constructor(){ this.tris=[]; this.yaw={p:0,c:0,h:0,w:0}; this.grp='p'; this.seed=0; this.lean=0; this.leanY=0.5; }
  /* de coordenadas del grupo a las del personaje: giro del grupo y, para tronco y cabeza, la inclinación hacia adelante */
  tf(P){
    let q=rotY(P,this.yaw[this.grp]);
    if(this.lean&&(this.grp==='c'||this.grp==='h')){ const dy=q[1]-this.leanY; if(dy>0) q=[q[0],q[1],q[2]+this.lean*dy]; }
    return q;
  }
  _add(tris,uvs,n,color,mat,two,jit,nv){
    for(let i=0;i<tris.length;i++){
      const t=tris[i], v=[t[0][0],t[0][1],t[0][2],t[1][0],t[1][1],t[1][2],t[2][0],t[2][1],t[2][2]];
      const u=uvs[i], uv=[u[0][0],u[0][1],u[1][0],u[1][1],u[2][0],u[2][1]];
      this.seed++; let j=1.0;
      if(jit) j=0.95+0.10*((hsh(this.seed,17,29)&255)/255);
      const c=[clamp(color[0]*j,0,255),clamp(color[1]*j,0,255),clamp(color[2]*j,0,255)];
      let nvv=null; if(nv){ const q=nv[i]; nvv=[q[0][0],q[0][1],q[0][2],q[1][0],q[1][1],q[1][2],q[2][0],q[2][1],q[2][2]]; }
      this.tris.push({v:v,n:n,nv:nvv,uv:uv,c:c,m:mat,two:two,S:(this.seed*13.7)%97});
    }
  }
  quad(a,b,c,d,color,mat,o){
    o=o||{}; const uv=o.uv||[[0,0],[1,0],[1,1],[0,1]];
    a=this.tf(a); b=this.tf(b); c=this.tf(c); d=this.tf(d);
    const n=o.normal?norm(this.tf(o.normal)):norm(cross(sub(b,a),sub(c,a)));
    this._add([[a,b,c],[a,c,d]],[[uv[0],uv[1],uv[2]],[uv[0],uv[2],uv[3]]],n,color,mat,!!o.two,o.jit!==false);
  }
  frustum(p0,p1,r0,r1,sides,color,mat,o){
    o=o||{}; const rot=o.rot||0, cap0=o.cap0!==false, cap1=o.cap1!==false, pleat=o.pleat==null?1:o.pleat, two=!!o.two;
    let a=sub(p1,p0); const L=len(a); if(L<1e-9) return; a=mul(a,1/L);
    let f=o.f?o.f.slice():[0,0,1];
    if(Math.abs(dot(a,norm(f)))>0.97) f=Math.abs(a[0])<.9?[1,0,0]:[0,0,1];
    const sv=norm(cross(a,f)), ff=norm(cross(sv,a));
    const ring=(p,r)=>{ const out=[]; for(let k=0;k<sides;k++){ const ph=rot+2*Math.PI*k/sides, m=(k%2)?pleat:1.0;
      out.push(add(add(p,mul(sv,r[0]*m*Math.cos(ph))),mul(ff,r[1]*m*Math.sin(ph)))); } return out; };
    const R0=ring(p0,r0), R1=ring(p1,r1), ctr=mul(add(p0,p1),0.5);
    for(let k=0;k<sides;k++){
      const k2=(k+1)%sides, q=[R0[k],R0[k2],R1[k2],R1[k]];
      let n=norm(cross(sub(q[1],q[0]),sub(q[2],q[0])));
      const sum=[q[0][0]+q[1][0]+q[2][0]+q[3][0],q[0][1]+q[1][1]+q[2][1]+q[3][1],q[0][2]+q[1][2]+q[2][2]+q[3][2]];
      const cc=sub(mul(sum,0.25),ctr);
      if(dot(n,sub(cc,mul(a,dot(cc,a))))<0) n=mul(n,-1);
      const qt=q.map(x=>this.tf(x)); n=norm(this.tf(n));
      const u0=k/sides, u1=(k+1)/sides;
      this._add([[qt[0],qt[1],qt[2]],[qt[0],qt[2],qt[3]]],[[[u0,0],[u1,0],[u1,1]],[[u0,0],[u1,1],[u0,1]]],n,color,mat,two,true);
    }
    for(const [cap,R,sg] of [[cap0,R0,-1],[cap1,R1,1]]){
      if(!cap) continue;
      let c=[0,0,0]; for(const x of R) c=add(c,x); c=mul(c,1/sides);
      for(let k=0;k<sides;k++){
        const a1=2*Math.PI*k/sides, a2=2*Math.PI*(k+1)/sides;
        this._add([[this.tf(c),this.tf(R[k]),this.tf(R[(k+1)%sides])]],[[[.5,.5],[.5+.5*Math.cos(a1),.5+.5*Math.sin(a1)],[.5+.5*Math.cos(a2),.5+.5*Math.sin(a2)]]],
          norm(this.tf(mul(a,sg))),color,mat,two,true);
      }
    }
  }
  box(c,ax,ay,az,color,mat,o){
    o=o||{}; const co={};
    for(const i of [-1,1]) for(const j of [-1,1]) for(const k of [-1,1]) co[i+','+j+','+k]=add(add(add(c,mul(ax,i)),mul(ay,j)),mul(az,k));
    const faces=[[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1],ax],[[-1,-1,1],[-1,1,1],[-1,1,-1],[-1,-1,-1],mul(ax,-1)],
                 [[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1],ay],[[-1,-1,1],[-1,-1,-1],[1,-1,-1],[1,-1,1],mul(ay,-1)],
                 [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],az],[[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1],mul(az,-1)]];
    for(const [a,b,cc,d,n] of faces){
      const q=[co[a.join(',')],co[b.join(',')],co[cc.join(',')],co[d.join(',')]].map(x=>this.tf(x));
      this._add([[q[0],q[1],q[2]],[q[0],q[2],q[3]]],[[[0,0],[1,0],[1,1]],[[0,0],[1,1],[0,1]]],norm(this.tf(n)),color,mat,!!o.two,true);
    }
  }
  /* G: [filas][columnas] de puntos. u = columna, v = fila. center: punto interior (malla cerrada) para orientar normales */
  grid(G,color,mat,o){
    o=o||{}; const closed=!!o.closed, center=o.center, two=!!o.two, uscale=o.uscale==null?1:o.uscale;
    const R=G.length, C=G[0].length; G=G.map(row=>row.map(p=>this.tf(p)));
    const nc=closed?C:C-1, fn={};
    const ctf=center?this.tf(center):null;
    for(let i=0;i<R-1;i++) for(let j=0;j<nc;j++){
      const j2=(j+1)%C, a=G[i][j], b=G[i][j2], c=G[i+1][j2], d=G[i+1][j];
      let n=norm(add(cross(sub(b,a),sub(c,a)),cross(sub(c,a),sub(d,a))));
      if(ctf){ const cc=sub(mul(add(add(a,b),add(c,d)),0.25),ctf); cc[1]=0; if(dot(n,cc)<0) n=mul(n,-1); }
      fn[i*1000+j]=n;
    }
    const vn=[]; for(let i=0;i<R;i++){ vn.push([]); for(let j=0;j<C;j++) vn[i].push([0,0,0]); }
    for(let i=0;i<R-1;i++) for(let j=0;j<nc;j++){
      const n=fn[i*1000+j], j2=(j+1)%C;
      for(const [ii,jj] of [[i,j],[i,j2],[i+1,j2],[i+1,j]]) vn[ii][jj]=add(vn[ii][jj],n);
    }
    for(let i=0;i<R;i++) for(let j=0;j<C;j++) vn[i][j]=norm(vn[i][j]);
    for(let i=0;i<R-1;i++) for(let j=0;j<nc;j++){
      const j2=(j+1)%C, a=G[i][j], b=G[i][j2], c=G[i+1][j2], d=G[i+1][j];
      const uu0=j/nc*uscale, uu1=(j+1)/nc*uscale, vv0=i/(R-1), vv1=(i+1)/(R-1), n=fn[i*1000+j];
      this._add([[a,b,c],[a,c,d]],[[[uu0,vv0],[uu1,vv0],[uu1,vv1]],[[uu0,vv0],[uu1,vv1],[uu0,vv1]]],n,color,mat,two,true,
        [[vn[i][j],vn[i][j2],vn[i+1][j2]],[vn[i][j],vn[i+1][j2],vn[i+1][j]]]);
    }
  }
  /* mechón con volumen propio: normales de vértice abombadas hacia los lados */
  ribbon(pts,w0,w1,hint,color,mat,bulge){
    bulge=bulge==null?0.80:bulge;
    pts=pts.map(p=>this.tf(p)); hint=this.tf(hint); const n=pts.length, Ls=[], Rs=[], sides=[];
    for(let i=0;i<n;i++){
      const t=sub(pts[Math.min(i+1,n-1)],pts[Math.max(i-1,0)]), side=norm(cross(t,hint)); sides.push(side);
      const w=w0+(w1-w0)*i/(n-1); Ls.push(sub(pts[i],mul(side,w/2))); Rs.push(add(pts[i],mul(side,w/2)));
    }
    for(let i=0;i<n-1;i++){
      const a=Ls[i], b=Rs[i], c=Rs[i+1], d=Ls[i+1];
      let nn=norm(cross(sub(b,a),sub(d,a))); if(dot(nn,hint)<0) nn=mul(nn,-1);
      const vn=(k,sg)=>norm(add(nn,mul(sides[k],sg*bulge)));
      const nvs=[[vn(i,-1),vn(i,1),vn(i+1,1)],[vn(i,-1),vn(i+1,1),vn(i+1,-1)]];
      const v0=i/(n-1), v1=(i+1)/(n-1);
      this._add([[a,b,c],[a,c,d]],[[[0,v0],[1,v0],[1,v1]],[[0,v0],[1,v1],[0,v1]]],nn,color,mat,true,true,nvs);
    }
  }
}

/* ───────── ruido y rampas ───────── */
const frac=x=>x-Math.floor(x);
const hh=(x,y)=>frac(Math.abs(Math.sin(x*127.1+y*311.7)*43758.5453));
function vn_(x,y){
  const xi=Math.floor(x), yi=Math.floor(y); let xf=x-xi, yf=y-yi;
  xf=xf*xf*(3-2*xf); yf=yf*yf*(3-2*yf);
  const a=hh(xi,yi), b=hh(xi+1,yi), c=hh(xi,yi+1), d=hh(xi+1,yi+1);
  return a*(1-xf)*(1-yf)+b*xf*(1-yf)+c*(1-xf)*yf+d*xf*yf;
}
const fbm=(x,y)=>0.55*vn_(x,y)+0.30*vn_(x*2.1+7,y*2.1+3)+0.15*vn_(x*4.3+1,y*4.3+9);

const OUT=[0,0,0];
/* rampa fría (piel, tela, acero) y cálida (oro, cuero, pelo): sombra → color → luz */
function ramp(c,t,o){
  t=clamp(t,0,1);
  const s0=c[0]*.30+3, s1=c[1]*.36+5, s2=c[2]*.52+14, h0=c[0]*1.30+30, h1=c[1]*1.30+20, h2=c[2]*1.30+8;
  if(t<.5){ const k=t*2; o[0]=s0+(c[0]-s0)*k; o[1]=s1+(c[1]-s1)*k; o[2]=s2+(c[2]-s2)*k; }
  else { const k=(t-.5)*2; o[0]=c[0]+(h0-c[0])*k; o[1]=c[1]+(h1-c[1])*k; o[2]=c[2]+(h2-c[2])*k; }
}
function rampw(c,t,o){
  t=clamp(t,0,1);
  const s0=c[0]*.36+6, s1=c[1]*.27+3, s2=c[2]*.20+5, h0=c[0]*1.28+16, h1=c[1]*1.28+11, h2=c[2]*1.28+6;
  if(t<.5){ const k=t*2; o[0]=s0+(c[0]-s0)*k; o[1]=s1+(c[1]-s1)*k; o[2]=s2+(c[2]-s2)*k; }
  else { const k=(t-.5)*2; o[0]=c[0]+(h0-c[0])*k; o[1]=c[1]+(h1-c[1])*k; o[2]=c[2]+(h2-c[2])*k; }
}

const LIGHT=norm([-0.40,0.62,0.68]), FILL=norm([0.75,0.15,-0.45]);
const CAMV=[0,Math.sin(PITCH),Math.cos(PITCH)], HALF=norm(add(LIGHT,CAMV));
const EXPO={7:.58,9:.54,6:.58,8:.80,2:.74,5:.66,4:.64,3:.64,1:.64}, CAMP={7:150,9:160,6:150,8:150};

/* el sombreador por material. Devuelve el color en OUT (0–255) */
function shade(mat,c,u,v,nx,ny,nz,seed){
  const nl=Math.sqrt(nx*nx+ny*ny+nz*nz)||1e-9; nx/=nl; ny/=nl; nz/=nl;
  const L=clamp(nx*LIGHT[0]+ny*LIGHT[1]+nz*LIGHT[2],0,1), F=clamp(nx*FILL[0]+ny*FILL[1]+nz*FILL[2],0,1);
  const nv=clamp(nx*CAMV[0]+ny*CAMV[1]+nz*CAMV[2],0,1), R=(1-nv)*(1-nv)*(1-nv);
  const t0=0.14+0.66*L+0.12*F+0.10*(ny*.5+.5);
  const sp=clamp(nx*HALF[0]+ny*HALF[1]+nz*HALF[2],0,1);
  const uu=u+seed, vv=v+seed*.37, o=OUT;
  const l3=(mat===2||mat===8||mat===7||mat===9||mat===6);   // estos cinco los afina el laboratorio 3; el resto conserva la exposición del 2
  let expo=l3?EXPO[mat]:.64, camp=l3?(CAMP[mat]||255):255;
  switch(mat){
    case 1: { // piel
      const t=t0+.05*Math.sin(Math.PI*v)-.10*(sst(.86,1,v)+sst(.14,0,v))+.05*(fbm(uu*9,vv*9)-.5);
      ramp(c,t,o); const g=Math.exp(-(((L-.22)/.16)**2)), s=Math.pow(sp,26)*.22;
      o[0]+=26*g+38*R*.55+60*s; o[1]+=7*g+20*R*.55+40*s; o[2]+=0*g+10*R*.55+28*s; break; }
    case 2: { // pelo: mechón con volumen, raíz oscura, brillo anisótropo, subhebras
      const h1=frac(seed*0.6180339), edge=sst(0,.16,Math.min(u,1-u)), a2=Math.abs(2*u-1), cyl=1-a2*a2;
      const spec=Math.exp(-(((v-(.20+.40*h1))/.085)**2))*(.20+.80*L)*(.30+.70*cyl);
      const sb=frac(u*(2.4+3*h1)+h1*9)<.10?1:0;
      const t=t0*.78+.10*(vn_(u*5+seed,v*3)-.5)+.13*(vn_(u*48+seed,v*2.4)-.5)-.22*sb*(.4+.6*cyl)-.30*(1-edge)-.30*sst(.26,0,v)+.10*sst(.80,1,v)+.10*(cyl-.5);
      rampw(c,Math.min(t,.64),o);
      const k=spec*(.12+.88*L)*edge, m=.90+.14*h1;
      o[0]=(o[0]+k*120)*m; o[1]=(o[1]+k*80)*m; o[2]=(o[2]+k*46)*m;
      const yl=o[0]*.30+o[1]*.55+o[2]*.15; o[0]=o[0]*.80+yl*.20; o[1]=o[1]*.80+yl*.20; o[2]=o[2]*.80+yl*.20; break; }
    case 3: { // tela fina
      const amp=.05+.13*sst(.45,1,v), fold=Math.sin(v*17+u*8+2.4*fbm(uu*3,vv*3))*amp;
      const t=t0+fold+.05*(vn_(u*60+seed,v*60)-.5)-(u<.035?.14:0)-.16*sst(.92,.955,v);
      ramp(c,t,o);
      if(Math.abs(v-.90)<.010&&frac(u*70)<.55){ o[0]=o[0]*.55+150*.45; o[1]=o[1]*.55+160*.45; o[2]=o[2]*.55+150*.45; } break; }
    case 4: { // falda plisada
      const fr=frac(u*12), fold=Math.abs(2*fr-1), drape=(fbm(u*5+seed,v*2.4)-.5)*.34;
      let t=t0+.34*(.5-fold)*(.6+.4*sst(.1,.8,v))+drape*1.25-.30*(1-sst(0,.16,v))+.10*sst(.2,.9,v)*(fold<.15?1:0);
      if(frac(u*4)<.012) t-=.16;
      t+=.02*(vn_(u*200,v*150)-.5);
      if(v>.915) t=t-.12+.04*Math.sin(u*120);
      ramp(c,t,o);
      const s1=sst(.42,0,t), s2=sst(.62,1.0,t);
      o[0]+=-14*s1+40*s2; o[1]+=4*s1+34*s2; o[2]+=20*s1-26*s2;
      const dust=sst(.74,1,v)*.28*fbm(uu*12,vv*6);
      o[0]=o[0]*(1-dust)+118*dust; o[1]=o[1]*(1-dust)+98*dust; o[2]=o[2]*(1-dust)+62*dust;
      if(Math.abs(v-.925)<.011){ o[0]=o[0]*.25+230*.75; o[1]=o[1]*.25+196*.75; o[2]=o[2]*.25+112*.75; }
      if(Math.abs(v-.945)<.006&&frac(u*160)<.5){ o[0]=o[0]*.6+210*.4; o[1]=o[1]*.6+200*.4; o[2]=o[2]*.6+160*.4; } break; }
    case 5: { // cuero
      const g=fbm(uu*38,vv*38), e2=Math.min(v,1-v);
      const t=t0+.13*(g-.5)+.22*(1-sst(0,.06,e2))-.14*Math.exp(-(((e2-.04)/.012)**2));
      ramp(c,t,o); const s=Math.pow(sp,18)*.30; o[0]+=110*s; o[1]+=70*s; o[2]+=36*s;
      for(const vc of [.12,.88]) if(Math.abs(v-vc)<.012&&frac(u*46)<.55){ o[0]=o[0]*.35+206*.65; o[1]=o[1]*.35+176*.65; o[2]=o[2]*.35+124*.65; } break; }
    case 6: { // placa / cuero endurecido
      const e=Math.min(Math.min(u,1-u),Math.min(v,1-v));
      const t=t0+.22*(1-sst(0,.06,e))-.26*Math.exp(-(((e-.012)/.010)**2))+.10*(vn_(u*3+seed,v*90)-.5)+.12*(vn_(u*55,v*6+seed)>.78?1:0);
      rampw(c,Math.min(t,.72),o);
      for(const [cu,cv] of [[.13,.13],[.87,.13],[.13,.87],[.87,.87]]) if(Math.hypot(u-cu,v-cv)<.05){ o[0]=o[0]*.5+170*.5; o[1]=o[1]*.5+160*.5; o[2]=o[2]*.5+140*.5; }
      const s=Math.pow(sp,24)*.2; o[0]+=50*s; o[1]+=44*s; o[2]+=36*s; break; }
    case 7: case 9: { // acero / oro: reflejo de entorno por bandas + bisel + cepillado; brillo contenido
      const e=Math.min(Math.min(u,1-u),Math.min(v,1-v)), ee=ny*.72+nx*.22;
      const env=.16+.46*sst(-.35,.8,ee)+.34*Math.exp(-(((ee-.14)/.075)**2))-.16*sst(.2,-.7,ee);
      const brush=.030*(vn_(u*2+seed,v*110)-.5)+.014*(vn_(u*70+seed,v*5)-.5);
      let t=env*.88+.10*L+.12*(1-sst(0,.05,e))-.24*Math.exp(-(((e-.010)/.008)**2))+brush; t=Math.min(t,.78);
      if(mat===7){
        ramp(c,t,o); const s1=Math.pow(sp,70)*.50, s2=Math.pow(sp,18)*.16;
        o[0]=(o[0]+200*s1+60*s2)*.95; o[1]=(o[1]+205*s1+70*s2)*1.0; o[2]=(o[2]+220*s1+90*s2)*1.08;
      } else { rampw(c,t,o); const s=Math.pow(sp,36)*.30; o[0]+=210*s; o[1]+=180*s; o[2]+=110*s; } break; }
    case 8: { // capa: tela gruesa, pliegues vía normales + trama vertical + dobladillo gastado
      const fold=Math.sin(u*9+v*3.6+2.6*fbm(uu*2.2,vv*2.2))*.30;
      const weave=(vn_(u*34+seed,v*150)-.5)*.10+(vn_(u*150+seed,v*34)-.5)*.06;
      let t=t0*.92+fold+.20*(fbm(uu*6,vv*6)-.5)+weave-.24*sst(.88,1,v)*(vn_(u*30,3)>.30?1:0)-(v<.05?.10:0)-.14*(1-sst(0,.05,Math.min(u,1-u)));
      t=clamp(.5+(t-.5)*1.7,0,.86);
      rampw(c,t,o); o[0]*=.98; o[1]*=.96; o[2]*=1.04;
      const s1=sst(.38,0,t), s2=sst(.60,.9,t);
      o[0]+=-22*s1+26*s2; o[1]+=-8*s1+16*s2; o[2]+=26*s1-4*s2;
      if(v>.955){ o[0]=o[0]*.62+70*.38; o[1]=o[1]*.62+52*.38; o[2]=o[2]*.62+40*.38; } break; }
    case 10: { // laca del arco
      const s1=Math.exp(-(((u-.30)/.10)**2)), s2=Math.pow(sp,30)*.4;
      ramp(c,.06+.26*L+.1*F,o); const k=s1*(.35+.65*L);
      o[0]+=140*k+200*s2; o[1]+=150*k+200*s2; o[2]+=175*k+210*s2; break; }
    case 11: { // rasgos
      o[0]=c[0]; o[1]=c[1]; o[2]=c[2];
      if(Math.hypot(u-.68,v-.68)<.16){ o[0]=232; o[1]=224; o[2]=214; } break; }
    case 12: { const k=1.05+.5*fbm(uu*10,vv*10); o[0]=c[0]*k+40; o[1]=c[1]*k+40; o[2]=c[2]*k+40; break; }
    case 14: o[0]=c[0]; o[1]=c[1]; o[2]=c[2]; break;
    default: ramp(c,t0,o);
  }
  o[0]=clamp(Math.min(o[0]*expo,camp),0,255); o[1]=clamp(Math.min(o[1]*expo,camp),0,255); o[2]=clamp(Math.min(o[2]*expo,camp),0,255);
  return o;
}

/* ───────── el rasterizador: una capa, en un búfer del tamaño justo (alineado a celdas) ─────────
   Devuelve {x0,y0,w,h,c0,r0,cols,rows,col,dep,mat}: x0,y0 en píxeles del lienzo; col (float ×3), dep (float), mat (u8). */
function render(sc,theta,pitch){
  pitch=pitch||PITCH; const cp=Math.cos(pitch), sp=Math.sin(pitch), cam=[0,sp,cp], S=UNIT, ct=Math.cos(theta), st=Math.sin(theta);
  const P=[]; let mnx=1e9, mxx=-1e9, mny=1e9, mxy=-1e9;
  for(const tr of sc.tris){
    const v=tr.v; let nx=tr.n[0]*ct+tr.n[2]*st, ny=tr.n[1], nz=-tr.n[0]*st+tr.n[2]*ct, nvr=null, sg=1;
    if(nx*cam[0]+ny*cam[1]+nz*cam[2]<0){ if(!tr.two) continue; nx=-nx; ny=-ny; nz=-nz; sg=-1; }
    const X=[0,0,0], Y=[0,0,0], Z=[0,0,0];
    for(let j=0;j<3;j++){
      const x=v[3*j]*ct+v[3*j+2]*st, y=v[3*j+1], z=-v[3*j]*st+v[3*j+2]*ct;
      X[j]=ANX+x*S; Y[j]=ANY-(y*cp-z*sp)*S; Z[j]=z*cp+y*sp;
    }
    const minx=Math.max(Math.floor(Math.min(X[0],X[1],X[2])),0), maxx=Math.min(Math.ceil(Math.max(X[0],X[1],X[2])),HW-1);
    const miny=Math.max(Math.floor(Math.min(Y[0],Y[1],Y[2])),0), maxy=Math.min(Math.ceil(Math.max(Y[0],Y[1],Y[2])),HH-1);
    if(minx>maxx||miny>maxy) continue;
    const den=(Y[1]-Y[2])*(X[0]-X[2])+(X[2]-X[1])*(Y[0]-Y[2]); if(Math.abs(den)<1e-9) continue;
    if(tr.nv){ nvr=new Array(9); for(let j=0;j<3;j++){ const a=tr.nv[3*j], b=tr.nv[3*j+1], c=tr.nv[3*j+2];
      nvr[3*j]=(a*ct+c*st)*sg; nvr[3*j+1]=b*sg; nvr[3*j+2]=(-a*st+c*ct)*sg; } }
    P.push({tr:tr,X:X,Y:Y,Z:Z,minx:minx,maxx:maxx,miny:miny,maxy:maxy,den:den,n:[nx,ny,nz],nv:nvr});
    if(minx<mnx) mnx=minx; if(maxx>mxx) mxx=maxx; if(miny<mny) mny=miny; if(maxy>mxy) mxy=maxy;
  }
  if(!P.length) return null;
  const c0=Math.max(0,Math.floor(mnx/CPX)), c1=Math.min(COLS,Math.floor(mxx/CPX)+1), r0=Math.max(0,Math.floor(mny/CPY)), r1=Math.min(ROWS,Math.floor(mxy/CPY)+1);
  const x0=c0*CPX, y0=r0*CPY, w=(c1-c0)*CPX, h=(r1-r0)*CPY;
  const col=new Float32Array(w*h*3), dep=new Float32Array(w*h).fill(-1e9), mat=new Uint8Array(w*h);
  for(const q of P){
    const tr=q.tr, X=q.X, Y=q.Y, Z=q.Z, den=q.den, idn=1/den, uv=tr.uv, wv=tr.m===2?.85:(tr.m===8?.75:.45);
    const a0=(Y[1]-Y[2])*idn, b0=(X[2]-X[1])*idn, a1=(Y[2]-Y[0])*idn, b1=(X[0]-X[2])*idn;
    const [nx,ny,nz]=q.n, nvr=q.nv;
    for(let py=q.miny;py<=q.maxy;py++){
      const Yc=py+.5-Y[2], row=(py-y0)*w;
      for(let px=q.minx;px<=q.maxx;px++){
        const Xc=px+.5-X[2], l0=a0*Xc+b0*Yc, l1=a1*Xc+b1*Yc, l2=1-l0-l1;
        if(l0<-1e-4||l1<-1e-4||l2<-1e-4) continue;
        const zz=l0*Z[0]+l1*Z[1]+l2*Z[2], i=row+(px-x0);
        if(zz<=dep[i]) continue;
        const u=l0*uv[0]+l1*uv[2]+l2*uv[4], vv=l0*uv[1]+l1*uv[3]+l2*uv[5];
        let qx=nx, qy=ny, qz=nz;
        if(nvr){
          let ax=l0*nvr[0]+l1*nvr[3]+l2*nvr[6], ay=l0*nvr[1]+l1*nvr[4]+l2*nvr[7], az=l0*nvr[2]+l1*nvr[5]+l2*nvr[8];
          const al=Math.sqrt(ax*ax+ay*ay+az*az)||1e-9; ax/=al; ay/=al; az/=al;
          qx=nx*(1-wv)+ax*wv; qy=ny*(1-wv)+ay*wv; qz=nz*(1-wv)+az*wv;
        }
        const o=shade(tr.m,tr.c,u,vv,qx,qy,qz,tr.S);
        dep[i]=zz; mat[i]=tr.m; col[3*i]=o[0]; col[3*i+1]=o[1]; col[3*i+2]=o[2];
      }
    }
  }
  return {x0:x0,y0:y0,w:w,h:h,c0:c0,r0:r0,cols:c1-c0,rows:r1-r0,col:col,dep:dep,mat:mat};
}

/* ───────── oclusión entre capas ─────────
   La referencia es la profundidad acumulada de las capas de abajo. Para no tener que guardar ni volver a dibujar las capas de
   abajo, cada capa deja una versión a 1/4 de resolución de su profundidad (bloques de 4×4 píxeles: profundidad media de lo
   cubierto y cuánto cubre). La acumulada se arma con esos bloques y se desenfoca ahí (radio 2 bloques ≈ 9 píxeles). */
const BQ=7, BW=HW/BQ, BH=HH/BQ;   // 7 divide a 14 y a 28 (el tamaño de una celda en píxeles)
function bloques(R){
  const bx0=R.x0/BQ, by0=R.y0/BQ, bw=R.w/BQ, bh=R.h/BQ, dm=new Float32Array(bw*bh), cv=new Uint8Array(bw*bh);
  for(let by=0;by<bh;by++) for(let bx=0;bx<bw;bx++){
    let n=0, s=0;
    for(let y=0;y<BQ;y++){ const row=(by*BQ+y)*R.w+bx*BQ; for(let x=0;x<BQ;x++){ const d=R.dep[row+x]; if(d>-1e8){ n++; s+=d; } } }
    if(n){ dm[by*bw+bx]=s/n; cv[by*bw+bx]=n; }
  }
  return {bx0:bx0,by0:by0,bw:bw,bh:bh,dm:dm,cv:cv};
}
class Acum{                       // la profundidad acumulada de las capas ya dibujadas, en bloques
  constructor(){ this.d=new Float32Array(BW*BH).fill(-1e9); this.c=new Float32Array(BW*BH); }
  sumar(b){
    for(let by=0;by<b.bh;by++) for(let bx=0;bx<b.bw;bx++){
      const k=by*b.bw+bx, n=b.cv[k]; if(!n) continue; const g=(by+b.by0)*BW+bx+b.bx0;
      if(b.dm[k]>this.d[g]) this.d[g]=b.dm[k];
      this.c[g]=1-(1-this.c[g])*(1-n/(BQ*BQ));
    }
  }
}
const AO_R=1;
function ocluir(R,ac,k,mx){
  const r=AO_R, bx0=R.x0/BQ-r, by0=R.y0/BQ-r, bw=R.w/BQ+2*r, bh=R.h/BQ+2*r, I=new Float64Array((bw+1)*(bh+1));
  for(let y=0;y<bh;y++){
    const gy=clamp(by0+y,0,BH-1); let rs=0;
    for(let x=0;x<bw;x++){
      const gx=clamp(bx0+x,0,BW-1), g=gy*BW+gx, c=ac.c[g], v=c>0?c*ac.d[g]+(1-c)*(-1):-1;
      rs+=v; I[(y+1)*(bw+1)+x+1]=I[y*(bw+1)+x+1]+rs;
    }
  }
  const nb=(2*r+1)*(2*r+1), W1=bw+1, obw=R.w/BQ, obh=R.h/BQ, dm=new Float32Array(obw*obh);
  for(let y=0;y<obh;y++) for(let x=0;x<obw;x++){
    const s=I[(y+2*r+1)*W1+x+2*r+1]-I[y*W1+x+2*r+1]-I[(y+2*r+1)*W1+x]+I[y*W1+x];
    dm[y*obw+x]=s/nb;
  }
  const w=R.w, h=R.h;
  for(let y=0;y<h;y++){ const by=(y/BQ)|0;
    for(let x=0;x<w;x++){
      const i=y*w+x, d=R.dep[i]; if(d<-1e8) continue;
      const occ=clamp((dm[by*obw+((x/BQ)|0)]-d)*k,0,mx), f=1-occ;
      R.col[3*i]*=f; R.col[3*i+1]*=f; R.col[3*i+2]*=f;
    }
  }
}
/* la versión exacta, a resolución completa (sólo para comprobar que la de bloques no cambia lo que se ve) */
function ocluirExacto(R,cum,k,mx,r){
  r=r||9; const x0=R.x0-r, y0=R.y0-r, W=R.w+2*r, H=R.h+2*r, I=new Float64Array((W+1)*(H+1));
  for(let y=0;y<H;y++){ const gy=clamp(y0+y,0,HH-1); let rs=0;
    for(let x=0;x<W;x++){ const gx=clamp(x0+x,0,HW-1), d=cum[gy*HW+gx]; rs+=d>-1e8?d:-1; I[(y+1)*(W+1)+x+1]=I[y*(W+1)+x+1]+rs; } }
  const nb=(2*r+1)*(2*r+1);
  for(let y=0;y<R.h;y++) for(let x=0;x<R.w;x++){
    const i=y*R.w+x, d=R.dep[i]; if(d<-1e8) continue;
    const s=I[(y+2*r+1)*(W+1)+x+2*r+1]-I[y*(W+1)+x+2*r+1]-I[(y+2*r+1)*(W+1)+x]+I[y*(W+1)+x];
    const f=1-clamp((s/nb-d)*k,0,mx); R.col[3*i]*=f; R.col[3*i+1]*=f; R.col[3*i+2]*=f;
  }
}

/* ───────── de píxeles a glifos ───────── */
const GL=['-','/','|','\\'];
const TONE3={1:';iltff',2:';|l|1',3:';il|t',4:';l|1t',5:':itf1',6:':-lL|',7:':-l|L',8:':;i|l',9:':-oO0',10:'|||/|',12:'O0C0O',13:'::...',14:'|/-|/'};
const CONF={2:.20,6:.30,7:.30,8:.28,9:.34,3:.36};
const COVMIN={2:.20,10:.12,14:.12};
const NPX=CPX*CPY;
/* Devuelve un sprite de celdas: {r0,c0,rows,cols,ch(u8, 0=vacío),rgb(u8×3),z(f32)} */
function aCeldas(R,layerId,covMin,seed){
  covMin=covMin==null?.33:covMin; seed=seed||0;
  const w=R.w, h=R.h, m=R.dep, col=R.col, rows=R.rows, cols=R.cols;
  const Ym=new Float32Array(w*h), Y=new Float32Array(w*h);
  for(let i=0;i<w*h;i++) if(m[i]>-1e8){ const y=(col[3*i]*.30+col[3*i+1]*.55+col[3*i+2]*.15)/255; Y[i]=y; Ym[i]=y*0.7+0.30; }
  const ch=new Uint8Array(rows*cols), rgb=new Uint8Array(rows*cols*3), z=new Float32Array(rows*cols).fill(-1e9);
  const hist=new Int32Array(15);
  for(let rr=0;rr<rows;rr++) for(let cc=0;cc<cols;cc++){
    let n=0, jxx=0, jyy=0, jxy=0, ws=0, cr=0, cg=0, cb=0, lum=0, dsum=0; hist.fill(0);
    for(let y=rr*CPY;y<(rr+1)*CPY;y++) for(let x=cc*CPX;x<(cc+1)*CPX;x++){
      const i=y*w+x;
      const gx=((x+1<w?Ym[i+1]:0)-(x>0?Ym[i-1]:0))*.5, gy=((y+1<h?Ym[i+w]:0)-(y>0?Ym[i-w]:0))*.5;
      jxx+=gx*gx; jyy+=gy*gy; jxy+=gx*gy;
      if(m[i]>-1e8){
        n++; const wg=.80+.45*Y[i]; ws+=wg; cr+=col[3*i]*wg; cg+=col[3*i+1]*wg; cb+=col[3*i+2]*wg; lum+=Y[i]; dsum+=m[i]; hist[R.mat[i]]++;
      }
    }
    const cov=n/NPX; if(cov<0.04||n===0) continue;
    jxx/=NPX; jyy/=NPX; jxy/=NPX;
    const E=jxx+jyy, coh=Math.sqrt((jxx-jyy)**2+4*jxy*jxy)/(E+1e-9), thg=.5*Math.atan2(2*jxy,jxx-jyy);
    let mt=0, best=-1; for(let k=0;k<15;k++) if(hist[k]>best){ best=hist[k]; mt=k; }
    if(cov<(COVMIN[mt]==null?covMin:COVMIN[mt])) continue;
    const wsm=Math.max(ws/NPX,1e-6)*NPX;                       // media de wgt = ws/NPX; color = media(col·wgt)/media(wgt)
    let L=lum/n-(mt===8?.05:0); const r=R.r0+rr, c=R.c0+cc, hs=hsh(r,c,layerId,seed);
    const ang=((thg*180/Math.PI+90)%180+180)%180;
    let code=(ang<20||ang>=160)?0:(ang<70?1:(ang<110?2:3)); code=[0,3,2,1][code];
    const conf=coh*Math.min(1.0,E/0.0010);
    const fb=L<.13?0:(L<.22?1:(L<.32?2:(L<.43?3:4)));
    const tone=TONE3[mt]||TONE3[1];
    let chv;
    if(conf>(CONF[mt]==null?.40:CONF[mt])&&(hs%100)<90){
      chv=GL[code]; if(mt===2&&code===0&&(hs%3)) chv='|';
    } else chv=(hs%100)<82?tone[fb]:tone[Math.min(4,Math.max(0,fb+(((hs>>5)&1)?1:-1)))];
    if(mt===11) chv=L<.5?'0':'O';
    if(mt===13) chv=(hs%3)?':':'.';
    const k=0.97+0.06*((hs>>11)%100)/100.0, sh=(cov<.55&&mt!==10&&mt!==14)?0.85:1.0, o=rr*cols+cc;
    ch[o]=chv.charCodeAt(0);
    rgb[3*o]=clamp(Math.round(cr/wsm*k*sh),0,255); rgb[3*o+1]=clamp(Math.round(cg/wsm*k*sh),0,255); rgb[3*o+2]=clamp(Math.round(cb/wsm*k*sh),0,255);
    z[o]=dsum/n;
  }
  return {r0:R.r0,c0:R.c0,rows:rows,cols:cols,ch:ch,rgb:rgb,z:z};
}

/* varias capas → una sola rejilla de 78×50 (la celda más cercana gana) */
function componer(sprites,out){
  out=out||{ch:new Uint8Array(ROWS*COLS),rgb:new Uint8Array(ROWS*COLS*3),z:new Float32Array(ROWS*COLS)};
  out.ch.fill(0); out.z.fill(-1e9);
  for(const sp of sprites){
    if(!sp) continue;
    for(let r=0;r<sp.rows;r++) for(let c=0;c<sp.cols;c++){
      const i=r*sp.cols+c; if(!sp.ch[i]) continue;
      const o=(sp.r0+r)*COLS+sp.c0+c;
      if(sp.z[i]>=out.z[o]-1e-4){ out.ch[o]=sp.ch[i]; out.z[o]=sp.z[i]; out.rgb[3*o]=sp.rgb[3*i]; out.rgb[3*o+1]=sp.rgb[3*i+1]; out.rgb[3*o+2]=sp.rgb[3*i+2]; }
    }
  }
  return out;
}

NV.capasGeo={COLS:COLS,ROWS:ROWS,CW:CW,CH:CH,K:K,HW:HW,HH:HH,UNIT:UNIT,PITCH:PITCH,BQ:BQ,Scene:Scene,render:render,bloques:bloques,Acum:Acum,ocluir:ocluir,ocluirExacto:ocluirExacto,
  aCeldas:aCeldas,componer:componer,hsh:hsh,
  v:{sub:sub,add:add,mul:mul,dot:dot,cross:cross,len:len,norm:norm,lerp:lerp,rotY:rotY,clamp:clamp,sst:sst}};
})(typeof window!=='undefined'?window:self);
