// Six independently driven assemblies in the crystal drawing's coordinate system.
// The lathe profiles, calibrated scales and light cues follow the UCL instrument.
const TAU = 2 * Math.PI;
const BRASS=1, GOLD=2, SILVER=3, AZURE=4, BLACK=5, AGATE=7, ARC=8, SUN=9,
      IVORY=10, GRADE=11, PLAT=13, KNURL=15, RUBY=17, INK=18;

function frame(angle = 0, x = 0, y = 0, z = 0, radial = false) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return {
    x, y, z, c, s, radial,
    off(dx, dy, dz) {
      return frame(angle, x + dx*c - dy*s, y + dx*s + dy*c, z + dz);
    },
    // A trunnion is turned about the radial axis instead of the vertical.
    side() { return frame(angle, x, y, z, true); }
  };
}

function instrument() {
  const vertices = new Float32Array(8 * 320000);
  const indices = new Uint32Array(3 * 320000);
  let v = 0, i = 0, unit = 0;
  // Draw the raised dials, screws and scales before the recessed bed so the
  // depth test can reject concealed areas before evaluating the metal finish.
  const spans = [], mountingHeight = [0,0,45,70,115,0];
  function front(z) {
    const elevation = mountingHeight[unit] + z;
    spans.push({start:i,elevation});
  }

  function point(x, y, z, nx, ny, nz, finish) {
    vertices[v++] = x; vertices[v++] = y; vertices[v++] = z;
    vertices[v++] = finish;
    vertices[v++] = nx; vertices[v++] = ny; vertices[v++] = nz;
    vertices[v++] = unit;
  }
  function quad(a, b, c, d) {
    indices[i++] = a; indices[i++] = b; indices[i++] = c;
    indices[i++] = a; indices[i++] = c; indices[i++] = d;
  }
  function panel(b, axis, offset, l, h, m) {
    const n = axis === 0 ? [b.c,b.s,0] : axis === 1 ? [-b.s,b.c,0] : [0,0,1];
    front(b.z + (axis===2 ? offset : 0));
    const first = v/8;
    for (let j=0; j<4; j++) {
      const a = (j===0 || j===3) ? -l : l, d = j<2 ? -h : h;
      const x = axis===0 ? offset : axis===1 ? d : a;
      const y = axis===1 ? offset : axis===2 ? d : a;
      const z = axis===2 ? offset : axis===0 ? d : a;
      point(b.x+b.c*x-b.s*y, b.y+b.s*x+b.c*y, b.z+z, n[0], n[1], n[2], m);
    }
    quad(first,first+1,first+2,first+3);
  }
  function box(b, x, y, z, m) {
    for (const sign of [-.5,.5]) {
      panel(b, 2, sign*z, x/2, y/2, m);
      panel(b, 0, sign*x, y/2, z/2, m);
      panel(b, 1, sign*y, z/2, x/2, m);
    }
  }

  // Revolve a polyline of (radius, height) pairs. Adjacent faces have distinct
  // normals at the bevels. Reuse sin/cos for all steps of each turned part.
  const circles = new Map();
  function roll(b, profile, m, count, from = 0, to = TAU) {
    // Keep the long edges smooth to fractions of a screen pixel. A screw
    // subtends only a few pixels, but still has its own bevel and slotted head.
    const closed = from===0 && to===TAU;
    let ring = closed && circles.get(count);
    if (!ring) {
      ring = new Float32Array((count+1)*2);
      for (let j=0; j<=count; j++) {
        const a = from + (to-from)*j/count;
        ring[2*j] = Math.cos(a); ring[2*j+1] = Math.sin(a);
      }
      if (closed) circles.set(count,ring);
    }
    const {x,y,z,c,s,radial} = b;
    const zx = radial ? c : 0, zy = radial ? s : 0, zz = radial ? 0 : 1;
    for (let k=0; k<profile.length-2; k+=2) {
      const r = profile[k], h = profile[k+1], R = profile[k+2], H = profile[k+3];
      // The eye stays above every dial. Only horizontal trunnions can
      // expose their lower end cap. Keep the chamfers on both ends.
      if (!radial && h===H && R>r) continue;
      front(z + (radial ? 0 : (h+H)*.5));
      const inv = 1/Math.hypot(R-r,H-h);
      const nr = (H-h)*inv, nh = (r-R)*inv;
      for (let j=0; j<=count; j++) {
        const a = ring[2*j], d = ring[2*j+1];
        const rx = radial ? -s*a : c*a-s*d;
        const ry = radial ? c*a : s*a+c*d;
        const rz = radial ? d : 0;
        const nx = rx*nr+zx*nh, ny = ry*nr+zy*nh, nz = rz*nr+zz*nh;
        const t = v/8;
        point(x+rx*r+zx*h,y+ry*r+zy*h,z+rz*r+zz*h,nx,ny,nz,m);
        point(x+rx*R+zx*H,y+ry*R+zy*H,z+rz*R+zz*H,nx,ny,nz,m);
        if (j) quad(t-2,t,t+1,t-1);
      }
    }
  }
  const origin = frame();
  function tube(r, z, h, w, m, from=0, to=TAU) {
    const n = to-from>=TAU-.001 ? 192 : Math.max(5, Math.ceil((to-from)*36));
    const a=r-w/2, b=r+w/2, d=z-h/2, u=z+h/2, j=Math.min(.62, Math.min(w,h)*.26);
    roll(origin,[a+j,d, b-j,d, b,d+j, b,u-j, b-j,u, a+j,u, a,u-j, a,d+j, a+j,d],m,n,from,to);
    if (to-from<TAU-.001) {
      for (const angle of [from,to]) panel(frame(angle).off(r,0,z),1,0,h/2,w/2,m);
    }
  }
  function barrel(b, r, start, end, m, n=12) {
    if (b.radial) n=18;
    const d = Math.min(.85,r*.23,(end-start)*.27);
    roll(b,[0,start, r-d,start, r,start+d, r,end-d, r-d,end, 0,end],m,n);
  }
  function stud(b, r, m=BRASS, lit=false) {
    barrel(b,r*1.3,-.4,.51,BLACK,11);
    barrel(b,r*1.11,.1,.91,m,11);
    if (lit) {
      const a = r*.82;
      roll(b.off(0,0,.76),[a,0, a*.92,a*.39, a*.6,a*.74, a*.32,a*.87, 0,a*.91],RUBY,11);
    } else {
      barrel(b,r*.82,.61,1.09,SILVER,8);
      box(b.off(0,0,1.1),r*1.52,r*.21,.05,INK);
    }
  }
  function ticks(r, z, count, divisions, len, m) {
    for (let j=0; j<count; j++) {
      const major = j%divisions===0;
      const d = len*(major ? 1 : j%Math.floor(divisions/2)===0 ? .63 : .33);
      panel(frame(j*TAU/count).off(r+d/2,0,z),2,0,d/2,major ? .5 : .26,m);
    }
  }

  // 0 · Sprung outer support and black recessed bed
  unit=0;
  tube(347,-13,37,67,BLACK);
  tube(350,4.7,4,42,AZURE);
  tube(335,7,4,3,BRASS);
  tube(364,7,3,5,BRASS);
  tube(351,7.2,1,1,SILVER);
  tube(369,4,10,3,KNURL);
  tube(318,5,13,9,AGATE);
  tube(316,12,2,2,GOLD);
  tube(324,8,3,4,BLACK);
  tube(327,9,1,1,ARC);
  tube(289,1,4,44,BLACK);
  tube(242,1,6,43,AZURE);
  tube(248,4,2,6,KNURL);
  tube(228,4,.95,2,BRASS);
  tube(221,6,8,4,SILVER);
  tube(264,2,4,14,PLAT);
  tube(265,4,.85,1.4,GOLD);
  tube(200,2,2,24,AGATE);
  tube(183,5,9,6,BLACK);
  tube(180,7,7,2.5,GOLD);
  tube(176,4,5,3,ARC);
  tube(162,1,6,24,AZURE);
  tube(148,1,8,4,BRASS);
  for (let k=0;k<24;k++){
    const a=k*TAU/24;
    const t=frame(a);
    tube(344,8.2,2.7,8.8,PLAT,a+.029,a+TAU/24-.029);
    tube(342,9.5,1.,1.6,k%3?BRASS:SUN,a+.043,a+.207);
    tube(358,8.8,2,3.8,k%4?BRASS:ARC,a+.043,a+.216);
    box(t.off(279,0,3.8),59,2.2,1.27,BRASS);
    stud(t.off(347,0,7.1),2.35,BRASS,k%4===0);
    for (let i=0;i<4;i++)box(t.off(237,i*2-3,5.3),11,.60,1.1,GOLD);
    if(k%4===0){
      // radial trunnion, servo barrels & keys
      box(t.off(350,0,11),81,22,12,AZURE);
      box(t.off(331,0,18),58,12,2,BRASS);
      const b=t.off(0,0,22).side();
      barrel(b,11,305,415,BLACK);
      barrel(b,12.3,350,382,BRASS);
      barrel(b,13.8,364,379,KNURL);
      for (const x of [307,312,320,346,357,381,390,397]) barrel(b,13.6,x,x+1.6,x===320?SUN:GOLD);
      barrel(b,16.3,398,416,AZURE);barrel(b,16.8,412,415,SILVER);
      barrel(b,6.8,415,486,BRASS);
      stud(t.off(338,0,32),2.3,SILVER,true);
    }
  }

  // Black magnesium bed with recessed sunburst and worm wheels.
  tube(411,-4,11,78,BLACK);
  tube(410,2,1,64,AGATE);
  for (const r of [375,377,386,423,429,443,449]) tube(r,3.,4,r===443?5:1.1,r===423?GOLD:BRASS);
  tube(460,1,9,21,KNURL);
  tube(489,1,19,37,AZURE);
  tube(473,11,4,2,SILVER);tube(485,11,2.7,12,BLACK);tube(496,11,6,3,BRASS);
  tube(541,0,7,72,BLACK);
  for (let i=0;i<36;i++){
    const a=i*TAU/36;const b=frame(a);
    box(b.off(404,0,3.1),34,2.7,1.3,GOLD);
    tube(461,8,9,23,AZURE,a+.019,a+.155);
    tube(461,13,2,1.6,GOLD,a+.036,a+.14);
    if(i%6===0){
      barrel(b.off(455,0,22).side(),10,-14,22,BLACK);
      barrel(b.off(455,0,22).side(),10.5,-14,-10,GOLD);
      barrel(b.off(455,0,22).side(),11.1,-8,17,KNURL);
      box(b.off(486,0,16),25,36,23,AZURE);
      box(b.off(486,0,28),17,26,3,BRASS);
      stud(b.off(486,0,30),4,SILVER);
    }
  }
  tube(192,2.1,5.6,9,GRADE);
  ticks(189.5,5.16,180,5,3.7,INK);
  tube(200,4.8,3.2,2.3,GOLD);
  tube(261,5.7,1.2,13,BRASS);
  tube(261,6.8,1.1,10,AZURE);
  for (let i=0;i<48;i++){
     const g=frame((i+.5)*TAU/48);
     stud(g.off(261,0,7.39),1.65,BRASS,i%8===0);
  }

  // 1 · Index band on the object stage
  unit=1;
  tube(164,6.5,5,22,BRASS);tube(155,9,2.25,4,BLACK);
  tube(166,9.1,.72,14,GRADE);ticks(159,9.51,360,10,5.8,INK);
  tube(173,10,3,2.3,GOLD);
  tube(151.3,8,4,1.8,ARC);
  for (let i=0;i<12;i++){
     const g=frame(TAU*i/12);
     stud(g.off(155,0,10),1.63,GOLD,i%3===0);
     tube(171,9.68,.62,1.24,i%3===0?SUN:AZURE,i*TAU/12+.063,i*TAU/12+.454);
  }

  // 2, 3 · Two independently driven circles, carried on paired pivots
  for (let j=0;j<2;j++){
    unit=2+j;const r=j?285:219,w=j?13:8;
    tube(r,0,10,w+4,BLACK);
    tube(r,2,9,w, j?GRADE:AZURE);
    tube(r+w*.5+1,2,10,1.56,BRASS);
    tube(r-w*.5-1,3,9,1.94,GOLD);
    tube(r-w*.5-2,1.,1.56,1.23,ARC);
    tube(r+w*.5+2,3.2,2.6,1.,KNURL);
    ticks(r-w*.5+.7,6.55,360,10,j?5:w-2,j?INK:GOLD);
    for (let k=0;k<12;k++){
      const a=k*TAU/12;
      const g=frame(a);
      tube(r-12,3.8,2.9,1.9,k%3?BRASS:SUN,a+.08,a+.426);
      box(g.off(r,0,7),w+6,6.9,2.4,BRASS);
      stud(g.off(r,0,8),2.25,BLACK,k%3===0);
      if(k%3===0){
        // balanced optical heads with small red cabochons
        const b=g.off(r,0,3).side();
        barrel(b,8.8,-20,14,AZURE);
        barrel(b,9.3,-18,-14,GOLD);
        barrel(b,8.1,-24,-20,SILVER);
        barrel(b,5.2,-25,-24,ARC);
        barrel(b,9.6,8,15,KNURL);
        stud(g.off(r,0,11),2.7,BRASS,true);
      }
    }
  }

  // 4 · Elevated receiving optical flat
  unit=4;
  tube(154,0,7.2,5.2,BRASS);
  tube(149,0,4,4,AGATE);
  tube(147,1,1.1,1.6,ARC);
  tube(157,-1,.89,1.,GOLD);
  for (let k=0;k<3;k++){
     const a=k*TAU/3-Math.PI*.5;
     const g=frame(a);
     tube(159,1,4,5,AZURE,a-.21,a+.21);
     tube(159,3,1.,1.6,BRASS,a-.209,a+.209);
     stud(g.off(154,0,3.8),2.55,GOLD,true);
     barrel(g.off(164,0,0),4.6,-9,3,BRASS);
     barrel(g.off(164,0,0),3.,-13,4,BLACK);
     barrel(g.off(164,0,0),1.9,-152,-8,SILVER);
     barrel(g.off(164,0,0),2.7,-53,-24,AZURE);
     for (let j=0;j<3;j++)barrel(g.off(164,0,0),3.15,-55+j*4,-53+j*4,GOLD);
     barrel(g.off(164,0,0),2.93,-152,-104,BRASS);
     barrel(g.off(164,0,0),3.55,-110,-104,KNURL);
  }

  // 5 · Outer swept segment with a fine differential scale
  unit=5;
  tube(303,9.,7.,13.,BRASS);tube(303,12.61,.76,11.6,AZURE);
  tube(309,11,7,1.22,GOLD);ticks(298.2,13.06,600,10,9.4,IVORY);
  tube(297,12,4,1.4,GOLD);
  for (let k=0;k<12;k++){
   const a=k*TAU/12;
   tube(300,15.,3.4,18.,AZURE,a-.058,a+.058);
   stud(frame(a).off(302,0,16.65),2.45,GOLD,k%3===0);
  }

  if (v>vertices.length || i>indices.length) throw new RangeError('Instrument buffer overflow');
  for (let j=0; j<spans.length; j++) spans[j].end = spans[j+1]?.start ?? i;
  spans.sort((a,b) => b.elevation-a.elevation);
  const sorted = new Uint32Array(i);
  let dst = 0;
  for (const {start,end} of spans) {
    sorted.set(indices.subarray(start,end),dst);
    dst += end-start;
  }
  return {vertices:vertices.subarray(0,v), indices:sorted};
}

