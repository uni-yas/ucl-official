(()=>{
'use strict';
const $=s=>document.querySelector(s);
// One transport for the short prologue and the rendered optical sequence.
// No decoder runs under the PC optics. Pause, seek and the existing site
// controls all use the same 33-second timebase.
function desktopProjector(video) {
 const first=18.5,last=33;
 const layer=document.createElement('div');
 layer.id='optical-plane';
 layer.innerHTML='<canvas aria-hidden="true"></canvas><div class="phase-label">CRYSTALLIZATION</div><img class="name-plate" alt="" src="/wordmark.svg">';
 video.after(layer);
 const canvas=layer.querySelector('canvas'), phase=layer.querySelector('.phase-label'), name=layer.querySelector('img');
 const events=new EventTarget();
 const signal=type=>events.dispatchEvent(new Event(type));
 const smooth=(a,b,x)=>{let v=Math.min(1,Math.max(0,(x-a)/(b-a)));return v*v*(3-2*v)};
 let enabled=false, live=false, running=false, clock=0, started=0, source='', serial=0;
 let loading=null,engine=null,gl,failed=false,prepared=false,nativeReady=false;
 let coolUntil=0,idle=0;
 let lastDraw=-1,deadline=0,level=1,intervals=[],entering=false;
 // The timing strip is local and appears only with ?stats. It counts
 // submitted frames, not the panel's actual vsync presentations.
 const meter=new URLSearchParams(location.search).has('stats')?document.createElement('output'):null;
 let stamps=[],resolutions=[],frozen='';
 if(meter){
  meter.id='optical-stats';
  meter.style.cssText='position:fixed;bottom:64px;left:10px;z-index:1000;color:#fff;background:#081526d9;padding:.6em;pointer-events:none;font:12px monospace';
  document.body.append(meter);
 }
 function trace(t,w,h){
  stamps.push(t);
  const label=w+'×'+h;
  if(label!==resolutions.at(-1))resolutions.push(label);
  if(stamps.length%30===0)meter.textContent='WebGL  '+resolutions.slice(-3).join(' → ');
 }
 function finish(){
  if(stamps.length<2)return;
  const deltas=stamps.slice(1).map((t,i)=>t-stamps[i]).sort((a,b)=>a-b);
  const seconds=(stamps.at(-1)-stamps[0])/1000;
  meter.textContent=seconds.toFixed(2)+'s · '+(deltas.length/seconds).toFixed(1)+' fps · p95 '+deltas[Math.floor(.95*deltas.length)].toFixed(1)+' ms · max '+deltas.at(-1).toFixed(1)+' ms · '+resolutions.join(' → ');
  stamps=[];resolutions=[];
 }
 function onScreen(){return !document.hidden&&!landed&&!hold}
 function now(){return live&&running&&prepared?Math.min(last,clock+(performance.now()-started)*.001):clock}
 function resetPacing(){lastDraw=-1;deadline=0;intervals.length=0}
 // Full HDR render targets are scratch space. The canvas keeps the last
 // composited image. Brief pauses and reversals can reuse the targets.
 function idleBuffers(){
  clearTimeout(idle);
  if(!engine)return;
  if(!onScreen()){engine.release();return}
  idle=setTimeout(()=>{if(!live||!running)engine?.release()},900);
 }
 function retireGPU(){
  clearTimeout(idle);
  if(!engine)return;
  engine.dispose();
  loading=engine=null;prepared=false;
 }
 function draw(at,force=false){
  if(!live||!prepared||!onScreen()||W<1||H<1)return;
  const tick=performance.now();
  if(!force&&running&&tick<deadline-1.4)return;
  if(!force&&running&&lastDraw>0){
   intervals.push(tick-lastDraw);
   // Back off early on a sustained slow run. Demand the usual full
   // window for a promotion, with hysteresis after a costly resolution.
   const slow=intervals.length===12&&level>0&&intervals.filter(ms=>ms>=29).length>=8;
   if(slow||intervals.length===42){
    const q=intervals.sort((a,b)=>a-b);
    if((slow||q[27]>24)&&level>0){level--;coolUntil=tick+2100}
    else if(q[37]<19.6&&level<3&&tick>=coolUntil)level++;
    intervals.length=0;
   }
  }
  lastDraw=tick;
  deadline=(deadline&&tick-deadline<14?deadline:tick)+1000/60;
  const t=at-first;
  const still=!running&&!drag;
  // Resolve a stopped exposure at panel resolution only on displays that
  // have sustained the top tier. Never raise the two HDR targets while moving.
  const fineStill=still&&level===3&&W*H*devicePixelRatio*devicePixelRatio>3686400;
  const maxArea=still?(t<12.67&&!fineStill?3686400:8294400):drag?1440000:[518400,1440000,2073600,3686400][level];
  const dpr=still&&query.get('quality')==='4k'?Math.min(3840/W,2560/H):
    Math.min(Math.max(devicePixelRatio,fineStill?1:still?2:1.4),Math.sqrt(maxArea/(W*H)),4096/W,2304/H);
  const w=Math.round(W*dpr), h=Math.round(H*dpr);
  // Seeking triggers input, seeked and paint in the same turn. Submit
  // the same paused exposure only once, then resolve at full size on lift.
  const key=!running?[at,w,h,still].join('/'):'';
  if(key&&key===frozen&&!layer.hidden)return;
  frozen=key;
  try{engine.draw(t,w,h,still?1.16:[.61,.89,1,1.16][level])}catch(e){fallback(e);return}
  if(still)idleBuffers();
  if(meter&&running)trace(tick,w,h);
  // The full-bleed 16:9 prologue is cropped on wide viewports. Carry
  // that framing into the first live frame, easing out with the lens.
  if(t<1.5&&W/H>16/9)canvas.style.transform='scale('+(1+(W*9/(16*H)-1)*(1-smooth(0,1.5,t)))+')';
  else if(canvas.style.transform)canvas.style.transform='';
  if(t<3.23 || !phase.hidden){
   const a=smooth(.06,.93,t)*(1-smooth(2.14,3.18,t));
   phase.hidden=t>=3.2;phase.style.opacity=a;
   phase.style.filter=a===1?'none':'blur('+((1-a)*.6).toFixed(2)+'cqmin)';
   phase.style.letterSpacing=(.081-.034*(1-smooth(.08,1.31,t))+.045*smooth(1.99,3.18,t))+'em';
   phase.style.clipPath=t>=.77?'none':'inset(-35% '+(50-52*smooth(.01,.77,t))+'%)';
  }
  name.style.opacity=smooth(9.48,10.12,t)*(1-smooth(10.87,11.38,t));
  layer.hidden=false;
  video.style.visibility='hidden';
 }
 function fallback(reason){
  if(failed)return;
  console.warn('Optics unavailable',String(reason));
  const pos=live?now():video.currentTime;
  failed=true;toolMotion.clear();live=false;enabled=false;prepared=false;
  layer.hidden=true;video.style.visibility='';
  retireGPU();
  if(landed){active='';nativeReady=false;return}
  offset=pos;video.src=source;nativeReady=true;video.load();
 }
 function prepareGPU(){
  if(loading)return loading;
  loading=(async()=>{
   if(!gl){
    gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'high-performance'});
    if(!gl)throw Error('WebGL2');
    canvas.addEventListener('webglcontextlost',()=>fallback('GPU context lost'),{once:true});
   }
   const mod=await import('/optical/engine.js?v=etch1');
   if(landed||failed){loading=null;return}
   engine=await mod.build(gl);
   if(landed||failed){retireGPU();return}
   if(!onScreen()){prepared=true;return}
   if(clock<21.88)engine.draw(.02,288,162,.7);
   engine.draw(5.82,288,162,.7);
   const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
   const until=performance.now()+1800;
   if(fence){
    while(!document.hidden&&performance.now()<until&&gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
     await new Promise(requestAnimationFrame);
    gl.deleteSync(fence);
   }
   if(landed||failed){retireGPU();return}
   prepared=true;
   if(!onScreen())engine.release();
  })().catch(fallback);
  return loading;
 }
 function activate(t){
  const ticket=++serial, was=live;
  live=true;clock=Math.min(t,last);started=performance.now();resetPacing();
  if(!was)video.pause();
  const show=()=>{
   if(!live||ticket!==serial||!prepared||landed)return;
   if(!was||entering){started=performance.now();if(meter){stamps=[];resolutions=[]}}
   entering=false;
   draw(clock,true);
   if(!live)return;
   signal('seeked');
   if(running&&onScreen())signal('playing');
  };
  if(prepared)show();
  else{entering=true;signal('waiting');prepareGPU().then(show)}
 }
 function swapToNative(t){
  if(live)idleBuffers();
  ++serial;live=false;entering=false;layer.hidden=true;video.style.visibility='';
  if(!nativeReady){
   nativeReady=true;offset=t;video.src=enabled?source.replace('/sequence/','/prologue/'):source;
   video.load();return;
  }
  video.currentTime=t;
  if(running&&onScreen())video.play().catch(()=>{});
 }
 layer.hidden=true;
 const reel={
  get src(){return source},set src(s){source=s},
  get style(){return video.style},
  get usesGPU(){return enabled},
  get rendered(){return live&&prepared},
  get readyState(){return live?prepared?4:1:video.readyState},
  get paused(){return live?!running:video.paused},
  get ended(){return live?now()>=last:!enabled&&video.ended},
  get seeking(){return live?!prepared:video.seeking},
  get currentTime(){return live?now():video.currentTime},
  set currentTime(t){if(enabled&&t>=first)activate(t);else swapToNative(t)},
  addEventListener:(...args)=>events.addEventListener(...args),
  setAttribute:(...args)=>video.setAttribute(...args),
  load(){
   enabled=!failed&&!tall&&W>=960&&H>=500;nativeReady=false;
   running=false;live=false;layer.hidden=true;video.style.visibility='';
   if(enabled&&offset>=first){queueMicrotask(()=>signal('loadedmetadata'));return}
   swapToNative(offset);
  },
  play(){
   if(!live){running=true;return video.play()}
   if(!running){started=performance.now();running=true;resetPacing()}
   if(prepared)signal('playing');
   return Promise.resolve();
  },
  pause(){
   if(live){
    if(!running)return;
    clock=now();running=false;
    if(onScreen())draw(clock,true);
    else idleBuffers();
    signal('pause');
   }else{running=false;video.pause()}
  },
  paint(t){
   if(enabled&&!live&&t>14.5&&!loading&&onScreen())prepareGPU();
   if(live&&prepared&&t<last)draw(t,!running);
  },
  release(){
   if(engine)engine.release();
   if(meter)finish();
   // Retire the entire optical surface after a skip has faded.
   const retire=()=>{
     if(!landed)return;
     // An in-flight warm-up owns its engine until the GPU fence settles.
     if(prepared)retireGPU();
     layer.hidden=true;canvas.width=canvas.height=1;frozen='';
     if(portable()&&video.hasAttribute('src')){
       active='';nativeReady=false;video.removeAttribute('src');video.load();
     }
   };
   if(skipAnimation?.playState==='running')skipAnimation.finished.then(retire,()=>{});
   else retire();
  }
 };
 for(const kind of ['waiting','playing','loadedmetadata','loadeddata','seeked','pause','error','ended']){
   video.addEventListener(kind,()=>{
    if(live)return;
    if(enabled&&video.ended&&(kind==='ended'||kind==='pause')){
     running=intendPlay;activate(first);return;
    }
    signal(kind);
   });
 }
 // A still opened in a background tab may never have received its
 // first exposure. Resolve it exactly once when its tab becomes visible.
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){if(!running)idleBuffers()}
   else if(live&&!running&&!intendPlay&&prepared&&onScreen())draw(clock,true);
 });
 return reel;
}

