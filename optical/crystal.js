// UCL crystal. Each plate follows the master outlines at the original precision.
// A needle is reconstructed from its two radial axes, spine and six individual
// bevel heights. See crystal-pack.py for the corresponding binary layout.
function unpack(buffer) {
  const data = new DataView(buffer);
  let offset = 0;
  function f32(){offset+=4; return data.getFloat32(offset-4,true);}
  function u16(){offset+=2; return data.getUint16(offset-2,true);}
  function i16(){offset+=2; return data.getInt16(offset-2,true);}
  if (data.getUint32(0)!==0x55434c31) throw Error('Invalid crystal mesh');
  offset=4;
  const counts = [u16(),u16(),u16(),u16()];
  const edges = data.getUint32(offset,true);
  offset+=4;
  const needles = counts[1]+counts[2]+counts[3];
  if (buffer.byteLength!==16+counts[0]*30+edges*12+needles*50) throw Error('Incomplete crystal mesh');
  const vertices = new Float32Array(10*(edges*4+counts[0]+needles*19));
  const indices = new Uint32Array(edges*9+needles*54);
  let v=0, i=0;
  let rx, ry, birth, seed, layer;
  function point(x,y,z,h,bary) {
    vertices[v++]=x; vertices[v++]=y; vertices[v++]=z; vertices[v++]=h;
    vertices[v++]=rx; vertices[v++]=ry; vertices[v++]=birth; vertices[v++]=seed;
    vertices[v++]=layer; vertices[v++]=bary;
  }
  function tri(a,b,c) {
    indices[i++]=a; indices[i++]=b; indices[i++]=c;
  }
  function plate() {
    const n=u16(), peak=v/10;
    point(f32(),f32(),f32(),0,0);
    const first=offset;
    for (let j=0; j<n; ++j) {
      const x=f32(), y=f32(), z=f32(), start=v/10;
      const k=j===n-1 ? first : offset;
      const X=data.getFloat32(k,true), Y=data.getFloat32(k+4,true);
      point(x,y,z,1,1);
      point(X,Y,data.getFloat32(k+8,true),1,2);
      point(x,y,0,1,0);
      point(X,Y,0,1,1);
      tri(start,start+1,peak);
      tri(start+2,start,start+1);
      tri(start+2,start+1,start+3);
    }
  }
  const cosine = [1,.5,-.5,-1,-.5,.5], b=Math.sqrt(.75);
  const sine = [0,b,b,0,-b,-b];
  function needle() {
    const z=f32(), peak=v/10;
    const ax=i16()/32768, ay=i16()/32768, az=i16()/32768;
    const bx=i16()/32768, by=i16()/32768, bz=i16()/32768;
    const dx=i16()/4096, dy=i16()/4096, dz=i16()/4096;
    point(rx+dx+.13*ax,ry+dy+.13*ay,z+dz+.13*az,1,0);
    for (let j=0; j<6; ++j) {
      const h=.7+.18*u16()/65535;
      const x=ax*cosine[j]+bx*sine[j];
      const y=ay*cosine[j]+by*sine[j];
      const w=az*cosine[j]+bz*sine[j];
      // The seam shader needs all three barycentric coordinates per face.
      // Duplicate only the foot of each spoke to let the colours alternate.
      const a=v/10, prev=j===0 ? a+15 : a-3;
      point(rx+.43*x,ry+.43*y,z+.43*w,0,0);
      point(rx+.43*x,ry+.43*y,z+.43*w,0,2-j%2);
      point(rx+h*dx+x,ry+h*dy+y,z+h*dz+w,h,1+j%2);
      tri(prev,a+1,a+2);
      tri(prev,a+2,prev+2);
      tri(prev+2,a+2,peak);
    }
  }
  const ranges=[];
  for (layer=0; layer<4; layer++) {
    const time=new Float32Array(counts[layer]);
    const start=new Uint32Array(time.length+1);
    for(let j=0; j<time.length; j++) {
      rx=f32(); ry=f32(); birth=f32(); seed=f32();
      time[j]=birth;
      start[j]=i;
      if(layer===0) plate();
      else needle();
    }
    start[time.length]=i;
    ranges.push({time,start});
  }
  if (i!==indices.length || v!==vertices.length || offset!==buffer.byteLength)
    throw Error('Crystal vertex count mismatch');
  return {vertices,indices,ranges};
}

