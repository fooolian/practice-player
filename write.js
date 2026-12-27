/* ---- writing the words, in the panel itself ----
   Edit words turns the list into lines you can type in. The music carries on, and nothing here moves it, except clicking a line's time.
   Every change goes straight into my.lyrics (store), so there's nothing to save and nothing to lose; Undo takes it back. A line keeps its time however you reword it; a new one has none until it's timed.
   'near' is where the music was when a line was put in: not its time, only where to start listening when you come to time it. It's kept while the song is open, never stored.
   While you're in a line the list never scrolls by itself. Otherwise it follows the music, as it does when you're only reading. */
const Writing=(()=>{
  const box=$('wordlist'), head=el('div',{id:'wordhead'}), TYPICAL=4;
  let on=false, id=null, lines=[], only=null, saved='', lastKey=0, were=[], again=[], kept=[], kind='', keyAt=0, n=0, about=[], here=-2, seenAt=-2, upNow=false; const nears=new Map();
  const plain=w=>JSON.stringify(w.map(l=>[l.a,l.text.trim()])), filled=()=>lines.filter(l=>l.text.trim()), field=()=>on&&lines.find(l=>l.t===document.activeElement)||null;
  /* ---- the lines on the screen ---- */
  function make({a=null,text='',near=null,id=++n}={}){
    const l={id,a,text,near}; l.t=el('textarea',{className:'wt',rows:1,value:text,ariaLabel:'A line of the words',spellcheck:false}); l.t.setAttribute('autocapitalize','sentences'); l.t.setAttribute('enterkeyhint','enter');
    l.c=el('button',{className:'wc num',tabIndex:-1,onclick:()=>{if(l.a!==null)toLine(l.a);else timeThose(filled().indexOf(l))},onmousedown:e=>e.preventDefault()}); l.row=el('div',{className:'wl'},l.c,l.t);
    l.t.oninput=()=>typed(l); l.t.onpaste=e=>pasted(e,l); l.t.onfocus=()=>{if(l!==only)only=null;fit()}; l.t.onblur=()=>{setTimeout(()=>{if(on)fit()})};
    l.t.addEventListener('beforeinput',e=>{if(e.inputType==='historyUndo'||e.inputType==='historyRedo'){e.preventDefault();e.inputType==='historyUndo'?undo():redo()}}); return l;
  }
  function grow(...ls){for(const l of ls)l.t.style.height='auto';const h=ls.map(l=>l.t.scrollHeight);ls.forEach((l,i)=>l.t.style.height=h[i]+'px')}
  /* Puts the rows in order without lifting the ones that stay: taking a line you're typing in off the page, even for a moment, would close the iPhone's keyboard. */
  function rows(to,caret){
    head.remove(); const keep=new Set(lines.map(l=>l.row)); let at=box.firstChild; const fresh=[]; while(at&&!keep.has(at))at=at.nextSibling;
    for(const l of lines){if(l.row===at){do at=at.nextSibling;while(at&&!keep.has(at))}else{box.insertBefore(l.row,at);fresh.push(l)}}
    if(to){to.t.focus({preventScroll:true});if(caret!==undefined)to.t.setSelectionRange(caret,caret)}
    for(const r of [...box.children])if(!keep.has(r))r.remove(); box.append(head); return fresh;
  }
  const clocks=()=>{for(const l of lines){const t=l.a===null?'–:––':mmss(l.a);if(l.c.textContent!==t)l.c.textContent=t;l.c.ariaLabel=l.c.title=l.a===null?'No time yet. Time it':'Go to '+t;l.row.classList.toggle('untimed',l.a===null)}};
  /* Roughly when each line comes: its own time, or a guess from its neighbours for one without. Only for the marker, and for where new lines go. */
  function guess(){
    const T=lines.map(l=>l.a??l.near), gaps=lines.map((l,i)=>i&&l.a!==null&&lines[i-1].a!==null?l.a-lines[i-1].a:0).filter(g=>g>.5&&g<12).sort((a,b)=>a-b), usual=gaps[gaps.length>>1]||TYPICAL;
    for(let i=0;i<T.length;i++){if(T[i]!==null)continue;let q=i;while(q<T.length&&T[q]===null)q++;const end=T[q]??length,m=q-i,p=i?T[i-1]:null,step=Math.min(usual,Math.max(.1,(end-(p??0))/(m+1)));for(let k=0;k<m;k++)T[i+k]=p===null?end-(m-k)*step:p+(k+1)*step;i=q-1}
    about=T;
  }
  /* The line being sung, and a small arrow beside it that moves down as the music goes on. */
  function mark(force){
    if(!on) return; const t=singing(), r=about.findLastIndex(g=>g<=t+.03); if(r!==here||force){here=r;lines.forEach((l,i)=>{l.row.classList.toggle('now',i===r);l.t.ariaCurrent=i===r?'true':null})}
    const e=lines[Math.max(0,r)]?.row; if(!e) return; const next=about.slice(r+1).find(g=>g>t)??length, y=r<0?0:e.offsetTop+Math.min(1,Math.max(0,(t-about[r])/Math.max(.1,next-about[r])))*Math.max(0,e.offsetHeight-14); head.style.transform=`translateY(${y.toFixed(1)}px)`;
    const top=e.offsetTop-box.scrollTop, seenNow=top>-4&&top+e.offsetHeight<box.clientHeight+4;
    if(!field()&&(force||r!==seenAt&&Date.now()-letGo>4000)) box.scrollTo({top:e.offsetTop-box.clientHeight*.38+e.offsetHeight/2,behavior:force||matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}); seenAt=r;
    if($('wordfind').hidden!==(seenNow||!filled().length)) $('wordfind').hidden=seenNow||!filled().length;
  }
  /* Brings a line into view by moving the list as little as it takes. */
  function show(l){const y=l.row.offsetTop-box.scrollTop,h=l.row.offsetHeight,m=Math.min(30,box.clientHeight/5);if(y<m)box.scrollTop+=y-m;else if(y+h>box.clientHeight-m)box.scrollTop+=y+h-box.clientHeight+m}
  /* ---- changing them ---- */
  const now=()=>lines.map(({id,a,text,near})=>({id,a,text,near}));
  function before(what){const t=Date.now();if(what!=='line'&&kind===what&&t-keyAt<1500){keyAt=t;return}were.push(now());if(were.length>200)were.shift();again=[];kind=what;keyAt=t}
  function store(){
    lastKey=Date.now(); const w=filled().map(l=>({a:l.a,text:l.text.trim()})); if(plain(w)===plain(song.lyrics||[]))delete my.lyrics;else my.lyrics=withSung(w); // the same as the Mini's: then they are the Mini's
    nears.clear(); for(const l of filled())if(l.near!==null&&l.a===null)nears.set(l.text.trim(),l.near); saved=plain(words()); clocks(); guess(); keep(); bar(); mark();
  }
  function typed(l){
    const v=l.t.value; if(/[\r\n]/.test(v)){const e=l.t.selectionEnd;l.t.value=l.text;before('line');spread(l,v.split(/\r?\n/).map((x,i)=>({text:i?x.trimStart():x.trimEnd()})),v.slice(e).trimStart().length);return} // Return from a keyboard that doesn't say so, or dictation
    before('in '+l.id); l.text=v; grow(l); store(); show(l);
  }
  /* Puts several lines where one was. The first keeps the line's time and place; the cursor goes 'left' letters from the end of the last. */
  function spread(l,parts,left){
    const i=lines.indexOf(l), [first,...rest]=parts; l.text=l.t.value=first.text; if(first.a!=null)l.a=first.a; const more=rest.map(p=>make(p)); lines.splice(i+1,0,...more);
    const to=more[more.length-1]||l; rows(to,Math.max(0,to.text.length-left)); grow(l,...more); store(); show(to);
  }
  /* Return. In the middle of a line, the second half gets the time of its first word, if the Mini knows it. */
  function cut(l){
    const v=l.t.value, a=v.slice(0,l.t.selectionStart), b=v.slice(l.t.selectionEnd); before('line');
    if(!a.trim()&&b.trim()){const up=make(); lines.splice(lines.indexOf(l),0,up); l.text=l.t.value=b.trimStart(); rows(l,0); grow(up,l); store(); show(l); return}
    const at=b.trim()&&(/\s$/.test(a)||/^\s/.test(b))?sungAt(filled().indexOf(l)).find(([k])=>k===wordsIn(a).length)?.[1]:null; const rest=b.trimStart(); spread(l,[{text:a.trimEnd()},{text:rest,a:at==null?null:+at.toFixed(2)}],rest.length);
  }
  /* Backspace at the start of a line, or Delete at the end of the one above. */
  function join(p,l){
    if(!p||!l) return; before('line'); lines.splice(lines.indexOf(l),1); let c;
    if(!p.text.trim()){if(l.a!==null||p.a===null){p.a=l.a;p.near=l.near??p.near}p.text=l.text;c=0} else {const a=p.text.trimEnd(),b=l.text.trimStart();c=a.length+(b?1:0);p.text=b?a+' '+b:p.text;if(!b)c=p.text.length}
    p.t.value=p.text; rows(p,c); grow(p); store(); show(p);
  }
  function pasted(e,l){
    const t=e.clipboardData?.getData('text/plain')??''; if(!/[\r\n]/.test(t.trim())&&!/\[\d+:\d/.test(t)) return; e.preventDefault();
    const v=l.t.value, a=v.slice(0,l.t.selectionStart), b=v.slice(l.t.selectionEnd), got=/\[\d+:\d/.test(t)?readWords(t,[]):t.split(/\r?\n/).filter(x=>x.trim()).map(x=>({text:x.trim()})); if(!got.length) return;
    before('line'); if(a.trim()){got[0].text=a.trimEnd()+' '+got[0].text;delete got[0].a} if(b.trim())got[got.length-1].text+=' '+b.trimStart(); spread(l,got,b.trim()?b.trimStart().length+1:0);
  }
  /* A new line where the music is. If there's an empty one there already, that one. */
  function add(){
    if(tapping!==null||busy) return; const t=follow(); if(!on) start(); before('line'); guess(); let r=about.findLastIndex(g=>g<=t+.03); const near=+t.toFixed(2), empty=[lines[r],lines[r+1]].find(l=>l&&!l.text.trim()&&l.a===null);
    if(empty){empty.near=near;were.pop();rows(empty,0);guess();show(empty);bar();mark(true);return}
    const l=make({near}); lines.splice(r+1,0,l); rows(l,0); grow(l); clocks(); guess(); bar(); show(l); mark(true); lastKey=Date.now();
  }
  function put(s){
    const had=field(), old=now(), pool=new Map(lines.map(l=>[l.id,l])); lines=s.map(x=>{const l=pool.get(x.id)||make(x);Object.assign(l,x);if(l.t.value!==x.text)l.t.value=x.text;return l}); if(!lines.length)lines=[make()];
    let i=lines.findIndex((l,k)=>old[k]?.id!==l.id||old[k].text!==l.text||old[k].a!==l.a); if(i<0||i>=lines.length)i=lines.length-1; const l=lines[i], a=old.find(o=>o.id===l.id)?.text??'', b=l.text; let p=0,q=0; while(p<a.length&&p<b.length&&a[p]===b[p])p++; while(q<a.length-p&&q<b.length-p&&a[a.length-1-q]===b[b.length-1-q])q++;
    rows(had?l:null,b.length-q); grow(...lines); kind=''; store(); here=-2; show(l); mark(false);
  }
  const undo=()=>{if(were.length){again.push(now());put(were.pop())}}, redo=()=>{if(again.length){were.push(now());put(again.pop())}};
  /* ---- in and out ---- */
  /* k: the line to start in, if any. y: how far down the list it is now, so it stays where it was. */
  function start(k,y){
    if(on||tapping!==null||!song||busy&&!length) return; if(id!==song.id){were=[];again=[];nears.clear()} else if(plain(words())!==saved){were=[];again=[]} // timed or changed somewhere else since: undoing would take that back too
    on=true; id=song.id; lines=words().map(({a,text},i)=>make({id:were.length||again.length?kept[i]:undefined,a,text,near:a===null?nears.get(text.trim())??null:null})); const none=!lines.length; if(none)lines=[make()]; kind=''; here=seenAt=-2; lastKey=Date.now();
    saved=plain(words()); pieces=[]; box.classList.add('writing'); box.replaceChildren(); rows(); clocks(); guess(); drawWords(); grow(...lines);
    const l=lines[k]; only=l||null; if(l||none){const to=l||lines[0];to.t.focus({preventScroll:true});to.t.setSelectionRange(to.text.length,to.text.length)}
    if(l&&y!==undefined)box.scrollTop=l.row.offsetTop-y; else {letGo=0;const f=field();if(f)show(f);else mark(true)} mark();
  }
  function stop(){
    if(!on) return; const l=field(), k=l?filled().indexOf(l):-1, y=k>=0?l.row.offsetTop-box.scrollTop:0; kept=filled().map(l=>l.id); on=false; only=null; l?.t.blur(); box.classList.remove('writing'); lines=[]; fit(); if(!song||$('player').hidden) return;
    drawWords(); const b=box.children[k]; if(b&&k!==wasLine){box.scrollTop=b.offsetTop-y;letGo=Date.now()} // finished with a line away from the music: stay by it for a moment
  }
  /* The words changed underneath: from another device, the big box, or going back to the Mini's. What you had is one Undo away. */
  function fresh(){
    if(plain(words())===saved) return; const l=field(), k=l?lines.indexOf(l):-1; were.push(now()); again=[]; kind=''; lines=words().map(({a,text})=>make({a,text})); if(!lines.length)lines=[make()]; rows(l?lines[Math.min(k,lines.length-1)]:null); clocks(); guess(); grow(...lines); saved=plain(words()); here=-2; mark();
  }
  function bar(){
    const left=words().filter(l=>l.a===null).length, up=$('wordundo'); $('wordbar').hidden=!on; if(!on){$('wordfind').hidden=true;return} up.disabled=!were.length; $('wordback').hidden=!song.lyrics?.length||!my.lyrics; $('wordall').hidden=!words().length;
    $('tapalong').hidden=!left; $('tapalong').textContent=`Time ${left} ${left>1?'lines':'line'}`; $('wordplay').textContent=playing?'Pause':'Play'; $('nowords').hidden=true;
  }
  /* The iPhone's keyboard covers the bottom of the page. While it's up, the page is made as high as what's left, and only what you need for writing stays. */
  function fit(){
    const v=window.visualViewport, S=document.documentElement; if(!v) return; const up=(!!field()||!$('wordsheet').hidden)&&v.scale<1.05&&S.clientHeight-v.height>120; S.classList.toggle('keysup',up);
    if(up){S.style.setProperty('--vt',v.offsetTop+'px');S.style.setProperty('--vh',v.height+'px')} if(up&&!upNow){const l=field();if(l){grow(...lines);show(l)}} else if(!up&&upNow&&on)grow(...lines); upNow=up;
  }
  window.visualViewport?.addEventListener('resize',fit); window.visualViewport?.addEventListener('scroll',fit); addEventListener('resize',()=>{if(on){grow(...lines);mark()}});
  /* ---- keys and buttons ---- */
  addEventListener('keydown',e=>{
    if(e.isComposing||!song||$('player').hidden||live||tapping!==null||!onView('lyrics')||document.querySelector('#sheet:not([hidden]),.over:not([hidden]),#editor:not([hidden]),#feedback:not([hidden]),#wordsheet:not([hidden])')) return;
    const l=field(), cmd=e.metaKey||e.ctrlKey, k=e.key, mine=f=>{e.preventDefault();e.stopImmediatePropagation();f?.()}, elsewhere=!l&&e.target.closest?.('textarea,select,input:not([type=range]):not([type=checkbox])');
    if(elsewhere) return; if(!on){if(k.toLowerCase()==='w'&&!cmd&&!e.altKey&&!e.repeat)mine(edit);return}
    if(k==='Enter'&&cmd) return mine(()=>{if(!e.repeat)e.shiftKey?$('earlier').onclick():$('play').onclick()}); if(cmd&&k.toLowerCase()==='z') return mine(e.shiftKey?redo:undo);
    if(k==='Escape') return mine(()=>{if(l&&l!==only)l.t.blur();else stop()});
    if(!l){if(k==='Enter'&&!e.repeat&&!(tabbing&&e.target.closest?.('button,summary')))mine(edit);return}
    if(e.code==='Space'&&e.altKey) return mine(()=>{if(!e.repeat)$('play').onclick()}); if(cmd||e.altKey) return;
    const i=lines.indexOf(l), s=l.t.selectionStart, z=l.t.selectionEnd, end=l.t.value.length, to=(m,c)=>{if(m)mine(()=>{m.t.focus({preventScroll:true});m.t.setSelectionRange(c,c);show(m)})};
    if(k==='Enter') return mine(()=>cut(l)); if(e.shiftKey) return; const oneRow=l.t.scrollHeight<44;
    if(k==='Backspace'&&!s&&!z&&i) return mine(()=>join(lines[i-1],l)); if(k==='Delete'&&s===end&&i<lines.length-1) return mine(()=>join(l,lines[i+1]));
    if(s!==z) return; if(k==='ArrowLeft'&&!s)to(lines[i-1],lines[i-1]?.text.length); if(k==='ArrowRight'&&s===end)to(lines[i+1],0);
    if(k==='ArrowUp'&&(oneRow||!s))to(lines[i-1],Math.min(s,lines[i-1]?.text.length)); if(k==='ArrowDown'&&(oneRow||s===end))to(lines[i+1],Math.min(s,lines[i+1]?.text.length));
  },true);
  /* The line being sung: the pencil, or W. */
  function edit(){if(!on){const k=lineAt(singing()),b=box.children[k];start(k>=0?k:undefined,b?b.offsetTop-box.scrollTop:undefined);return} const l=lines[Math.max(0,here)];if(l){l.t.focus({preventScroll:true});l.t.setSelectionRange(l.text.length,l.text.length);show(l)}}
  $('fixwords').onclick=()=>on?stop():start(); $('editline').onclick=edit; $('addhere').onclick=$('wordadd').onclick=add; $('wordundo').onclick=undo; $('wordplay').onclick=()=>$('play').onclick(); $('wordearlier').onclick=()=>$('earlier').onclick();
  $('wordfind').onclick=()=>{field()?.t.blur();letGo=0;mark(true)}; $('wordback').onclick=()=>{if(confirm('Put back the Mini’s words and timing? Your changes to them go.')){delete my.lyrics;keep();draw()}};
  for(const b of [$('wordbar'),$('tab-lyrics').querySelector('.head'),$('deck'),$('tapalong')])b.addEventListener('mousedown',e=>{if(field()&&e.target.closest('button'))e.preventDefault()}); // the cursor stays in your line while you use the buttons
  return {on:()=>on, start, stop, draw(){if(id!==song.id||!onView('lyrics')){stop();return}fresh();bar();mark()}, mark, fit, near:text=>nears.get(text), busy:()=>on&&Date.now()-lastKey<30000};
})();
