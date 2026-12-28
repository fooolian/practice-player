'use strict';
/* ---- recording ----
   The Record tab has four faces (rview): ready, live (counting in or recording), done (the take you've just made) and measure (how late the headphones are).
   Everything happens on the sound engine's own clock: the song is started for an exact moment, and rec.js stamps what the microphone hears with the same clock.
   The microphone goes on before anything plays, because turning it on stops the sound for a moment. Takes themselves: takes.js. */
let live=null, rview='ready', review=null, recPart=null, recName=null, recRange='all', mic=null, cap=null;
const nap=ms=>new Promise(r=>setTimeout(r,ms)), NEW='New part', dB=v=>10**(v/20);
const pref=(k,first)=>{try{return {...first,...JSON.parse(localStorage.getItem(k)||'{}')}}catch(e){return {...first}}}, remember=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const click=pref('click',{when:'count',bars:1,accent:true,sound:'Wood',vol:-6}), guide={on:false,vol:pref('guide',{vol:0}).vol}; // guide: the original of the part you're recording. Off each time.
const pipe=pref('note',{when:'off',many:false,just:false,oct:4,sound:'Sax',vol:-10}); // the note to sing from: off, count (during the count-in) or all (all the way through)
let late=pref('late',{ms:null}); // how late a take lands with these headphones, in ms
const lateMs=()=>late.ms??80; // 80: measured with ordinary wired headphones on an iPhone
const lateWords=()=>late.ms==null?'headphones not measured, 80 ms assumed':`headphones ${late.ms} ms late (${JSON.stringify(late.rounds)})`;
const reddot=()=>el('i',{className:'reddot'});

/* ---- your parts and takes, in the song ---- */
const OWN=['#f0a3c0','#8fd0ee','#e8b25c','#d9b3f5','#6f9be8','#e08a62'], ours=()=>parts.slice(theirs.length);
const hue=n=>theirs.includes(n)?HUES[n]||'#a9afb9':OWN[Math.max(0,n===NEW?ours().length:ours().indexOf(n))%OWN.length];
/* What a part is called on the screen. Parts of your own are renamed outright; for the song's own, the name you give is kept beside the real one (my.names). */
const partLabel=n=>my?.names?.[n]||n;
function nameParts(){parts=[...theirs,...new Set(takes.map(t=>t.part).filter(n=>!theirs.includes(n)))]}
const slotOf=n=>slots.find(s=>s.part===n), reviewing=n=>review&&review.take.part===n?review.hear:null;
const guideLevel=()=>guide.on?dB(guide.vol):0;
/* Where a take plays, the original is silent; everywhere else it carries on. */
function masks(){
  lanes.forEach((o,i)=>{const n=parts[i],s=slotOf(n),h=reviewing(n),want=s&&!plain&&!trial&&live?.part!==n&&h!=='orig'&&h!=='both'?[s.from,s.from+s.long]:[0,0]; if(o.mask===want.join())return; o.mask=want.join(); if(node)for(const c of [i*2,i*2+1])node.mask(c,...want)});
}
/* A take is turned up or down to match the part it stands in for, but never up by more than MOST_UP dB from what the microphone gave: with hardly any voice in it, that would only be hiss. */
const MOST_UP=24;
/* How much that was, in words: more means a quieter voice at the microphone, and more hiss with it. null: not known, or not playing */
function lift(t){
  const s=slotOf(t.part); if(s?.take!==t||!Number.isFinite(s.up)) return null; const d=Math.round(s.up), hot=s.fit<1, k=hot?'hot':s.up>MOST_UP-.05?'faint':d>12?'quiet':'good';
  return {k,short:[sign(d)+' dB',`, ${{hot:'too loud',faint:'too quiet',quiet:'a bit quiet',good:'good'}[k]}`],long:`${d>0?`Turned up ${d} dB`:d<0?`Turned down ${-d} dB`:'Level left as it was'} to match. `+{hot:'It was too loud for the microphone, so it may be distorted: move back a little.',faint:'That’s the most allowed: there’s hardly any voice in it.',quiet:'A bit quiet: closer or louder means less hiss.',good:'A good level.'}[k]};
}
async function placeTake(t){
  const s=slotOf(t.part)||slots.find(s=>!s.part); if(!s) return false; const n=node, f=await fitTake(t); if(n!==node||!t.used) return true;
  const i=theirs.indexOf(t.part), was=lives[i], target=was?.comes.length&&was.own>wholeLoud-25?was.own:theirs.length?wholeLoud-6:-16; // as loud as the part it stands in for; a new part sits a little under the whole song
  Object.assign(s,{part:t.part,take:t,from:f.from,long:f.data.length,env:f.env,live:f.live,gain:Math.min(10**((target-f.loudness)/20),1.4/(.98*master.gain.value),10**((MOST_UP-f.up)/20)),fit:f.up}); s.up=f.up+20*Math.log10(s.gain); log(`level: take ${t.n} turned up ${s.up.toFixed(1)} dB`);
  node.slot(s.ch,f.from,f.data,[f.data.buffer]); refresh(); return true;
}
let wholeLoud=-16;
function dropSlot(n){const s=slotOf(n);if(!s)return;s.part=s.take=null;s.g.gain.setTargetAtTime(0,ctx.currentTime,.01);node?.slot(s.ch,0,null);refresh()}
function refresh(){
  lives=[...lives.slice(0,theirs.length),...ours().map(n=>slotOf(n)?.live||{loud:new Float32Array(1).fill(-100),own:-100,comes:[]})];
  if(song.own){ // its picture is made of your takes
    const f=new Float32Array(Math.max(1,Math.ceil(length*FINE))); let top=.05; for(const s of slots)if(s.part)s.env.forEach((v,i)=>{const k=i+Math.round(s.from*FINE/RATE);if(k<f.length){f[k]=Math.max(f[k],v*Math.min(1,s.gain));top=Math.max(top,f[k])}});
    fine=f.map(v=>v/top); peaks=Array.from({length:300},(_,k)=>{let m=0;for(let j=Math.floor(k/300*f.length);j<(k+1)/300*f.length;j++)m=Math.max(m,fine[j]);return m});
  }
  mixNow();
}
/* As a song opens. Gives back what to say if a take couldn't be read. */
async function loadTakes(ok){
  let bad=''; wholeLoud=lives.whole??-16; for(const t of takes.filter(t=>t.used)){if(!ok())return '';try{await placeTake(t)}catch(e){log(`take ${t.part} ${t.n} didn’t open: ${e.message}`);bad=`Take ${t.n} of ${t.part} couldn’t be opened. It hasn’t been deleted.`}} if(ok()&&ctx)refresh(); return bad;
}
/* Choose which one plays: a take, or null for the original. */
async function useTake(n,t){
  const saves=[]; for(const x of takesOf(n)) if(x.used!==(x===t)){x.used=x===t;saves.push(saveTake(x))}
  plain=false; drawParts(); drawTakes();
  if(!t) dropSlot(n); else{const s=slotOf(n);if(s){node?.slot(s.ch,0,null);s.part=null}
    try{if(!await placeTake(t)){const p=playing,at=pos;await Promise.all(saves);await openSong(song,at,p)}}catch(e){log('take: '+e.message);say(`That take couldn’t be opened: ${e.message}.`)}}
  draw();
}
let lastBinned=null;
async function binTake(t){
  const was=t.used; t.used=false; t.binned=Date.now(); try{await putTakes(ts=>ts.put(plainTake(t)))}catch(e){t.used=was;delete t.binned;say('Couldn’t bin it: '+e.message);return false}
  lastBinned={song:t.song,takes:[t],used:t,words:`Take ${t.n} binned.`};
  if(slotOf(t.part)?.take===t) dropSlot(t.part); takes=takes.filter(x=>x!==t); nameParts(); if(my.solo&&!parts.includes(my.solo))my.solo=null; my.also=(my.also||[]).filter(n=>parts.includes(n)); if(recPart&&recPart!==NEW&&!parts.includes(recPart)) recPart=null;
  if(song.own&&!takes.length) setLength(0); refresh(); log(`binned ${t.part} ${t.n}`);
}
/* A whole part of your own: its takes go to the bin together, and come back together. */
async function deletePart(n){
  const list=takesOf(n), used=usedTake(n), at=Date.now(); if(theirs.includes(n)||!list.length||live) return; if(playing) await go(false);
  for(const t of list){t.used=false;t.binned=at} try{await putTakes(ts=>{for(const t of list)ts.put(plainTake(t))})}catch(e){for(const t of list){delete t.binned;t.used=t===used}say('Couldn’t delete it: '+e.message);return}
  lastBinned={song:song.id,takes:list,used:used||null,words:`“${n}” deleted.`}; if(slotOf(n)) dropSlot(n); takes=takes.filter(t=>!list.includes(t)); nameParts(); if(my.solo===n)my.solo=null; my.also=(my.also||[]).filter(x=>x!==n); if(recPart===n)recPart=null;
  if(song.own&&!takes.length) setLength(0); keep(); refresh(); log(`deleted a part of my own, ${list.length} takes`); copySoon(); draw();
}
const undoRow=after=>lastBinned?.song===song?.id?[el('div',{className:'line binned'},lastBinned.words,el('button',{className:'link',textContent:'Put it back',onclick:async()=>{await unbin();after?.()}}))]:[];
async function unbin(){
  const l=lastBinned; if(!l||l.song!==song.id||live||busy) return; lastBinned=null; for(const t of l.takes)delete t.binned; takes=[...takes,...l.takes].sort((x,y)=>x.id-y.id); nameParts(); const end=Math.max(...l.takes.map(t=>t.b)); if(song.own&&end>length)setLength(end);
  try{await putTakes(ts=>{for(const t of l.takes)ts.put(plainTake(t))})}catch(e){log('putting back: '+e.message)} if(l.used) await useTake(l.used.part,l.used); else draw();
}
function setLength(n){length=n;song.seconds=n;$('seek').max=Math.max(1,Math.floor(n));saveSong(song).catch(e=>log('not saved: '+e.message))}