const growth = `
layout(location=0) in vec4 point;
layout(location=1) in vec4 root;
layout(location=2) in vec2 trait;

// Follow the original Y branch in real time, then let the cooler facets
// continue to grow while the instrument swings into view.
vec3 grow(out float k, out float age) {
  float t=U<2.5 ? U+18.5 : 21.+1.69*(1.-exp(-(U-2.5)*.64));
  float seed=root.w;
  age=t-root.z;
  float h=point.z;
  if (trait.x<.5) {
    float span=.41+.44*seed;
    k=S(0.,span,age);
    float cap=S(0.,span+.37,age);
    float fuse=S(20.57,22.79,t-.0048*(230.15-root.y));
    h=h==0. ? -.008 : cap*(mix(h,5.21,fuse)+1.08+1.32*S(20.15,22.66,t));
  } else {
    float advance=S(0.,.148+seed*.14,age);
    float fade=trait.x<1.5 ? S(19.43,20.37,t) : S(.44,.94,age);
    k=advance*(1.-fade);
    h*=k;
  }
  return vec3(mix(root.xy,point.xy,k),h);
}
`;

const shadowVertex = growth + `
void main() {
  float k,age;
  vec3 xyz=grow(k,age);
  gl_Position=k<.001 ? vec4(2.,2.,2.,1.) :
      vec4((shadowPoint(xyz)-.5)*vec2(2.,-2.),.934-xyz.z/24.,1.);
}
`;

const vertex = growth + `
out vec3 world;
flat out vec3 eye;
flat out vec4 info;
out vec2 slopes;
out vec3 bary;
out vec2 lens;

void main() {
  float k,age,t=18.5+U;
  vec3 xyz=grow(k,age);
  if(k<.001) {
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  Pose a=cameraMove(t,size);
  float ct=cos(a.pitch),st=sin(a.pitch);
  vec2 xy=turn((xyz.xy-junction)*unitScale-a.at,-a.pan);
  float h=xyz.z*unitScale;
  float d=a.range-xy.y*st-h*ct;
  vec2 proj=turn(vec2(xy.x,xy.y*ct-h*st),a.bank);
  gl_Position=vec4(proj*focal(t)*min(size.x,size.y)*vec2(2.,-2.)/size,d-.055*a.range,d);
  world=xyz;
  eye=vec3(junction+(a.at+turn(vec2(0.,st*a.range),a.pan))/unitScale,ct*a.range/unitScale);
  info=vec4(k,age,root.w,trait.x);
  slopes=vec2(point.w,root.y);
  bary=trait.y<.5 ? vec3(1.,0.,0.) : (trait.y<1.5 ? vec3(0.,1.,0.) : vec3(0.,0.,1.));
  lens=vec2(d/a.range-a.focus,a.fstop);
}
`;

