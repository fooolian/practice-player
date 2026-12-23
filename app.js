'use strict';
const VERSION='1', $=id=>document.getElementById(id);
const mmss=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'), sign=n=>n>0?'+'+n:n<0?'−'+-n:'0';
const KEYS=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const HUES={Drums:'#e8b25c',Bass:'#6f9be8',Guitar:'#e08a62',Piano:'#b9c7f2',Voice:'#4fc3a1'};
const el=(tag,o={},...kids)=>{const e=Object.assign(document.createElement(tag),o);e.append(...kids);return e};
const press=(b,on)=>b.setAttribute('aria-pressed',String(!!on));
let song=null, my=null, peaks=[], tab='song', mode='vol', from=null, dragging=false, busy=false, editing=false;
// my: what you've set for this song. {speed,semis,pos,snap,climb,loops:[{name,a,b}],mix:{Drums:{vol,pan,off}},solo,bpm,key}
log(`--- opened, ${navigator.standalone||matchMedia('(display-mode: standalone)').matches?'from the Home Screen':'in a browser'}, ${navigator.onLine?'online':'no signal'}, v${VERSION}`);

/* ---- songs ---- */
async function drawSongs(){
  const all=(await allSongs().catch(e=>{log('store: '+e.message);return []})).sort((a,b)=>a.title.localeCompare(b.title)), q=$('find').value.trim().toLowerCase();
  const rows=[...all,EXAMPLE].filter(s=>!q||(s.title+' '+(s.artist||'')).toLowerCase().includes(q));
  $('list').replaceChildren(...rows.map(s=>{
    const m=s.my||{}, n=m.loops?.length, open=el('button',{onclick:()=>openSong(s)},el('b',{textContent:s.title}),
      el('span',{className:'soft',textContent:[s.artist,keyName(m.key??s.key,s.minor),Math.round(m.bpm??s.bpm)+' bpm',n?n+(n>1?' loops':' loop'):''].filter(Boolean).join(' · ')}));
    const row=el('div',{className:'row'},open);
    if(editing&&s!==EXAMPLE) row.append(el('button',{className:'out',textContent:'Remove',onclick:async()=>{if(confirm(`Remove “${s.title}” from this phone? Its loops go too. The Mini keeps the song.`)){await removeSong(s.id);drawSongs()}}}));
    return row}));
  $('edit').hidden=!all.length; $('edit').textContent=editing?'Done':'Edit';
  if(!rows.length) $('list').append(el('p',{className:'soft',textContent:'No song of that name.'}));
}
$('find').oninput=drawSongs; $('edit').onclick=()=>{editing=!editing;drawSongs()};
$('add').onchange=async e=>{
  const files=[...e.target.files]; let ok=0,bad=''; if(!files.length) return;
  for(const [i,f] of files.entries()){$('note').textContent=`Adding ${i+1} of ${files.length}…`;
    try{await addFile(f);ok++}catch(x){bad=`Couldn’t add ${f.name}: ${x.name==='QuotaExceededError'?'the phone is out of room':x.message}.`;log('add failed: '+x.message)}}
  e.target.value=''; $('note').textContent=bad||(ok>1?ok+' songs added.':'Song added.'); drawSongs();
};
$('report').onclick=async()=>{
  const est=await navigator.storage?.estimate?.().catch(()=>null), kept=await navigator.storage?.persisted?.().catch(()=>null);
  const t=['Practice player report, v'+VERSION,navigator.userAgent,est?`Storage: ${Math.round(est.usage/1e6)} MB used of ${Math.round(est.quota/1e6)} MB, ${kept?'kept':'may be cleared'}`:'','',...mem].join('\n');
  try{await navigator.clipboard.writeText(t);$('note').textContent='Copied. Paste it into the practice app’s Code session.'}catch(e){$('note').textContent='Couldn’t copy. Try once more.'}
};

