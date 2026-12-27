'use strict';
/* ---- the note circle ----
   Slide round it to hear notes; past the top is the next octave. Sustain keeps them on. What it leaves in my.notes, my.root and pipe is what record.js gives you in the count-in or all the way through.
   A note is a number: 12 is C1, 95 is B7. The sounds and the tuning: record.js. */
const Ring=(()=>{
  const LOW=12, TOP=95, ALSO=['B♯','D♭','','D♯','F♭','E♯','G♭','','G♯','','A♯','C♭'], TILE=['#33506b','#514a75']; // two colours, turn about, clear of the background
  let now=45, held=[45], finger=null, on=[], end=0, svg=null, parts={}; // now: the note in the middle; held: what Sustain keeps on, in the order they arrived
  const P=(r,a)=>[(r*Math.sin(a)).toFixed(1),(-r*Math.cos(a)).toFixed(1)], A=n=>n*Math.PI/6;
  const slice=(k,r,q)=>{const a=A(k-.5)+.01,z=A(k+.5)-.01,[x,y]=P(r,a),[X,Y]=P(r,z),[u,v]=P(q,z),[U,V]=P(q,a);return `M${x} ${y}A${r} ${r} 0 0 1 ${X} ${Y}L${u} ${v}A${q} ${q} 0 0 0 ${U} ${V}Z`};
  const all=()=>pipe.many?[...new Set([...held,now])]:[now], put=()=>remember('note',pipe);
  /* What recording will give you. The key note on its own isn't kept, so it follows the song when you change its key. The first note on sets the key for JI, until everything has been let go. */
  function store(){
    const a=pipe.many?held:[now]; delete my.note; pipe.oct=octaveOf(now); put(); if(!a.length){my.notes=undefined;my.root=undefined;keep();return}
    if(!pipe.many||my.root===undefined) my.root=a[0]%12; if(a.length===1&&a[0]%12===keyNote()&&my.root===keyNote())my.notes=my.root=undefined;else my.notes=[...a]; keep();
  }
  /* ---- the sound: exactly these notes, and the ones already going carry on, so sliding is smooth ---- */
  function sing(notes,secs=0){
    clearTimeout(end); if(!ctx||live) return; const t=ctx.currentTime, v=noteLoud(notes.length||1), fade=pipe.sound==='Piano'?.006:.025;
    for(const s of on) if(s.c!==ctx||s.kind!==pipe.sound||!notes.includes(s.n)) hush(s); on=on.filter(s=>!s.gone);
    for(const n of notes){const f=hertz(n,undefined,notes,finger&&held),s=on.find(s=>s.n===n); if(s){if(Math.abs(s.f-f)>.001){s.f=f;s.o.frequency.setTargetAtTime(f,t,.02)}continue}
      const o=ctx.createOscillator(),e=ctx.createGain(),g=ctx.createGain(),a=overtones(f); o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(a.length),a,{disableNormalization:true})); o.frequency.value=f;
      g.gain.value=0; o.connect(e).connect(g).connect(outlet); if(pipe.sound==='Piano')e.gain.setTargetAtTime(.12,t+.02,.9); o.onended=()=>g.disconnect(); o.start(); on.push({n,f,o,g,kind:pipe.sound,c:ctx})}
    for(const s of on){s.g.gain.cancelScheduledValues(t);s.g.gain.setTargetAtTime(v,t,fade)} if(secs)end=setTimeout(()=>{sing([]);draw()},secs*1000);
  }
  function hush(s){s.gone=true;try{const t=s.c.currentTime;s.g.gain.cancelScheduledValues(t);s.g.gain.setTargetAtTime(0,t,.04);s.o.stop(t+.35)}catch(e){}}
  /* The sound may have been asleep: wake it, then carry on with whatever is wanted by then. */
  let awake=null; // the sound that has had the cure since the circle was opened. Done again before every note, it made each one late, by almost a second on the iPhone (version 28)
  let waking=null; const wake=()=>waking||=rouse().finally(()=>{waking=null}); // one at a time: a finger may land while the circle is still opening
  async function rouse(){
    hushNote(); if(!ctx||live) return; const c=ctx; if(c.state==='running'&&(playing||on.length||awake===c||Date.now()-lastUse<1500)){awake=c;lastUse=Date.now();return}
    const t=performance.now(); if(c.state==='running') await soon(c.suspend(),500); await soon(c.resume(),2500); lastUse=Date.now(); if(c.state==='running')awake=c; log(`note circle: sound woken in ${Math.round(performance.now()-t)} ms`); // the same cure as in play()
  }
  const give=(notes,secs)=>wake().then(()=>{if(open()){sing(typeof notes==='function'?notes():notes,secs);draw()}});
  const open=()=>!$('notesheet').hidden;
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
    parts.oct.textContent=octaveOf(now); parts.up.disabled=now+12>TOP; parts.down.disabled=now-12<LOW; press(parts.sus,!!pipe.many); parts.key.style.visibility=key==null||(pipe.many?held.length===1&&held[0]%12===key:k===key)?'hidden':'';
    for(const [a,v] of [['aria-valuenow',now],['aria-valuetext',KEYS[k]+octaveOf(now)]]) svg.setAttribute(a,v);
    parts.why.textContent=!pipe.just?'ET: equal temperament, like a piano.':root==null||pipe.many&&!held.length?'JI: just intonation. The first note you put on sets the key.':`JI: tuned to ${KEYS[root]}, the first note on.`+(pipe.many?'':' Use Sustain to hear others against it.');
  }
  /* ---- the finger ---- */
  const angle=e=>{const r=svg.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;return {turn:(Math.atan2(x,-y)/(Math.PI/6)+12)%12,far:Math.hypot(x,y)/r.width*348}};
  function down(e){
    const {turn,far}=angle(e); if(finger||far<104||far>184) return; e.preventDefault(); try{svg.setPointerCapture(e.pointerId)}catch(x){} const k=Math.round(turn)%12; now=now-now%12+k;
    finger={id:e.pointerId,at:turn,sum:0,from:now,slid:false,was:pipe.many&&held.includes(now),place:held.indexOf(now),began:Date.now()}; if(pipe.many){held=held.filter(n=>n!==now);if(!held.length&&!finger.was)my.root=undefined;if(my.root===undefined)my.root=now%12}else my.root=now%12; give(()=>finger?all():on.map(s=>s.n)); draw();
  }
  /* Follows the finger all the way round, so past the top is just the next note along. A small overlap between notes stops it flickering on the line. */
  function move(e){
    const f=finger; if(!f||e.pointerId!==f.id) return; const {turn,far}=angle(e); if(far<24) return; let d=turn-f.at; d-=12*Math.round(d/12); f.at=turn; f.sum+=d;
    f.start??=(f.at-f.sum)-Math.round(f.at-f.sum); const raw=f.from+f.start+f.sum; if(raw<LOW-.5)f.sum=LOW-.5-f.from-f.start; if(raw>TOP+.5)f.sum=TOP+.5-f.from-f.start; const spot=Math.max(LOW,Math.min(TOP,raw));
    if(Math.abs(spot-now)>.62){now=Math.round(spot);f.slid=true;if(!pipe.many||!held.length)my.root=now%12;sing(all());draw()}
  }
  const lift=ok=>e=>{const f=finger;if(!f||e.pointerId!==f.id)return;finger=null;
    if(pipe.many){if(!(ok&&f.was&&!f.slid)&&!held.includes(now))held.splice(f.was?f.place:held.length,0,now);store();give(()=>held)}else{store();give(()=>[now],Math.max(.12,.6-(Date.now()-f.began)/1000))} draw()};
  /* The octave buttons, and the arrow keys. With Sustain on, an octave never stops a note: if the one in the middle is on, the same note an octave away joins it (version 38). If it's off, only the place moves. */
  const hop=d=>{const was=now;now=Math.max(LOW,Math.min(TOP,now+d));if(pipe.many&&Math.abs(d)===12){if(now===was+d&&held.includes(was)&&!held.includes(now))held.push(now)}else if(!pipe.many||held.length===1&&held[0]===was){held=[now];my.root=undefined}store();give(()=>pipe.many?held:[now],pipe.many?0:1.5);draw()};
  function start(){
    const n=notesNow().map(pin); held=[...n]; awake=null; wake().then(()=>{if(ctx&&awake===ctx)log(`note circle: sound ${Math.round(1000*(ctx.baseLatency||0))} + ${Math.round(1000*(ctx.outputLatency||0))} ms behind`)}); now=Math.max(LOW,Math.min(TOP,n[n.length-1])); if(n.length>1&&!pipe.many){pipe.many=true;put()} on=[]; finger=null;
    svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); for(const [a,v] of [['viewBox','-174 -174 348 348'],['role','slider'],['tabindex',0],['aria-label','The note'],['aria-valuemin',LOW],['aria-valuemax',TOP]])svg.setAttribute(a,v); svg.id='ring';
    svg.onpointerdown=down;svg.onpointermove=move;svg.onpointerup=lift(true);svg.onpointercancel=lift(false); svg.onkeydown=e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,PageUp:12,PageDown:-12}[e.key];if(d){e.preventDefault();e.stopPropagation();hop(d)}};
    const b=(id,textContent,ariaLabel,onclick)=>el('button',{id,textContent,ariaLabel,onclick}), oct=el('b');
    parts={sus:b('sus','Sustain','Sustain',()=>{pipe.many=!pipe.many;held=[now];my.root=undefined;store();give(pipe.many?()=>held:[]);draw()}),name:b('ringname','','Hear it, or stop',()=>{if(on.length){sing([]);draw()}else give(()=>pipe.many&&held.length?held:[now],pipe.many?0:2)}),down:b('octdown','−','An octave lower',()=>hop(-12)),up:b('octup','+','An octave higher',()=>hop(12)),oct,
      key:b('ringkey','Back to the key note','Back to the key note',()=>{now=now-now%12+keyNote();held=[now];my.root=undefined;store();give(()=>[now],pipe.many?0:1.5);draw()}),why:el('span',{className:'soft'})}; parts.key.className='link';
    return [el('div',{id:'dial'},svg,el('div',{id:'mid'},parts.sus,parts.name,el('div',{id:'octs'},parts.down,el('span',{},'Octave',oct),parts.up))),
      field('Tuning',el('div',{className:'tune'},segs('Tuning',[[false,'ET'],[true,'JI']],!!pipe.just,v=>{pipe.just=v;put();if(on.length)sing(on.map(s=>s.n));redo()}),parts.key),parts.why)];
  }
  /* The rest of the sheet is made afresh when something is picked; the circle and its sound carry on. */
  let kept=null; const redo=()=>{const fresh=$('noterows').querySelectorAll('[aria-label="Tuning"] button'); fresh.forEach((b,i)=>press(b,!!i===!!pipe.just)); draw()};
  const rows=()=>kept||=start(), stop=()=>{sing([]);kept=null;svg=null;finger=null}, again=()=>{if(on.length)sing(on.map(s=>s.n));else give(()=>pipe.many&&held.length?held:[now],1.5)}, loud=()=>{for(const s of on)s.g.gain.setTargetAtTime(noteLoud(on.length),ctx.currentTime,.02)};
  document.addEventListener('visibilitychange',()=>{awake=null;if(document.hidden&&on.length){sing([]);draw()}});
  return {rows,draw,stop,again,loud,get sounding(){return on.map(s=>({n:s.n,f:s.f}))}};
})();
