'use strict';
/* ---- Tempo and Key (version 42) ----
   A button each. On a phone: slide up or down on one to change it, tap it for its half of the sheet; the Mac's sheet shows both halves, as before. − and + move the tempo by a step (1, 2, 5 or 10, in bpm of what you hear or in %), and "faster each time round" uses the same step. The step stays on this device. Without a known bpm it's always %.
   settings.speed may be a part of a percent (81 of 89 bpm is 91.01%): percent() is how it's shown. */
const percent=s=>(Math.abs(s-Math.round(s))<.05?Math.round(s):s.toFixed(1))+'%', LOWKEY=-12, TOPKEY=12;
const Tempo=(()=>{
  let n=5, unit='bpm'; try{const k=JSON.parse(localStorage.getItem('tempo-step'));if(k&&[1,2,5,10].includes(k[0])){n=k[0];unit=k[1]==='%'?'%':'bpm'}}catch(e){}
  const inBpm=()=>unit==='bpm'&&bpm()>0, words=()=>n+(inBpm()?' bpm':'%'), HOLD=8, tag=document.documentElement.classList;
  function bump(d,most=200){
    if(!inBpm()){setSpeed(Math.min(most,Math.round(settings.speed)+d*n));return}
    const own=bpm(), to=Math.round(own*settings.speed/100)+d*n; setSpeed(to===Math.round(own)?100:Math.min(most,to/own*100),true);
  }
  function draw(){
    for(const [id,d] of [['slower',-1],['faster',1],['slower2',-1],['faster2',1]]){$(id).setAttribute('aria-label',(d<0?'Slower by ':'Faster by ')+words());$(id).disabled=d<0?settings.speed<=40:settings.speed>=200}
    $('climbsay').textContent=words()+' faster each time round, up to the original';
    const k=settings.semis; $('keybig').textContent=$('keyText').textContent; $('keysay').textContent=k?sign(k)+(tag.contains('phone')?'':Math.abs(k)>1?' semitones':' semitone'):song?.own?'as sung':'original'; $('keyslide').value=k; $('keyown').disabled=!k; $('lower').disabled=k<=LOWKEY; $('higher').disabled=k>=TOPKEY;
    if($('sheet').hidden) return;
    $('stepn').querySelectorAll('button').forEach(b=>press(b,+b.dataset.n===n)); $('stepu').querySelectorAll('button').forEach(b=>{press(b,(b.dataset.u==='bpm')===inBpm());b.disabled=b.dataset.u==='bpm'&&!(bpm()>0)});
    if(!$('keyring').hidden) Ring.draw();
  }
  const save=()=>{try{localStorage.setItem('tempo-step',JSON.stringify([n,unit]))}catch(e){} drawSpeed()};
  function open(of){ // of: 'tempo' or 'key'; the Mac's sheet has both
    const one=tag.contains('phone')?of:'both', ring=one==='key'; $('sheet').dataset.of=one; $('sheettitle').textContent=one==='key'?'Key':one==='tempo'?'Tempo':'Speed'; $('keyring').hidden=!ring; $('sheet').hidden=false; $('sheet').querySelector('.card').scrollTop=0;
    if(one!=='both')$('sheet').querySelector('details').open=ring; if(ring){$('keyring').append($('noterows'));drawNote()} drawSpeed(); $('done').focus({preventScroll:true});
  }
  function shut(){
    $('bpm').blur(); if(!$('keyring').hidden){Ring.stop();hushNote();$('keyring').hidden=true;$('notesheet').querySelector('.card').append($('noterows'))}
    $('sheet').hidden=true; draw(); drawSpeed();
  }
  /* one finger on a button: up or down changes it, sideways does nothing, no movement is a tap */
  let f=null, bub=null;
  const say=()=>{if(!f)return;bub.firstChild.textContent=f.key?$('keyText').textContent:$('speedText').textContent;bub.lastChild.textContent=f.key?$('semiText').textContent:$('bpmText').textContent};
  function end(e,ok){
    if(!f||e.pointerId!==f.id) return; const was=f; f=null; bub?.remove(); bub=null; was.b.classList.remove('sliding');
    if(was.way||!ok){swallow=true;if(!ok&&was.way==='y')was.key?setKey(was.at):setSpeed(was.at,true)}
  }
  let swallow=false; // the click that follows a slide isn't a tap
  for(const b of document.querySelectorAll('.opens')){
    const key=b.classList.contains('ky'); b.onclick=()=>{const slid=swallow;swallow=false;if(!slid)open(key?'key':'tempo')};
    b.addEventListener('pointerdown',e=>{swallow=false;if(f||!song||live||!tag.contains('phone')||e.button)return;f={id:e.pointerId,b,key,x:e.clientX,y:e.clientY,at:key?settings.semis:settings.speed,way:''};try{b.setPointerCapture(e.pointerId)}catch(x){}});
    b.addEventListener('pointermove',e=>{
      if(!f||e.pointerId!==f.id) return; const x=e.clientX-f.x,y=f.y-e.clientY;
      if(!f.way){if(Math.max(Math.abs(x),Math.abs(y))<HOLD)return; f.way=Math.abs(y)>=Math.abs(x)?'y':'x'; f.y-=f.way==='y'?Math.sign(y)*HOLD:0;
        if(f.way==='y'){b.classList.add('sliding');bub=el('div',{className:'tpbub'+(key?' ky':'')},el('b'),el('span'));const r=b.getBoundingClientRect(),side=tag.contains('side');bub.style.top=Math.max(8,side?r.top+r.height/2-24:r.top-64)+'px';if(side)bub.style.right=innerWidth-r.left+10+'px';else bub.style.left=Math.max(8,r.left+r.width/2-80)+'px';$('player').append(bub);say()}}
      if(f.way!=='y') return; e.preventDefault(); const up=f.y-e.clientY;
      if(key){const v=Math.max(LOWKEY,Math.min(TOPKEY,f.at+Math.round(up/20)));if(v!==settings.semis)setKey(v)}
      else{const by=Math.round(up/14*5), v=by?Math.max(40,Math.min(200,Math.round(f.at)+by)):f.at; if(v!==settings.speed)setSpeed(v,true)} say();
    });
    b.addEventListener('pointerup',e=>end(e,true)); b.addEventListener('pointercancel',e=>end(e,false)); b.addEventListener('contextmenu',e=>e.preventDefault());
  }
  $('slower').onclick=$('slower2').onclick=()=>bump(-1); $('faster').onclick=$('faster2').onclick=()=>bump(1);
  $('stepn').onclick=e=>{const v=e.target.dataset?.n;if(v){n=+v;save()}}; $('stepu').onclick=e=>{const v=e.target.dataset?.u;if(v){unit=v;save()}};
  $('keyslide').home=0; $('keyslide').oninput=()=>setKey(+$('keyslide').value); $('keyown').onclick=()=>setKey(0); $('lower').onclick=()=>setKey(settings.semis-1); $('higher').onclick=()=>setKey(settings.semis+1);
  $('done').onclick=$('shade').onclick=shut;
  return {draw,bump,open,shut,words,busy:()=>!!f,get step(){return [n,unit]}};
})();