/* ---- opening one ---- */
const say=s=>{$('msg').textContent=s;$('msg').hidden=!s};
let turn=0;
async function openSong(s,at,andPlay){
  const mine=++turn; busy=true; const old=stopSound(); const c=startSound(); // both inside the tap
  song=s; my=Object.assign({speed:100,semis:0,pos:0,snap:true,climb:false,loops:[],mix:{},solo:null},s.my); my.loops=my.loops||[]; from=null;
  settings.speed=my.speed; settings.semis=my.semis; settings.loop=null; pos=at??my.pos??0; length=s.seconds; peaks=[]; lanes=[];
  $('songs').hidden=true; $('player').hidden=false; say('Opening…'); parts=[]; draw();
  try{
    await old; if(s===EXAMPLE) await new Promise(r=>setTimeout(r,30));
    const got=s===EXAMPLE?exampleSong():await decodeSong(s.id,p=>{if(mine===turn)say(`Opening… ${Math.round(p*100)}%`)});
    if(mine!==turn||c!==ctx) return; peaks=got.peaks; parts=got.parts.map(p=>p.name);
    if(!await loadParts(got)||mine!==turn) return; busy=false; mixNow(); say(''); media();
    if(at!==undefined&&keepLoop){settings.loop=keepLoop;keepLoop=null} if(andPlay) await go(true);
  }catch(e){if(mine!==turn)return;busy=false;log('opening failed: '+e.message);say('Couldn’t open this song: '+e.message+'.')}
  draw();
}
let parts=[], keepLoop=null, saving=0;
function keep(){if(!song||song===EXAMPLE)return;clearTimeout(saving);const s=song;s.my=my;saving=setTimeout(()=>saveSong(s).catch(e=>log('not saved: '+e.message)),400)}
$('back').onclick=async()=>{my.pos=pos;keep();turn++;from=null;$('player').hidden=true;$('songs').hidden=false;busy=false;stopSound();drawSongs()};

/* ---- playing ---- */
let going=false, restarts=0;
async function go(on=!playing){
  if(busy||going||!song) return; going=true;
  try{
    if(on){if(!node||!ctx||ctx.state==='closed'){going=false;return openSong(song,pos,true)} if(!await play()) say('The sound didn’t start. Tap Play once more.');else{say('')}}
    else{await pause();my.pos=pos;keep()}
  }finally{going=false}
  try{navigator.mediaSession.playbackState=playing?'playing':'paused'}catch(e){} draw();
}
$('play').onclick=()=>{restarts=0;go()};
$('earlier').onclick=()=>{let p=pos-60/bpm()*4;const l=settings.loop;if(l&&p<l[0])p=l[0];jump(p);tick()};
$('again').onclick=()=>{jump(settings.loop?settings.loop[0]:0);tick()};
function media(){try{const m=navigator.mediaSession;m.metadata=new MediaMetadata({title:song.title,artist:song.artist||''});m.setActionHandler('play',()=>go(true));m.setActionHandler('pause',()=>go(false));m.setActionHandler('previoustrack',()=>$('again').onclick())}catch(e){}}
function tick(){
  if($('player').hidden||!song) return; follow();
  if(playing&&rounds&&my.climb&&settings.speed<100){setSpeed(Math.min(100,settings.speed+5));rounds=0}
  if(playing&&!settings.loop&&pos>=length){go(false).then(()=>{pos=0;my.pos=0})}
  if(stalled()&&!busy){log('the sound stalled');if(restarts++<2){keepLoop=settings.loop;openSong(song,pos,true)}else{seen.at=Date.now();say('The phone keeps stopping the sound. Close the player and open it again.')}}
  $('time').textContent=mmss(pos)+' / '+mmss(length); if(!dragging)$('seek').value=length?pos/length*1000:0; wave();
}
setInterval(tick,80);
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(song&&my){my.pos=pos;clearTimeout(saving);song.my=my;if(song!==EXAMPLE&&!$('player').hidden)saveSong(song).catch(()=>{})}checkRun()}else if(playing){log('back; sound '+ctx.state);if(ctx.state!=='running')ctx.resume().catch(()=>{})}});

