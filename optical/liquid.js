// The film clock starts at 18.5 s in suspension.metal. At that point the
// large waves have passed and the three central chambers are already closing.
const vertex = `
out vec3 pointOnFilm;
flat out vec3 observer;
out vec2 lens;

void main() {
  float t = 18.5 + U;
  Pose a = cameraMove(t, size);
  float ct = cos(a.pitch), st = sin(a.pitch);

  // At 18.8 s the height reaches zero. The two halves of the remaining
  // plane are trapezoids, with perspective-correct interpolation throughout.
  vec2 q;
  if (U < .3) {
    q = vec2(gl_VertexID % 385, gl_VertexID / 385) / vec2(384.,320.) * 2. - 1.;
  } else {
    q = vec2(float(gl_VertexID % 2) * 2. - 1., float(gl_VertexID / 2) - 1.);
  }
  float y = q.y * (q.y < 0. ? 2.4 + 5.8*st : 1.47);
  y *= 1. + .19*q.y*q.y;
  float x = q.x * 1.54 * (1. - min(0.,y)*st);
  vec2 plane = vec2(x,y) * a.range;
  vec2 pt = a.at + turn(plane,a.pan);
  float z = 0.;
  if (U < .3) {
    z = .146*sin(.86*pt.x + .88*t + .51*sin(pt.y*2.1))
      + .081*cos(pt.y*2.3 + .31*pt.x - .9*t)
      + .067*n2(1.37*pt + t*.144) + .013*n2(3.5*pt - t*.24);
    z *= 1. - S(15.7,18.8,t);
  }
  float d = a.range - plane.y*st - z*ct;
  vec2 proj = turn(vec2(plane.x,plane.y*ct-z*st),a.bank);
  gl_Position = vec4(proj*focal(t)*min(size.x,size.y)*vec2(2.,-2.)/size,
                     d-.055*a.range,d);
  pointOnFilm = vec3(pt,z);
  observer = vec3(a.at + turn(vec2(0.,st*a.range),a.pan),ct*a.range);
  lens = vec2(d/a.range-a.focus,a.fstop);
}
`;

const film = `
in vec3 pointOnFilm;
flat in vec3 observer;
in vec2 lens;
out vec4 filmLight;
uniform highp sampler2D filmSeeds;
const vec3 frostColour = vec3(.51,.78,1.);

// Sample the original integer lattice with hardware bilinear interpolation
// after applying its cubic weights. Fine octaves wrap outside the 2K tile.
float filmNoise(vec2 p) {
  vec2 u = fract(p);
  vec2 uv = (floor(p) + u*u*(3.-2.*u) + 1024.5) / 2048.;
  return textureLod(filmSeeds,uv,0.).r * 2. - 1.;
}
vec2 filmPair(vec2 p) {
  return vec2(filmNoise(p),filmNoise(vec2(11.3-p.y,17.1+p.x)));
}
float vapour(vec2 p) {
  float sum = 0.;
  float weight = 1.;
  for (int i=0; i<5; i++) {
    sum += filmNoise(p)*weight;
    p = turn(p,.74)*2.14 + 4.912;
    weight *= exp2(-.94);
  }
  return sum;
}
float grain(vec2 p) {
  float sum = 0.;
  float weight = 1.;
  for (int i=0; i<5; i++) {
    sum += abs(filmNoise(p)-.1)*weight;
    p = turn(p,.95)*2.172 - 3.51;
    weight *= exp2(-.84);
  }
  return sum;
}
`;