/* ---- the microphone ---- */
const session=t=>{try{if(navigator.audioSession)navigator.audioSession.type=t}catch(e){}};
const micName=s=>/^(iphone|ipad|built|headset|wired|usb|external|macbook|default|fake)/i.test(s||'')?s:'another microphone'; // others can hold a person's name
async function micOpen(){
  if(!navigator.mediaDevices?.getUserMedia) throw new Error('this browser has no microphone for web pages');
  const c=ctx, began=performance.now(); stopCopy(); micOn=true; session('play-and-record'); let stream;
  try{if(!c.recReady){await c.audioWorklet.addModule('rec.js');c.recReady=true}
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1}})}
  catch(e){micOn=false;session('playback');log(`microphone refused: ${e.name} ${e.message}`);throw new Error(e.name==='NotAllowedError'?'the phone didn’t allow the microphone':'the microphone wouldn’t open ('+(e.name||e.message)+')')}
  const track=stream.getAudioTracks()[0], m=mic={stream,peak:0,heard:false};
  try{
    track.onended=()=>{log('the microphone was taken away');if(live)leftPage()};
    if(c.state!=='running') await soon(c.resume(),3000);
    m.src=c.createMediaStreamSource(stream); m.node=new AudioWorkletNode(c,'rec',{numberOfInputs:2,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'}); m.quiet=c.createGain(); m.quiet.gain.value=0;
    m.node.port.onmessage=({data})=>{let p=0;for(const v of data.data){const a=Math.abs(v);if(a>p)p=a}m.peak=Math.max(p,m.peak*.85);if(p>0)m.heard=true;cap?.put(data)};
    m.src.connect(m.node); m.out=outlet; m.out.connect(m.node,0,1); m.node.connect(m.quiet); m.quiet.connect(c.destination); // joined up, silently, or Safari may not run it
    for(let i=0;i<60&&!m.heard;i++) await nap(50);
    const s=track.getSettings?.()||{}; log(`microphone on: ${micName(track.label)}, ${s.sampleRate||'?'} Hz, in ${Math.round(performance.now()-began)} ms, output delay ${Math.round((c.outputLatency||0)*1000)} ms, ${m.heard?'hears sound':'SILENT'}`);
    if(!m.heard) throw new Error('the microphone gave only silence'); await nap(300);
  }catch(e){await micClose();throw e}
}
async function micClose(){
  const m=mic; mic=cap=null; micOn=false; if(!m){session('playback');return}
  m.stream.getTracks().forEach(t=>{t.onended=null;t.stop()}); if(m.node){m.node.port.postMessage('stop');m.node.port.onmessage=null} m.src?.disconnect(); if(m.out)try{m.out.disconnect(m.node)}catch(e){} m.node?.disconnect(); m.quiet?.disconnect();
  session('playback'); await nap(150); if(ctx&&ctx.state!=='running') await soon(ctx.resume(),3000); lastUse=Date.now(); log('microphone off, sound '+ctx?.state);
}
/* Turning the microphone off moves the phone's sound over, and its clock can stand still for half a second a moment later. So wait until it has run evenly for 0.4 seconds. */
async function steady(){
  const c=ctx, began=performance.now(); if(!c||c.state!=='running') return; let w=began, t=c.currentTime, since=w, worst=0;
  while(performance.now()-began<2500){await nap(40); const w2=performance.now(), t2=c.currentTime, gap=(w2-w)/1000-(t2-t); w=w2;t=t2; if(gap>.1){since=w;worst=Math.max(worst,gap)} if(w-since>400)break}
  log(`sound settled in ${Math.round(performance.now()-began)} ms${worst?', after standing still for '+worst.toFixed(2)+'s':''}`);
}
/* Says in the report whether the first seconds of playing a take back stood still, and when: one long stop or several short ones. */
async function watchStart(){
  const c=ctx, w0=performance.now(), t0=c.currentTime; let told=0, had=0;
  while(playing&&c===ctx&&performance.now()-w0<15000&&!document.hidden){await nap(50); const lost=(performance.now()-w0)/1000-(c.currentTime-t0); if(lost<=had+.01&&lost>told+.08){log(`playing it back: lost ${(lost-told).toFixed(2)}s by ${((performance.now()-w0)/1000).toFixed(1)}s in`);told=lost} had=lost}
}
/* Keeps the screen on: if the phone locked itself in the middle of a song, it would take the microphone away. */
let awake=null;
async function stayAwake(on){try{if(on)awake??=await navigator.wakeLock?.request('screen');else{const a=awake;awake=null;await a?.release()}}catch(e){log('screen: '+e.message)}}
/* Catches the sound for one take, from a given moment on the engine's clock, and saves it two seconds at a time. */
function catcher(t,first){
  let buf=new Int16Array(PIECE), at=0, k=0, failed=null; const all=[], waiting=[], bars=[], ear=[]; // ear: the first half minute, count-in and all, with what the headphones played
  const store=(k,x)=>waiting.push(putTakes((_,ps)=>ps.put(x,[t.id,k])).catch(e=>{if(!failed)log('saving while recording: '+e.message);failed=e}));
  waiting.push(putTakes(ts=>ts.put(plainTake(t))).catch(e=>{failed=e}));
  return {bars,missing:0,
    /* The headphones leak a little into the microphone. Finding the song in there says how late this very take is: it changes by 10 ms or so from one to the next. */
    async heardLate(){
      const n=ear.reduce((n,e)=>n+e.data.length,0), ref=new Float32Array(n), mic=new Float32Array(n); let at=0; for(const e of ear.splice(0)){ref.set(e.ref,at);mic.set(e.data,at);at+=e.data.length}
      const known=late.ms!=null; return Measure.leak(ref,mic,RATE,known?Math.max(5,late.ms-40):20,known?late.ms+40:260,known?6:7);
    },
    put({frame,data,ref,missing}){if(ref&&ear.length<RATE*30/2048&&(!ear.length||frame===ear[ear.length-1].frame+2048))ear.push({frame,data,ref}); let i=frame-first; if(i+data.length<=0)return; const n=all.length*PIECE+at; if(i>n&&i>0){this.missing+=i-Math.max(n,0)} this.missing+=missing;
      for(let j=0;j<data.length;j++){const p=i+j-all.length*PIECE; if(p<0)continue; if(p>=PIECE){all.push(buf);store(k++,buf);buf=new Int16Array(PIECE);at=0;j--;continue} buf[p]=Math.max(-32768,Math.min(32767,Math.round(data[j]*32768)));at=p+1;
        const b=Math.floor((i+j)/2205); if(!(Math.abs(data[j])<=(bars[b]||0))) bars[b]=Math.abs(data[j])}},
    keepSoFar(){if(at)store(k,buf.slice(0,at))}, // the phone is about to stop us
    async end(){cap=null;if(at){const x=buf.slice(0,at);all.push(x);store(k,x)}await Promise.all(waiting);return {raw:joined(all),failed}}};
}

/* ---- the click ---- */
const beatsIn=()=>my.beats||4;
/* The song's beats, doubled or halved if you've said the beat is. A recording of your own is steady from the start. */
function beatList(){
  if(!song.beats?.length){const q=60/bpm(),out=[];for(let t=0;t<length;t+=q)out.push(t);return out}
  const r=bpm()/song.bpm,b=song.beats; if(r>1.5)return b.flatMap((t,i)=>i<b.length-1?[t,(t+b[i+1])/2]:[t]); return r<.75?b.filter((_,i)=>i%2===0):b;
}
/* The beat the count-in leads to: the first one of what you're recording that has music on it. {j: which beat, first: when, gap: from one to the next, from: when the music starts}
   Beats the Mini only found later on are counted back from there (j below 0), but never to before the first sound: in Kiss that led to a beat too early (27 Dec 2026). */
function firstBeat(a,b){
  const B=beatList(), usual=60/bpm(), from=Learn.starts>a&&Learn.starts<(b??length)?Learn.starts:a; let j=B.findIndex(t=>t>=a-.06),gap=usual,first=a; if(j<0)return {j:0,first,gap,from};
  while(j<B.length-1&&B[j]<from-usual/4&&from>a)j++; first=B[j];
  const d=[];for(let i=j;i<j+8&&i<B.length-1;i++)d.push(B[i+1]-B[i]); if(d.length)gap=d.sort((x,y)=>x-y)[d.length>>1];
  while(first-gap>=(from>a?Math.max(a-.06,from-gap/4):a-.06)){first-=gap;j--} return {j,first,gap,from};
}
/* When the clicks fall and when the song starts, on the engine's clock. music: when its first sound comes, which may be a moment later. */
function planClicks(a,b,speed,t0,open){
  if(pipe.when!=='off'&&(click.when==='off'||!click.bars)) t0+=1.5; // no count-in to give the note in, so make a moment for it
  const B=open?null:beatList(), nb=beatsIn(), n=click.when==='off'?0:click.bars*nb, {j,first,gap,from}=B?firstBeat(a,b):{j:0,first:0,gap:60/bpm(),from:a};
  const g=gap/speed, phase=(first-a)/speed, beat=t0+Math.max(n*g,phase), ts=beat-phase, one=my.one??j, loud=i=>click.accent&&((i-one)%nb+nb)%nb===0, list=[];
  for(let i=0;i<n;i++) list.push({t:beat-(n-i)*g,loud:my.one==null?click.accent&&i%nb===0:loud(j-n+i),count:i%nb+1});
  return {ts,music:ts+(from-a)/speed,count:list,through:click.when!=='all'?()=>null:open?i=>({t:ts+i*gap,loud:loud(i)}):i=>{const k=Math.max(0,j)+i;return B[k]<b?{t:ts+(B[k]-a)/speed,loud:loud(k)}:null}};
}
const SOUNDS={Wood:(t,l)=>(Math.sin(t*2*Math.PI*(l?1250:900))+.5*Math.sin(t*2*Math.PI*(l?2700:1950)))*Math.exp(-t*140)*.7,Beep:(t,l)=>Math.sin(t*2*Math.PI*(l?1500:1000))*Math.min(1,t*500)*Math.min(1,Math.max(0,.06-t)*200),'Hi-hat':(t,l,s)=>{const x=Math.random()*2-1,y=x-s.x;s.x=x;return y*Math.exp(-t*(l?45:90))*.6}};
let ticking=[];
function tickAt(when,loud){
  const n=Math.round(RATE*.09),b=ctx.createBuffer(1,n,RATE),d=b.getChannelData(0),s={x:0},g=ctx.createGain(),src=ctx.createBufferSource(); for(let i=0;i<n;i++)d[i]=SOUNDS[click.sound](i/RATE,loud,s)*(loud||!click.accent?1:.6);
  g.gain.value=click.vol<=-40?0:dB(click.vol); src.buffer=b; src.connect(g).connect(outlet); src.start(when); src.onended=()=>g.disconnect(); ticking.push(src); if(ticking.length>40)ticking.splice(0,20);
}
const hushClick=()=>{for(const s of ticking.splice(0))try{s.stop()}catch(e){} hushNote()};

/* ---- a note to sing from ----
   Straight to the headphones, like the click: never part of a take or a saved file. It follows the song's key, as you've set it, until you choose others (my.notes). */
const keyNote=()=>{const k=my.key??song.key;return Number.isNaN(k)||k==null?null:((k+settings.semis)%12+12)%12}, notesNow=()=>my.notes?.length?my.notes:[my.note??keyNote()??0], sameNotes=(a,b)=>a.length===b.length&&a.every(n=>b.includes(n)); // my.note: one note, chosen before version 19
/* A note under 12 sits in whatever octave is set, so one note moves with Lower and Higher. From 12 up it has an octave of its own (12 is C1): notes held in Several stay where you put them. */
const pin=n=>n<12?n+12*pipe.oct:n, octaveOf=n=>Math.floor(n/12), fullName=n=>KEYS[n%12]+octaveOf(n);
let sounding=null, heardNote=0;
/* How strong each overtone is. Small open headphones hardly play anything under 200 Hz, so low notes are carried by their overtones: the ear fills in the note itself. */
/* Sax: a warm buzz low down, nearly pure high up. Low notes go through a fixed "body": even up to 550 Hz, then two smaller bumps near 1,000 and 2,000 Hz, which are the buzz, and little above.
   BODY is [Hz, dB]. High notes have set overtones instead (PURE, dB), and the two are blended in between. Up to F#3 every note has the same mix of overtones. The buzz carries on an octave further up than in the real thing (g), softened above 2,500 Hz so it doesn't turn harsh. The two bumps are 5 and 6 dB lower since version 38, because it was a little too buzzy; the warmth below them is as it was. Drawn by hand from measuring a tuner app's sax; no sound of its is used. */
const BODY=[[30,-5],[150,-3],[300,0],[480,0],[560,-5],[720,-19],[860,-20],[980,-16],[1100,-20],[1300,-32],[1600,-27],[2000,-25],[2500,-26],[3100,-39],[4500,-46],[9000,-66]], PURE=[0,-16,-20,-41,-51,-56,-66];
function saxTone(f,n){
  const g=Math.max(92,f/2), mix=Math.max(0,Math.min(1,Math.log2(g/230)/.65)), soft=h=>h>2500?-6*Math.log2(h/2500):0, body=h=>{let i=1;while(i<BODY.length-1&&BODY[i][0]<h)i++;const [a,x]=BODY[i-1],[b,y]=BODY[i];return x+(y-x)*Math.max(0,Math.min(1,Math.log(h/a)/Math.log(b/a)))};
  return Array.from({length:n},(_,i)=>dB(body((i+1)*g)*(1-mix)+(PURE[i]??-80)*mix+soft((i+1)*f)));
}
const VOICES={Sax:null,Organ:[1,.7,.5,.4,0,.3,0,.25],Soft:[1,.3,.12,.05],'Pitch pipe':[1,.8,.9,.6,.7,.45,.5,.35,.3,.25,.2,.15],Piano:[1,.6,.4,.3,.2,.16,.1,.08,.06,.04]}, DEEP=[1,.95,.9,.8,.7,.62,.55,.48,.42,.36,.3,.25,.2,.17,.14,.12];
/* ET is equal temperament. In JI (pipe.just) every note is a simple ratio from the first one on: seconds, thirds and so on as they ring, with the barbershop seventh (7/4). */
/* JI: the chord decides, not one fixed place for each note. Every note of it is tried as the root the others are pure above, and the one that makes all the pairs simplest together wins. So a seventh is 7/4 over
   a major third and 9/5 over a minor one, and a chord is pure whichever of its notes came first. The first note on sets the pitch, and stays put. In version 28 every note had one fixed place, which left some chords
   beating: C, E♭, G, B♭ had a fifth and a third 49 cents out. kept: notes that must stay as they are, while a finger slides past others. */
const PURE_AT=[[[1,1]],[[16,15],[25,24]],[[9,8],[10,9]],[[6,5],[7,6],[75,64]],[[5,4]],[[4,3]],[[7,5],[45,32],[64,45]],[[3,2]],[[8,5],[25,16]],[[5,3],[27,16]],[[7,4],[9,5],[16,9]],[[15,8]]], tunedNow=new Map();
const ratio=(n,d)=>{const g=(x,y)=>y?g(y,x%y):x;while(n>=2*d)d*=2;while(n<d)n*=2;const k=g(n,d);return [n/k,d/k]}, over=(a,b)=>ratio(a[0]*b[1],a[1]*b[0]), above=(a,b)=>ratio(a[0]*b[0],a[1]*b[1]);
const oddly=(a,b)=>{let [n,d]=over(a,b);while(n%2===0)n/=2;while(d%2===0)d/=2;return Math.log2(n*d)}; // how far from simple a pair is: 3/2 is 1.6, 6/5 3.9, a wolf 9 or more
function places(ups,kept){ // ups: semitones above the first note, 0 to 11. If that one has been let go, it still says how high the rest are, but counts for little. Gives {semitones: [n, d]}
  const sorted=l=>[...new Set([0,...l])].sort((a,b)=>a-b), U=sorted(ups), first=ups.includes(0), key=U+'|'+(kept?sorted(kept):'')+'|'+first; if(tunedNow.has(key)) return tunedNow.get(key);
  let best=null, least=1e9; const go=(list,may,i,got,sum)=>{if(sum>=least-1e-9)return;if(i===list.length){best=got;least=sum;return} for(const p of may(list[i]))go(list,may,i+1,{...got,[list[i]]:p},sum+Object.entries(got).reduce((s,[u,q])=>s+oddly(p,q)*(first||+u&&list[i]?1:.1),0))};
  if(kept){const still=places(kept),K=Object.entries(still);go(U.filter(u=>!still[u]),u=>K.flatMap(([k,q])=>PURE_AT[(u-k+12)%12].map(p=>above(q,p))),0,still,0)} // what's held stays; the one going by finds its place among them
  else for(const r of U)go(U,u=>PURE_AT[(u-r+12)%12],0,{},0);
  const base=best[0]; best=Object.fromEntries(Object.entries(best).map(([u,p])=>[u,over(p,base)])); if(tunedNow.size>300)tunedNow.clear(); tunedNow.set(key,best); return best;
}
const rootNow=()=>my.root??notesNow()[0]%12, even=n=>440*2**((n-9)/12-4), hertz=(n,root=pipe.just?rootNow():null,among=notesNow(),kept=null)=>{const m=pin(n),from=x=>((pin(x)-root)%12+12)%12;if(root===null)return even(m);const up=from(m),[a,b]=places([...among.map(from),up],kept&&kept.map(from))[up];return even(m-up)*a/b};
function overtones(f){
  if(pipe.sound==='Sax'){const a=saxTone(f,Math.max(1,Math.min(64,Math.floor(9000/f)))),s=Math.sqrt(a.reduce((t,x,i)=>t+(x*Math.min(1,((i+1)*f/300)**2))**2,0));return new Float32Array([0,...a.map(x=>x*Math.min(3,1.1/s))])}
  const v=VOICES[pipe.sound]||VOICES.Organ, low=Math.max(0,Math.min(1,Math.log2(260/f)/2)), n=Math.max(1,Math.min(low?16:v.length,Math.floor(9000/f))), a=[0]; let s=0;
  for(let k=1;k<=n;k++){const x=(v[k-1]||0)*(1-low*.7)+DEEP[k-1]*low*(pipe.sound==='Soft'?.45*.8**(k-1)+.1:.8);a.push(x);s+=(x*Math.min(1,(k*f/300)**2))**2} // as loud as it's likely to be heard, not as it's measured
  return new Float32Array(a.map(x=>x*Math.min(3,1.1/Math.sqrt(s))));
}
const noteLoud=n=>(pipe.vol<=-40?0:dB(pipe.vol))*.3/Math.sqrt(n); // a chord is about as loud as one note
function noteOn(notes,from,to){
  hushNote(); const g=ctx.createGain(), env=ctx.createGain(), v=noteLoud(notes.length), os=notes.map(n=>{const o=ctx.createOscillator(),a=overtones(hertz(n,undefined,notes));o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(a.length),a,{disableNormalization:true}));o.frequency.value=hertz(n,undefined,notes);return o}), me=sounding={os,g,notes};
  g.gain.setValueAtTime(0,from); g.gain.linearRampToValueAtTime(v,from+({Piano:.006,Sax:.07}[pipe.sound]||.03)); if(to){g.gain.setValueAtTime(v,Math.max(from+.03,to-.12));g.gain.linearRampToValueAtTime(0,to)}
  if(pipe.sound==='Piano') for(let t=from,z=to||from+900;t<z;t+=3){env.gain.setValueAtTime(1,t);env.gain.setTargetAtTime(.12,t+.01,.9);if(t+3<z)env.gain.setTargetAtTime(0,t+2.95,.012)} // struck again every three seconds
  env.connect(g).connect(outlet); for(const o of os){o.connect(env);o.start(from);if(to)o.stop(to+.02)} os[0].onended=()=>{g.disconnect();if(sounding===me){sounding=null;showNote()}}; showNote();
}
function hushNote(){const s=sounding;if(!s)return;sounding=null;const t=ctx?.currentTime||0;try{const v=s.g.gain.value;s.g.gain.cancelScheduledValues(t);s.g.gain.setValueAtTime(v,t);s.g.gain.linearRampToValueAtTime(0,t+.05);for(const o of s.os)o.stop(t+.06)}catch(e){} showNote()}
/* A tap: three seconds, or silence if that's what is sounding already. */
async function giveNotes(notes){
  if(live||!ctx) return; if(sounding&&sameNotes(sounding.notes,notes)){hushNote();return} const c=ctx, me=++heardNote;
  if(!playing&&c.state==='running'&&Date.now()-lastUse>1500) await soon(c.suspend(),500); // the same cure as in play()
  if(c.state!=='running') await soon(c.resume(),2500); lastUse=Date.now(); if(c!==ctx||live||me!==heardNote) return; noteOn(notes,c.currentTime+.02,c.currentTime+3);
}
const lit=n=>!!sounding&&(n==='all'||sounding.notes.includes(+n)), showNote=()=>document.querySelectorAll('[data-note]').forEach(b=>b.classList.toggle('sounding',lit(b.dataset.note))), spread=()=>new Set(notesNow().map(n=>octaveOf(pin(n)))).size>1, noteNames=()=>notesNow().map(pin).sort((a,b)=>a-b).map(n=>spread()?fullName(n):KEYS[n%12]).join(' ');
const noteWords=()=>noteNames()+(my.note==null&&!my.notes?.length&&keyNote()!=null?', the key note':'')+(pipe.just&&notesNow().length>1?' (JI)':'')+{off:'. Tap to hear it',count:', during the count-in',all:', all the way through'}[pipe.when];
const noteButton=(n,...x)=>{const b=el('button',{className:'btn',...x[0]},...x.slice(1));b.dataset.note=n;b.classList.toggle('sounding',lit(n));return b};
function openNote(){$('notesheet').hidden=false;drawNote();$('notedone').focus({preventScroll:true})}
$('notedone').onclick=$('noteshade').onclick=()=>{Ring.stop();hushNote();$('notesheet').hidden=true;draw()};
function drawNote(){
  const set=(k,v)=>{pipe[k]=v;remember('note',pipe);drawNote()};
  $('noterows').replaceChildren(...Ring.rows(),field('When you record',segs('When the note plays',[['off','Off'],['count','Count-in'],['all','All the way']],pipe.when,v=>set('when',v))),
    field('Sound',segs('Note sound',Object.keys(VOICES).map(k=>[k,k==='Pitch pipe'?'Pipe':k]),pipe.sound,v=>{set('sound',v);Ring.again()})),field('Volume',fader('Note volume',-40,6,-10,()=>pipe.vol,v=>{pipe.vol=v;remember('note',pipe);Ring.loud()})),
    el('span',{className:'soft',textContent:'It never goes into your take. All the way through, a little may leak from open headphones.'})); Ring.draw();
}

