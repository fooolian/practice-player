'use strict';
/* A new version shows by itself, without opening the page twice (27 Dec 2026). sw.js fetches the new files beside the old ones and then waits; this decides when to change over,
   and the page starts afresh at that moment, so the files of two versions never mix. By itself only on the Songs page with nothing going on; otherwise there's a line to tap.
   It leans on nothing else: if the rest of the player were broken, this would still bring the cure. */
const Newer=(()=>{
  const sw=navigator.serviceWorker, had=!!sw?.controller, me=Math.random(), is=f=>{try{return !!f()}catch(e){return false}}, tell=s=>{try{log(s)}catch(e){}}, by=id=>document.getElementById(id);
  let reg=null, ready=false, taken=false, changing=false, looked=0, touched=0, other=false;
  const talk='BroadcastChannel' in window?new BroadcastChannel('groovefool-newer'):null;
  /* Why not now? '' means nothing can be lost. tapped: you asked for it, so what you're typing or touching doesn't count. */
  function why(tapped){
    if(is(()=>live)) return 'recording'; if(!is(()=>by('player').hidden)) return 'a song is open';
    if([...document.querySelectorAll('.over,[role=dialog]')].some(e=>e.checkVisibility?e.checkVisibility():e.offsetParent)) return 'something is open';
    if(is(()=>adding)) return 'adding songs'; if(is(()=>arriving.size)) return 'fetching a song'; if(is(()=>carrying)) return 'changes on their way'; if(is(()=>copying)) return 'takes on their way';
    if(!tapped&&(is(()=>editing)||is(()=>dragging)||is(()=>by('find').value)||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)||Date.now()-touched<3000)) return 'in use';
    return '';
  }
  function show(){
    const on=ready||taken; for(const b of document.querySelectorAll('.newer')){b.hidden=!on||is(()=>live);b.textContent=other?'New version: close Groovefool’s other window first':changing?'Changing…':'New version: tap to change'}
    by('more')?.classList.toggle('dot',on);
  }
  /* Another window of Groovefool may be in the middle of something, and the old files go for all of them at once. So ask first. */
  const others=()=>new Promise(yes=>{if(!talk)return yes(false);const f=e=>{if(e.data.to===me)done(true)},done=x=>{clearTimeout(t);talk.removeEventListener('message',f);yes(x)},t=setTimeout(()=>done(false),400);talk.addEventListener('message',f);talk.postMessage({ask:me})});
  talk?.addEventListener('message',e=>{if(e.data.ask&&why())talk.postMessage({to:e.data.ask})});
  const lately=()=>is(()=>Date.now()-sessionStorage.getItem('newer')<600000); // by itself at most once in ten minutes, so it can never go round and round
  function afresh(){changing=true;try{sessionStorage.setItem('newer',Date.now())}catch(e){} tell('changing to the new version');location.reload()}
  async function change(tapped){
    if(changing||!(ready||taken)||!navigator.onLine||!tapped&&lately()||why(tapped)) return false;
    changing=true; if(taken){afresh();return true}
    other=await others(); if(other||why(tapped)||!reg.waiting){changing=false;show();return false}
    show(); reg.waiting.postMessage('take over'); setTimeout(()=>{changing=false;show()},10000); return true; // the page starts afresh when the new one says it has taken over (below)
  }
  async function tap(){
    if(is(()=>live)) return; const shut=by('moredone'); if(!is(()=>by('moresheet').hidden)) shut.onclick();
    if(!is(()=>by('player').hidden)) await by('back').onclick(); // as if you'd gone back to the songs: everything is saved
    for(const t=Date.now();Date.now()-t<20000;await new Promise(r=>setTimeout(r,300))){if(await change(true)||other||!navigator.onLine)return}
  }
  function seen(){ready=!!reg.waiting&&!!sw.controller;show();if(ready)change()}
  function watch(w){w?.addEventListener('statechange',()=>{if(w.state==='installed')seen()})}
  function look(){if(!reg||!navigator.onLine||Date.now()-looked<60000)return;looked=Date.now();reg.update().catch(()=>{})}
  if(sw){
    sw.addEventListener('controllerchange',()=>{if(!had&&!ready)return;taken=true;ready=false;if(changing||!why()&&!lately())afresh();else show()});
    sw.register('sw.js',{updateViaCache:'none'}).then(r=>{reg=r;looked=Date.now();r.addEventListener('updatefound',()=>watch(r.installing));watch(r.installing);seen();return sw.ready}).then(()=>tell('kept on the phone')).catch(e=>tell('keeping offline failed: '+e.message));
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){look();change()}}); addEventListener('pageshow',look); setInterval(()=>{if(!document.hidden&&Date.now()-looked>3600000)look()},60000); setInterval(()=>{if(ready||taken){show();change()}},2000);
    for(const n of ['pointerdown','keydown','wheel','touchmove'])addEventListener(n,()=>{touched=Date.now()},{capture:true,passive:true});
    for(const b of document.querySelectorAll('.newer'))b.onclick=tap;
  }
  return {why,look:()=>{looked=0;look()},get state(){return {ready,taken,changing,other}}};
})();
