'use strict';
const VERSION='44', $=id=>document.getElementById(id);
const mmss=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'), sign=n=>n>0?'+'+n:n<0?'−'+-n:'0';
const KEYS=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const HUES={Drums:'#e8b25c',Bass:'#6f9be8',Guitar:'#e08a62',Piano:'#b9c7f2',Voice:'#4fc3a1',Lead:'#4fc3a1',Soprano:'#f0a3c0',Alto:'#d9b3f5',Bari:'#d9b3f5',Tenor:'#8fd0ee',Beatbox:'#e8b25c',Organ:'#d9b3f5',Horns:'#f0a3c0'};
const el=(tag,o={},...kids)=>{const e=Object.assign(document.createElement(tag),o);e.append(...kids);return e};
const press=(b,on)=>b.setAttribute('aria-pressed',String(!!on));
/* A MacBook-sized window shows the song on the left and the words, or the parts, beside it. onView: is that tab on the screen? On the phone, only the one you're on. */
const wide=matchMedia('(min-width:900px) and (min-height:500px)'), mouse=matchMedia('(hover:hover) and (pointer:fine)');
/* A phone on its side: the looks are in style.css, under the same test. */
const lying=matchMedia('(orientation:landscape) and (max-height:499px) and (min-width:560px)');
const onView=t=>t===tab||wide.matches&&tab!=='record'&&(t==='song'||t==='lyrics'&&tab==='song');
let song=null, my=null, peaks=[], tab='song', list='sections', mode='vol', /* what Parts shows: on the phone always mix (the pads: pads.js); in a Mac-sized window vol, pan, when, takes or sound */ from=null, busy=false, wanted=false;
// my: what you've set for this song. {speed,semis,pos,snap,climb,loops:[{name,a,b}],sections:[{a,name}] once you've changed the Mini's guess,mix:{Drums:{vol,pan,off,tone,mine}} (tone and mine: shape.js),solo,also:[parts added to the solo],bpm,key}
/* Opened with the phone already on its side, iOS gives a page from the Home Screen 62 points too little height until it's turned. Asking for the whole screen again cures it (seen in the Simulator, iOS 27.3: preview/README.md). Twice at most, and never anywhere else. */
{let asked=0;const m=document.querySelector('[name=viewport]'),full=m.content,again=()=>{if(!navigator.standalone||Math.abs(window.orientation)!==90||innerHeight>=Math.min(screen.width,screen.height)-20||asked++>1)return;m.content=full.replace(', viewport-fit=cover','');setTimeout(()=>{m.content=full;setTimeout(()=>{log(`opened on its side, height now ${innerHeight}`);again()},400)},120)};setTimeout(again,300)}
log(`--- opened, ${navigator.standalone||matchMedia('(display-mode: standalone)').matches?'from the Home Screen':'in a browser'}, ${navigator.onLine?'online':'no signal'}, v${VERSION}`);

/* ---- songs: adding and removing them (the page itself is songs.js) ---- */
$('removeall').onclick=async()=>{
  const got=(await allSongs()).filter(s=>!s.own), n=got.length; if(!n||!confirm(`Remove ${n>1?`all ${n} songs`:'your song'} from this phone? ${n>1?'Their':'Its'} loops and settings go too. The Mini keeps the ${n>1?'songs':'song'}. Anything you’ve recorded stays.`)) return;
  try{for(const s of got)await removeSong(s.id);stopEditing();$('note').textContent='All removed.';log(n+' songs removed')}catch(e){$('note').textContent='Couldn’t remove them: '+e.message} drawSongs();
};
let adding=false;
$('add').onchange=async e=>{
  const files=[...e.target.files]; let ok=0,bad=''; if(!files.length) return; adding=true;
  for(const [i,f] of files.entries()){$('note').textContent=`Adding ${i+1} of ${files.length}…`;
    try{await addFile(f);ok++}catch(x){bad=`Couldn’t add ${f.name}: ${x.name==='QuotaExceededError'?'the phone is out of room':x.message}.`;log('add failed: '+x.message)}}
  adding=false; e.target.value=''; $('note').textContent=bad||(ok>1?ok+' songs added.':'Song added.'); drawSongs();
};
$('report').onclick=async()=>{
  const est=await navigator.storage?.estimate?.().catch(()=>null), kept=await navigator.storage?.persisted?.().catch(()=>null);
  const t=['Groovefool report, v'+VERSION,navigator.userAgent,est?`Storage: ${Math.round(est.usage/1e6)} MB used of ${Math.round(est.quota/1e6)} MB, ${kept?'kept':'may be cleared'}`:'',`${shelfWords()}. Recording: ${lateWords()}. Takes: ${(await allTakes().catch(()=>[])).map(t=>`${t.part} ${t.n} ${(t.b-t.a).toFixed(1)}s at ${t.speed}%${t.semis?' key '+t.semis:''}, late ${t.late}, nudge ${t.nudge}, vol ${t.vol}${t.used?', used':''}${t.binned?', binned':''}`).join('; ')||'none'}`,'',...mem].join('\n');
  try{await navigator.clipboard.writeText(t);$('note').textContent='Copied. Paste it into Groovefool’s Code session.'}catch(e){$('note').textContent='Couldn’t copy. Try once more.'}
};

/* ---- opening one ---- */
const say=s=>{$('msg').textContent=s;$('msg').hidden=!s};
let turn=0;
async function openSong(s,at,andPlay){
  opened(s); const mine=++turn; busy=true; wanted=!!andPlay; hand=null; fine=null; const old=stopSound(); const c=startSound(); // both inside the tap
  if(song?.id!==s.id){trial=null;Pads.fresh()} if(song!==s&&song?.id!==s.id){recPart=s.own?NEW:null;recName=null} song=s; my=Object.assign({speed:100,semis:0,pos:0,snap:true,climb:false,loops:[],mix:{},solo:null},s.my); my.loops=my.loops||[]; from=null; tapping=null; entered=-1; pull=null; past=[]; lost=null; dated(my); snap=things(my);
  settings.speed=my.speed; settings.semis=my.semis; settings.loop=null; pos=at??my.pos??0; length=s.seconds; peaks=[]; lanes=[];
  $('songs').hidden=true; $('player').hidden=false; say('Opening…'); parts=[]; takes=[]; if(!live)leaveTake(); draw();
  try{
    await old; if(s===EXAMPLE) await new Promise(r=>setTimeout(r,30));
    const found=await findTakes(s).catch(e=>{log('takes: '+e.message);return {list:[],mended:0,bad:true}});
    const got=s===EXAMPLE?exampleSong():s.own?{parts:[],gain:1,peaks:[],seconds:s.seconds}:await decodeSong(s.id,p=>{if(mine===turn)say(`Opening… ${Math.round(p*100)}%`)});
    if(mine!==turn||c!==ctx) return; peaks=got.peaks; theirs=parts=got.parts.map(p=>p.name); takes=found.list; nameParts(); fine=closeUp(got.parts); lives=whenAll(got.parts); Learn.weigh(got.parts); const quiet=got.parts.length?0:3; $('seek').max=Math.floor(length);
    if(!await loadParts(got,takes.filter(t=>t.used).length+1+quiet)||mine!==turn) return; const bad=await loadTakes(()=>mine===turn); if(mine!==turn) return; busy=false; mixNow(); say(found.bad?'Your takes couldn’t be read just now. They haven’t been deleted: close Groovefool and open it again.':bad||(found.mended?'Your last take was cut off. What you’d recorded has been kept.':'')); if(found.mended)setTimeout(()=>say(''),8000); media();
    if(at!==undefined&&keepLoop){settings.loop=keepLoop;keepLoop=null} if(wanted){wanted=false;await go(true)}
  }catch(e){if(mine!==turn)return;busy=wanted=false;log('opening failed: '+e.message);say('Couldn’t open this song: '+e.message+'.')}
  draw();
}
let parts=[], keepLoop=null, saving=0;
function keep(){if(!song||song===EXAMPLE)return;clearTimeout(saving);const s=song;s.my=my;noticeChanges();saving=setTimeout(()=>{saving=0;saveSong(s).catch(e=>log('not saved: '+e.message))},400)}
/* What carries over to your other devices, through the Mini (mini.js). Each thing remembers when you last changed it (my.when), and the newest wins.
   Where you are in the song, and what's solo, stay on each device. */
