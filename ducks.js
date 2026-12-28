'use strict';
/* The mix buttons on the Song page (version 42, from the drawing, round twelve): one for each part, then Others, then Mixes. They work on top of your own mix, which never moves because of them.
   front: who is up front. o: the level of Others, for everybody else while somebody is. lv: slid levels, which win. All in dB under where the mixer has the part: 0 Full, -10 Mid, -18 Low, -40 Out. So with all of them on Full you hear exactly your own mix.
   A slid level belongs to who is up front at that moment and goes as soon as that changes. With "Buttons remember their mix" on (three dots, off to begin with, kept on the device) it stays with that combination of parts and comes back with it (my.duckmem, not carried between devices).
   The buttons begin afresh each time Groovefool is opened; within one sitting each song keeps its own. Presets are on the shelf (songs.js) as mix:<when made>, {n: name, front, lv, o} as text, and show in songs that have their parts. */
const Ducks=(()=>{
  const LV=[[-40,'Out'],[-18,'Low'],[-10,'Mid'],[0,'Full']], OTH='*', has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), high=v=>v>=-20?.35+(v+20)/32*.65:(v+40)/20*.35, low=h=>Math.round(2*(h>=.35?(h-.35)/.65*32-20:h/.35*20-40))/2;
  const box=$('ducks'), fresh=()=>({front:[],lv:{},o:-18}), songs42=new Map(), hs=new Map(); let dk=fresh(), of=null, back=[], T={}, lay=false, mem={}, sheetFor=null, keepOn=localStorage.getItem('ducks-remember')==='1';
  const on=()=>Page.on()&&!!parts.length, listed=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l.at(-1);
  const at=k=>k===OTH?dk.o:has(dk.lv,k)?dk.lv[k]:dk.front.length&&!dk.front.includes(k)?dk.o:0, dkOn=()=>dk.front.length>0||Object.keys(dk.lv).length>0;
  /* What a part is multiplied by, for level() in app.js. */
  const gain=n=>{if(plain||!Page.on()||of!==song?.id)return 1;const v=at(n);return v>=0?1:v<=-40?0:10**(v/20)};
  const say=v=>LV.find(l=>l[0]===v)?.[1]||'−'+Math.abs(v)+' dB';
  /* The minus, the tens, the units and the half each have a place of their own, so nothing moves while it counts. While a finger slides up or down only Out and Full are named. */
  const fig=v=>'−'+(v>-10?'\u2007':'')+Math.abs(v).toFixed(1), sliding=(k,m)=>[...hs.values()].some(h=>h.k===k&&(m?h.mode===m:h.mode)), words=(k,v)=>LV.some(l=>l[0]===v&&(v===0||v===-40||!sliding(k,'level')))?say(v):fig(v);
  const mutedNow=n=>my.solo?!heard(n)&&(!behind||mix(n).off):mix(n).off;
  let hintT; function hint(t){$('ducksay')?.remove();const e=el('div',{id:'ducksay',textContent:t});e.setAttribute('role','status');$('player').append(e);clearTimeout(hintT);hintT=setTimeout(()=>e.remove(),1800)}

  /* ---- what changes ---- */
  const combo=l=>JSON.stringify([...l].sort()), noted=()=>{if(keepOn){mem[combo(dk.front)]={...dk.lv};my.duckmem=mem;keep()}}, setLv=(k,v)=>{if(k===OTH)dk.o=v;else dk.lv[k]=v};
  /* The one place where who is up front changes. full: the ones just tapped, which always come up on Full. A level under a finger that's still sliding stays with the finger. */
  function upFront(l,full=[]){if(combo(l)!==combo(dk.front)){const was=dk.lv;dk.front=l;dk.lv={...(keepOn&&mem[combo(l)])};hs.forEach(h=>{if(h.mode&&h.k!==OTH&&has(was,h.k))dk.lv[h.k]=was[h.k]})}full.forEach(k=>delete dk.lv[k]);noted()}
  /* A tap: that part up front, the rest at the level of Others. One that's up already goes back, or first to Full if it had been slid; the last one gone, everybody is back. On Others: everybody back, and once more the same ones.
     A second quick tap takes the first one back and lets go of the button's own level (Others: back to Low). */
  function tap(k){
    const now=Date.now(); if(T.k===k&&now-T.t<350){dk.front=T.front;dk.lv=T.lv;mem=T.mem;back=T.back;if(k===OTH)dk.o=-18;else if(has(dk.lv,k)){delete dk.lv[k];noted()}T={};return}
    T={k,t:now,front:dk.front,lv:{...dk.lv},mem:{...mem},back};
    if(k===OTH){if(dk.front.length){back=dk.front;upFront([])}else if(back.length)upFront(back);else hint('For when a part is up front')}
    else if(dk.front.includes(k)&&!has(dk.lv,k))upFront(dk.front.filter(n=>n!==k));else upFront(dk.front.includes(k)?dk.front:[k],[k]);
  }
  /* A chord: a is held, k was tapped meanwhile. It joins, or goes out again if it had joined. */
  function join2(a,k){if(k===OTH)return;const l=a.k===OTH||a.used||dk.front.includes(a.k)?dk.front:[a.k],up=l.includes(k);if(up&&has(dk.lv,k))upFront(l,[k]);else{const n=up?l.filter(n=>n!==k):[...l,k];upFront(n,n.filter(x=>!dk.front.includes(x)))}a.used=true;T={}}

  /* ---- presets ---- */
  const all=()=>Object.entries(shelfNow()).filter(([k,[,v]])=>v&&k.startsWith('mix:')).flatMap(([k,[,v]])=>{try{const d=JSON.parse(v);return d&&Array.isArray(d.front)&&d.lv?[{k,...d}]:[]}catch(e){return []}}).sort((a,b)=>a.k<b.k?-1:1), here2=()=>all().filter(d=>[...d.front,...Object.keys(d.lv)].every(n=>parts.includes(n)));
  const facts=d=>JSON.stringify([[...d.front].sort(),Object.entries(d.lv).sort(),d.o]), nowOn=()=>dkOn()?here2().find(d=>facts(d)===facts(dk)):undefined, text=(n,d)=>JSON.stringify({n,front:d.front,lv:d.lv,o:d.o});
  const tells=d=>[d.front.length?listed(d.front.map(partLabel))+' up front, Others '+say(d.o):'',Object.entries(d.lv).map(([n,v])=>partLabel(n)+' '+say(v)).join(', ')].filter(Boolean).join(', ')||'Everybody Full';
  function use(d){dk={front:[...d.front],lv:{...d.lv},o:d.o};songs42.set(of,dk);back=[];T={};lay=false;changed();draw()}
  function save(){const n=prompt('Name this preset: '+tells(dk),'')?.trim().slice(0,24);if(!n)return;const old=all().find(d=>d.n===n);if(old&&!confirm(`Replace “${n}”?`))return;shelve({[old?.k||'mix:'+Date.now()]:text(n,dk)});lay=false;draw();hint('It’s under Mixes')}
  function openPreset(d){sheetFor=d.k;$('ducktitle').textContent=d.n;const row=(t,s,fn,c='')=>{const b=el('button',{className:'btn '+c,textContent:t,onclick:()=>{shut();fn()}});return s?el('div',{},b,el('p',{className:'soft',textContent:s})):b};
    $('duckrows').replaceChildren(el('p',{className:'soft',textContent:tells(d)}),row('Update','To the buttons as they are now: '+tells(dk),()=>{shelve({[d.k]:text(d.n,dk)});draw();hint('Updated')}),row('Rename','',()=>{const n=prompt('A new name',d.n)?.trim().slice(0,24);if(n){shelve({[d.k]:text(n,d)});draw()}}),row('Delete','',()=>{if(confirm(`Delete the preset “${d.n}”?`)){shelve({[d.k]:null});draw()}},'out'));$('ducksheet').hidden=false;$('duckdone').focus({preventScroll:true})}
  const shut=()=>{$('ducksheet').hidden=true;sheetFor=null}; $('duckdone').onclick=$('duckshade').onclick=shut;

  /* ---- drawing them ---- */
  function draw(){
    if(!song) return; if(of!==song.id){letGo();of=song.id;dk=songs42.get(of)||fresh();songs42.set(of,dk);back=[];T={};lay=false;mem=keepOn&&my.duckmem?{...my.duckmem}:{};if(ctx&&node)mixNow()}
    box.hidden=!on()||tab!=='song'; chipNow(); if(box.hidden||hs.size) return; if(parts.length&&!busy){dk.front=dk.front.filter(n=>parts.includes(n));for(const n in dk.lv)if(!parts.includes(n))delete dk.lv[n]} // a part of your own may have gone
    const s=Page.side(), n=parts.length+2, cols=s?n:Math.min(5,Math.max(4,Math.ceil(n/2))), P=here2();
    const key=(k,name,c)=>{const b=el('button',{className:'dk'},el('i'),el('b',{textContent:name}),el('small'));b.dataset.dk=k;b.style.setProperty('--c',c);return b}, other=(cls,name,label,fn)=>{const b=el('button',{className:'dkm '+cls,onclick:fn},el('b',{textContent:name}));if(label)b.setAttribute('aria-label',label);return b};
    box.className=lay?'named':''; box.style.setProperty('--n',lay?s?Math.min(8,P.length+3):4:cols); box.style.setProperty('--rows',s?1:Math.max(2,Math.ceil(n/cols))); box.setAttribute('aria-label',lay?'Your presets':'Mix buttons');
    const mixB=other('mixb','Mixes','Mixes: your presets',()=>{lay=true;draw()}); mixB.append(el('small',{id:'ducknow'}));
    box.replaceChildren(...(lay?[other('','All Full','All Full: your own mix',()=>{const o=dk.o;dk={...fresh(),o};songs42.set(of,dk);noted();lay=false;changed();draw()}),...P.map(d=>{const b=other('',d.n,'',()=>{if(!b.held)use(d)});b.dataset.mix=d.k;press(b,nowOn()?.k===d.k);rests(b,d);return b}),other('keepit','+ Preset','Save the buttons as they are now as a preset',save),other('shut','Back','Back to the parts',()=>{lay=false;draw()})]
      :[...parts.map(k=>key(k,partLabel(k),hue(k))),key(OTH,'Others','#cfd4db'),mixB])); faces();
  }
  /* Everything about them that changes, in place: fingers may be down on them. */
  const put=(e,t)=>{if(e&&e.textContent!==t)e.textContent=t};
  function faces(){
    box.querySelectorAll('.dk').forEach(e=>{const k=e.dataset.dk,o=k===OTH,v=at(k),up=!o&&dk.front.includes(k),mute=!o&&mutedNow(k),own=!o&&(has(dk.lv,k)||sliding(k)),t=mute?'Muted':say(v),c=(n,x)=>e.classList.toggle(n,!!x);e.style.setProperty('--h',mute||v<=-40?0:high(v)/high(0));
      c('front',up);c('own',own);c('gone',mute||v<=-40);c('idle',o&&!dk.front.length);put(e.lastElementChild,mute?t:words(k,v));press(e,up);e.setAttribute('aria-label',`${o?'Others':partLabel(k)}: ${mute?'muted in the mixer':t}${up?', up front':''}${own?', a level of its own':''}`)});
    if($('ducknow')&&![...hs.values()].some(h=>h.mode))put($('ducknow'),nowOn()?.n||''); chipNow();
  }
  /* In the mixer, only while the buttons do something: what you hear isn't quite what the pads say. */
  function chipNow(){const e=$('duckchip');e.hidden=!on()||!dkOn()||mode!=='mix';if(!e.hidden)put(e.firstElementChild,dk.front.length?listed(dk.front.map(partLabel))+' up front':tells(dk))}
  $('duckchip').onclick=()=>document.querySelector('[data-tab=song]').click();
  const changed=()=>{if(plain){plain=false} mixNow();faces();wave()};

  /* ---- fingers ----
     One that hasn't slid is holding; whatever is tapped meanwhile joins it, and then letting go of the held one does nothing. Two put down together (TOGETHER ms) are a chord whichever lifts first; quick taps that overlap a little are taps.
     A slide settles its direction once: up and down the level, 130 points from Out to Full (100 on its side); left and right the steps, one every STEP points, and back again to where it began. */
  const TOGETHER=150, STEP=34, SLOW=450, DKT=()=>Page.side()?100:130, still=h=>!h.mode, slid=h=>{const v=Math.min(0,low(h.u/DKT()*high(0)));set(h,h.u<=0?-40:v)}, set=(h,v)=>{if(v===h.v0&&!h.own)delete dk.lv[h.k];else setLv(h.k,v);bubble(h)};
  const bubT={}; function bubble(h){const e=h.e;let b=[...box.querySelectorAll('.dkbub')].find(x=>x.dataset.of===h.k);if(!b){b=el('span',{className:'dkbub num'},el('b',{textContent:h.k===OTH?'Others':partLabel(h.k)}),el('span'),el('u',{textContent:'dB'}));b.dataset.of=h.k;b.style.setProperty('--c',e.style.getPropertyValue('--c'));box.append(b);b.style.left=clamp(e.offsetLeft+e.offsetWidth/2,b.offsetWidth/2+4,box.offsetWidth-b.offsetWidth/2-4)+'px';b.style.top=e.offsetTop-46+'px'}
    const t=words(h.k,at(h.k));put(b.children[1],t);b.children[2].style.visibility=t[0]==='−'?'':'hidden';clearTimeout(bubT[h.k]);bubT[h.k]=setTimeout(()=>b.remove(),900)}
  function letGo(){hs.forEach(h=>{clearTimeout(h.timer);h.e.classList.remove('touch','held')});hs.clear()}
  /* The last twitch as a finger lifts isn't meant. */
  function steady(h){const now=Date.now(),was=t=>h.seen.findLast(s=>s[0]<=t)?.[1],a=was(now-300),b=was(now-100);if(a===undefined||Math.abs(a-b)>3||h.u===b||Math.abs(h.u-b)>8)return;h.u=b;slid(h)}
  box.addEventListener('pointerdown',e=>{
    const b=e.target.closest('.dk'); if(!b||e.button||live) return; if(e.isPrimary&&hs.size)letGo(); const k=b.dataset.dk; if([...hs.values()].some(h=>h.k===k)) return;
    const h={k,e:b,x:e.clientX,y:e.clientY,t:Date.now(),mode:null,used:false,seen:[],own:k===OTH||has(dk.lv,k),v0:at(k)}; hs.set(e.pointerId,h); b.classList.add('touch'); h.timer=setTimeout(()=>{if(still(h))b.classList.add('held')},SLOW); try{b.setPointerCapture(e.pointerId)}catch(_){}});
  addEventListener('pointermove',e=>{
    const h=hs.get(e.pointerId); if(!h||h.used) return; const dx=e.clientX-h.x,dy=h.y-e.clientY;
    if(!h.mode){if(Math.hypot(dx,dy)<(Date.now()-h.t>SLOW?14:8))return;clearTimeout(h.timer);h.e.classList.remove('held');h.mode=Math.abs(dx)>Math.abs(dy)?'steps':'level';h.v0=at(h.k);h.own=h.k===OTH||has(dk.lv,h.k);T={};hs.forEach(o=>{if(o!==h&&still(o))o.used=true});h.n=0;h.u=(h.v0<=-40?0:high(h.v0)/high(0))*DKT();h.last=dy;h.seen.push([Date.now(),h.u]);if(h.mode==='level'){bubble(h);faces();return}}
    if(h.mode==='level'){h.u=clamp(h.u+dy-h.last,0,DKT());h.last=dy;h.seen.push([Date.now(),h.u]);if(h.seen.length>90)h.seen.splice(0,30);slid(h)}
    else{const n=dx/STEP;if(Math.abs(n-h.n)>.6)h.n=Math.round(n);const l=LV.map(x=>x[0]),way=h.n>0?l.filter(v=>v>h.v0):l.filter(v=>v<h.v0).reverse();set(h,h.n&&way.length?way[Math.min(Math.abs(h.n),way.length)-1]:h.v0)}
    changed()});
  for(const n of ['pointerup','pointercancel'])addEventListener(n,e=>{
    const h=hs.get(e.pointerId); if(!h) return; hs.delete(e.pointerId); clearTimeout(h.timer); h.e.classList.remove('touch','held');
    if(n==='pointercancel'){if(h.mode){if(h.own)setLv(h.k,h.v0);else delete dk.lv[h.k]}}
    else if(h.mode){if(h.mode==='level'&&h.seen.length>1)steady(h);noted();if(h.k===OTH&&!dk.front.length)hint('For when a part is up front')}
    else if(!h.gone){const a=[...hs.values()].filter(o=>still(o)&&!o.gone&&o.t<=h.t)[0];if(a)join2(a,h.k);
      else{const l=[...hs.values()].filter(o=>still(o)&&!o.gone&&(h.used||o.t-h.t<TOGETHER||o.t-h.t>300));if(l.length)for(const o of l){join2(h,o.k);o.gone=true}else if(!h.used&&Date.now()-h.t<600)tap(h.k)}}
    changed()});
  box.addEventListener('touchstart',e=>{if(e.target.closest('.dk')&&e.cancelable)e.preventDefault()},{passive:false}); box.addEventListener('contextmenu',e=>e.preventDefault());
  /* The keyboard's way: Enter taps, with Shift it joins; up and down the level, left and right the steps, Backspace lets go of the level. */
  box.addEventListener('keydown',e=>{const b=e.target.closest?.('.dk');if(!b)return;const k=b.dataset.dk,v=at(k),l=LV.map(x=>x[0]);let n;if(e.key==='ArrowUp')n=v+1;else if(e.key==='ArrowDown')n=v-1;else if(e.key==='ArrowRight')n=l.find(x=>x>v)??v;else if(e.key==='ArrowLeft')n=l.findLast(x=>x<v)??v;else if(e.key==='Backspace'){if(k===OTH)n=-18;else delete dk.lv[k]}else if(e.key==='Enter'){if(e.shiftKey)join2({k:OTH},k);else tap(k)}else return;e.preventDefault();e.stopPropagation();if(n!==undefined)setLv(k,clamp(n,-40,0));noted();changed()});
  box.addEventListener('click',e=>{const b=e.target.closest('.dk');if(b&&e.detail===0&&!e.pointerType){tap(b.dataset.dk);changed()}}); // VoiceOver
  /* Resting on a preset opens what can be done with it. */
  function rests(b,d){let t,x,y;const stop=()=>clearTimeout(t);b.addEventListener('pointerdown',e=>{b.held=false;x=e.clientX;y=e.clientY;stop();t=setTimeout(()=>{b.held=true;openPreset(d)},550)});b.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)stop()});for(const n of ['pointerup','pointercancel','pointerleave'])b.addEventListener(n,stop)}
  function drawSwitch(){$('duckkeep').checked=keepOn} $('duckkeep').onchange=()=>{keepOn=$('duckkeep').checked;localStorage.setItem('ducks-remember',keepOn?'1':'0');mem=keepOn&&my?.duckmem?{...my.duckmem}:{};if(song)noted();hint(keepOn?'On: slid levels come back with the same parts up front':'Off: slid levels go when you tap another part')}; drawSwitch();
  for(const m of [wide,lying])m.addEventListener('change',()=>{letGo();if(song&&!$('player').hidden)mixNow()});
  return {draw,gain,faces,busy:()=>hs.size>0,get state(){return {...dk,keepOn,mem}}};
})();