/* ---- how much of the song ---- */
function ranges(){
  if(!length) return []; const out=[], l=settings.loop, on=picked();
  if(secs().length>1){const i=on>=0?on:here();out.push({key:'sec',label:called(i),what:called(i),a:secs()[i].a,b:ends(i)})}
  if(l&&on<0) out.push({key:'loop',label:'My loop',what:'Your loop',a:l[0],b:l[1]});
  out.push({key:'all',label:song.own?'All of it':'Whole song',what:song.own?'All of it':'Whole song',a:0,b:length}); return out;
}
const rangeNow=()=>{const r=ranges();return r.find(x=>x.key===recRange)||r[r.length-1]||null};
const partNow=()=>recPart&&(recPart===NEW||parts.includes(recPart))?recPart:recPart=['Voice','Lead','Vocals'].find(n=>theirs.includes(n))||(song.own||!theirs.length?NEW:theirs[0]);

/* ---- recording one ---- */
const FULL='The phone wouldn’t save this take: it may be out of room. It’s gone when you close the song, so save it now with the three dots.';
async function record(part=partNow(),mix1=false){ // mix1: from the mixer, which stays on the screen (pads.js)
  if(live||busy||!song) return;
  let name=part; if(part===NEW&&recName&&!parts.includes(recName)) name=recName; else if(part===NEW){let i=1;const base=song.own?'Part ':'My part ';name=song.own?'Part 1':'My part';while(parts.includes(name))name=base+(++i)}
  hushNote(); leaveTake(); const L=live={part:name,state:'mic',was:usedTake(name)}, r=rangeNow(), before=settings.loop, at=pos, open=!length;
  Object.assign(L,{range:r||{a:0,b:null,what:'All of it'},open,mix:mix1}); rview='live'; tab=mix1?'parts':'record'; say(''); stayAwake(true); draw();
  let kept=null, trouble='';
  try{
    if(!node||!ctx||ctx.state==='closed'||!slotOf(name)&&!slots.some(s=>!s.part)) await openSong(song,at); // makes room for one more, or wakes everything up
    else if(playing) await pause();
    if(!node||busy) throw new Error('the song isn’t open'); if(ctx.state!=='running') await soon(ctx.resume(),2500);
    settings.loop=null; plain=false; if(open&&(settings.speed!==100||settings.semis)){settings.speed=my.speed=100;settings.semis=my.semis=0}
    if(!L.stop) await micOpen();
    do{L.stop=L.stop==='again'?null:L.stop; if(L.stop)break; kept=await onePass(L)}while(L.stop==='again');
  }catch(e){trouble=e.message;log('recording: '+e.message)}
  hushClick(); if(playing) await pause().catch(()=>{}); Learn.letIn(); await micClose(); stayAwake(false);
  const t=kept; settings.loop=before;
  if(!t){live=null;rview='ready';pos=at;await change({active:false,input:at});mixNow();say(trouble?`That didn’t work: ${trouble}.`:'');draw();return}
  // keep it, and play it straight back
  const m=mix(t.part); m.off=false; if(m.vol<=-40)m.vol=0; if(my.solo&&!heard(t.part)) my.also=[...(my.also||[]),t.part]; recPart=theirs.includes(t.part)?t.part:NEW; recName=null; Pads.took(t.part); keep(); // next time, a part of your own is followed by another, never quietly replaced

  review={take:t,hear:'mine',before,was:L.was}; settings.loop=null; live=null; rview='done'; say(''); draw();
  try{if(slotOf(t.part)){const s=slotOf(t.part);node.slot(s.ch,0,null);s.part=null} if(t.speed!==100||t.semis)say('Fitting your take to the song…'); await placeTake(t); if(t.speed!==100||t.semis)say('')}catch(e){log('playing it back: '+e.message);say(`It’s kept, but it wouldn’t play back: ${e.message}.`)}
  if(t.raw) say(FULL); await steady(); if(review?.take===t){pos=t.a; await change({active:false,input:pos}); lastUse=Date.now(); await go(true); watchStart()}
  if(t.raw) say(FULL); // again: playing clears messages
  draw();
}
/* When the first of your other takes comes in, less a breath: the song's silence before its first sound mustn't cover it. */
const earliest=n=>Math.min(Infinity,...slots.filter(s=>s.part&&s.part!==n).map(s=>{const top=s.env.reduce((m,v)=>Math.max(m,v),0);return s.from/RATE+s.env.findIndex(v=>v>=top/8)/FINE-.5}));
async function onePass(L){
  const {a,b,what}=L.range, speed=L.open?1:settings.speed/100, plan=planClicks(a,b,speed,ctx.currentTime+.45,L.open), ts=plan.ts;
  const t={id:Date.now(),song:song.id,part:L.part,n:Math.max(0,...takesOf(L.part).map(t=>t.n))+1,what,a,b:L.open?null:b,speed:L.open?100:settings.speed,semis:L.open?0:settings.semis,late:lateMs(),measured:late.ms!=null,nudge:0,vol:0,used:false,state:'recording'};
  mixNow(); const c=cap=catcher(t,Math.round((ts-LEAD)*RATE)), lag=t.late/1000; Object.assign(L,{state:'count',ts,speed,bars:c.bars,count:0,top:0});
  if(!L.open){Learn.hold(a,ts,speed,earliest(L.part)); await playAt(a,ts)} for(const x of plan.count) tickAt(x.t,x.loud); if(pipe.when!=='off') noteOn(notesNow(),plan.count[0]?.t??plan.music-1.4,pipe.when==='count'?plan.music-.03:0);
  const w0=performance.now(), c0=ctx.currentTime, end=L.open?Infinity:ts+(b-a)/speed; let next=0, was=c0, still=0, stopAt=null; draw();
  for(;;){
    const now=ctx.currentTime; if(now===was){if(++still>60){log('the sound stopped while recording');L.stop??='stop';stopAt??=now;break}}else{still=0;was=now}
    for(let x;(x=plan.through(next))&&x.t<now+1;next++) if(x.t>now) tickAt(x.t,x.loud);
    if(L.state==='count'){L.count=plan.count.findLast(x=>x.t<=now)?.count||0;if(now>=plan.music){L.state='rec';draw()}else if(L.stop==='stop')L.stop='cancel'}
    if(L.stop==='cancel'||L.stop==='again') break;
    if(L.stop==='stop'){stopAt??=Math.min(end,now);if(document.hidden)break}
    L.top=Math.max(L.top,mic?.peak||0); if(now>=(stopAt??end)+lag+.15) break; await nap(40);
  }
  hushClick(); if(playing) await pause(); Learn.letIn(); const secs=((stopAt??end)-ts)*speed;
  if(L.stop==='cancel'||L.stop==='again'||secs<.4){cap=null; await c.end(); await deleteTake(t.id).catch(()=>{}); if(L.stop!=='again')L.stop='cancel'; log('recording '+(L.stop==='again'?'started again':'cancelled')); return null}
  L.state='saving'; draw(); const {raw,failed}=await c.end(), behind=(performance.now()-w0)/1000-(ctx.currentTime-c0);
  const h=await c.heardLate().catch(e=>{log('finding the leak: '+e.message);return null}); if(h?.ms!=null){t.late=h.ms;t.measured=t.heard=true}
  log(h?.ms!=null?`lined up by its own leak: ${h.ms} ms (the headphones measured ${late.ms??'nothing'}), ${h.top} strong, ${h.clear} clear, from ${h.used} pieces`:`no clear leak, so ${t.late} ms${h?`; nearest ${JSON.stringify(h.near)}`:''}`);
  t.b=stopAt!=null||L.open?a+secs:b; delete t.state; t.used=true; for(const x of takesOf(t.part))x.used=false;
  try{if(failed)throw failed; await putTakes(ts=>{ts.put(plainTake(t));for(const x of takesOf(t.part))ts.put(plainTake(x))})}
  catch(e){ // one more try, all in one go
    try{await putTakes((ts,ps)=>{for(let k=0;k*PIECE<raw.length;k++)ps.put(raw.slice(k*PIECE,(k+1)*PIECE),[t.id,k]);ts.put(plainTake(t))})}catch(e2){t.raw=raw;log('take not kept: '+e2.message)}}
  takes.push(t); nameParts(); if(L.open) setLength(t.b); copySoon();
  log(`take: ${theirs.includes(t.part)?t.part:'own part'} ${t.n}, ${secs.toFixed(1)}s at ${percent(t.speed)}${t.semis?', key '+t.semis:''}, loudest ${(20*Math.log10(L.top||1e-6)).toFixed(0)} dB, missing ${Math.round(c.missing/RATE*1000)} ms, engine behind ${behind.toFixed(2)}s, late ${t.late} ms${t.measured?'':' (assumed)'}, output delay ${Math.round((ctx.outputLatency||0)*1000)} ms`);
  return t;
}
const songNow=()=>live?.ts?live.range.a+(ctx.currentTime-live.ts)*live.speed:null;
/* Groovefool is being left: the phone takes the microphone, so stop here and keep what there is. */
function leftPage(){if(!live||live.state==='measure')return;if(live.state==='rec'){live.stop??='stop';cap?.keepSoFar()}else live.stop='cancel'}

