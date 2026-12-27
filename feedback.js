'use strict';
/* ---- Feedback: listen to a loop, answer what's asked, on a Mac ----
   Claude puts batches of loops and questions on the Mini (prepare/voices/listen/batch.py; the format is in README.md there). They're pieces of songs, so they come from there each time and are never kept here or in these files.
   Answers go back by themselves. One the Mini hasn't had yet waits on this device ('feedback-unsent') and goes when it can be reached.
   It has a window, a sound output and keys of its own. The song you had open is paused, and stays where it was. */
const Feedback=(()=>{
  const REST=[['Silent',',',0],['Low','.',10**(-18/20)],['Mid','/',10**(-10/20)]], LETTERS='acdfghij', box=$('feedback'), pic=$('fbpic');
  /* An item may also have a version from before (was: as many files again; now: what to call the new one). B goes from one to the other as it plays. */
  let old=true, batches=[], items=[], theirs=[], queue=kept('feedback-unsent')||[], open=false, n=0, playing=false, solo=0, rest=0, boost=6, out=null, master=null, src=[], gains=[], began=0, from=0, turn=0, sound=null, held=null, sending=false, last=0;
  const cache=new Map(), T=s=>mmss(Math.max(0,s)), it=()=>items[n], parts=i=>i?.parts||[], len=()=>it().b-it().a, pos=()=>playing?(from+Math.max(0,out.currentTime-began))%len():from, say=t=>{$('fbsay').textContent=t};
  /* What's been answered: what the Mini has, and what's still on its way there. */
  const notes=()=>{const m=new Map(theirs.map(z=>[z.id,z]));for(const z of queue)if(z.gone)m.delete(z.gone);else m.set(z.id,z);return [...m.values()]};
  const waiting=()=>{const done=new Set(notes().map(z=>z.loop));return items.filter(i=>!done.has(i.id)).length};
  /* ---- the Mini ---- */
  async function look(){
    if(!mini||!wide.matches||document.hidden||live) return; last=Date.now();
    try{
      await send(); const d=await(await ask('/check/batches',8000)).json(), now=it()?.id, was=JSON.stringify(items); batches=d.batches; theirs=d.notes; items=batches.flatMap(b=>b.items);
      if(open&&JSON.stringify(items)!==was){const k=items.findIndex(i=>i.id===now);if(k>=0)n=k;else{halt();playing=false;turn++;from=0;n=0;sound=null;cache.clear()} if(items.length)load(n)?.catch(()=>{})}
    }catch(e){} // no Mini just now: whatever was here stays
    badge(); if(open)draw();
  }
  async function send(){
    if(sending||!queue.length) return; sending=true;
    try{while(queue.length){const z=queue[0],r=await fetch(mini+'/check/notes',{method:'POST',body:JSON.stringify(z),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),cache:'no-store',credentials:'omit'});
      if(r.ok)theirs=await r.json();else if(r.status===400)log('the Mini wouldn’t take an answer: '+JSON.stringify(z).slice(0,200));else throw new Error('the Mini said '+r.status); queue.shift();kept('feedback-unsent',queue)}}
    finally{sending=false}
  }
  async function put(z,word){queue.push(z);kept('feedback-unsent',queue);say(word);draw();badge();try{await send();if(open)draw()}catch(e){say('Kept here: can’t reach the Mini just now. It goes by itself when it can.')}}
  function badge(){
    const w=waiting(), show=!!items.length&&wide.matches; for(const b of [$('fbsongs'),$('fbopen')]) b.textContent=w?`Feedback: ${w} to do`:'Feedback';
    $('fbsongs').hidden=!show; $('fbopen').hidden=!show||!w; $('fbkey').hidden=!show; // in a song, only while something's waiting
  }
  /* ---- the sound: every part from the same moment, round and round ---- */
  function load(i){
    const l=items[i]; if(!l) return null; if(!cache.has(l.id)){const p=Promise.all([...l.files,...(l.was||[])].map(async f=>out.decodeAudioData(await(await ask('/check/'+f,30000)).arrayBuffer())));p.catch(()=>cache.delete(l.id));cache.set(l.id,p)}
    cache.get(l.id).then(b=>{if(open&&it()?.id===l.id&&sound!==b){sound=b;paint()}},()=>{}); // every time, or a loop fetched ahead has no picture when you get to it
    const near=new Set([n-1,n,n+1,n+2,i].map(k=>items[k]?.id)); for(const k of [...cache.keys()])if(!near.has(k))cache.delete(k); return cache.get(l.id);
  }
  function halt(){src.forEach(s=>{try{s.stop()}catch(e){} s.disconnect()});gains.forEach(g=>g.disconnect());src=[];gains=[]}
  const level=k=>{const m=parts(it()).length;if((k>=m)!==(old&&!!it().was))return 0;k%=m;return !solo?1:solo===k+1?10**(boost/20):REST[rest][2]}, mixIt=()=>{gains.forEach((g,k)=>g.gain.setTargetAtTime(level(k),out.currentTime,.008));draw()};
  async function start(p=0){
    if(!it()) return; const me=++turn; halt(); from=p; playing=true; began=out.currentTime+1e6; draw(); out.resume(); let b; try{b=await load(n)}catch(e){if(me===turn&&open){playing=false;say('Can’t reach the Mini. Is Tailscale on?');draw()}return}
    if(me!==turn||!open) return; say(''); began=out.currentTime+.05; b.forEach((x,k)=>{const s=out.createBufferSource(),g=out.createGain();s.buffer=x;s.loop=true;g.gain.value=level(k);s.connect(g).connect(master);s.start(began,Math.min(p,x.duration-.01));src.push(s);gains.push(g)}); load(n+1)?.catch(()=>{});
  }
  function stop(){from=pos();turn++;playing=false;halt();draw()}
  function goTo(i){
    i=Math.max(0,Math.min(items.length-1,i)); if(!it()||i===n) return; const p=playing, same=parts(it()).join(); turn++; halt(); playing=false; from=0; n=i; old=true; sound=null; if(parts(it()).join()!==same) solo=0; say(''); shut();
    if(p)start();else{draw();load(n)?.catch(()=>{})}
  }
  const pick=k=>{if(k>parts(it()).length)return;solo=k===solo?0:k;old=true;mixIt()}; // old: hearing the version from before. Every loop and every part begins with it, so there's something to compare with; B switches
  /* ---- answers ---- */
  let lastId=0; const here=()=>({id:String(lastId=Math.max(Date.now(),lastId+1)),loop:it().id,song:it().song||'',at:+(it().a+pos()).toFixed(2),part:(solo?parts(it())[solo-1]:'All')+(old&&it().was?' (before)':''),rest:solo?REST[rest][0]:''});
  const choices=()=>it().answers?.length?it().answers.slice(0,LETTERS.length).map((a,k)=>[LETTERS[k],a]):[['y','Fine'],['n','Not right']], answer=text=>put({...here(),text},'Saved: '+text);
  /* z: an answer to change. It keeps its id, so it takes the old one's place, with the same part and moment. */
  function write(z){held=z||here();const t=$('fbtext');t.hidden=false;t.value=z?z.text:'';t.focus();t.setSelectionRange(t.value.length,t.value.length)}
  const lastSaid=()=>notes().filter(z=>z.loop===it().id).sort((a,b)=>a.id-b.id).pop(), again=()=>{const z=lastSaid();z?write(z):say('Nothing to change here yet.')};
  function shut(){held=null;$('fbtext').hidden=true;$('fbtext').value='';$('fbtext').blur()}
  $('fbtext').onkeydown=e=>{if(e.isComposing)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();shut()}if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const t=$('fbtext').value.trim(),z=held;shut();if(t)put({...z,text:t.slice(0,4000)},'Saved: '+t)}};
  /* ---- the screen ---- */
  const key=(k,t,on,onclick)=>{const b=el('button',{className:'btn',onclick:()=>{onclick();b.blur()}},el('kbd',{textContent:k}),t);if(on!==null)press(b,on);return b};
  function draw(){
    if(!open) return; const l=it(), all=notes(), w=waiting(); $('fbcount').textContent=!items.length?'':w?`${w} of ${items.length} to do`:'All answered'; $('fbmain').hidden=!l; $('fbnone').hidden=!!l; if(!l){$('fblist').replaceChildren();return}
    $('fbtitle').textContent=(l.song||l.name||'')+', '+T(l.a)+' to '+T(l.b); $('fbask').replaceChildren(...(l.ask||[]).map(q=>el('li',{textContent:q})));
    $('fbplay').replaceChildren(el('kbd',{textContent:'Space'}),playing?'Stop':'Play'); $('fbstate').textContent=solo?`${parts(l)[solo-1]}, the rest ${REST[rest][0].toLowerCase()}, ${sign(boost)} dB`:'All parts';
    $('fbparts').replaceChildren(...['All',...parts(l)].map((p,k)=>key(k,p,solo===k,()=>pick(k)))); $('fbrest').hidden=!solo; $('fbrest').replaceChildren(...REST.map((r,k)=>key(r[1],'The rest '+r[0].toLowerCase(),rest===k,()=>{rest=k;mixIt()})));
    $('fbanswers').replaceChildren(...choices().map(([k,t])=>key(k.toUpperCase(),t,null,()=>answer(t))),key('T','Type a note',null,()=>write()),...(lastSaid()?[key('E','Edit the last one',null,again)]:[]));
    $('fbflip').hidden=!l.was; if(l.was){$('fbflip').replaceChildren(el('kbd',{textContent:'B'}),old?'Hearing: before':'Hearing: '+(l.now||'after'));press($('fbflip'),old)}
    const rows=[]; let k=0; for(const b of batches){if(b.title)rows.push(el('h3',{textContent:b.title}));let of='';for(const q of b.items){const i=k++;if((q.song||'')!==of){of=q.song||'';rows.push(el('h4',{textContent:of}))}
      const c=all.filter(z=>z.loop===q.id).length,r=el('button',{className:'fbrow',onclick:()=>{goTo(i);r.blur()}},el('span',{className:'num',textContent:T(q.a)}),el('span',{textContent:q.name||''}),el('i',{textContent:c?c>1?'✓ '+c:'✓':'',ariaLabel:c?'answered':''}));if(i===n)r.setAttribute('aria-current','true');rows.push(r)}} $('fblist').replaceChildren(...rows); $('fblist').querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});
    $('fbsaid').replaceChildren(...all.filter(z=>z.loop===l.id).map(z=>el('li',{},el('span',{className:'soft num',textContent:T(z.at)+' '+z.part}),el('span',{textContent:z.text}),...(queue.some(q=>q.id===z.id)?[el('span',{className:'soft',textContent:'(on its way)'})]:[]),el('button',{className:'link',textContent:'Edit',onclick:()=>write(z)}),el('button',{className:'link',textContent:'Take back',onclick:()=>put({gone:z.id},'Taken back.')}))));
    paint();
  }
  /* The loop: the part you're hearing, the yellow areas to listen to hardest, and any marks (section starts, words). */
  function paint(){
    if(!open||!it()) return; const l=it(), r=pic.getBoundingClientRect(), d=Math.min(3,devicePixelRatio||1), W=r.width, H=r.height, g=pic.getContext('2d'); if(!W) return; pic.width=Math.round(W*d); pic.height=Math.round(H*d); g.setTransform(d,0,0,d,0,0);
    const x=t=>(t-l.a)/len()*W; g.fillStyle='rgba(232,182,76,.28)'; for(const [a,b] of l.hot||[]) g.fillRect(x(a),0,Math.max(2,x(b)-x(a)),H);
    if(sound){const m=l.files.length,now=old&&l.was?sound.slice(m):sound.slice(0,m),use=solo&&now[solo-1]?[now[solo-1]]:now,data=use.map(b=>b.getChannelData(0)),N=Math.round(len()*RATE),v=[];let top=1e-4;for(let i=0;i<W;i+=3){const a=Math.floor(i/W*N),z=Math.min(N,Math.floor((i+3)/W*N));let m=0;for(const c of data)for(let j=a;j<z;j+=7)m=Math.max(m,Math.abs(c[j]||0));v.push(m);top=Math.max(top,m)} g.fillStyle='#4fc3a1';v.forEach((m,i)=>{const h=Math.max(1,m/top*(H-30));g.fillRect(i*3,(H-h)/2+6,2,h)})}
    g.font='600 13px -apple-system,system-ui,sans-serif'; for(const [t,word] of l.marks||[]){g.fillStyle='#e6e8eb';g.fillRect(x(t),0,1.5,H);g.fillText(word,Math.min(x(t)+5,W-g.measureText(word).width-3),13)}
  }
  function tick(){if(!open)return;if(it()){const p=pos();$('fbnow').style.left=100*p/len()+'%';$('fbtime').textContent=T(it().a+p)}requestAnimationFrame(tick)}
  const seek=e=>{const r=pic.getBoundingClientRect(),t=Math.max(0,Math.min(.999,(e.clientX-r.left)/r.width))*len();if(playing)start(t);else from=t}; pic.onpointerdown=e=>{e.preventDefault();if(it())seek(e)};
  /* ---- opening and closing ---- */
  function show(){
    if(open||live||!wide.matches) return; quietSong(); hushNote(); open=true; box.hidden=false;
    out=new AudioContext({sampleRate:RATE}); master=out.createGain(); master.connect(out.destination); playing=false; from=0; sound=null; solo=0; old=true; const done=new Set(notes().map(z=>z.loop)), k=items.findIndex(i=>!done.has(i.id)); n=k<0?0:k; say(''); shut(); draw(); requestAnimationFrame(tick); if(it())load(n)?.catch(()=>say('Can’t reach the Mini. Is Tailscale on?')); look(); log('feedback opened: '+waiting()+' to do'); box.focus({preventScroll:true});
  }
  function close(){if(!open)return;turn++;halt();playing=false;open=false;shut();box.hidden=true;cache.clear();sound=null;const o=out;out=null;o?.close().catch(()=>{});badge()}
  const jog=s=>{const t=Math.max(0,pos()+s)%len();if(playing)start(t);else{from=t;draw()}}, loud=d=>{boost=Math.max(-12,Math.min(18,boost+d));mixIt()};
  const DO={' ':()=>playing?stop():start(from),Enter:()=>start(0),ArrowUp:()=>goTo(n-1),ArrowDown:()=>goTo(n+1),ArrowLeft:()=>jog(-1),ArrowRight:()=>jog(1),t:()=>write(),e:()=>again(),b:()=>{if(it().was){old=!old;mixIt()}},0:()=>pick(0),'+':()=>loud(3),'=':()=>loud(3),'-':()=>loud(-3)};
  REST.forEach((r,k)=>DO[r[1]]=()=>{rest=k;mixIt()}); for(let k=1;k<10;k++)DO[k]=()=>pick(k);
  /* Before the player's own keys and the section editor's, so none of them hear anything while this is open. (This file is loaded before edit.js.) */
  addEventListener('keydown',e=>{
    if(e.isComposing) return; const k=e.key.length===1?e.key.toLowerCase():e.key, at=e.target.closest?.('button,input,select,textarea'), plainKey=!e.metaKey&&!e.ctrlKey&&!e.altKey;
    if(!open){if(k==='f'&&plainKey&&!e.repeat&&items.length&&wide.matches&&!live&&!(at?.matches('textarea,select,input:not([type=range]):not([type=checkbox])'))&&!document.querySelector('#sheet:not([hidden]),.over:not([hidden]),#editor:not([hidden]),#wordsheet:not([hidden])')){e.preventDefault();e.stopImmediatePropagation();show()}return}
    if(e.target===$('fbtext')) return; if(e.key==='Tab'){tabbing=true;e.stopImmediatePropagation();return} e.stopImmediatePropagation(); if(!plainKey) return; if(k==='Escape'){e.preventDefault();close();return} if(tabbing&&at&&(k===' '||k==='Enter')) return;
    const f=it()&&(DO[k]||choices().filter(c=>c[0]===k).map(c=>()=>answer(c[1]))[0]); if(!f) return; e.preventDefault(); if(e.repeat&&k!=='ArrowLeft'&&k!=='ArrowRight') return; f();
  },true);
  for(const [id,k] of [['fbplay',' '],['fbagain','Enter'],['fbback','ArrowLeft'],['fbon','ArrowRight'],['fbprev','ArrowUp'],['fbnext','ArrowDown'],['fbflip','b']]) $(id).onclick=()=>{if(it())DO[k]();$(id).blur()};
  $('fbdone').onclick=close; $('fbsongs').onclick=$('fbopen').onclick=()=>{show()}; addEventListener('resize',()=>{badge();paint()}); setInterval(()=>{if(Date.now()-last>(queue.length?9000:55000))look()},5000); document.addEventListener('visibilitychange',()=>{if(!document.hidden)look()}); wide.addEventListener('change',look); badge(); look();
  return {look,show,close,get now(){return {open,n,playing,solo,rest,boost,items,old,queue,notes:notes(),pos:it()&&open?pos():0,gains:gains.map(g=>+g.gain.value.toFixed(3)),src:src.length}}};
})();
