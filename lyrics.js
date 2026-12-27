/* ---- lyrics ----
   song.lyrics is what the Mini found; my.lyrics is your own copy, made at the first change, and always wins (as with sections).
   Each line is {a: start in seconds, or null when nobody has timed it yet, text}. A line runs until the next one starts.
   Words come with the song or are pasted in here. Timing: from the Mini, from pasted [mm:ss.xx] times, or by tapping along.
   A line from the Mini may also have w: [[which word, seconds after the line's start]], for the words it's sure of (see 'single words' below).
   A line of your own may have sung: [[which word, seconds into the song]]: the Mini listened again after you corrected the words, and sent these back. */
const words=()=>my?.lyrics||song?.lyrics||[], myWords=()=>my.lyrics??=words().map(({a,text})=>({a,text}));
const lineAt=t=>{const w=words();let k=-1;for(let i=0;i<w.length;i++)if(w[i].a!==null&&w[i].a<=t+.03)k=i;return k};
const lineEnd=i=>{const w=words();for(let k=i+1;k<w.length;k++)if(w[k].a!==null)return w[k].a;return length};
/* Where you are, for lighting lines and words: 'ahead' seconds in front of the sound (behind it, if less than 0), as you hear it, so it feels the same at any speed.
   Set under the three dots, kept on this device, the same for every song. Only the lighting uses it: no line or word time changes. Paused, or while sliding, it's exactly where you are.
   After a jump, lighting late never shows what came before the spot you jumped to. In a loop, what comes after the loop never lights: going round, its start lights instead. */
