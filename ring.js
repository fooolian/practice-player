'use strict';
/* ---- the note circle ----
   Slide round it to hear notes; past the top is the next octave. Sustain keeps them on. Only a note starts a sound (its key, the big name in the middle, an arrow key): never Sustain, the octave, Back to the key note or another setting (version 39). What it leaves in my.notes, my.root and pipe is what record.js gives you in the count-in or all the way through.
   A note is a number: 12 is C1, 95 is B7. The sounds and the tuning: record.js. */
const Ring=(()=>{
  const LOW=12, TOP=95, ALSO=['B♯','D♭','','D♯','F♭','E♯','G♭','','G♯','','A♯','C♭'], TILE=['#33506b','#514a75']; // two colours, turn about, clear of the background
  let now=45, held=[45], finger=null, on=[], dying=[], end=0, svg=null, parts={}; // now: the note in the middle; held: what Sustain keeps on, in the order they arrived
  const P=(r,a)=>[(r*Math.sin(a)).toFixed(1),(-r*Math.cos(a)).toFixed(1)], A=n=>n*Math.PI/6;
  const slice=(k,r,q)=>{const a=A(k-.5)+.01,z=A(k+.5)-.01,[x,y]=P(r,a),[X,Y]=P(r,z),[u,v]=P(q,z),[U,V]=P(q,a);return `M${x} ${y}A${r} ${r} 0 0 1 ${X} ${Y}L${u} ${v}A${q} ${q} 0 0 0 ${U} ${V}Z`};
  const all=()=>pipe.many?[...new Set([...held,now])]:[now], put=()=>remember('note',pipe);
  /* What recording will give you. The key note on its own isn't kept, so it follows the song when you change its key. The first note on sets the key for JI, until everything has been let go. */
  const settle=()=>{pipe.oct=octaveOf(now);put()}; // only the place in the middle has moved: what's chosen stays
  function store(){
    const a=pipe.many?held:[now]; delete my.note; pipe.oct=octaveOf(now); put(); if(!a.length){my.notes=undefined;my.root=undefined;keep();return}
    if(!pipe.many||my.root===undefined) my.root=a[0]%12; if(a.length===1&&a[0]%12===keyNote()&&my.root===keyNote())my.notes=my.root=undefined;else my.notes=[...a]; keep();
  }
  /* ---- the sound: exactly these notes, and the ones already going carry on, so sliding is smooth ---- */
  function sing(notes,secs=0,soft=false){ // soft: what stops dies away, as when a finger lifts. Otherwise it makes way at once, as while sliding
    clearTimeout(end); if(!ctx||live) return; const t=ctx.currentTime, v=noteLoud(notes.length||1), fade=pipe.sound==='Piano'?.006:.01;
    for(const s of on) if(s.c!==ctx||s.kind!==pipe.sound||!notes.includes(s.n)) hush(s,soft); on=on.filter(s=>!s.gone);
    for(const n of notes){const f=hertz(n,undefined,notes,finger&&held),s=on.find(s=>s.n===n); if(s){if(Math.abs(s.f-f)>.001){s.f=f;s.o.frequency.setTargetAtTime(f,t,.02)}continue} for(const s of dying.splice(0))hush(s);
      const o=ctx.createOscillator(),e=ctx.createGain(),g=ctx.createGain(),a=overtones(f); o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(a.length),a,{disableNormalization:true})); o.frequency.value=f;
      g.gain.value=0; o.connect(e).connect(g).connect(outlet); if(pipe.sound==='Piano')e.gain.setTargetAtTime(.12,t+.02,.9); o.onended=()=>g.disconnect(); o.start(); on.push({n,f,o,g,kind:pipe.sound,c:ctx})}
    for(const s of on){s.g.gain.cancelScheduledValues(t);s.g.gain.setTargetAtTime(v,t,fade)} if(secs)end=setTimeout(()=>{sing([],0,true);draw()},secs*1000);
  }
  const TAIL=.17; // seconds for each fall to about a third: 15 dB down after 0.3 s, 25 after 0.5, silent within a second
  function hush(s,soft){s.gone=true;if(soft)dying.push(s);try{const t=s.c.currentTime;s.g.gain.cancelScheduledValues(t);s.g.gain.setTargetAtTime(0,t,soft?TAIL:.04);s.o.stop(t+(soft?1.4:.35))}catch(e){}} // the next note hurries a dying one, or they'd blur
  /* A different sound or tuning, for what is on already. */
  const resound=()=>{if(on.length)sing(on.map(s=>s.n),pipe.many||finger?0:1.5)};
  /* The sound may have been asleep: wake it, then carry on with whatever is wanted by then. */
  let awake=null; // the sound that has had the cure since the circle was opened. Done again before every note, it made each one late, by almost a second on the iPhone (version 28)
  let waking=null; const wake=()=>waking||=rouse().finally(()=>{waking=null}); // one at a time: a finger may land while the circle is still opening
  async function rouse(){
    hushNote(); if(!ctx||live) return; const c=ctx; if(c.state==='running'&&(playing||on.length||awake===c||Date.now()-lastUse<1500)){awake=c;lastUse=Date.now();return}
    const t=performance.now(); if(c.state==='running') await soon(c.suspend(),500); await soon(c.resume(),2500); lastUse=Date.now(); if(c.state==='running')awake=c; log(`note circle: sound woken in ${Math.round(performance.now()-t)} ms`); // the same cure as in play()
  }
  const give=(notes,secs,soft)=>wake().then(()=>{if(open()){sing(typeof notes==='function'?notes():notes,secs,soft);draw()}});
  const open=()=>!$('notesheet').hidden||!$('keyring').hidden; // in Key's panel too (tempo.js)
  setInterval(()=>{if(ctx&&(holding()||open()&&awake===ctx&&!document.hidden))lastUse=Date.now()},5000); // or the player puts the sound to sleep after a minute: a held note would stop, and the next one come late
  /* ---- the picture ---- */
  function draw(){
    if(!svg||!open()) return; const key=keyNote(), k=now%12, root=pipe.just&&(pipe.many?held.length||finger:1)?rootNow():null, chosen=pipe.many?held:[now];
    svg.innerHTML=KEYS.map((name,i)=>{
      const mine=[...new Set([...chosen,...(finger?[now]:[])])].filter(n=>n%12===i), lit=mine.length>0, [x,y]=P(149,A(i)), ink=lit?'#10201b':'#f2f4f6', also=ALSO[i], size=also.length>2?14:17;
      return `<path d="${slice(i,172,112)}" style="fill:${lit?'#4fc3a1':TILE[i%2]};stroke:#16181c"/><text x="${x}" y="${+y-1}" text-anchor="middle" font-size="20" font-weight="650" fill="${ink}">${name}</text><text x="${x}" y="${+y+17}" text-anchor="middle" font-size="${size}" font-weight="500" fill="${ink}">${also}</text>`
       +(i===key?`<path class="iskey" d="${slice(i,172,166)}" style="fill:#f0c35a;stroke:none"/>`:'')
       +(pipe.many&&lit?`<path d="${slice(i,124,112)}" style="fill:#10201b;stroke:none"/>${mine.map(octaveOf).sort().map((o,j,l)=>{const [u,v]=P(118,A(i)+(j-(l.length-1)/2)*.13);return `<text class="oct" x="${u}" y="${+v+4.5}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#e6e8eb">${o}</text>`}).join('')}`:'')
       +(i===root?`<path class="isroot" d="${slice(i,111,106)}" style="fill:#4fc3a1;stroke:none"/>`:'')}).join('');
    const c=pipe.just?Math.round(1200*Math.log2(hertz(now,undefined,all(),finger&&held)/hertz(now,null))):0; parts.name.replaceChildren(KEYS[k],el('small',{},el('i',{textContent:pipe.just&&c?(c>0?'+':'−')+Math.abs(c)+'¢':''}),''+octaveOf(now)));
    parts.oct.textContent=octaveOf(now); parts.up.disabled=now+12>TOP; parts.down.disabled=now-12<LOW; press(parts.sus,!!pipe.many); parts.key.lastChild.textContent=key==null?'':'↩ '+KEYS[key]; parts.key.style.visibility=key==null||k===key&&!(pipe.many&&!held.length&&my.notes)?'hidden':'';
    for(const [a,v] of [['aria-valuenow',now],['aria-valuetext',KEYS[k]+octaveOf(now)]]) svg.setAttribute(a,v);
    parts.why.textContent=!pipe.just?'ET: equal temperament, like a piano.':root==null||pipe.many&&!held.length?'JI: just intonation. The first note you put on sets the key.':`JI: tuned to ${KEYS[root]}, the first note on.`+(pipe.many?'':' Use Sustain to hear others against it.');
  }
  /* ---- the finger ---- */
  const angle=e=>{const r=svg.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;return {turn:(Math.atan2(x,-y)/(Math.PI/6)+12)%12,far:Math.hypot(x,y)/r.width*348}};
  function down(e){
    const {turn,far}=angle(e); if(finger||far<104||far>184) return; e.preventDefault(); try{svg.setPointerCapture(e.pointerId)}catch(x){} const k=Math.round(turn)%12; now=now-now%12+k;
    finger={id:e.pointerId,at:turn,sum:0,from:now,slid:false,was:pipe.many&&held.includes(now)&&on.some(s=>s.n===now),place:held.indexOf(now),began:Date.now()}; if(pipe.many){held=held.filter(n=>n!==now);if(!held.length&&!finger.was)my.root=undefined;if(my.root===undefined)my.root=now%12}else my.root=now%12; give(()=>finger?all():on.map(s=>s.n)); draw();
  }
  /* Follows the finger all the way round, so past the top is just the next note along. A small overlap between notes stops it flickering on the line. */
  function move(e){
    const f=finger; if(!f||e.pointerId!==f.id) return; const {turn,far}=angle(e); if(far<24) return; let d=turn-f.at; d-=12*Math.round(d/12); f.at=turn; f.sum+=d;
    f.start??=(f.at-f.sum)-Math.round(f.at-f.sum); const raw=f.from+f.start+f.sum; if(raw<LOW-.5)f.sum=LOW-.5-f.from-f.start; if(raw>TOP+.5)f.sum=TOP+.5-f.from-f.start; const spot=Math.max(LOW,Math.min(TOP,raw));
    if(Math.abs(spot-now)>.62){now=Math.round(spot);f.slid=true;if(!pipe.many||!held.length)my.root=now%12;sing(all());draw()}
  }
  /* Letting go. Sustain on: the note stays, or goes if it was on already. Off: it dies away from this moment; a tap so quick that the sound was still waking is heard as a short note. */
  const lift=ok=>e=>{const f=finger;if(!f||e.pointerId!==f.id)return;finger=null;
    if(pipe.many){if(!(ok&&f.was&&!f.slid)&&!held.includes(now))held.splice(f.place<0?held.length:f.place,0,now);store();give(()=>finger?all():held,0,true)}
    else{const n=now;store();wake().then(()=>{if(!open()||finger)return;if(on.some(s=>s.n===n))sing([],0,true);else sing([n],.12);draw()})} draw()};
  /* The octave buttons, and the arrow keys. An octave only takes you there: with Sustain on, what's held sounds on as it was. An arrow key is a note of its own, so that one sounds. */
  const hop=d=>{const was=now;now=Math.max(LOW,Math.min(TOP,now+d));
    if(Math.abs(d)===12){if(pipe.many)settle();else{held=[now];my.root=undefined;store();if(!finger)sing([],0,true)}}
    else if(!pipe.many||held.length===1&&held[0]===was){held=[now];my.root=undefined;store();give(()=>pipe.many?held:[now],pipe.many?0:1.5)}else settle(); draw()};
  /* Sustain. On: whatever is sounding stays, and nothing else starts; what recording gives you is as it was until you tap a note. Off: what's held dies away. */
  function sustain(){
    pipe.many=!pipe.many; if(!pipe.many){held=[now];my.root=undefined;store();sing([],0,true)}
    else{held=on.map(s=>s.n);if(held.length){my.root=undefined;store();sing(held)}else settle()} draw();
  }
  const name=()=>{if(on.length){sing([],0,true);draw();return} if(pipe.many&&!held.length){held=[now];my.root=undefined;store()} give(()=>pipe.many?held:[now],pipe.many?0:2)};
  const toKey=()=>{now=now-now%12+keyNote();if(pipe.many&&held.length)settle();else{held=pipe.many?[]:[now];my.root=undefined;store();if(!finger)sing([],0,true)}draw()};
  function start(){
    const n=notesNow().map(pin); held=[...n]; awake=null; wake().then(()=>{if(ctx&&awake===ctx)log(`note circle: sound ${Math.round(1000*(ctx.baseLatency||0))} + ${Math.round(1000*(ctx.outputLatency||0))} ms behind`)}); now=Math.max(LOW,Math.min(TOP,n[n.length-1])); if(n.length>1&&!pipe.many){pipe.many=true;put()} on=[]; finger=null;
    svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); for(const [a,v] of [['viewBox','-174 -174 348 348'],['role','slider'],['tabindex',0],['aria-label','The note'],['aria-valuemin',LOW],['aria-valuemax',TOP]])svg.setAttribute(a,v); svg.id='ring';
    svg.onpointerdown=down;svg.onpointermove=move;svg.onpointerup=lift(true);svg.onpointercancel=lift(false); svg.onkeydown=e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,PageUp:12,PageDown:-12}[e.key];if(d){e.preventDefault();e.stopPropagation();hop(d)}};
    const b=(id,textContent,ariaLabel,onclick)=>el('button',{id,textContent,ariaLabel,onclick}), oct=el('b');
    parts={sus:b('sus','Sustain','Sustain',sustain),name:b('ringname','','Hear it, or stop',name),down:b('octdown','−','An octave lower',()=>hop(-12)),up:b('octup','+','An octave higher',()=>hop(12)),oct,
      key:b('ringkey','','Back to the key note',toKey),why:el('span',{className:'soft'})}; parts.key.className='link'; parts.key.append(el('span',{textContent:'Back to the key note'}),el('b')); // the short one is for Key's panel
    return [el('div',{id:'dial'},svg,el('div',{id:'mid'},parts.sus,parts.name,el('div',{id:'octs'},parts.down,el('span',{},'Octave',oct),parts.up))),
      field('Tuning',el('div',{className:'tune'},segs('Tuning',[[false,'ET'],[true,'JI']],!!pipe.just,v=>{pipe.just=v;put();resound();redo()}),parts.key),parts.why)];
  }
  /* The rest of the sheet is made afresh when something is picked; the circle and its sound carry on. */
  let kept=null; const redo=()=>{const fresh=$('noterows').querySelectorAll('[aria-label="Tuning"] button'); fresh.forEach((b,i)=>press(b,!!i===!!pipe.just)); draw()};
  const rows=()=>kept||=start(), stop=()=>{sing([]);kept=null;svg=null;finger=null}, again=resound, loud=()=>{for(const s of on)s.g.gain.setTargetAtTime(noteLoud(on.length),ctx.currentTime,.02)};
  /* With the screen off (version 44): what Sustain holds carries on, as music does, and Play or Pause from outside (the lock screen, headphones, a shortcut on the Action button) turns it off and on. The sound engine stays awake while it's off, for half an hour at most, because iOS may not let a sleeping one wake with the screen off. A note under a finger, or without Sustain, stops. */
  let away=null, quiet=0; const holding=()=>on.length>0||!!away&&Date.now()-quiet<1800000;
  const card=()=>{try{const m=navigator.mediaSession,l=on.length?on.map(s=>s.n):away||[];m.metadata=new MediaMetadata({title:l.map(fullName).join(' '),artist:'Pitch pipe'});m.playbackState=on.length?'playing':'paused'}catch(e){}};
  const outside=()=>{if(!away||playing) return false; if(on.length){quiet=Date.now();sing([],0,true)}else sing(away); log(`note circle, from outside: ${on.length?'on':'off'}, sound ${ctx?.state}`); card(); return true};
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){awake=null; if(!on.length) return; if(pipe.many&&!finger&&open()){away=on.map(s=>s.n);log('note circle: carries on with the screen off');if(!playing)card()}else{sing([]);draw()}}
    else{awake=null; if(away){away=null;log(`note circle: back, sound ${ctx?.state}`);if(on.length&&ctx?.state!=='running'){for(const s of on)try{s.gone=true;s.g.disconnect();s.o.stop()}catch(e){}on=[]} /* stopped from outside: iOS itself puts the whole sound engine to sleep and wakes it, without telling the page (seen on Julian's iPhone, 28 Dec 2026). Left on, the note would come back with the song */ media();try{navigator.mediaSession.playbackState=playing?'playing':'paused'}catch(e){}draw()}}});
  return {rows,draw,stop,again,loud,outside,get holding(){return holding()},get sounding(){return on.map(s=>({n:s.n,f:s.f}))}};
})();
