(()=>{
  const url=new URL(location.href), q=url.searchParams, explicit=q.get('lang');
  const html=document.documentElement, langFromURL=html.lang;
  const pages=window.uclRoutes;
  const alt=lang=>new URL(document.querySelector('link[hreflang="'+lang+'"]').href).pathname;
  let preferred;
  try{preferred=localStorage.getItem('ucl-site-language')||localStorage.getItem('ucl-language')}catch{}
  let lang=langFromURL;
  if(location.pathname==='/'&&preferred==='ja')lang='ja';
  if(['en','ja'].includes(explicit)){
    lang=explicit;
    try{localStorage.setItem('ucl-site-language',lang);localStorage.setItem('ucl-language',lang)}catch{}
  }
  const fragment=url.hash.slice(1), ref=location.pathname.startsWith('/from/');
  const page=html.dataset.entry;
  q.delete('lang');
  if(!ref)url.pathname=alt(lang);
  else url.pathname='/from/'+location.pathname.split('/')[2]+'/'+(lang==='ja'?'ja/':'');
  const old=pages.hash[page]?.[fragment]||pages.hash['*']?.[fragment];
  if(Array.isArray(old)&&!(ref&&old[0].startsWith('papers/'))){
    const [slot,hash,lens]=old, target=pages.paths[slot][lang];
    url.hash=hash||'';
    if(lens)q.set('lens',lens);
    if(slot!==page){
      url.pathname=target;
      // Keep only local attribution on QR landings. No remote redirects.
      if(ref)q.set('via',location.pathname.split('/')[2]);
      location.replace(url.href);return;
    }
  }
  if(url.href!==location.href)history.replaceState(history.state,'',url);
  html.lang=lang;
})();