let ahead=.2, began=0, lastSung={p:0,at:0}; {const v=parseFloat(localStorage.getItem('words-ahead')); if(Math.abs(v)<=.5) ahead=v}
function singing(){
  const p=shown(), l=settings.loop, inside=l&&p<l[1], at=performance.now(), still=!playing||hand!==null;
  if(still||Math.abs(p-lastSung.p-(at-lastSung.at)*settings.speed/1e5)>.15) began=p; lastSung={p,at};
  const t=still?p:Math.max(began,p+(ahead+.03)*settings.speed/100-.03); // .03: what lineAt and lightWord add, for the time drawing takes
  if(!inside||t<l[1]-.03) return t;
  return still||ahead<=0?Math.min(t,l[1]-.04):l[0]+Math.max(0,t-l[1])%(l[1]-l[0]);
}
let tapping=null, tappedNow=[], wasLine=-2, letGo=0, byMouse=false, oneClick=0; // tapping: the next line to time, while tapping along. tappedNow: the ones you've timed this time. letGo: when you last scrolled by hand
/* Text in, lines out. Understands "[00:12.50] words" too. A line you didn't change keeps its time. */
function readWords(text,old){
  const out=[]; for(const raw of text.replace(/\r/g,'').split('\n')){
    const times=[...raw.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)].map(m=>+m[1]*60+ +m[2].replace(':','.')), t=raw.replace(/\[[^\]]*\d:\d[^\]]*\]|<\d+:[\d.]+>/g,'').trim();
    if(/^\[[a-z]+:.*\]$/i.test(raw.trim())||!t) continue; if(times.length) for(const a of times) out.push({a,text:t}); else out.push({a:null,text:t})}
  if(out.some(l=>l.a!==null)) return out.sort((x,y)=>(x.a??1e9)-(y.a??1e9));
  const n=old.length,m=out.length,L=Array.from({length:n+1},()=>new Uint16Array(m+1)), same=(x,y)=>x.toLowerCase()===y.toLowerCase();
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=same(old[i].text,out[j].text)?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
  let i=0,j=0,gap=[]; const pairs=[]; while(i<n||j<m){if(i<n&&j<m&&same(old[i].text,out[j].text)){pairs.push([i++,j++])}else if(j>=m||i<n&&L[i+1][j]>=L[i][j+1])i++;else j++}
  for(const [p,q] of pairs) out[q].a=old[p].a;
  pairs.push([n,m]); let p0=-1,q0=-1; for(const [p,q] of pairs){if(p-p0===q-q0)for(let k=1;k<q-q0;k++)out[q0+k].a=old[p0+k].a;p0=p;q0=q} // as many lines as before between two unchanged ones: they were only reworded
  return out;
}
/* A tap goes to a line's start, out of the loop if it isn't in there. */
const toLine=a=>{letGo=0;const p=settings.loop;if(p&&(a<p[0]||a>=p[1]))settings.loop=null;land(a);follow1(true)};
/* A double-click edits the line (write.js) and must not move the music, so with a mouse one click waits a moment to see if there's another. */
function pickLine(e,i){
  if(tapping!==null||busy) return; const a=words()[i]?.a, s=song, go1=()=>{if(a!==null&&a!==undefined&&song===s&&tapping===null&&!Writing.on())toLine(a)}; clearTimeout(oneClick);
  if(!e.detail||!byMouse) go1(); else if(e.detail===1) oneClick=setTimeout(go1,220); else {const b=$('wordlist').children[i];Writing.start(i,b.offsetTop-$('wordlist').scrollTop)}
}
function drawWords(){
  if(!onView('lyrics')) tapping=null; $('addhere').hidden=$('editline').hidden=true;
  if(Writing.on()){$('fixwords').textContent='Done';$('fixwords').disabled=$('fixwords').hidden=false;$('lateearly').hidden=$('tapbar').hidden=true;Writing.draw();return} $('wordbar').hidden=$('wordfind').hidden=true;
  const w=words(), any=w.some(l=>l.a!==null), left=w.filter(l=>l.a===null).length; wasLine=-2;
  pieces=[]; $('wordlist').replaceChildren(...w.map((l,i)=>el('button',{className:'line1'+(l.a===null?' untimed':''),textContent:l.text,onclick:e=>pickLine(e,i)})));
  $('nowords').hidden=!!w.length; $('fixwords').textContent=w.length?'Edit words':'Add words'; $('fixwords').disabled=song===EXAMPLE&&!w.length;
  $('tapalong').hidden=!w.length||tapping!==null; $('tapalong').textContent=any&&!left?'Retime':left&&any?`Time ${left} more`:'Time words'; $('loopline').hidden=!any||tapping!==null; $('fixwords').hidden=tapping!==null; $('addhere').hidden=!w.length||tapping!==null; $('editline').hidden=false;
  $('tapbar').hidden=tapping===null; $('lateearly').hidden=!any||tapping!==null; follow1(true);
}
/* Marks the line being sung and keeps it in view, unless you've just scrolled somewhere yourself. */
function follow1(force){
  if(!onView('lyrics')||!song) return; const w=words(), k=tapping!==null?tapping:lineAt(singing()), box=$('wordlist'), s=secs().length>1||song.sections?.length?called(here()):''; if($('wordsec').textContent!==s)$('wordsec').textContent=s; if(Writing.on()){Writing.mark();return}
  if(k===wasLine&&!force){lightWord();return} if(pieces.length)box.children[wasLine]?.replaceChildren(pieces.map(g=>g.text).join('')); pieces=[]; wasLine=k;
  [...box.children].forEach((b,i)=>{b.classList.toggle('now',i===k);b.classList.toggle('past',i<k);b.ariaCurrent=i===k?'true':null;b.classList.remove('byword')});
  if(tapping===null&&k>=0) splitLine(box.children[k],k);
  const l=settings.loop,on=k>=0&&l&&w[k].a!==null&&Math.abs(l[0]-w[k].a)<.01&&Math.abs(l[1]-lineEnd(k))<.01; press($('loopline'),on); $('loopline').disabled=!on&&k<0; $('editline').disabled=k<0; for(const b of document.querySelectorAll('[data-late]'))b.disabled=k<0;
  if(tapping!==null) $('tapnow').textContent=w[tapping]?'Tap as this line starts':'Done';
  const b=box.children[Math.max(0,k)]; if(b&&(force||Date.now()-letGo>4000)) box.scrollTo({top:b.offsetTop-box.clientHeight*.38+b.clientHeight/2,behavior:force||matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
}
/* ---- single words ----
   Each word lights as it's sung, but only where the Mini is sure when that is (prepare/lyrics/words.py). A word it isn't sure of lights with the one before it, and a line with no word times lights whole.
   Your own copy holds none until the Mini has listened again (sung). Until then, and in a line you've reworded since, they're looked up in the Mini's by what was sung when. So a corrected line keeps the times of the words you left alone,
   and a line whose start you move keeps its words where they are: on hand-timed songs, the other words were nearly always right even where the line's start was out. */
let pieces=[], wordNow=-1; // the line being sung, cut up: [{e: what's on the screen, text, t: when it lights}]
/* Saving the words again keeps what the Mini sent for every line you left alone, and gives it back to one you change and then undo. */
const heardAgain=new Map(), withSung=w=>{const id=l=>song.id+'|'+l.a+'|'+l.text.trim();for(const l of my.lyrics||[])if(l.sung)heardAgain.set(id(l),l.sung);return w.map(l=>{const s=heardAgain.get(id(l));return s?{...l,sung:s}:l})};
const asSung=w=>w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,''), wordsIn=t=>t.split(/\s+/).filter(Boolean);
/* The Mini's words in a row: {is, t: seconds or null, first: it starts a line}. */
const miniSang=()=>(song.lyrics||[]).flatMap(l=>{const at=new Map(l.a===null?[]:[[0,0],...(l.w||[])]);return wordsIn(l.text).map((x,k)=>({is:asSung(x),t:at.has(k)?l.a+at.get(k):null,first:!k}))});
/* When the words of line i light: [[which word, seconds into the song]], without its first word, which is the line's own start. */
function sungAt(i){
  const l=words()[i]; if(l.a===null) return [];
  if(my.lyrics&&Array.isArray(l.sung)){const n=wordsIn(l.text).length,end=lineEnd(i),out=[];let k0=0,t0=l.a+.04;for(const [k,t] of l.sung)if(k>k0&&k<n&&t>t0&&t<end){out.push([k,t]);k0=k;t0=t+.04}if(out.length)return out}
  if(!song.lyrics) return []; if(!my.lyrics) return (l.w||[]).map(([k,t])=>[k,l.a+t]);
  const T=wordsIn(l.text).map(asSung), all=miniSang(), end=lineEnd(i); let from=-1,best=9; // where this line begins in the Mini's words: no further than a second away, or it was listening in the wrong place
  all.forEach((x,j)=>{if(x.t===null)return;const far=Math.abs(x.t-l.a);if(far>1)return;const same=x.is===T[0],rank=(x.first&&same?0:same?2:x.first?4:9)+far;if(rank<best){best=rank;from=j}});
  if(from<0||best>=9) return []; const F=all.slice(from,from+T.length+4),n=T.length,m=F.length,L=Array.from({length:n+1},()=>new Uint8Array(m+1));
  for(let x=n-1;x>=0;x--)for(let y=m-1;y>=0;y--)L[x][y]=T[x]&&T[x]===F[y].is?L[x+1][y+1]+1:Math.max(L[x+1][y],L[x][y+1]);
  const out=[]; let last=l.a+.04; for(let x=0,y=0;x<n&&y<m;){if(T[x]&&T[x]===F[y].is){const t=F[y].t;if(x&&t!==null&&t>last&&t<end){out.push([x,t]);last=t+.04}x++;y++}else if(L[x+1][y]>=L[x][y+1])x++;else y++}
  return out.length>=(n-1)/2?out:[]; // mostly new words: the line lights whole
}
function splitLine(b,i){
  const l=words()[i],at=sungAt(i); if(!at.length) return; const cut=[]; let k=-1; // the spaces stay, so the line looks and wraps as it did
  for(const bit of l.text.match(/\s*\S+\s*/g)||[]){k++;const w=at.find(x=>x[0]===k);if(!k||w)cut.push({text:bit,t:k?w[1]:l.a});else cut[cut.length-1].text+=bit}
  if(cut.length<2) return; for(const g of cut)g.e=el('span',{textContent:g.text}); b.replaceChildren(...cut.map(g=>g.e)); b.classList.add('byword'); pieces=cut; wordNow=-1; lightWord();
}
function lightWord(){
  if(!pieces.length) return; const t=singing()+.03, n=Math.max(0,pieces.findLastIndex(g=>g.t<=t)); if(n===wordNow) return; wordNow=n;
  pieces.forEach((g,i)=>{g.e.className=i<n?'sung':i===n?'on':''});
}
/* Words go by too fast for the ordinary 12 looks a second. */
(function light(){requestAnimationFrame(light);if(!playing||hand!==null||!$('editor').hidden||tapping!==null||document.hidden||!song||Writing.on()||$('player').hidden||!onView('lyrics')||!words().length)return;follow();if(lineAt(singing())!==wasLine)follow1();else lightWord()})();
$('wordlist').addEventListener('pointerdown',e=>{byMouse=e.pointerType==='mouse'},{passive:true});
for(const e of ['touchmove','wheel']) $('wordlist').addEventListener(e,()=>{letGo=Date.now()},{passive:true});
$('loopline').onclick=()=>{const k=lineAt(singing());if($('loopline').ariaPressed==='true'){$('loopoff').onclick()}else if(k>=0){from=null;pos=words()[k].a;settings.loop=[pos,lineEnd(k)];change({active:playing,input:pos});my.pos=pos;keep()}draw()};
document.querySelectorAll('[data-late]').forEach(b=>b.onclick=()=>{const k=lineAt(singing());if(k<0)return;const w=myWords(),lo=k?(w[k-1].a??0)+.1:0,was=[w[k].a,lineEnd(k)],l=settings.loop;w[k].a=Math.max(lo,Math.min(lineEnd(k)-.1,w[k].a+ +b.dataset.late));if(l&&Math.abs(l[0]-was[0])<.01)settings.loop=[w[k].a,l[1]];keep();land(w[k].a);follow1(true)});
/* , and . : the line that's lit starts a little earlier or later, and the music carries on. If the next line has only just lit (0.3 seconds, too soon to have pressed for that one), they mean the line before, the one you were hearing. Moved later than where the music is, it goes out for a moment: for 3 seconds the keys still mean that line.
   One Cmd-Z takes back all the taps on one line. */
let nudged=null, hush=0;
function nudgeLine(d){
  if(!onView('lyrics')||tapping!==null||Writing.on()||song===EXAMPLE) return; const t=singing(); let k=lineAt(t); if(playing&&k>0&&words()[k-1].a!==null&&t-words()[k].a<.3*settings.speed/100&&began<words()[k].a-.25)k--; const now=performance.now(), more=nudged&&nudged.song===song&&now-nudged.at<3000&&(k===nudged.k||k<nudged.k&&!words().slice(k+1,nudged.k).some(l=>l.a!==null))&&words()[nudged.k]?.text===nudged.text;
  if(more)k=nudged.k; if(k<0) return; const l=words()[k], was=l.a, lo=(words().slice(0,k).findLast(x=>x.a!==null)?.a??-.1)+.1, to=+Math.max(lo,Math.min(lineEnd(k)-.1,was+d)).toFixed(3), loop=settings.loop; if(to===was) return;
  if(!more){undoable({k,a:was,text:l.text});nudged={song,k,text:l.text,from:was}} nudged.at=now; myWords()[k].a=to; if(loop&&Math.abs(loop[0]-was)<.01)setLoop(to,loop[1]); keep(); follow1();
  const off=Math.round((to-nudged.from)*100)/100; say(off?`This line: ${Math.abs(off).toFixed(2)} s ${off<0?'earlier':'later'}`:'This line: back where it was'); clearTimeout(hush); hush=setTimeout(()=>say(''),2500);
}
/* When the words light: under the three dots. Earlier is to the left. */
const drawAhead=()=>{const n=Math.round(ahead*100);$('setahead').value=-n;$('isahead').textContent=n?(Math.abs(n)/100).toFixed(2)+' s '+(n>0?'early':'late'):'On time'};
$('setahead').home=-20; $('setahead').oninput=()=>{ahead=-$('setahead').value/100;localStorage.setItem('words-ahead',ahead);drawAhead();if(song&&!$('player').hidden)follow1(true)}; drawAhead();
/* The big box: all the words as one text, for pasting in a whole song. It opens at the line being sung. Correcting them in the panel is write.js. */
let boxHad='';
$('wordall').onclick=()=>{
  const t=$('wordtext'), w=words(), k=Math.max(0,lineAt(singing())), first=w.slice(0,k).map(l=>l.text+'\n').join(''); boxHad=w.map(l=>l.text).join('\n'); $('wordsheet').hidden=false;
  t.value=first; t.style.flex='none'; t.style.height='0'; const y=t.scrollHeight; t.style.flex=t.style.height=''; t.value=boxHad; t.setSelectionRange(first.length,first.length); t.scrollTop=k?Math.max(0,y-t.clientHeight*.38):0; // how far down that line is, measured with only the words before it
};
const shutBox=()=>{$('wordtext').blur();$('wordsheet').hidden=true;Writing.fit()};
$('wordcancel').onclick=()=>{if($('wordtext').value===boxHad||confirm('Leave without saving what you changed here?'))shutBox()};
$('wordsave').onclick=()=>{const w=readWords($('wordtext').value,words());if($('wordtext').value===boxHad){shutBox();return}if(w.length)my.lyrics=withSung(w);else if(song.lyrics?.length&&words().length)my.lyrics=[];else delete my.lyrics;shutBox();keep();draw()};
$('wordtext').onfocus=$('wordtext').onblur=()=>setTimeout(Writing.fit);
/* Tapping along: the song plays, you tap as each line starts. Only lines without a time: with some missing here and there, it goes from one lot to the next, starting a little before each. */
const comesIn=i=>{const w=words(),p=i?w[i-1].a:null,near=Writing.near(w[i].text);return Math.max(0,p===null?0:p-2,near===undefined?0:near-8)}; // from just before the line above, or not long before where the music was when you put the words in
async function timeThose(i){
  Writing.stop(); const w=myWords(); while(i>0&&w[i-1].a===null)i--; if(!w[i]||w[i].a!==null) return; tapping=i; tappedNow=[]; settings.loop=null; land(comesIn(i)); draw(); if(!playing) await go(true);
}
$('tapalong').onclick=()=>{const w=words(); let i=w.findIndex(l=>l.a===null); if(i<0){if(!confirm('Time every line again? The times you have now go.'))return;myWords().forEach(l=>l.a=null);i=0} return timeThose(i)};
$('tapnow').onclick=()=>{if(tapping===null)return;const w=myWords(),t=Math.max(0,pos-.12*settings.speed/100);if(tapping&&w[tapping-1].a!==null&&t<w[tapping-1].a+.15)return; // a finger comes a little after the ear
  w[tapping].a=+t.toFixed(2);keep();tappedNow.push(tapping);const next=tapping+1;tapping=next;while(tapping<w.length&&w[tapping].a!==null)tapping++;if(tapping>=w.length){tapping=null;draw()}else{letGo=0;if(tapping>next&&comesIn(tapping)>pos+3)land(comesIn(tapping));else follow1()}};
$('tapback').onclick=()=>{if(tapping===null)return;const w=myWords(),k=tappedNow.pop();if(k!==undefined){tapping=k;w[k].a=null;keep();land(Math.max(0,(k&&w[k-1].a||0)-1.5))}else land(comesIn(tapping));letGo=0;follow1(true)}; // never takes away a time you didn't just tap
$('tapstop').onclick=()=>{tapping=null;go(false);draw()};
