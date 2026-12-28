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
  function weigh(ps){power={};firstSound(ps);if(!group())return;for(const p of ps){const [l,r]=p.channels;let a=0,b=0,c=0;for(let i=0;i<l.length;i+=5){a+=l[i]*l[i];b+=r[i]*r[i];c+=l[i]*r[i]}power[p.name]=[a,b,c]}ears(ps)}
  /* How loud each part is to the ear, for two things below. Weighted as in ITU-R BS.1770, like loudness() in made.py, but on 160 pieces of 0.4 seconds from all over the song, which is quick enough for a phone.
     over: how many dB each singer is above everybody else together, only counting the pieces they sing in. whole: the full mix, in LUFS. starts: when the first sound comes, in seconds. hums: the same, or earlier if something quiet runs on into it. */
  let over={}, whole=-20, starts=0, hums=0, bits={}; // bits: {part: its power in each of those pieces}
  const LOW=10**-6.931, sung=x=>{const on=x.map((_,k)=>k).filter(k=>x[k]>LOW), mean=on.reduce((s,k)=>s+x[k],0)/on.length; return on.filter(k=>x[k]>mean/10)}, power1=x=>{const on=sung(x);return on.reduce((s,k)=>s+x[k],0)/Math.max(1,on.length)}; // LOW: -70 LUFS. power1: how strong something is on average, not counting the silences
  const SHELF=[1.5308412300503478,-2.6509799951547297,1.169079079921587,-1.6636551132560204,.7125954280732254], CUT=[1,-2,1,-1.9891696736297957,.9891990357870394]; // b0 b1 b2 a1 a2, for 44.1 kHz
  function weighted(x,a,z,u,v,y){ // the power of u*left + v*right from a to z, after a run-up of a tenth of a second
    let p=0,q=0,r=0,s=0,sum=0; const [b0,b1,b2,a1,a2]=SHELF,[,,,c1,c2]=CUT;
    for(let i=Math.max(0,a-4410);i<z;i++){const n=(u*x[i]+(v?v*y[i]:0))/32768,m=b0*n+p;p=b1*n-a1*m+q;q=b2*n-a2*m;const o=m+r;r=-2*m-c1*o+s;s=m-c2*o;if(i>=a)sum+=o*o} return sum/(z-a);
  }
  function ears(ps){
    over={}; whole=-20; bits={}; const len=ps[0]?.channels[0].length||0, W=Math.min(len,17640), l=singers(), many=Math.max(1,Math.min(160,Math.floor(len/W))), at=[...Array(many).keys()].map(k=>Math.floor((len-W)*k/Math.max(1,many-1))); if(!len)return;
    const e=ps.map(({name,channels:[x,y]})=>{if(!l.includes(name))return at.map(a=>weighted(x,a,a+W,1,0)+weighted(y,a,a+W,1,0)); const [u,v,g]=oneVoice(name); return at.map(a=>g*g*weighted(x,a,a+W,u,v,y))});
    const sum=x=>x.reduce((s,v)=>s+v,0), all=at.map((_,k)=>sum(e.map(x=>x[k]))); ps.forEach((p,i)=>bits[p.name]=e[i]);
    ps.forEach((p,i)=>{if(!l.includes(p.name))return;const on=sung(e[i]);if(on.length)over[p.name]=10*Math.log10(sum(on.map(k=>e[i][k]))/Math.max(1e-12,sum(on.map(k=>all[k]-e[i][k]))))});
    const on=sung(all); if(on.length) whole=-.691+10*Math.log10(sum(on.map(k=>all[k]))/on.length);
  }
  /* The first sound: a sixteenth of a second in a row within 20 dB of the song's usual level. The parts are added up first: what one takes away from another (Room, in a song from learning tracks) isn't heard.
     For every song, not only singers: the count-in for a recording leads to it (firstBeat in record.js). */
  function firstSound(ps){
    starts=hums=0; const len=ps[0]?.channels[0].length||0; if(!len)return; const W=Math.min(len,17640), many=Math.max(1,Math.min(160,Math.floor(len/W))), at=[...Array(many).keys()].map(k=>Math.floor((len-W)*k/Math.max(1,many-1))), sum=x=>x.reduce((s,v)=>s+v,0);
    const both=(a,z)=>{let p=0;for(let i=a;i<z;i+=5){let q=0,r=0;for(const {channels:[x,y]} of ps){q+=x[i];r+=y[i]}p+=q*q+r*r}return p/(z-a)}, usual=sum(at.map(a=>both(a,a+W)))/many, step=882, H=Math.min(Math.floor(len/step),6000); let row=0;
    for(let k=0;k<H;k++) if(both(k*step,(k+1)*step)>usual/100){if(++row===3){let j=k-2;starts=j*step/RATE;while(j>0&&both((j-1)*step,j*step)>usual/1000)j--;hums=j*step/RATE;break}}else row=0;
  }
  const oneVoice=n=>{const [a,b,c]=power[n]||[1,1,1],p=home(n)/100,t=(p<=0?p+1:p)*Math.PI/2,C=p?Math.cos(t):0,S=p?Math.sin(t):0,share=p<0?2*C:p>0?2*S:0,u=p>0?C+S:1,v=p<0?C+S:1; return [u,v,Math.sqrt(Math.min(4,(a+b+share*c)/Math.max(u*u*a+2*u*v*c+v*v*b,1e-9)))]}; // as one voice: this much of left and of right, then so much louder
  function voice(n){ // [how loud it is as one voice, and what that takes from the player's own way of making it one]
    const [a,b,c]=power[n]||[1,1,1], p=home(n)/100, t=(p<=0?p+1:p)*Math.PI/2, C=p?Math.cos(t):0, S=p?Math.sin(t):0, share=p<0?2*C:p>0?2*S:0, u=p>0?C+S:1, v=p<0?C+S:1;
    const all=a+b+share*c, one=u*u*a+2*u*v*c+v*v*b, loud=Math.min(4,all/Math.max(one,1e-9))*one, here=(a+2*c+b)/4; return [loud,here>loud/64?Math.sqrt(loud/here):1];
  }
  function level(n){
    const {kind,part}=now, l=singers(), at=places(), sung=l.includes(n), low=10**((part?restAt(part):0)/20), gains=x=>kind==='predom'?x===part?1:low:kind==='missing'&&x===part?0:1;
    const loud=l.map(x=>voice(x)[0]), still=theirs.filter(x=>!l.includes(x)).map(x=>(power[x]?.[0]||0)+(power[x]?.[1]||0)), sum=x=>x.reduce((s,y)=>s+y,0), whole=sum(loud)+sum(still), these=sum(l.map((x,i)=>loud[i]*gains(x)**2))+sum(still)*(kind==='predom'?low*low:1);
    // as loud as the full mix, to the ear, like the files. Up to 12 dB: a quiet voice with the rest low needs a good deal
    const all=Object.keys(bits), mixed=g=>power1(bits[all[0]].map((_,k)=>all.reduce((s,x)=>s+bits[x][k]*g(x)**2,0))), even=kind==='right'?Math.SQRT2:Math.min(4,Math.sqrt(all.length?mixed(()=>1)/Math.max(1e-12,mixed(x=>l.includes(x)?gains(x):kind==='predom'?low:1)):whole/Math.max(these,1e-9)));
    if(kind==='right') return {mono:true,pan:n===part?1:-1,vol:even*(sung?voice(n)[1]*Math.SQRT1_2:1)};
    if(!sung) return {mono:false,pan:0,vol:even*(kind==='predom'?low:1)};
    const middle=kind==='predom'&&Math.abs(at[part])>=1?l.find(o=>o!==part&&Math.abs(at[o])<1):null, pan=kind==='predom'&&n===part?0:n===middle?at[part]:at[n]; return {mono:true,pan:pan/100,vol:even*gains(n)*voice(n)[1]};
  }
  const tracks=()=>[{kind:'full'},...['predom',...(choice.missing?['missing']:[]),...(choice.right?['right']:[])].flatMap(kind=>singers().filter(n=>!off.has(n)).map(part=>({kind,part})))];
  const same=(a,b)=>a&&b&&a.kind===b.kind&&a.part===b.part, called1=t=>t.part?partLabel(t.part)+' '+t.kind:'Full mix';
  const put=()=>tryTrack(now&&{level,own:speed==='own'&&changed()});
  async function hear(t){
    if(same(t,now)&&(playing||wanted)){hushTop();$('play').onclick();drawTry();return} if(t.kind==='full')hushTop(); const first=!now; now=t; if(first&&began===null)began={at:pos,ours:!playing}; put(); drawTry(); if(!playing){restarts=0;await go(true)} if(first)log('trying learning tracks'); drawTry();
  }
  function quiet(){hushTop();if(!now)return;const b=began;now=began=null;if(b?.ours){if(busy)wanted=false;(async()=>{if(playing)await go(false);if(song?.id===of&&!playing){await jump(b.at);my.pos=pos;keep();tick()}put()})()}else put()}
  function drawTry(){
    if(!shown()) return; const l=tracks(); if(now&&!l.some(t=>same(t,now))){now=l[0];put()}
    const box=$('trytracks'), was=box.scrollLeft; box.replaceChildren(...l.map(t=>{const b=el('button',{className:'btn chip',ariaLabel:'Listen to '+called1(t),onclick:()=>hear(t)},el('i'),el('span',{textContent:called1(t)}));b.style.setProperty('--c',t.part?hue(t.part):'#e6e8eb');press(b,same(t,now));return b})); box.scrollLeft=was; tryTime();
  }
  function tryTime(){
    const on=!!now&&(playing||wanted); $('tryshape').setAttribute('d',on?'M8 5h6v24H8zM20 5h6v24h-6z':'M10 4.500v25L30 17z'); $('tryplay').setAttribute('aria-label',on?'Pause':'Play'); if(sliding)return; $('tryseek').max=length||1; $('tryseek').value=pos; $('trytime').textContent=mmss(pos)+(secs().length>1?' '+called(here()):'');
  }
  setInterval(()=>{if(ringing&&!playing&&!going)hushTop();if(shown()&&!document.hidden)tryTime()},200);
  $('tryplay').onclick=()=>hear(now||{kind:'full'}); $('tryagain').onclick=()=>{hushTop();$('again').onclick();tryTime()};
  $('tryseek').oninput=()=>{sliding=true;$('trytime').textContent=mmss(+$('tryseek').value)}; $('tryseek').onchange=()=>{sliding=false;hushTop();if(!busy)land(+$('tryseek').value);tryTime()};

  /* ---- the sheet ---- */
  const choice={missing:false,right:false,intro:true,kind:'mp3',...kept('learn')}; const KINDS=[['mp3','MP3'],['flac','FLAC'],['alac','Apple Lossless'],['wav','WAV']];
  let off=new Set(), held=null, name='', speed='set', of=null, job=null, sending=false, wait=0, says='', looks=0;
  /* Fair levels: a melody is often 5 dB over the other voices, so with everybody's rest equally low, its own track would have far less of the rest in it than the others'.
     So each part gets a rest of its own, and stands equally far above it as everybody else's. The slider is the middle one (the median); nobody's is moved by more than MOST. The Mini is told these same figures. */
  const MOST=6, middle=x=>{const s=[...x].sort((a,b)=>a-b),h=s.length>>1;return s.length%2?s[h]:(s[h-1]+s[h])/2};
  function restAt(n){const l=singers().filter(x=>Number.isFinite(over[x]));if(!l.includes(n))return under();return Math.max(-60,Math.min(0,+(under()+Math.max(-MOST,Math.min(MOST,over[n]-middle(l.map(x=>over[x]))))).toFixed(1)))}
  /* How loud the rest are in a predom, in dB. Your Low until you've set one here; from then on learning tracks have their own, for every song on this device, and Low in the player stays as it is.
     Moved while something else plays, it goes over to a predom, because that's where it can be heard. */
  const under=()=>choice.low>=-30&&choice.low<=0?choice.low:levels.low;
  function lower(v){
    if(v===levels.low)delete choice.low;else choice.low=v; kept('learn',choice); if($('learnfair'))$('learnfair').textContent=fairWords(); if(!now)return;
    const part=now.part||singers().find(n=>!off.has(n)); if(now.kind!=='predom'&&playing&&part){now={kind:'predom',part};drawTry()} put();
  }
  /* The start of every track but the full mix: a bar of the key note, a bar of it with the click, and the song's first full bar follows on the next beat. Whatever comes before that bar, a pickup or silence, lies under the second bar.
     Where that bar is: the first beat 1 after the singing starts, by the song's own beats and beats in a bar (Record > Click, and here). Until you've moved it, the beat the singing starts on.
     All in the song's own seconds: {tonic: a MIDI note, first: when that bar begins, beat: how long a beat lasts there, per: beats in a bar}. made.py makes the same sound from the same figures (HUSH, TAP, KNOCK and the sax). */
  const HUSH=-19, TAP=-7, KNOCK=[[520,.18,110],[870,-.29,150],[1240,.25,190],[1730,-.22,240],[2470,.18,300],[3380,-.13,380]], knock=t=>KNOCK.reduce((s,[f,a,d])=>s+a*Math.sin(2*Math.PI*f*t)*Math.exp(-d*t),0), key=()=>my.key??song.key, moves=()=>speed==='set'?settings.semis:0; // the note, and the click before its own shape, in dB beside the song's loudness. KNOCK: [Hz, how strong, how fast it dies]: wood with hardly a note of its own, the same on every beat(version 39). Record's click is another
  function intro(){
    if(!choice.intro||!Number.isFinite(key())) return null; const B=beatList(), per=beatsIn(), usual=60/bpm(); let j=B.findIndex(t=>t>=starts-usual/4); if(j<0||B.length<3) return null;
    const d=[];for(let i=j;i<j+per*2&&i<B.length-1;i++)d.push(B[i+1]-B[i]); if(!d.length)d.push(usual); const mid=middle(d), near=d.filter(x=>Math.abs(x-mid)<mid*.15), beat=near.length?near.reduce((s,x)=>s+x,0)/near.length:mid;
    const when=i=>i<0?B[0]+i*beat:B[i]??B.at(-1)+(i-B.length+1)*beat; while(when(j-1)>=starts-usual/4)j--; // beats the Mini only found later on: counted back from there
    if(my.one!=null) j+=((my.one-j)%per+per)%per; const tonic=55+(((key()+moves()-7)%12+12)%12); return {tonic,first:+Math.max(0,when(j)).toFixed(4),beat:+beat.toFixed(4),per,j};
  }
  /* Under the two bars the song stays silent until BREATH seconds before the first sound, then comes up over RISE. That keeps a breath, a consonant, a pickup and humming, but not what's left on some recordings of the note that was given (Kiss). made.py does the same, by the same figures, at the top of every track. */
  const BREATH=.5, RISE=.1, opens=()=>Math.max(0,hums-BREATH);
  function shutGate(t0,at){const g=songGate.gain,c=ctx,t=c.currentTime;if(at<=t0)return;g.cancelScheduledValues(t);g.setValueAtTime(0,t);g.setValueAtTime(0,at);g.linearRampToValueAtTime(1,at+RISE)} // on the sound's clock
  /* For a recording that begins before the first sound (record.js): the same silence as at the top of a learning track. early: an earlier moment to open, for a take of your own that comes in before the song does. */
  function hold(a,ts,speed,early=Infinity){const at=Math.min(opens(),early);if(group()&&a<at)shutGate(ctx.currentTime,ts+(at-a)/speed)}
  function letIn(){if(!songGate||!ctx)return;const g=songGate.gain,t=ctx.currentTime,v=g.value;g.cancelScheduledValues(t);g.setValueAtTime(v,t);g.linearRampToValueAtTime(1,t+.02)}
  let ringing=null; // the intro that's sounding: {nodes, g}
  function hushTop(){const r=ringing;if(!r)return;ringing=null;const t=r.c.currentTime;try{const v=r.g.gain.value;r.g.gain.cancelScheduledValues(t);r.g.gain.setValueAtTime(v,t);r.g.gain.linearRampToValueAtTime(0,t+.05);for(const n of r.nodes)n.stop(t+.06);const s=r.gate.gain,w=s.value;s.cancelScheduledValues(t);s.setValueAtTime(w,t);s.linearRampToValueAtTime(1,t+.02)}catch(e){}}
  const kLoud=f=>{const w=2*Math.PI*f/RATE,size=(b0,b1,b2,a1,a2)=>Math.hypot(b0+b1*Math.cos(w)+b2*Math.cos(2*w),b1*Math.sin(w)+b2*Math.sin(2*w))/Math.hypot(1+a1*Math.cos(w)+a2*Math.cos(2*w),a1*Math.sin(w)+a2*Math.sin(2*w));return size(...SHELF)*size(...CUT)};
  function ring(P,t0,rate){ // t0: when its first bar begins, on the sound's clock
    const c=ctx, g=c.createGain(), nodes=[], f=440*2**((P.tonic-69)/12), a=[0,...saxTone(f,Math.floor(Math.min(64,9000/f)))], lufs=-.691+10*Math.log10(a.reduce((s,x,i)=>s+(i?(x*kLoud(i*f))**2:0),0)), bar=P.per*P.beat/rate, end=t0+2*bar; g.connect(outlet); // in both ears: twice half a square
    const o=c.createOscillator(), env=c.createGain(), v=dB(whole+HUSH-lufs); o.setPeriodicWave(c.createPeriodicWave(new Float32Array(a.length),new Float32Array(a),{disableNormalization:true})); o.frequency.value=f; env.gain.setValueAtTime(0,t0);env.gain.linearRampToValueAtTime(v,t0+.07);env.gain.setValueAtTime(v,end-.12);env.gain.linearRampToValueAtTime(0,end); o.connect(env).connect(g); o.start(t0); o.stop(end+.02); nodes.push(o);
    for(let i=0;i<P.per;i++){const n=Math.round(RATE*.09),b=c.createBuffer(1,n,RATE),x=b.getChannelData(0),s=c.createBufferSource();for(let k=0;k<n;k++)x[k]=knock(k/RATE)*dB(whole+TAP);s.buffer=b;s.connect(g);s.start(t0+bar+i*P.beat/rate);nodes.push(s)}
    ringing={c,g,nodes,gate:songGate}; const me=ringing; o.onended=()=>setTimeout(()=>{g.disconnect();if(ringing===me)ringing=null},300);
  }
  /* The start of a track, as it will be on the file. The song itself is started for an exact moment, as it is for recording. */
  async function fromTop(){
    if(busy||going||live||!song) return; const P=intro(), t=now&&now.kind!=='full'?now:tracks().find(t=>t.kind!=='full'); if(!P||!t) return; hushTop();
    const first=!now; if(first&&began===null)began={at:pos,ours:!playing}; now=t; if(playing)await go(false); if(now!==t) return;
    if(!node||!ctx||ctx.state==='closed'){put();drawTry();return go(true)} // asleep: it opens the song again first
    going=true; try{
      const c=ctx; if(c.state==='running'&&Date.now()-lastUse>1500)await soon(c.suspend(),500); if(!await soon(c.resume(),2500)&&c.state!=='running'){says='The sound didn’t start. Tap once more.';status();return} if(c!==ctx||now!==t) return;
      put(); const top=opens(), rate=trial.own?1:settings.speed/100, T=P.first-2*P.per*P.beat, a=Math.max(0,T), t0=c.currentTime+.25; if(top>a)shutGate(t0,t0+(top-T)/rate); await playAt(a,t0+(a-T)/rate); if(c===ctx&&now===t)ring(P,t0,rate);else songGate?.gain.cancelScheduledValues(0),songGate?.gain.setValueAtTime(1,ctx?.currentTime||0); restarts=0; log('trying the start of a learning track');
    }finally{going=false} window.draw(); drawTry();
  }
  const fairWords=()=>{const l=singers().filter(n=>!off.has(n));return l.length?`Evened out, so that every part stands out as much: ${l.map(n=>partLabel(n)+' '+sign(Math.round(restAt(n)))).join(', ')}.`:''};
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
    rows.push(el('div',{className:'field'},el('span',{textContent:'A track for'}),el('div',{className:'chips'},...singers().map(n=>chip(partLabel(n),!off.has(n),()=>{off.has(n)?off.delete(n):off.add(n);draw()},hue(n)))), el('span',{className:'soft',textContent:'That part in the middle, the rest low. And always a full mix.'})));
    rows.push(el('div',{className:'field',id:'learnlow'},el('span',{textContent:'How loud the rest are'}),fader('How loud the rest are',-30,0,levels.low,under,lower,v=>sign(v)+' dB'),el('span',{className:'soft',id:'learnfair',textContent:fairWords()})));
    const tick=(k,t,s)=>{const i=el('input',{type:'checkbox',checked:choice[k],onchange:()=>{choice[k]=i.checked;kept('learn',choice);if(k==='intro'){hushTop();draw();return}drawTry();status()}});return el('label',{className:'line'},el('span',{},t,el('small',{className:'soft',textContent:s})),i)};
    rows.push(el('div',{},tick('missing','Part missing too','Everybody but that part'),tick('right','Part right too','That part in the right ear, the rest in the left')));
    if(Number.isFinite(key())){
      const k=((key()+moves())%12+12)%12, pick=(aria,list,now,on)=>{const s=el('select',{ariaLabel:aria,onchange:()=>{hushTop();on(+s.value);keep();draw()}},...list.map(([v,t])=>el('option',{value:v,textContent:t})));s.value=now;return s};
      rows.push(el('div',{id:'learnintro'},tick('intro','Two bars to start with','The key note, then the key note with the click. Not on the full mix'),...(choice.intro?[
        el('div',{className:'line'},el('span',{},'Starts with',el('small',{className:'soft',textContent:'The song’s key. Put it right here if the Mini has it wrong'})),el('span',{className:'pair'},pick('Starts with',KEYS.map((n,i)=>[i,n]),k,v=>{my.key=((v-moves())%12+12)%12;drawSpeed()}),el('button',{className:'btn',textContent:'Hear it',ariaLabel:'Hear the start of a track',disabled:!intro(),onclick:fromTop}))),
        el('div',{className:'line'},el('span',{},'Beats in a bar',el('small',{className:'soft',textContent:'Click a beat out? Move it'})),el('span',{className:'pair'},pick('Beats in a bar',[2,3,4,5,6].map(n=>[n,n]),beatsIn(),v=>{my.beats=v;delete my.one}),el('button',{className:'btn',textContent:'Move it',ariaLabel:'Move the click one beat later',onclick:()=>{const P=intro();if(!P)return;hushTop();my.one=P.j+1;keep();fromTop()}})))]:[])));
    }
    if(set) rows.push(seg('Speed and key',[['set',atNow().replace(/^i/,'I')],['own','Original']],speed,v=>{hushTop();speed=v;draw()}));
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
    sending=true; says='Asking the Mini…'; status(); const at=changed()&&speed==='set', top=intro(), body={song:song.id,name:name.trim(),places:places(),make:l.filter(n=>!off.has(n)),labels,low:under(),rest:Object.fromEntries(l.filter(n=>!off.has(n)).map(n=>[n,restAt(n)])),intro:top&&{tonic:top.tonic,first:top.first,beat:top.beat,per:top.per},missing:choice.missing,right:choice.right,kind:choice.kind,speed:at?settings.speed:100,semis:at?settings.semis:0,note:at?atNow().replace(/♯/g,'#').replace(/♭/g,'b'):''};
    try{const r=await fetch(mini+'/made',{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),cache:'no-store',credentials:'omit'});
      if(r.ok){log(`asked for ${count()} learning tracks`);says='';job={state:'waiting'};looks=0;clearTimeout(wait);wait=setTimeout(look,700)} else says=r.status===404?'The Mini doesn’t have this song any more.':r.status===429?'The Mini has ten sets waiting already.':r.status===507?'The Mini is short of space.':'The Mini didn’t understand that. Open the song again and try once more.'}
    catch(e){log('learning tracks: '+e.message);says='Can’t reach the Mini. Is Tailscale on?'} sending=false; status();
  };
  return {open,group,weigh,places,usual,turned,under,restAt,intro,hold,letIn,get starts(){return starts},get hums(){return hums},get opens(){return opens()},get whole(){return whole},row:make=>group()?[make('Learning tracks','A full mix, and one for each part',open)]:[]};
})();
