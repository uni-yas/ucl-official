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
  failed=true;live=false;enabled=false;prepared=false;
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
   const retire=()=>{if(landed){layer.hidden=true;canvas.width=canvas.height=1;frozen=''}};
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
  if(tall)loadPrints();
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
// The engraved atlas is independent of the GPU. Keep it in split windows too.
// One small contact sheet for portrait screens, using the actual rest
// frames of both seekable films. No requests or canvases on desktop.
const prints=new Image(), miniature=new Image(), imprint=new Image();
let sourcePrint=null;
let inkReady=false, inkFailed=false, decodedPaper=-1;
let paperPreview, instrumentPreview;
function loadPrints(){
 if(prints.hasAttribute('src'))return;
 prints.fetchPriority='high';
 function use(image){
   if(sourcePrint===prints)return;
   sourcePrint=image;
   inkReady=true;
   for(const [i,page] of sheets.entries()){
     const cover=page.querySelector('img');
     if(cover.naturalWidth)continue;
     let thumb=page.querySelector('canvas');
     if(!thumb){
       thumb=proofCanvas(224,316);
       page.prepend(thumb);
       cover.addEventListener('load',()=>thumb.remove(),{once:true});
     }
     paintProof(thumb,960,1536+316*i,i);
   }
   presentPrints();
 }
 // A tiny local proof is encoded with the player itself. No network
 // timeout can let a heading advance on its own, even on an early skip.
 prints.onload=()=>use(prints);
 miniature.onload=()=>use(miniature);
 miniature.onerror=()=>{inkFailed=true;presentPrints()};
 miniature.src='data:image/webp;base64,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';
 prints.src='/phone-prints.webp';
 imprint.className='study';imprint.alt='';
 imprint.onload=presentPrints;
}
function presentPrints(){
 if(!tall||hold)return;
 if(landed)compose();
 else if(currentTime()>handoff)storyAt(currentTime());
}
function proofCanvas(width,height){
 const c=document.createElement('canvas');
 c.width=width;c.height=height;
 c.setAttribute('aria-hidden','true');
 return c;
}
function paintProof(canvas,x,y,n){
 const scale=sourcePrint.naturalWidth/1296;
 if(canvas.dataset.frame===String(n)&&canvas.dataset.scale===String(scale))return;
 const {width:w,height:h}=canvas;
 canvas.getContext('2d',{alpha:false}).drawImage(sourcePrint,x*scale,y*scale,w*scale,h*scale,0,0,w,h);
 canvas.dataset.scale=scale;
 canvas.dataset.frame=n;
}
function portraitFrame(p,missing){
 const at=clamp(Math.round(p),1,6);
 // currentTime reflects a requested seek immediately. Only trust a
 // position which finished decoding, including during reverse scrolling.
 const behind=missing||Math.abs(decodedPaper-Math.min(6,p))>.24;
 // Keep opaque paper under the video surface through every seek, even a
 // single-frame one. A late decoder moves behind this proof until it catches up.
 const clearPage=at===6&&p<5.98&&inkReady&&readingMode();
 bench.classList.toggle('moving-paper',!behind&&!clearPage&&!reduce.matches&&p<6.98&&!(p===1&&imprint.naturalWidth));
 if(at===1&&imprint.naturalWidth&&(behind||p===1||reduce.matches))return imprint;
 if(!inkReady||p>=6.98)return null;
 if(!paperPreview){
   paperPreview=proofCanvas(432,768);
   paperPreview.className='study';
 }
 const i=at-1;
 paintProof(paperPreview,(i%3)*432,Math.floor(i/3)*768,at);
 return paperPreview;
}
function instrumentPrint(at){
 if(!inkReady)return;
 if(!instrumentPreview){
   instrumentPreview=proofCanvas(960,432);
   toolPlate.prepend(instrumentPreview);
 }
 paintProof(instrumentPreview,0,1536+(at-7)*432,at);
}
function waitForPrint(p){
 if(!tall||inkReady||inkFailed)return false;
 if(p<5.32)return !printInView&&(!bench.classList.contains('ready')||Math.abs(decodedPaper-p)>.24);
 if(p<6.54)return !sheets.every(page=>page.querySelector('img').naturalWidth);
 return !toolPlate.classList.contains('exposed')&&!(currentProof?.naturalWidth);
}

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
 const amount=tall&&inkReady&&readingMode()&&!reduce.matches?ease(5.19,5.5,p):0;
 if(amount===0||p>=5.5){
   if(paperGround?.isConnected)paperGround.remove();
   return;
 }
 if(!paperGround){
   paperGround=proofCanvas(432,768);
   paperGround.className='study';
   paperGround.style.zIndex='1';
 }
 paintProof(paperGround,864,768,6);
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
   if(n>=2&&(missing||reduce.matches||stopped&&!lite))proof=study(n,'high');
   if(landed&&!lite&&n<5&&!reduce.matches)study(n+1,'low');
 }
 if(tall)proof=portraitFrame(p,missing);
 displayStudy(proof);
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
 const aligned=(tall?!!printInView:stockIsReady)||bench.classList.contains('ready');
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
    if(tall&&landed&&!inkReady)edition.classList.toggle('await-ink',waitForPrint(scene));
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
  if(tall&&currentProof!==image){
    toolPlate.querySelector('img')?.remove();
    toolPlate.classList.remove('exposed');
  }
  currentProof=image;
  if(tall)instrumentPrint(at);
  if(image.complete&&image.naturalWidth)presentProof(image);
}
function presentProof(image){
  const previous=toolPlate.querySelector('img');
  if(previous!==image){
    if(previous)previous.replaceWith(image);
    else kinetic.before(image);
  }
  toolPlate.classList.remove('exposed');
  if(tall&&landed&&!inkReady)edition.classList.toggle('await-ink',waitForPrint(scene));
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
    if(Math.abs(at-wanted)<=fps*.12){
      currentProof=null;
      toolPlate.classList.add('exposed');
      if(tall&&landed&&!inkReady)edition.classList.toggle('await-ink',waitForPrint(scene));
    }
  }
  if(at!==wanted){
    kinetic.currentTime=wanted/fps;
    if(!delayCheck)delayCheck=setTimeout(checkForDelay,280);
  }
}
for(const event of ['loadedmetadata','loadeddata','seeked','canplay']){
  kinetic.addEventListener(event,seekInstrument);
}
kinetic.addEventListener('error',()=>{
  failed=true;
  toolPlate.classList.remove('exposed');
  if(landed&&scene>continuumStart)preferStill();
});
function showInstrument(p){
  const opacity=readingMode()?ease(6.36,6.68,p):ease(continuumStart,6.78,p);
  if(visible(toolPlate,opacity>.0001))toolPlate.style.opacity=f(opacity);
  if(p<5.1)return;
  if(tall&&p>continuumStart)instrumentPrint(clamp(Math.round(p),7,9));
  wanted=Math.round((clamp(p,continuumStart,continuumEnd)-continuumStart)*2*fps);
  if(p>continuumStart&&(reduce.matches||failed||!toolPlate.classList.contains('exposed')||
     (tall&&Math.abs(wanted-exposed)>fps*.48)))preferStill();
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
    edition.classList.toggle('await-ink',waitForPrint(p));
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
  edition.classList.remove('await-ink');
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
 if(hold)return;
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
