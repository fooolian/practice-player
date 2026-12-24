/* Runs beside the sound engine. Passes on every sample the microphone gives, stamped with the engine's own clock,
   so a take can be lined up with the song exactly. The second input is what the headphones are playing, for finding its faint leak in the microphone (record.js). */
class Rec extends AudioWorkletProcessor{
  constructor(){super();this.b=new Float32Array(2048);this.r=new Float32Array(2048);this.n=0;this.start=0;this.missing=0;this.done=false;this.port.onmessage=()=>{this.done=true}}
  process(inputs){
    const x=inputs[0]&&inputs[0][0];
    if(this.n===0) this.start=currentFrame;
    if(x) this.b.set(x,this.n); else{this.b.fill(0,this.n,this.n+128);this.missing+=128}
    const y=inputs[1]&&inputs[1][0]; if(y) this.r.set(y,this.n); else this.r.fill(0,this.n,this.n+128);
    this.n+=128;
    if(this.n===2048){const b=this.b,r=this.r;this.port.postMessage({frame:this.start,data:b,ref:r,missing:this.missing},[b.buffer,r.buffer]);this.b=new Float32Array(2048);this.r=new Float32Array(2048);this.n=0;this.missing=0}
    return !this.done;
  }
}
registerProcessor('rec',Rec);