const story=$('#story'), origin=$('#origin'), movie=desktopProjector($('#film video')), film=$('#film');
const next=$('#onward'), again=$('#reprise');
const reel=$('#seek'), control=$('#toggle'), light=$('meta[name=theme-color]');
const query=new URLSearchParams(location.search);
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const phone=query.get('view')==='portrait';
const connection=navigator.connection;
// Chrome's estimate is often below 6 Mbps on a perfectly good desktop.
// Choose a stream once per visit, never reload it on a resize.
function useLightStream(width,height,net,memory,local=false){
 if(query.has('lite')||net?.saveData)return true;
 if(query.has('hq'))return false;
 const desktop=!phone&&width>=1024&&width>=.93*height;
 // Internet estimates don't describe media on the same computer.
 if(local&&desktop)return memory<=2;
 const rate=net?.downlink;
 return /2g/.test(net?.effectiveType||'')||memory<=2||
   (rate!=null&&rate<(desktop?2:6))||
   (net?.effectiveType==='3g'&&(!desktop||rate==null));
}
// The loopback preview is a trustworthy HTTP context. On HTTPS use the network estimate.
const localPreview=location.protocol==='http:'&&window.isSecureContext;
let lite=useLightStream(origin.clientWidth,origin.clientHeight,connection,navigator.deviceMemory,localPreview);
const introLite=lite, introFPS=lite?30:60;
let waitStart=null, waitTotal=0, fps=introFPS;
const end=33, handoff=30.6, lastScene=9;
story.classList.toggle('phone',phone);
const startAt=Math.min(end,Math.max(0,Number(query.get('t'))||0));
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
const mix=(a,b,m)=>a+(b-a)*m;
const ease=(lo,hi,t)=>{const x=clamp((t-lo)/(hi-lo));return x*x*(3-2*x)};
const f=x=>x.toFixed(4);
let H=1,W=1,stride=1,tall=false,landed=false,active='',saving=false;
let raf=0,watch=0,hide,offset=0,drag=false,resumeAfterDrag=false,intendPlay=false;
let hold=null,destination=null;
function navigationInput(event){
  return hold || event.target.closest?.('.mast');
}

let lightMode=false,skipAnimation=null, scene=1,last=0, reelFile='',cut=-1;
const plate=$('#plate'),bench=$('#bench'),edition=$('#edition'),steps=$('#steps');
const folio=$('#folio'),sheets=Array.from(folio.children),labels=[...document.querySelectorAll('[data-place]')];
let folioWidth=0,folioLoaded=0;
const stops=['ucl','research','graph','quantum','computational','original','publications','technology','solutions','collaboration'];
const chapter=()=>stops.indexOf(location.hash.slice(1));
plate.addEventListener('error',()=>{
 bench.classList.remove('ready');refreshPaper();
 if(automatic)takeOver();
});
history.scrollRestoration='manual';
function position(){
  W=origin.clientWidth; H=origin.clientHeight;
  // The address bar can move on a phone. Only the camera framing follows it.
  stride=$('#track').offsetHeight/(lastScene-1);
  tall=phone||W/H<.93;
  // Size the paper at rest (film.css #folio), not its fleeting zoom on exit.
  folioWidth=Math.min(.29*W,.47*H)*(window.devicePixelRatio||1);
  story.classList.toggle('secured',portable());
  if(portable())loadPrints();
  paperMotion.clear();toolMotion.clear();
  if(!portable()){baseTool(0);paperMotion.retire();toolMotion.retire()}
  story.classList.toggle('narrow',tall);
  story.classList.toggle('compact',!tall&&W/H<1.5);
  story.classList.toggle('short',H<500&&!tall);
}
function showLight(isWhite){
  if(isWhite===lightMode)return;
  lightMode=isWhite;
  document.documentElement.classList.toggle('light-film',isWhite);
  origin.classList.toggle('light',isWhite);
  light.content=isWhite?'#eff3fa':'#000000';
}
function setLayer(element,opacity,transform){
  element.style.opacity=f(opacity);
  element.style.transform=transform;
}

function showButton(el,strength){
  el.style.opacity=f(strength);
  const hide=strength<.12;
  el.inert=hide;
  el.style.pointerEvents=hide?'none':'auto';
  el.style.visibility=hide?'hidden':'visible';
}

