(()=>{
'use strict';
const $=(s,root=document)=>root.querySelector(s),all=(s,root=document)=>[...root.querySelectorAll(s)];
const html=document.documentElement,body=document.body,film=window.uclFilm;
const short=matchMedia('(prefers-reduced-motion: reduce)'),params=()=>new URL(location.href);
const read=k=>{try{return sessionStorage.getItem('ucl-'+k)}catch{}};
const put=(k,v)=>{try{sessionStorage.setItem('ucl-'+k,v)}catch{}};
const anchors=all('[data-anchor]'),locales=all('[data-locale]'),links=all('a[href]').filter(a=>a.origin===location.origin&&!a.getAttribute('href').startsWith('#'));
const filters=all('[data-lens]'),papers=all('[data-lenses]'),groups=['graph','quantum','computational','original','all'];
const lens=()=>groups.find(x=>params().searchParams.get('lens')===x)||'all';
const topic=body.dataset.page;
function writeURL(url){history.replaceState(history.state,'',url.pathname+url.search+url.hash)}
const sourceLang=html.dataset.edition;
const pages=window.uclRoutes.paths;
const slug=html.dataset.entry;
const ref=location.pathname.match(/^\/from\/([a-z-]+)\//);
function languagePath(code){
 return ref?'/from/'+ref[1]+'/'+(code==='ja'?'ja/':''):pages[slug][code];
}
const template=current=>document.getElementById('metadata-'+current);
const initialHead=JSON.parse(template(sourceLang).textContent);
function updateHead(lang){
 const meta=lang===sourceLang?initialHead:JSON.parse(template(lang).textContent);
 if(document.title!==meta.title)document.title=meta.title;
 for(const [name,value] of Object.entries(meta.tags)){
   const el=$('meta[name="'+name+'"], meta[property="'+name+'"]');
   if(el&&el.content!==value)el.content=value;
 }
 const main=$('link[rel=canonical]');
 if(main.href!==meta.canonical)main.href=meta.canonical;
 const ld=$('script[type="application/ld+json"]');
 if(ld&&ld.textContent!==meta.schema)ld.textContent=meta.schema;
}
function translateURLs(){
 for(const a of links){
  if(a.hasAttribute('data-locale')){
    const u=params();u.pathname=languagePath(a.dataset.locale);
    a.href=u.pathname+u.search+u.hash;continue;
  }
  let u=new URL(a.href);
  if(a.hasAttribute('data-film')){
    try{
      const snapshot=new URL(read('resume')||'/#research',location.origin);
      if(snapshot.origin===location.origin&&['/','/ja/'].includes(snapshot.pathname))u=snapshot;
    }catch{}
  }
  if(a.dataset.path)u.pathname=pages[a.dataset.path][html.lang];
  if(a.classList.contains('identity')){
    if(short.matches)u.searchParams.set('t','0');
    for(const tag of ['lite','view','hq'])if(params().searchParams.has(tag))u.searchParams.set(tag,params().searchParams.get(tag));
  }
  if(a.hasAttribute('data-library-return')||a.hasAttribute('data-paper')){
    if(lens()==='all')u.searchParams.delete('lens');else u.searchParams.set('lens',lens());
  }
  if(a.hasAttribute('data-library-return')&&slug.startsWith('papers/'))u.hash=slug.slice(7);
  u.searchParams.delete('lang');
  if(u.pathname==='/'&&html.lang==='en')u.searchParams.set('lang','en');
  a.href=u.pathname+u.search+u.hash;
 }
}
// A stale deployment or a failed derivative should fall back to the master
// already named in src. Never loop, replace the element or touch film frames.
function recoverPrint(img){
  if(img?.tagName!=='IMG'||!img.srcset?.includes('/art/editions/'))return;
  img.removeAttribute('srcset');
  img.removeAttribute('sizes');
}
if(body.classList?.contains('edition')){
  document.addEventListener('error',event=>recoverPrint(event.target),true);
  for(const img of all('img[srcset]'))if(img.complete&&!img.naturalWidth)recoverPrint(img);
}
function filter(){
 if(!papers.length)return;
 $('nav', $('main')).setAttribute('aria-label',html.lang==='ja'?'論文の絞り込み':'Filter publications');
 for(const el of filters){
  if(el.dataset.lens===lens())el.setAttribute('aria-current','true');
  else el.removeAttribute('aria-current');
 }
 for(const el of papers)el.hidden=!el.dataset.lenses.split(' ').includes(lens());
 $('#method').hidden=lens()!=='computational';
 const art=$('.lens-art');
 if(art.dataset.lens!==lens()){
  art.dataset.lens=lens();
  const pic={graph:9,quantum:7,computational:8,original:11}[lens()];
  if(pic===undefined){
   const covers=['tuza','limits','hex','cert'].map(id=>{
     const cover=new Image();cover.alt='';
     /* Lens sheets, scaled to their printed dimensions. */
     cover.sizes='(max-width:820px) 70px, 110px';
     cover.srcset='/library/figures/'+id+'-thumb.jpg 240w, /art/editions/'+id+'-408.webp 408w, /plates/'+id+'.jpg 1250w';
     cover.src='/plates/'+id+'.jpg';
     return cover;
   });
   art.replaceChildren(...covers);
  }else{
   const plate=new Image();plate.alt='';
   plate.sizes='(max-width:820px) min(29vw,140px), min(21vw,222px)';
   plate.srcset='/art/editions/'+pic+'-240.webp 240w, /art/editions/'+pic+'-480.webp 480w, /art/'+pic+'.webp 1664w';
   plate.src='/art/'+pic+'.webp';art.replaceChildren(plate);
  }
 }
}
// Match existing reading units only on a language change. The two editions
// share section IDs and table order, even when paragraphs wrap differently.
function reading(lang){
 if(slug==='film'||scrollY<10)return;
 const top=$('.mast').getBoundingClientRect().bottom;
 const shelf=$('.mast .subjects')?.getBoundingClientRect().top;
 const end=shelf>top?shelf:innerHeight;
 const line=(top+end)/2;
 const mark=(from,to)=>{
   const b=from.getBoundingClientRect();
   // Pin short units by their upper edge. For a paragraph taller than the
   // viewport, keep the relative position *inside that paragraph*.
   const fraction=!from.matches('tr')&&b.height>end-top&&b.top<top?Math.min(1,(line-b.top)/b.height):0;
   return {to,fraction,y:b.top+b.height*fraction};
 };
 const fragment=document.getElementById(location.hash.slice(1));
 const pair=el=>{
   // A deep link may address a heading within a larger chapter.
   const key=el.dataset.anchor||el.dataset.part;
   return key?all('.copy.'+lang+' [data-anchor]').find(x=>x.dataset.anchor===key):el;
 };
 if(fragment?.hasAttribute('data-anchor') &&
    Math.abs(fragment.getBoundingClientRect().top-parseFloat(getComputedStyle(fragment).scrollMarginTop))<2){
   return mark(fragment,pair(fragment));
 }
 const els=all('.copy.'+html.lang+' [data-part],main.library article:not([hidden]),.message-preview');
 const from=els.find(x=>x.getBoundingClientRect().bottom>line)||els.at(-1);
 if(!from||from.getBoundingClientRect().top>end)return;
 const to=pair(from);
 if(!to)return;
 if(from===to)return mark(from,to);
 const kinds=['tr','caption','figure:not(.sensor-study)','.rail','h2','h3','summary','p.references','p:not(.references)','li','dt','dd'];
 let nearest,distance=Infinity;
 for(const el of all(kinds.join(','),from)){
   // The stationary left column is shared with many lines of the passage.
   if(el.closest('.rail')&&(innerWidth>820||!el.matches('.rail')))continue;
   // Mobile card tables keep a clipped, one-pixel header for assistive
   // technology. Its overflowing child row can overlap the visible data.
   const head=el.closest('thead');
   if(head&&head.getBoundingClientRect().height<=1)continue;
   const b=el.getBoundingClientRect();
   if(!b.height||b.bottom<=top||b.top>=end)continue;
   const gap=Math.max(0,b.top-line,line-b.bottom);
   if(gap<distance){nearest=el;distance=gap}
 }
 if(!nearest)return mark(from,to);
 const kind=kinds.find(s=>nearest.matches(s));
 let peers=all(kind,from),other=all(kind,to);
 // Some translations use two paragraphs for one. Restrict the match to
 // the same run of text between headings, tables and references.
 if(kind==='p:not(.references)'&&peers.length!==other.length){
   const runs=scope=>{
     const blocks=[[]];
     for(const el of all('p,h3,table',scope)){
       if(el.matches(kind))blocks[blocks.length-1].push(el);
       else blocks.push([]);
     }
     return blocks;
   };
   const a=runs(from),b=runs(to),group=a.findIndex(xs=>xs.includes(nearest));
   if(a.length===b.length&&b[group]?.length){peers=a[group];other=b[group]}
 }
 if(!other.length)return mark(from,to);
 const index=peers.indexOf(nearest);
 // A translation can split a paragraph. Keep the ends of the group aligned.
 const slot=Math.round(index*(other.length-1)/Math.max(1,peers.length-1));
 return mark(nearest,other[slot]);
}
function resumeReading(where,lang){
 if(!where?.to)return;
 const align=()=>{
   const b=where.to.getBoundingClientRect();
   if(b.height)window.scrollBy(0,b.top+where.fraction*b.height-where.y);
 };
 align();
 // A first switch to Japanese can load a font. Never override a reader
 // who has already moved on, switched languages again or followed a link.
 if(document.fonts?.status==='loading'){
   const y=scrollY, url=location.href;
   document.fonts.ready.then(()=>{
     if(html.lang===lang&&location.href===url&&Math.abs(scrollY-y)<1)align();
   });
 }
}
function localize(lang,source='initial'){
 if(!['en','ja'].includes(lang))return;
 const switching=lang!==html.lang;
 const where=switching?reading(lang):null;
 // A paper has one reading state, even though each language has its own DOM.
 if(switching){
  const from=document.getElementById('abstract'),to=$('.copy.'+lang+' details.abstract');
  if(from&&to)to.open=from.open;
 }
 const url=params();
 // A restored tab can follow the language of its neighbouring page. Only
 // an explicit selection should change future visits to the homepage.
 if(source==='choice'){
  try{localStorage.setItem('ucl-language',lang);localStorage.setItem('ucl-site-language',lang)}catch{}
 }
 put('tab-language',lang);
 if(source==='choice'||switching){
  url.pathname=languagePath(lang);url.searchParams.delete('lang');writeURL(url);
 }
 html.lang=lang;
 updateHead(lang);
 for(const btn of locales){
   if(btn.dataset.locale===lang)btn.setAttribute('aria-current','page');
   else btn.removeAttribute('aria-current');
 }
 $('.locales').setAttribute('aria-label',lang==='ja'?'言語':'Language');
 $('.routes').setAttribute('aria-label',lang==='ja'?'メインメニュー':'Main navigation');
 const brand=$('.identity');
 brand.title=lang==='ja'?'映像を最初から再生':'Play film from the beginning';
 brand.setAttribute('aria-label','Universion Closure Logic — '+brand.title);
 for(const el of anchors)el.removeAttribute('id');
 for(const el of anchors)if(el.closest('.copy').lang===lang)el.id=el.dataset.anchor;
 film?.setLanguage(lang);filter();translateURLs();
 document.dispatchEvent(new Event('ucl:language'));
 resumeReading(where,lang);
}
localize(html.lang);
// Keep native links and history. Only carry a drawing if the reader can
// already see it, and the destination opens on that very subject.
function pagePassage(){
 if(!window.navigation||!window.PageSwapEvent||!window.PageRevealEvent)return;
 const plates=['technology','solutions-products','business'];
 const matches=(key,url)=>Object.values(pages[key]||{}).includes(url.pathname);
 function eligible(nav){
   const net=navigator.connection;
   if(nav?.navigationType!=='push'||!nav.from?.url||!nav.entry?.url||
      short.matches||net?.saveData||/2g|3g/.test(net?.effectiveType)||navigator.deviceMemory<=2)return;
   const from=new URL(nav.from.url),to=new URL(nav.entry.url);
   if(from.origin!==location.origin||to.origin!==location.origin||to.hash||
      from.searchParams.has('lite')||to.searchParams.has('lite'))return;
   return {from,to};
 }
 function print(t,node,name){
   t.ready.catch(()=>{});
   node.style.viewTransitionName=name;
   const release=()=>node.style.removeProperty('view-transition-name');
   t.finished.then(release,release);
 }
 function skip(t){
   // A deliberate skip before the first frame can reject ready.
   t.ready.catch(()=>{});
   t.skipTransition();
 }
 window.addEventListener('pageswap',event=>{
   const t=event.viewTransition;
   if(!t)return;
   const route=eligible(event.activation);
   if(!route)return skip(t);
   if(slug==='film'&&$('#origin.landed')){
     const index=plates.findIndex(key=>matches(key,route.to));
     const plate=$('#tool-plate'),progress=$('#position')?.valueAsNumber;
     if(index>=0&&plate&&Math.abs(progress-(index+7))<.1&&!$('#kinetic')?.src.includes('-small.mp4')){
       return print(t,plate,$('#story').classList.contains('narrow')?'ucl-narrow':'ucl-wide');
     }
   }else if(slug==='library'){
     const article=papers.find(el=>!el.hidden&&matches('papers/'+el.id,route.to));
     const img=article&&$('img',article);
     if(img?.naturalWidth){
       const rect=img.getBoundingClientRect();
       if(rect.width&&rect.bottom>0&&rect.top<innerHeight)return print(t,img,'ucl-diagram');
     }
   }
   skip(t);
 });
 window.addEventListener('pagereveal',event=>{
   const t=event.viewTransition;
   if(!t)return;
   const route=eligible(window.navigation.activation);
   if(!route||!matches(slug,route.to))return skip(t);
   if(slug.startsWith('papers/')&&matches('library',route.from)){
     const img=$('.paper .byline img');
     if(!img)return skip(t);
     print(t,img,'ucl-diagram');
   }else if(!plates.includes(slug)||!matches('film',route.from)||!$('.engraving')){
     return skip(t);
   }
   html.dataset.passage='ink';
   const release=()=>delete html.dataset.passage;
   t.finished.then(release,release);
 });
}
pagePassage();
// Restore the open article's position. A plain fragment still works across
// language and device changes, or when the browser blocks session storage.
if(papers.length){
 const item=papers.find(el=>!el.hidden&&'#'+el.id===location.hash);
 const key=el=>[el.id,lens(),html.lang,innerWidth].join('/');
 if(item){
   const [id,offset]=String(read('library-place')||'').split(':');
   if(id===key(item)&&Number.isFinite(Number(offset))){
     item.style.scrollMarginTop=Number(offset)+'px';
     put('library-place','');
   }
 }
 for(const link of all('a[data-paper]'))link.addEventListener('click',()=>{
   const el=link.closest('[data-lenses]');
   if(el)put('library-place',key(el)+':'+el.getBoundingClientRect().top);
 });
}
for(const btn of locales)btn.addEventListener('click',e=>{
 if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();localize(btn.dataset.locale,'choice');
});
addEventListener('hashchange',translateURLs);
for(const a of filters)a.addEventListener('click',e=>{
 if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();writeURL(new URL(a.href));filter();translateURLs();
});
// Place the figure beside its chapter on a wide page. On phones the explanation
// should precede it, with the corresponding table immediately afterwards.
const figures=all('.rail .evidence'), oneColumn=matchMedia('(max-width:820px)');
// Keep each revised record and its date together. A deep link from News
// opens the revision itself, so keep its DOI there on that landing.
for(const revision of all('.paper section[data-part="revision"]')){
 const copy=revision.closest('.copy'),meta=all('.citation-meta',copy);
 const reference=$('.references',revision);
 if(meta.length!==3||!reference)continue;
 const date=meta[1].lastElementChild;
 function placeRevision(){
   const compact=oneColumn.matches&&location.hash!=='#revision';
   date.hidden=compact;
   reference.classList.toggle('revision-link',compact);
   if(compact)meta[2].after(reference);
   else revision.lastElementChild.before(reference);
 }
 placeRevision();oneColumn.addEventListener('change',placeRevision);
 addEventListener('hashchange',placeRevision);
}
function placeFigures(){
 for(const figure of figures){
  const section=figure.closest('section');
  if(oneColumn.matches) $('.passage .table-wrap',section).before(figure);
  else $('.rail',section).append(figure);
 }
}
if(figures.length){placeFigures();oneColumn.addEventListener('change',placeFigures)}
// A single, finite turn into the closer view.
const surface=$('.engraving');
if(surface && !location.hash && !short.matches && !document.hidden && scrollY<=100
 && !params().searchParams.has('lite') && performance.getEntriesByType('navigation')[0]?.type!=='back_forward'){
 const localMedia=location.protocol==='http:' && window.isSecureContext;
 const network=navigator.connection;
 const blocked=()=>network?.saveData || (!localMedia && /^(slow-2g|2g|3g)$/.test(network?.effectiveType||'')) ||
   (navigator.deviceMemory>0 && navigator.deviceMemory<=2);
 const rate=()=>!localMedia&&network?.downlink>0?network.downlink:Infinity;
 const initial=rate();
 const still=$('img',surface);
 const canMeasure=typeof performance.getEntriesByName==='function' && typeof requestAnimationFrame==='function';
 if(still && !blocked() && (initial>=3||canMeasure)){
   // Observe only the print already fetched for this viewport. A memory hit,
   // a 304, a worker response or a tiny file is no evidence of spare bandwidth.
   function printRate(){
     if(localMedia||!canMeasure||!still.currentSrc||!still.currentSrc.startsWith(location.origin+'/'))return;
     const entries=performance.getEntriesByName(still.currentSrc,'resource');
     const r=entries[entries.length-1];
     if(!r||r.workerStart||r.deliveryType||(r.responseStatus&&r.responseStatus!==200)||
       !(r.encodedBodySize>=49152&&r.transferSize>=r.encodedBodySize&&r.duration>=1))return;
     return r.encodedBodySize*.008/r.duration;
   }
   // Three frames in parallel with poster decode, never a render loop. Allow
   // a single slow first paint, but reduce detail for sustained frame pressure.
   const cadence=canMeasure?new Promise(resolve=>requestAnimationFrame(a=>
     requestAnimationFrame(b=>requestAnimationFrame(c=>resolve(Math.min(b-a,c-b)))))):0;
   let measured,interval,validUntil;
   function limit(){
     const current=rate();
     // A single print is only useful for nearby studies, not an entire visit.
     if(validUntil && performance.now()>validUntil)measured=interval=validUntil=undefined;
     if(blocked()||interval>50||measured<3)return 0;
     // A low estimate can only be softened by a fast, uncached print and
     // smooth delivery. Do not discount a subsequent drop in link quality.
     if(current<3 && !(current>=initial&&measured>=12&&interval>0&&interval<=34))return 0;
     return current<8||measured<8||interval>27?800:Infinity;
   }
   window.uclPlateLimit=limit;
   // The print always stays in place. Wait for a decoded still before spending
   // bandwidth on a turn. Late arrivals keep the print without a delayed start.
   const clip=document.createElement('video');
   clip.muted=true;clip.playsInline=true;clip.disablePictureInPicture=true;clip.setAttribute('aria-hidden','true');
   let expired=false,deadline;
   const reconsider=()=>{if(!limit()||short.matches)finish()};
   const finish=()=>{
     if(expired)return;
     expired=true;clearTimeout(deadline);
     still.removeEventListener('load',ready);
     network?.removeEventListener?.('change',reconsider);
     short.removeEventListener('change',reconsider);
     document.removeEventListener('visibilitychange',finish);
     removeEventListener('pagehide',finish);
     clip.pause();clip.classList.remove('in-view');
     setTimeout(()=>{clip.removeAttribute('src');clip.load();clip.remove()},180);
   };
   const ready=async()=>{
     try{
       if(still.decode)await still.decode();
       interval=await cadence;
       if(expired || !still.naturalWidth || document.hidden || scrollY>100 || location.hash || short.matches)return finish();
       measured=printRate();
       if(canMeasure)validUntil=performance.now()+30000;
       const cap=limit();
       const width=surface.clientWidth;
       if(!width||!cap)return finish();
       // Keep 1:1 detail at desktop scale and up to 2x during phone motion.
       // A 407px drawing at 2x fits the 800px tier within 2%.
       const pixels=width*Math.min(window.devicePixelRatio||1,2);
       const suffix=pixels<=432?'-432':pixels<=816 || cap===800?'-800':'';
       clip.src='/art/turn-'+surface.dataset.turn+suffix+'.mp4';
       await clip.play();
     }catch{finish()}
   };
   deadline=setTimeout(finish,700);
   network?.addEventListener?.('change',reconsider);
   short.addEventListener('change',reconsider);
   document.addEventListener('visibilitychange',finish);
   addEventListener('pagehide',finish);
   clip.addEventListener('playing',()=>{
     if(expired||document.hidden||scrollY>100||location.hash||clip.readyState<2)return finish();
     clearTimeout(deadline);
     // A suspended decoder may never send ended. Always yield to the print.
     deadline=setTimeout(finish,3600);
     clip.classList.add('in-view');
     clip.addEventListener('waiting',finish,{once:true});
   },{once:true});
   clip.addEventListener('ended',finish,{once:true});
   clip.addEventListener('error',finish,{once:true});
   surface.appendChild(clip);
   if(still.complete && still.naturalWidth)ready();
   else still.addEventListener('load',ready,{once:true});
 }
}
for(const link of all('.routes a')){
 link.addEventListener('click',event=>{
   if(link.pathname!==location.pathname||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   event.preventDefault();
   const u=params();u.hash='';writeURL(u);
   scrollTo({top:0,behavior:short.matches?'instant':'smooth'});
 });
}
const home=$('.identity');
if(film)home.addEventListener('click',event=>{
 if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 event.preventDefault();
 const dest=new URL(home.href);
 history.replaceState({},'',dest.pathname+dest.search);
 film.rewind();
});
if(film){
 const keep=()=>put('resume',film.snapshot());
 document.addEventListener('click',e=>{if(e.target.closest('a[href]'))keep()},true);
 window.addEventListener('pagehide',keep);
}
window.addEventListener('pageshow',e=>{
 if(e.persisted)localize(read('tab-language')||html.lang,'restore');
},{capture:true});
// As each plate crosses the reading line, uncover the wing cases in the same field of view.
const insects=all('.specimen');
if(insects.length){
 let pending=false;
 function reveal(){
  pending=false;
  const box=insects.find(i=>i.offsetWidth);
  if(!box)return;
  const b=box.getBoundingClientRect();
  const f=Math.max(0,Math.min(1,(innerHeight*.90-b.top)/Math.min(.52*innerHeight,1.52*b.height)));
  const r=short.matches?1:f*f*(3-2*f);
  box.style.setProperty('--reveal', (5+83*r*r)+'%');
 }
 function update(){if(!pending){pending=true;requestAnimationFrame(reveal)}}
 addEventListener('scroll',update,{passive:true});addEventListener('resize',update);
 new ResizeObserver(update).observe(body);short.addEventListener('change',update);
 reveal();
}
})();
(()=>{
 function openAbstract(){
   if(location.hash!=='#abstract')return;
   const d=document.getElementById('abstract');
   if(d&&d.tagName==='DETAILS'){d.open=true;d.scrollIntoView()}
 }
 addEventListener('hashchange',openAbstract); openAbstract();
})();