const varying = (mode) => `
${mode} vec3 oBody, oN, oRay, oCoords;
${mode} float oDof;
flat ${mode} ivec2 oId;
`;

const vertex = `
layout(location=0) in vec4 vPart;
layout(location=1) in vec4 vNormal;
${varying('out')}
vec3 tilt(vec3 P,float axis,float angle) {
 P.xy=turn(P.xy,-axis);
 P.yz=turn(P.yz,angle);
 P.xy=turn(P.xy,axis);
 return P;
}
void main(){
 float u=U;
 vec3 P=vPart.xyz,N=vNormal.xyz;
 Pose a=cameraMove(U+18.5,size);
 int k=int(vNormal.w);
 float swivel=0.,axis=0.,roll=0.;
 float shift=0.;
 float windup=ease(3.03,5.64,u);
 if(k==1)roll=.64-2.24*windup;
 if(k==5)roll=.68*windup+.41*S(4.1,6.93,u);
 if(k==2||k==3) {
    float l=k==3?.19:0.,jump=ease(3.08+l,4.91+l,u);
    float to=ease(4.28+l,5.59+l,u);
    roll=(k==2?1.:-1.)*((1.-to)*1.56+1.61*(1.-windup))+.125;
    axis=(k==2?.38:2.17)+roll*.39;
    float mx=(k==2?.230:-.230);
    swivel=mx*jump*(1.-ease(4.76+l,6.33+l,u));
    shift=(k==2?15.:21.)+(k==2?51.:74.)*jump-15.*S(5.16,6.46,u);
 }
 if(k==4){shift=lift(u);}
 // The lens goes quiet. Only after the first wave hits each rim does its movement reverse.
 float bevel=k==4?0.:(k==1?.07:(k==2?.15:(k==3?.28:.36)));
 float start=8.22+bevel;
 float spin=S(start,start+.18,u)*.074+.86*ease(start+.07,start+1.31,u)+.066*S(start+1.11,start+1.58,u);
 float seat=.041*fall((u-start-1.26)/.126);
 float amount=k==4?-.51:(k==1?1.47:(k==2?1.97:(k==3?-1.37:(k==5?-.88:0.))));
 roll+=(spin+seat)*amount;
 shift+=k==3?9.*S(8.48,9.61,u):0.;
 float recess=1.-S(2.48,3.81,u);
 shift-=recess*36.;
 P.xy=turn(P.xy,roll); N.xy=turn(N.xy,roll);
 P=tilt(P,axis,swivel);N=tilt(N,axis,swivel);
 P.z+=shift;
 float st=sin(a.pitch),ct=cos(a.pitch);
 vec2 off=a.at/unitScale+junction-centre;
 vec2 xy=turn(P.xy-off,-a.pan);
 float d=a.range/unitScale-xy.y*st-P.z*ct;
 vec2 proj=turn(vec2(xy.x,xy.y*ct-P.z*st),a.bank);
 gl_Position=vec4(proj*focal(U+18.5)*min(size.x,size.y)*vec2(2,-2)/size,d-.055*a.range/unitScale,d);
 oN=N; oBody=P;
 oRay=vec3(off,0)+vec3(turn(vec2(0,st),a.pan),ct)*a.range/unitScale-P;
 oCoords=vPart.xyz;
 oId=ivec2(vPart.w,vNormal.w);
 oDof=(d*unitScale/a.range-a.focus)*a.fstop;
}
`;