// The optical device, wordmark and first paper plane are one continuous take.
// The incoming title and menu are live HTML, registered to that plane.
// Ink is drawn in observation() on the plane of the construction lines.
// The decoder can seek freely without a second, separately timed stamp.
// A complete edition travels with the player. Each low-resolution print
// is an ordinary JPEG, readable without WebP, a video surface or Canvas.
// The remote contact sheet and films only add detail and motion.
const proofsInPlayer={
 "p1": "data:image/jpeg;base64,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",
 "w1": "data:image/jpeg;base64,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",
 "p2": "data:image/jpeg;base64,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",
 "w2": "data:image/jpeg;base64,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",
 "p3": "data:image/jpeg;base64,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",
 "w3": "data:image/jpeg;base64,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",
 "p4": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCAEQAJkDASIAAhEBAxEB/8QAGgAAAwEBAQEAAAAAAAAAAAAAAQIDAAQFBv/EABgBAQEBAQEAAAAAAAAAAAAAAAEAAgME/9oADAMBAAIQAxAAAAD6fBvJ3JB0YlqD6iKXMTFFFAwxpFdMaRHXGkzBnfU9HFdTIrqzFgULA0quMqhtjU0qmNSSqY1MOGu6v6eJJzlA4ktmgMDWBwhXXGkDjGorRMqKys95078nIbeQHFE7UNkJ8k86uIvhDI+VEpM1MMGasq9uThZaKU89q9OfM6NQHK2U5Tl2dFcMoR1GasjXyv258nD1fNY36+575ZCY3mrGmUVk09d/nyX0lPm6F9DvH7qqpXRQjl3cHj+j5nHv6Tc1czc1h34PeVcdKSeJSRlc1m2zru9PwvobIDjpjau3nx/B9vxOXbdseseXOdDzrazOHVA2iVBSR9V/ovG9oGw3Xm4B3jz/ACff5Mb8u1DXA/QlLkEXkqmjhiTV6TXd6fm9+sMAus1ZTobFkm7Glz4phtlmtRnSCmqYrmTOlKjI1GR0YqyOUaGAiNhxnLaZ2XS6gzDBsuWgpWaUnRzjshKkWAxDbZdsZ2wTLhWQrSAa1WsauXy5DhsrDYSQa2wrDCpJbNA2nSYCaUk5Uysm2AtgSYgEcMwGWsZu2nSbIMBd5MVWm0OABYrsr5GgjDVkcIuGYoEnLpjUqctHk5PgaO2LHGhiEw21KMiCZQ0cpJipyvlw1aTVVpvBK5GADbAIs3RVQoLEMX//xAAyEAACAgEDAQUHBAMAAwAAAAABAgARAxASITEEEyBBUSIwMmFxkbFCUoGhBSNiFHLR/9oACAEBAAE/APDRgEAlSpUrQ6GHStKEqcwVKgEAglSodToYYdagEqVBKleA6VKhEMIhh0AgEqVKowH3JhEIhEI0Ag1MGo1qVrUIlQ6CDSpUEHjOhhhh0xg1zBrUUSvGYXQcFhoYYZUEHg545EFEaEQ5EHVxGYoLClrPlN+Y9EA68kysjfrr6TZwbJM7pAbCgTpDDDoG9VMDp6zgwOLqjGc7fa9mAK4B6wCZFZqpyPpFwi+ST9T6QIo6AaV4DDDDoGWAqfMQhOpAmRkRTbkfzFyha2ln+ZExdqIbJvKDkULi9sByKoRq2k9I/bMKlQWFlq5hzIBdiF1FkmbhNwm4S5wJd6GHQCFVPUAztCrsqvMdJnUpiLAPVgXC4KE7jfHB+cQtTkH9XlxGdu9Bq/Z+sbKxbGAxHtHpx5fKOwNbjfI62fzMvaHONqZun6Y3au0d03sv08x/9mTtvaExMxxDgdS1fi4e3gLe03D2zEK56kCDtGIlV3rZ+c3C6gIMMOgyKf1CcmduyDFiLny5i58z4TnyY7LDaefVq2zHgzYyEyEWg+4n/Xo9TLz2jiqAAI9epmQFXQqeRZi8NY8quZWYpQPG5RccsqU3KkgG+COZ2sDuSPVlH9xzwALPtCMN2zp8UAoiqEXcchKvVATC+YBz3p+I/OYjk7tRuBNeYhLegln9sGw+YMKJ6Cf5bHeGh5sAZezImHy7/fXyC3Mj5WyoSRVKv2E3f6zxztLTEKY2BwPyJkbY2MhBudKNzGXtTuoXtqupqK6HGii+Hr7Q1kw41P7gCPpO0teHEnN7x/UavYPzH4jNTrx5kUZtDWL5HSBmxZCfnX2EwMrYS1dbMxpSiFT6yj6iWvmh+0zhyQce0eu5CZ2tMrqCzYxtN0LFzKNxdW+Mv5N0/n0MGYHau02rkNzflxGykYK2tyh5qLmUljfXjofQTvELLyPhH5Mx937B46seCPoIjhitA/E0sd4BX6yf6mSi2MWK3sf6hWyovj2p3W5gxa6xkwWuVDfF7ZiG7JlfirIH8Tsh24ynz/MU8dDNwm4Tcf2Gbv8Ahp269lgGgRfEU786ZSeHGQj6A8RGVy7DzyMf4EcJ3IBr4fzDsD5EuqBIo9BdREYM+5iTtX8TDWRlF8ck/wAmHGceMbGtqdgzCzMC5PYZytkkgCFScmIE8e2Yg8+eUJjKVDdeAo6X1mc5NpC/EXmJ8oDEUQV4BsVOysS5DAA7linge0NK0qf5YZWwuuPqUmU7MPZmUdFK19VoTDiVEVf24iD9TOSyqV4CgzEUc1tO5xd16GZfiyEAVuH4mPhEIH6B/ZMcKHQC/goR/YYUTYTj+TMwK5gL4GOfrHPUD7QvsyleTZUQh2ZiKAUmpibZ2RiwHAozANxxkLXnB0FrKH7JtHpN49D9p3i8jn7GdodDko9Nnp6mZVAy8tYrgHoIQuNWAbqsG1X+IG6mI7OQbuYvadya+M0sx0Qw4NADg9OIWYZTuvgDoLiKWzbm8lFD6xyR2lzXRFEVjufzPEVWtyRyWgYqhAqqMOEuUv4dy2JhQd4n/qZWlwP/AMNL/wCTMiXZ2Ew4VY8I6n6TP2dgppDzQ4jdlyKCQpI+XETsmXukpSeB8pj7Lm2k7D8TcReyZHbJSMKMXB2re5G7iuDB/wCUHc9yT0HoYMebLlyMMTDoKPyEXBnLMdjVuiJ2gKW7tupm3MMI/wBRII9Jb7sd4W+KYCO+5Rh7PoZuX5/Ywlfn/ctfnBpU2iHGrCiIEFVUCKOgmxR0AgxoCaAndqLoCd0nJ2wYkW6E7tPICDElVtEOJKqoMSCuIEUG650Oggg0HvTDoNL8J1Z1UEk8DrBnxmuesOQ1kAHtKOBFy5S3w0L84DqYdBoNQdGyEM42HjpXnA+duoqKrl7LHhrAndimB5BPQxMar0AlTaNDqZcHgGpFyq9y10a6wk6A++J0JqEwjRYNbly9B4THUE9DzNrAiialZQRyCKhYj9JMuxout+EanQwmCGMahlxTLl6jw3qTPPQxtR4xL8B0EuXGh0BglweC/Eb5i9NTCZcEuAwGX7kwEQwmEwmbx89AYIPc3DoYTCZfhB1HuGhMJh1GtwGCD3B69YbuGGDW5cuAwGXAZcuXLlwwww36S4LlGf/EACARAAMAAgMAAgMAAAAAAAAAAAABEQIQIDAxEhMhMkH/2gAIAQIBAT8A1CEGhjGYiRODGPWK4TTGPWKFwfHEWqtvhiIy+ViFlV+N3gtfYlnJ64Y0qX9FR/sh+MlTMXREIllmJPWPjJGNTwx8MPBayxrpNUc1Bdi2y9FL03ovXS9N6r0//8QAJREAAwACAAUDBQAAAAAAAAAAAAERAhASICEwQDFBUQMiMnGR/9oACAEDAQE/ANUpRMW2Nl5ULTY+ZC0x9hDHqc71ilOo8Y9epwyEJpiTfuY/RyywbT9FTLhhG+rxo0olHWJfY/2KcXyhxMyUGVfBbjj/AAyeLkp7ROmb6rqytqizrVaM/wAkZtUellEUuuunk6x+BPAfiwhCck7sJ2P/2Q==",
 "w4": "data:image/jpeg;base64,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",
 "p5": "data:image/jpeg;base64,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",
 "w5": "data:image/jpeg;base64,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",
 "p6": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCAEQAJkDASIAAhEBAxEB/8QAGQABAQEBAQEAAAAAAAAAAAAAAgEAAwQG/8QAGQEBAQEBAQEAAAAAAAAAAAAAAgEAAwQF/9oADAMBAAIQAxAAAAD6ba/P9NUe2takyyIzqgrywPU7cj1MvLn25FHTGroWcnFTXkiba5LaocpYT0OvM9TLw5ejmH550hT6lk1lWNFM26uS3IyXXSWSiOS8x1BvE9IXnGJrqolEzVEzpZZJZbrLtgzMD0JXEqBJ6jRaqVls3bM2WXHWbTbbaaS40lcyiV2UpmUqlRTK2yMl10l2pik0KksDJXMuFdrKTds5mUits5NrdIpsdZKcpKIoaJ0htQYu2TOWzN2imst1N2x12sNhp20slhpYfO7oGyrL0O1Nk2lyQu1mMul0pjMpOJtfN86unN9CsaipsppZddtsZSVdLtTTKCgElKMqEyqa4tsptttdNsZZLKNKjibJDF0XPpz1RXQqysrbWbY3I6SybSwoywoGkqFLpzQzQfQ9KUztsppTtTtLipLJtMCiUTZElyY3VBMdKE4tNZTTtttrZZsZYaDZEZibOnHoF2fN9Obpqj01lF20u2222sKMwD5FQUF7pxQvfpw6MdaKz0vN2Kabay7XTbE2Sjn04lczoHFKa+nJs9XzaCQqj021Q2yMOyGEs50FDXFf/8QAHhABAQEBAQEBAQEBAQAAAAAAAQAQESAwIVECEkD/2gAIAQEAAT8A0wLlzOXLly5JcknwYEEG8uXM5JOM6QQYFy5cuZy5jiTMmEREZzOeOSYz/mSS5EERHxdZJLkEYYfRnCMIw8PjlySZwuYQR9GcDOYR4fgzgaYeH4M3Y8nt8s4Zz7s3I8ER8nG5Hgjzz4JcjxyPm44f+Jw8HnvxbsafHvlm7GH07rOGGd+DMb2b9jD5vlw8ny7dllv+odMPTrrOEYeXXyzOEOH1ZnCMI+LjN2cIwu/RxwYYwfL5ZxnOxER4fSY44RDvfHPLjLLhDDD6Xy4zLduwwww6e3G/1OGEMOm9u3buLLf68GEDcf5cb9v3+X7fv8v2/b9ns9mR/lx/jf8AL/G//8QAGREBAQEBAQEAAAAAAAAAAAAAAQAgEDAR/9oACAECAQE/AMBfOuAggw4NPSIwzwiI2RHgRHgRGnhHiRHgRHgRHgRHgRt4Rt4Rt4Rt5//EABoRAQADAQEBAAAAAAAAAAAAAAEAEDAgEUD/2gAIAQMBAT8Av3kyGnAyNGn4nJjixxcSMeymOLkx7KY9lNOH/9k=",
 "t7": "data:image/jpeg;base64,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",
 "t8": "data:image/jpeg;base64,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",
 "t9": "data:image/jpeg;base64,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",
 "s0": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCAB0AFIDASIAAhEBAxEB/8QAGQABAQEBAQEAAAAAAAAAAAAAAAECAwQH/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAH/2gAMAwEAAhADEAAAAPoVWIqooiiUMiW2LOczk5ugnbkPUzoyIssrwrBYCj19OXUyIpxrmo1cjR1JvNIIvDviuGtQ5XpTG904+jOiKh5fV5axNjG5Ddonq8vqIiLZaAEKADIi0oAAADIj/8QAMhAAAQMCAwUHAwQDAAAAAAAAAQACEQMhEzFRBBASUnEwMkFhkaHRFCKBIyRCU2KS4f/aAAgBAQABPwBoECygaKBooGigaKPJQNFA0UDRQNFAQyHZjIbn0KTnF0G/mVU2NvBYlpnUlGi0SDWHQz8rBYI/cNEGYv8AKZsoBlzuIfkI7PSJNjc8xQECN4yCcSGkhY747uaxn6NzWO7QLGfoFjPmIErHfoFQqcQJMbxkFU7juisR4IkQrWUmSgRrYK3stlIh/XeMgqncd0QcREbpm4WcEdFIHzKt83Wz3a4nXeMgniWEeSwn+2qwqhj5TaRMyYWAOYrAF/vWD/kmM4ARO8ZBVBW4jBcB5GFw7RzP/wBk1tcES55/KivzOt5qK+rvVBtUi9Qg6Svp6/8AasCuTGL7neMgqlZzXwIEarHfBmAeiNZ/lEKRJsz00RI5WZ+ITaz2RAaMxEIbTVDTBEdF9RU4M22O8ZBPFHjuIlfoE5iepQwBEEe642A2A9VjWGXqsWnHeCxKfMFiU+YbxkFVvUdb/pVx4ZIXkAIXGSa57DLbGLoVanvosarzGDnZGtUueLw0QyG4ZBVKdTEcQ0+iFN9/sPosN9pYfRcD/wCsz0WHUkfYfyMkaDp/jKwHDxGSwHeSGW4ZDsxkOzbkOz//xAAUEQEAAAAAAAAAAAAAAAAAAABQ/9oACAECAQE/AEP/xAAUEQEAAAAAAAAAAAAAAAAAAABQ/9oACAEDAQE/AEP/2Q==",
 "s1": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCAB0AFIDASIAAhEBAxEB/8QAGgAAAgMBAQAAAAAAAAAAAAAAAAQBAgMFB//EABUBAQEAAAAAAAAAAAAAAAAAAAAB/9oADAMBAAIQAxAAAAD0OYTHROB0T3NTENjLQgCJVZ5lPa82Dpzy2xkTkbFGgAg53R5lBMFmVGjKS5RxdkAIOZ01qVlm4k9OguXoX2ixBBAi8nURcK75XKTSS7KjhAECTqNWKhbTLUyJAdTZLARKD5SB0AS0ZgRHgUakIAiwFAAAAAABUCP/xAAvEAABAwIDBgYCAgMAAAAAAAABAAIRAyESMUEQE1FhgaEEMkJScZEUIiMwQ1Oi/9oACAEBAAE/ABkP68wgyuCJFYDm4It8QPRVE8XBYPEDFaqWnXEEynWjA7etHEuFk/w5Bj8ioTCNEm29fFtcoW5cJitUzRpOgRWqCExpa2C4nmdgyHwsFITNRv2VSPhxc1R9kpteiP8AI1CrSnzhF7AYLgt7T9wW9p+8Le0/eECCJBnZ6ei9IvkECJz5Dqs4E98lN2Dmq5mqTyQe0Nu0GTxWNl/0H2ViabYB9lUXDBYRsHlHwsUCQO5UkRc2UEa5IYv20vzKrWq2Nlca6KCgbZqgCWX2egfC5X75rIA3N1BBPDrkryM5PyqoO8Njoi08OWRQpvOWXNbl/DuqQIZB2ejom/Hq1CiGkwoBLjFrLIwRqNFUfD3APqNuDaFvHa1asc4W9f8A76v/ACqVcMs4vcOcJrsQmNg8o+FuGNcAaVbQzA1QpUsF6NYnm1QwW/Gdl7ExtJ0zQgji2E5jHG4CLWgi9MXQAmRgw8eaaWRA2+noha03Qic1IiVMRr1VSo4PIDiBZY3H1FbyoZuUahB8xVF5NMTJOweXogCYiZ5Sixw9J7rC/wBruWawPBjC7McVXINYmygQLhAstOKei/jz/fsqJbgETsHl6KTMjtKxOBkOd9lYnQP2d3WJ1rnMalVxFR3AQgZm5QM63jiuuqoTu+p2Dy9FFgIViuSAA01VZx3jvgKRa3dW++eqwvtAcehVGcAnZogRy7KwBEt0sSFaTl2QY43wyJzsq5mpYK9kZWJ5i57qi44L5ydgyCg8VB4rCeKg8Vu5u4CfgI0hy+kaTeA+gtyOX0EBGwZD+v8A/8QAFBEBAAAAAAAAAAAAAAAAAAAAUP/aAAgBAgEBPwBD/8QAFBEBAAAAAAAAAAAAAAAAAAAAUP/aAAgBAwEBPwBD/9k=",
 "s2": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCAB0AFIDASIAAhEBAxEB/8QAGQABAAMBAQAAAAAAAAAAAAAAAAECBAMH/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAH/2gAMAwEAAhADEAAAAPQ5gSgSgSgSCoiSaztAyRqg5NA59AqIkVknmL1iDq5Sa+nDuVETz6c64LwVnvJWySZiSoieHfjXIkmai6gv3zaioic2nhXFAFyjoOe7NpIEWzaYrFOqTFbVYxNww7gqIsKAAAAqI//EADMQAAEDAgIHBgUFAQAAAAAAAAEAAhEDMRIhEBNBYZGh4QQgUVJx0RQwMjNyIkJTkvDB/9oACAEBAAE/ABYfLFgpjTI74sFUYHtLV8O0WPII9nBnPkEadJpMvAP4rBRzBqAH8UeztO3kvh2zM8lTpBk533RpFh3HiM9YWpoLrV3GN47w2Ko4sbIWuq7HlCvUJnGeSdWe6QXyN8IPLbGOAWvrXDzyQr1POVQrPJdLyRGkWC7R9srxWJTvWdp9Spi2/R2ctLnSctIsFVc3NpnYiG+Z3BYWeZ3BYWZCXcEMAvjOaFOl/itXRNp4ptNrJidLbBPn9ZaymXSIkolxmKNO3mHspf8Aw0v7D2TcBaC5jGnwEFRT8G8lFPYGoYG2whYm+I0tsFVZDi4uaAsDQfraFgIyxtlatuOHOHosNGPuFFtKc3rDQcPrlClSfMHSFVe9r3ATHotY8RmeHRax4jM8OiL3mzjw6LWVB+48Oixv8x4dEalTOCeHRB75OZ0tsF2iBUcJmIgKG5g+O5SJGQBncFtmQst2y6EQRkhEbIWW7SLBVyNbtmc0Dv3z/ipUi07r9U2oWxk057c/+rWZWbwHutac8mzlsHutbGxlvAaW2Cr5VXDYmzb1CM8kZMFSReUZhZkj0Ck6RYJ1NhMlolaqn5QjTZEYQtVTmcATGtEw2O8LD5f/xAAUEQEAAAAAAAAAAAAAAAAAAABQ/9oACAECAQE/AEP/xAAUEQEAAAAAAAAAAAAAAAAAAABQ/9oACAEDAQE/AEP/2Q==",
 "s3": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCAB0AFIDASIAAhEBAxEB/8QAGQABAQEBAQEAAAAAAAAAAAAAAAQBAgMH/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAH/2gAMAwEAAhADEAAAAPojNAAAAORHTNrnx9+TwBvrunQORHRPVGRirJ8K+ohajsORHUtM1eO4N3AYNvgvORG+XrFXt6Sit4D32fSlJ7nQjYrIqM03AHocVeFIEIr1QLxAvEC8QVeo5EaDQAAAciX/xAA1EAABAwIDBgQEBAcAAAAAAAABAAIRAyESMeEQEyJBUaEgYXGRBDJSgSMwM0JicpLB0fDx/9oACAEBAAE/ABkPyxkPyxkNj3PaRFMkI0qpJinUsfqRbUwxhefVwlFlQSMNTP61uqlvw6gzvjTH1OAGmfOSD4BkNjnFsQ0n0W8dEbqp7IiqXfK8X8wsNUExvO6D3QJY/wBk18kcLh6jwDIbXsa5VKdFgJxujmS4qmKL7CpYDk5btgIgm3n4RkqtRwdhBi02W8fbiPut48fvPut476z7rG8CcREi10ajwfnPut5UJjGemaFR8jjOfXaMgq8mp9kZEFXEIK5V76q9kMwep2jIKtG88wAVa3bZLeYXDCkYiIF0YnLmE2MQ9RtmGTBNlUPH+g89HAWUtgT8NV9su6NKmf2rds6LdM6LdM6IMa0mB4HD8E+ix/xd9UHHr31U2jFf11QbVM8Ls/8AeawVrcL+/wDlYawOTshn/wBQZVuQ13OJv/dYKvR1h11VDG1pkHY4xSJ8lMuPF31QeZue+qBPN3fVEmfnv66oONpd31WKBdx99ViN+Lvqg7q8n76r4Z0NcTe+xwG7InkpuOKfOdViH1d9Vi8++qxWMnn11U2PF31UiDeYPXVYqV+F0/zrHSg8Lv618O6nDiJ952OEUSZ5LFEcXfVTEcXfp91NjfvqpM/N9p1RcRz76q4i/UZ6rFAFx76oevpfVfDOAa6832NyHhHp4muOEBSpUqVKkqVKk7P/xAAUEQEAAAAAAAAAAAAAAAAAAABQ/9oACAECAQE/AEP/xAAUEQEAAAAAAAAAAAAAAAAAAABQ/9oACAEDAQE/AEP/2Q==",
 "m7": "data:image/jpeg;base64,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",
 "m8": "data:image/jpeg;base64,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",
 "m9": "data:image/jpeg;base64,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"
};
const portable=()=>tall||W<=1009||touch.matches;
const prints=new Image(),imprint=new Image();
const backing=new Map();
let backingPlate=null,backingTool=null,atlasPlate=null;
let decodedPaper=-1;
function still(id){
 if(!backing.has(id)){
   const image=new Image();
   image.alt='';image.decoding='sync';image.className='print-base';
   image.src=proofsInPlayer[id];
   backing.set(id,image);
 }
 return backing.get(id);
}
function loadCovers(){
 if(!backing.has('s0')){
   sheets.forEach((page,i)=>{
     const cover=page.querySelector('img'),copy=still('s'+i);
     cover.addEventListener('load',()=>page.classList.add('complete'));
     cover.addEventListener('error',()=>page.classList.remove('complete'));
     if(cover.naturalWidth)page.classList.add('complete');
     page.prepend(copy);
   });
 }
}
function loadPrints(){
 const kind=tall?'p':'w';
 for(let n=1;n<=(tall?6:5);++n)still(kind+n);
 for(let n=7;n<=9;++n)still((tall?'m':'t')+n);
 loadCovers();
 if(!tall||prints.hasAttribute('src'))return;
 prints.fetchPriority='high';
 prints.onload=()=>{if(!hold&&tall)refreshPaper()};
 prints.src='/phone-prints.webp?v=press2';
 imprint.className='study';imprint.alt='';
 imprint.onload=()=>{if(!hold&&tall)refreshPaper()};
}
function basePaper(p,awaiting=false){
 const n=clamp(Math.round(p),1,6);
 const image=(portable()||awaiting)&&p<6.98&&(tall||n<6)?still((tall?'p':'w')+n):null;
 if(image===backingPlate)return;
 if(backingPlate)backingPlate.remove();
 backingPlate=image;
 if(image){
   image.className='study print-base';
   sheet.before(image);
 }
}
function baseTool(n){
 // Keep the embedded proof behind the opaque movie. A seek can lose
 // its frame between paints, even after the previous seek succeeded.
 const image=n?still((tall?'m':'t')+n):null;
 if(image===backingTool)return;
 if(backingTool)backingTool.remove();
 backingTool=image;
 if(image)toolPlate.prepend(image);
}
// Native CSS crop of the full contact sheet. Recovery after a memory
// purge is handled by the browser, without retaining a GPU drawing.
function paperCrop(layer,n){
 const w=Math.max(W,H*9/16),h=w*16/9;
 const key=n+'/'+w;
 if(layer.dataset.crop===key)return;
 const i=n-1;
 layer.style.backgroundSize=(w*3)+'px '+(h*2832/768)+'px';
 layer.style.backgroundPosition='calc(50% + '+(w*(1-i%3))+'px) calc(50% + '+(h*(2832/1536-.5-Math.floor(i/3)))+'px)';
 layer.dataset.crop=key;
}
function portraitFrame(p){
 if(p>=6.98)return null;
 const n=clamp(Math.round(p),1,6);
 if(n===1&&imprint.naturalWidth)return imprint;
 if(!prints.naturalWidth)return null;
 if(!atlasPlate){
   atlasPlate=document.createElement('div');
   atlasPlate.className='study atlas-print';
 }
 paperCrop(atlasPlate,n);
 return atlasPlate;
}

