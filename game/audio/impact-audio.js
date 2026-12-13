// Hit sounds (12-04 rework, 12-14 hybrid real x game smash upgrade).
// Base strokes play touch / drive / power (game/assets/audio/SOURCE.txt) shaped by a profile + small synth layers.
// PERFECT smash plays the pre-mastered #4 Power Chest Impact hybrid (smash-perfect.wav).
// GOOD smash plays the pre-mastered #3 28lbs Neo Realism hybrid (smash-good.wav).
// PERFECT drive plays the crisp real BWF drive recording (drive-perfect.wav).
// soundProfile() is pure so the mapping can be tested.

export const PERFECT_SMASH_SAMPLES = ['smash-perfect'];
export const GOOD_SMASH_SAMPLES = ['smash-good'];
export const PERFECT_DRIVE_SAMPLE = 'drive-perfect';

const SHOT = {
  smash:   {sample: 'power',   rate: .98,  gain: .74, bright: 13500, thump: .35, crack: .25},
  clear:   {sample: 'power',   rate: 1.0,  gain: .62, bright: 13000, thump: .10, crack: .06},
  drive:   {sample: 'drive',   rate: 1.0,  gain: .62, bright: 13500, thump: .06, crack: .12},
  push:    {sample: 'push',    rate: 1.0,  gain: .64, bright: 16500, thump: .04, crack: .06},
  lift:    {sample: 'drive',   rate: .98,  gain: .52, bright: 10500, thump: .08},
  long:    {sample: 'drive',   rate: 1.0,  gain: .52, bright: 11000, thump: .08},
  slice:   {sample: 'drop',    rate: 1.02, gain: .48, bright: 9500,  swish: .25},
  drop:    {sample: 'drop',    rate: .99,  gain: .46, bright: 8500,  swish: .12},
  block:   {sample: 'drop',    rate: .95,  gain: .40, bright: 7500},
  net:     {sample: 'hairpin', rate: 1.0,  gain: .42, bright: 9500},
  crossNet:{sample: 'hairpin', rate: 1.02, gain: .42, bright: 9500,  swish: .08},
  short:   {sample: 'hairpin', rate: .98,  gain: .40, bright: 9000},
};
const GRADE = {
  PERFECT: {gain: 1.12, rate: 1.03, bright: 1.25, ping: .5},
  GOOD:    {gain: 1, rate: 1, bright: 1},
  BAD:     {gain: .92, rate: .99, bright: .9},
  EARLY:   {gain: .74, rate: .95, bright: .55},
  LATE:    {gain: .7, rate: .94, bright: .5},
};
// Everything about one hit except where it is heard.
export function soundProfile(shot) {
  const base = SHOT[shot.type] ?? SHOT.drive, grade = shot.mishit ? 'MISHIT' : GRADE[shot.grade] ? shot.grade : 'GOOD';
  const g = GRADE[grade] ?? {gain: .62, rate: .86, bright: .35}, strength = Math.min(1, Math.max(.06, (shot.speed ?? 80) / 220));
  const power = shot.boost ? 1 : 0;
  const isPerfectSmash = shot.type === 'smash' && grade === 'PERFECT';
  const isGoodSmash = shot.type === 'smash' && grade === 'GOOD';
  const isPerfectDrive = shot.type === 'drive' && grade === 'PERFECT';
  if (isPerfectSmash) {
    return {
      sample: PERFECT_SMASH_SAMPLES[0],
      samplePool: PERFECT_SMASH_SAMPLES,
      realPerfect: true,
      grade,
      rate: .99 + strength * .02,
      gain: .98 * (.70 + .40 * Math.sqrt(strength)) * (power ? 1.2 : 1),
      bright: 19000,
      thump: .08 + power * .45,
      crack: .04 + power * .22,
      ping: .08,
      swish: 0,
      clack: 0,
    };
  }
  if (isGoodSmash) {
    return {
      sample: GOOD_SMASH_SAMPLES[0],
      samplePool: GOOD_SMASH_SAMPLES,
      realPerfect: true,
      grade,
      rate: .99 + strength * .02,
      gain: .84 * (.66 + .40 * Math.sqrt(strength)) * (power ? 1.18 : 1),
      bright: 17500,
      thump: .05 + power * .4,
      crack: .03 + power * .18,
      ping: 0,
      swish: 0,
      clack: 0,
    };
  }
  if (isPerfectDrive) {
    return {
      sample: PERFECT_DRIVE_SAMPLE,
      samplePool: null,
      realPerfect: true,
      grade,
      rate: .995 + strength * .02,
      gain: .82 * (.66 + .44 * Math.sqrt(strength)) * (power ? 1.18 : 1),
      bright: 18000,
      thump: .06 + power * .35,
      crack: .06 + power * .2,
      ping: .12,
      swish: 0,
      clack: 0,
    };
  }
  return {
    sample: base.sample,
    samplePool: null,
    realPerfect: false,
    grade,
    rate: base.rate * g.rate + strength * .1,
    gain: base.gain * g.gain * (.45 + .9 * Math.sqrt(strength)) * (power ? 1.25 : 1),
    bright: base.bright * g.bright,
    thump: (base.thump ?? 0) * (grade === 'MISHIT' ? .4 : 1) + power * .5,
    crack: grade === 'MISHIT' ? 0 : (base.crack ?? 0) * (g.bright >= 1 ? 1 : .5) + power * .35,
    ping: grade === 'MISHIT' ? 0 : (g.ping ?? 0) * (['touch', 'drop', 'hairpin'].includes(base.sample) ? .35 : 1),
    swish: base.swish ?? 0,
    clack: grade === 'MISHIT' ? .8 : 0,
  };
}