const CARRIED={speed:100,semis:0,snap:true,climb:false,loops:[],sections:undefined,lyrics:undefined,mix:{},bpm:undefined,key:undefined,names:{}};
let snap={};
const carried=(m,k)=>k==='mix'?Object.fromEntries(Object.entries(m.mix||{}).filter(([,v])=>v.vol||v.off||v.pan||v.tone||v.mine||v.size)):m[k]===undefined?CARRIED[k]:m[k]; // untouched parts don't count as a change
const things=m=>Object.fromEntries(Object.keys(CARRIED).map(k=>[k,JSON.stringify(carried(m,k))]));
function dated(m){if(m.when)return;m.when={};const t=things(m);for(const k in CARRIED)if(t[k]!==JSON.stringify(CARRIED[k])){m.when[k]=1;m.dirty=true}} // changes from before version 14: older than anything newer
function noticeChanges(){const t=things(my);let any=false;for(const k in t)if(t[k]!==snap[k]){my.when[k]=Date.now();any=true}snap=t;if(any){my.dirty=true;carrySoon()}}
/* Changes that came from another device, for the song that's open. */
function takeIn(got){if(got.some(([k])=>k==='sections'||k==='loops'))past=[];for(const [k,v] of got){if(v===null)delete my[k];else my[k]=v}snap=things(my);settings.speed=my.speed;settings.semis=my.semis;if(!busy){change();mixNow()}draw()}
$('back').onclick=async()=>{if(live)return;Writing.stop();leaveTake();my.pos=pos;keep();clearTimeout(saving);saving=0;if(song.own&&!takes.length&&!(await allTakes().catch(()=>[1])).some(t=>t===1||t.song===song.id))await removeSong(song.id).catch(()=>{});else if(song!==EXAMPLE)await saveSong(song).catch(e=>log('not saved: '+e.message));turn++;from=null;$('player').hidden=true;$('songs').hidden=false;busy=false;stopSound();drawSongs();lookAtMini()};

/* ---- playing ---- */
let going=false, restarts=0;
/* For Feedback, which has a sound of its own. */
const quietSong=()=>{if(busy)wanted=false;else if(going)setTimeout(quietSong,200);else if(playing)go(false)};
async function go(on=!playing){
  if(busy||going||!song||live) return; if(on&&!length){say('Nothing recorded yet.');setTimeout(()=>say(''),3000);return} going=true;
  try{
    if(on){if(!node||!ctx||ctx.state==='closed'){going=false;return openSong(song,pos,true)} if(!await play()) say('The sound didn’t start. Tap Play once more.');else{say('')}}
    else{await pause();my.pos=pos;keep()}
  }finally{going=false}
  try{navigator.mediaSession.playbackState=playing?'playing':'paused'}catch(e){} draw();
}
$('play').onclick=()=>{restarts=0;if(busy){wanted=!wanted;draw()}else go()}; // tapped while still opening: it starts when ready
$('earlier').onclick=()=>{let p=pos-60/bpm()*4;const l=settings.loop;if(l&&p<l[0])p=l[0];jump(p);tick()};
$('again').onclick=()=>{ // like a skip-back button: this section's start, or the one before if you're already there
  const l=settings.loop; if(l) jump(l[0]); else{const s=secs(),i=here();jump(pos-s[i].a<1.5&&i?s[i-1].a:s[i].a)} tick()};
function media(){try{const m=navigator.mediaSession;m.metadata=new MediaMetadata({title:song.title,artist:song.artist||''});m.setActionHandler('play',()=>Ring.outside()||go(true));m.setActionHandler('pause',()=>Ring.outside()||go(false));m.setActionHandler('previoustrack',()=>$('again').onclick())}catch(e){}}
function tick(){
  if($('player').hidden||!song) return; follow(); if(live){drawLive();return} reviewTick();
  if(playing&&rounds&&my.climb&&!trial&&settings.speed<100){Tempo.bump(1,100);rounds=0}
  if(playing&&!settings.loop&&pos>=length){go(false).then(()=>{pos=0;my.pos=0})}
  if(stalled()&&!busy){log('the sound stalled');if(restarts++<2){keepLoop=settings.loop;openSong(song,pos,true)}else{seen.at=Date.now();say('The phone keeps stopping the sound. Close the player and open it again.')}}
  if(entered>=0&&hand===null&&secs().findLastIndex(s=>s.a<=pos+.01)!==entered)entered=-1;
  wave(); progress(); follow1(); heads();
}
setInterval(tick,80);
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(song&&my){my.pos=pos;clearTimeout(saving);song.my=my;if(song!==EXAMPLE&&!$('player').hidden)saveSong(song).catch(()=>{})}checkRun();leftPage()}else if(playing){log('back; sound '+ctx.state);if(ctx.state!=='running')ctx.resume().catch(()=>{})}});

/* ---- the song tab: waveform and loops ----
   Two views. The top one is close up: the line stays put and you slide the sound under it, so a finger's width is a fraction of a second.
   The strip below is the whole song: touch it anywhere to go there. While a finger is down, 'hand' is where it's pointing; the sound moves when you let go. */
