/* The compressor: turns down what's louder than the threshold. The same sums live and in saved files: this file is loaded by the page (for saving) and inside the sound engine (for playing).
   Our own rather than the browser's, which arrives about 6 thousandths of a second late and would smear parts that add up to one song.
   thr: threshold (dB). atk, rel: ms. knee, gain (make-up): dB. mix: %. cut: the detector ignores what's below (Hz; 20 is off). */
var Comp=(()=>{
  const KINDS={Gentle:{thr:-22,ratio:2,atk:20,rel:200,knee:12,gain:2,mix:100,cut:20},Vocal:{thr:-26,ratio:4,atk:6,rel:120,knee:6,gain:5,mix:100,cut:90},Heavy:{thr:-34,ratio:10,atk:1.5,rel:80,knee:4,gain:12,mix:100,cut:90}};
  const full=c=>c?{...KINDS[c.type]||KINDS.Gentle,...c}:null, LN=20/Math.LN10;
  /* What it does to a steady sound of so many dB. */
  const bend=(x,{thr,ratio,knee})=>{const o=x-thr,s=1/ratio-1;return 2*o<-knee?0:2*o<=knee&&knee?s*(o+knee/2)**2/(2*knee):s*Math.max(0,o)};
  /* trim: how much louder the part is played than it's stored, so the threshold means the same for a quiet take. slow: for sound that's about to be slowed down (.7) before it's heard; shift: and moved, in semitones. */
  function make(rate=44100){
    let p=null,trim=1,A=0,R=0,G=1,M=1,g=null,m=1,hp=0,down=0; const a=[0,0], b=[0,0];
    return {
      set(c,by=1,slow=1,shift=0){p=c;trim=by;A=Math.exp(-1/(c.atk/1000*rate*slow));R=Math.exp(-1/(c.rel/1000*rate*slow));G=10**(c.gain/20);M=c.mix/100;hp=c.cut>20?1-Math.exp(-2*Math.PI*c.cut*2**(-shift/12)/rate):0;if(g===null){g=G;m=M}},
      run(l,r,n,say){ // changes l and r where they are; say: filled with how far it's turned down, in dB
        for(let i=0;i<n;i++){
          let x=l[i],y=r[i]; if(hp){a[0]+=hp*(x-a[0]);x-=a[0];b[0]+=hp*(x-b[0]);x-=b[0];a[1]+=hp*(y-a[1]);y-=a[1];b[1]+=hp*(y-b[1]);y-=b[1]}
          const w=bend(LN*Math.log(Math.max(Math.abs(x),Math.abs(y))*trim+1e-7),p); down=w<down?A*down+(1-A)*w:R*down+(1-R)*w; if(down>-1e-6)down=0;
          g+=(G-g)*.002; m+=(M-m)*.002; if(Math.abs(G-g)<1e-6)g=G; if(Math.abs(M-m)<1e-6)m=M;
          const v=down||g!==1||m!==1?1-m+m*g*(down?Math.exp(down/LN):1):1; l[i]*=v;r[i]*=v; if(say)say[i]=down}
      }};
  }
  return {KINDS,full,bend,make};
})();
if(typeof AudioWorkletProcessor!=='undefined'&&typeof registerProcessor!=='undefined') registerProcessor('comp',class extends AudioWorkletProcessor{
  constructor(o){super();this.c=Comp.make(sampleRate);this.on=true;const set=([p,trim])=>this.c.set(p,trim);set(o.processorOptions);this.port.onmessage=e=>{if(e.data)set(e.data);else this.on=false}}
  process([x],[out,say]){const [l,r]=out,n=l.length;if(x.length){l.set(x[0]);r.set(x[1]||x[0])}this.c.run(l,r,n,say[0]);return this.on}
});
