'use strict';
/* ---- the transport pad (version 42; preview/song-page/README.md, "Round fourteen") ----
   Phones only: back, Play and on in one piece (#pad). The middle plays or pauses as the finger lifts. An edge: a tap is one step from where you are, quick taps add up, holding is the previous or next section (or loop). Upright, sliding anywhere on it moves through the song: slowly for fine, fast for far; the music moves once, on letting go. On its side there's no sliding.
   The step is in the song's own beats (beatList) and its own beats in a bar, and is kept on this device. */
const Jog=(()=>{
  const FINE=.03, FAR=.6, SLOW=80, FAST=1000, HOLD=450, SLOP=8, AGAIN=900; // seconds of song for each point, for a slow and a fast finger (points a second): guesses until a real thumb has tried them
  const STEPS=[['beat','Beat'],['1','1 bar'],['2','2 bars'],['4','4 bars'],['s','5 s']], tag=document.documentElement.classList, on=()=>tag.contains('phone'), pad=$('pad');
  let size='1', f=null, run={n:0,t:0,at:0}, last=0, bubT=0; try{const k=localStorage.getItem('jump-step');if(STEPS.some(s=>s[0]===k))size=k}catch(e){}
  const now=()=>song&&bpm()>0?size:'s', words=(n=1)=>{const j=now(),m=j==='s'?5*n:j==='beat'?n:n*j;return m+(j==='s'?' s':(j==='beat'?' beat':' bar')+(m>1?'s':''))};
  /* n beats on from t, by the song's own beats; before the first and after the last, by the nearest gap */
  function beatsOn(t,n){
    const B=beatList(),z=B.length-1; if(z<1) return t+n*60/bpm(); const a=B[1]-B[0],b=B[z]-B[z-1];
    let i=B.findLastIndex(x=>x<=t), at=i<0?(t-B[0])/a:i>=z?z+(t-B[z])/b:i+(t-B[i])/(B[i+1]-B[i]); at+=n;
    return at<0?B[0]+at*a:at>=z?B[z]+(at-z)*b:B[Math.floor(at)]+(at%1)*(B[Math.floor(at)+1]-B[Math.floor(at)]);
  }
  const place=t=>{const l=tab==='song'&&list==='loops'&&settings.loop&&my.loops.find(s=>s.a===settings.loop[0]&&s.b===settings.loop[1]);if(l)return l.name;const s=secs(),i=s.findLastIndex(s=>s.a<=t+.01);return i>=0?called(i):''};
  function bubble(text,t,x){
    let b=$('jogbub'); if(!b){b=el('div',{id:'jogbub',className:'tpbub'},el('b'),el('span'));$('player').append(b)}
    b.firstChild.textContent=mmss(Math.floor(t*10+.001)/10)+'.'+Math.floor(t*10+.001)%10; b.lastChild.textContent=text; const r=pad.getBoundingClientRect(),w=b.offsetWidth;
    if(tag.contains('side')){b.style.left=r.left-w-12+'px';b.style.top=r.top+r.height/2-24+'px'}else{b.style.left=Math.max(8,Math.min(innerWidth-w-8,(x??r.left+r.width/2)-w/2))+'px';b.style.top=r.top-58+'px'}
    clearTimeout(bubT); bubT=setTimeout(()=>b.remove(),AGAIN);
  }
  const ready=()=>!busy&&!live&&length>0;
  function by(d){
    if(!ready()) return; const T=Date.now(), quick=T-run.t<AGAIN&&run.n*d>0; follow(); const from=T-run.t<AGAIN?run.at:pos; // counted from where the last tap landed, not from where the sound has got to
    run={n:quick?run.n+d:d,t:T,at:0}; const l=settings.loop,o=l&&from>=l[0]-.05&&from<l[1]?l:null, j=now(); let t=j==='s'?from+5*d:beatsOn(from,d*(j==='beat'?1:j*beatsIn())), text=(d<0?'−':'+')+words(Math.abs(run.n));
    if(t<(o?o[0]:0)){t=o?o[0]:0;text=o?'Loop start':'Start';run.n=0}else if(o&&t>=o[1])t=o[0]+(t-o[0])%(o[1]-o[0]);else if(!o&&t>=length-.05){t=length-.05;text='End';run.n=0}
    run.at=t; entered=-1; land(t); Page.chase(); bubble(text,t);
  }
  function far(d){if(!ready())return;run.t=0;follow();const was=pos;Page.step(d);bubble(pos===was?d<0?'Start':'No more':place(pos),pos)}
  const lit=b=>{for(const k of pad.children)k.classList.toggle('hit',k===b)}, dir=b=>b===$('prev')?-1:b===$('next')?1:0;
  function end(e,ok){
    const g=f; if(!g||e.pointerId!==g.id) return; f=null; clearTimeout(g.timer); lit(); last=Date.now();
    if(g.mode==='go'){const p=hand;hand=null;if(ok&&p!==null){land(p);Page.chase()}else{$('jogbub')?.remove();wave()}}
    else if(ok&&!g.mode){if(g.d)by(g.d);else if(g.b)$('play').onclick()}
  }
  pad.addEventListener('pointerdown',e=>{
    last=Date.now(); if(!on()||e.button||f||live) return; const b=e.target.closest('button'), d=dir(b), g=f={id:e.pointerId,b,d,x:e.clientX,y:e.clientY,lx:e.clientX,lt:e.timeStamp,v:0,mode:''}; lit(b); try{pad.setPointerCapture(e.pointerId)}catch(x){}
    if(d)g.timer=setTimeout(()=>{if(f!==g||g.mode)return;g.mode='held';far(d)},HOLD);
  });
  pad.addEventListener('pointermove',e=>{
    const g=f; if(!g||g.id!==e.pointerId||g.mode==='held'||g.mode==='none') return; const x=e.clientX-g.x,y=e.clientY-g.y;
    if(!g.mode){if(Math.hypot(x,y)<SLOP)return;clearTimeout(g.timer);lit();g.mode=!tag.contains('side')&&Math.abs(x)>Math.abs(y)&&ready()&&hand===null?'go':'none';g.lx=e.clientX;g.lt=e.timeStamp;if(g.mode==='go'){run.t=0;follow();hand=pos;bubble(place(hand),hand,e.clientX)}return}
    const m=e.clientX-g.lx,dt=Math.max(4,e.timeStamp-g.lt); if(!m) return; g.lx=e.clientX;g.lt=e.timeStamp;g.v+=(Math.abs(m)/dt*1000-g.v)*Math.min(1,dt/40);
    const k=Math.max(0,Math.min(1,(g.v-SLOW)/(FAST-SLOW))), l=settings.loop; hand=Math.max(l?l[0]:0,Math.min((l?l[1]:length)-.05,hand+m*(FINE+(FAR-FINE)*k**1.5))); wave(); bubble(place(hand),hand,e.clientX);
  });
  pad.addEventListener('pointerup',e=>end(e,true)); pad.addEventListener('pointercancel',e=>end(e,false)); pad.addEventListener('contextmenu',e=>{if(on())e.preventDefault()});
  /* the click that follows a finger only makes sure the sound is awake; a click without one (keyboard, VoiceOver, the Mac) does what a tap does */
  pad.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(on()&&e.detail&&Date.now()-last<700){e.stopPropagation();if(playing&&ctx?.state==='suspended')ctx.resume().catch(()=>0);return}const d=dir(b);if(d)by(d)},true); // Play's own is in app.js
  pad.addEventListener('keydown',e=>{const d={ArrowLeft:-1,ArrowRight:1}[e.key];if(!on()||!d)return;e.preventDefault();e.stopPropagation();e.shiftKey?far(d):by(d)});
  function draw(){
    for(const [id,d] of [['prev','Back '],['next','On ']]){const b=$(id);b.lastElementChild.textContent=words();b.setAttribute('aria-label',d+words()+'. Hold for the '+(d==='On '?'next':'previous')+(tab==='song'&&list==='loops'&&my.loops?.length&&!Page.zoomed()?' loop':' section'))}
    $('jumpstep').replaceChildren(...STEPS.map(([k,n])=>{const b=el('button',{textContent:n,disabled:k!=='s'&&!(bpm()>0),onclick:()=>{size=k;try{localStorage.setItem('jump-step',k)}catch(e){}draw()}});press(b,k===now());return b}));
  }
  return {draw,busy:()=>!!f,recent:()=>on()&&Date.now()-last<350,beatsOn,get step(){return now()}};
})();
