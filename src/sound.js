import {clamp,smooth,rng,boundaries,wallEdge,resurfaced} from './track.js'

export function audio(frontages){
  let outside, paths, buffet, wake, passing, scrape
  let ctx, limiter, output, wind, tires, impact, motor, opponents, slap
  let master, muted=false
  let lastLanding=-1, lastGear=0, lastTime=-1, lastBump=0
  let noise,offset=0
  function gain(destination,value=0){
    const node=ctx.createGain()
    node.gain.value=value
    node.connect(destination)
    return node
  }
  function filter(destination,type,frequency,q=.71){
    const node=ctx.createBiquadFilter()
    node.type=type
    node.frequency.value=frequency
    node.Q.value=q
    node.connect(destination)
    return node
  }
  function vary(param,value,response=.032){
    param.setTargetAtTime(value,ctx.currentTime,response)
  }
  function airflow(destination,from,to) {
    const node=gain(destination)
    const n=ctx.createBufferSource()
    // Tap uncorrelated sections of one stereo noise bed for the wind,
    // induction hiss and road noise. Keep first-input setup short.
    if(!noise){
      noise=ctx.createBuffer(2,9*ctx.sampleRate,ctx.sampleRate)
      for(let ch=0;ch<2;ch++){
        const a=noise.getChannelData(ch)
        for(let i=0;i<a.length;i++)a[i]=2*Math.random()-1
      }
    }
    n.buffer=noise
    n.loop=true
    const range=filter(node,'lowpass',to)
    n.connect(filter(range,'highpass',from))
    n.start(0,offset)
    offset=(offset+2.618)%noise.duration
    return {node,range}
  }

  // Each solid frontage returns exhaust sound from the correct side.
  // The delay follows the path via the mirror image of the moving bike.
  function echoes(side, high){
    const pan=ctx.createStereoPanner()
    pan.pan.value=side*(high?.83:.61)
    pan.connect(output)
    const volume=gain(pan)
    const delay=ctx.createDelay(.1)
    const lp=filter(volume,'lowpass',high?3350:2030)
    delay.connect(filter(lp,'highpass',113))
    outside.connect(delay)
    const spans=high?frontages.filter(a=>Math.sign(a[2])===side):[...boundaries(side)]
    let last
    return b=>{
      const s=b.s-b.v*.017
      let peak=0,t=0,hit
      for(const span of spans){
        const [from,to,x]=span
        if(s<from-6||s>to+6)continue
        const w=smooth(from-6,from+1,s)*smooth(to+6,to-1,s)
        const d=Math.max(.72,(high?Math.abs(x):wallEdge(s,side))-side*(b.x+.46*Math.sin(b.lean)))
        const strength=w*(high?1.36:.681*smooth(.53,1.4,x))/(1.+.69*d)
        if(peak>=strength)continue
        peak=strength
        hit=span
        t=2*d/Math.sqrt(343**2-b.v*b.v)
      }
      if(hit){
        if(!last)delay.delayTime.setValueAtTime(t,ctx.currentTime)
        else vary(delay.delayTime,t,.081)
      }
      last=hit
      vary(volume.gain,peak,.029)
    }
  }
  // Each four-stroke cycle takes two crank revolutions. Firing order
  // sets the intake and exhaust rhythm independently for each bike.
  function engine(order,seed,delay,resonance=1) {
    const rnd=rng(seed)
    const pan=ctx.createStereoPanner()
    pan.connect(output)
    const master=gain(pan)
    master.connect(gain(outside,seed===881?1:.58))
    const exhaust=filter(master,'lowpass',2700,.54)
    const body=filter(exhaust,'peaking',228*resonance,.83)
    const intake=filter(exhaust,'bandpass',840,1.04)
    const overrun=gain(body)
    const outlets=[gain(body,.87),gain(intake,.54),overrun]
    // A bank of successive combustion cycles. Pressure, timing and the
    // reflected pulse in the header vary a little from firing to firing.
    const voices=[]
    for(const [side,out] of outlets.entries()){
      const src=ctx.createBufferSource()
      const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
      const wave=buffer.getChannelData(0)
      const period=ctx.sampleRate/100
      let timing=0
      for(let i=0;i<200;i++){
        timing=.81*timing+.029*(rnd()-.5)
        for(const angle of order){
          // Individual cylinders stop firing cleanly as the throttles
          // shut. Let isolated pulses through the exhaust on overrun.
          if(side===2&&rnd()<.74)continue
          const start=Math.round(period*(i+angle/720+timing+.015*(rnd()-.5)))
          const pressure=.43+.58*rnd()
          const pulseWidth=.00027+.00018*rnd()
          let air=0
          for(let j=0;j<period*.81;j++){
            const t=j/ctx.sampleRate
            const k=(start+j+wave.length)%wave.length
            const x=t/pulseWidth
            air=.6*air+.4*(rnd()*2-1)
            const pulse=(1-x)*Math.exp(-x)
            const ring=Math.sin(2*Math.PI*(side?1080:487)*resonance*t)*Math.exp(-t*790)
            const p=pressure*(pulse+ring*.19+air*.67*Math.exp(-t*623))
            wave[k]+=p
          }
        }
      }
      src.buffer=buffer
      src.loop=true
      src.connect(out)
      src.start()
      voices.push(src)
    }
    // Pressure returns from the collector with inverse polarity at a
    // fixed time delay even as the crank turns faster.
    const pipe=ctx.createDelay(.02)
    pipe.delayTime.value=delay
    voices[0].connect(pipe)
    pipe.connect(filter(gain(body,-.37),'lowpass',1650))
    const chatter=airflow(exhaust,140,2100)
    // A broad airbox resonance follows the induction pulses. Fixed
    // intake tuning colours the note as the firing frequency sweeps by.
    const box=filter(master,'bandpass',412*resonance,1.64)
    const induction=gain(box)
    voices[1].connect(induction)
    const whine=ctx.createOscillator()
    const gearbox=gain(master)
    whine.connect(gearbox)
    whine.start()
    let gear=0,lastBlip=-1
    return (b,volume,stereo,doppler)=>{
      // A rev match on a downshift is audible even with a closed throttle.
      if(gear>b.gear)lastBlip=ctx.currentTime
      gear=b.gear
      const blip=smooth(.125,.021,ctx.currentTime-lastBlip)
      const pitch=b.rpm/120*doppler*(1+.033*blip)
      const power=Math.max(b.power,blip*.84)
      const load=.47+.51*power-.17*smooth(.001,.05,b.cut)*(1-blip)
      vary(master.gain,volume*load,b.cut>0?.009:.038)
      vary(pan.pan,stereo)
      vary(overrun.gain,(1-power)*(.31+1.25*b.brake+.65*b.cut/.067),.023)
      vary(exhaust.frequency,1190+power*1560+pitch*4+blip*1150,.023)
      vary(intake.frequency,(706+375*power+pitch*2.37)*resonance)
      vary(induction.gain,.15+.42*power,.078)
      vary(body.gain,4.8+1.4*power-1.45*b.brake)
      vary(chatter.node.gain,.205+.19*power+.26*b.brake)
      // Keep the two tracts phase locked. A drifting pitch offset
      // between them makes a steady throttle sound like a flanger.
      for(const voice of voices)vary(voice.playbackRate,pitch*.01,.011)
      vary(whine.frequency,b.rearSpeed*14.2*doppler)
      vary(gearbox.gain,(.008+.019*(1-power))*smooth(7,27,b.v))
    }
  }
  function init() {
    ctx=new AudioContext()
    limiter=ctx.createDynamicsCompressor()
    limiter.threshold.value=-14
    limiter.knee.value=15
    limiter.ratio.value=4
    limiter.attack.value=.002
    limiter.release.value=.134
    master=gain(ctx.destination,muted?0:.78)
    limiter.connect(master)
    output=gain(limiter)
    outside=ctx.createGain()
    paths=[echoes(-1,true),echoes(1,true),echoes(-1,false),echoes(1,false)]
    buffet=airflow(output,33,166)
    passing=ctx.createStereoPanner()
    passing.connect(output)
    wake=airflow(passing,76,597)
    scrape=airflow(output,194,2350)
    motor=engine([0,270,450,540],881,.0034)
    // Even inline four, paired V4 pulses and a lower, even-firing triple.
    opponents={
      27:engine([0,180,360,540],115,.0027),
      8:engine([0,90,290,380],373,.0022,1.21),
      64:engine([0,240,480],642,.0041,.82)
    }
    wind=airflow(output,58,1060)
    tires=airflow(output,565,4200)
    impact=airflow(output,24,168)
    slap=airflow(output,115,950)
  }
  function unlock(){
    if(!ctx)init()
    if(ctx.state!=='running')ctx.resume()
  }
  return {
    mute(off){
      muted=off
      if(master)vary(master.gain,off?0:.78,.02)
    },
    signal(go,race){
      unlock()
      // All engines are already under load on the rolling start.
      if(!go&&race){
        this.update(race)
        vary(output.gain,.163,.14)
      }
      const tone=ctx.createOscillator(), volume=gain(limiter)
      const t=ctx.currentTime, end=t+(go?.34:.14)
      const level=go?.27:.16
      tone.frequency.value=go?1320:660
      tone.connect(volume)
      volume.gain.setValueAtTime(0,t)
      volume.gain.linearRampToValueAtTime(level,t+.006)
      volume.gain.setValueAtTime(level,t+(go?.21:.06))
      volume.gain.exponentialRampToValueAtTime(.0001,end)
      tone.start(t)
      tone.stop(end)
    },
    start(){
      unlock()
      vary(output.gain,.51,.054)
    },
    stop(fade=.038){if(ctx)vary(output.gain,0,fade)},
    update(r){
      if(!ctx)return
      const b=r.player
      if(r.time<lastTime||!r.time){lastLanding=-1;lastGear=b.gear;lastBump=0}
      lastTime=r.time
      for(const bounce of paths)bounce(b)
      const speed=b.v/72
      let draft=0,rush=0,pan=0
      for(const o of r.rivals){
        const dx=o.x-b.x,dz=o.s-b.s,dist=Math.hypot(dx,dz)
        const stereo=clamp(dx/(.5+dist),-.86,.86)
        const closing=((b.v-o.v)*dz+(b.vx-o.vx)*dx)/Math.max(.58,dist)
        const close=smooth(5,.93,dist)
        const volume=(.61+.32*close)/(1+dist*.22)
        opponents[o.number](o,volume,stereo,clamp(1+closing/343,.8,1.2))
        draft=Math.max(draft,smooth(15,2,dz)*smooth(1.63,.5,Math.abs(dx))*smooth(0,1,dz))
        const gust=close*(.36+Math.min(.54,.058*Math.abs(closing)))
        rush+=gust
        pan+=stereo*gust
      }
      const roll=b.load*smooth(.065,0,b.air)
      const pulse=.119*Math.sin(b.s*.289+.926*Math.cos(r.time*4.2))+.121*Math.sin(b.s*.087)+.071*Math.cos(b.s*.79)
      const exposed=.24*b.posture+.23*Math.abs(r.look)+.28*Math.abs(b.hips)+.14*b.brace
      vary(buffet.node.gain,(1.85+2.66*exposed+.95*draft+2.58*pulse+45*r.buffet)*speed**2,.026)
      motor(b,.806,0,1)
      vary(passing.pan,rush?pan/rush:0)
      vary(wake.node.gain,Math.min(1,rush)*speed**2)
      vary(wind.node.gain,(.76-.252*draft+1.47*exposed+pulse)*speed**2)
      vary(wind.range.frequency,198+856*speed+1090*exposed+268*pulse)
      let seal=0
      for(const [s,half] of resurfaced)seal+=smooth(half+1,half-1,Math.abs(s-b.s))
      vary(tires.node.gain,(.083+.046*seal+.124*b.scrub+.34*b.verge)*speed*Math.sqrt(roll),.018)
      vary(tires.range.frequency,2840+1120*seal+1660*b.scrub-1440*b.verge)
      if(r.bump>lastBump){
        scrape.node.gain.setValueAtTime(2.6*r.bump,ctx.currentTime)
        scrape.node.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.19)
      }
      lastBump=r.bump
      if(b.landed>.04&&r.time-lastLanding>.5){
        lastLanding=r.time
        impact.node.gain.setValueAtTime(3.7*b.landed,ctx.currentTime)
        impact.node.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.29)
      }
      if(lastGear&&lastGear!==b.gear){
        slap.node.gain.setValueAtTime(b.gear>lastGear?.85:1.17,ctx.currentTime)
        slap.node.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.095)
      }
      lastGear=b.gear
    }
  }
}