const fragment = `
uniform highp sampler2D uDial;
out vec4 oColor;
${varying('in')}
// Studio reflections. Rotating strip lights skim the machined shoulders and translate across the scales.
vec3 reflectors(vec3 dir,vec3 p,float u,float rough){
 vec3 q=normalize(dir+p*.0015);
 float phase=.91*S(2.59,6.4,u);
 q.xy=turn(q.xy,.62+phase);
 float r=rough;
 vec3 cool=vec3(.53,.805,1.);
 vec3 orange=vec3(1.,.74,.51);
 vec3 env=.012+cool*(.026+.097*max(0.,q.z));
 float e=S(.38,.77,q.z);
 env+=cool*(.42*fall((q.y-.46)/.29)+1.93*fall((q.y-.47)/(.024+r)))*e;
 vec3 m=q;m.xy=turn(m.xy,1.244);
 env+=orange*(1.74*fall((m.y+.46)/(.059+r))+.45*fall((m.y+.27)/.24))*S(.52,.95,q.z);
 env+=vec3(.96,.98,1.)*2.98*fall((m.x-.13)/(.013+r*.48))*S(.63,.8,q.z);
 float angle=atan(q.y,q.x);
 float edge=fall((q.z-.06)/.56);
 env+=edge*(orange*(1.47*fall(sin(angle+.37)/(.06+r))+.41*fall(sin(angle+.37)/.27))
       +cool*(1.8*fall(sin(angle-1.17)/(.047+r))+.42*fall(sin(angle-1.1)/.25)));
 env+=cool*.39*fall((q.z-.39)/(.032+r))*max(0.,sin(angle*3.));
 env+=(.11+.14*q.y)*orange*fall((q.z-.02)/.69);
 vec3 point=normalize(vec3(.58,-.4,.91));
 env+=vec3(1,.91,.72)*6.5*fall(length(q-point)/(.037+1.08*r));
 return env;
}
void main(){
 float u=U;
 int m=oId.x,k=oId.y;
 vec3 P=oBody,V=normalize(oRay),C=oCoords;
 float r=length(C.xy),a=atan(C.y,C.x);
 float rad=length(P.xy);
 vec3 N=normalize(oN);
 if(dot(N,V)<0.)N=-N;
 float patina=cloud(C.xy*.024+.05*C.z);
 float lines=n2(vec2(r*3.7+C.z*1.71,12.*a));
 vec2 screen=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
 float speck=rand1(uint(screen.y)*uint(size.x)+uint(screen.x))-.5;
 float brush=(.4*speck+.47*lines+.25*patina);
 vec3 L=normalize(vec3(-.5,-.44,.88));
 float dolly=S(2.76,5.9,u);
 float sweep=atan(P.y,P.x)+.7-2.5*dolly;
 float exposure= .19+.63*fall(sin(sweep)/.64)+.37*fall(sin(sweep+1.43)/.38);
 exposure*=.57+.65*S(7.,56.,P.z)+.13*patina;
 // Differentiate the local polar basis before wrapping the scale. At the
 // seam a discontinuous 2pi jump used to select the coarsest texture mip.
 vec2 dr=vec2(dFdx(r),dFdy(r));
 vec2 tangent=vec2(-C.y,C.x)/max(dot(C.xy,C.xy),.0001);
 vec2 da=vec2(dot(tangent,dFdx(C.xy)),dot(tangent,dFdy(C.xy)));
 float footprint=(abs(da.x)+abs(da.y))*660.;
 float knurl=S(.16,.84,sin(a*660.))*(1.-S(.93,2.2,footprint));
 if(m==15)N=normalize(N+vec3(C.y/r,-C.x/r,0.)*.35*(knurl-.3));
 vec3 tint=vec3(.672,.397,.184);
 float surface=.53,rough=.072;
 switch(m){
 case 2:tint=vec3(.96,.74,.418);surface=.83;rough=.024;break;
 case 3:case 20:tint=vec3(.62,.75,.83);surface=.96;rough=.025;break;
 case 4:tint=vec3(.017,.093,.118);surface=.49;rough=.031;break;
 case 5:tint=vec3(.026,.034,.055);surface=.34;break;
 case 6:case 17:tint=vec3(.486,.015,.004);surface=.31;rough=.012;break;
 case 7:case 14:tint=vec3(.04,.21,.28);surface=.71;rough=.012;break;
 case 10:case 11:tint=vec3(.86,.676,.405);surface=.43;rough=.174;break;
 case 12:case 18:tint=vec3(.005,.014,.026);surface=.04;break;
 case 13:case 16:tint=vec3(.07,.115,.167);surface=.69;break;
 case 15:tint=vec3(.38,.223,.09)*(.56+.41*knurl);break;
 }
 // Engine-turned finish. Fine facets and brass infill inside the outer annuli.
 if(m==11&&(k==1||k==3)){
    vec2 uv=vec2(fract(.5+a/tau+.5/36.),.5+((k==1?167.85:287.76)-r)*.098);
    float ink=(uv.y<.02||uv.y>.98)?0.:textureGrad(uDial,uv,vec2(da.x/tau,-.098*dr.x),vec2(da.y/tau,-.098*dr.y)).r;
    tint=mix(tint,vec3(.012,.022,.026),ink);
 }
 if(m==7||m==4||m==1||m==13){
    float wave=sin(24.*a+.8*sin(a*4.));
    float h=cos(r*1.23+2.*wave)+cos(r*1.23-2.*wave);
    // Fade only relief whose pitch can no longer be sampled.
    float width=1.23*(abs(dr.x)+abs(dr.y))+.08*footprint;
    float resolved=1.-S(1.45,3.14,width);
    h*=resolved;
    float engraving=S(.97,1.86,h);
    float gate=S(.77,.98,abs(N.z))*S(192.,202.,rad);
    tint*=1.+gate*(.041*h+.38*engraving);
    N=normalize(N+vec3(C.xy/r,0)*(.035*lines+.055*gate*h));
 }
 vec3 H=reflect(-V,N);
 vec3 studio=reflectors(H,P,u,rough);
 float fr=pow(1.-saturate(dot(V,N)),3.84);
 vec3 ref=mix(tint,vec3(.871,.925,1.),fr);
 vec3 base=tint*(.044+.128*saturate(dot(N,L)));
 vec3 rgb=(base+surface*ref*studio)*exposure*max(.12,.84+.22*brush);
 vec3 rim=vec3(.45,.81,1.);
 float ao=S(10.,46.,P.z);
 float clearance=1.-(.61*fall((rad-219.)/13.)+.67*fall((rad-285.)/17.)+.41*fall((rad-161.)/8.))*S(3.9,4.75,u);
 rgb*=mix(clearance,1.01,ao);
 float metal=(m==1||m==2||m==3||m==11||m==15)?1.:0.;
 float skim=fall(sin(sweep+.34)/.09)*saturate(dot(V,N));
 rgb+=vec3(1,.78,.54)*metal*(.31+.12*brush)*skim;
 rgb+=rim*fall(sin(sweep-.91)/.041)*(.082+.03*brush);
 if(m==17)rgb+=vec3(1,.68,.54)*pow(saturate(dot(H,L)),81.)*2.;
 if(m==4||m==17||m==7)rgb+=studio*.051*exposure;
 if(m==17)rgb+=vec3(1.,.026,.006)*(.19+2.1*fall(sin(sweep)/.19)+.89*fall((u-5.63)/.24));
 float emission=S(3.34,5.68,u)+2.76*S(5.48,6.42,u);
 if(m==8||m==9){
   float t=S(.34,.99,cos(sweep*3.+.25*float(k)));
   rgb=(m==8?vec3(.42,.82,1.):vec3(1.,.47,.16))*(.019+.29*t+emission*(.14+.36*t));
 }
 vec3 g=normalize(vec3(-P.xy,78.-P.z));
 rgb+=vec3(.6,.86,1.)*emission*(.008+.11*pow(saturate(dot(H,g)),19.)+.05*saturate(dot(N,g)))*fall(rad/338.);
 rgb*=.075+.925*S(-.3,7.9,P.z);
 rgb*=exp(-.000019*sq(max(0.,rad-246.)));
 float pr=S(2.79,3.71,u);
 rgb*=.15+.85*pr;
 float dof=min(.034,abs(oDof)*1.44+.00029);
 // Each circuit is extinguished inwards, then takes its cue outwards from the optic.
 float stop=6.19+.54*saturate((400.-rad)/254.);
 float dim=S(stop,stop+.48,u);
 float theta=atan(P.y,P.x);
 float arrive=8.24+(rad-149.)*.0024;
 float live=S(arrive-.082,arrive+.082,u);
 float surge=fall((u-arrive)/.116);
 float rotating=cos(3.*theta-5.4*S(8.23,9.8,u)+.006*rad);
 float sail=.16+.84*pow(saturate(.5+.5*rotating),4.);
 float fade=1.-S(9.08,10.28,u);
 float erode=1.-S(10.81,11.58,u);
 float warm=.5+.5*cos(2.*theta+.022*rad-.45*u);
 vec3 rayTone=mix(vec3(.21,.62,1.),vec3(1.,.49,.16),pow(warm,2.));
 float rimLight=(.071+.22*metal+.27*abs(N.z))*exposure;
 float farFacet=pow(saturate(dot(N,normalize(vec3(-P.xy,150.-P.z)))),4.);
 float pick=(.18+1.8*metal+.21*farFacet);
 bool emitting=(m==8||m==9||m==17);
 rgb*=mix(1.,emitting?.0016:.058,dim);
 vec3 low=rgb;
 vec3 hue=mix(vec3(.3,.62,.92),vec3(1.,.65,.31),warm);
 rgb+=(.31+.7*fade)*live*(base+surface*ref*studio)*sail*(.14+.34*metal);
 rgb+=surge*(rimLight*rayTone*(.4+sail)+.38*rayTone*farFacet*pick);
 float gate=pow(.5+.5*cos(6.*theta+4.1*S(8.6,9.7,u)),7.);
 if(emitting){
   vec3 beamColor=m==17?vec3(1.,.19,.028):(m==8?vec3(.32,.74,1.):vec3(1.,.62,.25));
   float emit=m==17?1.54:.86;
   rgb+=beamColor*(2.2*surge+sail*.28*live+live*gate*.91)*emit*(.028+.97*fade);
 }
 rgb+=.022*live*hue*fall(sin(theta*3.+u*1.28)/.061)*pick*fade;
 rgb=mix(rgb,low*.57+.003*rayTone*rimLight,S(9.18,10.15,u)*.64);
 rgb*=mix(.078,1.,erode);
 dof+=.0037*S(9.16,10.01,u);

 oColor=vec4(max(rgb,vec3(0.)),dof);
}
`;

