/* Nativa Online — capas, parte 2: el esqueleto (rig), las cadenas de movimiento secundario y las PIEZAS.
   Pose → Rig (articulaciones y enganches) → cada pieza construye SOLO su geometría desde el rig, en su propia capa.
   Una pieza es un recurso: su malla, sus materiales y colores, su simulación propia (pelo, falda, capa, bolsa) y las
   etiquetas que declara. El cuerpo es sólo piel; las animaciones sólo mueven el rig y no conocen ninguna pieza.
   Todo en metros (la altura del personaje es 1). Sin dependencias; también corre en un worker. */
(function(root){
'use strict';
const NV=root.NV||(root.NV={});
const G=NV.capasGeo, V=G.v, Scene=G.Scene;
const {sub,add,mul,dot,cross,len,norm,lerp,rotY,clamp,sst}=V;
const v3=(x,y,z)=>[x,y,z];

/* ───────── medidas del cuerpo y paleta ───────── */
const PIEL=[156,102,70], PIEL_O=[132,84,58], TEAL=[88,160,158], CAMISA=[122,140,152], FALDA=[60,108,70], CUERO=[84,54,36], CUERO_C=[108,72,48];
const GRIS=[96,88,82], GRIS_C=[116,108,100], CORREA=[132,134,144], ORO=[184,140,54], CAPA=[140,134,118], NARANJA=[190,108,40];
const ARCO=[44,40,46], ACERO=[124,138,162], ACERO_O=[84,94,116], ROJO=[150,44,42], CIAN=[84,205,200];
const SH_Y=.775, SH_X=.067, HIP_Y=.50, HIP_X=.036, WAIST=.60, HY=.845;
const L1=.225, L2=.215, A1=.146, A2=.135, PIE_Y=.066;

/* ───────── azar de numpy (Mersenne Twister): la cabellera sale igual que en el laboratorio ───────── */
class MT{
  constructor(seed){ this.mt=new Uint32Array(624); this.i=624; this.mt[0]=seed>>>0;
    for(let k=1;k<624;k++){ const p=this.mt[k-1]^(this.mt[k-1]>>>30); this.mt[k]=(Math.imul(1812433253,p)+k)>>>0; } }
  twist(){ const m=this.mt;
    for(let k=0;k<624;k++){ const y=(m[k]&0x80000000)|(m[(k+1)%624]&0x7fffffff); m[k]=m[(k+397)%624]^(y>>>1)^((y&1)?0x9908b0df:0); }
    this.i=0; }
  int32(){ if(this.i>=624) this.twist(); let y=this.mt[this.i++]; y^=y>>>11; y^=(y<<7)&0x9d2c5680; y^=(y<<15)&0xefc60000; y^=y>>>18; return y>>>0; }
  random(){ const a=this.int32()>>>5, b=this.int32()>>>6; return (a*67108864+b)/9007199254740992; }
  uniform(lo,hi){ if(lo===undefined){ lo=0; hi=1; } return lo+(hi-lo)*this.random(); }
}

/* ───────── cinemática inversa de dos huesos ───────── */
function ik2(root,target,l1,l2,pole){
  const d=sub(target,root); let dist=len(d); dist=Math.min(Math.max(dist,Math.abs(l1-l2)+1e-4),l1+l2-1e-4); const u=norm(d);
  const a=(l1*l1-l2*l2+dist*dist)/(2*dist), h=Math.sqrt(Math.max(l1*l1-a*a,0));
  let p=sub(pole,mul(u,dot(pole,u))); p=norm(p);
  return [add(add(root,mul(u,a)),mul(p,h)),add(root,mul(u,dist))];
}

function basePose(){
  return {bob:0,yp:0,yc:0,yh:0,lean:0,footL:[.040,.066,0],footR:[-.040,.066,0],fpL:0,fpR:0,fyL:.12,fyR:-.12,liftL:0,liftR:0,
          handL:[.092,.500,.018],handR:[-.092,.500,.018],wdir:null};
}

/* el esqueleto de una pose: piernas, brazos y el enganche de la mano derecha (posición + eje del arma) */
function makeRig(P){
  const bob=P.bob, yp=P.yp;
  const rig={P:P,bob:bob,hy:HY+bob,lean:P.lean||0,yaw:{p:yp,c:yp+P.yc,h:yp+P.yc+P.yh,w:0},leg:{},arm:{},knee_w:[]};
  for(const [side,sx] of [['L',1],['R',-1]]){
    const hip=v3(sx*HIP_X,HIP_Y+bob,0), ft=P['foot'+side].slice(); ft[1]+=P['lift'+side];
    const [knee,ank]=ik2(hip,ft,L1,L2,v3(sx*.12,0,1));
    const fy=P['fy'+side], fp=P['fp'+side];
    const fw=norm(v3(Math.sin(fy)*Math.cos(fp),Math.sin(fp),Math.cos(fy)*Math.cos(fp)));
    rig.leg[side]={hip:hip,knee:knee,ank:ank,fw:fw}; rig.knee_w.push(rotY(knee,yp));
  }
  for(const [side,sxx] of [['L',1],['R',-1]]){
    const sh=v3(sxx*SH_X,SH_Y+bob-.002,0), tgt=P['hand'+side].slice(); tgt[1]+=bob;
    const [el,wr]=ik2(sh,tgt,A1,A2,v3(sxx*.45,-.1,-1.0));
    rig.arm[side]={sh:sh,el:el,wr:wr,fwd:norm(sub(wr,el))};
  }
  const A=rig.arm.R; let axis;
  if(P.wdir) axis=norm(P.wdir);
  else{                                     // el arma sigue al antebrazo, algo levantada (igual que equipo.js)
    const a=A.fwd, s=0.5, py=a[2], pz=-a[1];
    axis=norm([a[0]*0.85,a[1]*0.85+py*s,a[2]*0.85+pz*s]);
  }
  rig.grip={pos:add(A.wr,mul(A.fwd,.030)),axis:axis};
  return rig;
}

/* ───────── cadenas de movimiento secundario (Verlet), ancladas a un grupo ───────── */
class Chains{
  constructor(rest,stiff,damp,grav){
    this.n=rest.length; this.m=rest[0].length; this.rest=new Float64Array(this.n*this.m*3);
    for(let i=0;i<this.n;i++) for(let j=0;j<this.m;j++) for(let k=0;k<3;k++) this.rest[(i*this.m+j)*3+k]=rest[i][j][k];
    this.stiff=stiff; this.damp=damp==null?.90:damp; this.grav=grav==null?.0016:grav;
    this.seg=new Float64Array(this.n*(this.m-1));
    for(let i=0;i<this.n;i++) for(let j=1;j<this.m;j++){
      const a=(i*this.m+j)*3, b=a-3; this.seg[i*(this.m-1)+j-1]=Math.hypot(this.rest[a]-this.rest[b],this.rest[a+1]-this.rest[b+1],this.rest[a+2]-this.rest[b+2]); }
  }
  /* xfs: por cuadro {yaw, off:[x,y,z], lean, tronco}. Devuelve una lista (cuadros) de [cadena][punto][3] */
  run(xfs,wind,cycles,sub_){
    wind=wind||[0,0,0]; cycles=cycles||4; sub_=sub_||2;
    const n=this.n, m=this.m, N=n*m*3, nf=xfs.length;
    const world=f=>{ const x=xfs[f], c=Math.cos(x.yaw), s=Math.sin(x.yaw), o=new Float64Array(N);
      for(let q=0;q<n*m;q++){ const px=this.rest[3*q], py=this.rest[3*q+1], pz=this.rest[3*q+2];
        let X=px*c+pz*s, Y=py, Z=-px*s+pz*c; if(x.lean&&x.tronco&&Y>.5) Z+=x.lean*(Y-.5);
        o[3*q]=X+x.off[0]; o[3*q+1]=Y+x.off[1]; o[3*q+2]=Z+x.off[2]; }
      return o; };
    const tg=[]; for(let f=0;f<nf;f++) tg.push(world(f));
    let P=Float64Array.from(tg[0]), Pp=Float64Array.from(P), nw=new Float64Array(N); const out=new Array(nf);
    const nc=nf>1?cycles:60, ax=wind[0]*0.0016, ay=-this.grav+wind[1]*0.0016, az=wind[2]*0.0016, dp=this.damp;
    for(let cyc=0;cyc<nc;cyc++) for(let f=0;f<nf;f++){
      const tgt=tg[f];
      for(let it=0;it<sub_;it++){
        for(let i=0;i<n;i++){
          for(let j=0;j<m;j++){ const q=3*(i*m+j), st=this.stiff[j];
            let x=P[q]+(P[q]-Pp[q])*dp+ax, y=P[q+1]+(P[q+1]-Pp[q+1])*dp+ay, z=P[q+2]+(P[q+2]-Pp[q+2])*dp+az;
            if(j===0){ x=tgt[q]; y=tgt[q+1]; z=tgt[q+2]; }
            nw[q]=x+(tgt[q]-x)*st; nw[q+1]=y+(tgt[q+1]-y)*st; nw[q+2]=z+(tgt[q+2]-z)*st; }
          for(let r=0;r<3;r++) for(let j=1;j<m;j++){
            const q=3*(i*m+j), p=q-3, dx=nw[q]-nw[p], dy=nw[q+1]-nw[p+1], dz=nw[q+2]-nw[p+2], L=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-9, k=this.seg[i*(m-1)+j-1]/L;
            nw[q]=nw[p]+dx*k; nw[q+1]=nw[p+1]+dy*k; nw[q+2]=nw[p+2]+dz*k; }
        }
        const t=Pp; Pp=P; P=nw; nw=t;
      }
      if(cyc===nc-1){
        const o=[]; for(let i=0;i<n;i++){ const ch=[]; for(let j=0;j<m;j++){ const q=3*(i*m+j); ch.push([P[q],P[q+1],P[q+2]]); } o.push(ch); }
        out[f]=o;
      }
    }
    return out;
  }
}

/* ───────── lo que se mueve: reposos ───────── */
function sstv(a,b,x){ return sst(a,b,x); }
function hairRest(casco){
  const rng=new MT(7), chains=[], meta=[], NPT=8;
  const tiers=[['nuca',.047,.052,22,.27,.37,96,0.00,[60,40,32],true],['baja',.076,.0625,32,.21,.35,64,.30,[88,58,42],true],
               ['media',.105,.0615,34,.17,.31,58,.60,[108,74,52],false],['alta',.131,.0525,26,.12,.22,56,.85,[124,84,54],false],
               ['corona',.153,.0340,10,.05,.07,0,1.0,[122,82,50],false]];
  const clump={};
  const pickCol=(base,key)=>{
    if(!(key in clump)){
      const u=rng.uniform(); let c,f;
      if(u<.18){ c=[160,92,46]; f=rng.uniform(.85,1.10); }
      else if(u<.27){ c=[190,146,84]; f=rng.uniform(.80,1.0); }
      else if(u<.42){ c=[38,26,22]; f=rng.uniform(.9,1.3); }
      else if(u<.54){ c=[84,74,74]; f=rng.uniform(.9,1.15); }
      else if(u<.66){ c=[122,48,34]; f=rng.uniform(.8,1.1); }
      else { c=base; f=rng.uniform(.80,1.20); }
      clump[key]=[c,f];
    }
    const [c,f0]=clump[key]; const f=f0*rng.uniform(.93,1.07);
    return [c[0]*f,c[1]*f*(1+.05*(f-1)),c[2]*f*(1-.08*(f-1))];
  };
  const widths=()=>{ const r=rng.uniform();
    if(r<.26){ const a=rng.uniform(.027,.040), b=rng.uniform(.18,.30); return [a,b]; }
    if(r<.80){ const a=rng.uniform(.015,.024), b=rng.uniform(.18,.34); return [a,b]; }
    const a=rng.uniform(.0065,.0105), b=rng.uniform(.30,.5); return [a,b]; };
  for(let ti=0;ti<tiers.length;ti++){
    const [nm,dy,r,cnt,lmin,lmax,skip,depth,base,ocasco]=tiers[ti];
    if(casco&&!ocasco) continue;
    for(let k=0;k<cnt;k++){
      const ph=2*Math.PI*(k+.5*(ti%2))/cnt+rng.uniform(-.07,.07);
      const fr=Math.abs(((ph+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI);
      if(fr<skip*Math.PI/180) continue;
      const o=v3(Math.sin(ph),0,Math.cos(ph)), t=v3(Math.cos(ph),0,-Math.sin(ph)), side=Math.abs(Math.sin(ph)), back=Math.max(0.0,-Math.cos(ph));
      const L=rng.uniform(lmin,lmax)*(.40+.60*sst(92*Math.PI/180,140*Math.PI/180,fr));
      const root=v3((r+.003)*Math.sin(ph),HY+dy,(r+.003)*Math.cos(ph));
      const od=norm(add(o,v3(0,0,-.55*side))), flare=.020+.018*depth+.008*rng.uniform();
      const wph=rng.uniform(-.7,.7), amp=rng.uniform(.6,1.5), pts=[];
      for(let i=0;i<NPT;i++){
        const s_=i/(NPT-1), out=flare*Math.sin(Math.min(s_*2.4,Math.PI/2))-.010*s_*s_, dn=L*Math.pow(s_,.92);
        const wv=L*(.050*Math.sin(s_*3.2+ph*1.3+wph)+.028*Math.sin(s_*7.5+k*1.7))*s_*amp;
        pts.push(add(add(add(root,mul(od,out)),v3(0,-dn,0)),mul(t,wv*(.6+.4*back))));
      }
      let [w0,tipf]=widths();
      if(nm==='corona') w0=rng.uniform(.014,.020);
      chains.push(pts);
      const col=pickCol(base,ti+','+(k>>2));
      meta.push({w0:w0,w1:Math.max(.0035,w0*tipf),col:col,hint:o,tier:ti,depth:depth+rng.uniform(-.12,.12),casco_skip:false});
    }
  }
  if(!casco){
    for(let k=0;k<14;k++){                                  // flequillo barrido a los lados, pegado al cráneo
      const sd=k%2===0?1:-1, j=k>>1, ph=sd*(.10+.075*j+rng.uniform(0,.02)), r=.0585, L=rng.uniform(.045,.075), pts=[];
      for(let i=0;i<NPT;i++){
        const s_=i/(NPT-1), aa=ph+sd*s_*(1.0+.35*rng.uniform(0,1)*s_);
        pts.push(v3((r+.0022+.0016*s_)*Math.sin(aa),HY+.128+.004-L*.45*s_*s_-.005*s_,(r+.0022+.0016*s_)*Math.cos(aa)-.0010*s_));
      }
      const w0=rng.uniform(.010,.018);
      chains.push(pts);
      const col=pickCol([104,68,44],'b,'+Math.floor(k/3));
      meta.push({w0:w0,w1:.0035,col:col,hint:v3(Math.sin(ph),0,Math.cos(ph)),tier:5,depth:1.0,casco_skip:true});
    }
  }
  return [chains,meta];
}

/* saca la cabellera del tronco, los hombros y la capa, y la apila por capas (lo exterior queda más atrás) */
function collideHair(H,yaw,depth){
  const n=H.length, m=H[0].length, Lc=H.map(ch=>ch.map(p=>rotY(p,-yaw)));
  for(let i=0;i<n;i++){
    const zb=-(.090+.020*clamp(depth[i],0,1.1));
    for(let j=1;j<m;j++){
      const p=Lc[i][j]; let x=p[0], y=p[1], z=p[2];
      if(!(y<.815&&y>.45)) continue;
      const rx=y>.74?.108:.094, rz=.064, d=Math.hypot(x/rx,z/rz);
      if(d<1&&d>1e-6){ x=x/Math.max(d,1e-6); z=z/Math.max(d,1e-6); }
      if(z<-.008) z=Math.min(z,zb);
      p[0]=x; p[2]=z;
    }
  }
  for(let rep=0;rep<2;rep++) for(let i=0;i<n;i++){
    const o=Lc[i].map(p=>p.slice());
    for(let j=1;j<m-1;j++) for(let k=0;k<3;k++) Lc[i][j][k]=o[j][k]*.5+(o[j-1][k]+o[j+1][k])*.25;
  }
  return Lc.map(ch=>ch.map(p=>rotY(p,yaw)));
}

function skirtRest(){
  const rows=[[WAIST,.056,.046],[.50,.080,.068],[.385,.112,.096],[.275,.142,.122]], C=24, pts=[];
  for(let j=0;j<C;j++){ const ph=2*Math.PI*j/C, col=[];
    for(let i=0;i<4;i++){ const [y,rx,rz]=rows[i], m=j%2===0?1.0:1-.075*(i/3); col.push(v3(rx*m*Math.sin(ph),y,rz*m*Math.cos(ph))); }
    pts.push(col); }
  return pts;
}
function capeRest(){
  const topF=[0,1,2,3].map(j=>lerp([-.020,.815,.040],[-.125,.790,.034],j/3));
  const botF=[[-.062,.600,.068],[-.100,.515,.064],[-.172,.560,.056],[-.205,.505,.050]];
  const topB=[[-.125,.790,-.020],[-.060,.806,-.036],[-.012,.818,-.042],[.040,.800,-.046]];
  const botB=[[-.215,.560,-.040],[-.185,.440,-.070],[-.100,.455,-.076],[-.010,.470,-.080]];
  const out=[];
  for(const [top,bot,zs] of [[topF,botF,1],[topB,botB,-1]]) for(let j=0;j<4;j++){
    const col=[]; for(let i=0;i<5;i++){ const p=lerp(top[j],bot[j],i/4); col.push([p[0],p[1],p[2]+zs*.010*Math.sin(Math.PI*i/4)]); }
    out.push(col);
  }
  return out;
}
const POUCH=[[[.068,WAIST-.012,.010],[.068,WAIST-.078,.012],[.068,WAIST-.150,.014]]];
function restLarga(){
  const rows=[[WAIST,.058,.048],[.45,.092,.076],[.28,.130,.110],[.14,.168,.145],[.05,.188,.165]], C=24, pts=[];
  for(let j=0;j<C;j++){ const ph=2*Math.PI*j/C, col=[];
    for(let i=0;i<5;i++){ const [y,rx,rz]=rows[i], m=j%2===0?1.0:1-.09*(i/4); col.push(v3(rx*m*Math.sin(ph),y,rz*m*Math.cos(ph))); }
    pts.push(col); }
  return pts;
}

/* ───────── las piezas ───────── */
const ITEMS={};
let _lid=0;
function Item(id,slot,z,build,o){ o=o||{}; const it={id:id,slot:slot,z:z,build:build,sim:o.sim||null,tags:o.tags||[],needs:o.needs||[],nota:o.nota||'',lid:++_lid}; ITEMS[id]=it; return it; }
const limb=(sc,a,b,ra,rm,rb,col,mat,bul,f)=>{ bul=bul==null?.38:bul; const mid=lerp(a,b,bul); const o=f?{f:f}:{}; sc.frustum(a,mid,ra,rm,6,col,mat,o); sc.frustum(mid,b,rm,rb,6,col,mat,o); };

/* cuerpo: SÓLO piel (la anatomía del cartoon). No contiene ropa ni pelo. */
const RINGS=[[0.000,.021,.026,.034],[.018,.043,.040,.016],[.040,.058,.053,.006],[.064,.0625,.0585,.002],[.092,.0615,.0575,-.001],[.120,.0545,.0525,-.003],[.146,.0400,.0420,-.004],[.156,.0200,.0240,-.004]];
Item('cuerpo','cuerpo',0,(sc,rig)=>{
  const bob=rig.bob, hy=rig.hy; sc.grp='p';
  for(const side of ['L','R']){
    const g=rig.leg[side], hip=g.hip, knee=g.knee, ank=g.ank, fw=g.fw;
    sc.frustum(hip,knee,[.033,.033],[.025,.026],6,PIEL,1);
    limb(sc,knee,ank,[.025,.026],[.027,.027],[.016,.017],PIEL,1,.30);
    const heel=add(add(ank,v3(0,-.050,0)),mul(fw,-.020)), toe=add(add(ank,mul(fw,.088)),v3(0,-.050,0));
    sc.frustum(add(heel,v3(0,.010,0)),add(toe,v3(0,.004,0)),[.018,.011],[.020,.008],6,PIEL,1,{f:v3(0,1,0)});
    sc.frustum(add(ank,v3(0,.004,0)),add(add(ank,mul(fw,.050)),v3(0,-.030,0)),[.017,.019],[.018,.012],6,PIEL_O,1,{f:v3(0,1,0)});
  }
  sc.frustum(v3(0,HIP_Y+bob-.03,0),v3(0,WAIST+bob,0),[.048,.040],[.044,.036],8,PIEL,1);
  sc.grp='c';
  sc.frustum(v3(0,WAIST+bob,0),v3(0,.665+bob,0),[.046,.036],[.050,.038],8,PIEL,1);
  sc.frustum(v3(0,.665+bob,0),v3(0,.735+bob,0),[.050,.038],[.054,.041],8,PIEL,1);
  sc.frustum(v3(0,.735+bob,0),v3(0,SH_Y-.004+bob,0),[.054,.041],[.050,.037],8,PIEL,1);
  sc.box(v3(0,SH_Y+bob,0),v3(.066,0,0),v3(0,.013,0),v3(0,0,.026),PIEL,1);
  sc.frustum(v3(0,SH_Y+bob-.005,-.002),v3(0,.830+bob,.004),[.019,.021],[.017,.019],6,PIEL_O,1);
  sc.box(v3(-.016,SH_Y+.012+bob,.028),v3(.014,0,0),v3(0,.002,0),v3(0,0,.004),PIEL_O,1);
  sc.box(v3(.016,SH_Y+.012+bob,.028),v3(.014,0,0),v3(0,.002,0),v3(0,0,.004),PIEL_O,1);
  for(const side of ['L','R']){
    const A=rig.arm[side], sh=A.sh, el=A.el, wr=A.wr, fwd=A.fwd, sxx=side==='L'?1:-1;
    limb(sc,sh,el,[.021,.021],[.0235,.0235],[.016,.017],PIEL,1,.35);
    limb(sc,el,wr,[.016,.017],[.0175,.0175],[.0125,.0125],PIEL,1,.30);
    sc.frustum(sub(wr,mul(fwd,.004)),add(wr,mul(fwd,.056)),[.013,.0075],[.0105,.005],6,PIEL_O,1,{f:v3(0,0,1)});
    sc.frustum(sub(wr,mul(fwd,.002)),add(wr,mul(fwd,.022)),[.0125,.0045],[.0115,.0045],4,PIEL_O,1,{f:v3(sxx,0,.4),rot:Math.PI/4});
  }
  sc.grp='h';
  sc.frustum(v3(0,hy,.004),v3(0,hy+.044,0),[.036,.040],[.058,.056],6,PIEL,1,{rot:Math.PI/6});
  const S=12, Gh=[];
  for(let i=0;i<RINGS.length;i++){ const [dy,rx,rz,zc]=RINGS[i], row=[]; for(let j=0;j<S;j++){ const ph=2*Math.PI*j/S; row.push(v3(rx*Math.sin(ph),hy+dy,zc+rz*Math.cos(ph))); } Gh.push(row); }
  sc.grid(Gh,PIEL,1,{closed:true,center:v3(0,hy+.08,0)});
  const ys=RINGS.map(r=>r[0]);
  const surf=(x,y)=>{
    const dy=y-hy; let k=0; while(k<ys.length&&ys[k]<dy) k++;              // searchsorted(ys, dy) por la izquierda
    const i=Math.max(0,Math.min(RINGS.length-2,k-1)), f=(dy-ys[i])/(ys[i+1]-ys[i]);
    const rx=RINGS[i][1]*(1-f)+RINGS[i+1][1]*f, rz=RINGS[i][2]*(1-f)+RINGS[i+1][2]*f, zc=RINGS[i][3]*(1-f)+RINGS[i+1][3]*f;
    return zc+rz*Math.sqrt(Math.max(0,1-(x/rx)*(x/rx)))+.0008;
  };
  for(const sx of [-1,1]){
    const ey=hy+.0715, ix=sx*.0135, ox=sx*.0405;
    const pts=[[ix,ey],[sx*.0245,ey+.0042],[ox,ey+.0016],[sx*.0270,ey-.0030]];
    const q=a=>v3(a[0],a[1],surf(a[0],a[1]));
    sc.quad(q(pts[0]),q(pts[1]),q(pts[2]),q(pts[3]),[206,188,172],11,{two:true});
    const ci=v3(sx*.0272,ey+.0004,surf(sx*.0272,ey)+.0006);
    sc.frustum(ci,add(ci,v3(0,0,.0008)),[.0043,.0043],[.0043,.0043],8,[40,24,18],14,{cap0:false});
    const lp=[[ix-sx*.0015,ey+.0020],[sx*.0245,ey+.0058],[ox+sx*.0015,ey+.0030],[sx*.0245,ey+.0046]];
    const ql=(a)=>v3(a[0],a[1],surf(a[0],a[1])+.0004);
    sc.quad(ql(lp[0]),ql(lp[1]),ql(lp[2]),ql(lp[3]),[46,28,22],14,{two:true});
    const bp=[[sx*.0100,hy+.0870],[sx*.0270,hy+.0925],[sx*.0450,hy+.0880],[sx*.0270,hy+.0890]];
    const qb=(a)=>v3(a[0],a[1],surf(a[0],a[1])+.0006);
    sc.quad(qb(bp[0]),qb(bp[1]),qb(bp[2]),qb(bp[3]),[40,26,20],14,{two:true});
    sc.box(v3(sx*.0615,hy+.062,-.003),v3(.0030,0,0),v3(0,.013,0),v3(0,0,.010),PIEL_O,1);
  }
  const zt=surf(0,hy+.040);
  sc.frustum(v3(0,hy+.068,surf(0,hy+.068)-.001),v3(0,hy+.0425,zt+.0062),[.0030,.0028],[.0074,.0052],4,PIEL_O,1,{f:v3(0,0,1),rot:Math.PI/4});
  const ly=hy+.0295;
  sc.quad(v3(-.0125,ly-.0004,surf(-.0125,ly)+.0004),v3(0,ly+.0014,surf(0,ly)+.0010),v3(.0125,ly-.0004,surf(.0125,ly)+.0004),v3(0,ly-.0016,surf(0,ly)+.0006),[118,52,46],14,{two:true});
  const ly2=hy+.0230;
  sc.quad(v3(-.0105,ly2+.0006,surf(-.0105,ly2)+.0004),v3(.0105,ly2+.0006,surf(.0105,ly2)+.0004),v3(.0085,ly2-.0030,surf(.0085,ly2)+.0004),v3(-.0085,ly2-.0030,surf(-.0085,ly2)+.0004),[152,80,68],14,{two:true});
},{nota:'anatomía; sin ropa ni pelo'});

/* cabello: recurso con simulación propia; se oculta parcialmente bajo un casco (etiqueta "casco") */
const [HR,HM]=hairRest(false), HD=HM.map(m=>m.depth);
Item('cabello','cabello',10,(sc,rig,sec,flags)=>{
  const hy=rig.hy, casco=flags.has('casco'); sc.grp='h';
  if(!casco){
    for(const [a,b,r0,r1] of [[.090,.128,[.0640,.0615],[.0575,.0555]],[.128,.152,[.0575,.0555],[.0400,.0420]],[.152,.162,[.0400,.0420],[.0200,.0230]]])
      sc.frustum(v3(0,hy+a,a<.12?-.002:-.003),v3(0,hy+b,b<.15?-.003:-.004),r0,r1,10,[44,29,22],2,{rot:Math.PI/10});
    const NB=30;
    for(let k=0;k<NB;k++){
      const a=2*Math.PI*(k+.5)/NB, r=.0495, c=v3(r*Math.sin(a),hy+.136,r*Math.cos(a)-.003);
      const t=v3(Math.cos(a),0,-Math.sin(a)), tilt=k%2?.55:-.55;
      const ax=norm(add(mul(t,Math.cos(tilt)),mul(v3(0,1,0),Math.sin(tilt)))), colb=k%2?[92,62,44]:[54,36,28];
      sc.frustum(sub(c,mul(ax,.0072)),c,[.0020,.0020],[.0064,.0050],6,colb,2); sc.frustum(c,add(c,mul(ax,.0072)),[.0064,.0050],[.0020,.0020],6,colb,2);
    }
  }
  sc.grp='w';
  for(let i=0;i<sec.length;i++){ const m=HM[i]; if(casco&&m.tier>=2) continue; sc.ribbon(sec[i],m.w0,m.w1,rotY(m.hint,sc.yaw.h),m.col,2); }
},{needs:['casco'],sim:{group:'h',tronco:true,rest:HR,stiff:[1,.36,.24,.17,.125,.095,.075,.06],damp:.91,grav:.0012,post:(a,rig)=>collideHair(a,rig.yaw.c,HD)}});

/* ropa básica: cada prenda es un recurso distinto */
Item('camisa','camisa',20,(sc,rig)=>{
  const bob=rig.bob; sc.grp='c';
  sc.frustum(v3(0,WAIST+.052+bob,0),v3(0,SH_Y+bob,0),[.050,.040],[.058,.044],8,CAMISA,3);
  for(const side of ['L','R']){ const A=rig.arm[side], sh=A.sh, el=A.el, wr=A.wr;
    sc.frustum(sh,el,[.0255,.0255],[.0198,.0198],6,TEAL,3);
    const mid=lerp(el,wr,.30); sc.frustum(el,mid,[.0198,.0198],[.0178,.0178],6,TEAL,3); }
});
Item('peto_cuero','peto',30,(sc,rig)=>{
  const bob=rig.bob; sc.grp='c';
  for(let i=0;i<4;i++){ const y=.757-.027*i+bob, w=.053-.0045*i, d=.0415-.003*i;
    for(const sx of [-1,1]){ const ang=.55-.08*i, ax=v3(sx*w/2*Math.cos(ang),-w/2*Math.sin(ang)*.8,0);
      sc.box(v3(sx*w/2*.95,y,d+.001),ax,v3(sx*.002,.0175,0),v3(0,0,.007),i%2===0?GRIS:GRIS_C,6); } }
  sc.box(v3(0,.700+bob,.047),v3(.004,0,0),v3(0,.060,0),v3(0,0,.004),[70,62,58],6);
  sc.frustum(v3(0,.768+bob,.044),v3(0,.724+bob,.052),[.003,.003],[.006,.006],4,ROJO,12,{rot:Math.PI/4});
  sc.box(v3(0,.775+bob,0),v3(.070,0,0),v3(0,.004,0),v3(0,0,.032),[72,50,36],5);
});
Item('cinto_bolsa','cinto',28,(sc,rig,sec)=>{
  const bob=rig.bob; sc.grp='p';
  sc.frustum(v3(0,WAIST+bob-.012,0),v3(.004,WAIST+bob+.030,0),[.060,.050],[.058,.048],8,CUERO,5,{cap0:false,cap1:false});
  sc.frustum(v3(0,WAIST+bob-.004,0),v3(.004,WAIST+bob+.004,0),[.0615,.0515],[.0615,.0515],8,[58,36,24],5,{cap0:false,cap1:false});
  sc.box(v3(.012,WAIST+bob+.008,.052),v3(.015,0,0),v3(0,.017,0),v3(0,0,.004),ORO,9);
  sc.box(v3(.012,WAIST+bob+.008,.056),v3(.0075,0,0),v3(0,.009,0),v3(0,0,.002),[56,34,24],5);
  for(const rx of [-.050,-.040,-.030]) sc.box(v3(rx,WAIST+bob+.002,.0505),v3(.0035,0,0),v3(0,.0035,0),v3(0,0,.002),[190,82,58],9);
  sc.grp='w'; const pq=sec[0];
  sc.frustum(pq[0],pq[1],[.011,.026],[.0125,.030],4,CUERO_C,5,{rot:Math.PI/4,cap0:false,cap1:false});
  sc.frustum(pq[1],pq[2],[.0125,.030],[.011,.026],4,CUERO_C,5,{rot:Math.PI/4,cap0:false});
  sc.box(add(pq[0],v3(0,-.006,0)),v3(.013,0,0),v3(0,.012,0),v3(0,0,.033),[60,38,26],5);
},{sim:{group:'p',rest:POUCH,stiff:[1,.14,.08],damp:.88,grav:.0012}});
Item('grebas','grebas',24,(sc,rig)=>{
  sc.grp='p';
  for(const side of ['L','R']){ const g=rig.leg[side], knee=g.knee, ank=g.ank, u=norm(sub(ank,knee));
    sc.frustum(add(knee,mul(u,.026)),sub(ank,mul(u,.016)),[.031,.031],[.021,.022],6,GRIS,6);
    sc.frustum(add(knee,mul(u,.092)),sub(ank,mul(u,.030)),[.0325,.0325],[.0225,.0225],6,GRIS_C,6);
    sc.frustum(add(knee,mul(u,.010)),add(knee,mul(u,.040)),[.0335,.0335],[.0325,.0325],6,CUERO,5);
    sc.frustum(add(knee,mul(u,.108)),add(knee,mul(u,.121)),[.0305,.0305],[.0298,.0298],6,CORREA,5);
    sc.frustum(sub(ank,mul(u,.052)),sub(ank,mul(u,.036)),[.0245,.0245],[.0238,.0238],6,CORREA,5); }
});
Item('brazales','brazales',22,(sc,rig)=>{
  sc.grp='c';
  for(const side of ['L','R']){ const A=rig.arm[side], el=A.el, wr=A.wr;
    sc.frustum(lerp(el,wr,.42),lerp(el,wr,.97),[.0182,.0187],[.0157,.0162],6,GRIS,6);
    sc.frustum(lerp(el,wr,.50),lerp(el,wr,.56),[.0192,.0197],[.0187,.0192],6,CORREA,5);
    sc.frustum(lerp(el,wr,.84),lerp(el,wr,.90),[.0172,.0177],[.0167,.0172],6,CORREA,5);
    if(side==='L') sc.box(add(lerp(el,wr,.70),v3(0,0,.017)),v3(.006,0,0),v3(0,.009,0),v3(0,0,.003),CIAN,12); }
});

/* prendas inferiores (mismo ranura: se excluyen entre sí) */
function faldaBuilder(rig,sec){
  const Gk=sec.map(col=>col.map(p=>p.slice()));
  for(let j=0;j<Gk.length;j++) for(let i=1;i<Gk[j].length;i++) for(const kn of rig.knee_w){
    const p=Gk[j][i], dx=p[0]-kn[0], dz=p[2]-kn[2], d=Math.hypot(dx,dz);
    if(d<.066&&Math.abs(p[1]-kn[1])<.17&&i>=2){ const k=(.066-d)/Math.max(d,1e-6)*0.9; p[0]+=dx*k; p[2]+=dz*k; }
  }
  return Gk;
}
const transp=Gk=>{ const R=Gk[0].length, C=Gk.length, o=[]; for(let i=0;i<R;i++){ const row=[]; for(let j=0;j<C;j++) row.push(Gk[j][i]); o.push(row); } return o; };
Item('falda_verde','inferior',26,(sc,rig,sec)=>{ const Gk=faldaBuilder(rig,sec); sc.grp='w'; sc.grid(transp(Gk),FALDA,4,{closed:true,center:v3(0,.45,0),two:true}); },
  {sim:{group:'p',rest:skirtRest(),stiff:[1,.20,.11,.075],damp:.86,grav:.0009}});
const BOMB=[58,84,126];
Item('pantalon_bombacho','inferior',26,(sc,rig)=>{
  const bob=rig.bob; sc.grp='p';
  for(const side of ['L','R']){ const g=rig.leg[side], hip=g.hip, knee=g.knee, p1=lerp(hip,knee,.84), u=norm(sub(knee,hip));
    sc.frustum(add(hip,v3(0,.026,0)),p1,[.043,.043],[.040,.040],8,BOMB,3,{pleat:.90});
    sc.frustum(sub(p1,mul(u,.006)),add(p1,mul(u,.010)),[.0345,.0345],[.0340,.0340],8,[34,44,70],5); }
  sc.frustum(v3(0,HIP_Y+bob-.030,0),v3(0,WAIST+bob+.004,0),[.052,.040],[.050,.040],8,BOMB,3,{pleat:.95});
  sc.frustum(v3(0,WAIST+bob-.004,0),v3(0,WAIST+bob+.014,0),[.052,.042],[.052,.042],8,[34,44,70],5,{cap0:false,cap1:false});
},{nota:'otra prenda: sin simulación, sigue las piernas'});
Item('falda_larga','inferior',26,(sc,rig,sec)=>{ const Gk=faldaBuilder(rig,sec); sc.grp='w'; sc.grid(transp(Gk),[118,36,52],4,{closed:true,center:v3(0,.45,0),two:true}); },
  {sim:{group:'p',rest:restLarga(),stiff:[1,.20,.11,.075,.055],damp:.86,grav:.0009}});

/* arco a la espalda */
Item('arco_espalda','espalda',35,(sc,rig)=>{
  const bob=rig.bob; sc.grp='c'; const pts=[];
  for(let q=0;q<9;q++){ const t=q/8, p=lerp(v3(.130,1.005+bob,-.062),v3(-.215,.405+bob,-.062),t); pts.push([p[0],p[1],p[2]-.018*Math.sin(Math.PI*t)]); }
  for(let q=0;q<8;q++) sc.frustum(pts[q],pts[q+1],[.0088,.0088],[.0088,.0088],4,ARCO,10,{rot:Math.PI/4});
  sc.frustum(pts[0],pts[8],[.0016,.0016],[.0016,.0016],4,[186,180,170],14,{cap0:false,cap1:false});
  sc.frustum(lerp(pts[0],pts[8],.47),lerp(pts[0],pts[8],.55),[.0105,.0105],[.0105,.0105],4,CUERO,5,{rot:Math.PI/4});
});

/* armas: se enganchan al socket de la mano (posición + eje); no saben nada del cuerpo */
function arma(sc,rig,hoja,ancho,grosor,guarda,puno){
  const g=rig.grip, a=g.axis, p=g.pos, f=v3(1,0,0), sv=norm(cross(a,f)); sc.grp='c';
  sc.frustum(sub(p,mul(a,puno*.55)),add(p,mul(a,.034)),[.0078,.0078],[.0072,.0072],6,CUERO,5);
  for(let k=0;k<3;k++) sc.frustum(sub(p,mul(a,.004+.014*k)),sub(p,mul(a,.008+.014*k)),[.0082,.0082],[.0082,.0082],6,[42,28,20],5);
  sc.frustum(sub(p,mul(a,puno*.55+.010)),sub(p,mul(a,puno*.55)),[.0105,.0105],[.0085,.0085],6,ORO,9);
  sc.box(add(p,mul(a,.040)),mul(sv,guarda),mul(a,.0050),mul(f,.0072),ORO,9);
  const b0=add(p,mul(a,.046)), b1=add(b0,mul(a,hoja*.82)), b2=add(b0,mul(a,hoja));
  sc.frustum(b0,b1,[ancho,grosor],[ancho*.80,grosor*.7],4,ACERO,7);
  sc.frustum(b1,b2,[ancho*.80,grosor*.7],[.0007,.0007],4,ACERO,7);
}
Item('daga','mano_der',60,(sc,rig)=>arma(sc,rig,.130,.0068,.0028,.021,.050));
Item('espada','mano_der',60,(sc,rig)=>arma(sc,rig,.300,.0125,.0036,.050,.066));
Item('hacha','mano_der',60,(sc,rig)=>{
  const g=rig.grip, a=g.axis, p=g.pos, f=v3(1,0,0), sv=norm(cross(a,f)); sc.grp='c';
  sc.frustum(sub(p,mul(a,.045)),add(p,mul(a,.19)),[.0085,.0085],[.0075,.0075],6,CUERO,5);
  sc.frustum(add(p,mul(a,.150)),add(p,mul(a,.205)),[.0105,.0105],[.0105,.0105],6,ORO,9);
  sc.box(add(add(p,mul(a,.185)),mul(sv,.020)),mul(sv,.034),mul(a,.030),mul(f,.0045),ACERO,7);
  sc.box(sub(add(p,mul(a,.185)),mul(sv,.014)),mul(sv,.014),mul(a,.016),mul(f,.0070),ACERO_O,7);
});
const MADERA=[120,86,52];
Item('lanza','mano_der',60,(sc,rig)=>{
  const g=rig.grip, a=g.axis, p=g.pos, f=v3(1,0,0); sc.grp='c';
  sc.frustum(sub(p,mul(a,.30)),add(p,mul(a,.62)),[.0095,.0095],[.0085,.0085],6,MADERA,5);
  sc.frustum(add(p,mul(a,.62)),add(p,mul(a,.69)),[.0140,.0044],[.0004,.0004],4,ACERO,7);
  sc.frustum(add(p,mul(a,.600)),add(p,mul(a,.625)),[.0120,.0120],[.0120,.0120],6,ORO,9);
  sc.box(add(p,mul(a,.585)),mul(norm(cross(a,f)),.012),mul(a,.010),mul(f,.0040),CUERO,5);
});

/* armadura: tres piezas independientes + casco + capa; cada una con su material y su capa */
Item('peto_acero','torso_met',50,(sc,rig)=>{
  const b=rig.bob; sc.grp='c';
  sc.frustum(v3(0,WAIST+.012+b,0),v3(0,.700+b,0),[.058,.047],[.0625,.049],8,ACERO,7,{rot:Math.PI/8});
  sc.frustum(v3(0,.700+b,0),v3(0,SH_Y+.002+b,0),[.0625,.049],[.0665,.0505],8,ACERO,7,{rot:Math.PI/8});
  [.675,.700,.725,.750].forEach((yy,i)=>sc.frustum(v3(0,yy+.0105+b,0),v3(0,yy+.0125+b,0),[.0628+.0012*i,.0498+.001*i],[.0630+.0012*i,.0500+.001*i],8,i===0?ORO:ACERO_O,i===0?9:7,{rot:Math.PI/8,cap0:false,cap1:false}));
  sc.box(v3(0,.715+b,.0575),v3(.0045,0,0),v3(0,.052,0),v3(0,0,.0055),ORO,9);
  sc.frustum(v3(0,SH_Y+.004+b,0),v3(0,SH_Y+.030+b,0),[.034,.034],[.027,.027],8,ACERO,7,{rot:Math.PI/8});
  sc.frustum(v3(0,SH_Y+.030+b,0),v3(0,SH_Y+.038+b,0),[.027,.027],[.0285,.0285],8,ORO,9,{rot:Math.PI/8});
  for(const sxx of [-1,1]) sc.box(v3(sxx*.056,.660+b,0),v3(.0036,0,0),v3(0,.012,0),v3(0,0,.046),CUERO,5);
});
Item('hombreras_acero','hombros',52,(sc,rig)=>{
  const b=rig.bob; sc.grp='c';
  sc.box(v3(0,SH_Y+b,0),v3(.071,0,0),v3(0,.006,0),v3(0,0,.040),ACERO_O,7);
  for(const sxx of [-1,1]){
    for(let k=0;k<3;k++) sc.box(v3(sxx*(SH_X+.016+.004*k),SH_Y+.012-.017*k+b,0),add(v3(sxx*.030,0,0),v3(0,-.006*k,0)),v3(0,.0112,0),v3(0,0,.034-.002*k),k!==1?ACERO:ACERO_O,7);
    sc.box(v3(sxx*(SH_X+.016),SH_Y+.0238+b,0),v3(sxx*.030,0,0),v3(0,.0022,0),v3(0,0,.0345),ORO,9);
  }
});
Item('faldones_acero','faldones',54,(sc,rig)=>{
  const b=rig.bob; sc.grp='p';
  [-.062,-.021,.021,.062].forEach((xx,k)=>{
    sc.box(v3(xx,WAIST-.040+b,.052-Math.abs(xx)*.5),v3(.0195,0,0),v3(0,.036,0),v3(0,0,.0062),k%2?ACERO:ACERO_O,7);
    sc.box(v3(xx,WAIST-.0035+b,.0555-Math.abs(xx)*.5),v3(.0200,0,0),v3(0,.0022,0),v3(0,0,.0066),ORO,9); });
});
Item('casco_acero','casco',56,(sc,rig)=>{
  const hy=rig.hy; sc.grp='h';
  sc.frustum(v3(0,hy+.056,-.002),v3(0,hy+.112,-.003),[.0705,.0675],[.0715,.0685],8,ACERO,7,{rot:Math.PI/8});
  sc.frustum(v3(0,hy+.112,-.003),v3(0,hy+.162,-.004),[.0715,.0685],[.040,.040],8,ACERO,7,{rot:Math.PI/8});
  sc.frustum(v3(0,hy+.0585,-.002),v3(0,hy+.074,-.002),[.0722,.0692],[.0722,.0692],8,ORO,9,{rot:Math.PI/8,cap0:false,cap1:false});
  sc.box(v3(0,hy+.1,.0705),v3(.0042,0,0),v3(0,.046,0),v3(0,0,.0035),ACERO_O,7);
  for(const sxx of [-1,1]) sc.box(v3(sxx*.0715,hy+.045,.010),v3(.0045,0,0),v3(0,.034,0),v3(0,0,.035),ACERO_O,7);
  sc.box(v3(0,hy+.178,-.004),v3(.0045,0,0),v3(0,.020,0),v3(0,0,.052),ROJO,5);
  sc.box(v3(0,hy+.1005,-.062),v3(.050,0,0),v3(0,.044,0),v3(0,0,.011),ACERO_O,7);
},{tags:['casco'],nota:'declara la etiqueta "casco": el cabello se enmascara solo'});

/* capa: malla refinada (Catmull-Rom) + pliegues geométricos que viajan con la tela */
Item('capa_lino','capa',40,(sc,rig,sec)=>{
  const cp=sec.map(col=>col.map(p=>p.slice())); sc.grp='w';
  for(const k0 of [0,4]){ const blk=cp.slice(k0,k0+4).map(col=>col.map(p=>p.slice()));
    for(const j of [1,2]) for(let i=1;i<5;i++) cp[k0+j][i]=[0,1,2].map(k=>.6*blk[j][i][k]+.2*(blk[j-1][i][k]+blk[j+1][i][k])); }
  const cr=(p0,p1,p2,p3,t)=>[0,1,2].map(k=>.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t));
  const samp=(Gp,a,b)=>{ const j=Math.min(Math.floor(a),2), fa=a-j, i=Math.min(Math.floor(b),3), fb=b-i, col=[];
    for(let jj=j-1;jj<j+3;jj++){ const jc=Math.min(Math.max(jj,0),3), r=[]; for(let ii=i-1;ii<i+3;ii++) r.push(Gp[jc][Math.min(Math.max(ii,0),4)]); col.push(cr(r[0],r[1],r[2],r[3],fb)); }
    return cr(col[0],col[1],col[2],col[3],fa); };
  const capeGrid=(Gp,ph)=>{
    const NU=13, NVv=17, Gr=[], AB=[];
    for(let i=0;i<NVv;i++){ const row=[], ar=[]; for(let j=0;j<NU;j++){ const a=3*j/(NU-1), b=4*i/(NVv-1); row.push(samp(Gp,a,b)); ar.push([a,b]); } Gr.push(row); AB.push(ar); }
    const out=Gr.map(r=>r.map(p=>p.slice()));
    for(let i=0;i<NVv;i++) for(let j=0;j<NU;j++){
      const tu=sub(Gr[i][Math.min(j+1,NU-1)],Gr[i][Math.max(j-1,0)]), tv=sub(Gr[Math.min(i+1,NVv-1)][j],Gr[Math.max(i-1,0)][j]);
      const n=norm(cross(tu,tv)), u01=AB[i][j][0]/3, b01=AB[i][j][1]/4, env=sst(0.0,.30,b01);
      const f1=Math.sin(2*Math.PI*(u01*4.5+.45*Math.sin(b01*3.1+ph)+.08*ph)), f2=Math.sin(2*Math.PI*(u01*11+1.6*b01+ph*1.7));
      out[i][j]=add(Gr[i][j],mul(n,env*((.0030+.0140*b01)*f1+.0045*b01*f2)));
    }
    return [out,AB];
  };
  const inside=(p,t)=>{ const [x0,y0]=t[0], [x1,y1]=t[1], [x2,y2]=t[2], d=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
    const l0=((y1-y2)*(p[0]-x2)+(x2-x1)*(p[1]-y2))/d, l1=((y2-y0)*(p[0]-x2)+(x0-x2)*(p[1]-y2))/d; return l0>=0&&l1>=0&&1-l0-l1>=0; };
  const panel=(Gp,color,decals,ph)=>{
    const [Gr,AB]=capeGrid(Gp,ph), n0=sc.tris.length; sc.grid(Gr,color,8,{closed:false,two:true});
    const NVv=Gr.length, NU=Gr[0].length;
    for(let i=0;i<NVv-1;i++) for(let j=0;j<NU-1;j++){
      const cc=[(AB[i][j][0]+AB[i+1][j+1][0])/2,(AB[i][j][1]+AB[i+1][j+1][1])/2];
      if(decals.some(t=>inside(cc,t))) for(const q of [0,1]){ const idx=n0+2*(i*(NU-1)+j)+q, k=.95+.1*((idx*37)%10)/10; sc.tris[idx].c=[NARANJA[0]*k,NARANJA[1]*k,NARANJA[2]*k]; }
    }
  };
  panel(cp.slice(0,4),CAPA,[[[.85,1.2],[1.55,1.1],[1.45,2.2]],[[1.8,1.9],[2.5,1.5],[2.2,3.0]]],.3);
  panel(cp.slice(4),[112,108,96],[[[.5,.9],[1.1,2.6],[1.9,1.5]]],1.9);
},{sim:{group:'c',tronco:true,rest:capeRest(),stiff:[1,.17,.10,.07,.05],damp:.88,grav:.0009}});

NV.capasCuerpo={ITEMS:ITEMS,Item:Item,makeRig:makeRig,basePose:basePose,Chains:Chains,ik2:ik2,MT:MT,hairRest:hairRest,collideHair:collideHair,
  K:{SH_Y:SH_Y,SH_X:SH_X,HIP_Y:HIP_Y,HIP_X:HIP_X,WAIST:WAIST,HY:HY,L1:L1,L2:L2,A1:A1,A2:A2,PIE_Y:PIE_Y}};
})(typeof window!=='undefined'?window:self);