/* ---- the take you've just made ---- */
function leaveTake(){if(rview!=='live')rview='ready';if(!review)return;const l=review.before;review=null;settings.loop=l||null;if(node&&ctx){change({active:playing,input:pos});mixNow()}}
let ending=false;
function reviewTick(){
  if(tab==='record') pictures(); if(!review||ending||!playing||pos<Math.min(review.take.b+.25,length-.1)) return; ending=true; const t=review.take; go(false).then(()=>{pos=t.a;ending=false;draw()});
}

/* ---- how late the headphones are ---- */
async function measure(){
  if(live||busy) return; const L=live={state:'measure',done:0,text:'Turning the microphone on…'}, rounds=[]; hushNote(); drawRecord(); stayAwake(true); let bad='';
  try{
    if(!ctx||ctx.state==='closed'){live=null;await openSong(song,pos);live=L;rview='measure'} if(playing) await pause(); if(ctx.state!=='running') await soon(ctx.resume(),2500);
    // Twice, closing the microphone in between: is it the same each time?
    for(let r=0;r<2&&!L.stop;r++){
      await micOpen(); L.text='Listening. Keep still…'; const got=[]; cap={put:d=>got.push(d),keepSoFar(){}}; const t0=ctx.currentTime+.3, times=Array.from({length:8},(_,i)=>.2+i*.6), k=Measure.tick(RATE), b=ctx.createBuffer(1,k.length,RATE); b.copyToChannel(k.map(v=>v*.5),0);
      for(const t of times){const s=ctx.createBufferSource();s.buffer=b;s.connect(outlet);s.start(t0+t);ticking.push(s)}
      const stop=Date.now()+9000; while(ctx.currentTime<t0+5.4&&!L.stop){if(Date.now()>stop)throw new Error('the sound stopped');L.done=(r+Math.max(0,(ctx.currentTime-t0)/5.4))/2;drawRecord();await nap(100)}
      const x=new Float32Array(Math.round(5.2*RATE)), from=Math.round(t0*RATE); for(const c of got){const o=c.frame-from;for(let i=Math.max(0,-o);i<c.data.length&&o+i<x.length;i++)x[o+i]=c.data[i]} hushClick(); await micClose();
      if(!L.stop){const m=Measure.lateness(x,RATE,times);rounds.push(m);log('measuring: '+JSON.stringify(m))}
    }
  }catch(e){bad=e.message;log('measuring: '+bad)}
  hushClick(); await micClose(); stayAwake(false); live=null; const ok=rounds.filter(r=>r.ms!=null&&r.how==='ticks'), far=ok.length>1&&Math.abs(ok[0].ms-ok[1].ms)>12;
  if(L.stop){rview='ready';draw();return}
  if(bad) L.text=`That didn’t work: ${bad}.`; else if(ok.length<2) L.text='Couldn’t hear the ticks well enough. Turn the volume up, press the earpiece closer and try again.'; else if(far) L.text=`The two tries didn’t agree (${Math.round(ok[0].ms)} and ${Math.round(ok[1].ms)} ms). Try once more.`;
  else{late={ms:+((ok[0].ms+ok[1].ms)/2).toFixed(1),rounds:ok.map(r=>r.ms),at:Date.now()};remember('late',late);L.ok=true;L.text=`Done. These headphones are ${Math.round(late.ms)} ms late, and that’s now corrected.`;
    // takes made before anything was measured, and not moved by hand, pick it up
    for(const t of await allTakes().catch(()=>[])) if(!t.measured&&!t.nudge&&!t.state){const o=takes.find(x=>x.id===t.id)||t;o.late=late.ms;o.measured=true;await saveTake(o);if(o.used&&slotOf(o.part)?.take===o)await placeTake(o).catch(()=>{})}}
  measured=L; rview='measure'; draw();
}
let measured=null;