let hand=null, fine=null, span=wide.matches?12:8; // span: seconds across the close-up view
const FINE=100, shown=()=>hand??pos;
/* Loudness 100 times a second, for the close-up. Worked out here before the sound is handed to the engine. */
function closeUp(ps){
  if(!ps.length) return new Float32Array(1); const n=ps[0].channels[0].length, step=RATE/FINE, out=new Float32Array(Math.ceil(n/step)); let top=1;
  for(let k=0;k<out.length;k++){let m=0;for(let i=k*step,e=Math.min(n,i+step);i<e;i+=9){let l=0,r=0;for(const p of ps){l+=p.channels[0][i];r+=p.channels[1][i]}m=Math.max(m,Math.abs(l),Math.abs(r))}out[k]=m;top=Math.max(top,m)}
  return out.map(m=>m/top);
}
function board(id){const c=$(id),w=c.clientWidth,h=c.clientHeight,r=devicePixelRatio||1;if(!w)return null;if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}const g=c.getContext('2d');g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);return {g,w,h}}
const chosen=()=>{const l=settings.loop;return l&&pull?.end>=0?pull.end?[l[0],pull.t]:[pull.t,l[1]]:l||(from!==null?[from,Math.max(from,shown())]:null)};
const startOf=i=>pull?.k===i?pull.t:secs()[i].a; // where a section starts, or is being dragged to
/* Times along both views. The strip has a tick every 30 seconds in a row of its own at the foot (TIMES), and a time wherever there's room for one; the close-up has them in a row at the top (TOP), closer together as you zoom in, giving way to the sections' names. */
const TIMES=16, TOP=17, spaced=(per,room,steps)=>steps.find(n=>n*per>=room)||steps.at(-1);
function stripTimes({g,w,h}){
  const per=w/length, tick=spaced(per,5,[30,60,300,600]), named=spaced(per,44,[30,60,120,300,600,1200]), y=h-TIMES; g.font='11px -apple-system,system-ui,sans-serif'; g.textBaseline='alphabetic';
  for(let t=tick;t<length;t+=tick){const X=t*per,n=t%named===0;g.fillStyle=n?'#6d7480':'#474d57';g.fillRect(X,y,1,n?4:3);if(!n)continue;const s=mmss(t),q=g.measureText(s).width;if(X+q/2>w-3)continue;g.fillStyle='#9aa1ac';g.fillText(s,X-q/2,h-4)}
}
function wave(){
  const at=shown(), l=chosen(); if(!length){$('time').textContent='';for(const c of ['wave','close','lanespic'])board(c);return} $('time').textContent=(hand===null?mmss(at):mmss(at)+(at%1).toFixed(2).slice(1,3))+(Page.on()&&Page.side()&&tab==='song'?'':' / '+mmss(length)); if(document.activeElement!==$('seek')||playing)$('seek').value=at;
  if(Page.on()){Page.paint();return} const b=board('wave'); if(!b) return; const {g,w,h}=b,x=t=>t/length*w;
  if(l){g.fillStyle='#2b5a4e';g.fillRect(x(l[0]),0,Math.max(2,x(l[1]-l[0])),h)}
  const H=h-TIMES, n=Math.floor(w/3); for(let i=0;i<n&&peaks.length;i++){let m=0;for(let j=Math.floor(i/n*peaks.length);j<(i+1)/n*peaks.length;j++)m=Math.max(m,peaks[j]);const y=Math.max(2,m*(H-6));g.fillStyle=i*3<x(at)?'#4fc3a1':'#6b727d';g.fillRect(i*3,(H-y)/2,2,y)}
  g.fillStyle='#e6e8eb'; for(let i=1;i<secs().length;i++){const X=x(startOf(i));g.fillRect(X,0,1,7);g.fillRect(X,H-7,1,7)} stripTimes(b);
  g.fillStyle='#fff'; g.fillRect(Math.max(0,Math.min(w-2,x(at)-1)),0,2,h); closeView();
}
function closeView(){
  const b=board('close'); if(!b||!length) return; const {g,w,h}=b, at=shown(), per=w/span, x=t=>w/2+(t-at)*per, l=chosen(), a=at-span/2, z=at+span/2;
  g.fillStyle='#16181c'; if(x(0)>0)g.fillRect(0,0,x(0),h); if(x(length)<w)g.fillRect(x(length),0,w,h);
  if(l){g.fillStyle='#2b5a4e';g.fillRect(x(l[0]),0,Math.max(2,(l[1]-l[0])*per),h)}
  g.fillStyle='#3f4550'; const beats=song.beats?.length?song.beats:null,q=60/song.bpm; // the beats loops snap to
  if(beats){for(const t of beats)if(t>a&&t<z)g.fillRect(x(t),TOP,1,h)}else for(let i=Math.max(0,Math.ceil(a/q));i*q<Math.min(z,length);i++)g.fillRect(x(i*q),TOP,1,h);
  if(fine){const size=3/per; for(let k=Math.max(0,Math.floor(a/size));k*size<Math.min(z,length);k++){let m=0;for(let j=Math.floor(k*size*FINE),e=Math.max(j+1,(k+1)*size*FINE);j<e&&j<fine.length;j++)m=Math.max(m,fine[j]);const y=Math.max(2,m*(h-2*TOP));g.fillStyle=k*size<at?'#4fc3a1':'#8a919c';g.fillRect(x(k*size),(h-y)/2,2,y)}}
  if(l){g.fillStyle='#4fc3a1';for(const t of settings.loop?l:[from])g.fillRect(x(t)-1,0,2,h)}
  g.font='500 12px -apple-system,system-ui,sans-serif'; g.textBaseline='top';
  const names=secs().map((s,i)=>{const X=x(startOf(i));return X<-2*w||X>w?null:[X,X+g.measureText(called(i)).width+10]}).filter(Boolean), every=spaced(per,64,[1,2,5,10,15,30]);
  for(let t=Math.max(0,Math.ceil(a/every-1)*every);t<Math.min(z,length);t+=every){const s=mmss(t),X=x(t),q=g.measureText(s).width+8;if(names.some(([l,r])=>X<r+2&&X+q>l-2))continue;g.fillStyle='#6b727d';g.fillRect(X,0,1,7);g.fillStyle='#a9b0ba';g.fillText(s,X+4,3)}
  secs().forEach((s,i)=>{const t=startOf(i);if(t<a-span||t>z)return;const n=called(i),X=x(t);g.fillStyle='#1f2228';g.fillRect(X,0,g.measureText(n).width+10,17);g.fillStyle='#e6e8eb';if(i)g.fillRect(X,0,1,h);g.fillText(n,X+5,3)});
  g.fillStyle='#fff'; g.fillRect(w/2-1,0,2,h); drawKnobs(g,w,h,x);
}
/* Smooth while playing: the close-up moves too fast for the ordinary 12 times a second. */
(function smooth(){requestAnimationFrame(smooth);if(playing&&hand===null&&onView('song')&&!$('player').hidden&&!document.hidden&&$('editor').hidden){follow();if(!Page.on())closeView();else if(Page.zoomed())Page.paint()}})();
/* A finger, or two to zoom. Inside a loop the close-up stops at the loop's ends, so a small slide can't lose it. */
function fingers(box,{start,move,two,done}){
  const down=new Map(); let zoomed=false;
  const end=(e,ok)=>{if(!down.delete(e.pointerId)||down.size)return;const p=hand;hand=null;if(ok&&p!==null&&!zoomed)land(done?done(e.clientX):p);zoomed=false;wave()};
  box.addEventListener('pointerdown',e=>{if(busy||!length||(e.pointerType==='mouse'&&e.button))return;e.preventDefault();box.setPointerCapture(e.pointerId);down.set(e.pointerId,e.clientX);if(down.size===1)start(e.clientX);else if(two){zoomed=true;hand=null}wave()});
  box.addEventListener('pointermove',e=>{if(!down.has(e.pointerId))return;const gap=()=>{const v=[...down.values()];return Math.abs(v[0]-v[1])},was=down.size===2?gap():0;down.set(e.pointerId,e.clientX);
    if(down.size===2&&two)two(was,gap());else if(down.size===1&&!zoomed)move(e.clientX);wave()});
  box.addEventListener('pointerup',e=>end(e,true)); box.addEventListener('pointercancel',e=>end(e,false));
}
function land(p){const l=settings.loop;if(l&&(p<l[0]||p>=l[1]))settings.loop=null;jump(p);my.pos=pos;keep();draw()}
/* ---- moving a loop's ends and a section's edges ----
   A knob at the foot of the close-up for each edge that can move: drag it, and the rest of the picture stays put. Above the knobs, and anywhere else, you slide the song as before.
   Nothing changes until you let go. A loop's knobs sit just outside it, so they can't cover each other. While playing without a loop, a finger gets no
   section knobs: they'd be moving, and easy to catch by accident. */