/* ---- the song tab: waveform and loops ---- */
function wave(){
  const c=$('wave'),w=c.clientWidth,h=c.clientHeight,r=devicePixelRatio||1; if(!w) return; if(c.width!==Math.round(w*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
  const g=c.getContext('2d'),x=t=>t/length*w; g.setTransform(r,0,0,r,0,0); g.clearRect(0,0,w,h);
  const l=settings.loop||(from!==null?[from,Math.max(from,pos)]:null); if(l){g.fillStyle='#2b5a4e';g.fillRect(x(l[0]),0,Math.max(2,x(l[1]-l[0])),h)}
  const n=Math.floor(w/3); for(let i=0;i<n&&peaks.length;i++){let m=0;for(let j=Math.floor(i/n*peaks.length);j<(i+1)/n*peaks.length;j++)m=Math.max(m,peaks[j]);const y=Math.max(2,m*(h-16));g.fillStyle=i*3<x(pos)?'#4fc3a1':'#6b727d';g.fillRect(i*3,(h-y)/2,2,y)}
  g.fillStyle='#fff'; g.fillRect(Math.min(w-2,x(pos)),0,2,h);
}
$('seek').oninput=()=>{dragging=true;pos=$('seek').value/1000*length;$('time').textContent=mmss(pos)+' / '+mmss(length);if(!playing)wave()};
$('seek').onchange=()=>{dragging=false;const p=$('seek').value/1000*length,l=settings.loop;if(l&&(p<l[0]||p>=l[1])){settings.loop=null}jump(p);draw()};
const bpm=()=>my?.bpm??song?.bpm??100;
/* Loop ends snap to the beat unless you turn that off. The Mini's beats may be uneven, so use its list where there is one. */
function near(t){const b=song.beats;if(!my.snap)return t;if(!b?.length){const q=60/song.bpm;return Math.round(t/q)*q}return b.reduce((a,x)=>Math.abs(x-t)<Math.abs(a-t)?x:a,b[0])}
function step(t,d){const b=song.beats;if(!my.snap)return t+d*.05;if(!b?.length)return near(t+d*60/song.bpm);const n=d>0?b.find(x=>x>t+.02):b.findLast(x=>x<t-.02);return n??t}
function setLoop(a,b){a=Math.max(0,a);b=Math.min(length,b);if(b-a<.15)return false;settings.loop=[a,b];change(pos>=b||pos<a?{active:playing,input:pos=a}:{active:playing});return true}
$('loopset').onclick=()=>{
  const l=settings.loop;
  if(l){let i=my.loops.length+1;while(my.loops.some(x=>x.name==='Loop '+i))i++;const name=prompt('Name this loop','Loop '+i);if(name){my.loops.push({name:name.trim().slice(0,40)||'Loop '+i,a:l[0],b:l[1]});my.loops.sort((x,y)=>x.a-y.a);keep()}}
  else if(from===null) from=near(pos);
  else{let to=near(pos);if(to<=from+.02)to=step(from,1);if(setLoop(from,to))from=null}
  draw();
};
$('loopoff').onclick=()=>{settings.loop=null;from=null;change({active:playing,input:pos});draw()};
document.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{
  const l=settings.loop;if(!l)return;const [end,d]=b.dataset.n.split(',').map(Number),was=[...l],n=[...l];n[end]=step(n[end],d);
  if(setLoop(...n)){const s=my.loops.find(x=>x.a===was[0]&&x.b===was[1]);if(s){[s.a,s.b]=settings.loop;keep()}}draw()});
$('snap').onclick=()=>{my.snap=!my.snap;keep();draw()};
function drawLoops(){
  const l=settings.loop;
  $('loopset').textContent=l?'Save this loop':from!==null?'End the loop here':'Start a loop here'; $('loopset').disabled=!!l&&my.loops.some(x=>x.a===l[0]&&x.b===l[1])||busy;
  $('loopoff').disabled=!l&&from===null; $('nudge').hidden=!l; press($('snap'),my.snap); $('snap').textContent=my.snap?'Snaps to the beat':'Not snapping';
  $('loops').replaceChildren(...(my.loops.length?my.loops.map(x=>{const on=l&&x.a===l[0]&&x.b===l[1];
    const b=el('button',{onclick:()=>{from=null;if(on){$('loopoff').onclick();return}pos=x.a;settings.loop=[x.a,x.b];change({active:playing,input:pos});draw()}},el('b',{textContent:x.name}),el('span',{className:'soft num',textContent:mmss(x.a)+'–'+mmss(x.b)})); press(b,on);
    return el('div',{className:'row'+(on?' on':'')},b,el('button',{className:'more',textContent:'×',ariaLabel:'Remove '+x.name,onclick:()=>{if(confirm(`Remove the loop “${x.name}”?`)){my.loops=my.loops.filter(y=>y!==x);keep();draw()}}}))}):
    [el('p',{className:'soft',textContent:'None yet. Set a loop above, then save it with a name.'})]));
}

/* ---- the parts tab ---- */
const mix=n=>my.mix[n]??={vol:0,pan:0,off:false};
let plain=false; // true while hearing the original
function mixNow(){lanes.forEach(({g,pan},i)=>{const m=mix(parts[i]),on=plain||(my.solo?my.solo===parts[i]:!m.off),v=plain?1:m.vol<=-40?0:10**(m.vol/20);g.gain.setTargetAtTime(on?v:0,ctx.currentTime,.015);pan.pan.setTargetAtTime(plain?0:m.pan/100,ctx.currentTime,.015)})}
function mixed(redraw=true){mixNow();keep();if(redraw)drawParts()}
function drawParts(){
  document.querySelectorAll('[data-mode]').forEach(b=>press(b,b.dataset.mode===mode)); press($('original'),plain);
  const pan=mode==='pan', reads=m=>pan?(m.pan?(m.pan<0?'L ':'R ')+Math.abs(m.pan):'Mid'):m.vol<=-40?'Off':sign(m.vol)+' dB';
  $('parts').replaceChildren(...parts.map(n=>{
    const m=mix(n),on=plain||(my.solo?my.solo===n:!m.off),read=el('button',{className:'read num',textContent:reads(m),ariaLabel:`Put ${n} back to the middle`,onclick:()=>{plain=false;m[mode]=0;mixed()}});
    const name=el('button',{className:'name',onclick:()=>{plain=false;if(my.solo){my.solo=null;m.off=false}else m.off=!m.off;mixed()}},el('i'),n); press(name,on);
    const slide=el('input',{type:'range',min:pan?-100:-40,max:pan?100:6,step:pan?5:1,ariaLabel:n+(pan?' left and right':' volume')}); slide.value=m[mode]; slide.oninput=()=>{plain=false;press($('original'),false);m[mode]=+slide.value;read.textContent=reads(m);mixed(false)};
    const solo=el('button',{className:'solo',textContent:'Solo',onclick:()=>{plain=false;my.solo=my.solo===n?null:n;mixed()}}); press(solo,my.solo===n);
    const d=el('div',{className:'part'+(on?'':' off')},name,slide,read,solo); d.style.setProperty('--c',HUES[n]||'#a9afb9'); return d}));
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;drawParts()});
$('original').onclick=()=>{plain=!plain;mixNow();drawParts()};
$('allback').onclick=()=>{plain=false;my.mix={};my.solo=null;mixed()};