// Never place an unverified phone video surface over the print. Copy a
// decoded frame to a transparent layer first. Test that very copy for ink
// and paper before displaying it. The probe is only 48 x 48 pixels.
function hasInk(data){
 let light=0,dark=0;
 for(let i=0;i<data.length;i+=4){
   if(data[i+3]<240)continue;
   const l=(data[i]+2*data[i+1]+data[i+2])/4;
   if(l<154)dark++;
   if(l>202)light++;
 }
 return dark>=6&&light>=data.length/32;
}
let probe;
function projector(video,tool){
 let canvas,ctx,last=-1,frame=-1,expiry=0;
 function clear(){
   if(expiry){clearTimeout(expiry);expiry=0}
   if(canvas&&!canvas.hidden)canvas.hidden=true;
   last=frame=-1;
 }
 function retire(){
   clear();
   if(canvas){canvas.remove();canvas.width=canvas.height=1;canvas=null;ctx=null}
 }
 function init(){
   if(!probe){
     const test=document.createElement('canvas');
     test.width=test.height=48;
     probe=test.getContext('2d',{willReadFrequently:true});
   }
   if(!probe)return false;
   if(!canvas){
     canvas=document.createElement('canvas');
     canvas.className=tool?'proof-motion':'study proof-motion';
     canvas.hidden=true;
     canvas.setAttribute('aria-hidden','true');
     canvas.addEventListener('contextlost',e=>{e.preventDefault();clear()});
     canvas.addEventListener('contextrestored',()=>{if(landed)schedule()});
     if(tool)toolPlate.append(canvas);
     else bench.insertBefore(canvas,$('#exposure'));
   }
   const scale=Math.min(1,(tool?1600:1440)/Math.max(video.videoWidth,video.videoHeight));
   const w=Math.round(video.videoWidth*scale),h=Math.round(video.videoHeight*scale);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   if(!ctx)ctx=canvas.getContext('2d',{alpha:true});
   return ctx&&!ctx.isContextLost?.()&&!probe.isContextLost?.();
 }
 function show(p){
   if(!portable()||!landed||document.hidden||reduce.matches||video.error||
      (tool?p<=6.25:p<=1.004||p>=5.5))return clear();
   const target=tool?(p-6.25)*2:(p-plateOrigin)*2;
   const time=video.currentTime;
   const received=tool?6.25+time/2:plateOrigin+time/2;
   // Accept a nearby completed seek while the thumb is moving. Never
   // accept a late frame from a different scene or hold it during a stall.
   const near=Math.abs(time-target)<=1.5/fps||
     (Math.abs(received-p)<.12&&Math.round(received)===Math.round(p));
   if(video.seeking||video.readyState<2||!video.videoWidth||!video.videoHeight||
      !near){
     // Keep the previous verified exposure through just a short seek
     // within its own spread. A late seek must never cover another title.
     if(Math.abs(p-last)>.14||Math.round(p)!==Math.round(last)||(!tool&&lateSeek))return clear();
     if(!expiry)expiry=setTimeout(clear,175);
     return;
   }
   if(expiry){clearTimeout(expiry);expiry=0}
   const index=Math.round(time*fps);
   if(index===frame&&canvas&&!canvas.hidden)return;
   try{
     if(!init())return clear();
     ctx.clearRect(0,0,canvas.width,canvas.height);
     ctx.drawImage(video,0,0,canvas.width,canvas.height);
     probe.clearRect(0,0,48,48);
     probe.drawImage(canvas,0,0,48,48);
     if(!hasInk(probe.getImageData(0,0,48,48).data))return clear();
     frame=index;last=received;
     canvas.hidden=false;
   }catch{clear()}
 }
 return {show,clear,retire};
}
const paperMotion=projector(plate,false);

