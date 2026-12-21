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
 displayStudy(proof);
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
 bench.style.backgroundImage=plateOrigin?'':'url('+(tall?'/vertical.jpg':'/field.jpg')+')';
 if(plateOrigin&&!sheet.hasAttribute('src')){
   sheet.src=lite?'/optical/research-plate.jpg':'/optical/research-plate.avif';
 }
 refreshPaper();
}
function bridge(p){
 if(!isPlatePC()||p<=0){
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
 const aligned=stockIsReady||bench.classList.contains('ready');
 film.style.opacity=aligned?String(1-ease(movie.rendered ? .825 : .91,.994,p)):'';
 registerPlate(p);
}
function registerPlate(p){
 if(!isPlatePC()||p<.002||p>=1.86){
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
  const src=isPlatePC()?'/drawing/paper'+(lite?'-small':'')+'.mp4?v=graphite2':'/vertical'+(lite?'-small':'')+'.mp4';
  const stillsOnly=reduce.matches&&!automatic&&(isPlatePC()||scene===1);
  if(reelFile===src&&(plate.hasAttribute('src')||stillsOnly))return;
  if(automatic&&reelFile&&reelFile!==src&&!hold)takeOver();
  reelFile=src;
  bench.classList.remove('ready');
  clearSeekDelay();
  preparePaper();
  if(stillsOnly){plate.removeAttribute('src');return}
  plate.preload='auto';plate.src=src;
  plate.load();
}
function clearSeekDelay(){
  clearTimeout(seekTimer);seekTimer=0;lateSeek=false;
}
function syncPlate(){
  if(!reelFile||plate.error||plate.readyState<1||plate.seeking)return;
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
plate.addEventListener('seeked',refreshPaper);
plate.addEventListener('playing',refreshPaper);
plate.addEventListener('seeked',()=>{
  syncPlate();
});
function visible(el,on){
  if(!on&&el.style.visibility==='hidden')return false;
  el.style.visibility=on?'visible':'hidden';
  if(!on){el.style.opacity=0;el.inert=true}
  return on;
}
function drawTitle(node,p){
  const n=Number(node.dataset.place),rel=p-n;
  const entry=n===1?.52:n===6?5.49:n===7?6.44:n-.49;
  const exit=n===1?1.52:n===6?6.54:n===lastScene?lastScene+1:n===5?5.47:n+.49;
  const incoming=ease(entry,n===6?5.79:n-.17,p);
  const outgoing=ease(n===6?6.27:n+.17,exit,p);
  const alpha=incoming*(1-outgoing);
  if(!visible(node,alpha>.002))return;
  node.inert=alpha<(n===6?.08:.4);
  const z=outgoing+incoming-1;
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
  currentProof=image;
  if(image.complete&&image.naturalWidth)presentProof(image);
}
function presentProof(image){
  const previous=toolPlate.querySelector('img');
  if(previous!==image){
    if(previous)previous.replaceWith(image);
    else toolPlate.prepend(image);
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
    if(Math.abs(at-wanted)<=fps*.12){
      currentProof=null;
      toolPlate.classList.add('exposed');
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
  const opacity=ease(continuumStart,6.78,p);
  if(visible(toolPlate,opacity>.0001))toolPlate.style.opacity=f(opacity);
  if(p<5.1)return;
  wanted=Math.round((clamp(p,continuumStart,continuumEnd)-continuumStart)*2*fps);
  if(p>continuumStart&&(reduce.matches||failed||!toolPlate.classList.contains('exposed')))preferStill();
  if(reduce.matches||failed)return;
  if(!requested){
    requested=true;
    kinetic.preload='auto';kinetic.src=continuumURL;
    kinetic.load();
  }
  seekInstrument();
}
function showPapers(p){
  const appear=ease(5.32,5.91,p),leave=ease(6.27,6.93,p);
  if(!visible(folio,appear>0&&leave<1))return;
  const zoom=reduce.matches?0:1-appear;
  const travel=reduce.matches?0:leave;
  const x=zoom*(tall?.015:.19)+travel*(tall?.01:.21);
  const y=zoom*(tall?.19:.018)+travel*(tall?.37:.12);
  const mag=1+1.6*zoom*zoom+3.4*travel*travel;
  setLayer(folio,ease(5.32,5.87,p)*(1-ease(6.24,6.93,p)),
    'translate3d(calc(-50% + '+f(x*W)+'px),calc(-50% + '+f(y*H)+'px),0) scale('+f(mag)+')');
  const turns=[-15,12,-7,3.4],shift=[-12,15,-6,4.2],lift=[-1,-7,-4,4];
  sheets.forEach((page,i)=>{
    const deploy=reduce.matches?1:ease(5.34+i*.065,5.94+i*.035,p);
    const a=turns[i]*deploy+(1-deploy)*(i-2)*9-3*travel;
    const d=1-deploy;
    const sx=shift[i]*deploy+19*(i-1.5)*d;
    const sy=lift[i]*deploy+9*(2-i)*d;
    page.style.transform='translate3d('+f(sx)+'%,'+f(sy)+'%, '+(2*i)+'px) rotateZ('+f(a)+'deg) rotateX('+f((d*52+4)*(1-travel))+'deg)';
    page.style.opacity=f(ease(5.31+i*.055,5.69+i*.06,p));
  });
}
// Do not compete with the opening shot for network or image decode time.
function cueImages(group){
  for(const image of group.querySelectorAll('img[data-src]')){
    image.src=image.dataset.src;
    image.removeAttribute('data-src');
  }
}
function compose(){
  const p=scene;
  if(!landed)return;
  if(p<7)prepare();
  if(p>=3.2&&p<7.3&&!folio.dataset.cued){cueImages(folio);folio.dataset.cued='1'}
  syncPlate();
  frameStudy(p);refreshPaper();registerPlate(p);
  drawGuide(p);
  if(visible(bench,p<6.98))bench.style.opacity=f(1-ease(6.31,6.98,p));
  if(visible(edition,p>.27)){
    edition.inert=false;
    edition.style.opacity=1;
    for(const node of labels)drawTitle(node,p);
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
reduce.addEventListener('change',()=>{if(reduce.matches){takeOver();if(!landed)skipIntro()}resize()});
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