const membrane = `
const vec2 apex = vec2(105.,230.155498);
const vec2 arm = vec2(.8660254,-.5);
const vec2 acrossArm = vec2(.5,.8660254);
const vec3 sunColour = vec3(1.,.59,.264);

// Track the closest three generators and the tint of the nearest one.
// After 18.5 s the largest displacement is < .12, so the next row outside
// this 3x3 neighbourhood is at least 2.13 away, beyond all three neighbours.
void chamber(inout vec4 near3, vec2 p, int x, int y, float t, float j) {
  vec2 g = vec2((float(x)+.5*float(y))*1.732050808, -1.+1.5*float(y));
  vec4 r = rand4(uint(x)*0xba5ad4a1u + uint(y)*0x48a7cd71u + 87625u);
  float f = dot(g,g)<1.2 ? j : .091+.909*j;
  vec2 centreOfCell = g + f*(.65*vec2(sin(.88*t+tau*r.y),cos(.69*t+tau*r.x)) + .53*(r.zw-.5));
  vec2 d = centreOfCell-p;
  float v = dot(d,d);
  near3.w = v < near3.x ? r.z : near3.w;
  near3.z = min(near3.z, max(near3.y,v));
  near3.y = min(near3.y, max(near3.x,v));
  near3.x = min(near3.x, v);
}
vec4 partitions(vec2 p, float t, float j) {
  vec4 best = vec4(40000.,40000.,40000.,0.);
  // In the initial close-up all three nearest cells meet at the origin.
  if (dot(p,p)<.35*.35) {
    chamber(best,p, 0,0,t,j);
    chamber(best,p,-1,1,t,j);
    chamber(best,p, 0,1,t,j);
  } else {
    int row = int(round((p.y+1.)/1.5));
    for (int i=-1; i<=1; i++) {
      int y = row+i;
      int x = int(round(p.x/1.732050808-.5*float(y)));
      chamber(best,p,x-1,y,t,j);
      chamber(best,p,x,  y,t,j);
      chamber(best,p,x+1,y,t,j);
    }
  }
  vec3 d = sqrt(best.xyz);
  return vec4(d.x,(d.yz-d.x)*.578,best.w);
}
vec3 lightbox(vec3 ray, float t, float wr) {
  vec3 axis = normalize(vec3(.45+.58*sin(t*.59),-.67,.32));
  float side = dot(ray,axis);
  float across = dot(ray,normalize(vec3(-.33,-.4,.94)));
  float m = dot(ray,normalize(vec3(-.59,.37,.51)));
  float pane = .19*fall((side+.16)*4.)+.6*fall((side-.15)*18.)+4.3*fall((side-.18)*72.);
  float key = .12*fall((across-.75)*9.)+1.7*fall((across-.87)*41.);
  float warm = (.095*fall((m-.54)*5.)+1.14*fall((m-.7)*33.))*(.32+.68*wr);
  return vec3(.55,.77,1.)*pane+vec3(.95,.97,1.)*key+vec3(1.,.53,.275)*warm;
}
vec3 liquid(float t) {
  vec2 p = pointOnFilm.xy;
  float move = 1.-S(14.45,18.67,t);
  vec2 drift = vec2(.166*t,-.083*t);
  vec2 f = p;
  if (t<18.67) {
    vec2 a = p + move*vec2(.112*cos(p.y*1.83+t),.16*sin(1.26*p.x+.36*t));
    f = a;
    float scales = move*.158;
    for (int z=0; z<5; z++) {
      float v = exp2(float(z)*1.15);
      vec2 dd = filmPair((f+.23*a)*v*.81+drift+float(z)*6.794);
      f += scales*dd/v;
      scales *= .78;
    }
  }
  vec4 dat = partitions(f,t,move*.52*.18);
  float b = dat.y-.25*.068*sq(max(0.,1.-(dat.z-dat.y)/.068));
  float fil = sqrt(sq(max(b,0.))+.000032) + .0014*filmNoise(f*43.+drift);
  vec2 q = p+drift+vec2(.008*t,.2)+.015*filmPair(6.4*f+t*.14)+.34*(f-.16*t);
  vec2 filaments = turn(f,-.24);
  vec2 rib = vec2(fil*2.4+.14*filaments.y,filaments.x*.15)+.01*drift;
  float fiber = vapour(36.*rib+.38*filmPair(q*9.31));
  float fine = vapour(29.*f+drift*2.);
  float frost = vapour(q*6.2+2.*f);
  float tiny = grain(q*30.+2.2*frost);
  float body = vapour(.97*f+2.5*drift);
  float e = max(0.,fil-.007);
  float shoulder = exp(-e/(.068*.59)), foot = exp(-e/(.068*1.82));
  float line = exp(-fil/.0066);
  float und = (.35*body+.036*frost+.0012*tiny)*move+.0019*fine+.0012*fiber;
  float bent = vapour(3.3*q+f*.2);
  float relief = .11*und+.053*(1.-shoulder)+.038*(1.-foot)-.041*sq(dat.x*.66)+.006*line+.0008*bent;

  // The film's Y axis points down, opposite to gl_FragCoord.y.
  vec3 u = pointOnFilm+vec3(0.,0.,relief);
  vec3 norm = normalize(cross(dFdx(u),-dFdy(u))+vec3(0.,0.,1.e-15));
  vec3 eye = normalize(observer-pointOnFilm);
  float fr = pow(1.-saturate(abs(dot(eye,norm))),3.73);
  vec3 ref = reflect(-eye,norm);
  float core = exp(-fil*fil/.000089);
  float meeting = fall(dat.z/.119);
  float warm = S(.26,.96,-.18+dat.w*.65+body*.48+.17*sin(p.x+t*.59));
  vec3 cold = mix(vec3(.026,.157,.38),vec3(.56,.79,.99),saturate(.31+.25*frost+.22*body));
  vec3 glass = mix(cold,vec3(1.,.526,.234),warm);
  vec3 pearl = mix(vec3(.62,.84,1.),vec3(1.,.79,.51),warm);
  vec3 spec = mix(lightbox(ref,t,warm),vec3(.02,.04,.067),.8);
  spec *= vec3(.78,.94,1.12)*mix(.64,1.,S(.004,.068,dat.z));

  vec2 h = q+norm.xy*.034;
  float textureNoise = vapour(h*13.34+.44*body+frost*.28);
  float etch = grain(vec2(fil*48.,f.x*2.4)+.95*frost+.16*textureNoise);
  float inter = .5+.5*sin(fil*146.+frost*2.11+textureNoise*1.8-1.45*t);
  float caustic = fall((etch-.71)*12.);
  float mineral = pow(saturate(.29+.57*textureNoise+.21*tiny),5.);
  float smoke = .18+.5*sq(saturate(.46+body*.49+.33*frost))+.52*abs(sin(.74*t+p.x*1.7-p.y*.28));
  vec3 col = vec3(.00042,.00125,.00216);
  col += glass*(.012+.0054*dat.w+.058*foot+.091*shoulder+.057*fr)*smoke*max(.11,.83+.41*textureNoise+.28*frost);
  col += spec*(.026+.19*shoulder+.09*foot+.35*fr+.49*meeting)*smoke;
  col += pearl*(.004+.26*shoulder+.041*foot)*(.55*inter+.6*caustic+.17*etch)*.46*smoke;
  col += glass*(.23*mineral*(.17+.84*foot)+.033*caustic*foot)*max(.1,smoke+.46*frost);
  col += pearl*(core*.084+line*.33+.28*meeting)*max(.2,.68+.24*body+.51*frost);
  float echo = fall((fil-.068*.38-.007*frost)/.003);
  col += pearl*echo*smoke*(.105+.17*caustic);
  float silver = fall((fil-.014-.0016*fine-.0027*fiber)/.0022);
  float flow = exp(-fil/.12);
  float strands = pow(saturate(.42+.42*fiber+.22*fine),5.)*flow;
  col *= .77;
  col += pearl*(.12*silver+.39*strands*.48)*smoke;
  col += vec3(.15,.59,.95)*flow*.044*(.56+.3*fine);
  col *= mix(vec3(.71,.93,1.14),vec3(1.13,.94,.68),warm);

  // Internal scattered light follows the two growing crystal arms.
  float seams = fall((fil-.024+.004*fine+.0045*fiber)/.011);
  float mote = filmNoise(765.*f+drift)+.43*filmNoise(1720.*f-drift*.23);
  float highBand = vapour(136.*f+drift*.33);
  vec2 dir = vec2(fil+.004*fine+.001*highBand,length(f));
  float threadsFine = vapour(dir*vec2(294.,13.)+.016*drift+fine*.22);
  float wisps = fall(threadsFine*9.);
  float fringe = fall((fil-.035+.0065*fine+.0012*highBand)/.0023);
  float lattice = grain(f*142.+frost+fine*.36);
  float specks = pow(saturate(.405+.48*mote+.126*fine),18.);
  float ribbonLight = .58+.21*fine+.25*fiber+.17*textureNoise+.127*lattice;
  vec3 threads = (seams*.26+strands*1.27+.31*line+.12*foot+.3*core)*ribbonLight*pearl;
  threads += vec3(.33,.62,.93)*(.048*foot+.53*exp(-fil/.046)*(.21+.38*lattice+.21*textureNoise));
  threads *= .78+.47*fine+.37*textureNoise;
  threads += pearl*(.06+.38*specks)*meeting;
  threads += pearl*specks*(.022+.68*flow)*lattice;
  threads += vec3(.54,.76,1.)*(fringe*.16+flow*wisps*.2+flow*.09*threadsFine)*(.73+.36*highBand+.43*fine);
  return col*.16+threads*.64;
}
`;

