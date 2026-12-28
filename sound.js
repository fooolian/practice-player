'use strict';
/* The sound. Every part goes through one stretcher, so they can't drift apart. Traps found so far are in ../CLAUDE.md. */
let ctx=null,node=null,master=null,bus=null,songGate=null,outlet=null,lanes=[],slots=[],micOn=false,clock=null,length=0,playing=false,pos=0,lastUse=0;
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
  lim.threshold.value=-1;lim.ratio.value=20;lim.attack.value=.001;lim.release.value=.08;lim.knee.value=0; outlet=c.createGain(); songGate=c.createGain(); songGate.connect(outlet); bus=channel(c,master,songGate,c.createGain()); outlet.connect(lim).connect(c.destination); // bus: the master channel, after every part and the room; songGate: always open, but for the first moment of a learning track (learn.js); outlet: everything you hear, before the limiter's own few milliseconds
  lastUse=Date.now(); return c;
}
async function stopSound(){
  const c=ctx,n=node; ctx=node=clock=ran=hall=bus=null; lanes=[]; slots=[]; playing=false; if(!c) return; c.onstatechange=null;
  if(n&&c.state==='running') await soon(n.dropBuffers(),800); // hands back the song's memory: the engine itself never lets go
  n?.disconnect(); await soon(c.close(),1500);
}
/* room: how many of your own takes can play at once. Each has a slot: one channel after the song's own. */
async function loadParts(song,room=0){
  const c=ctx; await c.started; if(!c.compReady) try{await c.audioWorklet.addModule('comp.js');c.compReady=true}catch(e){log('no compressor: '+e.message)} const own=song.parts.length*2, chans=own+room;
  const n=await SignalsmithStretch(c,{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[chans]}); // it needs an input, even unused
  n.onprocessorerror=()=>log('the pitch-and-speed engine stopped with an error');
  await n.configure({blockMs:120,intervalMs:30,splitComputation:true}); // its usual setting, with the work spread evenly
  const split=c.createChannelSplitter(chans); n.connect(split);
  const lane=(l,r)=>{const m=c.createChannelMerger(2);split.connect(m,l,0);split.connect(m,r,1);return channel(c,m)};
  lanes=song.parts.map((p,i)=>lane(i*2,i*2+1)); slots=Array.from({length:room},(_,i)=>({...lane(own+i,own+i),ch:own+i,part:null,gain:1})); for(const s of slots)s.g.gain.value=0;
  master.gain.value=song.gain*.94; // the limiter adds about half a decibel of its own
  const whole=song.parts.flatMap(p=>p.channels); length=whole.length?await n.addBuffers(whole,whole.map(b=>b.buffer)):song.seconds||0;
  if(c!==ctx) return false; node=n; log(`ready: ${song.parts.length} parts, ${Math.round(length)}s, ${c.sampleRate} Hz, ${c.state}`); return true;
}
/* ---- EQ, compressor and reverb ----
   Nothing is added until something is set, so without them the sound is exactly what it always was. In order: pan, EQ, compressor, volume. The reverb takes its share after the
   volume, so a part that's off has none. One room for everything. The sums: room.js and comp.js. Which part has what: shape.js. */
const channel=(c,from,to=master,pan=c.createStereoPanner())=>{const [dry,mid,thru,g]=[...Array.from({length:4},()=>c.createGain())];from.connect(pan).connect(dry).connect(mid).connect(thru).connect(g).connect(to);return {from,pan,dry,mid,thru,g}};
/* A second way out for a part, straight from the song to the master, while a learning track is being tried (tryTrack in app.js). l: {vol, pan, mono}, or nothing: faded out and taken away.
   How many channels it takes is settled before it's connected: changing that on something already playing silences it for good in Safari's engine (26 Dec 2026). */