const fragment = `
in vec3 world;
flat in vec3 eye;
flat in vec4 info;
in vec2 slopes;
in vec3 bary;
in vec2 lens;
out vec4 colour;

const vec3 frostColour = vec3(.51,.78,1.);
const vec3 sunColour = vec3(1.,.59,.264);

float pathLight(vec2 q,float t) {
  float y=q.y-junction.y;
  float dt=t-18.03;
  vec2 d=q-vec2(105.,230.155498);
  d.x=abs(d.x);
  float u=dot(d,vec2(.8660254,-.5)), v=dot(d,vec2(.5,.8660254));
  float gate=S(17.91,18.21,t);
  float shaft=fall((q.x-105.)/2.48)*fall((y-24.84*dt)/6.21)*gate;
  float across=fall(v/3.24)*fall((u-84.74*(dt-1.3))/12.6)*S(19.22,19.41,t)
      *(1.-S(54.,97.,u+51.*S(105.,111.,q.x)));
  return shaft*(1.-S(19.30,19.48,t))+across;
}

vec3 studio(vec3 R,vec3 P,float t,float soft) {
  // Two moving strip lights and an amber return at grazing incidence.
  vec2 u=turn(R.xy,.33*sin(.8*t)+.39);
  float x=u.x+.24*R.z+P.x*.00125+.48*cos(.714*t);
  float y=u.y+.33*R.z-.0045*P.y+.74+.31*sin(.83*t);
  float z=R.x*.774-R.y*.51+R.z*.301-.36;
  float fx=.012+.042*soft;
  float whiteBuffer=.27*fall(x/.21)+2.53*fall((x-.082)/fx)+.65*fall((x-.13)/(fx*.58));
  float back=.56*fall(y/.14)+2.88*fall((y+.105)/(fx*.82));
  float amber=(.47*fall(z/.092)+2.75*fall((z-.038)/fx))*S(.1,.88,abs(R.y));
  return whiteBuffer*vec3(.68,.82,1.)+back*vec3(.94,.967,1.)+amber*sunColour*.29;
}

void main() {
  vec3 P=world;
  float t=min(21.72,18.5+U);
  vec2 uv=gl_FragCoord.xy/size;
  float k=info.x,age=info.y,seed=info.z,layer=info.w;
  float fuse=S(20.35,22.94,t-.0051*(230.15-slopes.y));
  bool tip=layer>.5;
  vec3 N=normalize(cross(dFdx(P),-dFdy(P))+vec3(0.,0.,1.e-12));
  vec3 V=normalize(eye-P);
  if(dot(N,V)<0.) N=-N;
  float side=tip ? 0. : 1.-S(.12,.8,abs(N.z));
  float micro=cloud(P.xy*.96+.19*P.z+seed*5.);
  vec2 crackDirection=turn(P.xy,1.0472*floor(6.*seed));
  float striae=cloud(crackDirection*vec2(1.5,.095)+P.z*.6);
  float pol=1.-fuse;
  float rimWidth=max(.03,.105*length(fwidth(P.xy)));
  float wire=min(min(bary.x,bary.y),bary.z);
  float seam=1.-S(0.,.89*fwidth(wire)+.0001,wire);
  float rim=1.-S(0.,.04+fwidth(slopes.x),1.-slopes.x);
  float glare=pathLight(P.xy,t);
  float d=tip ? -6. : symbol(P.xy);
  float lip=fall(d/(.21+rimWidth));
  float bevel=fall(d/(.69+.52*rimWidth));
  if(!tip && d>-1.92 && N.z>.20) {
    vec2 grad=vec2(symbol(P.xy+vec2(.16,0.)),symbol(P.xy+vec2(0.,.16)))-d;
    N=normalize(N+vec3(normalize(grad+1.e-6)*(.47*bevel),0.));
  }
  N=normalize(N+vec3(striae,micro,.1)*(.013*pol+.0017));
  vec3 refl=reflect(-V,N);
  float fre=pow(1.-saturate(abs(dot(N,V))),4.);
  vec3 light=studio(refl,P,t,tip ? .15 : .38);
  float direct=transmission(P,.52);
  vec3 ice=mix(vec3(.23,.54,1.),vec3(.94,.975,1.),seed);
  vec3 gold=mix(ice,vec3(1.,.63,.34),.8*S(.87,.98,seed));
  float wash=fall((age-.22)/.183);
  float flash=fall((age-.405)/.192);
  vec2 warp=(refl.xy*.009+N.xy*.036)*min(size.x,size.y)/size;
  vec3 bounce=textureLod(uBehind,uv+warp*vec2(1.,-1.),1.1+seed*2.).rgb;
  // Small separation at grazing incidence, within the existing facet.
  // Keep the existing reflection in the economy pass.
  if(quality>.88 && tip){
    vec2 split=warp*vec2(1.,-1.);
    vec2 fringe=normalize(split*size+vec2(.0001,0.))*(.34+.82*fre)/size;
    vec3 bands=vec3(textureLod(uBehind,uv+split-fringe,.85+seed).r,
                    bounce.g,textureLod(uBehind,uv+split+fringe,.85+seed).b);
    bounce=mix(bounce,bands,.18+.28*fre);
  }
  vec3 inv=textureLod(uBehind,uv,.2).rgb;
  vec3 spec=light*(.089+fre*.28+.032*bevel)*(.19+.81*direct);
  vec3 rgb;
  // A second, narrow return from the bevel follows the actual reflection.
  float rimLight=fall((dot(refl,vec3(.301,.857,.418))-.962)*64.);
  spec+=mix(ice,gold,seed)*(.012+.09*fre)*direct*rimLight*bevel;
  if(tip) {
    float impulse=wash+.26*glare;
    vec3 transmitted;
    if(layer<1.5) {
      float facet=pow(abs(dot(refl,normalize(vec3(.28,.84,.56)))),6.);
      float veil=fall((slopes.x-.976)/.011);
      transmitted=(.036+.011*micro)*frostColour+.018*bounce+.43*spec;
      transmitted+=gold*(.21*facet+seam*(.013+.21*seed)+veil*.84);
      transmitted+=gold*impulse*seed*.1;
    } else {
      rgb=spec*(.88+.6*impulse)+.57*bounce+.037*gold;
      rgb+=gold*(.085+.54*fre+seam*.18+impulse*(.04+.105*seed+.40*seam))*max(.33,.9+micro*.31);
      rgb+=gold*fall((slopes.x-.91)*14.)*(.51+.84*impulse);
      float atlas=.075+.40*seed*seed+.47*seam+.235*pow(saturate(slopes.x),4.);
      vec3 glint=gold*(.28+impulse)*pow(saturate(abs(dot(refl,vec3(.68,-.42,.589)))),13.);
      transmitted=rgb*atlas*.33+glint+.32*bounce;
    }
    transmitted+=frostColour*impulse*(.21+.25*seed)*fall((slopes.x-.91)*5.);
    rgb=mix(inv,transmitted,k*(.61+.34*seed));
  } else {
    float inclusion=intricacy(P.xy*5.+.16*micro);
    float vein=fall((inclusion-.77)/.058);
    float clarity=S(.06,.79,age);
    vec3 a=gold*(.007+.034*seed+.021*striae+.014*micro+.008*vein+.019*side);
    vec3 internal=mix(bounce*.49,gold*.0026,clarity);
    vec3 body=max(vec3(.0007),a)*(.31+.69*direct);
    body*=1.-.43*clarity;
    float edge=.08*seam+.15*rim+.03*vein;
    rgb=spec*(.91+.4*flash)+internal+body;
    rgb+=gold*(.62+.37*direct)*((.095+flash*.58)*edge+lip*(.18+.63*flash)+bevel*.065);
    rgb+=gold*(.182*wash+.096*flash+.34*glare)*(.7+.51*seed+.26*inclusion);
    float line=fall((P.x*.83+P.y*.55-91.-(t-22.7)*128.)/17.);
    vec3 solid=spec*.090+frostColour*(.00185+.013*line+.034*bevel+.064*lip);
    solid+=.018*light*line;
    float seamWave=fall((P.y+.38*abs(P.x-105.)-229.+76.*(t-20.81))*.079);
    float glintA=S(.977,1.,abs(dot(refl,normalize(vec3(.4,.53,-.76)))));
    rgb+=pol*gold*(.22*glintA+seamWave*.173*(.31+vein*.26+.45*seam+.19*micro));
    float stratum=fall((P.z-.81)*4.71)+.63*fall((P.z-1.41)*8.6);
    float gloss=fall((P.z-6.91)*6.2);
    float markSweep=fall((P.x*.87-P.y*.17+23.-(t-20.75)*121.)/21.);
    vec3 wall=spec*.079+frostColour*(.0037+.015*stratum+.063*gloss+.004*micro+.027*line);
    wall+=.013*frostColour*bevel+.02*flash*gold+.05*markSweep*frostColour;
    rgb=mix(rgb,wall,side*S(.14,.56,age));
    solid=mix(solid,wall*.78,side);
    solid+=frostColour*.009*markSweep;
    rgb=mix(rgb,solid,fuse);
    rgb=mix(inv,rgb,S(0.,.38,k));
  }
  float glint=fall((P.x+.31*P.y-25.-111.*(U-3.26))/15.);
  rgb+=vec3(.36,.72,1.)*glint*S(2.78,3.58,U)*(.044+.83*rgb);
  float coc=abs(lens.x)*lens.y+.00091*(1.-S(19.88,20.71,t));
  colour=vec4(max(rgb,vec3(0.)),min(.032,coc));
}
`;