const isPlatePC=()=>!tall;
const sheet=new Image();
sheet.alt='';sheet.id='research-paper';sheet.decoding='async';
let stockIsReady=false, plateOrigin=0, registration=false;
bench.prepend(sheet);
const studies=new Map();
let printInView=null,seekTimer=0,lateSeek=false;
let heldSpread=0;
function study(n,priority){
 let image=studies.get(n);
 if(!image){
   image=new Image();
   image.alt='';image.className='study';image.decoding='async';
   image.fetchPriority=priority;
   studies.set(n,image);
   image.onload=refreshPaper;
   image.src='/drawing/study-'+n+'.webp?v=press2';
 }else if(priority==='high'&&image.fetchPriority!=='high')image.fetchPriority='high';
 return image.complete&&image.naturalWidth?image:null;
}
// Square desktop windows give the drawings extra paper above and below.
// Preserve the optical registration at Research and the full sheet at Publications.
function frameStudy(p){
 const fit=plateOrigin?clamp(1-.598*W/H)*ease(1.32,1.96,p)*(1-ease(5.06,5.75,p)):0;
 if(!fit){
   if(bench.classList.contains('fit-study')){
     bench.classList.remove('fit-study');
     bench.style.removeProperty('--study-inset');
     bench.style.removeProperty('--feather');
   }
   return;
 }
 bench.classList.add('fit-study');
 bench.style.setProperty('--study-inset',f(50*fit)+'%');
 bench.style.setProperty('--feather',f(Math.min(.055,fit)*100)+'%');
}
let paperGround;
// Dissolve the last drawing into the actual paper texture. In particular,
// changing from a decoded frame to its fallback at 5.5 must be invisible.
function fadeDrawing(p){
 const amount=tall&&readingMode()&&!reduce.matches?ease(5.19,5.5,p):0;
 if(amount===0||p>=5.5){
   if(paperGround?.isConnected)paperGround.remove();
   return;
 }
 if(!paperGround){
   paperGround=document.createElement('div');
   paperGround.className='study paper-dissolve';
 }
 if(prints.naturalWidth){
   paperGround.style.backgroundImage='';paperGround.classList.add('atlas-print');paperCrop(paperGround,6);
 }else if(!paperGround.style.backgroundImage){
   paperGround.style.backgroundImage='url("'+proofsInPlayer.p6+'")';
 }
 paperGround.style.opacity=f(amount);
 if(!paperGround.isConnected)bench.append(paperGround);
}
function displayStudy(image){
 if(printInView===image)return;
 if(printInView)printInView.remove();
 if(image)plate.after(image);
 printInView=image;
}
function refreshPaper(){
 // Never use readyState as a timestamp. Only restore the high-res stop
 // when the visitor is at the actual beginning of the scroll.
 const p=landed?(heldSpread||scene):1, n=Math.min(5,Math.round(p));
 const stopped=!automatic&&Math.abs(p-n)*2*fps<.5;
 const missing=!bench.classList.contains('ready')||lateSeek;
 // A slow or failed decoder must not erase the illustration behind the question.
 // Only one high-resolution study is on the page. Warm the next while reading.
 let proof=null;
 if(plateOrigin&&p<5.57){
   if(n>=2&&(portable()||missing||reduce.matches||stopped&&!lite))proof=study(n,'high');
   if(landed&&!lite&&n<5&&!reduce.matches)study(n+1,'low');
 }
 // A direct desktop link may arrive before either decoder or its poster.
 // Borrow the same inlined proof, only until the first real frame is ready.
 basePaper(p,missing&&!proof&&(n!==1||!stockIsReady));
 if(tall)proof=portraitFrame(p);
 displayStudy(proof);
 if(heldSpread)paperMotion.clear();else paperMotion.show(p);
 fadeDrawing(p);
 const useStill=plateOrigin===1&&stockIsReady&&(p===1||Math.round((p-1)*2*fps)===0||(n===1&&missing));
 bench.classList.toggle('fine-print',useStill);
}
sheet.onload=()=>{stockIsReady=true;refreshPaper()};
sheet.onerror=()=>{
 if(sheet.getAttribute('src')?.endsWith('avif'))sheet.src='/optical/research-plate.jpg';
 else{stockIsReady=false;refreshPaper()}
};
function preparePaper(){
 plateOrigin=isPlatePC()?1:0;
 if(tall&&!imprint.hasAttribute('src'))imprint.src='/vertical.jpg?v=press2';
 if(plateOrigin&&!sheet.hasAttribute('src')){
   sheet.src=lite?'/optical/research-plate.jpg':'/optical/research-plate.avif';
 }
 refreshPaper();
}
function bridge(p){
 if(p<=0){
  film.style.opacity='';
  registerPlate(p);return;
 }
 if(p>.40){
   prepare();
   bench.style.visibility='visible';bench.style.opacity=1;
 }
 // Lens reaches observation(1) at 32.58. Only then dissolve textures.
 // The native reel has the identical empty hexagon at 32.8 s. Develop the
 // graphite directly on it before control passes to the scrolling atlas.
 const aligned=(portable()?!!(backingPlate?.naturalWidth||printInView):stockIsReady)||bench.classList.contains('ready');
 film.style.opacity=aligned?String(1-ease(movie.rendered ? .825 : .91,.994,p)):'';
 registerPlate(p);
}
function registerPlate(p){
 if(tall&&p>.002&&p<1.86){
  // The same transform on both sides of the dissolve. The mark sits
  // above the title. The margin covers the shift even at 9:16.
  if(registration)origin.classList.remove('registered');
  registration=true;
  const amount=ease(.06,.995,p)*(1-ease(1.04,1.86,p));
  const zoom=1+.304*amount;
  const x=.0248*Math.max(W,H*9/16)*zoom*amount;
  const y=-.137*H*amount;
  const pose='translate3d('+x+'px,'+y+'px,0) scale('+zoom+')';
  bench.style.transform=pose;
  movie.style.transform=landed?'':pose;
  return;
 }
 if(p<=.002||p>=1.86){
  if(registration){
   bench.style.transform=movie.style.transform='';
   origin.classList.remove('registered');
  }
  registration=false;return;
 }
 registration=true;
 origin.classList.add('registered');
 origin.style.setProperty('--research-title', (ease(.52,.83,p)*(1-ease(1.04,1.31,p))).toFixed(4));
 const anchor=!landed&&movie.rendered;
 const align=(anchor?1:ease(.006,.995,p))*(1-ease(1.26,1.86,p));
 const unit=Math.max(W*9/16,H)/1000,zoom=1+.268*align,lens=unit*zoom;
 const shiftY=-(.127*H+2.914782*lens)*align,shiftX=14.18927*lens*align;
 const pose='translate3d('+shiftX+'px,'+shiftY+'px,0) scale('+zoom+')';
 bench.style.transform=pose;
 movie.style.transform=landed||anchor?'':pose;
}

function storyAt(t){
  showLight(landed||t>30.47);
  if(landed)return;
  const p=clamp((t-handoff)/(end-handoff));
  bridge(p);
  if(p>.27){
    edition.inert=true;
    edition.style.visibility='visible';edition.style.opacity=1;
    drawTitle(labels[0],p);
  }else{
    edition.style.visibility='hidden';edition.style.opacity=0;
  }
  presentMast(p);
}

const screening=query.has('screening')&&!reduce.matches;
const tour=$('#tour'),scale=$('#position'),distance=$('.distance'),pointer=$('.pointer');
const mast=$('.mast');
const touch=matchMedia('(pointer:coarse)');
const captions={
  en:{
    places:['Research','Graph Theory','Quantum Mechanics','Computational Science',
      'Original Research','Publications','Technology','Solutions','Collaboration'],
    film:'Genesis, Infinity, Order, Fluctuation, Universality, Crystallization. A microscopic landscape resolves into the UCL symbol.',
    controls:'Film controls',time:'Film time',skip:'Skip',skipLabel:'Skip film',
    play:'Play',pause:'Pause',replay:'Replay',restart:'Replay from Genesis',auto:'Autoplay',
    explore:'Explore the film',scenes:'Explore scenes',prev:'Previous scene',next:'Next scene',
    scroll:'Scroll to explore'
  },
  ja:{
    places:['研究','グラフ理論','量子力学','計算科学','独自研究','公開論文','技術','ソリューション','コラボレーション'],
    film:'始まり、無限、秩序、揺らぎ、普遍性、結晶化。微細な世界がUCLのシンボルへと変わっていきます。',
    controls:'映像の操作',time:'再生位置',skip:'スキップ',skipLabel:'映像をスキップ',
    play:'再生',pause:'一時停止',replay:'リプレイ',restart:'最初から再生',auto:'自動再生',
    explore:'映像の操作',scenes:'場面を選ぶ',prev:'前の場面',next:'次の場面',
    scroll:'スクロールして進む'
  }
};
let language='en',copy=captions.en;
let automatic='',autoStart=0,beginAt=0,tailTime=null,tailFrom=6,run=0,uiMode='',progress=NaN;
function setLanguage(lang){
  language=lang==='ja'?'ja':'en';
  copy=captions[language];
  for(const [element,label] of [[movie,copy.film],[$('#console'),copy.controls],[reel,copy.time],
    [control,movie.paused?copy.play:copy.pause],[$('#skip'),copy.skipLabel],[again,copy.restart],
    [edition,copy.places[0]],[steps,copy.explore],[scale,copy.scenes],
    [$('#prev'),copy.prev],[$('#next'),copy.next]]){
    element.setAttribute('aria-label',label);
  }
  $('#skip').firstChild.nodeValue=copy.skip;
  again.title=copy.replay;
  again.querySelector('span').textContent=copy.replay;
  next.querySelector('span').textContent=copy.scroll;
  describeTime(currentTime());
  describeTour(uiMode);
  scale.setAttribute('aria-valuetext',copy.places[Math.round(clamp(scene,1,lastScene))-1]);
}
function describeTour(mode){
  const caption=mode==='running'?copy.pause:mode==='finished'?copy.replay:copy.auto;
  tour.querySelector('span').textContent=caption;
  tour.setAttribute('aria-label',mode==='finished'?copy.restart:caption);
}
// Set the last 18 frames of the approach against the media clock.
let mastLevel=-1;
function presentMast(p){
  const level=automatic==='screening'?0:landed?1:ease(.867,.997,p);
  if(level===mastLevel)return;
  mastLevel=level;
  mast.inert=level<1;
  mast.classList.toggle('arrived',level>0);
  if(level>0&&level<1){
    mast.style.opacity=f(level);
    mast.style.setProperty('--entry-gap',f(10*(1-level))+'px');
  }else{
    mast.style.removeProperty('opacity');
    mast.style.removeProperty('--entry-gap');
  }
}
// Begin closing the page as the last wing settles. No extra scroll interval.
const colophon=$('#colophon');
let closingLevel=-1;
function closePage(p){
  const t=reduce.matches ? Number(p>=lastScene-.001) : ease(lastScene-.46,lastScene-.045,p);
  if(closingLevel===t)return;
  closingLevel=t;
  steps.style.setProperty('--closing',f(t));
  colophon.style.setProperty('--closing',f(t));
  colophon.setAttribute('aria-hidden',String(t<.5));
}
// End colophon.
function drawGuide(p){
  closePage(p);
  presentMast(p);
  const visibleCue=landed&&!automatic?1-ease(1.03,1.31,p):0;
  // Only demonstrate at rest. Fade the lift into a real scroll without seeking the film.
  if(!visibleCue||p>=1.18){
    if(origin.classList.contains('demonstrating'))origin.classList.remove('demonstrating');
  }else{
    if(p===1&&scrollY===0)origin.classList.add('demonstrating');
    bench.style.setProperty('--cue-lift',f(1-ease(1,1.18,p)));
  }
  showButton(next,visibleCue);
  showButton(again,0);
  next.hash='graph';
  const a=ease(.79,1,p);
  steps.style.opacity=f(a);
  steps.inert=a<.5||automatic==='screening';
  if(a===0)return;
  const mode=automatic==='tour'?'running':p>lastScene-.001?'finished':'manual';
  if(mode!==uiMode){
    uiMode=mode;
    tour.classList.toggle('running',mode==='running');
    tour.classList.toggle('finished',mode==='finished');
    describeTour(mode);
    $('#next').disabled=mode==='finished';
  }
  $('#prev').disabled=p<=1.001;
  const u=clamp((p-1)/(lastScene-1));
  if(progress===u)return;
  progress=u;
  distance.style.transform='scaleX('+f(u)+')';
  pointer.style.transform='translateX('+f(u*100)+'%)';
  scale.value=1+u*(lastScene-1);
  scale.setAttribute('aria-valuetext',copy.places[Math.round((lastScene-1)*u)]);
}
// A phone decoder can stop while the old title has faded and the next
// has not yet arrived. Let a short hiccup pass, then show one whole spread.
// Only presentation is rounded. Keep the real playhead and scroll position.
let plateWait=0,waitFrame=0;
function clearPlateWait(){
  clearTimeout(plateWait);plateWait=0;heldSpread=0;
}
function waitForPlate(){
  if(!portable()||!automatic||autoStart||hold||tailTime!==null||plate.ended||plateWait||heldSpread)return;
  waitFrame=plate.currentTime;
  plateWait=setTimeout(()=>{
    plateWait=0;
    heldSpread=clamp(Math.round(scene),1,6);
    schedule();
  },240);
  schedule();
}
plate.addEventListener('waiting',waitForPlate);
plate.addEventListener('stalled',()=>{if(plate.readyState<3)waitForPlate()});
plate.addEventListener('timeupdate',()=>{
  // A stalled network request can recover without a new playing event.
  if((plateWait||heldSpread)&&plate.readyState>=2&&plate.currentTime>waitFrame){
    clearPlateWait();schedule();
  }
});
function takeOver(){
  if(!automatic)return;
  clearPlateWait();
  ++run;automatic='';
  clearTimeout(autoStart);autoStart=0;tailTime=null;
  plate.pause();plate.playbackRate=1;
  story.classList.remove('screening');
  schedule();
}

