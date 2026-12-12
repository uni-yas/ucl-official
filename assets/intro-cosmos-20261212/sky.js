import * as THREE from 'three';

// The sky is an imagined exposure, not a map of the night sky. Deep light and
// obscuring matter have been integrated along each line of sight by volume.cpp.
// Only the stellar catalogue, lens and camera need to move at frame rate.
const clamp = x => Math.min(1, Math.max(0, x));
function ease(a,b,x){ const t=clamp((x-a)/(b-a));return t*t*(3-2*t); }
function sequence(){
  let x=0x75434c33;
  return ()=>{ x^=x<<13; x^=x>>>17; x^=x<<5; return (x>>>0)/4294967296; };
}
const planeVertex=`
 varying vec2 st;
 void main(){st=position.xy;gl_Position=vec4(st,.998,1.);}
`;
const skyFragment=`
 uniform sampler2D plate;
 uniform vec2 fit;
 uniform float portrait;
 uniform float skyStrength;
 uniform vec3 travel;
 varying vec2 st;
 void main(){
   vec2 uv=mix(st,st.yx,portrait)*fit;
   uv=(uv*(1.-travel.z/98.)+travel.xy/98.)/2.08;
   vec3 exposure=texture2D(plate,.5+uv*vec2(1.,1.5)).rgb;
   vec3 light=max(exposure-vec3(.046,.058,.097),vec3(0.));
   float neutral=dot(light,vec3(.24,.62,.14));
   vec3 tint=mix(vec3(.61,.9,1.24),vec3(1.18,.88,.88),smoothstep(-.18,.28,uv.x));
   vec3 black=vec3(.008,.017,.047);
   vec3 stars=black+max(vec3(0.),mix(vec3(neutral),light,1.36))*tint;
   float falloff=1.-.30*dot(st,st)*.50;
   vec3 col=stars*falloff;
   gl_FragColor=vec4(col,.965*skyStrength);
 }
`;
const starVertex=`
 attribute vec3 spectrum;
 attribute vec2 photometry;
 uniform vec3 travel;
 uniform vec2 fit;
 uniform float portrait;
 uniform float exposure;
 uniform float pixel;
 uniform float seconds;
 uniform float magnification;
 varying vec3 colour;
 varying float brightness, diameter, spread, spike;
 void main(){
   float distanceToStar=position.z;
   vec2 sky=(position.xy*distanceToStar-travel.xy)/(distanceToStar-travel.z);
   vec2 coord=sky/fit;
   coord=mix(coord,coord.yx,portrait);
   // Translate from tangent-plane coordinates to 3D eye space at the
   // star's actual depth. Point diameter is the lens PSF, not world radius.
   float depth=distanceToStar-travel.z;
   vec3 eye=vec3(coord*depth/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-depth);
   gl_Position=projectionMatrix*vec4(eye,1.);
   float f=photometry.x;
   float phase=photometry.y;
   float bright=smoothstep(.80,1.78,f);
   float intense=smoothstep(1.78,3.7,f);
   float scint=1.+(.045+.045*bright)*sin(1.84*seconds+phase*52.);
   float edge=1.-.22*dot(coord,coord);
   float near=1./depth;
   float lens=pixel*magnification;
   spread=mix(.42,.78,smoothstep(.16,1.46,f))+.49*intense;
   float footprint=max(1.,1./lens);
   spread=sqrt(spread*spread+.084*footprint*footprint);
   spike=intense;
   float size=f<.55?5.:f<1.1?11.:f<1.8?25.:37.+intense*65.;
   gl_PointSize=ceil(size*lens);
   diameter=gl_PointSize/lens;
   colour=spectrum;
   brightness=f*exposure*scint*edge*(1.+.68*near)*min(1.,lens*1.31);
 }
`;
const starFragment=`
 varying vec3 colour;
 varying float brightness, diameter, spread, spike;
 void main(){
    vec2 p=(gl_PointCoord-.5)*diameter;
    float r=length(p);
    float l=r/spread;
    float core=exp(-.46*l*l);
    // Turbulent, extended PSF wings with a broader veiling glare.
    float shoulder=.154*pow(1.+.086*l*l,-1.49);
    float glare=.035*exp(-l*.223)+.012*exp(-l*.105);
    float ray=0.;
    if(spike>.01){
      vec2 q=abs(mat2(.9877,-.1564,.1564,.9877)*p);
      float crossline=exp(-min(q.x,q.y)/(.27+.008*r));
      ray=spike*.265*crossline*exp(-l*.081);
    }
    float taper=1.-smoothstep(.32,.50,r/diameter);
    vec3 c=mix(colour,vec3(1.),.45*min(1.,brightness)*core);
    gl_FragColor=vec4(c*(core+shoulder+glare+ray)*taper*brightness,1.);
 }
`;