// Binary search for the start and end of each layer's visible interval.
// A plate persists, the initial stem fades as a group, and all later tips
// disappear individually .94 s after birth. Final visibility is per vertex.
function lowerBound(time,t) {
  let lo=0,hi=time.length;
  while(lo<hi) {
    const mid=(lo+hi)>>>1;
    if(time[mid]<t) lo=mid+1;
    else hi=mid;
  }
  return lo;
}

export async function createCrystal({gl,program,bind}) {
  const response=await fetch(new URL('./facets.bin',import.meta.url));
  if (!response.ok) throw Error('Crystal mesh unavailable ('+response.status+')');
  const {vertices,indices,ranges}=unpack(await response.arrayBuffer());
  const material=program(vertex,fragment,'crystal');
  const cast=program(shadowVertex,'void main() {}','crystal-shadow');
  const vao=gl.createVertexArray();
  const vbo=gl.createBuffer(), ibo=gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  for(let i=0;i<3;i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,i===2?2:4,gl.FLOAT,false,40,i*16);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER,null);

  function render(prog,u) {
    bind(prog);
    gl.bindVertexArray(vao);
    const t=u<2.5 ? u+18.5 : 21+1.69*(1-Math.exp(-(u-2.5)*.64));
    for(let layer=0;layer<4;layer++) {
      if(layer===1 && t>=20.37) continue;
      const {time,start}=ranges[layer];
      const lo=layer<2 || !Number.isFinite(t) ? 0 : lowerBound(time,t-.941);
      const hi=Number.isFinite(t) ? lowerBound(time,t+.001) : time.length;
      const count=start[hi]-start[lo];
      if(count) gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,start[lo]*4);
    }
    gl.bindVertexArray(null);
  }
  return {
    draw(u) {render(material,u);},
    shadow(u) {render(cast,u);},
    dispose() {
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ibo);
      gl.deleteProgram(material);
      gl.deleteProgram(cast);
    }
  };
}
