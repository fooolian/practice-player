'use strict';
/* ---- the mixer on the phone: a pad for each part ----
   Each part is one pad in its own colour, filled up to its level, with the sound moving inside the fill. Drawn in ten rounds, 27 Dec 2026 (preview/song-page/README.md).
   Drag for level (sideways on the phone: up and down; upright: along the row) or pan. A tap opens six areas in every pad; holding one keeps that kind on every pad; holding a calm pad plays it alone.
   FX goes in layers: the three effects, then one of them on every pad, then its page. The trail says where you are and is the way back.
   Recording: Record on a pad gets that part ready (arm), the red button beside Play records it; with nothing ready the red one asks which (choosing). On its side it all happens here, upright it's the Record tab's page with the words. After a take, and after a bin, a line at the top says so (tell).
   Everything here is only a way in: what's stored is the same mix as in the list (app.js, shape.js), so a Mac or an older version reads it.
   Three things that must stay so: nothing inside a pad catches the finger (spotAt works out what it's on), nothing is made afresh while a finger is down ('late' waits for the last one), and what's on the pads changes in place (paint). */
let masterOff=false; // Mute on the Master: for this visit only, never stored
const Pads=(()=>{
  const {clamp}=Room, KINDS=['reset','arm','take','fx','solo','mute'], KN={reset:'Reset',arm:'Record',take:'Take',fx:'FX',solo:'Solo',mute:'Mute'}, FXS=[['eq','EQ'],['comp','Comp'],['verb','Reverb']], FN=Object.fromEntries(FXS), STAY=[2,4,8,0];
  /* On this device: how long the areas stay (seconds, 0: always), their order from the top, and which always show. fxpages: which of an effect's two pages was used last. */
  const areas=pref('areas',{stay:4,order:KINDS,always:[]}); if(!STAY.includes(areas.stay))areas.stay=4; if(!Array.isArray(areas.order)||KINDS.some(k=>!areas.order.includes(k))||areas.order.length!==6)areas.order=[...KINDS]; if(!Array.isArray(areas.always))areas.always=[];
  const pages=pref('fxpages',{eq:'simple',comp:'simple',verb:'simple'}), saveAreas=()=>remember('areas',areas);
  /* open: all six show. lock: the kind kept on every pad; with 'fx', eff is the effect they all are (null: the choice of three) and fxOf the part whose page is open. chosen: the control that's selected, {n, k}. doneT: when a layer came up, so a second quick tap isn't one on what has just come under the finger. */
  let open=false, lock=null, eff=null, fxOf=null, chosen=null, late=false, built='', chans=[], fadeT=0, doneT=0, duo=null, tapped={t:0}, arm=null, choosing=false, where=false, calmed=null, calmT=0; const hands=new Map(), touches=new Map(), btns=new Set(), was=new Map();
  const isNew=n=>n===NEW, on=()=>!wide.matches, box=$('pads'), busyNow=()=>hands.size||touches.size, shown=()=>on()&&tab==='parts'&&mode==='mix'&&!$('player').hidden;
  const say=t=>{$('padsay').textContent=t;$('padsay').hidden=!t;clearTimeout(say.t);if(t)say.t=setTimeout(()=>say(''),2600)};

  /* ---- what a pad reads and changes ---- */
  const TOP=6, high=v=>v>=-20?.35+(v+20)/26*.65:Math.max(0,(v+40)/20*.35), low=h=>Math.round(2*(h>=.35?(h-.35)/.65*26-20:h/.35*20-40))/2; // the fill: 0 dB stands at 85%
  const FRESH={vol:0,pan:0,off:false}, read=n=>my.mix[n]||{...FRESH,pan:home(n)}, master=n=>n===MASTER, dB=v=>v<=-40?'−∞':sign(v)+' dB', short=v=>v<=-40?'−∞':sign(v), panned=v=>v?(v<0?'L ':'R ')+Math.abs(v):'Middle';
  const change=n=>{if(plain){plain=false}return mix(n)}, off=n=>master(n)?masterOff:read(n).off;
  const alone=n=>{if(!master(n))soloPart(n)}, soloed=n=>{if(master(n)){my.solo=null;my.also=[]}else if(my.solo)join(n);else my.solo=n;plain=false;mixed()};
  /* The takes a pad offers: the original (or none), then the newest five, always with the one in use among them. */
  const offers=n=>{const l=master(n)||isNew(n)?[]:takesOf(n);if(!l.length)return [];const t=usedTake(n),five=l.slice(-5);if(t&&!five.includes(t))five[0]=t;return [null,...five]}, takeName=(n,t)=>t?'Take '+t.n:theirs.includes(n)?'Original':'None';
  function reset(n){const m=read(n),h=home(n),b=was.get(n);if(b){[mix(n).vol,mix(n).pan]=b;was.delete(n)}else if(m.vol||m.pan!==h){was.set(n,[m.vol,m.pan]);Object.assign(mix(n),{vol:0,pan:h})}else return;plain=false;const e=padOf(n);e?.classList.add('glide');setTimeout(()=>e?.classList.remove('glide'),220);bubble(n,read(n).pan?dB(read(n).vol)+', '+panned(read(n).pan):dB(read(n).vol));mixed()}
  const photo=n=>({n,mix:my.mix[n]&&structuredClone(my.mix[n]),room:my.mix[HALL],was:was.get(n)}), putBack=p=>{if(p.mix)my.mix[p.n]=p.mix;else delete my.mix[p.n];if(p.room)my.mix[HALL]=p.room;else delete my.mix[HALL];if(p.was)was.set(p.n,p.was);mixNow();keep()};

  /* ---- the amounts of the effects: the same numbers as on the big pages ----
     f: whose. lo, hi: from one end to the other; log: like the big page's knob. two: 0 is in the middle, and catches. */
  const pm=v=>sign(v), space=()=>Room.full(my.mix[HALL]), key=n=>toneKey(n,inUse(n)), tone=n=>settled(my.mix[n]?.[key(n)]), press1=n=>tone(n).comp, squeeze=n=>Comp.full(press1(n)||{type:'Gentle'});
  const ofComp=(name,k,lo,hi,o)=>({f:'comp',name,lo,hi,get:n=>squeeze(n)[k],home:n=>Comp.KINDS[press1(n)?.type||'Gentle'][k],put:(n,v)=>putTone(n,key(n),{comp:{...(press1(n)||{type:'Gentle'}),[k]:v}}),...o});
  const ofEq=(name,k)=>({f:'eq',name,lo:-12,hi:12,two:true,get:n=>tone(n)[k]||0,home:()=>0,say:pm,put:(n,v)=>{const e=tone(n).eq,b=Object.entries(Room.EASY).find(([,q])=>q===k)[0];putTone(n,key(n),{[k]:v,...(e?.b?.[b]?.off?{eq:{...e,b:clean({...e.b,[b]:clean({...e.b[b],off:0})})}}:{})})}});
  const ofRoom=(name,k,o)=>({f:'verb',room:true,name,get:()=>space()[k],home:()=>Room.SPACES[space().type][k],put:(n,v)=>setRoom(k,v),...o});
  const AMT={high:ofEq('High','high'),mid:ofEq('Mid','mid'),low:ofEq('Low','low'),thr:ofComp('Threshold','thr',-60,0,{from1:true,say:v=>sign(v)}),ratio:ofComp('Ratio','ratio',1,20,{log:true,round:v=>+v.toFixed(1),say:v=>+v.toFixed(1)+':1'}),gain:ofComp('Gain','gain',0,24,{round:v=>Math.round(v*2)/2,say:pm}),
    send:{f:'verb',name:'Send',lo:0,hi:100,get:n=>tone(n).reverb||0,home:()=>0,say:v=>v+'%',put:(n,v)=>putTone(n,key(n),{reverb:v})},decay:ofRoom('Decay','decay',{lo:.2,hi:10,log:true,round:v=>+v.toPrecision(2),say:v=>+(+v).toFixed(2)+' s'}),big:ofRoom('Size','big',{lo:0,hi:100,say:v=>v+'%'})};
  const graphic=n=>tone(n).eq?.kind||0, amounts=(n,f=eff,full)=>f==='eq'?graphic(n)?[]:['high','mid','low']:f==='comp'?['thr','ratio','gain']:!master(n)?['send']:full?['send','decay','big']:['decay','big'];
  const amt=(n,k)=>AMT[k].get(n), amtSay=(k,v)=>AMT[k].say(v), partOf=(k,v)=>{const {lo,hi,log}=AMT[k];return clamp(log?Math.log(v/lo)/Math.log(hi/lo):(v-lo)/(hi-lo),0,1)}, at0=k=>AMT[k].two?50:AMT[k].from1?100:0;
  const setAmt=(n,k,v)=>{const {lo,hi,round=Math.round,put}=AMT[k];v=round(clamp(v,lo,hi))||0;if(v===amt(n,k))return;plain=false;put(n,v)}, fromPart=(k,p)=>{const {lo,hi,log}=AMT[k];return log?lo*(hi/lo)**p:lo+(hi-lo)*p};
  const fxOn=(n,f)=>effectOn(my.mix[n]?.[key(n)],f), hasFx=n=>FXS.some(([f])=>fxOn(n,f)), isGot=(n,k)=>chosen?.n===n&&chosen.k===k;
  function power(n,f){
    if(switchTone(n,key(n),f))return; if(f==='comp')putTone(n,key(n),{comp:{type:'Gentle'}});else if(f==='verb')putTone(n,key(n),{reverb:30});else say('Nothing set yet: slide High, Mid or Low'); // nothing to bring back: a gentle start instead
  }
  function tapAmt(n,k){const now=Date.now();if(tapped.n===n&&tapped.k===k&&now-tapped.t<350){tapped={t:0};setAmt(n,k,AMT[k].home(n));chosen={n,k}}else{tapped={n,k,t:now};chosen=isGot(n,k)?null:{n,k}}}

  /* ---- the layers ---- */
  const asks=()=>lock||(choosing?'arm':null), all6=()=>!asks()&&!live&&(open||!areas.stay), sees=k=>!asks()&&!live&&(all6()||areas.always.includes(k)), inFx=()=>shown()&&lock==='fx'&&!!eff;
  function rest6(){clearTimeout(fadeT);if(open&&areas.stay&&!hands.size)fadeT=setTimeout(()=>{open=false;paint()},areas.stay*1000)} // the clock starts when the last finger has gone
  function keepKind(k,e=null){leavePage();lock=k;eff=e;chosen=null;open=choosing=false;clearTimeout(fadeT);doneT=Date.now();paint()}
  const layer=n=>keepKind(n?lock:null,n>1?eff:null), stepBack=()=>layer(fxOf!==null?2:eff?1:0);
  function leavePage(){if(fxOf===null)return;fxOf=null;if(toneOf&&$('tonesheet').hidden){toneOf=null;Desk.stop();if(song)mixNow()}$('fxpage').hidden=true;$('fxpage').replaceChildren();box.hidden=mode!=='mix'}
  function openPage(n,f){
    if(chosen?.n!==n)chosen=null; fxOf=n;eff=f;doneT=Date.now(); if(pages[f]==='full'){page.at=f;$('fxpage').hidden=true;openTone(n);paint();return}
    toneOf={n,take:master(n)?false:theirs.includes(n)?inUse(n):true,off:new Set(),hear:null}; drawPage(); paint();
  }
  /* From the big pages (shape.js): another effect, the simple page, Done. */
  const turnTo=f=>{eff=f;chosen=null;if(pages[f]==='full'){page.at=f;drawTone()}else simple()};
  function simple(){const n=toneOf.n;Desk.stop();$('tonesheet').hidden=true;pages[eff]='simple';remember('fxpages',pages);openPage(n,eff)}
  function closed(){if(fxOf===null)return;fxOf=null;chosen=null;doneT=Date.now();$('fxpage').hidden=true;$('fxpage').replaceChildren();box.hidden=mode!=='mix'}

  /* ---- drawing: a pad's frame is made once; what's on it changes in place ---- */
  const RE='<svg width="18" height="18" viewBox="0 0 24 24"><path d="M5 5v5h5M5.500 10a7.500 7.500 0 1 1-1 5"/></svg>', HUG='<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>', DOT='<i class="dot"></i>', safe=t=>String(t).replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
  const put=(e,h)=>{if(e&&e.said!==h){e.said=h;e.innerHTML=h}}, padOf=n=>box.querySelector(`.pad[data-p="${chans.indexOf(n)}"]`);
  const ABOUT={reset:n=>n+': level and pan back',arm:n=>'Get '+n+' ready to record',take:n=>n+': which take plays. Change it',fx:()=>'EQ, comp and reverb, on every pad',solo:n=>'Solo '+n,mute:n=>n+' off or on'}, OFALL={arm:'How loud the rest are while one part is solo',take:'The song as it was recorded',solo:'Solo off: everybody back'};
  const padName=n=>isNew(n)?live?.mix?live.part:recName||NEW:nameOf(n), living=n=>!!live?.mix&&(live.part===n||isNew(n)&&!parts.includes(live.part));
  const frame=(n,i,cls)=>{const s=safe(padName(n)),b=(a,c,h,l)=>`<button data-do="${a}" class="${c}" aria-label="${l}">${h}</button>`;
    return `<div class="pad ${cls}${master(n)?' mas':''}" data-p="${i}" role="slider" tabindex="0" aria-label="${s}" aria-valuemin="-40" aria-valuemax="${TOP}" style="--c:${master(n)?'#e6e8eb':hue(n)};--z:${high(0)}"><div class="fill"><i></i></div><div class="zl"></div><div class="md"></div><span class="pv num"></span><b>${s}</b>${cls==='h'?b('dn','pm a-dn','−',s+' 1 dB quieter')+b('up','pm a-up','+',s+' 1 dB louder'):''}${areas.order.map((k,j)=>`<button data-do="${k}" class="ar a-${k}${j?j===5?' last':'':' first'}" style="--n:${j}" aria-label="${master(n)&&OFALL[k]||ABOUT[k](s)}"><span></span></button>`).join('')}<span class="sg"></span></div>`};
  function draw(){
    if(!on()){if(fxOf!==null)leavePage();$('mixbar').hidden=box.hidden=true;$('fxpage').hidden=true;red();return} if(arm&&!live&&!busy&&!isNew(arm)&&!parts.includes(arm))arm=null; $('mixbar').hidden=false; box.hidden=fxOf!==null; $('fxpage').hidden=fxOf===null||!toneOf||!$('tonesheet').hidden; red(); tell(); spot();
    const plus=choosing&&lying.matches, l=[...parts,...(arm===NEW||live?.mix&&!parts.includes(live.part)?[NEW]:[]),MASTER], v=lying.matches?'v':'h', now=JSON.stringify([v,plus,l.map(n=>[n,padName(n),master(n)||hue(n)]),areas.order]);
    if(now!==built){if(busyNow()){late=true;return} built=now;chans=l;for(const n of [...was.keys()])if(!l.includes(n))was.delete(n);if(chosen&&!l.includes(chosen.n))chosen=null;box.className=`grow ${v}s${l.length>8?' tight':''}${l.length>10?' many':''}`;box.innerHTML=l.map((n,i)=>(plus&&master(n)?'<button class="btn newpad" data-new aria-label="Add a part of your own and record it">+</button>':'')+frame(n,i,v)).join('');if(fxOf!==null&&!l.includes(fxOf))layer(1)}
    if(!box.hidden){const each=v==='h'?box.clientHeight/l.length:99;box.classList.toggle('low',each<50);box.classList.toggle('tiny',each<36)} paint(); beat();
  }
  /* One kind on every pad: its sign and whether it's on. Nothing: it does nothing there. */
  const signOf=(k,n)=>{const m=read(n),a=master(n);return k==='reset'?was.has(n)?['Undo',0]:m.vol||m.pan!==home(n)?[RE,0]:null:k==='mute'?['Mute',off(n)]:k==='solo'?a?my.solo?['Solo off',1]:null:['Solo',heard(n)]:k==='arm'?a?null:[DOT,arm===n]:k==='take'&&a&&theirs.length?['Original',plain]:null};
  const cells=n=>{
    if(!eff)return `<div class="fg" style="--g:repeat(3,minmax(0,1fr))">${FXS.map(([f,w])=>`<div class="cl ${fxOn(n,f)?'on':''}"><span>${w}</span></div>`).join('')}</div>`;
    const l=amounts(n),lit0=fxOn(n,eff),rm=master(n)&&eff==='verb',one=l.length===1,g=eff==='eq'&&graphic(n);
    return `<div class="fg" style="--g:minmax(0,1fr) repeat(${l.length||1},minmax(0,${4/(l.length||1)}fr)) minmax(0,1fr)">${one?`<u class="wu ${lit0?'':'out'}" style="--a:${partOf(l[0],amt(n,l[0]))*100}%"></u>`:''}<div class="cl ${lit0&&!rm?'on':''}">${rm?'<small>Room</small>':`<span>${lit0?'On':'Off'}</span>`}</div>${g?`<div class="cl"><small>${g}-band</small></div>`:''}${l.map(k=>{const v=amt(n,k),p=partOf(k,v)*100,z=at0(k),lit=lit0||rm,nil=!lit&&v===AMT[k].home(n);return `<div class="cl ${one?'sole':''} ${isGot(n,k)?'sel':''} ${nil?'nil':lit?'':'out'}">${one||nil?'':`<u style="--b:${Math.min(z,p)}%;--a:${Math.abs(p-z)}%"></u>`}<small>${AMT[k].name}</small><strong class="num">${amtSay(k,v)}</strong></div>`}).join('')}<div class="cl hug"><small>${HUG}Full</small></div></div>`};
  const takeCells=n=>offers(n).map(t=>`<div class="cl ${(usedTake(n)||null)===t?'on':''}"><span>${t?`<em>Take </em>${t.n}`:takeName(n,t)}</span></div>`).join('')+`<div class="cl every">${offers(n).length?'':'<small>No takes</small>'}<span>•••</span></div>`;
  function paint(){
    if(!song||!on()) return; const w=asks(), o=all6(); box.querySelectorAll('.pad').forEach(e=>{
      const n=chans[e.dataset.p], lv=living(n); e.classList.toggle('live',lv);e.classList.toggle('armed',!live&&arm===n);e.classList.toggle('new',isNew(n)); if(isNew(n)){e.style.setProperty('--h',lv?high(0):0);put(e.querySelector('.md'),lv?'':'<div class="cl"><span>Name</span></div><div class="cl"><span>Remove</span></div>');return}
      const a=master(n), m=read(n), hz=e.classList.contains('h'), k=(c,v)=>e.classList.toggle(c,!!v), alone1=!a&&!!my.solo&&heard(n), out=off(n)&&!alone1&&!plain, live1=[...hands.values()].find(h=>h.n===n)?.raw, vol=plain?0:m.vol, pan=plain?home(n):m.pan;
      e.style.setProperty('--h',live1??high(vol)); e.style.setProperty('--le',Math.max(0,pan)/2+'%'); e.style.setProperty('--ri',Math.max(0,-pan)/2+'%');
      k('off',out);k('sol',alone1&&!w&&!plain);k('hushed',!a&&!plain&&my.solo&&!alone1&&!out);k('at0',vol===0);k('open',o);k('lk',w);k('fxl',w==='fx'&&eff);for(const x of KINDS)k('k-'+x,w===x);
      const p=pan?panned(pan):''; e.querySelector('.pv').textContent=hz?(p?p+' · ':'')+dB(vol):o||w==='reset'?p?short(vol)+' · '+p:dB(vol):p;
      const A=(x,lit,html,cls='')=>{const b=e.querySelector('.a-'+x);b.classList.toggle('up',sees(x));b.classList.toggle('lit',!!lit);b.classList.toggle('none',cls==='none');b.classList.toggle('there',cls==='there');b.setAttribute('aria-pressed',!!lit);put(b.firstElementChild,html)}, used=!a&&usedTake(n);
      A('reset',0,was.has(n)?'Undo':RE,was.has(n)||m.vol||m.pan!==home(n)?'':'none'); A('fx',hasFx(n),'FX'); A('mute',off(n),'Mute'); A('solo',a?my.solo:alone1,a?'Solo off':'Solo',a&&!my.solo?'none':'');
      if(a){A('arm',my.solo&&rest!=='silent','Rest '+(rest==='silent'?'off':rest),my.solo?'':'none');A('take',plain,'Original',theirs.length?'':'none')}else{A('arm',arm===n,DOT);A('take',used,takesOf(n).length?takeName(n,used):'Take',takesOf(n).length?used?'':'there':'none')}
      const g=w&&signOf(w,n), yes=w==='fx'||!!g||w==='take'&&!a; k('na',w&&!yes); k('lk1',g&&g[1]); const z=e.querySelector('.sg'); put(z,g?g[0]:''); z.classList.toggle('on',!!(g&&g[1])); put(e.querySelector('.md'),w==='fx'?cells(n):w==='take'&&!a?takeCells(n):'');
      e.setAttribute('aria-valuenow',vol); e.setAttribute('aria-valuetext',`${dB(vol)}${p?', '+p:''}, ${alone1?'solo':out?'off':'on'}`)});
    trail(); faces(); got();
  }
  /* Where you are, and the way back. It stands where the views are, and instead of them. */
  function trail(){
    const e=$('trail'), w=asks(), l=w?['Mixer',choosing?'Which part?':KN[lock],...(eff?[FN[eff]]:[]),...(fxOf!==null?[nameOf(fxOf)]:[])]:[], h=l.map((x,i)=>`${i?'<i aria-hidden="true">›</i>':''}<button data-lay="${i}"${i===l.length-1?' aria-current="true"':''}>${safe(x)}</button>`).join('');
    put(e,h); e.className='k-'+(w||''); $('player').classList.toggle('trailing',!!w&&tab==='parts'); $('mixbar').classList.toggle('trailing',!!w); $('mixbar').classList.toggle('tuning',!!(w&&eff&&fxOf===null)); // on a page the ring round a knob says which is selected
  }
  function got(){const e=$('got'),c=eff&&chosen; put(e,c?`<span><b>${safe(nameOf(c.n))}</b> ${AMT[c.k].name}</span><strong class="num">${amtSay(c.k,amt(c.n,c.k))}</strong>`:'<span class="soft">Tap a control</span>');e.classList.toggle('has',!!c);e.style.setProperty('--c',c?master(c.n)?'#e6e8eb':hue(c.n):'#3a3f48');const p=c?partOf(c.k,amt(c.n,c.k))*100:0,z=c?at0(c.k):0;e.style.setProperty('--b',Math.min(p,z)+'%');e.style.setProperty('--p',Math.max(p,z)+'%')}
  const bubs=new Map(); function bubble(n,text){ // the number, over the pad and clear of the finger. Upright it's always in the row
    if(!lying.matches) return; const e=padOf(n); if(!e||box.hidden) return; let b=bubs.get(n); if(!b){b=el('span',{className:'bub num'});b.style.setProperty('--c',master(n)?'#e6e8eb':hue(n));bubs.set(n,b);$('tab-parts').append(b)} const r=e.getBoundingClientRect(),m=$('tab-parts').getBoundingClientRect(); b.style.left=clamp(r.left+r.width/2-m.left,42,m.width-42)+'px'; b.textContent=text; clearTimeout(b.t); b.t=setTimeout(()=>{b.remove();bubs.delete(n)},900)}
  /* How loud each part is at this moment, as a share of its fill: from the same picture of loudness as the timeline. Runs only while there's something to see. */
  let beating=false; const loudAt=n=>{const k=Math.floor(pos*10),s=slotOf(n),L=s&&!plain&&pos*RATE>=s.from&&pos*RATE<s.from+s.long?s.live:lives[parts.indexOf(n)];return L&&k<L.loud.length?clamp((L.loud[k]-L.own+24)/26,0,.97):0};
  function beat(){if(beating||!shown()||box.hidden)return;beating=true;let skip=false;const go=()=>{if(!shown()||box.hidden||document.hidden){beating=false;return} if(skip=!skip){requestAnimationFrame(go);return} if(playing)follow(); if(live?.mix)liveNow(); let still=true,most=0; // thirty times a second is enough for this
      box.querySelectorAll('.pad').forEach(e=>{const n=chans[e.dataset.p],i=e.firstElementChild.firstElementChild,a=master(n),v=living(n)?live.state==='rec'?clamp((mic?.peak||0)*1.4,0,.97):0:!playing?0:a?masterOff?0:most:level(n).vol?loudAt(n):0,z=Math.max(v,(i.was||0)-.06);if(!a&&v&&!isNew(n)&&!living(n))most=Math.max(most,Math.min(.97,v*high(read(n).vol)/high(0)));if(z!==i.was){i.was=z;i.style.transform=`scale${e.classList.contains('h')?'X':'Y'}(${z.toFixed(3)})`}if(z)still=false});
      if(still&&!playing&&!live){beating=false;return} requestAnimationFrame(go)};requestAnimationFrame(go)}

  /* ---- an effect's simple page: a picture and big knobs. The advanced one is desk.js ---- */
  function drawPage(){
    const n=fxOf,f=eff,p=$('fxpage'); p.hidden=false;box.hidden=true;p.style.setProperty('--c',master(n)?'#e6e8eb':hue(n));
    const pw=el('button',{className:'pw',ariaLabel:FN[f]+' on or off',onclick:()=>{power(n,f);paint()}}), pic=el('canvas',{className:'pic',ariaLabel:'What '+FN[f]+' does here'}), kns=el('div',{className:'kns'});
    p.replaceChildren(el('div',{className:'fxline'},segs('Which effect',FXS,f,v=>openPage(n,v)),segs('How much',[['simple','Simple'],['full','Advanced']],'simple',v=>{if(v==='full'){pages[f]='full';remember('fxpages',pages);openPage(n,f)}}),pw),el('div',{className:'body'},pic,kns));
    kns.innerHTML=amounts(n,f,true).map(k=>`<div class="kn" data-k="${k}" role="slider" tabindex="0" aria-label="${AMT[k].name}" aria-valuemin="${AMT[k].lo}" aria-valuemax="${AMT[k].hi}"><span class="soft">${AMT[k].name}</span><i></i><b class="num"></b></div>`).join('')||`<p class="soft">This part uses the ${graphic(n)}-band EQ, which is on the Advanced page.</p>`; faces(); Desk.only(f,pic);
  }
  function faces(){if(fxOf===null||$('fxpage').hidden)return;const p=$('fxpage'),lit=fxOn(fxOf,eff);press(p.querySelector('.pw'),lit);p.classList.toggle('byp',!lit&&!(master(fxOf)&&eff==='verb'));p.querySelectorAll('.kn').forEach(e=>{const k=e.dataset.k,v=amt(fxOf,k);e.classList.toggle('sel',isGot(fxOf,k));e.querySelector('i').style.setProperty('--p',partOf(k,v));e.querySelector('b').textContent=amtSay(k,v);e.setAttribute('aria-valuenow',v);e.setAttribute('aria-valuetext',amtSay(k,v))});if(eff==='verb')Desk.reshape()}

  /* ---- fingers ----
     What a touch means is settled once, by the first SLOP points of movement, and holds until the finger lifts. 0 dB and home for pan are CATCH points wide, so the finger stops there for a moment, without a jump in or out.
     FXT: points of travel for a whole amount on a pad; KNT: on a knob; TWIST: degrees for two fingers. */
  const SLOP=6, HOLD=450, CATCH=14, PAN=1.1, FXT=100, KNT=170, TWIST=270, BACK=900, SOON=300, wideAt=(v,z)=>v<z?v:v>z?v+CATCH:z+CATCH/2, thinAt=(u,z)=>u<=z?u:u>=z+CATCH?u-CATCH:z;
  function letGo(){hands.forEach(h=>clearTimeout(h.timer));hands.clear();touches.forEach(t=>clearTimeout(t.timer));touches.clear();btns.clear();duo=null;late=false;rest6()}
  function settle(){if(late&&!busyNow()){late=false;draw()}else paint();rest6()}
  function setHand(h){const m=change(h.n);was.delete(h.n);if(h.mode==='vol'){const v=thinAt(h.u,h.z);h.raw=v/h.size;m.vol=v===h.z?0:clamp(low(h.raw),-40,TOP);bubble(h.n,dB(m.vol))}else{m.pan=Math.round(thinAt(h.u,h.z)/PAN)-100;bubble(h.n,panned(m.pan))}mixNow();keep()}
  /* What a finger is on: which area, 0 to 5, or upright the − and + at the ends; in Take, which take; with one effect on, 'on', which amount, or 'full'. */
  function spotAt(f,n,x,y){const r=f.getBoundingClientRect(),hz=f.classList.contains('h'),w=asks(),fx=w==='fx',m=fx&&!eff?3:w==='take'?offers(n).length+1:6,e=hz&&!w?46:0;if(e&&x<r.left+e)return 'dn';if(e&&x>r.right-e)return 'up';const p=hz?(x-r.left-e)/(r.width-2*e):(y-r.top)/r.height;if(fx&&eff)return p<1/6?'on':p>=5/6?'full':amounts(n).length?Math.floor((p-1/6)*1.5*amounts(n).length):'none';return isNew(n)?+(p>=.5):clamp(Math.floor(p*m),0,m-1)}
  function doIt(k,n){
    if(k==='dn'||k==='up'){was.delete(n);const m=change(n);m.vol=clamp(m.vol+(k==='up'?1:-1),-40,TOP);mixed();return}
    if(k==='reset')reset(n);else if(k==='fx')keepKind('fx');else if(k==='solo')soloed(n);
    else if(k==='mute'){if(master(n)){masterOff=!masterOff;mixNow();paint()}else{const m=change(n);m.off=!m.off;mixed()}}
    else if(k==='arm'){if(!master(n))ready(n);else if(my.solo){const l=['silent','low','mid'];setRest(l[(l.indexOf(rest)+1)%3])}}
    else if(k==='take'){if(master(n)){if(theirs.length)$('original').onclick()}else{const l=offers(n);if(l.length)pick(n,l[(l.indexOf(usedTake(n)||null)+1)%l.length])}}
  }
  const pick=(n,t)=>{if(review)leaveTake();if((usedTake(n)||null)!==t)useTake(n,t)};
  function tapFx(n,at){if(!eff){keepKind('fx',FXS[at][0]);return}if(at==='full')openPage(n,eff);else if(at==='on'&&!(master(n)&&eff==='verb'))power(n,eff);else if(at==='none')say('The '+graphic(n)+'-band EQ is on its full page')}
  function tapPad(h){
    const {n,at}=h,w=asks(); if(Date.now()-doneT<300||live)return; if(isNew(n)){if(at){arm=null;draw()}else{const v=askName(recName||'');if(v){recName=v;draw()}}return}
    if(w){if(w==='fx')tapFx(n,at);else if(w==='take'&&!master(n)){const l=offers(n);if(at>=l.length)openTakesOf(n);else pick(n,l[at])}else if(signOf(w,n))doIt(w,n);return}
    if(at==='dn'||at==='up')return doIt(at,n); const k=areas.order[at]; if(h.open||areas.always.includes(k))doIt(k,n);else{open=true;paint()} // an area that always shows works at once, and leaves the others hidden
  }
  box.addEventListener('pointerdown',e=>{
    const f=e.target.closest('.pad'); if(!f||e.button||inFx()||busy||!e.isPrimary&&touches.size) return; if(e.isPrimary&&hands.size){letGo();paint()} const n=chans[f.dataset.p]; if([...hands.values()].some(h=>h.n===n)) return;
    const m=read(n), h={n,f,at:spotAt(f,n,e.clientX,e.clientY),open:all6(),hz:f.classList.contains('h'),x:e.clientX,y:e.clientY,t:Date.now(),mode:null,still:true,seen:[],before:photo(n)}; hands.set(e.pointerId,h); clearTimeout(fadeT); f.classList.add('touch'); try{f.setPointerCapture(e.pointerId)}catch(_){}
    if(isNew(n))return; h.timer=setTimeout(()=>{if(h.mode||!h.still||live)return; if(asks()){h.mode='held';stepBack();doneT=0;return} const k=areas.order[h.at];
      if(!h.open&&!areas.always.includes(k)){if(master(n)||h.at==='dn'||h.at==='up')return;h.mode='held';alone(n);return} if(!k||master(n)&&(k==='arm'||k==='take'))return; h.mode='held'; keepKind(k);doneT=0},HOLD)});
  addEventListener('pointermove',e=>{
    const h=hands.get(e.pointerId); if(!h) return; const dx=e.clientX-h.x, dy=h.y-e.clientY, m=read(h.n);
    if(!h.mode){const d=Math.hypot(dx,dy);if(d>4)h.still=false;if(d<SLOP)return;if(isNew(h.n)){h.mode='none';return}const along=Math.abs(h.hz?dx:dy),across=Math.abs(h.hz?dy:dx);h.mode=across>along*1.2?h.hz||master(h.n)?'none':'pan':'vol';
      const r=h.f.getBoundingClientRect();h.size=h.hz?r.width:r.height;h.z=h.mode==='vol'?high(0)*h.size:(home(h.n)+100)*PAN;h.top=(h.mode==='vol'?h.size:200*PAN)+CATCH;h.u=wideAt(h.mode==='vol'?high(m.vol)*h.size:(m.pan+100)*PAN,h.z);h.last=h.mode==='pan'||h.hz?dx:dy;h.seen.push([Date.now(),h.u]);return}
    if(h.mode==='held'||h.mode==='none')return; const p=h.mode==='pan'||h.hz?dx:dy; h.u=clamp(h.u+p-h.last,0,h.top);h.last=p;h.seen.push([Date.now(),h.u]);if(h.seen.length>90)h.seen.splice(0,30);setHand(h);paint()});
  /* Lifting moves a finger a little: if it had been resting, that last bit is taken back. */
  function steady(h,set=setHand,most=8){const now=Date.now(),then=t=>h.seen.findLast(s=>s[0]<=t)?.[1],a=then(now-300),b=then(now-100);if(a===undefined||Math.abs(a-b)>3||h.u===b||Math.abs(h.u-b)>most)return;h.u=b;set(h)}
  for(const w of ['pointerup','pointercancel']) addEventListener(w,e=>{
    const h=hands.get(e.pointerId); if(!h) return; hands.delete(e.pointerId);clearTimeout(h.timer);h.f.classList.remove('touch'); const moved=h.mode==='vol'||h.mode==='pan';
    if(w==='pointercancel'){if(moved)putBack(h.before)}else if(moved&&h.seen.length>1)steady(h);else if(!h.mode&&Date.now()-h.t<HOLD)tapPad(h); settle()});
  /* ONE EFFECT ON EVERY PAD, and its page. Tap to select a thing, drag to change a thing. Every finger is on a control, on a button (tabs, trail, playing buttons: they stay buttons and never count), or in a free place:
     one finger on a control changes that one, and selects it; in a free place it changes the selected one, up or right for more; two fingers anywhere turn the selected one.
     With nothing selected they are two controls at once, unless both are in one pad or round one knob: then they turn what's in the middle between them. What a finger did in its first SOON ms to another control is taken back when a second one makes it a twist.
     When one finger of a twist lifts, the other is dead until it lifts too, so nothing moves on the way out. */
  const way=(n,k,T)=>{const {two}=AMT[k],z=T/2,v=partOf(k,amt(n,k))*T;return {n,k,T,two,z,top:T+(two?CATCH:0),u:two?wideAt(v,z):v,seen:[]}}, walk1=m=>setAmt(m.n,m.k,fromPart(m.k,(m.two?thinAt(m.u,m.z):m.u)/m.T)), along=(m,d)=>{m.u=clamp(m.u+d,0,m.top);m.seen.push([Date.now(),m.u]);if(m.seen.length>90)m.seen.splice(0,30);walk1(m);paint()};
  function under(e){if(e.target.closest('button,a,input,.over'))return null;const k=e.target.closest('.kn'),f=e.target.closest('.pad');if(k)return {kind:'amt',n:fxOf,k:k.dataset.k,knob:true};if(f){const n=chans[f.dataset.p],at=spotAt(f,n,e.clientX,e.clientY);return typeof at==='number'?{kind:'amt',n,k:amounts(n)[at],f}:{kind:at,n,f}}return {kind:e.target.closest('#got')?'got':'free'}}
  function between(a,e){const x=(a.nx+e.clientX)/2,y=(a.ny+e.clientY)/2;if(fxOf!==null){const far=k=>{const r=k.querySelector('i').getBoundingClientRect();return Math.hypot(r.left+r.width/2-x,r.top+r.height/2-y)},k=[...document.querySelectorAll('.kn')].sort((p,q)=>far(p)-far(q))[0];return k&&far(k)<120?{n:fxOf,k:k.dataset.k}:null}
    const f=e.target.closest('.pad');if(!f||a.f!==f)return null;const l=amounts(a.n),at=spotAt(f,a.n,x,y),k=at==='on'?l[0]:at==='full'?l.at(-1):l[at];return k?{n:a.n,k}:null}
  const angle=({a,b})=>Math.atan2(b.ny-a.ny,b.nx-a.nx)*180/Math.PI;
  $('player').addEventListener('pointerdown',e=>{
    if(e.isPrimary&&(touches.size||btns.size)){letGo();paint()} if(!inFx()||e.button||busy) return; const w=under(e), now=Date.now();
    if(!w){btns.add(e.pointerId);touches.forEach(t=>{if(!t.mode){t.mode='dead';clearTimeout(t.timer)}});return} if(duo||btns.size) return;
    const t={...w,x:e.clientX,y:e.clientY,nx:e.clientX,ny:e.clientY,t:now,mode:null,still:true,sel0:chosen}, live1=[...touches.values()].filter(o=>o.mode!=='dead'&&o.mode!=='held'); touches.set(e.pointerId,t); try{$('player').setPointerCapture(e.pointerId)}catch(_){}
    if(live1.length===1){const o=live1[0],s=o.sel0,own=o.mode==='drag'&&s&&o.m.n===s.n&&o.m.k===s.k,soon1=!o.mode||o.mode==='none'||now-o.t<SOON,g=own||s&&soon1?s:!s&&soon1?between(o,e):null;
      if(g){if(o.mode==='drag'&&!own)putBack(o.before);clearTimeout(o.timer);o.mode=t.mode='twist';chosen={n:g.n,k:g.k};duo={a:o,b:t,m:way(g.n,g.k,TWIST),before:own?o.before:photo(g.n),sum:0,go:false};duo.last=angle(duo);paint();return}}
    if(w.f)t.timer=setTimeout(()=>{if(t.mode||!t.still||touches.size>1)return;t.mode='held';keepKind('fx');doneT=0},BACK)});
  addEventListener('pointermove',e=>{
    const t=touches.get(e.pointerId); if(!t) return; t.nx=e.clientX;t.ny=e.clientY;
    /* the first 5 degrees decide nothing, so two fingers can land without a jump; too close together, the angle means nothing */
    if(duo&&(t===duo.a||t===duo.b)){const a=angle(duo);let d=a-duo.last;d-=360*Math.round(d/360);duo.last=a;if(Math.hypot(duo.a.nx-duo.b.nx,duo.a.ny-duo.b.ny)<24)return;if(duo.go){along(duo.m,d);return}duo.sum+=d;if(Math.abs(duo.sum)>=5)duo.go=true;return}
    const dx=t.nx-t.x,dy=t.y-t.ny; if(!t.mode){const d=Math.hypot(dx,dy);if(d>4)t.still=false;if(d<SLOP)return;clearTimeout(t.timer);const flat=Math.abs(dx)>Math.abs(dy),pad=t.kind==='amt'&&!t.knob,one=pad&&amounts(t.n).length===1,hz=t.f?.classList.contains('h'),g=t.kind==='amt'?t:chosen;
      t.flat=pad?one&&hz:flat;if(!g||pad&&(t.flat?Math.abs(dy)>Math.abs(dx)*1.2:Math.abs(dx)>Math.abs(dy)*1.2)){t.mode='none';return}
      const r=one&&t.f.getBoundingClientRect();t.mode='drag';t.before=photo(g.n);t.m=way(g.n,g.k,one?hz?r.width:r.height:pad?FXT:KNT);t.last=t.flat?dx:dy;chosen={n:g.n,k:g.k};t.m.seen.push([Date.now(),t.m.u]);paint();return}
    if(t.mode!=='drag')return; const p=t.flat?dx:dy;along(t.m,p-t.last);t.last=p});
  for(const w of ['pointerup','pointercancel']) addEventListener(w,e=>{
    btns.delete(e.pointerId); const t=touches.get(e.pointerId), no=w==='pointercancel'; if(!t) return; touches.delete(e.pointerId);clearTimeout(t.timer);
    if(duo&&(t===duo.a||t===duo.b)){const o=t===duo.a?duo.b:duo.a;if(no)putBack(duo.before);else if(duo.go)steady(duo.m,walk1,12);o.mode='dead';duo=null}
    else if(t.mode==='drag'){if(no)putBack(t.before);else steady(t.m,walk1)}
    else if(!t.mode&&!no&&Date.now()-t.t<600&&Date.now()-doneT>=300&&inFx()){if(t.kind==='amt')tapAmt(t.n,t.k);else if(t.kind==='got'){const g=chosen||Date.now()-tapped.t<350&&tapped;if(g)tapAmt(g.n,g.k)}else if(t.f)tapFx(t.n,t.kind)}
    settle()});
  /* or an iPhone would start choosing text, or bring up its own menu, under a finger that rests */
  $('player').addEventListener('touchstart',e=>{if(e.cancelable&&(e.target.closest('.pad')||inFx()&&!e.target.closest('button,input')))e.preventDefault()},{passive:false}); box.addEventListener('contextmenu',e=>e.preventDefault());

  /* ---- the keyboard's way: arrows for level, with Shift for pan; Enter: mute, or what's kept, with Shift alone; Tab goes through the areas; Escape goes back ---- */
  const DIR={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}, nudge=(n,k,d)=>setAmt(n,k,AMT[k].log?fromPart(k,clamp(partOf(k,amt(n,k))+d*.02,0,1)):amt(n,k)+d);
  box.addEventListener('focusin',e=>{if(e.target.closest('.ar')&&tabbing&&!asks()){open=true;paint();rest6()}});
  box.addEventListener('click',e=>{const b=e.target.closest('[data-do]');if(b&&!e.detail)doIt(b.dataset.do,chans[b.closest('.pad').dataset.p])}); // a finger or mouse is dealt with above
  box.addEventListener('keydown',e=>{const f=e.target.closest('.pad'),d=DIR[e.key];if(!f||e.target!==f||!d&&e.key!=='Enter')return;const n=chans[f.dataset.p],w=asks();e.preventDefault();e.stopPropagation();if(live)return;if(isNew(n)){if(e.key==='Enter')tapPad({n,at:0});return}
    if(d&&eff&&chosen)nudge(chosen.n,chosen.k,d);else if(e.key==='Enter'){if(w==='fx'){if(eff)openPage(n,eff);return}if(w)return tapPad({n,at:0});e.shiftKey?alone(n):doIt('mute',n);return}else if(e.shiftKey){if(!master(n)){was.delete(n);change(n).pan=clamp(read(n).pan+d*5,-100,100);mixed()}}else{doIt(d>0?'up':'dn',n);return} paint()});
  $('fxpage').addEventListener('keydown',e=>{const k=e.target.closest('.kn')?.dataset.k,d=DIR[e.key];if(!k||!d)return;e.preventDefault();e.stopPropagation();chosen={n:fxOf,k};nudge(fxOf,k,d);paint()});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&shown()&&asks()&&Date.now()-doneT>60&&!document.querySelector('.over:not([hidden]),#sheet:not([hidden])'))stepBack()});
  $('trail').onclick=e=>{const b=e.target.closest('[data-lay]');if(b&&!(e.detail&&Date.now()-doneT<300)){layer(+b.dataset.lay);draw()}};

  /* ---- recording from the mixer ---- */
  function ready(n){
    if(live||busy)return; if(review)leaveTake(); const first=!arm; arm=arm===n?null:n; choosing=false; clearLine();
    if(arm){recPart=arm;guide.on=false;if(first&&!where)recRange=settings.loop?picked()>=0?'sec':'loop':secs().length>1?'sec':'all'} // the loop, or the section you're in, until you choose
    draw();
  }
  /* The red button, beside Play: always there on its side; upright once a part is ready, in the place it has on Record. While recording it's Stop. */
  function red(){
    const here=on()&&tab==='parts', d=$('deck'), P=$('player').classList; P.toggle('reds',here&&(lying.matches||!!arm||choosing||!!live)); P.toggle('taping',here&&!!live); if(!here)return; press($('mixnew'),arm===NEW);
    let b=d.querySelector('#rec'); if(!b?.mixer){b?.remove();b=el('button',{id:'rec',onclick:press2},el('i'));b.mixer=true;d.append(b)}
    b.className='recbtn'+(live?' stop':''); b.disabled=busy&&!live||live?.state==='saving'; b.setAttribute('aria-label',live?'Stop':arm?'Record '+padName(arm)+', '+(rangeNow()?.label||'from the start'):'Record: which part?');
  }
  function press2(){
    if(live){live.stop=['mic','count'].includes(live.state)?'cancel':'stop';return} if(Jog.recent()||busy)return;
    if(!arm){leavePage();lock=eff=chosen=null;open=false;choosing=!choosing;draw();return} const n=arm; leavePage();lock=eff=chosen=null;open=choosing=false;clearTimeout(fadeT);clearLine();record(n,lying.matches);
  }
  /* How much of the song: the section, your loop or all of it. A tap goes to the next. */
  function spot(){put($('mixspot'),`<i class="reddot"></i><span>${safe(rangeNow()?.label||'From the start')}</span>`);$('mixspot').setAttribute('aria-label','Record: '+(rangeNow()?.label||'from the start')+'. Change it')}
  setInterval(()=>{if(shown()&&!live)spot()},400); // the section changes as the song goes on
  $('mixspot').onclick=()=>{const l=ranges();if(l.length<2)return;recRange=l[(l.findIndex(r=>r.key===rangeNow().key)+1)%l.length].key;where=true;spot();red()};
  $('mixnew').onclick=()=>ready(NEW); box.addEventListener('click',e=>{if(e.target.closest('[data-new]'))ready(NEW)});
  /* The line at the top: while recording, after a take, and after something was binned (ten seconds; after that it's behind the slider icon). */
  let told=''; const clearLine=()=>{calmed=lastBinned};
  function tell(){
    if(review&&!live&&tab==='parts'&&(!takes.includes(review.take)||!review.take.used))leaveTake();
    const e=$('mixkept'), L=live?.mix?live:null, r=!live&&tab==='parts'&&review, u=!L&&!r&&lastBinned?.song===song.id&&lastBinned!==calmed?lastBinned:null, b=(t,said,go,cls='btn')=>el('button',{className:cls,textContent:t,ariaLabel:said,onclick:go}), key=L?'live'+L.state:r?'kept'+r.take.id+r.take.part+!!r.take.raw+lift(r.take)?.short:u?'bin'+u.takes[0].id+u.words:'';
    e.hidden=!key; $('player').classList.toggle('telling',!!key&&tab==='parts'); if(key===told)return; told=key; clearTimeout(calmT);
    if(L)e.replaceChildren(el('span',{},reddot(),el('b',{textContent:{mic:'Microphone…',count:'Get ready',rec:'Recording',saving:'Keeping it…'}[L.state]}),el('small',{id:'mixtime',className:'num'})),...(L.state==='saving'||L.state==='mic'?[]:[b('Start again','Start again',()=>{L.stop='again'})]),...(L.state==='saving'?[]:[b('Cancel','Cancel: keep nothing',()=>{L.stop='cancel'})]));
    else if(r){const t=r.take;e.replaceChildren(el('span',{},el('b',{textContent:t.raw?'Not saved':`Take ${t.n} kept`}),el('small',{textContent:partLabel(t.part)}),...(lift(t)?[el('small',{id:'mixlevel',className:'lvl '+lift(t).k,ariaLabel:lift(t).long},...lift(t).short.map(x=>el('span',{textContent:x})))]:[])),b('Bin it','Bin this take',async()=>{if(playing)await go(false);leaveTake();await binTake(t);window.draw()},'btn out'),b('Again','Record it again',()=>sameAgain(t,lying.matches)),b('More','Its timing, name and the other takes',()=>openTakesOf(t.part)),b('Done','Done with this take',()=>{if(playing)go(false);leaveTake();window.draw()}))}
    else if(u){e.replaceChildren(el('span',{},el('b',{textContent:u.words})),b('Put it back','Put it back',async()=>{await unbin();draw()}),b('OK','Leave it in the bin',()=>{clearLine();draw()}));calmT=setTimeout(()=>{if(lastBinned===u){clearLine();if(shown())draw()}},10000)}
    else e.replaceChildren();
  }
  /* Every frame while recording here: the count, and how far it is. */
  function liveNow(){
    if(!shown()||!live)return; const L=live, c=$('padcount'), n=L.state==='count'&&L.count||''; c.hidden=!n; if(c.textContent!==String(n))c.textContent=n; beat();
    const t=$('mixtime'); if(t&&L.ts&&L.state==='rec'){const now=Math.max(0,ctx.currentTime-L.ts)*L.speed,w=mmss(now)+(L.open?'':' of '+mmss(L.range.b-L.range.a));if(t.textContent!==w)t.textContent=w}
  }

  /* ---- the sheet behind the dots: how the areas behave, and what has no place on a pad ---- */
  function drawSheet(){
    const o=areas.order, move=(i,d)=>{[o[i],o[i+d]]=[o[i+d],o[i]];saveAreas();drawSheet()}, btn=(label,said,x)=>el('button',{className:'btn',textContent:label,ariaLabel:said,...x});
    $('mixrows').replaceChildren(
      field('While one part is solo, the rest are',segs('The rest',[['silent','Silent'],['low','Low'],['mid','Mid']],rest,v=>{setRest(v);drawSheet()})),
      ...(Learn.group()?[field('Where everybody stands',el('div',{className:'two'},btn('Line up','Line up as usual',{onclick:()=>$('lineup').onclick()}),(b=>{press(b,Learn.turned(true));return b})(btn('Flip','Flip left and right',{onclick:()=>{$('lineflip').onclick();drawSheet()}}))))]:[]),
      ...undoRow(drawSheet), ...(parts.length?[field('Every take of a part: bin, timing, name',el('div',{className:'chips'},...parts.map(n=>{const b=el('button',{className:'btn chip',ariaLabel:'Takes and name: '+nameOf(n),onclick:()=>{$('mixsheet').hidden=true;openTakesOf(n)}},el('i'),el('span',{textContent:nameOf(n)}));b.style.setProperty('--c',hue(n));return b})))]:[]),
      btn('Reset all','Reset all: volume, pan, sound and solo',{id:'mixreset',onclick:()=>{if(confirm('Put volume, pan, sound and solo back for every part of this song?')){was.clear();masterOff=false;$('allback').onclick()}}}),
      field('How long the areas stay after a tap',segs('How long the areas stay',STAY.map(s=>[s,s?s+' s':'Always']),areas.stay,v=>{areas.stay=v;open=false;saveAreas();drawSheet();paint()})),
      field('The areas, from the top. One that always shows works at the first tap',el('div',{id:'arealist'},...o.map((k,i)=>{const always=areas.always.includes(k),b=btn(always?'Always shows':'After a tap',`${KN[k]} always shows`,{onclick:()=>{areas.always=always?areas.always.filter(x=>x!==k):[...areas.always,k];saveAreas();drawSheet();paint()}});press(b,always);b.disabled=!areas.stay;
        return el('div',{className:'areaset k-'+k},el('i'),el('b',{textContent:KN[k]}),btn('↑',KN[k]+' higher',{disabled:!i,onclick:()=>move(i,-1)}),btn('↓',KN[k]+' lower',{disabled:i===5,onclick:()=>move(i,1)}),b)}))));
  }
  $('mixmore').onclick=()=>{$('mixsheet').hidden=false;drawSheet();$('mixdone').focus({preventScroll:true})}; $('mixdone').onclick=$('mixshade').onclick=()=>{$('mixsheet').hidden=true;draw()};
  for(const m of [wide,lying])m.addEventListener('change',letGo);
  wide.addEventListener('change',()=>{if(wide.matches&&tab==='parts'&&(live?.mix||review)){if(live)live.mix=false;tab='record';window.draw()}}); // a tablet turned while recording: the Mac's layout has the rest of it on Record
  return {on,draw,closed,turnTo,easier:simple,paging:()=>fxOf!==null,moveTo:n=>{if(fxOf!==null)fxOf=n},busy:()=>!!busyNow(),home:()=>{if(asks()){layer(0);draw()}},fresh(){letGo();lock=eff=chosen=null;leavePage();open=masterOff=choosing=where=false;arm=null;was.clear()},took(n){if(arm){arm=n;draw()}},live:liveNow,get state(){return {arm,choosing,open,lock,eff,fxOf,chosen,areas,pages,fingers:busyNow()}}};
})();
