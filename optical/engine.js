import {header,markFS,postFS} from './shaders.js?v=press2';
import {camera} from './camera.js';
import {createCrystal} from './crystal.js?v=press2';
import {createLiquid} from './liquid.js?v=obs1';
import {createOptics} from './optics.js?v=etch1';
const full='void main(){vec2 a=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(2.*a-1.,0.,1.);}';
export async function build(gl){
 if(!gl || !gl.getExtension("EXT_color_buffer_float")) throw Error('WebGL 2 / HDR');
 const FB=gl.FRAMEBUFFER, T=gl.TEXTURE_2D, RB=gl.RENDERBUFFER;
 let u=0, quality=1,w=16,h=9,eye=camera(0);
 const loc=new Map();
 function program(v,f,label){
  const p=gl.createProgram();
  for (const [kind,src] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
   const a=gl.createShader(kind);
   gl.shaderSource(a,header+'\n'+src); gl.compileShader(a);
   gl.attachShader(p,a);gl.deleteShader(a);
  }
  gl.linkProgram(p);loc.set(p,{label});return p;
 }
 function setup(){
  for(const [p,l] of loc){
   if(!gl.getProgramParameter(p,gl.LINK_STATUS))
     throw Error(l.label+' '+gl.getProgramInfoLog(p)+gl.getAttachedShaders(p).map(x=>gl.getShaderInfoLog(x)).join('\n'));
   gl.useProgram(p);
   ['uScene','uBehind','uShadow','uMark',null,'uMargin'].forEach((s,i)=>{if(s)gl.uniform1i(gl.getUniformLocation(p,s),i)});
   for(const k of ['U','quality','size','uEyeA','uEyeB']) l[k]=gl.getUniformLocation(p,k);
   for(const sh of gl.getAttachedShaders(p)) gl.detachShader(p,sh);
  }
 }
 function bind(p){
  gl.useProgram(p);const l=loc.get(p);
  gl.uniform1f(l.U,u);gl.uniform1f(l.quality,quality);gl.uniform2f(l.size,w,h);
  gl.uniform4f(l.uEyeA,eye[0],eye[1],eye[2],eye[3]);gl.uniform4f(l.uEyeB,eye[4],eye[5],eye[6],eye[7]);
 }
 function quad(p){gl.bindVertexArray(null); bind(p);gl.drawArrays(gl.TRIANGLES,0,3)}
 const notes=fetch(new URL('./margins.bin',import.meta.url)).then(r=>r.arrayBuffer());
 const ctx={gl,program,bind}, growing=createCrystal(ctx);
 const post=program(full,postFS,'print'), mark=program(full,markFS,'plate');
 const liquid=createLiquid(ctx),optics=createOptics(ctx),crystal=await growing;
 setup();
 function unit(n,t){gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(T,t)}
 function texture(n,W,H,format,mips=false){
  const tex=gl.createTexture();unit(n,tex);
  gl.texStorage2D(T,mips?1+Math.floor(Math.log2(Math.max(W,H))):1,format,W,H);
  gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
  gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(T,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(T,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return tex;
 }
 function target(tex,isShadow=false,z=null){
  const f=gl.createFramebuffer();gl.bindFramebuffer(FB,f);
  gl.framebufferTexture2D(FB,isShadow?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,T,tex,0);
  if(z)gl.framebufferRenderbuffer(FB,gl.DEPTH_ATTACHMENT,RB,z);
  if(isShadow){gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)}
  if(gl.checkFramebufferStatus(FB)!==gl.FRAMEBUFFER_COMPLETE)throw Error('HDR framebuffer');
  return f;
 }
 const rows=await notes;
 if(rows.byteLength!==1048576)throw Error('Paper');
 const margin=texture(5,2048,512,gl.R8,true);
 gl.texSubImage2D(T,0,0,0,2048,512,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array(rows));gl.generateMipmap(T);
 const mask=texture(3,1024,1024,gl.R16F),plate=target(mask);
 gl.viewport(0,0,1024,1024);gl.disable(gl.DEPTH_TEST);quad(mark);
 gl.bindFramebuffer(FB,null);gl.deleteFramebuffer(plate);gl.deleteProgram(mark);loc.delete(mark);
 const dim=1536, shadows=texture(2,dim,dim,gl.DEPTH_COMPONENT24);
 gl.texParameteri(T,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(T,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
 const cast=target(shadows,true);gl.clearDepth(1);gl.depthFunc(gl.LESS);
 let scene,behind,z,stage,sw=0,sh=0;
 function release(){
  if(!scene)return;
  gl.deleteFramebuffer(stage);gl.deleteRenderbuffer(z);gl.deleteTexture(scene);gl.deleteTexture(behind);
  scene=behind=z=stage=null;sw=sh=0;
 }
 // Called only when the projection surface has retired. A replay
 // constructs fresh geometry and targets using the same WebGL context.
 function dispose(){
  gl.bindFramebuffer(FB,null);gl.bindVertexArray(null);gl.useProgram(null);
  release();
  crystal.dispose();liquid.dispose();optics.dispose();
  gl.deleteProgram(post);loc.clear();
  gl.deleteFramebuffer(cast);gl.deleteTexture(shadows);
  gl.deleteTexture(mask);gl.deleteTexture(margin);
 }
 function allocate(W,H){
  if(sw===W&&sh===H)return;
  release();sw=W;sh=H;
  scene=texture(0,W,H,gl.RGBA16F,true);
  behind=texture(1,W,H,gl.RGBA16F,true);
  z=gl.createRenderbuffer();gl.bindRenderbuffer(RB,z);gl.renderbufferStorage(RB,gl.DEPTH_COMPONENT24,W,H);
  stage=target(scene,false,z);
 }
 function draw(time,W,H,q=1){
  u=time;w=W;h=H;quality=q;eye=camera(u);
  if(gl.canvas.width!==w||gl.canvas.height!==h){gl.canvas.width=w;gl.canvas.height=h}
  if(u<12.67){
   allocate(w,h);
   gl.enable(gl.DEPTH_TEST); gl.bindFramebuffer(FB,cast);gl.viewport(0,0,dim,dim);
   gl.clear(gl.DEPTH_BUFFER_BIT);crystal.shadow(u);
   gl.bindFramebuffer(FB,stage);gl.viewport(0,0,w,h);
   gl.clearColor(.00025,.00056,.0012,.04);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   liquid.draw(u);
   unit(1,behind);gl.copyTexSubImage2D(T,0,0,0,0,0,w,h);gl.generateMipmap(T);
   crystal.draw(u);
   if(u>2.51)optics.draw(u);
   gl.bindFramebuffer(FB,null);gl.disable(gl.DEPTH_TEST);
   unit(0,scene);gl.generateMipmap(T);
  } else {
   // The print phase never samples uScene. Keep the sampler complete
   // without retaining the two full-size 16-bit plates or their depth.
   release();unit(0,mask);
   gl.bindFramebuffer(FB,null);gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);
  }
  quad(post);
 }
 return {draw,release,dispose};
}