let pull=null; // while dragging: {k: the section that starts here (null: only a loop's end), end: 0 a loop's start, 1 its end, -1 a section's edge, t: where it is now}
function knobs(){
  if(from!==null||!length) return []; const l=settings.loop,s=secs();
  if(l){const i=list==='sections'?picked():-1;return [0,1].filter(e=>i<0||i+e>0&&i+e<s.length).map(e=>({t:l[e],end:e,k:i<0?null:i+e}))}
  return list==='sections'&&(!playing||mouse.matches)?s.slice(1).map((x,j)=>({t:x.a,end:-1,k:j+1})):[];
}
const beside=end=>end<0?0:end?11:-11, exact=t=>mmss(t)+(t%1).toFixed(3).slice(1,4);
function drawKnobs(g,w,h,x){
  for(const o of knobs()){const on=pull&&pull.k===o.k&&pull.end===o.end, X=x(on?pull.t:o.t), c=X+beside(o.end), y=h-25; if(c<-12||c>w+12) continue;
    g.fillStyle=o.end<0?'#e6e8eb':'#4fc3a1'; if(o.end<0)g.fillRect(X-.5,0,1.5,h); g.beginPath(); if(g.roundRect)g.roundRect(c-11,y,22,25,o.end<0?6:o.end?[0,6,6,0]:[6,0,0,6]);else g.rect(c-11,y,22,25); g.fill();
    g.fillStyle='#10201b'; g.fillRect(c-3.5,y+7,2,11); g.fillRect(c+1.5,y+7,2,11);
    if(on){g.font='600 14px -apple-system,system-ui,sans-serif';const n=exact(pull.t),W=g.measureText(n).width+14,L=Math.max(2,Math.min(w-W-2,X-W/2));g.fillStyle='#e6e8eb';g.fillRect(L,y-27,W,22);g.fillStyle='#16181c';g.fillText(n,L+7,y-23)}}
}
function knobAt(e){
  const r=$('near').getBoundingClientRect(), touch=e.pointerType!=='mouse', x=e.clientX-r.left; if(e.clientY<r.bottom-(touch?46:32)) return null;
  let best=null, d=touch?24:15; for(const o of knobs()){const far=Math.abs(x-(r.width/2+(o.t-shown())*r.width/span+beside(o.end)));if(far<d){d=far;best=o}} return best;
}
/* Where the dragged edge is now. At the sides of the picture, the song moves along underneath. */
function pulling(now){
  const p=pull, r=$('near').getBoundingClientRect(), x=p.x-r.left, m=30, out=x<m?x-m:x>r.width-m?x-r.width+m:0, s=secs();
  if(out*(p.x-p.x0)>0&&now>p.at){hand=Math.max(0,Math.min(length,hand+Math.max(-1,Math.min(1,out/m))*span*.7*Math.min(.05,(now-p.at)/1000)));p.went=true} p.at=now;
  const [lo,hi]=p.k!==null?[s[p.k-1].a+.3,ends(p.k)-.3]:p.end?[settings.loop[0]+.15,length]:[0,settings.loop[1]-.15];
  let t=Math.max(lo,Math.min(hi,hand+(x-r.width/2)*span/r.width+p.off));
  if(my.snap&&!p.free){const b=near(t); if(p.k===null&&(p.end?length-t<Math.abs(b-t):t<Math.abs(b-t))) t=p.end?length:0; else{t=b<lo?step(b,1):b>hi?step(b,-1):b; if(t<lo||t>hi) t=p.t}}
  p.t=Math.round(t*1000)/1000;
}
(()=>{
  const box=$('near'); let id=null;
  const frame=now=>{if(id===null||!pull)return;if(pull.moved){pulling(now);wave()}requestAnimationFrame(frame)};
  const own=e=>{if(e.pointerId!==id)return id!==null&&e.stopImmediatePropagation();e.stopImmediatePropagation();return true};
  box.addEventListener('pointerdown',e=>{
    if(id!==null){e.stopImmediatePropagation();return} slideNow(); if(busy||!length||hand!==null||(e.pointerType==='mouse'&&e.button))return; follow(); const o=knobAt(e); if(!o)return;
    e.preventDefault();e.stopImmediatePropagation();box.setPointerCapture(id=e.pointerId);hand=pos; const r=box.getBoundingClientRect();
    pull={...o,was:o.t,x:e.clientX,x0:e.clientX,off:o.t-(pos+(e.clientX-r.left-r.width/2)*span/r.width),at:performance.now(),free:e.shiftKey}; requestAnimationFrame(frame);wave()});
  box.addEventListener('pointermove',e=>{if(id===null){if(e.pointerType==='mouse'&&!e.buttons)box.style.cursor=knobAt(e)?'ew-resize':'';return}if(!own(e)||!pull)return;pull.x=e.clientX;pull.free=e.shiftKey;if(Math.abs(e.clientX-pull.x0)>=4)pull.moved=true});
  const end=ok=>e=>{
    if(!own(e))return; id=null; const p=pull, view=hand; if(p&&ok&&p.moved){p.x=e.clientX;p.free=e.shiftKey;pulling(0)} pull=null; hand=null; if(!p){wave();return}
    if(ok&&!p.moved){const r=box.getBoundingClientRect();land(hold(view+(e.clientX-r.left-r.width/2)*span/r.width))} // only a tap: goes to that spot, as anywhere else
    else if(ok&&p.t!==p.was){if(p.k!==null)moveEdge(p.k,p.t);else moveLoop(p.end,p.t); if(p.went&&!playing){jump(hold(view));my.pos=pos;keep()}} wave()};
  box.addEventListener('pointerup',end(true)); box.addEventListener('pointercancel',end(false));
})();
/* On the Mac: two fingers sideways slide the song, a pinch zooms. (Chrome calls a pinch a wheel with Ctrl held; Safari and DuckDuckGo have their own name for it.) */
const zoom=by=>{span=Math.max(2,Math.min(30,span/by));wave()};
let sliding=0; function slideNow(){if(!sliding)return;clearTimeout(sliding);sliding=0;const p=hand;hand=null;if(p!==null)land(p)}
$('near').addEventListener('wheel',e=>{
  if(!e.ctrlKey&&Math.abs(e.deltaX)<=Math.abs(e.deltaY)&&!sliding) return; e.preventDefault(); if(busy||!length||pull) return; if(e.ctrlKey){zoom(Math.exp(-e.deltaY/100));return}
  if(hand!==null&&!sliding) return; if(hand===null)hand=follow(); hand=hold(hand+e.deltaX*span/$('near').clientWidth); clearTimeout(sliding); sliding=setTimeout(slideNow,160); wave()},{passive:false});
{let was=1; for(const k of ['gesturestart','gesturechange','gestureend'])$('near').addEventListener(k,e=>{if(!mouse.matches)return;e.preventDefault();if(k==='gesturestart')was=1;else{zoom(e.scale/was);was=e.scale}},{passive:false})}
let grip=null;
const hold=p=>{const l=settings.loop;return l?Math.max(l[0],Math.min(l[1]-.02,p)):Math.max(0,Math.min(length-.05,p))};
fingers($('near'),{start:x=>{follow();hand=pos;grip={x,p:pos}},move:x=>{if(Math.abs(x-grip.x)>=5)grip.slid=true;hand=hold(grip.p-(x-grip.x)*span/$('near').clientWidth)},done:x=>Math.abs(x-grip.x)<5&&!grip.slid?hold(grip.p+(x-$('near').getBoundingClientRect().left)/$('near').clientWidth*span-span/2):hold(grip.p-(x-grip.x)*span/$('near').clientWidth), // a plain tap goes to that spot
  two:(a,b)=>{if(a>10&&b>10)span=Math.max(2,Math.min(30,span*a/b))}});
const spot=x=>{const r=$('whole').getBoundingClientRect();hand=Math.max(0,Math.min(length-.05,(x-r.left)/r.width*length))};
fingers($('whole'),{start:spot,move:spot});
$('seek').oninput=()=>land(+$('seek').value); // arrow keys and VoiceOver
const bpm=()=>my?.bpm??song?.bpm??100;
/* Loop ends snap to the beat unless you turn that off. The Mini's beats may be uneven, so use its list where there is one. */
function near(t){const b=song.beats;if(!my.snap)return t;if(!b?.length){const q=60/song.bpm;return Math.round(t/q)*q}return b.reduce((a,x)=>Math.abs(x-t)<Math.abs(a-t)?x:a,b[0])}
window.stepBeat=(t,d)=>step(t,d); // for page.js, which has a 'step' of its own
function step(t,d){const b=song.beats;if(!my.snap)return t+d*.05;if(!b?.length)return near(t+d*60/song.bpm);const n=d>0?b.find(x=>x>t+.02):b.findLast(x=>x<t-.02);return n??t}
/* Changes to sections and saved loops can be undone (Cmd-Z), back to when the song was opened. */
let past=[]; const undoable=line=>{past.push(JSON.stringify([my.sections??null,my.loops,settings.loop,line]));if(past.length>60)past.shift()};
function undo(){
  if(!past.length){say('Nothing left to undo.');setTimeout(()=>say(''),2500);return} const [s,l,on,line]=JSON.parse(past.pop()); nudged=null;
  if(line&&my.lyrics?.[line.k]?.text===line.text){my.lyrics[line.k].a=line.a;if(JSON.stringify(my.lyrics.map(x=>[x.a,x.text]))===JSON.stringify((song.lyrics||[]).map(x=>[x.a,x.text])))delete my.lyrics} // a line you nudged (lyrics.js)
  if(s)my.sections=s;else delete my.sections; my.loops=l; settings.loop=on; from=null;
  follow(); change({active:playing,input:pos=hold(pos)}); my.pos=pos; keep(); draw();
}
function setLoop(a,b){a=Math.max(0,a);b=Math.min(length,b);if(b-a<.15)return false;settings.loop=[a,b];change(pos>=b||pos<a?{active:playing,input:pos=a}:{active:playing});return true}
$('loopset').onclick=()=>{
  const l=settings.loop;
  if(l){let i=my.loops.length+1;while(my.loops.some(x=>x.name==='Loop '+i))i++;const name=prompt('Name this loop','Loop '+i);if(name){undoable();my.loops.push({name:name.trim().slice(0,40)||'Loop '+i,a:l[0],b:l[1]});my.loops.sort((x,y)=>x.a-y.a);keep()}}
  else if(from===null) from=near(pos);
  else{let to=near(pos);if(to<=from+.02)to=step(from,1);if(setLoop(from,to))from=null}
  draw();
};
$('loopoff').onclick=()=>{settings.loop=null;from=null;change({active:playing,input:pos});draw()};
document.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{
  const l=settings.loop;if(!l)return;const [end,d]=b.dataset.n.split(',').map(Number),n=[...l];n[end]=step(n[end],d);
  const i=list==='sections'?picked():-1; if(i>=0){moveEdge(i+end,n[end]);return}
  moveLoop(end,n[end])});