const backlight = `
vec3 advancingLight(vec2 q, float t, float tShadow, float underIce, float etch) {
  vec3 col = liquid(t);
  vec2 rel = q-junction;
  vec2 below = q-apex;
  vec2 ep = vec2(abs(below.x),below.y);
  float r = length(below);
  float u = dot(ep,arm), v = dot(ep,acrossArm);
  float dt = t-18.03;
  float shaft = fall(rel.x/2.48)*fall((rel.y-24.84*dt)/6.21);
  float across = fall(v/3.24)*fall((u-84.74*(dt-1.3))/12.6)*S(19.22,19.41,t)
    *(1.-S(54.,97.,u+51.*S(105.,111.,q.x)));
  float hit = shaft*(1.-S(19.30,19.48,t))+across;
  float core = fall(length(rel)*.23)*fall((t-18.10)/.28);
  float split = fall(r*.12)*fall((t-19.37)/.2);
  float halo = fall(v/5.8)*S(19.2,19.9,t)*(1.-S(19.35,21.5,t));
  float contact = fall(rel.x/4.7)*S(-3.,3.,rel.y)*(1.-S(31.,46.,rel.y));
  float trail = S(18.,18.25,t-rel.y/24.8)*contact;
  float tips = S(19.3,19.53,t-u/84.74)*exp(-abs(v)/6.);
  col *= .48-.31*S(18.,20.62,t);
  float microcrack = vapour(q*.52+rel*.07+.8*filmPair(q*.11));
  float iceline = abs(rel.x+.8*sin(rel.y*.28)+.15*microcrack);
  float led = (1.-S(19.30,19.48,t))*fall((rel.y-24.84*dt)*.17)
    *(.55*fall(iceline/.09)+.18*fall(iceline/.71));
  col += mix(frostColour,sunColour,.16)*led;
  col *= 1.-.54*trail;
  col *= 1.-.92*S(19.32,19.83,t)*S(0.,7.,below.y)*fall(below.x/(9.6+.083*max(0.,below.y)))
    *(1.-S(21.68,23.1,t));
  vec3 blueLight = vec3(.24,.66,1.);
  col += blueLight*(.019*trail+.066*tips)*(1.-S(19.7,21.63,t));
  if (t<20.18) {
    col += mix(blueLight,sunColour,.45)*(.009*trail+.052*tips)
      *(.85+.35*vapour(q*.95))*(1.-S(19.4,20.18,t));
  }
  col += frostColour*fall((t-19.39)/.36)*fall(r/12.)*.039;
  col += frostColour*(.21*core+.084*hit+.124*split+.024*halo);
  col += sunColour*(.044*split+.010*halo);

  float tip = length(below*vec2(1.16,.76));
  float front = 21.35+1.27*log(1.+tip*.009)+.22*underIce+.086*etch;
  float opened = t-front;
  float scatter = S(-1.15,1.82,opened);
  float grow = S(19.48,21.39,t)*exp(-r/150.);
  float diffuse = fall(opened/.53);
  vec3 light = mix(vec3(.235,.5,.83),vec3(.69,.85,1.),S(21.65,24.6,t));
  light = mix(light,vec3(.9,.655,.415),S(.37,1.24,underIce)*.21);
  col += light*(.026*grow+.58*scatter*scatter+.086*diffuse*(.81+.36*etch))
    *(.97+.24*underIce+.038*etch);
  float sea = S(18.81,19.64,t)*(1.-S(21.49,23.46,t));
  float press = 21.*(t-19.08);
  float fold = fall((tip-press*1.82+underIce*3.)/8.);
  float both = exp(-abs(v+.33*microcrack)/1.32);
  col += frostColour*(.096*both*tips+.059*fold*sea)*max(.1,.55+.51*microcrack+.37*underIce)
    *(1.-S(21.2,22.49,t));
  return col*mix(.27,1.,tShadow);
}
`;