export async function createNightSky(scene,renderer) {
  const plate=await new THREE.TextureLoader().loadAsync(new URL('./interstellar.jpg',import.meta.url).href);
  // The authored data is in display intensity; no additional colour transform.
  plate.colorSpace=THREE.NoColorSpace;
  const uniforms={
    plate:{value:plate},fit:{value:new THREE.Vector2(1,1)},portrait:{value:0},
    travel:{value:new THREE.Vector3()},pixel:{value:renderer.getPixelRatio()},
    seconds:{value:0},skyStrength:{value:1},exposure:{value:1},magnification:{value:1}
  };
  const shader={uniforms,transparent:true,toneMapped:false,depthTest:false,depthWrite:false};
  const sky=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    ...shader,vertexShader:planeVertex,fragmentShader:skyFragment
  }));
  sky.frustumCulled=false;sky.renderOrder=-999;
  const rand=sequence(), positions=[], spect=[], flux=[];
  function star(x,y,z,f,t){
    positions.push(x,y,z);
    const rgb=t<.38?[.62+.24*t,.81+.25*t,1]:t>.78?[1,.82-.30*(t-.78),.73-.83*(t-.78)]:[.89,.95,1.];
    spect.push(...rgb);flux.push(f,rand());
  }
  // Distant stars are numerous. Large flares are limited to a few field stars.
  // Stable catalogue across portrait, landscape, jumps in the time line and replay.
  for(let i=0;i<11800;i++){
    const x=rand()*2.18-1.09;
    const halo=i<6960;
    const y=halo?1.5*(rand()-.5):.495*x+(rand()+rand()+rand()-1.5)*(.12+rand()*.29);
    const depth=7.8+Math.pow(rand(),.74)*86;
    const mag=Math.pow(rand(),8);
    star(x,y,depth,(.093+.80*mag)*(halo?1.:.77),rand());
  }
  for(let i=0;i<142;i++){
    star(rand()*2.08-1.04,1.45*(rand()-.5),5.5+32*rand(),.82+Math.pow(rand(),2.35)*1.32,rand());
  }
  for(const s of [
    [-.687,-.118,7.3,3.87,.09],[.434,.307,12.6,3.23,.92],[.146,-.185,9.5,2.7,.44],
    [-.283,.087,11.1,2.67,.28],[.746,-.28,7.4,2.26,.33],[-.127,-.31,9.,2.43,.89],
    [.89,.391,15.,2.67,.29],[-.411,-.315,14.,2.93,.03],[-.886,.344,8.8,2.35,.95]
  ])star(...s);
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geom.setAttribute('spectrum',new THREE.Float32BufferAttribute(spect,3));
  geom.setAttribute('photometry',new THREE.Float32BufferAttribute(flux,2));
  const stars=new THREE.Points(geom,new THREE.ShaderMaterial({...shader,
    blending:THREE.AdditiveBlending,vertexShader:starVertex,fragmentShader:starFragment
  }));
  stars.frustumCulled=false;stars.renderOrder=-998;
  scene.add(sky,stars);
  function update(clock,home,w,h){
    sky.visible=stars.visible=home&&clock<4.17;
    if(!sky.visible)return;
    const upright=h>w;
    const long=Math.max(w,h),short=Math.min(w,h),span=Math.max(long,1.5*short);
    uniforms.fit.value.set(long/span,short/span);
    uniforms.portrait.value=upright?1:0;
    uniforms.magnification.value=Math.min(1.32,Math.max(.68,short/740));
    uniforms.seconds.value=clock;
    const glide=clock-.76*Math.max(0,clock-1.65)+.34*ease(1.59,1.92,clock);
    uniforms.travel.value.set(glide*.125,.066*glide,.61*glide);
    uniforms.skyStrength.value=1.-.44*ease(.88,2.12,clock)-.56*ease(2.38,4.16,clock);
    uniforms.exposure.value=1.-.61*ease(.77,2.14,clock)-.39*ease(2.26,3.66,clock);
  }
  function dispose(){
    for(const m of [stars,sky]){scene.remove(m);m.geometry.dispose();m.material.dispose()}
    plate.dispose();
  }
  return {update,dispose};
}
