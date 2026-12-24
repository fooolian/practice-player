/* The sums: how loud a take is, how high it reaches, whether bits are missing, and how late it lands. No page code here. */
const Measure=(()=>{
  const dB=x=>x>0?20*Math.log10(x):-120;
  const rms=(x,a=0,b=x.length)=>{let s=0;for(let i=a;i<b;i++)s+=x[i]*x[i];return Math.sqrt(s/Math.max(1,b-a))};
  const frames=(x,n)=>{const r=[];for(let i=0;i+n<=x.length;i+=n)r.push(rms(x,i,i+n));return r};
  const at=(list,q)=>{const s=[...list].sort((a,b)=>a-b);return s.length?s[Math.min(s.length-1,Math.floor(q*s.length))]:0};
  /* "Loud" is the level of the louder stretches, so pauses between phrases don't count against a take. */
  const loud=(x,sr)=>at(frames(x,Math.round(sr*.05)),.9);

  function fft(re,im){
    const n=re.length;
    for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
    for(let len=2;len<=n;len<<=1){const w=-2*Math.PI/len,h=len/2;
      for(let k=0;k<h;k++){const c=Math.cos(w*k),s=Math.sin(w*k);
        for(let i=k;i<n;i+=len){const j=i+h,r=re[j]*c-im[j]*s,m=re[j]*s+im[j]*c;re[j]=re[i]-r;im[j]=im[i]-m;re[i]+=r;im[i]+=m}}}
  }
  const EDGES=[100,300,1000,3400,7000,9000,12000,16000,20000];
  /* Level in each band, in dB, averaged over the frames where keep(level) is true. */
  function bands(x,sr,keep){
    const n=4096,p=new Float64Array(n/2);let c=0;
    for(let i=0;i+n<=x.length;i+=n){
      if(!keep(rms(x,i,i+n))) continue;
      const re=new Float64Array(n),im=new Float64Array(n);
      for(let k=0;k<n;k++)re[k]=x[i+k]*(.5-.5*Math.cos(2*Math.PI*k/n));
      fft(re,im);for(let k=0;k<n/2;k++)p[k]+=re[k]*re[k]+im[k]*im[k];c++;
    }
    if(!c) return null;
    return EDGES.slice(1).map((hi,b)=>{let s=0;for(let k=Math.ceil(EDGES[b]*n/sr);k<Math.min(n/2,hi*n/sr);k++)s+=p[k];
      return Math.round(10*Math.log10(s/c*2/(n*n*.375)+1e-14))});
  }
  function take(x,sr){
    let peak=0,zero=0,run=0,clip=0;
    for(let i=0;i<x.length;i++){const a=Math.abs(x[i]);if(a>peak)peak=a;if(a>=.999)clip++;if(a===0){run++;if(run===64)zero+=64;else if(run>64)zero++}else run=0}
    const f=frames(x,Math.round(sr*.02)),top=loud(x,sr),quiet=at(f,.1);
    // Holes: moments of near-silence between loud moments, as a phone call makes when it cuts the voice.
    let holes=0,first=f.findIndex(v=>v>top*.3),last=f.length-1;while(last>0&&f[last]<=top*.3)last--;
    if(first>=0) for(let i=first;i<last;i++) if(f[i]<top*.003) holes++;
    return {seconds:+(x.length/sr).toFixed(2),peak:+dB(peak).toFixed(1),loud:+dB(top).toFixed(1),quiet:+dB(quiet).toFixed(1),
      zeroMs:Math.round(zero/sr*1000),holesMs:holes*20,clipped:clip,
      bandsLoud:bands(x,sr,v=>v>top*.5),bandsQuiet:bands(x,sr,v=>v<quiet*2)};
  }
  /* The tick: a 12 ms sweep. Its shape is easy to find again, even through a poor microphone. */
  function tick(sr){const n=Math.round(.012*sr),x=new Float32Array(n);for(let i=0;i<n;i++){const t=i/sr;x[i]=Math.sin(2*Math.PI*(900*t+(5000-900)*t*t/.024))*Math.sin(Math.PI*i/n)}return x}
  const median=a=>at(a,.5);
  /* x starts at time 0; ticks were asked for at `times` (seconds). Returns how late each was heard, in ms. */
  function lateness(x,sr,times){
    const k=tick(sr),n=k.length,kn=Math.sqrt(k.reduce((s,v)=>s+v*v,0)),got=[];
    for(const t of times){
      const a=Math.max(0,Math.round((t-.02)*sr)),b=Math.min(x.length-n,Math.round((t+.5)*sr));let best=0,where=0;
      let e=0;for(let i=0;i<n;i++)e+=x[a+i]**2;
      for(let s=a;s<b;s++){let d=0;for(let i=0;i<n;i++)d+=k[i]*x[s+i];const r=Math.abs(d)/(kn*Math.sqrt(Math.max(e,1e-12)));if(r>best){best=r;where=s}e+=x[s+n]**2-x[s]**2}
      got.push({ms:(where/sr-t)*1000,match:best});
    }
    const good=got.filter(g=>g.match>.45),mid=median(good.map(g=>g.ms)),near=good.filter(g=>Math.abs(g.ms-mid)<6);
    if(near.length>=times.length/2){const v=near.map(g=>g.ms);return {how:'ticks',ms:+median(v).toFixed(1),spread:+(Math.max(...v)-Math.min(...v)).toFixed(1),heard:near.length,of:times.length}}
    // No clear ticks: look for claps instead, by where the sound jumps up.
    const w=Math.round(sr/1000),f=frames(x,w),floor=Math.max(median(f),1e-5),claps=[];
    for(const t of times){const a=Math.max(0,Math.round((t-.15)*1000)),part=f.slice(a,Math.round((t+.4)*1000)),top=Math.max(...part);
      if(top<floor*8) continue;claps.push(a+part.findIndex(v=>v>top*.3)-t*1000)}
    if(claps.length>=times.length/2){const v=claps.sort((a,b)=>a-b);return {how:'claps',ms:Math.round(median(v)),spread:Math.round(at(v,.75)-at(v,.25)),heard:v.length,of:times.length}}
    return {how:'nothing',heard:Math.max(good.length,claps.length),of:times.length,bestMatch:+Math.max(...got.map(g=>g.match)).toFixed(2)};
  }
  /* How late one sound turns up inside another, when it's only a faint leak under a voice. Both are the same length, on the same clock.
     Pieces of a fifth of a second are compared at every pitch at once, evened out so the loud ones don't decide, and added up until one answer stands clear.
     Two different ranges of pitch have to agree, and so do all four quarters (dealt out in turn): one sharp sound, like a tap on the phone, can match by chance, but only in one or two of them. Tuned on real takes (CLAUDE.md, "Finding the leak"). lo, hi: where to look, in ms. Gives null when it can't tell. */
  async function leak(ref,mic,sr,lo,hi,sure=6,rest=()=>new Promise(r=>setTimeout(r,0))){
    const seg=8192,n=seg*2,win=Float64Array.from({length:seg},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/seg)),ranges=[[1500,12000],[2500,16000]].map(r=>r.map(f=>Math.round(f*n/sr))),quarters=[0,1,2,3], sums=ranges.map(()=>quarters.map(()=>[new Float64Array(n),new Float64Array(n)]));
    const mid=Math.round((lo+hi)/2000*sr),from=Math.round(lo*sr/1000)-mid,to=Math.round(hi*sr/1000)-mid,near=Math.round(.003*sr); let used=0,count=-1,best=null;
    const look=()=>{const found=sums.map(four=>{const each=four.map(([a,b])=>{const re=a.slice(),im=b.slice();fft(re,im);return re}),re=each[0].map((v,k)=>v+each[1][k]+each[2][k]+each[3][k]);let top=0,at=0,sq=0;for(let k=from;k<=to;k++){const v=Math.abs(re[k&(n-1)]);sq+=v*v;if(v>top){top=v;at=k}}let next=0;for(let k=from;k<=to;k++)if(Math.abs(k-at)>near)next=Math.max(next,Math.abs(re[k&(n-1)]));const r=Math.sqrt(sq/(to-from+1)),K=at&(n-1),way=Math.sign(re[K]),least=Math.min(...each.map(e=>{let q=0;for(let k=from;k<=to;k++)q+=e[k&(n-1)]**2;return way*e[K]/Math.sqrt(q/(to-from+1))}));return {ms:(at+mid)/sr*1000,top:top/r,next:next/r,least}});
      const [p,q]=found; best={ms:+((p.ms+q.ms)/2).toFixed(1),top:+Math.min(p.top,q.top).toFixed(1),clear:+Math.min(p.top/p.next,q.top/q.next).toFixed(2),apart:+Math.abs(p.ms-q.ms).toFixed(1),least:+Math.min(p.least,q.least).toFixed(1)}; return best.top>=sure&&best.clear>=1.3&&best.apart<=2&&best.least>=1.2};
    for(let s=0;s+seg+mid<=mic.length;s+=seg/2){ // the microphone's piece is taken about as late as expected, so the two overlap
      let e=0;for(let i=0;i<seg;i+=8)e+=ref[s+i]*ref[s+i]; if(Math.sqrt(e*8/seg)<1e-4) continue;
      count++; const re=new Float64Array(n),im=new Float64Array(n); for(let i=0;i<seg;i++){re[i]=ref[s+i]*win[i];im[i]=mic[s+mid+i]*win[i]} fft(re,im); // both at once: one as the real half, one as the other
      ranges.forEach(([a,b],j)=>{const [R,I]=sums[j][(count>>1)&3];for(let k=a;k<Math.min(b,n/2);k++){const m=n-k,ar=(re[k]+re[m])/2,ai=(im[k]-im[m])/2,br=(im[k]+im[m])/2,bi=(re[m]-re[k])/2,w=1/(Math.sqrt(Math.hypot(ar,ai))*Math.hypot(br,bi)+1e-9),x=(br*ar+bi*ai)*w,y=(bi*ar-br*ai)*w;R[k]+=x;I[k]-=y;R[m]+=x;I[m]+=y}}); // kept the other way up, so the same sum turns it back
      if(++used%24===0){if(used>=48&&look())return {...best,used};await rest()}
    }
    return used&&look()?{...best,used}:used?{ms:null,...{near:best},used}:null;
  }
  return {leak,dB,rms,loud,take,tick,lateness,EDGES};
})();
if(typeof module!=='undefined') module.exports=Measure;