/* ---- drawing it ---- */
const segs=(label,list,now,pick)=>{const d=el('div',{className:'seg',role:'group',ariaLabel:label},...list.map(([k,t])=>{const b=el('button',{textContent:t,onclick:()=>pick(k)});press(b,k===now);return b}));return d};
const field=(label,...x)=>el('div',{className:'field'},el('span',{className:'soft',textContent:label}),...x);
const flip=(on,fn,label)=>{const b=el('button',{className:'btn',textContent:on?'On':'Off',ariaLabel:label,onclick:fn});press(b,on);return b};
/* A slider with − and + beside it. Two quick taps put it back, like every other slider. */
function fader(label,lo,hi,home,get,set,read=v=>v<=-40?'Off':sign(v)+' dB',by=1){
  const out=el('span',{className:'num'}), s=el('input',{type:'range',min:lo,max:hi,step:1,ariaLabel:label}), show=()=>{s.value=get();out.textContent=read(get())}, to=v=>{set(Math.max(lo,Math.min(hi,v)));show()};
  s.home=home; s.oninput=()=>to(+s.value); show(); return el('div',{className:'fader'},el('button',{className:'btn',textContent:'−',ariaLabel:label+' down',onclick:()=>to(get()-by)}),s,el('button',{className:'btn',textContent:'+',ariaLabel:label+' up',onclick:()=>to(get()+by)}),out);
}
/* Names for a new part. One the song already has becomes "My bass". */
function nameChips(){
  const voices=['Tenor','Lead','Bari','Bass',...theirs.filter(n=>/voice|vocal|lead|sopr|alto|tenor|bari|bass|beatbox/i.test(n))];
  const names=[...new Set(voices.map(n=>theirs.includes(n)?'My '+n.toLowerCase():n))].filter(n=>!parts.includes(n)), pick=n=>{recName=recName===n?null:n;draw()};
  return el('div',{className:'chips names'},...[...names,...(recName&&!names.includes(recName)?[recName]:[])].map(n=>{const b=el('button',{className:'btn chip',textContent:n,onclick:()=>pick(n)});press(b,recName===n);return b}),
    el('button',{className:'btn chip',textContent:'Type one…',onclick:()=>{const n=askName(recName||'');if(n){recName=n;draw()}}}));
}
function askName(now){const n=prompt('Name this part',now)?.trim().slice(0,20); if(!n||n===now) return null; if([...parts,...parts.map(partLabel)].some(p=>p===n)||n===NEW){alert('There’s already a part of that name.');return null} return n}
const nudgeRow=(t,after)=>{const text=()=>t.nudge?Math.abs(t.nudge)+' ms '+(t.nudge<0?'earlier':'later'):'Not moved', out=el('span',{className:'num',textContent:text()}), by=d=>()=>{t.nudge=Math.max(-400,Math.min(400,t.nudge+d));out.textContent=text();saveTake(t);clearTimeout(nudging);nudging=setTimeout(()=>{if(t.used&&slotOf(t.part)?.take===t)placeTake(t).catch(e=>log('moving: '+e.message))},120)};
  return el('div',{className:'nudger'},el('button',{className:'btn',textContent:'Earlier',onclick:by(-10)}),out,el('button',{className:'btn',textContent:'Later',onclick:by(10)}))};