const pool = `
void main() {
  float t = U+18.5;
  vec2 q = pointOnFilm.xy/unitScale+junction;
  float tShadow = transmission(vec3(q,0.),2.2);
  float underIce = vapour(q*.076+vec2(1.3,-.7))*.55+vapour(q*.18)*.27;
  float etch = grain(q*.271+underIce*.87);
  vec2 obj = q-centre;
  float h = length(obj);
  vec3 col = (.003+(.006+.009*tShadow)*fall(h/129.)+.023*fall((h-147.)/6.3))*vec3(.35,.68,1.);
  col *= max(.27,.88+.41*underIce+.18*etch);
  col += vec3(.9,.48,.26)*.006*fall((obj.x+.27*obj.y-98.)/23.);
  col += .008*frostColour*max(0.,.6+underIce)*fall((h-286.)/218.);
#ifdef ADVANCING
  col = mix(advancingLight(q,t,tShadow,underIce,etch),col,S(21.,21.87,t));
#endif
  float coc = abs(lens.x)*lens.y+.00118+.004*S(18.72,20.8,t)*(1.-S(22.,24.5,t));
  filmLight = vec4(max(vec3(0.),col),min(.049,coc));
}
`;

// Cache the same seed hash as n2. One R8 tile replaces four integer hashes
// per octave without storing frames, colours, surface geometry or lighting.
function makeSeeds(gl) {
  const pixels = new Uint8Array(2048*2048);
  let index = 0;
  for (let y=-1024; y<1024; y++) {
    const base = Math.imul(y,0xe598a639);
    for (let x=-1024; x<1024; x++) {
      let a = Math.imul(x,0x707afb09)+base;
      a = Math.imul(a ^ (a >>> 16),0x7feb352d);
      a = Math.imul(a ^ (a >>> 15),0x846ca68b);
      pixels[index++] = (a ^ (a >>> 16)) >>> 24;
    }
  }
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE6);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,2048,2048,0,gl.RED,gl.UNSIGNED_BYTE,pixels);
  gl.activeTexture(gl.TEXTURE0);
  return texture;
}