export function createImpactAudio(){
 let context, loading, buffers, noise, played=0, lastSample=null;
 const lastPoolIdx={};
 // 12-07: creating the AudioContext takes 0.1 s or more on Windows (audio device start-up); done on the first key
 // press it froze that first swing. prepare() makes it (suspended) and decodes the sounds while the court loads;
 // activate() on the first input only resumes it.
 function prepare(){try{context??=new AudioContext();}catch{return;}load();}
 function activate(){
  try{context??=new AudioContext();if(context.state!=='running')context.resume().catch(()=>{});}catch{return;}
  load();
 }
 function load(){
  const core=['touch','drive','power'];
  const extra=[...PERFECT_SMASH_SAMPLES,...GOOD_SMASH_SAMPLES,PERFECT_DRIVE_SAMPLE,'drop','hairpin','push'];
  loading??=Promise.all([
   ...core.map(async name=>{
    const response=await fetch('/game/assets/audio/'+name+'.wav');
    if(!response.ok)throw Error('Audio '+response.status);
    return [name,await context.decodeAudioData(await response.arrayBuffer())];
   }),
   ...extra.map(async name=>{
    try{
     const response=await fetch('/game/assets/audio/'+name+'.wav');
     if(!response.ok)return [name,null];
     return [name,await context.decodeAudioData(await response.arrayBuffer())];
    }catch{return [name,null];}
   }),
  ]).then(entries=>{
   buffers=Object.fromEntries(entries.filter(([,b])=>b));
   // One second of white noise, shared by the crack, swish and clack layers.
   noise=context.createBuffer(1,context.sampleRate,context.sampleRate);
   const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  }).catch(()=>{loading=null;});
 }
 function pickSampleName(P){
  if(P.samplePool?.length){
   const avail=P.samplePool.filter(name=>buffers[name]);
   if(avail.length){
    const poolKey=P.samplePool[0], prev=lastPoolIdx[poolKey]??-1;
    let idx=Math.floor(Math.random()*avail.length);
    if(avail.length>1&&idx===prev)idx=(idx+1+Math.floor(Math.random()*(avail.length-1)))%avail.length;
    lastPoolIdx[poolKey]=idx;
    return avail[idx];
   }
  }
  if(buffers[P.sample])return P.sample;
  return buffers.power?'power':'drive';
 }
 // A short enveloped layer into `out`: a tone (freq) or filtered noise (filter type and frequency).
 function layer(out,t,{tone,noiseFilter,freq,q=1,level,attack=.002,decay=.08,glide}){
  if(level<=0)return;
  const g=context.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+attack+decay);
  let src;
  if(tone){src=context.createOscillator();src.type=tone;src.frequency.setValueAtTime(freq,t);if(glide)src.frequency.exponentialRampToValueAtTime(glide,t+attack+decay);src.connect(g);}
  else{src=context.createBufferSource();src.buffer=noise;const f=context.createBiquadFilter();f.type=noiseFilter;f.frequency.value=freq;f.Q.value=q;src.connect(f).connect(g);}
  g.connect(out);src.start(t);src.stop(t+attack+decay+.02);src.onended=()=>{src.disconnect();g.disconnect();};
 }
 function strike(shot,listener,contact,yaw,volume){
  if(!buffers||context.state!=='running'||volume<=0||!contact)return;
  const dx=contact.x-listener.x,dy=contact.y-listener.y,distance=Math.hypot(dx,dy),P=soundProfile(shot);
  const t=context.currentTime,bus=context.createGain(),pan=context.createStereoPanner(),air=context.createBiquadFilter();
  // Distance: quieter and duller further away; left / right by where the hit is from the listener.
  air.type='lowpass';air.frequency.value=Math.max(1800,P.bright-distance*320);
  bus.gain.value=volume/(1+.12*distance);
  pan.pan.value=Math.max(-.9,Math.min(.9,(dx*Math.cos(yaw)+dy*Math.sin(yaw))/Math.max(2,distance)));
  bus.connect(air).connect(pan).connect(context.destination);
  const sampleName=pickSampleName(P);
  lastSample=sampleName;
  const source=context.createBufferSource(),gain=context.createGain();
  source.buffer=buffers[sampleName]||buffers.drive;
  source.playbackRate.value=P.rate+(Math.random()-.5)*(P.realPerfect?.024:.04);gain.gain.value=P.gain;
  source.connect(gain).connect(bus);source.start(t);
  layer(bus,t,{tone:'sine',freq:130,glide:55,level:.55*P.thump,decay:.16});
  layer(bus,t,{noiseFilter:'highpass',freq:4200,level:.32*P.crack,decay:.045});
  layer(bus,t+.004,{tone:'triangle',freq:3150,level:.12*P.ping,decay:.22});
  layer(bus,t,{noiseFilter:'bandpass',freq:2600,q:.7,level:.22*P.swish,attack:.02,decay:.12});
  layer(bus,t,{noiseFilter:'bandpass',freq:700,q:2.2,level:.5*P.clack,decay:.06});
  // PERFECT smash signature accent layer (user 12-13): subtle tactile sweetener behind the real smash recording.
  const fx=shot.smashFx;
  if(fx&&shot.type==='smash'&&P.grade==='PERFECT'){
   if(fx==='arcade'){layer(bus,t+.006,{tone:'triangle',freq:2800,glide:3400,level:.11,decay:.16});layer(bus,t+.016,{tone:'sine',freq:1760,glide:2200,level:.07,decay:.14});}
   else if(fx==='volt'){layer(bus,t,{noiseFilter:'bandpass',freq:5600,q:2.2,level:.18,decay:.08});layer(bus,t+.008,{tone:'square',freq:1850,glide:520,level:.07,decay:.10});}
   else if(fx==='comic'){layer(bus,t+.01,{tone:'triangle',freq:587,glide:880,level:.13,decay:.12});layer(bus,t+.045,{tone:'triangle',freq:880,glide:1318,level:.09,decay:.14});}
   else if(fx==='sonic'){layer(bus,t,{tone:'sine',freq:145,glide:34,level:.24,decay:.22});layer(bus,t+.025,{noiseFilter:'bandpass',freq:3400,q:1.6,level:.13,attack:.01,decay:.14});}
   else if(fx==='blaze'){layer(bus,t,{tone:'sine',freq:150,glide:28,level:.26,decay:.24});layer(bus,t,{tone:'sawtooth',freq:115,glide:40,level:.10,decay:.20});}
   else if(fx==='laser'){layer(bus,t,{tone:'sawtooth',freq:2400,glide:280,level:.09,decay:.12});layer(bus,t+.01,{tone:'triangle',freq:1320,glide:1760,level:.09,decay:.14});}
   else if(fx==='ink'){layer(bus,t,{tone:'sine',freq:118,glide:36,level:.28,decay:.24});layer(bus,t+.015,{noiseFilter:'highpass',freq:6200,level:.14,decay:.10});}
   else if(fx==='paint'){layer(bus,t+.014,{tone:'sine',freq:420,glide:980,level:.13,decay:.10});layer(bus,t+.05,{tone:'sine',freq:680,glide:1420,level:.09,decay:.09});}
   else if(fx==='prism'){layer(bus,t+.006,{tone:'triangle',freq:2637,glide:2740,level:.08,decay:.20});layer(bus,t+.02,{tone:'triangle',freq:3951,glide:4100,level:.07,decay:.22});}
   else if(fx==='meteor'){layer(bus,t+.02,{tone:'sine',freq:165,glide:26,level:.28,decay:.26});layer(bus,t+.02,{tone:'sawtooth',freq:120,glide:34,level:.10,decay:.22});}
  }
  source.onended=()=>{source.disconnect();gain.disconnect();setTimeout(()=>{bus.disconnect();air.disconnect();pan.disconnect();},400);};
  played++;
 }
 return {prepare,activate,strike,get played(){return played;},get ready(){return !!buffers;},get lastSample(){return lastSample;}};
}
