'use strict';
/* Learning tracks in one go: a full mix, and for each singer a mix with them in the middle and the rest low ("predom"). Asked for here, made by the Mini
   (prepare/made/made.py), and put in iCloud Drive > Groovefool > Made. For songs that are all voices, from the Mini. It uses the song's own parts, not your takes.

   Where everybody stands: a place you've given a part yourself (Parts > Pan) wins. The rest stand by the line-up below. Changing it here moves them in Pan too,
   so what you hear and what's made agree, and the next song with the same parts starts that way (on the shelf, as line:<which parts>). */
const Learn=(()=>{
  /* ---- the line-ups, left to right. The idea: melody and bass near the middle. All in this one place, because they’re expected to change. ---- */
  const LINES=[['Bari','Bass','Lead','Tenor'],['Tenor','Bass','Soprano','Alto']], EDGE=50; // EDGE: how far out the outer two stand, of 100
  const general=n=>{const low=Math.floor(n/2);return [...Array(low).keys()].map(i=>n-low+i).concat([...Array(n-low).keys()])}; // for the rest, 0 being the melody and n-1 the bass: 3 4 1 2, or 4 5 1 2 3
  const MELODY=/^(solo|lead|melody|soprano)$/i, STAYS=/^(Room|Beatbox)$/, BAND=/^(Drums|Guitar|Piano|Organ|Horns|Other|Voice|Backing)$/;
  const plainName=n=>n==='Baritone'?'Bari':n;

  const singers=()=>theirs.some(n=>BAND.test(n))?[]:theirs.filter(n=>!STAYS.test(n)), group=()=>!!song&&!song.own&&song!==EXAMPLE&&singers().length>1;
  const which=l=>{let h=2166136261;for(const c of [...l].sort().join('|'))h=Math.imul(h^c.codePointAt(0),16777619)>>>0;return 'line:'+h.toString(16).padStart(8,'0')};
  function usual(l){
    try{const own=JSON.parse(shelfNow()[which(l)]?.[1]||'null');if(Array.isArray(own)&&own.length===l.length&&l.every(n=>own.includes(n)))return own}catch(e){}
    return builtIn(l);
  }
  function builtIn(l){ // before anybody has been moved
    const line=LINES.find(x=>x.length===l.length&&x.every(n=>l.some(m=>plainName(m)===n))); if(line) return line.map(n=>l.find(m=>plainName(m)===n));
    const top=l.find(n=>MELODY.test(n)||MELODY.test(partLabel(n)))||l[0], high=[top,...l.filter(n=>n!==top)]; return general(l.length).map(i=>high[i]); // the song has them highest first
  }
  const spread=l=>Object.fromEntries(l.map((n,i)=>[n,l.length<2?0:Math.round(-EDGE+2*EDGE*i/(l.length-1))]));
  const byHand=n=>{const p=my.mix?.[n]?.pan;return p!==undefined&&p!==home(n)};
  const places=()=>{const l=singers(),at=spread(usual(l));return Object.fromEntries(l.map(n=>[n,byHand(n)?my.mix[n].pan:at[n]]))};
  const inOrder=at=>Object.keys(at).sort((a,b)=>at[a]-at[b]);
  function stand(at){for(const n in at)mix(n).pan=at[n];plain=false;shelve({[which(singers())]:JSON.stringify(inOrder(at))});mixed()}
  /* Flip is a switch: lit while left and right are the other way round. It stays lit until it's tapped again, so somebody moved or swapped meanwhile is turned round with the rest.
     Kept in the mix (my.mix['*flip']), so it's this song's, goes to your other devices, and Reset all puts it out. A song with nothing kept (from before version 33, or new and standing as the last one did)
     counts as flipped if everybody stands exactly the other way round from the line-up below. pan: ask for the Pan page, where nobody stands anywhere until they've been put there. */
  const FLIP='*flip';
  function turned(pan){
    if(!group()||pan&&!singers().some(byHand)) return false; const k=my.mix?.[FLIP]; if(k) return !!k.on;
    return inOrder(places()).join()===builtIn(singers()).reverse().join();
  }
  const flipped=()=>{const on=!turned(),at=places();for(const n in at)at[n]=-at[n]||0;my.mix[FLIP]={on};stand(at)};
  $('lineup').onclick=()=>{const was=inOrder(places()).join(),at=spread(usual(singers()));for(const n in at)mix(n).pan=at[n];if(inOrder(at).join()!==was)delete my.mix[FLIP];plain=false;mixed()}; $('lineflip').onclick=flipped;

  /* ---- listening first ----
     The player's own sound plays any track of the set straight away, worked out the same way as made.py does it: each voice as one channel, with the power it has where the song has it, then put in its place.
     Change a place or how low the rest are, and you hear it at once. The files are matched for loudness more exactly, and limited. */
  let power={}, now=null, began=null, sliding=false; // power: {part: [ll, rr, lr]}, its two channels' power and what they share; now: the track being tried; began: where you were, if this started the sound
  function weigh(ps){power={};if(!group())return;for(const p of ps){const [l,r]=p.channels;let a=0,b=0,c=0;for(let i=0;i<l.length;i+=5){a+=l[i]*l[i];b+=r[i]*r[i];c+=l[i]*r[i]}power[p.name]=[a,b,c]}}
  function voice(n){ // [how loud it is as one voice, and what that takes from the player's own way of making it one]
    const [a,b,c]=power[n]||[1,1,1], p=home(n)/100, t=(p<=0?p+1:p)*Math.PI/2, C=p?Math.cos(t):0, S=p?Math.sin(t):0, share=p<0?2*C:p>0?2*S:0, u=p>0?C+S:1, v=p<0?C+S:1;
    const all=a+b+share*c, one=u*u*a+2*u*v*c+v*v*b, loud=Math.min(4,all/Math.max(one,1e-9))*one, here=(a+2*c+b)/4; return [loud,here>loud/64?Math.sqrt(loud/here):1];
  }
  function level(n){
    const {kind,part}=now, l=singers(), at=places(), sung=l.includes(n), low=10**(levels.low/20), gains=x=>kind==='predom'?x===part?1:low:kind==='missing'&&x===part?0:1;
    const loud=l.map(x=>voice(x)[0]), still=theirs.filter(x=>!l.includes(x)).map(x=>(power[x]?.[0]||0)+(power[x]?.[1]||0)), sum=x=>x.reduce((s,y)=>s+y,0), whole=sum(loud)+sum(still), these=kind==='right'?whole/2:sum(l.map((x,i)=>loud[i]*gains(x)**2))+sum(still)*(kind==='predom'?low*low:1), even=Math.min(2,Math.sqrt(whole/Math.max(these,1e-9)));
    if(kind==='right') return {mono:true,pan:n===part?1:-1,vol:even*(sung?voice(n)[1]*Math.SQRT1_2:1)};
    if(!sung) return {mono:false,pan:0,vol:even*(kind==='predom'?low:1)};
    const middle=kind==='predom'&&Math.abs(at[part])>=1?l.find(o=>o!==part&&Math.abs(at[o])<1):null, pan=kind==='predom'&&n===part?0:n===middle?at[part]:at[n]; return {mono:true,pan:pan/100,vol:even*gains(n)*voice(n)[1]};
  }
  const tracks=()=>[{kind:'full'},...['predom',...(choice.missing?['missing']:[]),...(choice.right?['right']:[])].flatMap(kind=>singers().filter(n=>!off.has(n)).map(part=>({kind,part})))];
  const same=(a,b)=>a&&b&&a.kind===b.kind&&a.part===b.part, called1=t=>t.part?partLabel(t.part)+' '+t.kind:'Full mix';
  const put=()=>tryTrack(now&&{level,own:speed==='own'&&changed()});
  async function hear(t){
    if(same(t,now)&&(playing||wanted)){$('play').onclick();drawTry();return} const first=!now; now=t; if(first&&began===null)began={at:pos,ours:!playing}; put(); drawTry(); if(!playing){restarts=0;await go(true)} if(first)log('trying learning tracks'); drawTry();
  }
  function quiet(){if(!now)return;const b=began;now=began=null;if(b?.ours){if(busy)wanted=false;(async()=>{if(playing)await go(false);if(song?.id===of&&!playing){await jump(b.at);my.pos=pos;keep();tick()}put()})()}else put()}
  function drawTry(){
    if(!shown()) return; const l=tracks(); if(now&&!l.some(t=>same(t,now))){now=l[0];put()}
    const box=$('trytracks'), was=box.scrollLeft; box.replaceChildren(...l.map(t=>{const b=el('button',{className:'btn chip',ariaLabel:'Listen to '+called1(t),onclick:()=>hear(t)},el('i'),el('span',{textContent:called1(t)}));b.style.setProperty('--c',t.part?hue(t.part):'#e6e8eb');press(b,same(t,now));return b})); box.scrollLeft=was; tryTime();
  }
  function tryTime(){
    const on=!!now&&(playing||wanted); $('tryshape').setAttribute('d',on?'M8 5h6v24H8zM20 5h6v24h-6z':'M10 4.500v25L30 17z'); $('tryplay').setAttribute('aria-label',on?'Pause':'Play'); if(sliding)return; $('tryseek').max=length||1; $('tryseek').value=pos; $('trytime').textContent=mmss(pos)+(secs().length>1?' '+called(here()):'');
  }
  setInterval(()=>{if(shown()&&!document.hidden)tryTime()},200);
  $('tryplay').onclick=()=>hear(now||{kind:'full'}); $('tryagain').onclick=()=>{$('again').onclick();tryTime()};
  $('tryseek').oninput=()=>{sliding=true;$('trytime').textContent=mmss(+$('tryseek').value)}; $('tryseek').onchange=()=>{sliding=false;if(!busy)land(+$('tryseek').value);tryTime()};

  /* ---- the sheet ---- */
  const choice={missing:false,right:false,kind:'mp3',...kept('learn')}; const KINDS=[['mp3','MP3'],['flac','FLAC'],['alac','Apple Lossless'],['wav','WAV']];
  let off=new Set(), held=null, name='', speed='set', of=null, job=null, sending=false, wait=0, says='', looks=0;
  const shown=()=>!$('learnsheet').hidden, count=()=>{const n=singers().filter(x=>!off.has(x)).length;return 1+n*(1+choice.missing+choice.right)};
  const tidy=t=>t.replace(/\s*\((?=[^)]*(voices|singers|solo)\b)[^)]*\)\s*$/i,'').trim()||t;
  const seg=(aria,opts,now,on)=>el('div',{className:'seg',role:'group',ariaLabel:aria},...opts.map(([v,t])=>{const b=el('button',{textContent:t,onclick:()=>on(v)});press(b,v===now);return b}));
  const chip=(t,on,fn,c)=>{const b=el('button',{className:'btn chip',onclick:fn},el('i'),el('span',{textContent:t}));b.style.setProperty('--c',c);press(b,on);return b};
  function open(){
    if(of!==song.id){off=new Set();name=tidy(song.title);of=song.id;speed='set'} held=null; job=null; says=''; sending=false; $('moresheet').hidden=true; making++; $('learnsheet').hidden=false; draw(); $('learndone').focus({preventScroll:true}); looks=0; look();
  }
  function shut(){quiet();$('learnsheet').hidden=true;clearTimeout(wait)}
  $('learndone').onclick=$('learnshade').onclick=shut;
  function draw(){
    if(!shown()||!group()) return; const at=places(), set=changed(), rows=[], turn=el('button',{className:'btn',id:'learnflip',textContent:'Flip',ariaLabel:'Flip left and right',title:'Left and right the other way round',onclick:()=>{held=null;flipped();draw()}}); press(turn,turned());
    const title=el('input',{type:'text',value:name,maxLength:80,ariaLabel:'Name on the files',autocapitalize:'words'}); title.oninput=()=>{name=title.value;status()}; title.onkeydown=e=>{if(e.key==='Enter')title.blur()};
    rows.push(el('label',{className:'field'},el('span',{className:'soft',textContent:'Name on the files'}),title));
    const line=inOrder(at).map(n=>{const b=el('button',{className:'stander',ariaLabel:`${partLabel(n)}, ${at[n]?(at[n]<0?'left ':'right ')+Math.abs(at[n]):'middle'}`,onclick:()=>{if(held===null)held=n;else{if(held!==n){const p=places();[p[n],p[held]]=[p[held],p[n]];held=null;stand(p)}held=null}draw()}},el('b',{textContent:partLabel(n)}),el('small',{textContent:at[n]?(at[n]<0?'L ':'R ')+Math.abs(at[n]):'middle'}));press(b,held===n);b.style.setProperty('--c',hue(n));return b});
    rows.push(el('div',{className:'field'},el('div',{className:'head'},el('span',{textContent:'Where they stand'}),turn),
      el('div',{className:'standers'},...line), el('span',{className:'soft',textContent:held?`Now tap who ${partLabel(held)} swaps with.`:'Tap two to swap them. That moves them in Pan too.'})));
    rows.push(el('div',{className:'field'},el('span',{textContent:'A track for'}),el('div',{className:'chips'},...singers().map(n=>chip(partLabel(n),!off.has(n),()=>{off.has(n)?off.delete(n):off.add(n);draw()},hue(n)))), el('span',{className:'soft',textContent:`That part in the middle, the rest at ${sign(levels.low)} dB (your Low). And always a full mix.`})));
    const tick=(k,t,s)=>{const i=el('input',{type:'checkbox',checked:choice[k],onchange:()=>{choice[k]=i.checked;kept('learn',choice);drawTry();status()}});return el('label',{className:'line'},el('span',{},t,el('small',{className:'soft',textContent:s})),i)};
    rows.push(el('div',{},tick('missing','Part missing too','Everybody but that part'),tick('right','Part right too','That part in the right ear, the rest in the left')));
    if(set) rows.push(seg('Speed and key',[['set',atNow().replace(/^i/,'I')],['own','Original']],speed,v=>{speed=v;draw()}));
    rows.push(seg('Kind of file',KINDS,choice.kind,v=>{choice.kind=v;kept('learn',choice);draw()}));
    $('learnrows').replaceChildren(...rows); if(now)put(); drawTry(); status();
  }
  function status(){
    const busyNow=job&&['waiting','making'].includes(job.state), n=count(); $('learngo').textContent=busyNow?'Make another set':`Make ${n} track${n>1?'s':''}${changed()&&speed==='set'?', '+atNow():''}`; $('learngo').disabled=!mini||sending||!name.trim();
    const mine=singers().some(p=>usedTake(p))||parts.some(p=>!theirs.includes(p));
    $('learnsays').textContent=!mini?'Connect to the Mini first: at the bottom of the Songs page.':says||(!job?mine?'From the song’s own parts, without your takes.':'The Mini makes them. They land in iCloud Drive, Groovefool, Made.':
      job.state==='waiting'?'Waiting for its turn on the Mini…':job.state==='making'?`Making ${Math.min(job.of||n,(job.done||0)+1)} of ${job.of||n}… You can close this.`:job.state==='made'?'Made. Going into iCloud Drive…':job.state==='there'?`Ready: iCloud Drive, Groovefool, Made, “${job.folder}”.`:`That didn’t work: ${job.why||'no reason given'}.`);
  }
  async function look(){
    clearTimeout(wait); if(!shown()||!mini) return; const id=song?.id; let next=0;
    try{const all=await(await ask('/made',8000)).json(); if(!shown()||song?.id!==id) return; const last=all.find(j=>j.song===id); job=last&&(['waiting','making','made'].includes(last.state)||Date.now()-last.job<12*36e5)?last:null; says=''; looks=0; if(job&&!['there','failed'].includes(job.state)) next=1500}
    catch(e){if(!shown()) return; looks++; if(looks>2){says='Can’t reach the Mini. Is Tailscale on?';next=15000}else{says='Looking for the Mini…';next=2500}} // Tailscale can take a moment to wake
    status(); if(next) wait=setTimeout(look,next);
  }
  $('learngo').onclick=async()=>{
    if(sending||!group()) return; const l=singers(), labels=Object.fromEntries(l.map(n=>[n,partLabel(n)])); if(new Set(Object.values(labels).map(x=>x.toLowerCase())).size<l.length){says='Two parts have the same name. Rename one first.';status();return}
    sending=true; says='Asking the Mini…'; status(); const at=changed()&&speed==='set', body={song:song.id,name:name.trim(),places:places(),make:l.filter(n=>!off.has(n)),labels,low:levels.low,missing:choice.missing,right:choice.right,kind:choice.kind,speed:at?settings.speed:100,semis:at?settings.semis:0,note:at?atNow().replace(/♯/g,'#').replace(/♭/g,'b'):''};
    try{const r=await fetch(mini+'/made',{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),cache:'no-store',credentials:'omit'});
      if(r.ok){log(`asked for ${count()} learning tracks`);says='';job={state:'waiting'};looks=0;clearTimeout(wait);wait=setTimeout(look,700)} else says=r.status===404?'The Mini doesn’t have this song any more.':r.status===429?'The Mini has ten sets waiting already.':r.status===507?'The Mini is short of space.':'The Mini didn’t understand that. Open the song again and try once more.'}
    catch(e){log('learning tracks: '+e.message);says='Can’t reach the Mini. Is Tailscale on?'} sending=false; status();
  };
  return {open,group,weigh,places,usual,turned,row:make=>group()?[make('Learning tracks','A full mix, and one for each part',open)]:[]};
})();