let nudging=0;
const fmt=r=>mmss(r.a)+' to '+mmss(r.b);
const clickWords=()=>(click.when==='off'?'Off':(click.when==='count'?'Count-in only':'All the way through')+`, ${Math.round(bpm()*(length?settings.speed/100:1))} bpm, ${beatsIn()} in a bar`);
const cols=(...x)=>el('div',{className:'recpane cols'},...x); // two columns on a phone on its side
function drawRecord(){
  if(tab!=='record'||!song){$('recfoot').hidden=true;$('padcount').hidden||=!live?.mix;$('tabs').hidden=$('back').disabled=$('more').disabled=!!live;return}
  for(const [id,v] of [['recready','ready'],['reclive','live'],['recdone','done'],['recmeasure','measure']]) $(id).hidden=rview!==v;
  $('tabs').hidden=!!live; $('recfoot').hidden=false; $('back').disabled=!!live; $('more').disabled=!!live; const foot=(...x)=>$('recfoot').replaceChildren(...x), first=!length;
  if(rview==='ready'){
    const r=rangeNow(), p=partNow(), rs=ranges(), kept=$('recready').scrollTop, n=click.when==='off'?0:click.bars*beatsIn();
    const strip=el('canvas',{id:'recstrip',onclick:e=>{if(first||busy)return;const q=strip.getBoundingClientRect();if(settings.loop)settings.loop=null;if(secs().length>1)recRange='sec';jump((e.clientX-q.left)/q.width*length);draw()}});
    $('recready').replaceChildren(cols(...undoRow(),
      el('div',{className:'field'},strip,el('span',{className:'soft',textContent:first?'Empty so far. Your first take sets the length.':r.key==='all'?(song.own?'Your recording so far':'The whole song')+', '+fmt(r):r.label+', '+fmt(r)})),
      el('div',{className:'field'},el('strong',{textContent:'What are you recording?'}),el('div',{className:'chips'},...[...parts,NEW].map(n=>{const b=el('button',{className:'btn chip',onclick:()=>{recPart=n;guide.on=false;draw()}},el('i'),el('span',{textContent:n===NEW&&recName||partLabel(n)}));b.style.setProperty('--c',hue(n));press(b,n===p);return b})),
        ...(p!==NEW&&takesOf(p).length?[el('span',{className:'soft',textContent:`This will be take ${Math.max(...takesOf(p).map(t=>t.n))+1} of ${partLabel(p)}. It plays instead of the one there now, which is kept. For another voice beside it, choose New part.`})]:[])),
      ...(p===NEW?[field('Its name, if you like',nameChips())]:[]),
      ...(rs.length>1?[field('How much of the song',segs('How much of the song',rs.map(x=>[x.key,x.label]),r.key,k=>{recRange=k;draw()}))]:[]),
      ...(theirs.includes(p)?[el('div',{className:'line'},`Hear the original ${partLabel(p).toLowerCase()} too`,flip(guide.on,()=>{guide.on=!guide.on;draw()},'Hear the original too')),...(guide.on?[fader('The original',-40,12,0,()=>guide.vol,v=>{guide.vol=v;remember('guide',{vol:v})})]:[])]:[]),
      el('div',{className:'line'},el('span',{},'Click',el('small',{textContent:clickWords()})),el('button',{className:'btn',textContent:'Set',ariaLabel:'Set the click',onclick:openClick})),
      el('div',{className:'line'},el('span',{},'Note to sing from',el('small',{textContent:noteWords()})),el('span',{className:'pair'},noteButton('all',{ariaLabel:'Hear '+noteNames(),onclick:()=>giveNotes(notesNow())},'♪ '+(notesNow().length>(spread()?2:3)?notesNow().length+' notes':noteNames())),el('button',{className:'btn',textContent:'Set',ariaLabel:'Set the note',onclick:openNote}))),
      el('div',{className:'line'},el('span',{},'Headphones',el('small',{textContent:late.ms==null?'Not measured yet. Once per pair of headphones, for all songs':'Measured. Once per pair is enough, for all songs'})),el('button',{className:'btn',textContent:late.ms==null?'Measure':'Again',ariaLabel:'Measure the headphones',onclick:()=>{measured=null;rview='measure';if(playing)go(false);draw()}}))));
    $('recready').scrollTop=kept;
    const red=el('button',{id:'rec',className:'recbtn',ariaLabel:'Record',disabled:busy,onclick:()=>{if(!Jog.recent())record()}},el('i')); $('deck').querySelector('#rec')?.remove(); const row=document.documentElement.classList.contains('phone'); if(row){$('deck').append(red);$('deck').hidden=false} // in the playing row on a phone; its place there is in style.css
    foot(...(row?[]:[red]),el('span',{className:'soft',textContent:busy?'Opening…':n?`${n} clicks${pipe.when==='off'?'':' and your note'}, then you’re on`:pipe.when==='off'?'Starts straight away':'Your note, then you’re on'}));
  }else if(rview==='live'){
    const L=live; if(!L) return; const st=L.state; $('livewhat').replaceChildren(reddot(),{mic:'Turning the microphone on…',count:'Get ready',rec:'Recording '+(theirs.includes(L.part)?partLabel(L.part).toLowerCase():L.part),saving:'Keeping it…'}[st]); $('liveabove').textContent=L.open?'You':'The song above, you below';
    $('livecount').hidden=st==='rec'||st==='saving'; $('livewords').hidden=!$('livecount').hidden; $('livewords').replaceChildren(); L.line=-2;
    foot(el('div',{className:'threes'},el('button',{className:'btn',textContent:'Start again',disabled:st==='mic'||st==='saving',onclick:()=>{L.stop='again'}}),el('button',{id:'recstop',className:'recbtn stop',ariaLabel:'Stop',disabled:st==='saving',onclick:()=>{L.stop=st==='mic'||st==='count'?'cancel':'stop'}},el('i')),el('button',{className:'btn',textContent:'Cancel',disabled:st==='saving',onclick:()=>{L.stop='cancel'}})),
      el('span',{className:'soft',textContent:L.open?'Tap Stop when you’ve finished':'Stops by itself at the end'})); drawLive();
  }else if(rview==='done'&&review){
    const t=review.take, own=!theirs.includes(t.part), old=takes.includes(review.was)&&review.was!==t?review.was:null;
    $('recdone').replaceChildren(cols(el('div',{},el('div',{className:'head'},el('h2',{textContent:`${partLabel(t.part)}, take ${t.n}`}),...(own?[el('button',{className:'link',textContent:'Rename',onclick:async()=>{await renamePart(t.part);draw()}})]:[])),el('span',{className:'soft',textContent:t.raw?'Not saved':!own?'Kept, and playing in place of the original':old?`Kept. It plays instead of take ${old.n}, which is kept too.`:'Kept, and added to the song'}),...(old?[el('button',{className:'link',textContent:`Use take ${old.n}`,onclick:async()=>{if(playing)await go(false);leaveTake();await useTake(old.part,old);draw()}})]:[])),el('canvas',{id:'donewave'}),
      ...(lift(t)?[el('span',{id:'donelevel',className:'lvl '+lift(t).k,textContent:lift(t).long})]:[]),
      field('Listen to',segs('Listen to',own?[['mine','My take'],['orig','Without it']]:[['mine','My take'],['orig','Original'],['both','Both']],review.hear,k=>{review.hear=k;mixNow();drawRecord()})),
      field('Timing, if it needs it',nudgeRow(t)), field('Your volume (0 dB matches the song)',fader('Your volume',-40,12,0,()=>t.vol,v=>{t.vol=v;mixNow();clearTimeout(volSave);volSave=setTimeout(()=>saveTake(t),300)})),
      toneLine(t.part),
      el('span',{className:'soft',textContent:own||t.a<=.01&&t.b>=length-.05?`It covers ${fmt(t)}.`:`It covers ${fmt(t)}. The song’s own ${partLabel(t.part).toLowerCase()} carries on everywhere else.`})));
    const playB=el('button',{id:'recplay',className:'playbtn',ariaLabel:playing?'Pause':'Play',onclick:()=>$('play').onclick()}); playB.innerHTML=`<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><path d="${playing?'M8 5h6v24H8zM20 5h6v24h-6z':'M10 4.500v25L30 17z'}"/></svg>`;
    foot(...(own?[el('button',{id:'recnext',className:'big go',onclick:async()=>{if(playing)await go(false);leaveTake();recPart=NEW;recName=null;if(song.own)recRange='all';draw();$('recready').scrollTop=0}},'Add part')]:[]),el('div',{className:'threes'},el('button',{id:'recbin',className:'btn out',textContent:'Bin it',onclick:async()=>{if(playing)await go(false);leaveTake();await binTake(t);draw()}}),playB,el('button',{id:'recagain',className:'btn',onclick:()=>sameAgain(t)},reddot(),el('span',{textContent:own?t.part+' again':'Again'})))); pictures();
  }else if(rview==='measure'){
    const L=live||measured, on=!!live; $('recmeasure').replaceChildren(el('div',{},el('h2',{textContent:'New headphones?'}),el('p',{className:'soft',textContent:'Measure once per pair of headphones, for all songs, so your takes land in time. It takes 15 seconds.'})),
      el('ol',{},...['Take the headphones out of your ears.','Hold one earpiece against the bottom edge of the phone.','Tap Measure and keep still. You’ll hear quiet ticks.'].map(x=>el('li',{textContent:x}))),el('div',{className:'field box',role:'status'},el('strong',{textContent:L?L.text:'Ready when you are'}),el('progress',{max:1,value:L?.ok?1:L?.done||0})));
    foot(el('button',{id:'recmeas',className:'big go',disabled:on,textContent:L?.ok?'Back to recording':'Measure',onclick:()=>{if(L?.ok){rview='ready';draw()}else measure()}}),el('button',{className:'link quiet',textContent:on?'Stop':L?.ok?'Measure again':'Skip',onclick:()=>{if(on)live.stop=true;else if(L?.ok)measure();else{rview='ready';draw()}}}));
  }else{rview='ready';drawRecord()}
}
/* The same stretch again, whatever has been chosen since. */
function sameAgain(t,mix1){const p=t.part;leaveTake();pos=t.a;const r=ranges().find(x=>Math.abs(x.a-t.a)<.05&&x.what===t.what);if(r)recRange=r.key;record(p,mix1)}
let volSave=0;
/* The pictures: the song's own loudness, and yours. */
function bars(g,w,mid,high,colour,to,value){g.fillStyle=colour;const n=Math.floor(w/4);for(let i=0;i<n;i++){if(i/n>=to)break;const h=Math.max(1,value(i/n,(i+1)/n)*high);g.fillRect(i*4,mid-h,2,h*2)}}
const most=(list,a,b)=>{let m=0;if(!list)return 0;for(let i=Math.max(0,Math.floor(a)),z=Math.min(list.length,Math.max(i+1,b));i<z;i++)m=Math.max(m,list[i]||0);return m};
const ownSection=(g,w,r)=>{if(r&&r.key!=='all'){g.fillStyle='#2b5a4e';g.fillRect(r.a/length*w,0,(r.b-r.a)/length*w,60)}};
function pictures(){
  if(rview==='ready'&&$('recstrip')){const b=board('recstrip');if(!b||!length)return;const {g,w,h}=b;ownSection(g,w,rangeNow());bars(g,w,h/2,h/2-6,'#8d95a1',1,(p,q)=>most(peaks,p*peaks.length,q*peaks.length));g.fillStyle='#fff';g.fillRect(Math.min(w-2,pos/length*w),0,2,h)}
  if(rview==='done'&&review&&$('donewave')){const b=board('donewave'),t=review.take,s=slotOf(t.part),d=t.b-t.a;if(!b)return;const {g,w}=b;if(theirs.length)bars(g,w,30,22,'#8d95a1',1,(p,q)=>most(fine,(t.a+p*d)*FINE,(t.a+q*d)*FINE));if(s?.take===t)bars(g,w,86,30,hue(t.part),1,(p,q)=>most(s.env,p*s.env.length,q*s.env.length));g.fillStyle='#fff';g.fillRect(Math.max(0,Math.min(w-2,(pos-t.a)/d*w)),0,2,120)}
}
function drawLive(){
  const L=live; if(!L||rview!=='live'||L.state==='measure') return; if(L.mix){Pads.live();return} const now=L.ts?Math.max(0,ctx.currentTime-L.ts)*L.speed:0, {a,b}=L.range, d=L.open?Math.max(20,now*1.15):b-a, p=Math.min(1,now/d);
  $('livetime').textContent=L.state==='mic'?'':mmss(now)+(L.open?'':' of '+mmss(d)); $('livecount').textContent=L.state==='count'?L.count||'':'';
  $('livelevel').textContent=L.state!=='rec'||now<2?'':L.top>.95?'Too loud: move back a little':L.top<.008?'Very quiet: is the microphone covered?':'Level: good';
  const c=board('livewave'); if(c){const {g,w}=c,q=L.bars||[],top=Math.max(.05,...q.filter(x=>x)); if(!L.open)bars(g,w,30,22,'#8d95a1',1,(x,y)=>most(fine,(a+x*d)*FINE,(a+y*d)*FINE)); const at=x=>(LEAD+lateMs()/1000+x*d/L.speed)*20; if(L.state!=='count')bars(g,w,86,30,'#e8705c',p,(x,y)=>most(q,at(x),at(y))/top); g.fillStyle='#fff';g.fillRect(Math.min(w-2,p*w),0,2,120)}
  if(L.state==='rec'){const W=words(),k=lineAt(a+now+.15);if(k!==L.line&&W.length&&!L.open){L.line=k;$('livewords').replaceChildren(...W.slice(Math.max(0,k-1),Math.max(0,k)+3).map((l,i)=>el('p',{textContent:l.text,className:Math.max(0,k-1)+i===k?'now':''})))}}
}
$('newrec').onclick=async()=>{
  const all=await Promise.race([allSongs().catch(()=>[]),nap(300).then(()=>[])]); let i=1; while(all.some(s=>s.title==='Recording '+i))i++;
  const s={id:'own-'+Date.now(),own:true,title:'Recording '+i,artist:'',bpm:100,key:NaN,minor:false,seconds:0,beats:null,added:Date.now(),my:{}}; tab='record'; recPart=NEW; openSong(s); saveSong(s).catch(e=>{log('new recording not saved: '+e.message);say('The phone wouldn’t save this: '+e.message)});
};
$('mypart').onclick=()=>{recPart=NEW;tab='record';draw()};
document.querySelector('[data-tab=record]').addEventListener('click',()=>{if(settings.loop&&!live&&rview==='ready'){recRange=picked()>=0?'sec':'loop';drawRecord()}});