// Set the 36 numerals once on a strip. One texel channel stores their coverage.
function calibratedScale(gl) {
  const w = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const pen = canvas.getContext('2d');
  pen.scale(w/8192,1);
  pen.font = '600 56px Baskerville, "Times New Roman", serif';
  pen.fillStyle = 'white';
  for (let i=0; i<36; i++) {
    const label = String(10*i);
    const b = pen.measureText(label);
    const x = (i+.5)*8192/36 + (b.actualBoundingBoxLeft-b.actualBoundingBoxRight)/2;
    const y = h/2 + (b.actualBoundingBoxAscent-b.actualBoundingBoxDescent)/2;
    pen.fillText(label,x,y);
  }
  const rgba = pen.getImageData(0,0,w,h).data;
  const ink = new Uint8Array(w*h);
  for (let i=0; i<ink.length; i++) ink[i] = rgba[i*4+3];
  const dial = gl.createTexture();
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D,dial);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,w,h,0,gl.RED,gl.UNSIGNED_BYTE,ink);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE0);
  return dial;
}

export function createOptics({gl,program,bind}) {
  const lathe = program(vertex,fragment,'optics');
  const {vertices,indices} = instrument();
  const count = indices.length;
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer(), ibo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  for (let i=0; i<2; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER,null);
  const dial = calibratedScale(gl);
  const sampler = gl.getUniformLocation(lathe,'uDial');
  return {
    draw() {
      bind(lathe);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D,dial);
      gl.uniform1i(sampler,4);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
      gl.bindVertexArray(null);
    },
    dispose() {
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ibo);
      gl.deleteTexture(dial);
      gl.deleteProgram(lathe);
    }
  };
}
