(()=>{
'use strict';
const doc=document,root=doc.documentElement,$=(s,el=doc)=>el.querySelector(s),all=(s,el=doc)=>Array.from(el.querySelectorAll(s)),ja=()=>root.lang.startsWith('ja'),tx=(j,e)=>ja()?j:e;
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
function showOnce(el,start,delay=0){
 if(!el||reduce.matches)return;
 const io=new IntersectionObserver(list=>{if(list.some(x=>x.isIntersecting)){
  io.disconnect();setTimeout(()=>{if(!reduce.matches){el.classList.add('operating');start?.()}},delay);
 }},{threshold:.32});
 io.observe(el);
}
function rig(el,fn,delay){
 showOnce(el,fn,delay);
 let last=0;
 el.addEventListener('pointerenter',ev=>{
  if(ev.pointerType==='touch'||reduce.matches||!el.classList.contains('operating')||Date.now()-last<2400)return;
  last=Date.now();el.classList.remove('operating');el.getBoundingClientRect();
  el.classList.add('operating');fn?.();
 });
}
const iconArt={
 'icon-company':'<path d="M3 21V7l17-5v19H3ZM8 6v9m6-11v10M3 15l17-2m-10 8v-6m5 6v-7"/>',
 'icon-contact':'<path d="M2.5 8 12 2l9.5 6v11a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2ZM3 8l9 6 9-6M3 20l6.6-7M21 20l-6.6-7"/>',
 'icon-products':'<rect x="2" y="6.5" width="20" height="14" rx="2.4"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M2 12h20M7 10v4m10-4v4"/>',
 'icon-research':'<rect x="2.4" y="3" width="19.2" height="14.2" rx="2.6"/><path d="M4 21h16M6 11h2.5l2-4 2.6 7 2.1-4H18"/>'
};
for(const id in iconArt){const el=doc.getElementById(id);if(el)el.innerHTML=iconArt[id]}
all('.ucl-footer-bottom').forEach(e=>e.insertAdjacentHTML('beforebegin','<div aria-hidden="true" class="end-ornament"><i></i><i></i><i></i></div>'));
const news=$('.home-news'), heading=$('#news-heading');
if(news){
 const left=doc.createElement('div');left.className='wire-left';news.prepend(left);left.append(heading);
 const wire=doc.createElement('div');wire.className='wire';wire.setAttribute('aria-hidden','true');
 wire.innerHTML='<img loading="lazy" decoding="async" fetchpriority="low" src="/assets/design-20261212/news.png" width="1448" height="1086" alt=""><i class="pilot"></i><svg viewBox="0 0 1448 1086"><defs><clipPath id="roller"><path d="M300 129 1018 102 1048 204 300 238Z"/></clipPath></defs><g clip-path="url(#roller)"><g class="typing" fill="#594536" font-family="monospace" font-size="12" letter-spacing="1.5" opacity=".66" transform="rotate(-2 720 166)"><text x="363" y="228">1428　 OSA　 0322　　　　　　　 1433　 BRU　 0327　　　　　　　1438　 YVR　 0332</text><text x="363" y="244">1429　 AMS　 0323　　　　　　　 1434　 CDG　 0328　　　　　　　1439　 MEL　 0333</text></g></g></svg>';
 left.append(wire);
 const rows=all('.news-item');
 const labels=[
 ['グラフ理論','Graph theory'],['量子力学','Quantum mechanics'],['量子力学','Quantum mechanics'],['量子力学','Quantum mechanics'],['グラフ理論','Graph theory'],['量子力学','Quantum mechanics'],['グラフ理論','Graph theory'],['グラフ理論','Graph theory'],['製品','Product'],['製品','Product'],['会社情報','Company']
 ];
 const rowKeys=["hexagonal-strip-equality", "pauli-affine-threshold-limits", "twelve-qubit-pauli-certification", "ono-shiozaki-band-sum-finite-mesh", "grid-identification-observation-repair", "quantum-marginal-robustness", "tuza-triangle-overlap-cores", "five-graph-theory-results", "2026-10-12", "2026-10-01", "2025-11-25"];
 const update=()=>{
  rows.forEach(row=>{
   const date=$('time',row),headline=$('h3 a',row);
   const i=rowKeys.indexOf(row.dataset.researchNews||date?.getAttribute('datetime'));
   if(!date||!labels[i])return;
   date.dataset.group=labels[i][ja()?0:1]+(i<3?tx('　／　プレプリント','   /   Preprint'):'');
   if(headline)headline.classList.add('wire-head');
   if(!headline){let title=$('h3',row),a=$('a[data-research-target]',row);if(a && title){a.textContent=title.textContent;a.classList.add('wire-head');title.replaceChildren(a)}}
  });
 };
 update();addEventListener('ucl:pagechange',update);
 const feed=()=>{
  const image=$('img',wire);
  if(wire.dataset.running)return;
  wire.dataset.running='1';
  const plate=doc.createElement('div');plate.className='wire-sheet';plate.style.backgroundImage='url('+image.getAttribute('src')+')';wire.prepend(plate);
  const turn=plate.animate([{transform:'translateY(0)'},{transform:'translateY(-.9%)',offset:.22},{transform:'translateY(-.9%)',offset:.58},{transform:'translateY(-1.8%)'}],{duration:1160,easing:'steps(5)',fill:'forwards'});
  turn.finished.then(()=>{plate.style.opacity='0';setTimeout(()=>{plate.remove();delete wire.dataset.running},750)}).catch(()=>{});
 };
 rig(wire,feed,170);
}
function makeInstrument(){
 const fig=$('.perspective-graph-figure');
 if(!fig)return;
 const coords=[[262,470],[425,187],[751,187],[914,470],[751,753],[425,753]];
 const pin=(point,i)=>{
  const [x,y]=point;
  return '<g transform="translate('+x+' '+y+')"><circle r="56" cy="11" fill="#322617" opacity=".21" filter="url(#softer)"/><circle r="51" fill="#43392d"/><circle cy="-6" r="51" fill="url(#rim)"/><circle cy="-6" r="41" fill="#594931"/><circle cy="-6" r="35" fill="'+(i===0?'url(#ruby)':i===1||i===5?'url(#porcelain)':'url(#graphite)')+'" class="pin-'+i+'"/>'+(i===1||i===5?'<text text-anchor="middle" y="12" font-size="50" font-family="Georgia,serif" fill="#2a4243">'+(i===1?'A':'B')+'</text>':'')+'<ellipse cx="-10" cy="-25" rx="16" ry="8" fill="#fff" opacity=".32" transform="rotate(-18)"/></g>';
 };
 const before=tx('同じ反応','Same response'),after=tx('異なる反応','Different responses');
 fig.classList.add('detector');fig.innerHTML='<button class="lab-instrument" type="button" aria-pressed="false" aria-describedby="reaction"><img loading="lazy" decoding="async" fetchpriority="low" src="/assets/design-20261212/model.png" width="1635" height="962" alt=""><svg viewBox="0 0 1635 962" aria-hidden="true"><defs>'+
 '<linearGradient id="rim" x2=".3" y2="1"><stop stop-color="#fff8e7"/><stop offset=".15" stop-color="#d3ae77"/><stop offset=".35" stop-color="#877156"/><stop offset=".5" stop-color="#ffedcf"/><stop offset=".75" stop-color="#b48651"/><stop offset="1" stop-color="#584836"/></linearGradient>'+
 '<radialGradient id="graphite" fx=".31" fy=".2"><stop stop-color="#7e8885"/><stop offset="1" stop-color="#1b302e"/></radialGradient><radialGradient id="ruby" fx=".34" fy=".24"><stop stop-color="#ffac65"/><stop offset=".55" stop-color="#d25321"/><stop offset="1" stop-color="#711907"/></radialGradient><radialGradient id="porcelain" fx=".35" fy=".2"><stop stop-color="#fff"/><stop offset=".8" stop-color="#f8efdc"/><stop offset="1" stop-color="#bfb5a1"/></radialGradient><filter id="softer" x="-75%" y="-75%" width="250%" height="250%"><feGaussianBlur stdDeviation="10"/></filter><radialGradient id="lit"><stop stop-color="#ffffcd"/><stop offset=".3" stop-color="#d5ff9e"/><stop offset=".78" stop-color="#49d67f"/><stop offset="1" stop-color="#109450" stop-opacity="0"/></radialGradient></defs>'+
 '<g fill="none"><path d="M262 470 425 187H751L914 470 751 753H425Z" stroke="#182623" stroke-width="14" opacity=".23" transform="translate(1 12)" filter="url(#softer)"/><path d="M262 470 425 187H751L914 470 751 753H425Z" stroke="#4b5651" stroke-width="11"/><path d="M262 470 425 187H751L914 470 751 753H425Z" stroke="#f4ebd4" stroke-width="5" transform="translate(0 -3)"/><path d="M425 187 262 470 425 753" stroke-width="15" stroke="#a44427"/><path d="M425 187H751" stroke-width="16" stroke="#a44427" class="wire-new"/></g>'+
 coords.map(pin).join('')+'<g class="lamp A" transform="translate(1224 181)"><circle r="75" fill="#54ffb6" filter="url(#softer)" opacity=".4"/><circle r="38" fill="url(#lit)"/></g><g class="lamp B" transform="translate(1418 181)"><circle r="75" fill="#54ffb6" filter="url(#softer)" opacity=".4"/><circle r="38" fill="url(#lit)"/></g><g fill="#342a1c" font-family="Georgia" font-size="51" text-anchor="middle"><text x="1224" y="268">A</text><text x="1418" y="268">B</text></g></svg><i class="dial"></i><img class="bug" alt="" src="/research/assets/perspective/ladybird.png"></button><figcaption><p id="reaction" aria-live="polite"></p><button class="lab-switch" type="button"></button></figcaption>';
 const board=$('.lab-instrument',fig),toggle=$('.lab-switch',fig),desc=$('#reaction',fig);
 const update=added=>{
  const label=added?tx('観測点を戻す','Remove point'):tx('観測点を追加','Add a point');
  fig.classList.toggle('added',added);board.setAttribute('aria-pressed',String(added));board.setAttribute('aria-label',label);
  toggle.textContent=(added?'−  ':'＋  ')+label;
  desc.innerHTML='<strong>'+(added?after:before)+'</strong>'+ (added?tx('追加した点は、Aだけに反応します。','The new point detects only A.'):tx('左の点は、AにもBにも反応します。','The point on the left detects both A and B.'));
 };
 update(false);
 for(const btn of [board,toggle])btn.addEventListener('click',()=>update(!fig.classList.contains('added')));
 const explainer=doc.createElement('p');explainer.className='lab-lead';
 explainer.textContent=tx('隣り合う場所だけを検知する観測点で、AとBを見分けてみてください。ランプは、選んだ観測点がどちらに反応するかを示します。','Try distinguishing A from B with a sensor that detects only its immediate neighbours. The lamps show which positions the selected sensor detects.');
 $('.perspective-questions').after(explainer);
}
makeInstrument();


all('.paper').forEach(row=>{
 const tools=$('.paper-tools',row),details=$('.paper-details',row);
 if(!tools||!details)return;
 const entry=$('a[href^="/research/papers/"]',tools);if(!entry)return;
 const key=entry.href.split('/').filter(Boolean).pop();
 const ico={read:'<path d="M5 2.5h10l4 4V21H5ZM14 3v5h5M8 12h8M8 16h6"/>',out:'<path d="M5 19 18 6M6 6h12v12"/>',pdf:'<path d="M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5"/>'};
 function anchor(link,icoKey,label){
  link.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24">'+ico[icoKey]+'</svg>'+label;
  link.setAttribute('aria-label',label+' · '+$('h3',row).textContent);link.className='file-link';
 }
 const links=all('a',tools).filter(x=>x!==entry);
 anchor(entry,'read',tx('論文詳細（英語）','Paper details'));
 const pdf=doc.createElement('a');pdf.href=entry.href+'paper.pdf';pdf.target='_blank';pdf.rel='noopener';anchor(pdf,'pdf','PDF');entry.after(pdf);
 links.forEach(link=>anchor(link,'out',link.href.includes('arxiv.org')?'arXiv':(link.href.includes('zenodo')?'Zenodo':link.hostname)));
 details.after(tools);
 if(links.length===1&&links[0].textContent==='Zenodo')links[0].title=tx('Zenodoの公開記録・資料','Zenodo record and files');
});
const bib=$('.publication-browser a[href$="all-papers.bib"]');
if(bib){const box=bib.parentElement;box.classList.add('all-citations');bib.textContent=tx('全論文の引用データ','All citations')+' (BibTeX)';all('a',box).forEach(el=>el.textContent=el.textContent.trim().replace('Google Scholar','Google\u00a0Scholar'));[...box.childNodes].filter(n=>n.nodeType===3).forEach(n=>n.remove())}
const tvs=all('.research-tv');
tvs.forEach((tv,i)=>{
 const crt=$('svg',tv);
 const canvas=doc.createElement('canvas');canvas.width=284;canvas.height=226;canvas.className='snow-film';tv.append(canvas);
 const g=canvas.getContext('2d'),frame=g.createImageData(284,226);
 const staticBurst=()=>{
  let n=0;
  const tick=()=>{
   if(doc.hidden||reduce.matches||!tv.isConnected||n>=20){g.clearRect(0,0,284,226);return}
   const intensity=Math.min(1,(20-n)/6);
   for(let p=0;p<frame.data.length;p+=4){const tone=Math.floor(Math.random()*4)*85;frame.data[p]=frame.data[p+1]=frame.data[p+2]=tone;frame.data[p+3]=intensity*(44+n%3*5)}
   g.putImageData(frame,0,0);n++;setTimeout(tick,82);
  };tick();
 };
 const insert=(d)=>crt.insertAdjacentHTML('beforeend',d);
 insert('<g clip-path="url(#tv-screen-'+(i+1)+')"><path d="M109 190H912L293 429 146 519Z" fill="#f6ffff" opacity=".18"/><path d="M264 171H936L267 274Z" fill="white" opacity=".19"/><path class="tv-scan" d="M142 195H1098" stroke="#ffffdc" stroke-width="12" opacity="0"/></g>');
 if(i===3)insert('<g fill="none" stroke="#251d17" stroke-width="4" stroke-linecap="round"><path class="feel" d="M633 422q12-41 32-43"/><path class="feel" d="M659 435q25-22 46-17"/></g>');
 rig(tv,staticBurst,innerWidth>700?i*410:0);
});
function cover(figure,view,markup){
 const b=doc.createElement('div');b.className='tool-stage';b.style.aspectRatio=view.replace(' ','/');
 const img=$('img',figure);b.append(img);b.insertAdjacentHTML('beforeend','<svg aria-hidden="true" viewBox="0 0 '+view+'">'+markup+'</svg>');figure.append(b);rig(figure,null,innerWidth>850?all('.service-visual').indexOf(figure)*520:0)
}
const tools=all('.portfolio-service-list .service-visual');
if(tools.length===3){
 cover(tools[0],'960 510','<defs><linearGradient id="glass" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#8fe1ff" stop-opacity=".05"/><stop offset=".5" stop-color="#fff6c9"/><stop offset="1" stop-color="#bbf0ec" stop-opacity="0"/></linearGradient></defs><ellipse cx="468" cy="177" rx="93" ry="36" transform="rotate(9 468 177)" fill="url(#glass)" class="focus-lens"/><g class="optics"><path d="M387 174 429 315Q478 348 529 325L555 187" fill="url(#glass)" opacity=".52"/><ellipse cx="481" cy="319" rx="58" ry="12" stroke="#c96c32" stroke-width="3" fill="#fff4d2" fill-opacity=".55"/></g>');
 const lightDots=[
  [1058,101,1238,115],[1101,133,1191,141],[1059,153,1238,168],
  [1016,174,1287,194],[1101,184,1191,194],[1059,204,1238,221],
  [1102,232,1191,246],[1060,256,1238,273],[1102,281,1191,297]
 ];
 const pins=lightDots.map(([x,y,u,v],i)=>[[x,y],[u,v]].map(([cx,cy])=>
   '<circle style="--d:'+i+'" cx="'+cx+'" cy="'+cy+'" r="7"/>').join('')).join('');
 cover(tools[1],'960 510','<g transform="matrix(1.01 0 0 1.01 -651.2 1)"><g class="correspondence" fill="#ffedb8" stroke="#bc7439" stroke-width="2.8">'+pins+'</g><path class="hinge" d="M1143.5 107V323" stroke="#fffad0" stroke-width="7" stroke-linecap="round"/></g>');
 const holes=[1,9,12,6,15,4,13,2,11,7,3,5,14,9,4,1,13,6,8,3,15,2,5,10].map((code,row)=>[1,2,4,8].map((bit,j)=>code&bit?'<circle cx="'+(j*7)+'" cy="'+(row*9)+'" r="1.9"/>':'').join('')).join('');
 cover(tools[2],'960 510','<defs><clipPath id="slots"><path d="M350 351h30l-23 84-32-1z M523 362h32l-22 84-33-1Z"/></clipPath></defs><g clip-path="url(#slots)"><path d="M320 350H568V450H320" fill="#f4e1c6"/><g class="tape" fill="#312921"><g transform="translate(355 350) skewX(-15) translate(0 -110)">'+holes+'</g><g transform="translate(528 361) skewX(-15) translate(0 -110)">'+holes+'</g></g></g><g class="match-lights" fill="#fffbc9" stroke="#247e58" stroke-width="2"><circle cx="360" cy="329" r="6"/><circle cx="531" cy="338" r="6"/></g>');
}
const mge=$('.visual-mge');
if(mge){
 cover(mge,'1200 800','<defs><linearGradient id="beam"><stop stop-color="#ffc385" stop-opacity="0"/><stop offset=".5" stop-color="#fff7e3"/><stop offset="1" stop-color="#ffc385" stop-opacity="0"/></linearGradient></defs><rect class="probe" x="175" y="218" width="44" height="183" fill="url(#beam)" /><g class="evaluate"><rect x="547" y="426" width="117" height="73" rx="12" fill="#ffd173" fill-opacity=".23" stroke="#ffdfae" stroke-width="6"/><path d="M582 460l17 14 31-31" fill="none" stroke="#ffecc5" stroke-width="7"/></g>');
 const a=doc.createElement('a');a.className='portfolio-link lab-contact';$('.mge-collaboration').after(a);
 const sync=()=>{a.href='/contact/?lang='+root.lang;a.textContent=tx('共同研究を相談する','Discuss joint research')+'　→'};
 sync();addEventListener('ucl:pagechange',sync);
}
const qe=$('.visual-quotaecho');
if(qe){
 let body=doc.createElement('div');body.className='glass-monitor';
 body.innerHTML='<div class="stand"><i></i></div><div class="glass-plate"></div>';
 qe.append(body);$('.glass-plate',body).append($('.quotaecho-app-icon',qe),$('.quotaecho-app-screen',qe));rig(qe);
}
const briefcase=$('.products-identity'),computer=$('.research-identity');
for(const el of [briefcase,computer,$('.company-identity')])if(el)el.classList.add('silhouette');
const footer=$('.reading-room footer');
if(footer)footer.insertAdjacentHTML('beforebegin','<div class="end-ornament"><i></i><i></i><i></i></div>');
all('a[href^="https://"]').forEach(a=>{a.target='_blank';a.rel='noopener noreferrer'});
})();
