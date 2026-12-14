(() => {
'use strict';
const $=(s,el=document)=>el.querySelector(s), list=(s,el=document)=>Array.from(el.querySelectorAll(s));
const local=(ja,en)=>document.documentElement.lang.startsWith('ja')?ja:en;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const wire=$('.home-news .wire'), machine=wire?.closest('.home-news');
if (wire) {
  const rows=list('.news-item',machine);
  const scroller=machine.closest('[data-ucl-scroller]') || window;
  const phone=matchMedia('(max-width:1099px)');
  const sheet=document.createElement('div');
  sheet.className='wire-sheet';
  sheet.style.backgroundImage='url("'+$('img',wire).getAttribute('src')+'")';
  wire.prepend(sheet);
  wire.insertAdjacentHTML('beforeend','<svg viewBox="0 0 1448 1086" focusable="false" class="type-output"><defs><filter id="pulp" x="-10%" width="120%" y="-20%" height="140%"><feGaussianBlur stdDeviation="6"/></filter><pattern id="fibre" patternUnits="userSpaceOnUse" width="128" height="128"><image href="/assets/studio-20261214/grain.svg" height="128" width="128"/></pattern></defs><g transform="translate(328 74) rotate(-2.7) skewX(10)"><rect width="625" height="142" fill="#efe1ce" filter="url(#pulp)"/><rect fill="url(#fibre)" width="625" height="142" opacity=".16"/><g class="inking" text-anchor="middle" fill="#383835"><text class="dispatch-date" x="309" y="64" font-size="67" font-family="Courier New,monospace" font-weight="700" letter-spacing="7"></text><text class="dispatch-field" x="309" y="127" font-size="49" font-weight="650" fill="#873f2b" letter-spacing="2.5"></text></g></g></svg>');
  const ink=$('.inking',wire),day=$('.dispatch-date',wire),field=$('.dispatch-field',wire),lamp=$('.pilot',wire);
  const slip=document.createElement('div');
  slip.className='news-slip';
  slip.setAttribute('aria-hidden','true');
  slip.innerHTML='<div><b></b><span></span></div>';
  $('.wire-left',machine).after(slip);
  let active,queued=false,shown=false;
  const play=(el,frames,opts)=>{
    if(reduced.matches||!el.animate)return;
    el.getAnimations().forEach(a=>a.cancel());
    el.animate(frames,opts);
  };
  function receive(row,force=false) {
    if(!row||(!force&&row===active))return;
    const date=$('time',row);
    if(!date)return;
    const category=(date.dataset.group||local('会社','Company')).split(/[／/]/)[0].trim();
    const numeric=date.dateTime.replace(/-/g,'.');
    active?.classList.remove('is-dispatched');
    row.classList.add('is-dispatched');
    active=row;
    day.textContent=$('b',slip).textContent=numeric;
    field.textContent=$('span',slip).textContent=category;
    if(shown){
      play(ink,[{opacity:0,transform:'translateY(12px)',clipPath:'inset(0 100% 0 0)'},{opacity:1,offset:.22},{opacity:1,transform:'translateY(0px)',clipPath:'inset(0 0% 0 0)'}],{duration:445,easing:'steps(12)'});
      play(sheet,[{transform:'translateY(0px)',opacity:.4},{transform:'translateY(-4.2%)',opacity:1,offset:.5},{transform:'translateY(-4.6%)',opacity:0}],{duration:610,easing:'ease-out'});
      play(lamp,[{opacity:.1},{opacity:1,offset:.48},{opacity:.08}],{duration:385});
    }
    if(slip.classList.contains('printed'))play($('div',slip),[{opacity:.1,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:185,easing:'ease-out'});
  }
  const loop=()=>{
    queued=false;
    const rect=machine.getBoundingClientRect();
    if(rect.height===0||rect.bottom<0||rect.top>innerHeight)return;
    const wr=wire.getBoundingClientRect();
    const now=wr.bottom>40&&wr.top<innerHeight-80;
    const force=now&&!shown;
    shown=now;
    const header=$('.site-header').getBoundingClientRect().bottom;
    const at=phone.matches?header+52:header+88;
    const target=rows.find(row=>row.getBoundingClientRect().bottom>at)||rows[rows.length-1];
    const titleTop=$('time',target)?.getBoundingClientRect().top;
    const pinned=phone.matches&&wr.bottom<header+2&&rect.bottom>header+75&&titleTop<=header;
    if(pinned)slip.style.setProperty('--tape-top', Math.max(header,0)+'px');
    slip.classList.toggle('printed',pinned);
    receive(target,force);
  };
  const queue=()=>{if(!queued){queued=true;requestAnimationFrame(loop)}};
  rows.forEach(row=>{
    row.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse'&&!phone.matches)receive(row)});
    row.addEventListener('focusin',()=>receive(row));
  });
  scroller.addEventListener('scroll',queue,{passive:true});
  addEventListener('resize',queue);
  addEventListener('ucl:pagechange',()=>{receive(active||rows[0],true);queue()});
  new IntersectionObserver(queue).observe(wire);
  receive(rows[0]);queue();
}
const lab=$('.sample-test');
if(lab){
  const stage=$('.visual-mge .tool-stage svg');
  const ring='<ellipse cx="604" cy="454" rx="99" ry="53" class="spec-glow" fill="url(#tungsten)"/><ellipse cx="604" cy="458" rx="80" ry="41" stroke="#efd8a9" stroke-width="1.5" stroke-dasharray="3 5" fill="none"/>';
  const points=[[240,235],[600,235],[843,235],[351,303],[730,303],[205,376],[736,376],[992,376]];
  if(stage)stage.innerHTML='<defs><radialGradient id="tungsten"><stop stop-color="#fffbd8"/><stop offset=".23" stop-color="#fff4a5" stop-opacity=".88"/><stop offset=".5" stop-color="#ffad44" stop-opacity=".48"/><stop offset="1" stop-color="#ffd672" stop-opacity="0"/></radialGradient></defs>'+
    points.map(([x,y],i)=>'<g class="pin-glints" style="--offset:'+i*46+'ms"><ellipse fill="url(#tungsten)" cx="'+x+'" cy="'+y+'" rx="46" ry="33"/><ellipse cx="'+x+'" cy="'+y+'" rx="6" ry="3" fill="#fffde5"/></g>').join('')+
    '<g class="test-spec">'+ring+'<path d="M519 442l-16 15 16 15M689 442l16 15-16 15" stroke="#ffefbc" stroke-width="6" stroke-linecap="round" fill="none"/></g>';
  const buttons=list('[data-limit]',lab),result=$('#sample-result span',lab);
  function switchLimit(limit) {
    const eligible=limit===200;
    buttons.forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.limit)===limit)));
    lab.classList.toggle('for-review',eligible);
    stage?.classList.toggle('for-review',eligible);
    result.textContent=eligible?
      local('190°Cで処理する手前の試料が、再評価の対象に戻ります。','The front sample needs 190°C. It can now be reassessed.'):
      local('手前の試料は処理に190°Cが必要なため、対象外です。','The front sample needs 190°C, above the limit. It is set aside.');
  }
  buttons.forEach(button=>button.addEventListener('click',()=>switchLimit(Number(button.dataset.limit))));
  const sync=()=>switchLimit(Number($('[aria-pressed="true"]',lab).dataset.limit));
  addEventListener('ucl:pagechange',sync);sync();lab.hidden=false;
}
// The inner article has a scroll container of its own. Localize and lay out before landing.
const key=new URLSearchParams(location.search).get('section');
const destination={mge:'portfolio-mge',materials:'materials-plan',support:'service-forms-heading'}[key];
if(destination && document.getElementById(destination)){
  const land=()=>{
    if(document.documentElement.dataset.page!=='products')return;
    const target=document.getElementById(destination);
    const box=target.closest('[data-ucl-scroller]');
    const top=target.getBoundingClientRect().top-box.getBoundingClientRect().top+box.scrollTop-$('.site-header').getBoundingClientRect().height-(key==='mge'?58:22);
    box.scrollTo({top:Math.max(0,top),behavior:'instant'});
    target.setAttribute('tabindex','-1');
    target.focus({preventScroll:true});
  };
  const ready=()=>requestAnimationFrame(()=>requestAnimationFrame(land));
  if(document.readyState==='complete')ready();
  else addEventListener('load',ready,{once:true});
}
})();