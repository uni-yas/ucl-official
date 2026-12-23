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
 function draw(at,force=false){
  if(!live||!prepared||landed)return;
  const tick=performance.now();
  if(!force&&running&&tick<deadline-1.4)return;
  if(!force&&running&&lastDraw>0){
   intervals.push(tick-lastDraw);
   if(intervals.length===42){
    const q=intervals.sort((a,b)=>a-b);
    if(q[27]>24 && level>0)level--;
    else if(q[37]<19.6&&level<3)level++;
    intervals.length=0;
   }
  }
  lastDraw=tick;
  deadline=(deadline&&tick-deadline<14?deadline:tick)+1000/60;
  const t=at-first;
  const still=!running&&!drag;
  const maxArea=still?(t<12.67?3686400:8294400):drag?1440000:[518400,1440000,2073600,3686400][level];
  const dpr=still&&query.get('quality')==='4k'?Math.min(3840/W,2560/H):
    Math.min(Math.max(devicePixelRatio,still?2:1.4),Math.sqrt(maxArea/(W*H)),4096/W,2304/H);
  const w=Math.round(W*dpr), h=Math.round(H*dpr);
  const key=still?[at,w,h].join('/'):'';
  if(key&&key===frozen&&!layer.hidden)return;
  frozen=key;
  try{engine.draw(t,w,h,still?1.16:[.61,.89,1,1.16][level])}catch(e){fallback(e);return}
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
   phase.style.clipPath='inset(0 '+(50-50*smooth(.01,.77,t))+'%)';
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
  if(landed)return;
  offset=pos;video.src=source;nativeReady=true;video.load();
 }
 function prepareGPU(){
  if(loading)return loading;
  loading=(async()=>{
   gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'high-performance'});
   if(!gl)throw Error('WebGL2');
   canvas.addEventListener('webglcontextlost',()=>fallback('GPU context lost'),{once:true});
   const mod=await import('/optical/engine.js');
   engine=await mod.build(gl);
   if(clock<21.88)engine.draw(.02,288,162,.7);
   engine.draw(5.82,288,162,.7);
   const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
   const until=performance.now()+1800;
   if(fence){
    while(!document.hidden&&performance.now()<until&&gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
     await new Promise(requestAnimationFrame);
    gl.deleteSync(fence);
   }
   prepared=true;
   if(landed)engine.release();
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
    if(!landed&&onScreen())draw(clock,true);
    signal('pause');
   }else{running=false;video.pause()}
  },
  paint(t){
   if(enabled&&!live&&t>14.5&&!loading)prepareGPU();
   if(live&&prepared&&t<last)draw(t,!running);
  },
  release(){
   if(engine)engine.release();
   if(meter)finish();
   // Retire the entire optical surface after a skip has faded.
   const retire=()=>{
     if(!landed)return;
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
const lite=useLightStream(origin.clientWidth,origin.clientHeight,connection,navigator.deviceMemory,localPreview);
const fps=lite?30:60, end=33, handoff=30.6, lastScene=9;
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
 "p4": "data:image/jpeg;base64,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",
 "w4": "data:image/jpeg;base64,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",
 "p5": "data:image/jpeg;base64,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",
 "w5": "data:image/jpeg;base64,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",
 "p6": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCAEQAJkDASIAAhEBAxEB/8QAGQABAQEBAQEAAAAAAAAAAAAAAgEAAwQG/8QAGAEBAQEBAQAAAAAAAAAAAAAAAgEAAwT/2gAMAwEAAhADEAAAAPptr4PTWXNrWpMsiKqoK8sD1O3M9DLy59uRRxxvRlnJl015IzVOG2qHOWA9DrzPUy8OPp5h+fOFPqehOZSnSyo5auayoyXXSI6jImjn25lcT1JqUY2USlZbNsSO2yhlluuu0KMoHUm8IiW3qJrqilEpdcztpYdZrNttppLgwVzKhXVSmZSqVSorbMyXXSXamXTQqSwMlc4pL2sQlmylYTK2zk2t01mx10oykoihXPPS1B89dEzlszdspLLdStsLtLDTLJcbJtLEHztYbKsrO1Kk211Qu1Nksl0pjJpOJVRQzYXQrFI2bKbaXXbSmaS3FTU0yg2FVFCqmsKmuLbWXTXXSbSWSzHGo4yyGF9EGJUV0KuzLm1mlO1lOsm0sNhsKEQlhvR80c3zbPSlM7bWaabU7ayKSnbTAoFHbS1cmL1fNMdFzTi01lmm2m2tlkxlkoNMUkhsfLqF1fPp05qmqKy2YKbS7a7bbQozAPkVBQXnyQvofDqx0orPS83YpptrLtdNsTTKOfTkVzOgcRRvTpxbPV80w1zVjxuyo2yJOyMEs5rmEdZF/8QAGxABAQEBAQEBAQAAAAAAAAAAAQAQESAwAkD/2gAIAQEAAT8AwzkFy5nLlzxySfBGBBvLly5ckm5M6QQQQby5nMSbkkzphEeOZzOSYkkklyIIgiPgzjJJciMMPjy5jNyDCIw+PJJnDCIII+aTgaRHh+DOB5PDj5Zm76Pozc+Lj7ZLno+bjc8kfHnhLkeOR83ex/E4YYee+Hy4afHvlm7GET8HO+HDD5Pns4Yb3O/Dut2Pv3FlukOGnp11nCMPg+mbkQ4fVnwYa/FmdIw9Ptm7gxGHzZmbsMRHl9MzM4RDvY+DjM4MMMOHjvlxllzsQw72H2zN+mdIhjTTOy3ZZZ8ERHjuduy3ZZZZ3//EABkRAQEBAQEBAAAAAAAAAAAAAAEAIBAwEf/aAAgBAgEBPwDpBhwEF8w3zhEGXBGHpw8CI8CI08IjwIjTwiNPCI39iI08IjwI8SPEjbwiNPP/xAAaEQEAAwEBAQAAAAAAAAAAAAABACAwEBFA/9oACAEDAQE/AKe0Le0OOBs/I/ExxY4uTgcY4scWNzjG5xy//9k=",
 "t7": "data:image/jpeg;base64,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",
 "t8": "data:image/jpeg;base64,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",
 "t9": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCACQAUADASIAAhEBAxEB/8QAGwAAAwEBAQEBAAAAAAAAAAAAAAECAwQGBQf/xAAYAQEBAQEBAAAAAAAAAAAAAAABAAIDBP/aAAwDAQACEAMQAAAA9EVXj9E2aIqq0g1IzqglVMszRTBpEJMYY95TZoTLaDQjNak5LVFktEOauRznWTXPO0Z1BUlq6rWZt2ioaE2UkzK3OhSOaobcwrNUuzeYdCTZSJUVDHKVlZRrGdZzc5YKDWcbSOK2BbG5dISb+b89PQ1x9WVhI1rBFuiEM0JlbAo1mShENU0FJpS0gVGkjiWZZVkwqBhawMNXTy1+fHmObPp7+b6P3vI93Pr6w5d+XXXi4/oj13L1iklrNuK2Wg1kqWjlpkAJNSKByxhQtMxmXOdAmLlqopgvi68o8Rf3/i9OTeGkbfT+Xwcu9e28H9fO/Wnl9HHpH5SNXrt/nfR6cqc1rIM0JNUNFCYMNsRhKz1zHKbjGlSoUMqXFC4cVC2svl8HpYLyHy/aeUz0XZv84evLPHV18vzPraz7Pt4+zr56cveaEkYKgQNAUgBpy6lAaznScsskakQ51leNUIigRUjGvO8XSrXrPm/WVnyXzf0Dm1eI9T19ms3VLphORLSEZJTqalikqUuWIJCQuUs6IIGyEMVDxq6yqtXmFZCzC01RtRousNdZNJeykp1kBNZIjE6pyU5ci6ipqXJKSM6qYkXEznWilCEmNW86KzMLUzC6L57TZ4vWdSK2WQbzRAmil6G4KslVZmVoswdHBWk5wN5zGdXnKzpiBaU1/8QAIBAAAgEEAwEBAQAAAAAAAAAAAREAAgMEEAUSIDATFP/aAAgBAQABAgA6AAAARpAAXUhdfS6rr1XXqkkYQQdtAAAAAJECKGJERCKKCKJJEeCCEQgEAAApUUQPJCQCUSh8IwiHZCXUBAAaEIEMEEMYB0kkkkRAFDo7RCSEShEpJLJpDFKRgiASXhbMIMSSRCgghOXlYnJ27tJqHUTtpHY+DPgxKH0hKzn3jXi8hZvAsnGgjBMEH0GkR6MG80VVDKAx8yzkmrkc3GgO35b0djZhh9IGXxfooyJSbAq5C3ex6/0/b9v0og0PgdCDRhh9CKV038O9hyqsHMqsAZVvk6+auc3b5HGuiA/Uww6Hszqce9xd7jq7FyW4BXRcqrxbFOOB92YQlGY4wQNEZlNizlcdLVeHcFzAt4tC8n2zDo7egfDpqrq5HM428aMnByOL/jx8DEw7dPwGnttuExsEeCJUMvA4jAARF3HptW6IdvY2fRLJJbYjem4aKbVAMBgGzH6JMEGjo6JJbbbBbbEEfYgGNk+gWYS2zCTUajUS23oRtsQF7bb8NxtwFk1Ekklsl6BbbYqBFTB02+ze22xDDUazV2J8P//EADEQAAICAQMBBgMIAwEAAAAAAAECABEDEiExQQQQIkBRYRMgUCMwMkJScXKBFGChwf/aAAgBAQADPwD/AFehc23+m9B5+2u4JZPeBNQ3lD6AQNhcTGrBcqpkrYNMvaWOIqt+gM1CuKlw1tOIRASB3351hZDTLmz6MiqGHBXeGgDR6hgKYQsVXK3i4V/X2MD+xHI79prZsv6zf9cD5j5naYjgfUjVX5QbhR2KNQ9+ZkoKwRh6ERMnGIj+O4h7O6BzfS/b3mPIoKsCDB1gRBhQ07/8E+zEHfvB5typo1KzG2DeLxGIqgJjUH9REcgNkJN/hX1hayaqaH1K5U/lP/hg/wAdnrxLsRHyZWdjZZoBjWJ1g6QQEiAMQB5u4MmvpHxmzca94KCrwBAoA6tzC3hVhv69ajA7DYbUeP3nalrTl/rQKmQH7bERQs6YuPYdiv8Am5j5kKp2RFPqrztPxcm172MZ5APvGZha1Y84S17RH5FzG42EIBKCzMqGFmKsQaHNxUSriLnTGT1S/wC4Bkyha8Aah/GfBGM6BkwOLVW6eoB5BEwZsbZMDaqq8T7ZBewo9YH7SE1ENdIxvwsOhjjnzZPIr5BEXG5Y0KjZcqgdDtCAMgHSacoLjg2b9oB2gEg6W+ICB7qZiyYM3Zc7gKVLox/K6zPjyclcqGx0JqWQXFpl3BF7GMqje/O0Jfd9rpB2mvtyAcaTAyxcmoBZkoirW52jFmQgbjIZlysjuLp2Dg8z4AC7aLv9rmkV5Devvb7iLriPld3F2QY6ZhkcdxgYURA+qhvFV9h+LmBBXTzR+cMZp4NQgAH5KN19EAEYzcH78+Xv64R3j5//xAAfEQADAAICAgMAAAAAAAAAAAAAAREQMAIhIEEDMUD/2gAIAQIBAT8AJoWIQhNqIJE0zPq+KQlonlx49/XSPkSWUIW5c17HyXJSIZ1SiYhb2QSEhfg6whIWu5pcoWqlzSlKJiEUpcUpSl8P/8QAIxEAAgIABwACAwAAAAAAAAAAAREAAhASICEwQEEDMSJRYf/aAAgBAwEBPwDkcfQeDj1vF7rUY+W10PtEz4bWtt9/3BbdG1LeStTQtmDfzf0Q5kBMh/UyFNQ8A4K+xuEw2/FQ9AvDNCemeIRaVFCMDrWCi0f/2Q==",
 "s0": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCAB0AFIDASIAAhEBAxEB/8QAGQABAQEBAQEAAAAAAAAAAAAAAAECAwQH/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAH/2gAMAwEAAhADEAAAAPodICgAAMiXSLObmOToJ15j1MbMiNZsrwrAsFD09uPYyI1LwrmtKgt1sm+eyCNcO/OuN1DlelOfTdOXoxogjXk9fkrE2Mbg0onr8vqIiNCgBCgAyI0KAAAAyI//xAA2EAABAgUBBQQGCwAAAAAAAAABAAIDERMhUTEEIFJxkRIiQaEQFDJTYtEjQEJDUGGBgpLh8P/aAAgBAQABPwD6w+BCc4ukb/mVF2NnY7pc0k2mSUYLBNpjgZ1+aosEgNobY6X+aZsoBm53aH6hHZ4RnMG/xFASG48kNJCrPwqz8N1Vd2Aqz8BVn6SE1XfgKDFLgdNyJ7DuSMiPBE2VrKZmUCM2Ct5LZz3XkZ3Ih7juSBNpejW4WsiMyUwFMfO62c913PceJtIGFSfjwyjCecdU2ETOZkqA4iqPxFUde8mM7E77kRsftkAuHIrs7RxP/kmjaARNzz+5Sj8TuqlHy7qmQo7/ALwi116vH98nQozdYvmdx8dzHybISyhtEQT0B5Ku8H7JEsKYmZtZjTCJHCzXxCbGe0WDQJ6SQ2mKAZES5IbTFDZgtscbjhCDr2JX0BOo6lCgJSI80HsBsB1VawNuqqw5e2FUh8QVSHxDci3iOt/avjRAznIIXGiBc0zFsqrE/wAFViZ8lViXM/DCHpiQ31HENPRCG/gPRU32mw9FTf7sz5KlEm09g8yFQdr3Zqg7I0VB2Woafgf/xAAUEQEAAAAAAAAAAAAAAAAAAABQ/9oACAECAQE/AEP/xAAUEQEAAAAAAAAAAAAAAAAAAABQ/9oACAEDAQE/AEP/2Q==",
 "s1": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCAB0AFIDASIAAhEBAxEB/8QAGgAAAgMBAQAAAAAAAAAAAAAAAAQBAgMFB//EABUBAQEAAAAAAAAAAAAAAAAAAAAB/9oADAMBAAIQAxAAAAD0QExwUgcFNjUyg2MtCAIso1y6fvzoOnPLaGhORuU2yAInm9Ll0EwWZUaMpLlHVmQAieX1FaUszcSetcXLVNNYsQQRKD6NEXCu+VipWS7CrYARKLyFWKhbXHYxCSHVGiQIlDoFc86AJaMwIjwKM2CAIsBQAAAAAAVAj//EADEQAAEDAgQDBwMEAwAAAAAAAAEAAhEDIRIxQWEQE1EEMlJxgZGhIjBCFCNTYjOi4f/aAAgBAQABPwD7eibT7QHCW1gB/YIjtIn6KoxdXBFnaWlwIqkHUuAKZTrQGP5rRoS4WhP7Of56swnUDkar9NcoXJdeK1TNGk6ABXqWCY0tbBcTueGiwUhM1G+5VF3Z2uk1AR5koVqHjahVo+MIvYLFwXNp+ILm0/GFzafjCBDhIPA5FfiL6IETnsPVdBOW+Sm7ROqrQKh8kHtDe6DfqsTL/QPcrE0/gPcqiZZYRw0WKBIGW5QJEXKuNbiUMX1aX3Kr2rWWWuigoFUJwep4HulbCflZAG5UET/3JXkZyTuqwPMNjkEWnptkUGPOWW65T7W+VSBa24vwORTbxb8lENJAUAlxiyFjBGo0T3w9wa+o3I2hcx2tWruDC5r/AOer/qqVcMsS943hNdiExHDRchjXQaVbQyANVyqeG9GqfNt1DMv0zsvAmtpOmaEEdWwnMY4yWhFrQRJphACZGDD13TS3IHjoha03QjqpCmIVSo5ryA4xZY3H8iuY+9yjUIPeIVF5NMTn14aK+87SsD/CbbFYKmjHbWKwPBjCcx1Va1TMZKLTIQLDE4p9F+3/AH+FRLcAieGikzIRc6ZxOPqVjdHed8rE4wS45jUrtAiq7oIQMg3KmdbwvXVUASwT1PDRaAQoBW3nNkABFtVXdFV8ZWUi1vlW0HzqsL7QHexVHEKYB6nhohB8PwrCRLdMyFaTl8IMcbhsic7FV/8AIYECEJRm6xPscTrbkKiTgE9TxwnqoPVQeqg9Vy5u6J8kaTdvZGi3oPYI0m7ewQEfd//EABQRAQAAAAAAAAAAAAAAAAAAAFD/2gAIAQIBAT8AQ//EABQRAQAAAAAAAAAAAAAAAAAAAFD/2gAIAQMBAT8AQ//Z",
 "s2": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCAB0AFIDASIAAhEBAxEB/8QAGQABAAMBAQAAAAAAAAAAAAAAAAECBAMH/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAH/2gAMAwEAAhADEAAAAPRCCUCUCUCQVEWiVZ2gZGqpyaBS4VEWia1mcxeKjrHMa+mfQVEW59OVcF4Kz2sCSZiSoi2fRwrkkTNReKi+jLqKiLZdOeuSALlHQc92bSQInh3isjVJitqsYm4YdsioiwoAAACoj//EADQQAAEDAQUFBQcFAQAAAAAAAAEAAhEDEhMhMZEgQWGh4QRRUnHRFCIwMjNCckBTgZLB8P/aAAgBAQABPwD48j4FRge0tXs7RkeSPZxjjyCNOk0m0/H8VYoZXgB/FHs7Tv5I9nE5jRUqd3MHPhG3UEY3hamguyruMcRt1HWWyr6rueVf1SfqE6J1V7pBfI4xCa9zPlMGN0Be0Vs7Z5IV6njKoVqhLpeSI2K4imfMKVP8oE96xmJ35qY5qd4VAgl2xWe0ywgiI3IhvidorLPE7RWWYQXaIXYGNsmVd9njM6q6onKdU2m1kxOxUn3iGUy6RmUS7GKNPLxD0Uv/AGaX9h6JoZZFpjAe4QVFPubyUUtwahYblZEq03vGxVZ7xcS0BWWj72gKwcrbZRpgVIc4eSilH1Ci2lverNF33yhSpPkB2xVc5lRwExhGCNWphJPlHRXlTDE6dEX1Dk46dFeVB9x06K2/xHTorypjidOiD6lom0djtECo4TMRAUNxBO/gpAIgAGeAW+ZCw4bs0IghCIzELTYr2RVwnigePGf+KkKchPDPqm1C2PlOO8T/AKrzDAN0Hqr044NkcB6q9gZMy7hsdoMVXps5eYRnkjJxXvDOVuWJInuGyWMcZLQrqn4ArtkRZCuqczYCYxoyEfof/8QAFBEBAAAAAAAAAAAAAAAAAAAAUP/aAAgBAgEBPwBD/8QAFBEBAAAAAAAAAAAAAAAAAAAAUP/aAAgBAwEBPwBD/9k=",
 "s3": "data:image/jpeg;base64,/9j/2wBDAA8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////2wBDAQ8PDw8QDxETExEYGhcaGCQhHh4hJDYmKSYpJjZSMzwzMzwzUkhXR0JHV0iCZlpaZoKWfnd+lrWiorXk2eT/////wgARCAB0AFIDASIAAhEBAxEB/8QAGgABAQEBAQEBAAAAAAAAAAAAAAQBAgMFB//EABUBAQEAAAAAAAAAAAAAAAAAAAAB/9oADAMBAAIQAxAAAAD9EAAAAByI6Fc+PvweIN9d06ByI6J6oyMVZMK+ohajsORHUtUteO4N3AYNv+f9A5Eb4+sdentKK3gPfZ9KUnudCEdkVGabgD0OKvCkCEV6oF4gXiBeIKvUciNBoAAAORL/AP/EADYQAAEDAgIHBwIEBwAAAAAAAAEAAhEDIRLhEyIxQVFxoRAgQlJhgZEEMyRAU6JicpLB0fDx/9oACAEBAAE/APzD3PaRFMkc4RpVSTDKlj5lgqxGB59MQlFlQSMNTb51oqkDUqb74wmOqaoNMwNskHvOcWxDSeSxu/SqfCIql04Xi/qFhqgmNJ1Qe6BLH/Ca+SNVw5jvvY1yqU6LATjdG8lxTBRe2GvmBuctGwEQTb171Wo4OwgxabLSPtrH5WkePGflaRx8Z+VjeADiIkcQjUeCdc/K0lQmMZ4bUKj5GudvHuV5NT2XBXEBBXKuZ6bVGxDa08T3K0Y+QBUCy4KRvVoUiSOKMfMJsYm8x2kw0mJTyDU+w8kRcBWMfhqo9loqZ8K0bOC0TOC0TOCaxrZgdx/23ckHfxbuOaDj5uuam0Yr880GVT4Xbf8Ad6wVfK6ff/KwVgdjtg2/9QbVvha7fE3/ALrBV3h2zjmqGNrTiBBnf2OMMcfRTLjrdc1jM3PXNAne7rmiT57880HG0u65rFAu792axG+t1zQdxcT75r6Z0NcTcz2OALHSYspuNafWc1I49c1i2365rFYyd/HNF1jrdc1Ig3mI35rFSg6rp/nWOlGx39a+ndTgkT7mex/23H0WKI1uuamIh3Xh7rFY3/dmpMjW9pzRcRv65q439c1igC/XNC+/lfNfTOhrrzfvjvAqVKlSpUlSpUns/8QAFBEBAAAAAAAAAAAAAAAAAAAAUP/aAAgBAgEBPwBD/8QAFBEBAAAAAAAAAAAAAAAAAAAAUP/aAAgBAwEBPwBD/9k="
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
function loadPrints(){
 const kind=tall?'p':'w';
 for(let n=1;n<=(tall?6:5);++n)still(kind+n);
 if(!backing.has('s0')){
   for(let n=7;n<=9;++n)still('t'+n);
   sheets.forEach((page,i)=>{
     const cover=page.querySelector('img'),copy=still('s'+i);
     cover.addEventListener('load',()=>page.classList.add('complete'));
     cover.addEventListener('error',()=>page.classList.remove('complete'));
     if(cover.naturalWidth)page.classList.add('complete');
     page.prepend(copy);
   });
 }
 if(!tall||prints.hasAttribute('src'))return;
 prints.fetchPriority='high';
 prints.onload=()=>{if(!hold&&tall)refreshPaper()};
 prints.src='/phone-prints.webp';
 imprint.className='study';imprint.alt='';
 imprint.onload=()=>{if(!hold&&tall)refreshPaper()};
}
function basePaper(p){
 const n=clamp(Math.round(p),1,6);
 const image=portable()&&p<6.98&&(tall||n<6)?still((tall?'p':'w')+n):null;
 if(image===backingPlate)return;
 if(backingPlate)backingPlate.remove();
 backingPlate=image;
 if(image){
   image.className='study print-base';
   sheet.before(image);
 }
}
function baseTool(n){
 const image=portable()&&n?still('t'+n):null;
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
function study(n,priority){
 let image=studies.get(n);
 if(!image){
   image=new Image();
   image.alt='';image.className='study';image.decoding='async';
   image.fetchPriority=priority;
   studies.set(n,image);
   image.onload=refreshPaper;
   image.src='/drawing/study-'+n+'.webp';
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
 const p=landed?scene:1, n=Math.min(5,Math.round(p));
 const stopped=!automatic&&Math.abs(p-n)*2*fps<.5;
 const missing=!bench.classList.contains('ready')||lateSeek;
 // A slow or failed decoder must not erase the illustration behind the question.
 // Only one high-resolution study is on the page. Warm the next while reading.
 let proof=null;
 if(plateOrigin&&p<5.57){
   if(n>=2&&(portable()||missing||reduce.matches||stopped&&!lite))proof=study(n,'high');
   if(landed&&!lite&&n<5&&!reduce.matches)study(n+1,'low');
 }
 basePaper(p);
 if(tall)proof=portraitFrame(p);
 displayStudy(proof);
 paperMotion.show(p);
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
 if(tall&&!imprint.hasAttribute('src'))imprint.src='/vertical.jpg?v=ink1';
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
    swipe:'Swipe up to explore',scroll:'Scroll to explore'
  },
  ja:{
    places:['研究','グラフ理論','量子力学','計算科学','独自研究','公開論文','技術','ソリューション','コラボレーション'],
    film:'始まり、無限、秩序、揺らぎ、普遍性、結晶化。微細な世界がUCLのシンボルへと変わっていきます。',
    controls:'映像の操作',time:'再生位置',skip:'スキップ',skipLabel:'映像をスキップ',
    play:'再生',pause:'一時停止',replay:'リプレイ',restart:'最初から再生',auto:'自動再生',
    explore:'映像の操作',scenes:'場面を選ぶ',prev:'前の場面',next:'次の場面',
    swipe:'上にスワイプして進む',scroll:'スクロールして進む'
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
  inviteText();
  describeTime(currentTime());
  describeTour(uiMode);
  scale.setAttribute('aria-valuetext',copy.places[Math.round(clamp(scene,1,lastScene))-1]);
}
function inviteText(){
  const swipe=touch.matches||phone;
  next.classList.toggle('up',swipe);
  next.querySelector('span').textContent=swipe?copy.swipe:copy.scroll;
}
function describeTour(mode){
  const caption=mode==='running'?copy.pause:mode==='finished'?copy.replay:copy.auto;
  tour.querySelector('span').textContent=caption;
  tour.setAttribute('aria-label',mode==='finished'?copy.restart:caption);
}
touch.addEventListener('change',inviteText);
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
function takeOver(){
  if(!automatic)return;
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

    scene=Math.min(6,frame);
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
  else if(!plate.paused||tailTime!==null)schedule();
}
plate.addEventListener('ended',()=>{if(automatic)schedule()});
plate.addEventListener('playing',()=>{
  if(!automatic||hold){plate.pause();return}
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
  const src=isPlatePC()?'/drawing/paper'+(lite?'-small':'')+'.mp4?v=graphite2':'/vertical'+(lite?'-small':'')+'.mp4?v=ink1';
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
const continuumURL='/drawing/continuum'+(lite?'-small':'')+'.mp4?v=escapement3';
let wanted=0, exposed=-1, requested=false, failed=false, delayCheck=0;
const proofs=new Map();
let currentProof=null;

function preferStill(){
  const at=clamp(Math.round(scene),7,9);
  let image=proofs.get(at);
  if(!image){
    image=new Image();
    image.alt='';image.decoding='async';
    image.onload=()=>{if(currentProof===image)presentProof(image)};
    proofs.set(at,image);
    image.src='/drawing/continuum-'+at+'.jpg';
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
  if(at!==wanted){
    kinetic.currentTime=wanted/fps;
    if(!delayCheck)delayCheck=setTimeout(checkForDelay,280);
  }
}
for(const event of ['loadedmetadata','loadeddata','seeked','canplay']){
  kinetic.addEventListener(event,seekInstrument);
}
kinetic.addEventListener('error',()=>{
  failed=true;toolMotion.clear();
  toolPlate.classList.remove('exposed');
  if(landed&&scene>continuumStart)preferStill();
});
function showInstrument(p){
  const opacity=readingMode()?ease(6.36,6.68,p):ease(continuumStart,6.78,p);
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
    kinetic.preload='auto';kinetic.src=continuumURL;
    kinetic.load();
  }
  seekInstrument();
}
function showPapers(p){
  // All geometry follows the scroll clock, never the settled caption.
  // Land above the heading by mid-turn, then fan the pages out in place.
  const hand=readingMode()&&!reduce.matches;
  const alpha=hand?ease(5.16,5.57,p)*(1-ease(6.36,6.68,p)):
    ease(5.32,5.87,p)*(1-ease(6.24,6.93,p));
  if(!visible(folio,alpha>0))return;
  const zoom=reduce.matches?0:1-(hand?ease(5.06,5.5,p):ease(5.32,5.91,p));
  const travel=reduce.matches?0:(hand?ease(6.45,6.94,p):ease(6.27,6.93,p));
  const x=zoom*(tall?.015:.19)+travel*(tall?.01:.21);
  const y=zoom*(tall?.19:.018)+travel*(tall?.37:.12);
  const mag=1+1.6*zoom*zoom+3.4*travel*travel;
  setLayer(folio,alpha,
    'translate3d(calc(-50% + '+f(x*W)+'px),calc(-50% + '+f(y*H)+'px),0) scale('+f(mag)+')');
  const unfold=hand?p+.33*(1-ease(5.40,6.08,p)):p;
  const turns=[-15,12,-7,3.4],shift=[-12,15,-6,4.2],lift=[-1,-7,-4,4];
  sheets.forEach((page,i)=>{
    const deploy=reduce.matches?1:ease(5.34+i*.065,5.94+i*.035,unfold);
    const a=turns[i]*deploy+(1-deploy)*(i-2)*9-3*travel;
    const d=1-deploy;
    const sx=shift[i]*deploy+19*(i-1.5)*d;
    const sy=lift[i]*deploy+9*(2-i)*d;
    page.style.transform='translate3d('+f(sx)+'%,'+f(sy)+'%, '+(2*i)+'px) rotateZ('+f(a)+'deg) rotateX('+f((d*52+4)*(1-travel))+'deg)';
    // Fade the stack as a unit so adjacent pages never show through the ink.
    page.style.opacity=hand?'1':f(ease(5.31+i*.055,5.69+i*.06,p));
  });
}
// Do not compete with the opening shot for network or image decode time.
function cueImages(group){
  for(const image of group.querySelectorAll('img[data-src]')){
    const original=image.dataset.src;
    if(tall&&lite&&group===folio){
      // The small cover still exceeds the physical width on low-data phones.
      image.addEventListener('error',()=>{image.src=original},{once:true});
      image.src=original.replace('/plates/','/library/figures/').replace('.jpg','-thumb.jpg');
    }else image.src=original;
    image.removeAttribute('data-src');
  }
}
function compose(){
  const p=scene;
  if(!landed)return;
  if(p<7)prepare();
  if(p>=(tall&&lite?4.35:3.2)&&p<7.3&&!folio.dataset.cued){cueImages(folio);folio.dataset.cued='1'}
  syncPlate();
  frameStudy(p);refreshPaper();registerPlate(p);
  drawGuide(p);
  const title=titlePosition(p);
  if(visible(bench,p<6.98))bench.style.opacity=f(1-ease(6.31,6.98,p));
  if(visible(edition,p>.27)){
    edition.inert=false;
    edition.style.opacity=1;
    for(const node of labels)drawTitle(node,title);
    showPapers(p);
    showInstrument(p);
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
  if(hold)return;
  movie.play().catch(e=>{
    if(e.name!=='AbortError'&&!landed){intendPlay=false;playing(false)}
  });
}
function variant(){return (tall?'portrait':'creation')+(lite?'-small':'')+'.mp4'}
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
    active=variant();movie.src='/sequence/'+active;movie.load();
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
const stall=()=>{if(!landed)origin.classList.add('buffering')};
movie.addEventListener('waiting',stall);
movie.addEventListener('playing',()=>origin.classList.remove('buffering'));
movie.addEventListener('loadedmetadata',()=>{
  if(landed)return;
  movie.currentTime=offset;
  if(intendPlay)play();else playing(false);
});
function reveal(){
  if(!movie.seeking&&movie.readyState>=2)
    film.classList.add('ready');
  tick();
}
movie.addEventListener('loadeddata',reveal);
movie.addEventListener('seeked',reveal);
movie.addEventListener('playing',()=>{if(landed||hold)movie.pause();else{reveal();playing(true)}});
movie.addEventListener('pause',()=>playing(false));
movie.addEventListener('ended',()=>{if(!hold)settle(false,true)});
movie.addEventListener('error',()=>{active='';if(!landed)skipIntro()});
control.onclick=toggle;
$('#skip').onclick=skipIntro;
again.onclick=rewind;
next.onclick=e=>{e.preventDefault();move(scene<.5?1:2)};
film.addEventListener('click',toggle);
reel.addEventListener('pointerdown',()=>{
  resumeAfterDrag=!movie.paused;drag=true;movie.pause();
});
reel.addEventListener('input',()=>{
  movie.currentTime=Math.min(end,reel.valueAsNumber);tick();
});
function release(event){
  if(!drag||navigationInput(event))return;
  drag=false;if(resumeAfterDrag)play();else tick();reel.blur();wake();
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
      const times=fps;
      const step=(e.key==='ArrowRight'?1:-1)*(e.shiftKey?.5:1/times);
      movie.currentTime=clamp(Math.round(movie.currentTime*times)/times+step,0,end-1/times);
      tick();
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