/* ---- takes, in Parts ----
   A channel for each part: what plays in it is the box that's lit, the original or one of its takes, and Record adds another. Up to MOST takes, the one in use and the newest; older ones are behind "+3", which opens them all, as the dots do. */
const MOST=6;
function takeRow(n){
  const list=takesOf(n), t=usedTake(n), seen=new Set([t,...list.slice().reverse().filter(x=>x!==t)].filter(Boolean).slice(0,MOST)), more=list.length-seen.size, on=my.solo?heard(n)||behind&&!mix(n).off:!mix(n).off;
  const name=el('button',{className:'name',onclick:()=>tapName(n)},el('i'),el('span',{},el('b',{textContent:partLabel(n)}))); press(name,on);
  const box=(label,said,x)=>{const b=el('button',{className:'btn tk',textContent:label,ariaLabel:`${partLabel(n)}: ${said}`,onclick:()=>{if((usedTake(n)||null)!==x)useTake(n,x)}});press(b,(t||null)===x);return b};
  const all=(label,cls)=>el('button',{className:cls,textContent:label,ariaLabel:`All ${list.length} takes of ${partLabel(n)}`,onclick:()=>openTakesOf(n)});
  const d=el('div',{className:'part pick'+(on?'':' off')},name,el('div',{className:'tks',role:'group',ariaLabel:'Which one plays: '+partLabel(n)},theirs.includes(n)?box('Original','the original',null):box('None','leave this part out',null),...(more?[all('+'+more,'btn tk')]:[]),...list.filter(x=>seen.has(x)).map(x=>box('Take '+x.n,'take '+x.n,x)),
    el('button',{className:'btn tk rec',ariaLabel:'Record '+partLabel(n),onclick:()=>{recPart=n;tab='record';draw()}},reddot(),'Record')),...(list.length?[all('•••','link dots')]:[]));
  d.style.setProperty('--c',hue(n)); return d;
}
let sheetOf=null;
function openTakesOf(n){sheetOf=n;$('takesheet').hidden=false;drawTakes();$('takedone').focus({preventScroll:true})}
function drawTakes(){
  const n=sheetOf; if(!n||$('takesheet').hidden) return; const own=!theirs.includes(n), now=usedTake(n), close=()=>{$('takesheet').hidden=true;sheetOf=null}; if(!parts.includes(n)){close();return} $('taketitle').textContent=partLabel(n)+': which one plays?';
  const row=(t,label,about)=>{const b=el('button',{onclick:()=>useTake(n,t)},el('b',{textContent:label}),el('span',{className:'soft',textContent:about}));press(b,(now||null)===t);return el('div',{className:'row take'+((now||null)===t?' on':'')},b,...(t?[el('button',{className:'out',textContent:'Bin',ariaLabel:'Bin '+label,onclick:async()=>{await binTake(t);draw();drawTakes()}})]:[]))};
  $('takerows').replaceChildren(row(null,own?'None':'The original',own?'Leave this part out':'Always there, never changed'),...takesOf(n).map(t=>row(t,'Take '+t.n,`${t.what}${own||t.what==='Whole song'?'':', original elsewhere'}${t.speed!==100?`, sung at ${percent(t.speed)}`:''} · ${fmt(t)}`)),
    ...undoRow(drawTakes),
    ...(now&&lift(now)?[el('span',{className:'lvl '+lift(now).k,textContent:`Take ${now.n}: `+lift(now).long})]:[]), ...(now?[field('Move the one in use',nudgeRow(now))]:[]), el('button',{className:'btn',onclick:()=>{close();recPart=n;tab='record';draw()}},reddot(),'Record'),
    el('button',{className:'link quiet',textContent:own?'Rename or delete':'Rename',onclick:()=>{close();openPart(n)}}));
}
async function renamePart(n){
  if(theirs.includes(n)){const v=prompt('Name this part. Clear it to go back to '+n+'.',partLabel(n)); if(v===null)return; const to=v.trim().slice(0,20); if(to===partLabel(n))return; if(to&&to!==n&&(to===NEW||parts.some(p=>p!==n&&(p===to||partLabel(p)===to)))){alert('There’s already a part of that name.');return} my.names={...my.names};if(to&&to!==n)my.names[n]=to;else delete my.names[n]; keep();draw();drawTakes();return}
  const to=askName(n); if(!to) return; for(const t of takes)if(t.raw&&t.part===n)t.part=to;
  for(const t of await allTakes()) if(t.song===song.id&&t.part===n){const o=takes.find(x=>x.id===t.id)||t;o.part=to;await saveTake(o)}
  if(my.mix[n]){my.mix[to]=my.mix[n];delete my.mix[n]} if(my.solo===n)my.solo=to; my.also=(my.also||[]).map(x=>x===n?to:x); if(recPart===n)recPart=to; const s=slotOf(n); if(s)s.part=to; nameParts(); refresh(); keep(); sheetOf=to; draw(); drawTakes();
}
/* ---- a part's own sheet: two quick taps on its name ----
   The first tap turns the part on or off at once, as always; a second one takes that back and opens this. */
