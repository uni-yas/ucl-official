(()=>{
  'use strict';
  const doc=document, root=doc.documentElement, $=s=>doc.querySelector(s);
  if(doc.body.dataset.page==='film'){
    if(!window.uclFilm){
      root.classList.add('light-film','static-plate');
      for(const s of ['#edition','#edition [data-place="1"]','.mast']){
        const el=$(s);if(!el)continue;
        el.removeAttribute('inert');el.removeAttribute('aria-hidden');
      }
      $('.mast')?.classList.add('arrived');
    }
    return;
  }
  const desktop=matchMedia('(min-width:821px) and (prefers-reduced-motion:no-preference)');
  const moves=()=>desktop.matches&&!doc.hidden;
  if(!desktop.matches || navigator.connection?.saveData || new URLSearchParams(location.search).has('lite'))return;
  if(!('IntersectionObserver' in window) || !Element.prototype.animate)return;
  const svg=(name,attrs)=>{
    const n=doc.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
    return n;
  };
  const ease='cubic-bezier(.21,.71,.24,1)';
  // Keep both physical clipping boundaries on the specimen. Only the cropped patch can appear.
  function observations(row){
    row.querySelectorAll('.field-glass').forEach((dial,i)=>{
      const aperture=dial.querySelector('g[clip-path]>svg'),rim=dial.querySelector('g[transform]');
      if(!aperture||!rim)return;
      const delay=i*245;
      const grain=dial.querySelector('g[clip-path]>image');
      grain?.animate(['translate(0,0)','translate(-4px,2px)','translate(2px,3px)','translate(1px,-4px)','translate(0,0)'].map(transform=>({transform})),{delay,duration:315,easing:'steps(2)'});
      rim.animate([{transform:'translate(360px,360px) rotate(-12deg)'},{transform:'translate(360px,360px) rotate(0deg)'}],{delay,duration:800,easing:ease,fill:'backwards'});
      aperture.animate([{opacity:0},{opacity:1}],{delay,duration:490,easing:ease,fill:'backwards'});
      if(i!==3)return;
      const spot=svg('ellipse',{cx:332,cy:225,rx:47,ry:15,fill:'#ffedc2',transform:'rotate(-27 332 225)',opacity:0});
      const clipped=svg('g',{'clip-path':aperture.querySelector('image').getAttribute('clip-path')});
      clipped.append(spot);aperture.append(clipped);
      clipped.animate([{transform:'translate(-46px,8px)'},{transform:'translate(42px,-10px)'}],{duration:720,delay:delay+250,easing:ease});
      spot.animate([{opacity:0},{opacity:.48,offset:.32},{opacity:0}],{duration:720,delay:delay+250}).finished.then(()=>clipped.remove(),()=>clipped.remove());
    });
  }
  const start=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting || !moves())continue;
      start.unobserve(target);
      if(target.matches('.observations'))observations(target);
      else target.classList.add('rule-set');
    }
  },{rootMargin:'0px 0px -2% 0px'});
  doc.querySelectorAll('.observations,.copy section,footer.imprint').forEach(el=>start.observe(el));
  const plate=$('.engraving');
  if(!plate || location.hash)return;
  function echo(){
    if(!moves()||plate.getBoundingClientRect().bottom<0)return;
    const wave=svg('svg',{class:'radio-echo',viewBox:'0 0 1000 1000','aria-hidden':true});
    plate.append(wave);
    // The contact points are the two copper terminals, not the extents of the dishes.
    for(const [x,y,direction,color,delay] of [[462,475,1,'#fff1ac',0],[550,524,-1,'#a8eeff',765]]){
      const source=svg('g',{transform:'translate('+x+' '+y+') rotate(29)'});
      wave.append(source);
      for(let i=0;i<3;i++){
        const arc=svg('path',{d:direction===1?'M9 -42 Q37 0 9 42':'M-9 -42 Q-37 0 -9 42',stroke:color,'stroke-width':2.8,fill:'none',opacity:0});
        source.append(arc);
        arc.animate([{opacity:0,transform:'scale(.45)'},{opacity:.96,offset:.25},{opacity:0,transform:'translateX('+(direction*50)+'px) scale(1.45)'}],{delay:delay+i*105,duration:540,easing:'ease-out'});
      }
      for(const r of [25,10,4]){
        const point=svg('circle',{cx:0,cy:0,r,opacity:0,fill:color});source.append(point);
        point.animate([{opacity:0,transform:'translateX(0)'},{opacity:4/r,offset:.22},{opacity:4/r,offset:.8},{opacity:0,transform:'translateX('+(direction*100)+'px)'}],{delay:delay+80,duration:530,easing:'ease-in-out'});
      }
    }
    setTimeout(()=>wave.remove(),1720);
  }
  function light(){
    const lens={prism:[.464,.575,.084],observatory:[.721,.19,.068],focus:[.505,.499,.088],chronometer:[.473,.361,.066]}[plate.dataset.turn];
    if(!lens || !matchMedia('(hover:hover)').matches)return;
    const mask=doc.createElement('span'),point=doc.createElement('i');
    mask.className='lens-light';mask.setAttribute('aria-hidden','true');mask.append(point);plate.append(mask);
    for(const [i,key] of ['--x','--y','--size'].entries())point.style.setProperty(key,lens[i]*100+'%');
    let frame=0, px,py;
    const clear=()=>{cancelAnimationFrame(frame);frame=0;mask.style.opacity=0};
    const track=()=>{
      frame=0;
      if(!moves())return clear();
      const b=mask.getBoundingClientRect(),rx=(px-b.left)/b.width-lens[0],ry=(py-b.top)/b.width-lens[1];
      const d=Math.hypot(rx,ry);
      mask.style.opacity=Math.max(0,.7-1.4*d);
      if(d<.5)point.style.transform='translate('+(-rx*70)+'%,'+(-ry*70)+'%)';
    };
    const page=plate.closest('.opening');
    page.addEventListener('pointermove',e=>{px=e.clientX;py=e.clientY;if(!frame)frame=requestAnimationFrame(track)},{passive:true});
    page.addEventListener('pointerleave',clear);
    addEventListener('scroll',clear,{passive:true});
  }
  const turn=plate.querySelector('video');
  const finish=()=>plate.dataset.turn==='6'?echo():light();
  if(turn && !turn.ended)turn.addEventListener('ended',finish,{once:true});
  else if(!turn)light();
})();
