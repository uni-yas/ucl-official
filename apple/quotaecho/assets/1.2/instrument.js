(()=>{
 const root=document.getElementById('ucl-qe-instrument');
 const el=s=>root.querySelector(s);
 const ui=root,dial=el('#qe-arc'),keys=Array.from(root.querySelectorAll('button[data-days]'));
 const place=(angle,radius)=>[150+radius*Math.sin(angle*Math.PI/180),180-radius*Math.cos(angle*Math.PI/180)];
 const draw=(tag,attrs,value)=>{
   const item=document.createElementNS('http://www.w3.org/2000/svg',tag);
   Object.entries(attrs).forEach(([key,val])=>item.setAttribute(key,String(val)));
   if(value!==undefined)item.textContent=String(value);
   dial.appendChild(item);
 };
 const arc=(r,a,b)=>'M'+place(a,r).join(' ')+' A'+r+' '+r+' 0 0 1 '+place(b,r).join(' ');
 draw('path',{d:arc(134,-52,52),stroke:'#433d31','stroke-width':1.5,fill:'none'});
 draw('path',{d:arc(112,-52,52),stroke:'#9b895f','stroke-width':1,fill:'none'});
 for(let i=0;i<=40;i++){
   const deg=-52+2.6*i,major=i%10===0;
   const [x1,y1]=place(deg,134),[x2,y2]=place(deg,major?113:i%2===0?121:126);
   draw('line',{x1,y1,x2,y2,stroke:'#292e28','stroke-width':major?2.65:i%2===0?1.5:.95});
   if(major){
     const [x,y]=place(deg,152);
     draw('text',{x,y:y+5.6,'font-family':'Helvetica Neue, Arial, sans-serif','font-weight':'600','font-size':18,'text-anchor':'middle',fill:'#273431'},i/2);
   }
 }
 let selected=7;
 function applyDays(n){
   if(![3,5,7].includes(n))n=7;
   selected=n;
   const today=86*6/(6+(n-1)*12);
   const amount=Math.round(10*today);
   el('.qe-now').textContent=(amount/10).toFixed(1);
   el('.qe-later').textContent=((860-amount)/10).toFixed(1);
   ui.style.setProperty('--needle',(today*5.2-52)+'deg');
   ui.style.setProperty('--glint',({3: '7%',5: '1%',7: '-4%'})[n]);
   keys.forEach(k=>k.setAttribute('aria-pressed',String(Number(k.dataset.days)===n)));
 }
 keys.forEach(k=>k.addEventListener("click",()=>{const n=Number(k.dataset.days);if(n!==selected)applyDays(n)}));
 applyDays(7);
})();

// Match the app's weekly clock comparison. The schedule above never changes this gap.
(() => {
  const menu=document.querySelector('.qe-menu-switch');
  const popup=document.getElementById('qe-menu-details');
  const cue=menu.querySelector('.qe-switch-caption');
  const slider=document.getElementById('qe-remaining');
  const ja=document.documentElement.lang==='ja';
  const value=document.getElementById('qe-value');
  const [gapLabel,remainingLabel]=Array.from(popup.querySelectorAll('.menu-metric strong')).slice(1);
  const [left,pace,time]=menu.querySelector('.menu-status').children;
  menu.addEventListener('click',()=>{
    const open=popup.hidden;
    menu.setAttribute('aria-expanded',String(open));popup.hidden=!open;
    cue.textContent=open?cue.dataset.open:cue.dataset.closed;
  });
  function change(){
    const balance=Number(slider.value), gap=75-balance;
    const minutes=5*Math.ceil(Math.max(0,gap)*10080/500-1e-9);
    const estimate=minutes<60? minutes+'m':Math.floor(minutes/60)+'h'+String(minutes%60).padStart(2,'0')+'m';
    const label=gap< -5?'Very Low Speed':gap< -1?'Low Speed':gap<=1?'Normal Speed':gap<=5?'High Speed':'Very High Speed';
    const delta=(gap<0?'−':'+')+Math.abs(gap).toFixed(1);
    value.textContent=remainingLabel.textContent=balance.toFixed(1)+'%';
    slider.setAttribute('aria-valuetext',value.textContent+' · '+label);
    left.textContent='〔'+value.textContent+'｜'+delta+'pt〕';pace.textContent=label;time.textContent='（'+estimate+'）';
    gapLabel.textContent=delta+' pt';
    gapLabel.style.color=gap>0?'#ffb464':gap===0?'#f9f8ed':'#80e2d6';
    popup.querySelector('.menu-meter:last-of-type i')?.style.setProperty('--meter',value.textContent);
    const explanation=gap>0?(ja?'消費が先行しています。':'Usage is ahead of pace.'):gap<0?(ja?'均等なペースより余裕があります。':'You have room to spare.'):(ja?'残り時間と残り枠が同じです。':'Time and allowance are in balance.');
    const status=popup.querySelector('.qe-signal');
    if(status.textContent!==explanation)status.textContent=explanation;
  }
  change();slider.addEventListener('input',change);window.addEventListener('pageshow',change);
})();