let nameTap={t:0};
function tapName(n){
  const now=performance.now(); if(nameTap.n===n&&now-nameTap.t<350&&!live){const b=nameTap;nameTap={t:0};mix(n).off=b.off;my.solo=b.solo;my.also=b.also;plain=b.plain;mixed();openPart(n);return}
  nameTap={n,t:now,off:mix(n).off,solo:my.solo,also:[...(my.also||[])],plain}; plain=false; if(my.solo) join(n); else mix(n).off=!mix(n).off; mixed();
}
function openPart(n){$('partsheet').hidden=false;drawPart(n);$('partdone').focus({preventScroll:true})}
function drawPart(n,sure){
  const own=!theirs.includes(n), k=takesOf(n).length, shut=()=>{$('partsheet').hidden=true}; $('parttitle').textContent=partLabel(n);
  $('partrows').replaceChildren(...(sure?[el('p',{textContent:`Delete “${n}” and its ${many(k)}? You can put it back straight afterwards.`}),el('div',{className:'two'},el('button',{className:'btn',textContent:'Keep it',onclick:shut}),el('button',{id:'partgone',className:'btn out',textContent:'Delete it',onclick:async()=>{shut();await deletePart(n)}}))]:
    [el('button',{id:'partname',className:'btn',textContent:'Rename',onclick:async()=>{shut();await renamePart(n)}}),...(own&&k?[el('button',{id:'partdel',className:'btn out',textContent:'Delete this part…',onclick:()=>drawPart(n,true)})]:[]),...(own?[]:[el('span',{className:'soft',textContent:'It’s part of the song, so it can be renamed or turned off, but not deleted.'})])]));
}
$('partdone').onclick=$('partshade').onclick=()=>{$('partsheet').hidden=true};
$('takedone').onclick=$('takeshade').onclick=()=>{$('takesheet').hidden=true;sheetOf=null;draw()};

/* ---- the click's own sheet ---- */
let taps=[];
function openClick(){$('clicksheet').hidden=false;drawClick();$('clickdone').focus({preventScroll:true})}
$('clickdone').onclick=$('clickshade').onclick=()=>{$('clicksheet').hidden=true;draw()};
function drawClick(){
  const set=(k,v)=>{click[k]=v;remember('click',click);drawClick()}, first=song.own&&!takes.length, speed=v=>{song.bpm=v;delete my.bpm;saveSong(song).catch(()=>{})}, kept=$('clickrows').parentNode.scrollTop;
  const tap=el('button',{className:'btn',textContent:'Tap the speed here',onclick:()=>{const now=performance.now();taps=[...taps.filter(x=>now-x<3000),now].slice(-6);if(taps.length>1){speed(Math.max(40,Math.min(220,Math.round(60000*(taps.length-1)/(now-taps[0])))));row.replaceChildren(bpmFader())}else tap.textContent='Keep tapping…'}}), bpmFader=()=>fader('Beats a minute',40,220,100,()=>Math.round(song.bpm),speed,v=>v+' bpm'), row=el('div',{},bpmFader());
  $('clickrows').replaceChildren(field('When',segs('When the click plays',[['off','Off'],['count','Count-in'],['all','All the way']],click.when,v=>set('when',v))),...(click.when==='off'?[]:[
    field('Count-in',segs('Count-in',[[0,'None'],[1,'1 bar'],[2,'2 bars']],click.bars,v=>set('bars',v))),
    ...(first?[field('Speed, in beats a minute',row,tap)]:song.own?[el('span',{className:'soft',textContent:`${Math.round(song.bpm)} bpm. The speed is fixed now, so new takes match the ones you have.`})]:[]),
    field('Beats in a bar',segs('Beats in a bar',[2,3,4,5,6].map(n=>[n,String(n)]),beatsIn(),v=>{my.beats=v;delete my.one;keep();drawClick()})),
    ...(song.own?[]:[el('div',{className:'line'},el('span',{},'Follows the song’s own beats',el('small',{textContent:'Louder click in the wrong place? Move it one beat.'})),el('button',{className:'btn',textContent:'Move it',onclick:()=>{const r=rangeNow();my.one=(my.one??firstBeat(r.a,r.b).j)+1;keep();moved()}}))]),
    el('div',{className:'line'},'Louder on beat 1',flip(click.accent,()=>set('accent',!click.accent),'Louder on beat 1')),
    field('Sound',segs('Click sound',Object.keys(SOUNDS).map(k=>[k,k]),click.sound,v=>{set('sound',v);if(ctx?.state==='running'&&!playing)for(let i=0;i<4;i++)tickAt(ctx.currentTime+.05+i*.5,!i&&click.accent)})),
    field('Volume',fader('Click volume',-40,6,-6,()=>click.vol,v=>{click.vol=v;remember('click',click)}))])); $('clickrows').parentNode.scrollTop=kept;
}
const moved=()=>{const b=[...document.querySelectorAll('#clickrows .line .btn')].find(b=>b.textContent==='Move it');if(b){b.textContent='Moved';setTimeout(()=>{b.textContent='Move it'},900)}};
