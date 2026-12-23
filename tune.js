/* A made-up tune in six parts, worked out on the phone: no recordings, so nothing to license or upload.
   16 bars of 4 at 100 beats a minute. Returns {parts:[{name,data}], bpm, bar, seconds}. */
function makeTune(sr){
  const bpm=100, beat=60/bpm, bar=beat*4, bars=16, N=Math.round(bar*bars*sr), T=2*Math.PI;
  const buf=()=>new Float32Array(N), hz=m=>440*2**((m-69)/12);
  let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/1073741823.5-1;
  const at=(b,t,len,f)=>{const s=Math.round(t*sr),n=Math.min(Math.round(len*sr),N-s);for(let i=0;i<n;i++)b[s+i]+=f(i/sr,i,n)};
  const ends=(i,n,a,r)=>Math.min(1,i/(a*sr),(n-i)/(r*sr));
  // Two eight-bar halves, so "bars 5 to 8" sounds different from the rest. Chords as MIDI notes, low to high.
  const C=[48,55,60,64],Am=[45,52,60,64],F=[41,53,57,60],G=[43,55,59,62],Dm=[50,53,57,62],Em=[40,52,55,59];
  const chords=[C,Am,F,G, Dm,G,Em,Am, F,G,C,Am, Dm,G,C,C];
  const drums=buf(),bass=buf(),guitar=buf(),piano=buf(),lead=buf(),backing=buf();
  chords.forEach((ch,b)=>{
    const t0=b*bar;
    for(let q=0;q<4;q++){
      const t=t0+q*beat;
      if(q%2===0) at(drums,t,.3,x=>.85*Math.sin(T*(48*x+9*(1-Math.exp(-x*28))/2.8))*Math.exp(-x*13));
      else at(drums,t,.22,x=>(.42*rnd()+.25*Math.sin(T*190*x))*Math.exp(-x*21));
      for(let e=0;e<2;e++){let p=0;at(drums,t+e*beat/2,.05,x=>{const r=rnd(),h=r-p;p=r;return .13*h*Math.exp(-x*75)})}
      const f=hz(ch[0]-(ch[0]>47?12:0));
      at(bass,t,beat*.92,(x,i,n)=>.3*(Math.sin(T*f*x)+.45*Math.sin(T*2*f*x)*Math.exp(-x*5)+.2*Math.sin(T*3*f*x)*Math.exp(-x*8))*ends(i,n,.006,.05));
    }
    // Guitar: plucked strings, one note every half beat
    for(let e=0;e<8;e++){
      const L=Math.round(sr/hz(ch[[1,2,3,2,1,3,2,3][e]]+0)), line=Float32Array.from({length:L},rnd); let k=0;
      at(guitar,t0+e*beat/2,beat*1.4,(x,i,n)=>{const j=(k+1)%L,v=line[k];line[k]=.4975*(v+line[j]);k=j;return .5*v*ends(i,n,.001,.06)});
    }
    // Piano: chords on beats 1 and 3
    for(const q of [0,2]) for(const m of ch.slice(1)){const f=hz(m+12);
      at(piano,t0+q*beat,beat*1.95,(x,i,n)=>.11*(Math.sin(T*f*x)+.5*Math.sin(T*2.003*f*x)*Math.exp(-x*2)+.25*Math.sin(T*3.01*f*x)*Math.exp(-x*4))*Math.exp(-x*1.7)*ends(i,n,.004,.08))}
  });
  // Voices: a soft "ah" with vibrato, shaped by two vowel peaks
  const sing=(b,t,len,m,g,vib)=>{
    const f0=hz(m),hs=[];for(let h=1;h<=18;h++){const f=f0*h;if(f<5200)hs.push([h,(Math.exp(-(((f-720)/300)**2))+.55*Math.exp(-(((f-1150)/260)**2))+.22*Math.exp(-(((f-2800)/500)**2))+.07)/Math.sqrt(h)])}
    let ph=0;at(b,t,len,(x,i,n)=>{ph+=T*f0*(1+vib*Math.min(1,x*2.5)*Math.sin(T*5.4*x))/sr;let v=0;for(const [h,a] of hs)v+=a*Math.sin(h*ph);return g*v*ends(i,n,.05,.09)})};
  const tune=[[67,2],[64,2], [69,2],[72,1],[71,1], [69,3],[65,1], [67,4], [65,2],[69,2], [71,2],[74,2], [71,3],[67,1], [69,4],
              [72,2],[69,2], [71,2],[67,2], [67,1],[69,1],[72,2], [72,3],[69,1], [69,2],[65,2], [67,2],[71,2], [72,4], [72,3]];
  let t=0;for(const [m,l] of tune){sing(lead,t,l*beat*.97,m,.2,.011);t+=l*beat}
  chords.forEach((ch,b)=>{for(const m of [ch[2],ch[3]])sing(backing,b*bar,bar*.98,m,.075,.006)});
  return {bpm,bar,seconds:N/sr,parts:[['Drums',drums],['Bass',bass],['Guitar',guitar],['Piano',piano],['Lead voice',lead],['Backing',backing]].map(([name,data])=>({name,data}))};
}
if(typeof module!=='undefined') module.exports=makeTune;