/* A saved loop keeps its new ends. */
function moveLoop(end,t){const was=settings.loop,n=[...was];n[end]=t;undoable();if(setLoop(...n)){const s=my.loops.find(x=>x.a===was[0]&&x.b===was[1]);if(s){[s.a,s.b]=settings.loop;my.loops.sort((x,y)=>x.a-y.a);keep()}else past.pop()}else past.pop();draw()}
/* ---- sections ----
   The Mini's guess, until you change something: then your own copy, which always wins. Each runs until the next begins.
   Sections with the same name count as the same music, and are numbered on the screen. */
const secs=()=>my?.sections||(song?.sections?.length?song.sections:[{a:0,name:'A'}]), ends=i=>secs()[i+1]?.a??length;
const called=i=>{const s=secs(),same=s.filter(x=>x.name===s[i].name);return same.length>1?s[i].name+' '+(same.indexOf(s[i])+1):s[i].name};
const here=()=>Math.max(0,secs().findLastIndex(s=>s.a<=shown()+.01));
const picked=()=>{const l=settings.loop;return l?secs().findIndex((s,i)=>Math.abs(s.a-l[0])<.01&&Math.abs(ends(i)-l[1])<.01):-1};
const mine=()=>{undoable();return my.sections??=secs().map(s=>({...s}))};
let entered=-1; // the section you last tapped, for as long as you're still in it
function playSection(i){entered=i;land(secs()[i].a);if(!playing)go(true)}
function loopSection(i){from=null;entered=i;const s=secs()[i];pos=s.a;settings.loop=[s.a,ends(i)];change({active:playing,input:pos});my.pos=pos;keep();draw()}
/* Where one section ends the next begins, so moving an edge changes both. */
function moveEdge(k,t){const s=secs();if(k<1||k>=s.length||t<s[k-1].a+.3||t>ends(k)-.3)return;const i=picked();mine()[k].a=t;keep();if(i>=0)setLoop(secs()[i].a,ends(i));draw()}
function rename(i){
  const old=secs()[i].name, name=prompt('Name this section',old)?.trim().slice(0,30); if(!name||name===old) return;
  const s=mine(), others=s.filter((x,j)=>j!==i&&x.name===old);
  if(others.length&&confirm(`Call the other ${others.length>1?others.length+' “'+old+'” sections':'“'+old+'” section'} “${name}” too?`)) others.forEach(x=>x.name=name);
  s[i].name=name; keep(); draw();
}
function splitHere(){
  const t=near(pos), i=secs().findLastIndex(s=>s.a<=t); if(i<0||t-secs()[i].a<.3||ends(i)-t<.3){say('Move to where the new section should start, then tap Split here.');setTimeout(()=>say(''),4000);return}
  const used=new Set(secs().map(s=>s.name)); let c=65; while(used.has(String.fromCharCode(c))&&c<90)c++;
  const name=prompt('A new section starts here. Name it',String.fromCharCode(c))?.trim().slice(0,30); if(!name) return;
  const on=picked()===i; mine().splice(i+1,0,{a:t,name}); if(on) settings.loop=null; keep(); if(on) loopSection(i+1); else draw();
}
function joinUp(i){if(!i||!confirm(`Join “${called(i)}” onto “${called(i-1)}”?`))return;mine().splice(i,1);keep();loopSection(i-1)}
function drawSections(){
  const on=picked();
  $('loops').replaceChildren(...secs().map((s,i)=>{
    const b=el('button',{className:'run',ariaLabel:`${called(i)}, ${mmss(s.a)} to ${mmss(ends(i))}. Play it`,onclick:e=>{if(!e.detail)playSection(i)}},el('b',{textContent:called(i)}),el('span',{className:'soft num',textContent:mmss(s.a)+'–'+mmss(ends(i))})); b.dataset.i=i;
    const loop=el('button',{className:'more loop',textContent:'Loop',ariaLabel:'Loop '+called(i),onclick:()=>on===i?$('loopoff').onclick():loopSection(i)}); press(loop,on===i);
    return el('div',{className:'row sec'+(on===i?' on':'')},b,loop,pen(i))}),
    el('div',{className:'two'},el('button',{className:'btn',textContent:'Split',ariaLabel:'Split here',onclick:splitHere}),el('button',{className:'btn',textContent:'Join previous',ariaLabel:'Join to the previous one',disabled:on<1,onclick:()=>joinUp(on)})),
    ...(wide.matches?[snapper('Edges')]:[]),
    ...(my.sections&&song.sections?.length?[el('button',{className:'link quiet mid',textContent:'Put back the Mini’s guess',onclick:()=>{if(confirm('Put back the Mini’s guess? Your names and changes to these sections go.')){undoable();delete my.sections;settings.loop=null;change({active:playing,input:pos});keep();draw()}}})]:[]));
}
function pen(i){const b=el('button',{className:'more',ariaLabel:'Rename '+called(i),onclick:()=>rename(i)});b.innerHTML='<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16l.8-3.500L13.500 3.800l2.700 2.700L7.500 15.200z"/></svg>';return b}
/* The first tap on a section plays it from its start. After that, a tap moves to that spot in it. Sliding always does; the sound moves on letting go. Sliding up or down still scrolls the list.
   Listens on the list, not the rows, because the rows are made afresh whenever something changes. */
(()=>{
  const box=$('loops'); let on=null;
  const at=x=>{const s=secs()[on.i],r=on.r,f=x-r.left<14?0:Math.min(1,(x-r.left)/r.width);return Math.max(0,Math.min(length-.05,ends(on.i)-.05,s.a+f*(ends(on.i)-s.a)))};
  const done=ok=>e=>{if(!on||e.pointerId!==on.id)return;const p=at(e.clientX),i=on.i,tap=hand===null;on=null;hand=null;if(ok&&tap&&entered!==i)playSection(i);else if(ok){entered=i;land(p)}else{wave();progress()}};
  box.addEventListener('pointerdown',e=>{const b=e.target.closest('.run');if(!b||on||busy||!length||(e.pointerType==='mouse'&&e.button))return;on={id:e.pointerId,i:+b.dataset.i,r:b.getBoundingClientRect(),x:e.clientX};box.setPointerCapture(e.pointerId)});
  box.addEventListener('pointermove',e=>{if(!on||e.pointerId!==on.id||hand===null&&Math.abs(e.clientX-on.x)<6)return;hand=at(e.clientX);wave();progress()});
  box.addEventListener('pointerup',done(true)); box.addEventListener('pointercancel',done(false));
})();
/* Shows how far through each section you are. */
function progress(){if(list!=='sections'||!onView('song'))return;const p=shown(),h=here();document.querySelectorAll('.sec').forEach((r,i)=>{if(i<secs().length)r.style.setProperty('--p',i===h?Math.max(0,Math.min(100,(p-secs()[i].a)/(ends(i)-secs()[i].a)*100)).toFixed(1)+'%':'0%')})}
document.querySelectorAll('[data-list]').forEach(b=>b.onclick=()=>{list=b.dataset.list;if(list==='sections')from=null;draw();$('loops').scrollTop=0});
function snapper(what){const b=el('button',{id:'snap',className:'link quiet mid',textContent:what+(my.snap?' snap to the beat':' don’t snap to the beat'),onclick:()=>{my.snap=!my.snap;keep();draw()}});press(b,my.snap);return b}
function drawLoops(){
  $('edopen').hidden=!length||list!=='sections';
  const l=settings.loop;
  $('loopset').textContent=l?'Save loop':from!==null?'End loop':'Start loop'; $('loopset').disabled=!!l&&my.loops.some(x=>x.a===l[0]&&x.b===l[1])||busy;
  $('loopoff').disabled=!l&&from===null; 
  const bySection=list==='sections', on=picked(); $('nudge').hidden=!l||bySection&&on<0; $('loopset2').hidden=bySection;
  document.querySelectorAll('[data-list]').forEach(b=>press(b,b.dataset.list===list)); document.querySelectorAll('[data-n]').forEach(b=>b.disabled=bySection&&(b.dataset.n[0]==='0'?on===0:on===secs().length-1));
  if(Page.on()) return Page.show(); if(bySection) return drawSections();
  $('loops').replaceChildren(...(my.loops.length?my.loops.map(x=>{const on=l&&x.a===l[0]&&x.b===l[1];
    const b=el('button',{onclick:()=>{from=null;if(on){$('loopoff').onclick();return}pos=x.a;settings.loop=[x.a,x.b];change({active:playing,input:pos});draw()}},el('b',{textContent:x.name}),el('span',{className:'soft num',textContent:mmss(x.a)+'–'+mmss(x.b)})); press(b,on);
    return el('div',{className:'row'+(on?' on':'')},b,el('button',{className:'more',textContent:'×',ariaLabel:'Remove '+x.name,onclick:()=>{if(confirm(`Remove the loop “${x.name}”?`)){undoable();my.loops=my.loops.filter(y=>y!==x);keep();draw()}}}))}):
    [el('p',{className:'soft',textContent:'None yet. Set a loop above, then save it with a name.'})]),snapper('Loops'));
}

