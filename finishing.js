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
  const motion=matchMedia('(prefers-reduced-motion:no-preference)');
  if(!motion.matches || navigator.connection?.saveData || new URLSearchParams(location.search).has('lite'))return;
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
  if(desktop.matches)doc.querySelectorAll('.observations,.copy section,footer.imprint').forEach(el=>start.observe(el));
  const plate=$('.engraving');
  if(!plate || location.hash)return;
  const still=plate.querySelector('img'),turn=plate.querySelector('video');
  const kind=plate.dataset.turn;

  // Anchor highlights in the 1:1 coordinates of each *final* print.
  // Lens rays, relief and vanes use the projected geometry of the closing frame.
  // Keep the transparent exposure separate from the ink and its video.
  const gold='#ffdf93',ice='#9beaff',white='#fff7dc';
  function expose(sheet){
    const defs=svg('defs',{});sheet.append(defs);
    for(const [id,color] of [['brass',gold],['glass',ice]]){
      const gradient=svg('radialGradient',{id:'ucl-specular-'+id});
      for(const [offset,tint,a] of [[0,white,1],[.08,white,.95],[.25,color,.5],[.55,color,.15],[1,color,0]]){
        gradient.append(svg('stop',{offset,'stop-color':tint,'stop-opacity':a}));
      }
      defs.append(gradient);
    }
    let end=0;
    function pulse(node,delay,duration,opacity,travel=false){
      end=Math.max(end,delay+duration);
      node.setAttribute('opacity','0');
      sheet.append(node);
      node.animate([
        {opacity:0},{opacity,offset:.22},{opacity:opacity*.87,offset:.56},{opacity:0}
      ],{delay,duration,easing:'ease-in-out'});
      if(travel)node.animate([{strokeDashoffset:'32px'},{strokeDashoffset:'-100px'}],
        {delay,duration,easing:'cubic-bezier(.32,.12,.48,.96)'});
    }
    function ray(d,delay,time,color=gold,width=3,alpha=.86){
      pulse(svg('path',{d,stroke:color,'stroke-width':width,'stroke-linecap':'round',
        'stroke-dasharray':'32 145',pathLength:100,fill:'none'}),delay,time,alpha,true);
    }
    function flare(cx,cy,r,delay,blue=false,alpha=.98){
      const id=blue?'glass':'brass';
      pulse(svg('circle',{cx,cy,r,fill:'url(#ucl-specular-'+id+')'}),delay,490,alpha);
    }
    // A polished edge catches the last light, rebounds, and goes dark.
    // The paper and the engraved outline stay fixed. No frame loop or filter.
    function settle(x,y,u,v,delay,duration,glass=false){
      const dx=u-x,dy=v-y,angle=Math.atan2(dy,dx)*180/Math.PI;
      const id=glass?'glass':'brass';
      const glint=svg('ellipse',{rx:42,ry:15,opacity:0,fill:'url(#ucl-specular-'+id+')'});
      sheet.append(glint);
      end=Math.max(end,delay+duration);
      glint.animate([
        [0,-1,1.3,0],[.30,.12,.74,.9],[.56,-.04,.92,.47],[.79,.01,.64,.17],[1,0,.44,0]
      ].map(([offset,a,length,opacity])=>({
        offset,opacity,easing:'ease-in-out',
        transform:'translate('+(u+a*dx)+'px,'+(v+a*dy)+'px) rotate('+angle+'deg) scaleX('+length+')'
      })),{delay,duration});
    }
    switch(kind){
      case 'prism':
        // From the brass arm to the ruby, then through adjacent crystal faces.
        ray('M287 557L447 581',0,460,white,4);
        flare(447,581,54,180);
        ['M418 572L447 518L512 546L453 551Z',
         'M453 551L512 546L523 574L463 579Z',
         'M468 587L521 594L519 622L488 622Z',
         'M488 622L519 622L504 682Z'].forEach((d,i)=>
          pulse(svg('path',{d,fill:i===1?white:ice}),315+84*i,500,.44));
        ray('M447 518L453 551L463 579L488 622L504 682',290,710,white,2.5);
        ray('M463 583L668 606',480,575,white,3.4);
        flare(668,606,31,745);
        // A return along the brass arm splits onto the cool upper bevel.
        settle(668,606,601,599,802,346);
        settle(512,546,464,550,900,330,true);
        break;
      case 'focus':
        // The caustic reaches the existing focus only after crossing the lens.
        flare(519,491,72,0,true,.79);
        ray('M500 579C537 527 638 505 658 543',30,625,ice,4);
        ray('M485 626C491 679 601 663 644 607',160,570,white,3);
        [[548,648],[570,645],[593,637],[614,624],[630,608]].forEach(([x,y],i)=>
          ray('M'+x+' '+y+'L654 745',345+i*24,480,white,2.9));
        flare(654,745,57,592);
        // The last two rays meet on the same pin, from opposite sides of the lens.
        settle(607,702,649,740,712,364);
        settle(642,678,653,738,712,364,true);
        break;
      case 'section':
        // Omit the two runs obscured by the front of the relief.
        ray('M252 505C263 508 274 514 285 504C295 494 305 489 316 482',0,320,white,4);
        ray('M338 441C350 405 363 319 377 271C392 220 406 250 419 315C432 379 443 436 456 458C469 481 482 490 494 509',150,760,white,4);
        flare(393,247,53,311);
        ray('M531 537C547 534 566 502 583 492',718,300,white,3);
        ray('M615 501C639 535 661 579 682 619C692 639 704 649 718 649C732 649 745 659 758 665',834,544,white,4);
        // Catch the descending section, then its almost level foot.
        settle(645,545,681,617,944,325);
        settle(704,653,750,672,1080,293);
        break;
      case 'flight':
        // The escapement couples the two hinges. Pick out the actual feather ribs.
        flare(507,482,58,0);
        ray('M478 494C439 440 392 417 338 435',72,478,white,3);
        ray('M523 484C558 413 605 371 660 365',72,478,white,3);
        for(const [x,y] of [[339,433],[664,364]])flare(x,y,39,315);
        ['M338 435Q252 381 135 361','M337 435Q236 418 114 440',
         'M334 435Q249 478 157 553','M330 435Q294 507 258 596',
         'M660 365Q721 286 795 232','M660 366Q747 312 837 289',
         'M659 365Q759 347 849 360','M658 365Q751 383 826 428'].forEach((d,i)=>
          ray(d,437+(i%4)*95,565,i<4?ice:white,4.2,.81));
        // Opposed reflections run in from the tips of two spring vanes.
        settle(157,553,212,511,885,390,true);
        settle(826,428,775,401,871,390);
        break;
      case 'observatory':
        // Reflection on the dome, then the drawtube and its objective.
        ray('M240 495C295 540 503 564 627 498',0,740,white,4.5);
        ray('M275 469L464 374',35,662,ice,6,.41);
        ray('M560 320L651 233',315,456,gold,5);
        ray('M677 157C685 200 730 251 762 245',528,576,white,4);
        flare(731,194,53,618,true);
        // The objective reflects across the grain of the drawtube.
        settle(708,167,736,197,720,380,true);
        break;
      case 'chronometer':
        // Two consecutive beats on the balance and the landing of the second hand.
        for(const delay of [0,405]){
          ray('M434 652A82 79 0 0 1 594 660',delay,385,white,7);
          flare(501,719,46,delay+95,true);
        }
        ray('M484 524L334 776',543,525,white,4);
        flare(484,524,50,412);
        ray('M324 782L340 791',870,400,white,8);
        // Register the hand against the engraved minute track.
        settle(363,727,332,776,958,305);
        break;
      case '6':
        // One reply travels back between the same two antenna terminals.
        for(const [x,y,tx,ty,c,t] of [[462,480,535,517,ice,0],[535,517,462,480,gold,525]]){
          flare(x,y,51,t,c===ice);
          ray('M'+x+' '+y+'L'+tx+' '+ty,t+54,470,white,5);
          for(let k=0;k<3;k++){
            const side=x<tx?1:-1,dx=side*(10+21*k),dy=dx*.5,r=17+9*k;
            const d='M'+(x+dx+r*.5)+' '+(y+dy-r)+'q'+(side*17-r*.5)+' '+(r+side*8.5)+' '+(-r)+' '+(2*r);
            pulse(svg('path',{d,stroke:c,'stroke-width':3.7,fill:'none'}),t+94+k*82,333,.94);
          }
        }
        flare(462,480,39,881,true,.67);
        // The returning pulse falls away in the receiving coil.
        settle(500,499,456,483,991,372,true);
        break;
    }
    return end;
  }
  function light(){
    const lens={prism:[.48,.591,.079],observatory:[.729,.196,.044],focus:[.563,.587,.102],chronometer:[.473,.361,.066]}[plate.dataset.turn];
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
    desktop.addEventListener('change',clear);
    doc.addEventListener('visibilitychange',clear);
  }
  // Never start a delayed exposure over an unready, hidden or missing print.
  if(!turn||!still||!CSS.supports('mix-blend-mode','screen')||matchMedia('(forced-colors:active)').matches)return;
  let visibleTurn=turn.classList.contains('in-view');
  turn.addEventListener('playing',()=>{visibleTurn=turn.classList.contains('in-view')},{once:true});
  turn.addEventListener('ended',()=>{
    const visible=()=>{
      if(!visibleTurn||!motion.matches||doc.hidden||location.hash||!still.complete||!still.naturalWidth)return false;
      const b=plate.getBoundingClientRect();
      return b.width>0 && b.bottom>b.height*.45 && b.top<innerHeight-b.height*.45;
    };
    if(!visible())return;
    // Wait for the pre-existing poster blend to finish. A cancelled video
    // never fires this cue. Use the still image alone after the short gesture.
    const sheet=svg('svg',{class:'plate-response',display:'none',viewBox:'0 0 1000 1000','aria-hidden':'true',focusable:'false'});
    let timer;
    function stop(){
      clearTimeout(timer);sheet.remove();
      motion.removeEventListener('change',stop);
      doc.removeEventListener('visibilitychange',stop);
      removeEventListener('pagehide',stop);
      removeEventListener('scroll',onScroll);
    }
    function onScroll(){if(!visible())stop()}
    motion.addEventListener('change',stop);
    doc.addEventListener('visibilitychange',stop);
    addEventListener('pagehide',stop);
    addEventListener('scroll',onScroll,{passive:true});
    timer=setTimeout(()=>{
      if(!visible())return stop();
      plate.append(sheet);
      let span;
      try{span=expose(sheet)}catch{return stop()}
      timer=setTimeout(()=>{
        stop();
        if(visible()&&moves())light();
      },span+50);
    },185);
  },{once:true});
})();
