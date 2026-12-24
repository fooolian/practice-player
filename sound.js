'use strict';
/* The sound. Every part goes through one stretcher, so they can't drift apart. Traps found so far are in ../CLAUDE.md. */
let ctx=null,node=null,master=null,outlet=null,lanes=[],slots=[],micOn=false,clock=null,length=0,playing=false,pos=0,lastUse=0;
const settings={speed:100,semis:0,loop:null}; // speed in %, loop as [start,end] in seconds
const mem=(()=>{try{return JSON.parse(localStorage.getItem('practice-log')||'[]')}catch(e){return []}})();
function log(s){mem.push(new Date().toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'})+' '+s);while(mem.length>200)mem.shift();try{localStorage.setItem('practice-log',JSON.stringify(mem))}catch(e){}}
addEventListener('error',e=>log('error: '+e.message)); addEventListener('unhandledrejection',e=>log('error: '+(e.reason?.message||e.reason)));
const soon=(p,ms)=>Promise.race([p.then(()=>true,()=>false),new Promise(r=>setTimeout(()=>r(false),ms))]);

/* Call this straight from a tap: phones only let a tap start sound. */
function startSound(){
  try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){} // music: carries on when locked, ignores the silent switch
  const c=ctx=new AudioContext({latencyHint:'playback',sampleRate:RATE}); c.onstatechange=()=>{if(c===ctx)log('sound: '+c.state)};
  c.started=soon(c.resume(),4000);
  master=c.createGain(); const lim=c.createDynamicsCompressor(); // only catches stray peaks
  lim.threshold.value=-1;lim.ratio.value=20;lim.attack.value=.001;lim.release.value=.08;lim.knee.value=0; outlet=c.createGain(); master.connect(outlet).connect(lim).connect(c.destination); // outlet: everything you hear, before the limiter's own few milliseconds
  lastUse=Date.now(); return c;
}
async function stopSound(){
  const c=ctx,n=node; ctx=node=clock=ran=null; lanes=[]; slots=[]; playing=false; if(!c) return; c.onstatechange=null;
  if(n&&c.state==='running') await soon(n.dropBuffers(),800); // hands back the song's memory: the engine itself never lets go
  n?.disconnect(); await soon(c.close(),1500);
}
/* room: how many of your own takes can play at once. Each has a slot: one channel after the song's own. */
async function loadParts(song,room=0){
  const c=ctx; await c.started; const own=song.parts.length*2, chans=own+room;
  const n=await SignalsmithStretch(c,{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[chans]}); // it needs an input, even unused
  n.onprocessorerror=()=>log('the pitch-and-speed engine stopped with an error');
  await n.configure({blockMs:120,intervalMs:30,splitComputation:true}); // its usual setting, with the work spread evenly
  const split=c.createChannelSplitter(chans); n.connect(split);
  const lane=(l,r)=>{const m=c.createChannelMerger(2),pan=c.createStereoPanner(),g=c.createGain();split.connect(m,l,0);split.connect(m,r,1);m.connect(pan).connect(g).connect(master);return {g,pan}};
  lanes=song.parts.map((p,i)=>lane(i*2,i*2+1)); slots=Array.from({length:room},(_,i)=>({...lane(own+i,own+i),ch:own+i,part:null,gain:1})); for(const s of slots)s.g.gain.value=0;
  master.gain.value=song.gain*.94; // the limiter adds about half a decibel of its own
  const whole=song.parts.flatMap(p=>p.channels); length=whole.length?await n.addBuffers(whole,whole.map(b=>b.buffer)):song.seconds||0;
  if(c!==ctx) return false; node=n; log(`ready: ${song.parts.length} parts, ${Math.round(length)}s, ${c.sampleRate} Hz, ${c.state}`); return true;
}
/* Every change goes through here. The engine's answer sets our own clock, because Safari doesn't pass on its position messages. */
async function change(o={}){
  if(!node) return; const n=node,l=settings.loop,m=await n.schedule({rate:settings.speed/100,semitones:settings.semis,loopStart:l?l[0]:0,loopEnd:l?l[1]:0,...o}); if(n===node) clock=m;
}
let rounds=0;
function follow(){
  if(!playing||!clock?.active) return pos; let p=clock.input+(ctx.currentTime-clock.output)*clock.rate; const l=settings.loop; rounds=0;
  if(l&&p>=l[1]){const n=l[1]-l[0];rounds=Math.floor((p-l[0])/n);p=l[0]+(p-l[0])%n} return pos=Math.max(0,p);
}
let ran=null;
async function play(){
  if(!node||playing) return false; const c=ctx;
  // Safari can go silent while claiming to play (bugs.webkit.org 276687). Sleeping and waking it is the known cure, so do that after any rest.
  if(c.state==='running'&&Date.now()-lastUse>1500) await soon(c.suspend(),500);
  if(!await soon(c.resume(),2500)&&c.state!=='running'){log('would not start: '+c.state);return false}
  if(pos>=length-.05) pos=0; if(settings.loop&&(pos<settings.loop[0]||pos>=settings.loop[1])) pos=settings.loop[0];
  await change({active:true,input:pos}); playing=true; ran={wall:Date.now(),ctx:c.currentTime}; seen={t:-1,at:Date.now()};
  log(`play at ${pos.toFixed(1)}s, ${settings.speed}%, pitch ${settings.semis}${settings.loop?', looping':''}`); return true;
}
async function pause(){follow();checkRun();playing=false;ran=null;lastUse=Date.now();await change({active:false});log('paused at '+pos.toFixed(1)+'s')}
async function jump(p){pos=Math.max(0,Math.min(length-.05,p));await change({active:playing,input:pos})}
/* Starts the song at p so that it's heard at 'when' on the engine's clock: for recording, where the exact moment matters.
   Live, the engine is on time by its own clock (measured at several speeds: player-tests/record.mjs); only running flat out, in stretch.js, is it 60 ms late. */
async function playAt(p,when){pos=p;await change({active:true,input:p,output:when});playing=true;ran={wall:Date.now(),ctx:ctx.currentTime};seen={t:-1,at:Date.now()}}
/* The sound's clock falls behind the real one if the phone can't keep up. */
function checkRun(){if(!ran||!ctx||!playing)return;const w=(Date.now()-ran.wall)/1000,late=w-(ctx.currentTime-ran.ctx);if(w>3)log(`played ${w.toFixed(0)}s, fell behind by ${late.toFixed(2)}s`);ran={wall:Date.now(),ctx:ctx.currentTime}}
setInterval(()=>{if(ctx&&!playing&&!micOn&&ctx.state==='running'&&node&&Date.now()-lastUse>60000)ctx.suspend().catch(()=>{})},5000); // rest when idle; not at once, or the lock screen's play button goes
let seen={t:-1,at:0};
const stalled=()=>{if(!playing||!ctx||document.hidden){seen.at=Date.now();return false}if(ctx.currentTime!==seen.t){seen={t:ctx.currentTime,at:Date.now()};return false}return Date.now()-seen.at>2000};