/* ---- the parts tab ---- */
const home=n=>song?.pans?.[n]||0; // where the original has this part, for songs made from learning tracks (their voices are stored in the middle)
const mix=n=>my.mix[n]??={vol:0,pan:home(n),off:false};
let plain=false; // true while hearing the original
// While one part is solo: how far down the others sit, in dB (0: silent). Low and Mid can each be set by hand. The same for every song.
const LEVELS={low:-18,mid:-10}, levels={...LEVELS}; for(const k in levels){const v=+localStorage.getItem('level-'+k); if(v<=-3&&v>=-30) levels[k]=v}
let rest=localStorage.getItem('behind')||'silent'; rest={'0':'silent','-18':'low','-10':'mid'}[rest]||rest; // versions 8 and 9 kept the number
let behind=levels[rest]||0;
// Solo n: only n. While something is solo, the names on the left add parts to it or take them away (my.also); the on/off you had before waits underneath, and comes back when you press the lit Solo.
let theirs=[]; // the song's own parts. 'parts' is these and then yours
const heard=n=>my.solo===n||(my.also||[]).includes(n);
function join(n){const l=[my.solo,...(my.also||[])];const now=l.includes(n)?l.filter(x=>x!==n):[...l,n];my.solo=now[0]||null;my.also=now.slice(1)}
/* How loud a part is right now (1: as recorded) and where it stands (-1 to 1), with solo, volumes and the original taken into account. */
function level(n){const m=mix(n),alone=heard(n),solo=my.solo&&!(live&&my.solo===live.part&&!my.also?.length),on=plain||(solo?alone||behind&&!m.off:!m.off);return {vol:!on?0:plain?1:m.vol<=-40?0:10**((m.vol+(solo&&!alone?behind:0))/20)*Ducks.gain(n),pan:(plain?home(n):m.pan)/100}}
/* Trying a learning track before it's made (learn.js): its own mix, from the song's parts as they were made, with none of your takes, volumes or sound. trial: {level: part => {vol, pan, mono}, own: at the song's own speed and key}.
   It has a path of its own beside each part's (sidePath in sound.js), faded in as the part's own fades out, so nothing about the usual sound is touched. */
let trial=null;
function tryTrack(t){const speed=!!trial?.own!==!!t?.own;trial=t;if(!ctx||!node)return;if(speed)change();mixNow()}
function mixNow(){
  if(!ctx) return; const go=(p,v)=>p.setTargetAtTime(v,ctx.currentTime,.015); lanes.forEach((o,i)=>sidePath(o,trial&&trial.level(parts[i])));
  if(trial){wetAll=0; for(const o of [...lanes,...slots]){go(o.g.gain,0);setTone(o,null)} if(bus){go(bus.g.gain,1);setTone(bus,null)} setHall(my.mix[HALL]); masks(); return}
  wetAll=Room.send(toneNow(MASTER,false)?.reverb); const set=({g,pan},vol,l)=>{g.gain.setTargetAtTime(vol,ctx.currentTime,.015);pan.pan.setTargetAtTime(l.pan,ctx.currentTime,.015)};
  lanes.forEach((o,i)=>{const l=level(parts[i]);set(o,live?.part===parts[i]?guideLevel():l.vol,l);setTone(o,toneNow(parts[i],false))});
  for(const s of slots) if(!s.part)setTone(s,null);else{const l=level(s.part);set(s,plain||live?.part===s.part||reviewing(s.part)==='orig'?0:l.vol*s.gain*10**((s.take.vol<=-40?-200:s.take.vol)/20),l);setTone(s,toneNow(s.part,true),s.gain)}
  if(bus){bus.g.gain.setTargetAtTime(masterVol(),ctx.currentTime,.015);setTone(bus,toneNow(MASTER,false))}
  setHall(my.mix[HALL]);
  masks();
}
/* The master: everything together, after the parts and the room, before the click and the notes to sing from. Its sound is kept as a part's is (shape.js). */
const masterVol=()=>{const v=my.mix[MASTER]?.vol||0;return masterOff&&Pads.on()?0:plain||!v?1:v<=-40?0:10**(v/20)};
function masterRow(){
  const v=()=>my.mix[MASTER]?.vol||0, says=()=>v()<=-40?'Off':sign(v())+' dB', put=x=>{plain=false;press($('original'),false);mix(MASTER).vol=x;slide.value=x;read.textContent=says();mixed(false)}, said=toneWords(MASTER,false);
  const name=el('button',{className:'name',onclick:()=>openTone(MASTER,false)},el('i'),el('span',{},el('b',{textContent:'Master'}))), slide=el('input',{type:'range',min:-40,max:6,step:1,ariaLabel:'Master volume',value:v()}), read=el('button',{className:'read num',textContent:says(),ariaLabel:'Put the master back',onclick:()=>put(0)});
  slide.value=v(); slide.home=0; slide.oninput=()=>put(+slide.value); const by=d=>el('button',{className:'step',textContent:d<0?'−':'+',ariaLabel:'Master'+(d<0?' 1 dB quieter':' 1 dB louder'),onclick:()=>put(Math.max(-40,Math.min(6,v()+d)))});
  const fx=el('button',{className:'solo',textContent:'FX',ariaLabel:'EQ, compressor and reverb for everything'+(said?': '+said:''),onclick:()=>openTone(MASTER,false)}); press(fx,!!said);
  const d=el('div',{className:'part steps master'},name,el('div',{className:'stepper'},by(-1),slide,by(1)),read,fx); d.style.setProperty('--c','#e6e8eb'); return d;
}
function mixed(redraw=true){mixNow();keep();if(redraw){drawParts();Ducks.draw()}}
function drawParts(){
  if(Pads.on())mode='mix';else if(mode==='mix')mode='vol'; Pads.draw(); const pads=mode==='mix'; $('modes').hidden=Pads.on(); $('parts').hidden=pads; if(pads){for(const id of ['linerow','behind','calm','mypart'])$(id).hidden=true;drawLevel();return}
  document.querySelectorAll('[data-mode]').forEach(b=>press(b,b.dataset.mode===mode)); press($('original'),plain); $('linerow').hidden=mode!=='pan'||!Learn.group(); press($('lineflip'),Learn.turned(true)); document.querySelectorAll('[data-behind]').forEach(b=>press(b,b.dataset.behind===rest)); drawLevel(); $('behind').hidden=!my.solo; $('calm').hidden=!!my.solo||mode==='takes'; $('original').hidden=!theirs.length; $('mypart').hidden=mode!=='takes'; if(mode==='sound'){$('parts').replaceChildren(...parts.map(toneRow),toneRow(MASTER));return} if(mode==='takes'){$('behind').hidden=true;$('parts').replaceChildren(...parts.map(takeRow),...undoRow());return}
  const pan=mode==='pan', when=mode==='when', reads=m=>pan?(m.pan?(m.pan<0?'L ':'R ')+Math.abs(m.pan):'0'):m.vol<=-40?'Off':sign(m.vol)+' dB';
  $('parts').replaceChildren(...parts.map(n=>{
    const m=mix(n),low=!plain&&my.solo&&!heard(n)&&behind&&!m.off,on=plain||(my.solo?heard(n)||low:!m.off),read=el('button',{className:'read num',textContent:reads(m),ariaLabel:`Put ${n} back`,onclick:()=>{plain=false;m[mode]=pan?home(n):0;mixed()}});
    const name=el('button',{className:'name',onclick:()=>tapName(n)},el('i'),el('span',{},el('b',{textContent:partLabel(n)}),...(usedTake(n)?[el('small',{textContent:'take '+usedTake(n).n})]:[]))); press(name,on);
    const slide=el('input',{type:'range',min:pan?-100:-40,max:pan?100:6,step:1,ariaLabel:n+(pan?' pan':' volume')}); slide.value=m[mode]; slide.home=pan?home(n):0; slide.oninput=()=>{plain=false;press($('original'),false);m[mode]=+slide.value;read.textContent=reads(m);mixed(false)};
    const by=d=>el('button',{className:'step',textContent:d<0?'−':'+',ariaLabel:n+(d<0?' 1 dB quieter':' 1 dB louder'),onclick:()=>{slide.value=+slide.value+d;slide.oninput()}});
    const solo=soloButton(n);
    const d=el('div',{className:'part'+(on?low?' low':'':' off')+(when?' when':pan?'':' steps')},name,...(when?strip(n):[pan?el('div',{className:'lr'},'L',slide,'R'):el('div',{className:'stepper'},by(-1),slide,by(1)),read]),solo); d.style.setProperty('--c',hue(n)); return d}),...(mode==='vol'?[masterRow()]:[]),...undoRow());
  if(when){document.querySelectorAll('.strip canvas').forEach((c,i)=>drawStrip(c,parts[i]));heads()}
}
/* When each part plays. 'loud' is its loudness ten times a second, in dB. 'comes' is where it's heard: [start, end] in seconds.
   A part counts as heard within 30 dB of its own loud moments, unless it's so faint beside the whole song that it's only a trace of the others.
   Gaps under two seconds don't count as stopping, and blips under half a second don't count as starting. */