function project(mode){
  takeOver();
  destination=null;
  automatic=mode;if(scene<6)prepare();
  story.classList.toggle('screening',mode==='screening');
  startProjection(mode==='tour'?0:820);
  drawGuide(scene);
}
function startProjection(delay){
  const id=++run;
  const begin=()=>{
    if(id!==run||hold)return;
    autoStart=0;
    if(scene>=6){
      tailFrom=Math.min(scene,lastScene);tailTime=performance.now();schedule();
      return;
    }
    // Resume at the selected frame even if the user just dragged the ruler.
    const target=(scene-plateOrigin)*2;
    if(Math.abs(plate.currentTime-target)>.009)plate.currentTime=target;
    plate.playbackRate=.625;
    plate.play().catch(()=>{
      if(id!==run)return;
      takeOver();
    });
    schedule();
  };
  beginAt=performance.now()+delay;
  if(delay>0)autoStart=setTimeout(begin,delay);
  else begin();
}
function runProjection(now){
  if(tailTime===null){
    const frame=plateOrigin+plate.currentTime*.5;

    if(plate.readyState>=1)scene=clamp(frame,1,6);
    if(plate.ended){tailFrom=6;tailTime=now}
  }else{
    // Pause briefly for reading on each complete spread, then turn the page.
    let elapsed=now-tailTime;
    for(let from=tailFrom;from<lastScene;){
      const to=Math.floor(from)+1;
      const rest=from%1===0?(from===6?3400:2550):0;
      const span=2350*(to-from);
      scene=mix(from,to,ease(rest,rest+span,elapsed));
      if(elapsed<rest+span)break;
      elapsed-=rest+span;from=to;
    }
  }
  window.scrollTo({top:(scene-1)*stride,behavior:'instant'});
  compose();
  if(scene>=lastScene)takeOver();
  else if(tailTime!==null||(!plate.paused&&!plateWait&&!heldSpread))schedule();
}
plate.addEventListener('ended',()=>{if(automatic){clearPlateWait();schedule()}});
plate.addEventListener('playing',()=>{
  if(!automatic||hold){plate.pause();return}
  clearPlateWait();
  bench.classList.add('ready');
  schedule();
});
function toggleTour(){
  if(automatic==='tour'){takeOver();return}
  if(scene>=lastScene-.001){rewind();return}
  project('tour');
}
tour.onclick=toggleTour;
// Never trap wheel or touch input. A press of Pause is handled by the
// button itself, not the capture handler that would immediately restart it.
function interrupt(event){
  if(navigationInput(event))return;
  destination=null;
  if(!automatic)return;
  if(event.type!=='wheel'&&tour.contains(event.target))return;

  takeOver();
}
for(const type of ['wheel','touchstart','pointerdown']){
  addEventListener(type,interrupt,{passive:true,capture:true});
}
scale.addEventListener('input',()=>move(scale.valueAsNumber,true));
scale.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  const dir={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-1,PageUp:1}[e.key];
  if(!dir)return;
  e.preventDefault();e.stopPropagation();
  move(clamp(dir>0?Math.floor(scene+.04)+1:Math.ceil(scene-.04)-1,1,lastScene),true);
});

function prepare(){
  if(!reelFile&&!requested&&!lite&&tall&&!query.has('hq')&&waitTotal>=1300){
    lite=true;fps=30;
  }
  const src=isPlatePC()?'/drawing/paper'+(lite?'-small':'')+'.mp4?v=etch1':'/vertical'+(lite?'-small':'')+'.mp4?v=etch1';
  const stillsOnly=reduce.matches&&!automatic;
  if(reelFile===src&&plate.hasAttribute('src')!==stillsOnly)return;
  if(automatic&&reelFile&&reelFile!==src&&!hold)takeOver();
  reelFile=src;decodedPaper=-1;
  bench.classList.remove('ready');
  clearSeekDelay();
  preparePaper();
  if(stillsOnly){
    if(plate.hasAttribute('src')){plate.removeAttribute('src');plate.load()}
    return;
  }
  plate.preload='auto';plate.src=src;
  plate.load();
}
function clearSeekDelay(){
  clearTimeout(seekTimer);seekTimer=0;lateSeek=false;
}
function syncPlate(){
  if(!reelFile||plate.error||plate.readyState<1||plate.seeking)return;
  if(tall&&plate.readyState>=2){
    decodedPaper=plate.currentTime*.5;
    if(Math.abs(decodedPaper-Math.min(6,scene))<.04)clearSeekDelay();
    bench.classList.add('ready');
  }
  if(automatic&&!hold){if(plate.readyState>=2)bench.classList.add('ready');return}
  // Each interval uses 120 separate exposures. Keep only the newest requested frame.
  const target=Math.round((Math.min(scene,6)-plateOrigin)*fps*2)/fps;
  if(Math.abs(plate.currentTime-target)>.49/fps){
    if(portable()&&plate.readyState>=2)paperMotion.show(scene);
    plate.currentTime=target;
    if(!seekTimer)seekTimer=setTimeout(()=>{lateSeek=true;refreshPaper()},220);
    return;
  }
  if(plate.readyState>=2){clearSeekDelay();bench.classList.add('ready');refreshPaper()}
}
plate.addEventListener('loadedmetadata',syncPlate);
plate.addEventListener('loadeddata',()=>{syncPlate();refreshPaper()});
plate.addEventListener('playing',refreshPaper);
for(const event of ['seeked','canplay']){
  plate.addEventListener(event,()=>{
    syncPlate();refreshPaper();
  });
}
function visible(el,on){
  if(!on&&el.style.visibility==='hidden')return false;
  el.style.visibility=on?'visible':'hidden';
  if(!on){el.style.opacity=0;el.inert=true}
  return on;
}
// All nine spreads share a reading position on handheld screens. Finish
// the type dissolve independently of the camera, thumb and progress ruler.
// The optical handoff and continuous playback retain their original timing.
function readingMode(){
  return landed&&!automatic&&(tall||W<=1009);
}
let titleFrame=1,titleTime=0;
function titlePosition(p){
  const now=performance.now(), step=Math.min(32,now-titleTime)*.006;
  titleTime=now;
  if(!readingMode()||reduce.matches)return titleFrame=p;
  const at=Math.round(p);
  const target=clamp(p,at-.17,at+.17);
  if(Math.abs(p-titleFrame)>.48||Math.abs(target-titleFrame)<=step)return titleFrame=target;
  titleFrame+=Math.sign(target-titleFrame)*step;
  schedule();
  return titleFrame;
}
function drawTitle(node,p){
  const n=Number(node.dataset.place),rel=p-n;
  const entry=n===1?.52:n===6?5.49:n===7?6.44:n-.49;
  const exit=n===1?1.52:n===6?6.54:n===lastScene?lastScene+1:n===5?5.47:n+.49;
  const incoming=ease(entry,n===6?5.79:n-.17,p);
  const outgoing=ease(n===6?6.27:n+.17,exit,p);
  const alpha=incoming*(1-outgoing);
  if(!visible(node,alpha>.002))return;
  // A link may only be operated on the one readable page.
  node.inert=readingMode()?(Math.round(scene)!==n||alpha<.6):alpha<(n===6?.08:.4);
  if(n===1&&readingMode()&&!tall&&registration){
    origin.style.setProperty('--research-title',f(alpha));
  }
  // Keep the list almost still while its type finishes dissolving.
  const z=(outgoing+incoming-1)*(n===6&&readingMode() ? .16 : 1);
  const hero=n===1||n>=7;
  const dx=hero||reduce.matches?0:(tall?.008:.047)*(n%2?1:-1)*W*z;
  const dy=reduce.matches?0:-H*(tall?.065:.043)*z;
  const s=reduce.matches?1:1+(hero?.15:.085)*z;
  node.style.filter=Math.abs(z)<.05?'none':'blur('+f(z*z*5)+'px)';
  setLayer(node,alpha,'translate3d(calc('+(hero?'-50%':'0%')+' + '+f(dx)+'px),calc(-50% + '+f(dy)+'px),0) scale('+f(s)+')');
}
// The three instruments share one camera and one scroll timebase. The last
// exposure is at 5.5 s, not at duration (which includes its display time).
const toolPlate=$('#tool-plate'), kinetic=$('#kinetic');
const toolMotion=projector(kinetic,true);
const continuumStart=6.25, continuumEnd=9;
let instrumentTall=null;
const continuumURL=()=>'/drawing/continuum'+(tall?'-mobile':'')+(lite?'-small':'')+'.mp4?v=press2';
let wanted=0, exposed=-1, requested=false, failed=false, delayCheck=0;
const proofs=new Map();
let currentProof=null;

