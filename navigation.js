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
     cover.src=matchMedia('(max-width:820px)').matches?'/library/figures/'+id+'-thumb.jpg':'/plates/'+id+'.jpg';
     return cover;
   });
   art.replaceChildren(...covers);
  }else{
   const plate=new Image();plate.alt='';plate.src='/art/'+pic+'.webp';art.replaceChildren(plate);
  }
 }
}
function reading(){
 const fragment=document.getElementById(location.hash.slice(1));
 if(fragment && fragment.hasAttribute('data-anchor')){
  const b=fragment.getBoundingClientRect();
  if(b.top>0&&b.top<innerHeight*.35)return {key:fragment.id,element:fragment,top:b.top,height:b.height};
 }
 const els=all('.copy.'+html.lang+' [data-part],main.library article:not([hidden]),.message-preview');
 const current=els.find(x=>x.getBoundingClientRect().bottom>innerHeight*.23);
 if(!current||scrollY<10)return;
 const b=current.getBoundingClientRect();
 return {key:current.dataset.part,element:current,top:b.top,height:b.height};
}
function localize(lang,manual=false){
 if(!['en','ja'].includes(lang))return;
 const switching=manual&&lang!==html.lang;
 const where=switching?reading():null;
 // A paper has one reading state, even though each language has its own DOM.
 if(switching){
  const from=document.getElementById('abstract'),to=$('.copy.'+lang+' details.abstract');
  if(from&&to)to.open=from.open;
 }
 const url=params();
 if(manual){
  try{localStorage.setItem('ucl-language',lang);localStorage.setItem('ucl-site-language',lang)}catch{}
 }
 put('tab-language',lang);
 if(manual){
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
 if(where){
   const next=where.key?document.getElementById(where.key):where.element;
   if(next&&where.element.open)next.open=true;
   if(next){const b=next.getBoundingClientRect();window.scrollBy(0,b.top-where.top*(where.top<0?b.height/where.height:1))}
 }
}
localize(html.lang);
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
 e.preventDefault();localize(btn.dataset.locale,true);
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
if(surface && !location.hash && !short.matches && !navigator.connection?.saveData
 && !params().searchParams.has('lite') && performance.getEntriesByType('navigation')[0]?.type!=='back_forward'){
 const clip=document.createElement('video');
 clip.muted=true;clip.playsInline=true;clip.disablePictureInPicture=true;clip.setAttribute('aria-hidden','true');
 const finish=()=>{
   clip.pause();clip.classList.remove('in-view');
   setTimeout(()=>{clip.removeAttribute('src');clip.load();clip.remove()},180);
 };
 let expired=false;
 const cutoff=setTimeout(()=>{expired=true;finish()},700);
 clip.addEventListener('playing',()=>{
   clearTimeout(cutoff);
   if(expired||document.hidden||scrollY>100)return;
   clip.classList.add('in-view');
 },{once:true});
 clip.addEventListener('ended',finish,{once:true});
 clip.src='/art/turn-'+surface.dataset.turn+'.mp4';
 surface.appendChild(clip);
 clip.play().catch(()=>{if(!expired){clearTimeout(cutoff);finish()}});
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
 if(!e.persisted)return;

 localize(read('tab-language')||html.lang,true);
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