let lives=[];
function whenAll(ps){
  if(!ps.length) return [];
  const step=RATE/10,n=ps[0].channels[0].length,K=Math.ceil(n/step),all=new Float32Array(K);
  const out=ps.map(p=>{const [l,r]=p.channels,e=new Float32Array(K);for(let k=0;k<K;k++){let s=0,c=0;for(let i=k*step,z=Math.min(n,i+step);i<z;i+=8){s+=l[i]*l[i]+r[i]*r[i];c+=2}e[k]=s/c/1073741824;all[k]+=e[k]}return e});
  const top=a=>{const s=Float32Array.from(a).sort();return 10*Math.log10(s[Math.floor(s.length*.95)]+1e-10)},whole=top(all);
  const list=out.map(e=>{const loud=e.map(v=>10*Math.log10(v+1e-10)),own=top(e);return {loud,own,comes:heardTimes(loud,Math.max(own-30,whole-34))}}); list.whole=whole; return list;
}
function heardTimes(loud,mark){
  const comes=[]; for(let k=0;k<loud.length;k++) if(loud[k]>mark){const l=comes[comes.length-1];if(l&&k-l[1]<20)l[1]=k+1;else comes.push([k,k+1])}
  return comes.filter(c=>c[1]-c[0]>=5).map(c=>[c[0]/10,c[1]/10]);
}
function strip(n){
  const c=el('canvas'),s=el('div',{className:'strip',onclick:e=>{if(busy)return;const r=s.getBoundingClientRect();land(Math.max(0,Math.min(length-.05,(e.clientX-r.left)/r.width*length)))}},c,el('i'));
  const next=el('button',{className:'next',ariaLabel:'Go to the next time '+n+' comes in',onclick:()=>nextTime(n),disabled:!lives[parts.indexOf(n)]?.comes.length}); next.innerHTML='<svg width="26" height="26" viewBox="0 0 30 30" aria-hidden="true"><path d="M23 7v16M7 7l10 8-10 8z"/></svg>';
  return [s,next];
}
function drawStrip(c,n){
  const L=lives[parts.indexOf(n)],w=c.clientWidth,h=c.clientHeight,r=devicePixelRatio||1; if(!L||!w) return; c.width=w*r;c.height=h*r;
  const g=c.getContext('2d');g.scale(r,r);const N=Math.floor(w/3),K=L.loud.length,mark=hue(n);
  for(let i=0;i<N;i++){let m=0,q=0;for(let k=Math.floor(i/N*K),z=Math.max(k+1,(i+1)/N*K);k<z&&k<K;k++){m+=10**(L.loud[k]/10);q++}m=10*Math.log10(m/q+1e-10);const a=i/N*length,b=(i+1)/N*length,on=L.comes.some(x=>x[0]<b&&x[1]>a),y=Math.max(2,Math.min(1,(m-L.own+24)/26)*(h-6));g.fillStyle=on?mark:'#4a505b';g.fillRect(i*3,(h-(on?y:2))/2,2,on?y:2)}
}
function heads(){if(mode!=='when'||!onView('parts')||!length)return;const at=(shown()/length*100).toFixed(2)+'%';document.querySelectorAll('.strip').forEach(s=>s.style.setProperty('--at',at))}
/* Lands just before the part comes in, so its first note isn't cut. After the last time, back to the first. */
function nextTime(n){if(busy)return;const c=lives[parts.indexOf(n)]?.comes;if(!c?.length)return;const x=c.find(x=>x[0]-.4>follow()+.3)||c[0];land(Math.max(0,x[0]-.4));heads()}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;drawParts()});
document.querySelectorAll('[data-behind]').forEach(b=>b.onclick=()=>setRest(b.dataset.behind));
function setRest(v){plain=false;rest=v;behind=levels[rest]||0;localStorage.setItem('behind',rest);mixed()}
function drawLevel(){for(const k in levels){$('set'+k).value=levels[k];$('is'+k).textContent=sign(levels[k])+' dB'}}
for(const k in levels)$('set'+k).oninput=()=>{levels[k]=+$('set'+k).value;localStorage.setItem('level-'+k,levels[k]);behind=levels[rest]||0;drawLevel();if(song&&!$('player').hidden)mixed(false)};
$('original').onclick=()=>{plain=!plain;mixNow();drawParts()};
$('allback').onclick=()=>{plain=false;my.mix={};my.solo=null;my.also=[];mixed()};

/* ---- speed and key ---- */
const keyName=(k,minor)=>Number.isNaN(k)?'Key':KEYS[((k%12)+12)%12]+(minor?'m':'');
function setSpeed(n,exact){n=exact?Math.round(n*100)/100:Math.round(n);settings.speed=my.speed=Math.max(40,Math.min(200,n));change();keep();drawSpeed()}
function setKey(n){settings.semis=my.semis=n;change();keep();drawSpeed()}
function drawSpeed(){
  const s=settings.speed,k=my.key??song.key,now=Math.round(bpm()*s/100);
  $('speedText').textContent=Math.round(s)+'%'; $('speedBig').textContent=percent(s); $('bpmText').textContent=now+' bpm'; if(document.activeElement!==$('bpm'))$('bpm').value=now; $('speed').value=s;
  $('keyText').textContent=keyName(k+settings.semis,song.minor); $('semiText').textContent=settings.semis?sign(settings.semis):song.own?'as sung':'original'; $('keyNote').textContent=Number.isNaN(k)?'':'The song is in '+keyName(k,song.minor); $('climb').checked=my.climb; $('songkey').value=k;
  Tempo.draw(); if($('sheet').hidden) return;
  $('quick').replaceChildren(...[50,70,85,100,125,150,175,200].map(n=>{const b=el('button',{className:'btn',textContent:n+'%',onclick:()=>setSpeed(n)});press(b,n===s);return b}));
  $('keys').replaceChildren(...[-5,-4,-3,-2,-1,0,1,2,3,4,5,6].map(n=>{const b=el('button',{onclick:()=>setKey(n)},Number.isNaN(k)?sign(n):keyName(k+n),el('small',{textContent:Number.isNaN(k)?n?'':'as sung':n?sign(n):'song'}));press(b,n===settings.semis);return b}));
}
$('speed').oninput=()=>setSpeed(+$('speed').value);
$('bpm').onchange=()=>{const v=+$('bpm').value;if(v>0)setSpeed(v/bpm()*100,true);$('bpm').blur();drawSpeed()};
$('climb').onchange=()=>{my.climb=$('climb').checked;keep()};
$('half').onclick=()=>{my.bpm=bpm()/2;keep();drawSpeed()}; $('twice').onclick=()=>{my.bpm=bpm()*2;keep();drawSpeed()};
$('songkey').append(...KEYS.map((k,i)=>el('option',{value:i,textContent:k}))); $('songkey').onchange=()=>{my.key=+$('songkey').value;keep();drawSpeed()};