function preferStill(){
  const at=clamp(Math.round(scene),7,9);
  const id=(tall?'m':'t')+at;
  let image=proofs.get(id);
  if(!image){
    image=new Image();
    image.alt='';image.decoding='async';
    image.onload=()=>{if(currentProof===image)presentProof(image)};
    proofs.set(id,image);
    image.src='/drawing/continuum-'+(tall?'mobile-'+at+'.webp':at+'.jpg')+'?v=press2';
  }
  if(portable()&&currentProof!==image){
    toolPlate.querySelector('img:not(.print-base)')?.remove();
    toolPlate.classList.remove('exposed');
  }
  currentProof=image;
  if(image.complete&&image.naturalWidth&&image.parentNode!==toolPlate)presentProof(image);
}
function presentProof(image){
  const previous=toolPlate.querySelector('img:not(.print-base)');
  if(previous!==image){
    if(previous)previous.replaceWith(image);
    else kinetic.before(image);
  }
  toolPlate.classList.remove('exposed');
}
function checkForDelay(){
  delayCheck=0;
  if(landed&&scene>continuumStart&&Math.abs(wanted-exposed)>fps*.35)preferStill();
}
function seekInstrument(){
  if(!landed||scene<5.1||reduce.matches||failed||!requested)return;
  // Only one seek at a time. The decoder can always finish its current frame,
  // even if the scroll direction reverses while it is working.
  if(kinetic.readyState<1||kinetic.seeking)return;
  const at=Math.round(kinetic.currentTime*fps);
  if(kinetic.readyState>=2){
    exposed=at;
    if(delayCheck){clearTimeout(delayCheck);delayCheck=0}
    // A quick seek drops readyState briefly. Never toggle a visible frame
    // off for that reason, or the first plate will flash between exposures.
    if(!portable()&&Math.abs(at-wanted)<=fps*.12){
      currentProof=null;
      toolPlate.classList.add('exposed');
    }
  }
  if(portable())toolMotion.show(scene);
  if(underdrawing)registerInstrument(scene);
  if(at!==wanted){
    kinetic.currentTime=wanted/fps;
    if(!delayCheck)delayCheck=setTimeout(checkForDelay,280);
  }
}
for(const event of ['loadedmetadata','loadeddata','seeked','canplay']){
  kinetic.addEventListener(event,seekInstrument);
}
kinetic.addEventListener('error',()=>{
  if(!requested)return;
  failed=true;toolMotion.clear();
  toolPlate.classList.remove('exposed');
  if(landed&&scene>continuumStart)preferStill();
  if(underdrawing)registerInstrument(scene);
});
function showInstrument(p){
  // Release the previous crop only when the camera actually changes.
  // A browser toolbar resize must never restart the stream.
  if(instrumentTall!==tall){
    if(instrumentTall!==null){
      requested=failed=false;
      clearTimeout(delayCheck);delayCheck=0;exposed=-1;
      currentProof=null;
      toolMotion.retire();baseTool(0);
      toolPlate.querySelector('img:not(.print-base)')?.remove();
      toolPlate.classList.remove('exposed');
      if(kinetic.hasAttribute('src')){kinetic.removeAttribute('src');kinetic.load()}
    }
    instrumentTall=tall;
  }
  const opacity=readingMode()?ease(6.395,6.68,p):ease(6.365,6.78,p);
  if(visible(toolPlate,opacity>.0001))toolPlate.style.opacity=f(opacity);
  if(p<=continuumStart)toolMotion.clear();
  if(p<5.1)return;
  baseTool(p>continuumStart?clamp(Math.round(p),7,9):0);
  wanted=Math.round((clamp(p,continuumStart,continuumEnd)-continuumStart)*2*fps);
  if(p>continuumStart&&(portable()||reduce.matches||failed||!toolPlate.classList.contains('exposed')))preferStill();
  if(portable()&&(kinetic.seeking||kinetic.readyState<1))toolMotion.show(p);
  if(reduce.matches||failed)return;
  if(!requested){
    requested=true;
    kinetic.preload='auto';kinetic.src=continuumURL();
    kinetic.load();
  }
  seekInstrument();
}
// The exposed sheet is the instrument's construction drawing. Use the
// original optical() pose, in mm, and the lens projection from folio.metal.
// No observer, second clock, or media request. Reverse the scroll to erase it.
let underdrawing, tracing, ink, plotted='';
function registerInstrument(p){
  const leave=readingMode()?6.74:6.72;
  if(reduce.matches||p<=6.035||p>=leave){
    if(underdrawing){
      underdrawing.remove();
      tracing.width=tracing.height=1;
      underdrawing=tracing=ink=null;plotted='';
    }
    return;
  }
  if(!underdrawing){
    underdrawing=document.createElement('div');
    underdrawing.className='instrument-draft';
    underdrawing.setAttribute('aria-hidden','true');
    tracing=document.createElement('canvas');
    ink=tracing.getContext('2d');
    if(!ink?.setTransform)return;
    underdrawing.append(tracing);
    toolPlate.after(underdrawing);
  }
  if(!ink?.setTransform)return;
  const t=clamp(Math.round((p-6.25)*2*fps),0,2*fps);
  const diameter=tall?Math.min(W*1.11,H*.5)*8/9:Math.max(W*.45,W/H<1.5?W*.65:H);
  const size=Math.min(lite?800:1440,Math.round(diameter*(window.devicePixelRatio||1)));
  // On a slow seek, the mark belongs to the exposed plate, not the next one.
  const live=exposed>=0&&Math.abs(exposed-t)<fps*.19&&!failed;
  const stamp=live?exposed:t;
  const u=6.25+stamp/(fps*2);
  const trace=ease(6.035,6.475,p);
  // A still fallback shows the fully opened instrument at a different angle.
  // Finish the drawing before the still is fully visible.
  const fade=failed?1-ease(6.36,6.515,p):1-ease(6.49,leave,p);
  const key=[stamp,size,tall,Math.round(180*trace),Math.round(150*fade)].join('/');
  if(plotted===key)return;
  plotted=key;
  if(tracing.width!==size)tracing.width=tracing.height=size;
  const ctx=ink;
  ctx.setTransform(size/1000,0,0,size/1000,size/2,size/2);
  ctx.clearRect(-500,-500,1000,1000);
  const a=ease(6.23,7.26,u),zoom=(.48+.116*ease(6.24,6.98,u));
  const rz=-.04+.285*a,ry=-.12-.60*ease(6.33,7.49,u),rx=-.18-.93*a;
  const {cos,sin,PI}=Math, tau=2*PI;
  const c=cos(rz),s=sin(rz),m=cos(ry),n=sin(ry),v=cos(rx),w=sin(rx);
  // Perspective projection of the graduation plane, 6 mm above the base.
  function point(r,angle,move=false){
    const k=angle+.36*a,x=r*cos(k),y=r*sin(k);
    const b=v*y-w*6,d=w*y+v*6,e=m*x+n*d;
    const z=-80+92*a+zoom*(-n*x+m*d);
    const scale=(tall?.981:1)/(1-z/1550);
    const X=(-26+zoom*(c*e-s*b))*scale;
    const Y=(98-115*a+zoom*(s*e+c*b))*scale;
    if(move)ctx.moveTo(X,Y);else ctx.lineTo(X,Y);
  }
  const graphite='#3a4140',copper='#98522a',lead='#1a4747';
  ctx.lineCap='round';
  function stroke(col,width,strength){
    ctx.strokeStyle=col;ctx.lineWidth=width;
    ctx.globalAlpha=strength*fade*ease(6.035,6.22,p);
    ctx.stroke();ctx.beginPath();
  }
  function arc(r,start,span,len){
    let steps=Math.ceil(Math.abs(span)*len*22);
    for(let i=0;i<=steps&&steps;i++)point(r,start+span*len*i/steps,i===0);
  }
  const west=PI+.24, progress=ease(.04,.88,trace);
  ctx.beginPath();
  for(const j of [0,1]){
    const axis=.5*PI*j;
    point(-690,axis,true);point(664,axis);
  }
  stroke(graphite,.86,.39);
  arc(593,west,tau,progress);
  stroke(graphite,1.2,.62);
  arc(579,west,-tau,progress);
  stroke(copper,1.65,.79);
  arc(506,west,tau,ease(.19,.98,trace));
  arc(148,.24,-tau,ease(.4,1,trace));
  stroke(lead,1.1,.56);
  // Twelve jewel seats and the two incomplete scales engraved outside them.
  for(let i=0;i<12;i++){
    let k=PI+i*tau/12;
    if(i>12*progress)break;
    point(512,k,true);point(i%3?624:681,k);
    arc(546,k-.072,.144,1);
  }
  stroke(copper,1.35,.74);
  for(const [r,start,span] of [[651,west,2.18],[621,.24,2.28]]){
    arc(r,start,span,progress);
    for(let i=0;i<=60*progress;i++){
      const k=start+i*span/60;
      point(r+5,k,true);point(r+(i%5?12:23),k);
    }
  }
  stroke(graphite,1,.64);
}
function showPapers(p){
  // All geometry follows the scroll clock, never the settled caption.
  // Land above the heading by mid-turn, then fan the pages out in place.
  const hand=readingMode()&&!reduce.matches;
  const alpha=hand?ease(5.16,5.57,p)*(1-ease(6.452,6.735,p)):
    ease(5.32,5.87,p)*(1-ease(6.478,6.79,p));
  if(!visible(folio,alpha>0))return;
  const zoom=reduce.matches?0:1-(hand?ease(5.06,5.5,p):ease(5.32,5.91,p));
  // Pull towards the upper left, away from the incoming heading. The
  // stationary optical centre is revealed from under the lower edge.
  const travel=reduce.matches?0:(hand?ease(6.245,6.79,p):ease(6.17,6.84,p));
  const x=zoom*(tall?.015:.19)+travel*(tall?-.062:-.374);
  const y=zoom*(tall?.19:.018)+travel*(tall?-.36:-.615);
  const mag=1+1.6*zoom*zoom+.17*travel*travel;
  setLayer(folio,alpha,
    'translate3d(calc(-50% + '+f(x*W)+'px),calc(-50% + '+f(y*H)+'px),0) scale('+f(mag)+')');
  const unfold=hand?p+.33*(1-ease(5.40,6.08,p)):p;
  const turns=[-15,12,-7,3.4],shift=[-12,15,-6,4.2],lift=[-1,-7,-4,4];
  sheets.forEach((page,i)=>{
    const deploy=reduce.matches?1:ease(5.34+i*.065,5.94+i*.035,unfold);
    const a=turns[i]*deploy+(1-deploy)*(i-2)*9-(4+.93*i)*travel;
    const d=1-deploy;
    const sx=shift[i]*deploy+19*(i-1.5)*d;
    const sy=lift[i]*deploy+9*(2-i)*d-2.6*i*travel;
    page.style.transform='translate3d('+f(sx)+'%,'+f(sy)+'%, '+(2*i)+'px) rotateZ('+f(a)+'deg) rotateX('+f((d*52+4)*(1-travel))+'deg)';
    // Fade the stack as a unit so adjacent pages never show through the ink.
    page.style.opacity=hand?'1':f(ease(5.31+i*.055,5.69+i*.06,p));
  });
}
// The first cue is still well after the opening shot. Upgrade only when the
// settled page needs more pixels, never re-request on a reverse scroll.
function cueImages(group){
  const size=tall?(lite?240:408):lite||folioWidth<=408?408:folioWidth<=816?816:1250;
  if(size<=folioLoaded)return;
  loadCovers();
  for(const image of group.querySelectorAll('img[data-src]')){
    const original=image.dataset.src;
    if(image.getAttribute('src')===original)continue;
    if(!folioLoaded&&size<1250){
      image.addEventListener('error',()=>{
        if(image.getAttribute('src')!==original)image.src=original;
      },{once:true});
    }
    image.src=size===240?original.replace('/plates/','/library/figures/').replace('.jpg','-thumb.jpg'):
      size===408?original.replace('/plates/','/art/editions/').replace('.jpg','-408.webp'):
      size===816?original.replace('.jpg','-816.webp'):original;
  }
  folioLoaded=size;
}
function compose(){
  const p=heldSpread||scene;
  if(!landed)return;
  if(p<7)prepare();
  if(p>=(tall&&lite?4.35:3.2)&&p<7.3)cueImages(folio);
  syncPlate();
  frameStudy(p);refreshPaper();registerPlate(p);
  drawGuide(scene);
  const title=titlePosition(p);
  if(visible(bench,p<6.98))bench.style.opacity=f(1-ease(6.31,6.98,p));
  if(visible(edition,p>.27)){
    edition.inert=false;
    edition.style.opacity=1;
    for(const node of labels)drawTitle(node,title);
    showPapers(p);
    showInstrument(p);
    registerInstrument(p);
  }
  cut=p;
}
// Accidental touchpad travel should neither skip Genesis nor displace the
// stamped hexagon when the reel ends. Deliberate scrolling remains native.
const introTravel=h=>clamp(h*.10,64,108);
let driftTimer=0;
function clearDrift(){
  clearTimeout(driftTimer);driftTimer=0;
  if(!landed&&scrollY>0&&scrollY<introTravel(H))window.scrollTo({top:0,behavior:'instant'});
}
function advance(now){
  raf=0;
  if(hold||autoStart)return;
  if(automatic){runProjection(now);return}
  const target=clamp(1+window.scrollY/stride,1,lastScene);
  if(destination!==null&&Math.abs(target-destination)*stride<1)destination=null;
  if(!landed){
    if(scrollY<introTravel(H)){
      clearTimeout(driftTimer);
      if(scrollY>0)driftTimer=setTimeout(clearDrift,300);
      return;
    }
    settle(true);
  }
  const dt=clamp((now-last)/1000,1/144,1/22);
  last=now;
  if(reduce.matches)scene=Math.round(target);
  else scene=mix(scene,target,1-Math.exp(-dt*(13+Math.abs(target-scene)*5)));
  if(Math.abs(target-scene)<.0018)scene=target;
  compose();
  if(!reduce.matches&&scene!==target)schedule();
}
function schedule(){if(!hold&&!raf)raf=requestAnimationFrame(advance)}
function move(to,instant=false){
  const dest=clamp(to,1,lastScene);
  if(automatic)takeOver();
  if(!landed)settle(false,false,dest);
  destination=instant||reduce.matches?null:dest;
  if(destination===null){scene=dest;window.scrollTo({top:stride*(dest-1),behavior:'instant'});compose()}
  else window.scrollTo({top:stride*(dest-1),behavior:'smooth'});
}
function step(dir){
  const cur=clamp(1+scrollY/stride,1,lastScene);
  move(dir===1?Math.floor(cur+.04)+1:Math.ceil(cur-.04)-1);
}
$('#prev').onclick=()=>step(-1);
$('#next').onclick=()=>step(1);
// A deliberate pointer move over a link holds the screening at the index.
$('#catalog').addEventListener('pointermove',e=>{
  if(navigationInput(e))return;
  if(automatic&&e.pointerType==='mouse'&&(e.movementX||e.movementY)&&scene>=5.8&&scene<6.28)takeOver();
});
function settle(skip=false,continueFilm=false,initial=1){
  if(landed)return;
  clearDrift();
  if(skip&&movie.currentTime<handoff&&!reduce.matches){
    skipAnimation=film.animate([{visibility:'visible',opacity:1},{visibility:'visible',opacity:0}],
        {duration:440,easing:'cubic-bezier(.3,0,.2,1)'});
  }
  landed=true;intendPlay=false;drag=false;cancelAnimationFrame(watch);movie.pause();
  origin.classList.add('landed');origin.classList.remove('paused','awake');
  $('#console').inert=true;
  showLight(true);
  film.style.opacity="";movie.release();
  scene=initial;compose();
  if(continueFilm&&screening)project('screening');
  schedule();
}
function skipIntro(){
  settle(true);move(1,true);
}
function wake(event){
  if(landed||(event&&navigationInput(event)))return;
  origin.classList.add('awake');clearTimeout(hide);
  hide=setTimeout(()=>origin.classList.remove('awake'),1560);
}
function currentTime(){
  return drag?reel.valueAsNumber:movie.readyState>=1?movie.currentTime:offset;
}
function describeTime(t){
  const elapsed=Math.floor(clamp(t,0,end));
  const clock=$('#clock');
  const stamp='0:'+String(elapsed).padStart(2,'0')+' / 0:'+end;
  if(clock.textContent!==stamp)clock.textContent=stamp;
  const spoken=language==='ja'?end+'秒中'+elapsed+'秒':elapsed+' of '+end+' seconds';
  if(reel.getAttribute('aria-valuetext')!==spoken)reel.setAttribute('aria-valuetext',spoken);
}
function tick(){
  cancelAnimationFrame(watch);
  if(landed||hold)return;
  const t=currentTime();
  if(t>=end&&movie.rendered&&!drag){settle(false,true);return}
  movie.paint(t);
  if(t>26&&intendPlay)prepare();
  if(drag||movie.paused||origin.matches('.awake,:focus-within')){
    if(!drag)reel.value=t;
    reel.style.setProperty('--pct',f(t/end*100)+'%');describeTime(t);
  }
  if(t>handoff||saving||drag)storyAt(t);
  saving=t>handoff;
  if(!movie.paused&&(movie.rendered||!movie.ended)&&!drag)watch=requestAnimationFrame(tick);
}
function playing(on){
  origin.classList.toggle('playing',on);
  origin.classList.toggle('paused',!on&&!landed);
  control.setAttribute('aria-label',on?copy.pause:copy.play);
  tick();
}
function play(){
  intendPlay=true;
  if(hold||drag||document.hidden)return;
  movie.play().catch(e=>{
    if(e.name!=='AbortError'&&!landed){intendPlay=false;playing(false)}
  });
}
function variant(){return (tall?'portrait':'creation')+(introLite?'-small':'')+'.mp4'}
function start(sec=0,go=true){
  if(sec>=end){settle();return}
  skipAnimation?.cancel();
  for (const el of [$('#brand'),again,next]) el.getAnimations().forEach(a=>a.cancel());
  offset=clamp(sec,0,end);landed=false;film.style.opacity="";
  frameStudy(1);refreshPaper();
  closePage(0);
  presentMast(0);
  origin.classList.remove('landed','paused','buffering');$('#console').inert=false;
  storyAt(offset);
  origin.classList.toggle('paused',!go);
  $('#bench').style.visibility='hidden';steps.inert=true;steps.style.opacity=0;
  for(const child of [...labels,toolPlate,folio])if(child!==labels[0])visible(child,false);
  intendPlay=go;
  if(active!==variant()){
    origin.classList.add('paused');
    film.classList.remove('ready');
    active=variant();movie.src='/sequence/'+active+'?v=press2';movie.load();
  }else if(movie.readyState>=1){
    movie.currentTime=offset;
    if(go)play();else movie.pause();
    tick();
  }
}
function rewind(){
  takeOver();destination=null;scene=1;
  showButton(again,0);showButton(next,0);
  window.scrollTo({top:0,behavior:'instant'});
  again.blur();control.blur();tour.blur();start(0,true);
}
function toggle(){
  if(landed){rewind();return}
  if(movie.paused){play();control.blur()}else{intendPlay=false;movie.pause()}
}
const stall=()=>{
  if(landed)return;
  origin.classList.add('buffering');
  if(waitStart===null&&tall&&!lite&&!reelFile&&intendPlay&&!drag&&!document.hidden&&movie.currentTime>.5&&!movie.seeking)waitStart=performance.now();
};
movie.addEventListener('waiting',stall);
movie.addEventListener('playing',()=>{
  if(waitStart!==null&&!document.hidden&&intendPlay&&!drag)waitTotal+=performance.now()-waitStart;
  waitStart=null;
  origin.classList.remove('buffering');
});
movie.addEventListener('pause',()=>{waitStart=null});
document.addEventListener('visibilitychange',()=>{waitStart=null});
movie.addEventListener('loadedmetadata',()=>{
  if(landed)return;
  movie.currentTime=offset;
  if(intendPlay&&!drag)play();else playing(false);
});
function reveal(){
  if(!movie.seeking&&movie.readyState>=2)
    film.classList.add('ready');
  tick();
}
movie.addEventListener('loadeddata',reveal);
movie.addEventListener('seeked',reveal);
movie.addEventListener('playing',()=>{if(landed||hold||drag||document.hidden||!intendPlay)movie.pause();else{reveal();playing(true)}});
movie.addEventListener('pause',()=>playing(false));
movie.addEventListener('ended',()=>{if(!hold)settle(false,true)});
movie.addEventListener('error',()=>{active='';if(!landed)skipIntro()});
control.onclick=toggle;
$('#skip').onclick=skipIntro;
again.onclick=rewind;
next.onclick=e=>{e.preventDefault();move(scene<.5?1:2)};
film.addEventListener('click',toggle);
reel.addEventListener('pointerdown',()=>{
  resumeAfterDrag=intendPlay;drag=true;movie.pause();
});
// Before metadata arrives, paused is true even for an intended autoplay.
// Preserve the latest explicit time in the same offset used by loadedmetadata.
function seekIntro(t){
  offset=clamp(t,0,end);
  if(movie.readyState>=1)movie.currentTime=offset;
  tick();
}
reel.addEventListener('input',()=>seekIntro(reel.valueAsNumber));
function release(event){
  if(!drag||navigationInput(event))return;
  drag=false;
  if(resumeAfterDrag&&movie.readyState>=1)play();else tick();
  reel.blur();wake();
}
addEventListener('pointerup',release);addEventListener('pointercancel',release);
addEventListener('pointermove',wake,{passive:true});
addEventListener('keydown',e=>{
  if(e.defaultPrevented||navigationInput(e)||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.code==='KeyR'){rewind();return}
  if(e.key==='Tab'){takeOver();wake()}
  if(landed&&e.key==='Escape'){takeOver();return}
  if(landed&&e.code==='Space'&&!e.target.closest('button,a,input')){
    e.preventDefault();
    if(automatic)takeOver();else if(scene>=1)toggleTour();else move(1);
    return;
  }
  if(!landed&&e.target.closest('button,a,input'))return;
  if(!landed){
    if(e.code==='Space'){e.preventDefault();toggle()}
    if(e.key==='Escape')skipIntro();
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();intendPlay=false;movie.pause();
      const times=introFPS;
      const step=(e.key==='ArrowRight'?1:-1)*(e.shiftKey?.5:1/times);
      seekIntro(clamp(Math.round(currentTime()*times)/times+step,0,end-1/times));
    }
  }else if(e.key==='ArrowDown'||e.key==='ArrowUp'||e.code==='PageUp'||e.code==='PageDown'){
    e.preventDefault();step(e.key==='ArrowDown'||e.code==='PageDown'?1:-1);
  }
});
addEventListener('scroll',schedule,{passive:true});
function resize(){
  if(hold)return;
  const lastStep=stride, at=landed?scene:0;
  position();
  if(!landed){
    if(active&&active!==variant())start(currentTime(),intendPlay);
    if(movie.rendered&&movie.paused)movie.paint(currentTime());
    storyAt(currentTime());
  }else{
    if(stride!==lastStep&&Math.abs(at-1-scrollY/stride)>.001)window.scrollTo({top:stride*(at-1),behavior:'instant'});
    schedule();
  }
}
addEventListener('resize',resize);
document.fonts.ready.then(resize);
// A menu pause preserves the projection mode, the logo delay and the timed
// passage beyond the last video frame. It does not hand control to scrolling.
function suspend(){
  if(hold)return;
  clearPlateWait();
  const now=performance.now();
  const animations=story.getAnimations({subtree:true}).filter(a=>a.playState==='running');
  hold={at:now,delay:autoStart?Math.max(0,beginAt-now):0,scroll:scrollY/stride,animations};
  ++run;
  clearTimeout(autoStart);autoStart=0;
  cancelAnimationFrame(raf);raf=0;cancelAnimationFrame(watch);
  if(drag){drag=false;intendPlay=resumeAfterDrag}
  if(!movie.paused)movie.pause();
  if(!plate.paused)plate.pause();
  for(const animation of animations)animation.pause();
  window.scrollTo({top:scrollY,behavior:'instant'});
}
function resume(){
  if(!hold)return;
  const {at,delay,scroll,animations}=hold;
  position();
  if(landed)compose();
  hold=null;
  for(const animation of animations)if(animation.playState==='paused')animation.play();
  window.scrollTo({top:landed?stride*scroll:0,behavior:'instant'});
  if(!landed){
    if(movie.ended)settle(false,true);
    else if(active!==variant())start(currentTime(),intendPlay);
    else if(intendPlay&&movie.readyState>=1)play();
    else tick();
  }else if(tailTime!==null){
    tailTime+=performance.now()-at;
    schedule();
  }else if(automatic)startProjection(delay);
  else if(destination!==null)move(destination);
  else schedule();
}