/* ---- speed and key ---- */
const keyName=(k,minor)=>KEYS[((k%12)+12)%12]+(minor?'m':'');
function setSpeed(n){settings.speed=my.speed=Math.max(40,Math.min(150,Math.round(n)));change();keep();drawSpeed()}
function setKey(n){settings.semis=my.semis=n;change();keep();drawSpeed()}
function drawSpeed(){
  const s=settings.speed,k=my.key??song.key,now=Math.round(bpm()*s/100);
  $('speedText').textContent=$('speedBig').textContent=s+'%'; $('bpmText').textContent=now+' bpm'; if(document.activeElement!==$('bpm'))$('bpm').value=now; $('speed').value=s;
  $('keyText').textContent=keyName(k+settings.semis,song.minor); $('semiText').textContent=settings.semis?sign(settings.semis):'original'; $('keyNote').textContent='The song is in '+keyName(k,song.minor); $('climb').checked=my.climb; $('songkey').value=k;
  if($('sheet').hidden) return;
  $('quick').replaceChildren(...[50,70,85,100].map(n=>{const b=el('button',{className:'btn',textContent:n+'%',onclick:()=>setSpeed(n)});press(b,n===s);return b}));
  $('keys').replaceChildren(...[-5,-4,-3,-2,-1,0,1,2,3,4,5,6].map(n=>{const b=el('button',{onclick:()=>setKey(n)},keyName(k+n),el('small',{textContent:n?sign(n):'song'}));press(b,n===settings.semis);return b}));
}
document.querySelectorAll('.opens').forEach(b=>b.onclick=()=>{$('sheet').hidden=false;drawSpeed();$('done').focus({preventScroll:true})});
$('done').onclick=$('shade').onclick=()=>{$('bpm').blur();$('sheet').hidden=true;drawSpeed()};
$('speed').oninput=()=>setSpeed(+$('speed').value);
$('bpm').onchange=()=>{const v=+$('bpm').value;if(v>0)setSpeed(v/bpm()*100);$('bpm').blur();drawSpeed()};
$('climb').onchange=()=>{my.climb=$('climb').checked;keep()};
$('half').onclick=()=>{my.bpm=bpm()/2;keep();drawSpeed()}; $('twice').onclick=()=>{my.bpm=bpm()*2;keep();drawSpeed()};
$('songkey').append(...KEYS.map((k,i)=>el('option',{value:i,textContent:k}))); $('songkey').onchange=()=>{my.key=+$('songkey').value;keep();drawSpeed()};

/* ---- drawing it all ---- */
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;draw()});
function draw(){
  if(!song) return; $('title').textContent=song.title;
  for(const t of ['song','parts']) $('tab-'+t).hidden=t!==tab; document.querySelectorAll('[data-tab]').forEach(b=>press(b,b.dataset.tab===tab));
  $('play').setAttribute('aria-label',playing?'Pause':'Play'); $('playshape').setAttribute('d',playing?'M8 5h6v24H8zM20 5h6v24h-6z':'M10 4.500v25L30 17z'); $('play').disabled=busy;
  drawLoops(); drawParts(); drawSpeed(); tick();
}
addEventListener('keydown',e=>{if(e.code==='Space'&&!e.target.matches('input,select,button,summary')&&!$('player').hidden){e.preventDefault();$('play').onclick()}});
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>log('kept on the phone')).catch(e=>log('keeping offline failed: '+e.message));
drawSongs();