function sidePath(o,l){
  const c=ctx; o.side??={}; for(const way of ['one','two']){const on=!!l&&l.mono===(way==='one'); let s=o.side[way];
    if(on&&!s){const into=c.createGain(),pan=c.createStereoPanner(),g=c.createGain();into.channelCount=way==='one'?1:2;into.channelCountMode='explicit';g.gain.value=0;pan.pan.value=l.pan;into.connect(pan).connect(g).connect(master);o.from.connect(into);s=o.side[way]={into,g,pan}}
    if(!s)continue; if(on){clearTimeout(s.away);s.away=0;s.pan.pan.setTargetAtTime(l.pan,c.currentTime,.015);s.g.gain.setTargetAtTime(l.vol,c.currentTime,.015)}
    else if(!s.away){s.g.gain.setTargetAtTime(0,c.currentTime,.015);s.away=fadedOut(c,400,()=>{o.from.disconnect(s.into);s.g.disconnect();if(o.side[way]===s)delete o.side[way]})}}
}
let wetAll=0; // the master's reverb: so much more of every part goes to the room. Not a send from the master itself, because the room comes back through it
let hall=null; // the room, while anything uses it: {key, name, way (in), out}
const slide=(p,v,t=.02)=>{const now=ctx.currentTime,at=p.value;p.cancelScheduledValues(now);p.setValueAtTime(at,now);p.linearRampToValueAtTime(v,now+t)}; // a ramp that ends: while one runs, a filter is worked out afresh for every sample
const fadedOut=(c,ms,fn)=>setTimeout(()=>{if(c===ctx)fn()},ms);
function setTone(o,t,trim=1){ // o: a lane or a slot; t: a part's sound (room.js), or nothing; {hear:[Hz, Q]} plays only that area. trim: see comp.js
  const c=ctx, list=t?.hear?[['bandpass',...t.hear,0]]:Room.stages(t), out=t?.hear?1:10**((t?.eq?.out||0)/20), kinds=list.length||out!==1?list.map(s=>s[0]).join()||'none':'', Q=([type,,q])=>/pass$/.test(type)&&type!=='bandpass'?20*Math.log10(q):q; // the browser wants the Q of a cut in dB
  if(kinds!==(o.kinds||'')){ // other filters than before: a new set is faded in as the old one goes. Made from the same sound, so the two always add up to one
    const old=o.path; o.kinds=kinds; o.path=null; if(old){slide(old.out.gain,0);fadedOut(c,150,()=>{o.pan.disconnect(old.first);old.out.disconnect()})}
    if(kinds){const first=c.createGain(),end=c.createGain();let x=first;const eq=list.map(s=>{const b=c.createBiquadFilter();b.type=s[0];b.frequency.value=s[1];b.Q.value=Q(s);b.gain.value=s[3];b.at=s.join();x.connect(b);return x=b});x.connect(end);end.gain.value=0;o.pan.connect(first);end.connect(o.mid);o.path={first,eq,out:end,level:out};slide(end.gain,out)}
    slide(o.dry.gain,kinds?0:1);
  }else if(o.path){o.path.eq.forEach((b,i)=>{const s=list[i];if(b.at===s.join())return;b.at=s.join();for(const [p,v] of [[b.frequency,s[1]],[b.Q,Q(s)],[b.gain,s[3]]])if(Math.abs(p.value-v)>1e-6)slide(p,v,.04)});if(o.path.level!==out){o.path.level=out;slide(o.path.out.gain,out,.04)}}
  const comp=t?.hear?null:Comp.full(t?.comp), say=comp&&JSON.stringify([comp,trim]);
  if(comp&&!o.comp&&c.compReady){const n=new AudioWorkletNode(c,'comp',{numberOfInputs:1,numberOfOutputs:2,outputChannelCount:[2,1],processorOptions:[comp,trim]}),wet=c.createGain();n.onprocessorerror=()=>log('the compressor stopped with an error');wet.gain.value=0;o.mid.connect(n);n.connect(wet,0).connect(o.g);slide(wet.gain,1);slide(o.thru.gain,0);o.comp={n,wet,say}}
  else if(comp&&o.comp){if(o.comp.say!==say){o.comp.say=say;o.comp.n.port.postMessage([comp,trim])}}
  else if(!comp&&o.comp){const {n,wet}=o.comp;o.comp=null;slide(wet.gain,0);slide(o.thru.gain,1);fadedOut(c,150,()=>{o.mid.disconnect(n);wet.disconnect();n.disconnect();n.port.postMessage(null)})}
  const send=t?.hear||o===bus?0:Room.send(t?.reverb)+wetAll;
  if(!o.send&&send){o.send=c.createGain();o.send.gain.value=0;o.g.connect(o.send);o.sent=0}
  if(o.send&&o.sent!==send){o.sent=send;o.send.gain.setTargetAtTime(send,c.currentTime,.02)}
}
/* The room itself: put in when the first part needs it, taken out a few seconds after the last one stops. Changed a moment after you stop turning a knob, with the new one fading in over the old. */
function setHall(h){
  const c=ctx, all=[...lanes,...slots].filter(o=>o.send), used=all.some(o=>o.sent), old=hall; if(!used&&!old) return;
  if(!used){old.idle??=setTimeout(()=>{if(hall!==old||c!==ctx)return;for(const o of [...lanes,...slots])if(o.send){o.g.disconnect(o.send);o.send.disconnect();o.send=null;o.into=null}old.out.disconnect();hall=null},5000);return}
  const o=Room.full(h), level=10**(o.ret/20), key=JSON.stringify({...o,ret:0}); if(old){clearTimeout(old.idle);old.idle=null}
  if(!old) putHall(o,key,level);
  else{if(old.key!==key){clearTimeout(old.wait);old.wait=setTimeout(()=>{if(c===ctx&&hall===old)putHall(o,key,level)},120)}else clearTimeout(old.wait); if(old.level!==level){old.level=level;slide(old.out.gain,level,.04)}}
  for(const o of all) if(o.into!==hall.way){o.send.connect(hall.way);o.into=hall.way}
}
function putHall(o,key,level){
  const c=ctx, old=hall, way=old?.way||c.createGain(), conv=c.createConvolver(), door=c.createGain(), out=c.createGain(), ears=Room.clap(o), b=c.createBuffer(2,ears[0].length,RATE); way.channelCount=1;way.channelCountMode='explicit';
  ears.forEach((x,i)=>b.copyToChannel(x,i)); conv.normalize=false;conv.buffer=b; way.connect(door).connect(conv).connect(out).connect(master); if(old){out.gain.value=0;door.gain.value=0;slide(door.gain,1,.06)}else out.gain.value=level; // the sound is let in gently: a note cut into halfway would be a clap in the new room
  hall={key,level,way,door,conv,out,name:`${o.type} ${+o.decay.toFixed(1)} s`}; if(old){slide(out.gain,level,.1);slide(old.out.gain,0,.1);fadedOut(c,300,()=>{way.disconnect(old.door);old.out.disconnect()})}
}
/* For the pictures: what a part sounds like before and after its EQ, and how far the compressor is turning it down. Only while its screen is open. */
function probe(o){if(!o.probe){const [pre,post,down]=[8192,8192,32].map(n=>{const a=ctx.createAnalyser();a.fftSize=n;a.smoothingTimeConstant=.82;a.minDecibels=-110;return a});o.pan.connect(pre);o.mid.connect(post);o.probe={pre,post,down,on:null}} if(o.probe.on!==o.comp){o.probe.on=o.comp;o.comp?.n.connect(o.probe.down,1)} return o.probe}
const unprobe=()=>{for(const o of [...lanes,...slots,...(bus?[bus]:[])])if(o.probe){o.pan.disconnect(o.probe.pre);o.mid.disconnect(o.probe.post);if(o.comp&&o.probe.on===o.comp)o.comp.n.disconnect(o.probe.down,1);o.probe=null}};
/* For the report: what the phone was working out on top of the song itself. */
const extras=()=>{const all=[...lanes,...slots.filter(s=>s.part)],eq=all.filter(o=>o.path),n=eq.reduce((s,o)=>s+o.path.eq.length,0),comp=all.filter(o=>o.comp).length,wet=all.filter(o=>o.sent).length;return (eq.length?`, EQ on ${eq.length} (${n} filters)`:'')+(comp?`, comp on ${comp}`:'')+(wet&&hall?`, reverb on ${wet} (${hall.name})`:'')+(bus?.path||bus?.comp?`, master ${[bus.path&&'EQ',bus.comp&&'comp'].filter(Boolean).join(' and ')}`:'')};
/* Every change goes through here. The engine's answer sets our own clock, because Safari doesn't pass on its position messages. */
async function change(o={}){
  if(!node) return; const n=node,l=settings.loop,m=await n.schedule({rate:trial?.own?1:settings.speed/100,semitones:trial?.own?0:settings.semis,loopStart:l?l[0]:0,loopEnd:l?l[1]:0,...o}); if(n===node) clock=m;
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
  log(`play at ${pos.toFixed(1)}s, ${percent(settings.speed)}, pitch ${settings.semis}${settings.loop?', looping':''}, ${lanes.length+slots.filter(s=>s.part).length} parts${extras()}`); return true;
}
async function pause(){follow();checkRun();playing=false;ran=null;lastUse=Date.now();await change({active:false});log('paused at '+pos.toFixed(1)+'s')}
async function jump(p){pos=Math.max(0,Math.min(length-.05,p));await change({active:playing,input:pos})}
/* Starts the song at p so that it's heard at 'when' on the engine's clock: for recording, where the exact moment matters.
   Live, the engine is on time by its own clock (measured at several speeds: player-tests/record.mjs); only running flat out, in stretch.js, is it 60 ms late. */
async function playAt(p,when){pos=p;await change({active:true,input:p,output:when});playing=true;ran={wall:Date.now(),ctx:ctx.currentTime};seen={t:-1,at:Date.now()}}
/* The sound's clock falls behind the real one if the phone can't keep up. */
function checkRun(){if(!ran||!ctx||!playing)return;const w=(Date.now()-ran.wall)/1000,late=w-(ctx.currentTime-ran.ctx);if(w>3)log(`played ${w.toFixed(0)}s, fell behind by ${late.toFixed(2)}s${extras()}`);ran={wall:Date.now(),ctx:ctx.currentTime}}
setInterval(()=>{if(ctx&&!playing&&!micOn&&ctx.state==='running'&&node&&!Ring.holding&&Date.now()-lastUse>60000)ctx.suspend().catch(()=>{})},5000); // rest when idle; not at once, or the lock screen's play button goes
let seen={t:-1,at:0};
const stalled=()=>{if(!playing||!ctx||document.hidden){seen.at=Date.now();return false}if(ctx.currentTime!==seen.t){seen={t:ctx.currentTime,at:Date.now()};return false}return Date.now()-seen.at>2000};