// Back and explicit return links show the frame that led to the next page.
// Keep a fractional position as well as a readable chapter for in-between frames.
function checkpoint(){
  return landed?{scene,filmTime:null}:{scene:null,filmTime:Math.min(currentTime(),end)};
}
function snapshot(){
  const url=new URL('/',location.href);
  url.searchParams.set('lang',language);
  if(phone)url.searchParams.set('view','portrait');
  if(query.has('lite'))url.searchParams.set('lite','1');
  if(screening)url.searchParams.set('screening','1');
  const {scene,filmTime}=checkpoint();
  if(scene!==null){
    const index=Math.round(scene);
    if(scene!==index)url.searchParams.set('scene',String(scene));
    url.hash=stops[index];
  }else{
    url.searchParams.set('t',String(filmTime));
    url.searchParams.set('still','1');
  }
  return url.pathname+url.search+url.hash;
}
function remember(){
  history.replaceState({...history.state,...checkpoint()},'');
}
function restore(state){
  if(Number.isFinite(state?.scene))move(state.scene,true);
  else if(Number.isFinite(state?.filmTime)){
    window.scrollTo({top:0,behavior:'instant'});
    start(state.filmTime,false);
    playing(false);
  }
}
window.uclFilm={suspend,resume,snapshot,setLanguage,rewind};
addEventListener('click',e=>{
  if(e.target.closest?.('a[href]')&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey)remember();
},{capture:true});
addEventListener('pagehide',e=>{
  remember();
  paperMotion.clear();toolMotion.clear();
  if(e.persisted){
    suspend();
    takeOver();intendPlay=false;destination=null;
  }
});
addEventListener('pageshow',e=>{
  if(!e.persisted)return;
  resume();
  restore(history.state);
});
reduce.addEventListener('change',()=>{
  if(reduce.matches){
    takeOver();
    if(!landed)skipIntro();
    prepare();
    if(requested){
      clearTimeout(delayCheck);delayCheck=0;
      requested=false;exposed=-1;
      toolPlate.classList.remove('exposed');
      kinetic.removeAttribute('src');kinetic.load();
    }
  }
  resize();
});
document.addEventListener('visibilitychange',()=>{
 paperMotion.clear();toolMotion.clear();
 if(hold)return;
 if(landed&&!document.hidden)resize();
 if(automatic&&document.hidden)takeOver();
 if(document.hidden&&!movie.paused){intendPlay=true;movie.pause()}
 if(!document.hidden&&intendPlay&&!landed)play();
});
addEventListener('hashchange',()=>{if(chapter()>=0)move(chapter())});
position();
setLanguage(document.documentElement.lang);
const fractional=Number(query.get('scene'));
if(performance.getEntriesByType('navigation')[0]?.type==='back_forward'&&
   (Number.isFinite(history.state?.scene)||Number.isFinite(history.state?.filmTime))){
  restore(history.state);
}else if(chapter()>=0){
  move(Math.round(fractional)===chapter()?fractional:chapter(),true);
}else if(reduce.matches&&!query.has('t')){
  move(1,true);
}else if(startAt===end){
  settle(false,true);
}else{
  window.scrollTo({top:0,behavior:'instant'});
  start(startAt,!query.has('still'));
}
})();