/* Two quick taps on a slider put it back to where it starts. The phone moves the slider to the tap first, so wait for that to finish. */
$('speed').home=100; for(const k in LEVELS)$('set'+k).home=LEVELS[k];
let tapped={t:0};
addEventListener('pointerdown',e=>{const s=e.target;if(s.home===undefined)return;const twice=tapped.s===s&&e.timeStamp-tapped.t<400&&Math.hypot(e.clientX-tapped.x,e.clientY-tapped.y)<30;tapped=twice?{t:0}:{s,t:e.timeStamp,x:e.clientX,y:e.clientY};
  if(twice){const end=()=>{removeEventListener('pointerup',end);removeEventListener('pointercancel',end);setTimeout(()=>{s.value=s.home;if(heldLast.s===s)heldLast.to=s.value;s.oninput();s.blur()},60)};addEventListener('pointerup',end);addEventListener('pointercancel',end)}},true);

/* With a finger, every slider with a home is taken hold of anywhere along it: a sideways drag moves it from where it is, without jumping to the finger. Up or down scrolls the page, as anywhere else.
   A single tap does nothing, so brushing one while scrolling can't change a level. A mouse, the keys and VoiceOver work the browser's own slider, as before.
   The browser would still move it by itself if you happen to hit the knob, and after a tap: 'held' stops that. {s, id, x, y, from: its value, to: where it is now, way: '' until it's clear, 'along' or 'no'} */
let held=null, heldLast={t:0};
addEventListener('pointerdown',e=>{const s=e.target;if(e.pointerType!=='touch'||!e.isPrimary||s.type!=='range'||s.home===undefined||s.disabled)return;held={s,id:e.pointerId,x:e.clientX,y:e.clientY,from:+s.value,to:s.value,way:''}},true);
addEventListener('pointermove',e=>{
  const h=held; if(!h||e.pointerId!==h.id||h.way==='no') return; const dx=e.clientX-h.x, dy=e.clientY-h.y;
  if(!h.way){if(Math.hypot(dx,dy)<6)return;h.way=Math.abs(dx)>Math.abs(dy)?'along':'no';if(h.way==='no')return;h.x=e.clientX}
  const s=h.s, lo=+s.min||0, hi=s.max===''?100:+s.max; s.value=Math.max(lo,Math.min(hi,h.from+(e.clientX-h.x)*(hi-lo)/Math.max(60,s.clientWidth-28))); if(s.value===h.to) return; h.to=s.value; s.dispatchEvent(new Event('input',{bubbles:true})); // 28: about the knob's own width, which the ends of the track leave out
},true);
const letSlide=e=>{const h=held;if(!h||e.pointerId!==h.id)return;held=null;heldLast={s:h.s,to:h.to,t:performance.now()};if(h.way==='along'){h.s.dispatchEvent(new Event('change',{bubbles:true}));tapped={t:0}}};
addEventListener('pointerup',letSlide,true); addEventListener('pointercancel',letSlide,true);
for(const n of ['input','change']) addEventListener(n,e=>{const h=held?.s===e.target?held:heldLast.s===e.target&&performance.now()-heldLast.t<700?heldLast:null;if(!h||!e.isTrusted)return;e.stopImmediatePropagation();if(e.target.value!==h.to)e.target.value=h.to},true);

/* ---- drawing it all ---- */
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{if(live)return;if(tab===b.dataset.tab&&tab==='parts')Pads.home();leaveTake();tab=b.dataset.tab;draw()});
function draw(){
  if(!song) return; $('title').textContent=song.title;
  for(const t of ['song','parts','lyrics','record']) $('tab-'+t).hidden=!onView(t); $('player').dataset.at=tab; $('player').classList.toggle('mixing',tab==='parts'&&Pads.on()); $('deck').hidden=tab==='record'; drawRecord(); document.querySelectorAll('[data-tab]').forEach(b=>press(b,b.dataset.tab===tab||wide.matches&&tab==='song'&&b.dataset.tab==='lyrics'));
  $('play').setAttribute('aria-label',wanted?'Starting when the song has opened. Tap to cancel':playing?'Pause':'Play'); $('playshape').setAttribute('d',playing||wanted?'M8 5h6v24H8zM20 5h6v24h-6z':'M10 4.500v25L30 17z'); $('play').classList.toggle('soon',busy&&wanted);
  tonePlay(); drawLoops(); drawParts(); Ducks.draw(); drawWords(); drawSpeed(); tick();
}
for(const m of [wide,lying])m.addEventListener('change',()=>{Page.frame();if(song&&!$('player').hidden)draw()});
addEventListener('resize',()=>{if(song&&!$('player').hidden&&!live){if(tab==='parts')drawParts();pictures();if(onView('lyrics'))follow1(true)}}); // turned on its side, or back

/* ---- keys ----
   Never while you're typing, with a sheet open or while recording. After a click, keys belong to the player; after Tab, Space and the arrows work the button or slider you're on. */
let tabbing=false, lost=null; // lost: a loop you turned off with L, to turn back on
addEventListener('pointerdown',()=>{tabbing=false},true);
const secKey=d=>{const on=picked(),i=here(),n=on>=0?Math.max(0,on+d):d>0?i+1:follow()-secs()[i].a<1.5?Math.max(0,i-1):i;if(n>=secs().length)return;if(on>=0)loopSection(n);else{entered=n;land(secs()[n].a)}document.querySelectorAll('.sec')[n]?.scrollIntoView({block:'nearest'})};
function loopKey(){
  const l=settings.loop; if(l){lost=list==='sections'&&picked()>=0?null:[...l];$('loopoff').onclick();return}
  if(lost&&pos>=lost[0]-1&&pos<=lost[1]+1){from=null;setLoop(...lost);draw();return} from=null; const i=here(),at=follow(); settings.loop=[secs()[i].a,ends(i)]; change({active:playing,input:pos=hold(at)}); draw(); // stays where it is, unlike the Loop button
}
const KEYED={ArrowLeft:e=>walk(-1,e),ArrowRight:e=>walk(1,e),ArrowUp:()=>secKey(-1),ArrowDown:()=>secKey(1),l:loopKey,s:()=>{if(!onView('song'))return;if(list!=='sections'){list='sections';from=null;draw()}follow();splitHere()},'+':()=>zoom(1.4),'=':()=>zoom(1.4),',':()=>nudgeLine(-.1),'.':()=>nudgeLine(.1),'-':()=>zoom(1/1.4),'[':()=>setSpeed(Math.ceil(settings.speed/5-1)*5),']':()=>setSpeed(Math.floor(settings.speed/5+1)*5),_:()=>zoom(1/1.4)};
const walk=(d,e)=>{jump(hold(follow()+d*60/bpm()*(e.shiftKey?1:4)));my.pos=pos;keep();tick()};
addEventListener('keydown',e=>{
  if(e.key==='Tab')tabbing=true; if($('player').hidden||e.isComposing)return; const t=e.target, sheet=document.querySelector('#sheet:not([hidden]),.over:not([hidden])'), at=t.closest?.('button,summary,input,select,textarea');
  const typing=at?.matches('select,textarea')||at?.matches('input')&&!['range','checkbox'].includes(at.type);
  if(e.key==='Escape'&&sheet){sheet.querySelector('.shade,#shade').click();return}
  if(typing||!$('wordsheet').hidden||at&&(tabbing||sheet||tab==='record'))return;
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)$('play').onclick();return}
  if(sheet||busy||live||tab==='record'||!length||hand!==null||e.altKey)return;
  if(e.metaKey||e.ctrlKey){if(e.key.toLowerCase()==='z'&&!e.shiftKey&&tapping===null&&past.length){e.preventDefault();undo()}return}
  if(tapping!==null){if(e.key==='Enter'&&!e.repeat){e.preventDefault();$('tapnow').onclick()}return}
  const f=KEYED[e.key.length>1?e.key:e.key.toLowerCase()]; if(!f||e.repeat&&(e.key==='l'||e.key==='s'))return; e.preventDefault(); f(e);
});