export function createLiquid({gl,program,bind}) {
  const early = program(vertex,film+membrane+backlight+'\n#define ADVANCING\n'+pool,'liquid');
  const late = program(vertex,film+pool,'pool');
  const samplers = [early,late].map(p => gl.getUniformLocation(p,'filmSeeds'));
  const seeds = makeSeeds(gl);
  const vao = gl.createVertexArray();
  const indexBuffer = gl.createBuffer();
  const indexCount = 384*320*6;
  const indices = new Uint32Array(indexCount);
  let cursor = 0;
  for (let y=0; y<320; y++) {
    for (let x=0; x<384; x++) {
      const i = 385*y+x;
      indices[cursor++] = i;
      indices[cursor++] = i+1;
      indices[cursor++] = i+385;
      indices[cursor++] = i+1;
      indices[cursor++] = i+386;
      indices[cursor++] = i+385;
    }
  }
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return {
    draw(u) {
      // The pool completely replaces the film at t=21.87 in the original mix.
      const settled = u>=3.37;
      bind(settled ? late : early);
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D,seeds);
      gl.uniform1i(samplers[settled ? 1 : 0],6);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindVertexArray(vao);
      if (Math.fround(u)<Math.fround(.3)) {
        gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_INT,0);
      } else {
        gl.drawArrays(gl.TRIANGLE_STRIP,0,6);
      }
      gl.bindVertexArray(null);
    },
    dispose() {
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(indexBuffer);
      gl.deleteTexture(seeds);
      gl.deleteProgram(early);
      gl.deleteProgram(late);
    }
  };
}
