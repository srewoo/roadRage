import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newRace, rollingStart, rollIn, rollOut, ridingPose, seatLift, SAG, STEP, step, COAST} from '../src/race.js'
import {rider} from './rider.js'
import {CREST, FINISH, elevation, width, roadRelief, surfaceY, grade} from '../src/track.js'

const open={gas:1,brake:0,steer:0}
const controls=(p,marker=684,pace=1.03)=>rider(p,{marker,pace})

function run(drive,observe=()=>{},fps=60){
  const r=newRace()
  let bank=0
  for(let frame=0;frame<fps*42&&!r.result;frame++){
    bank+=1/fps
    while(bank>=STEP&&!r.result){
      step(r,drive(r.player))
      observe(r)
      bank-=STEP
    }
  }
  return r
}

test('the moving countdown hands over at the same line and speed at every cadence',()=>{
  const expected=newRace()
  assert.ok(Math.abs(expected.player.s)<.01)
  assert.ok(Math.abs(expected.player.v-62)<.01)
  for(const fps of [23,60,144]){
    const r=rollingStart()
    let prev=r.player.s
    for(let i=0;i<=fps;i++){
      const fraction=rollIn(r,i/fps)
      assert.ok(fraction>=0&&fraction<STEP)
      assert.ok(r.player.s>=prev&&r.player.s-prev<62*(1/fps+STEP))
      prev=r.player.s
    }
    assert.deepEqual(r,expected)
  }
})

test('both riders ease off after crossing and keep the official split',()=>{
  for(const marker of [665,684]){
    const r=run(p=>controls(p,marker))
    const {gap,result,player:p}=r
    const time=p.finish,speed=p.v
    assert.ok(time)
    for(let i=0;i<180;i++)rollOut(r)
    assert.ok(p.v<speed&&p.s>FINISH+45)
    assert.equal(p.finish,time)
    assert.equal(r.result,result)
    assert.ok(Math.abs(r.rival.finish-time-gap)<1e-7)
  }
})

test('the rolling start, gears, chase, apex and overtake form one continuous run',()=>{
  const start=newRace()
  assert.ok(start.player.v*3.6>220)
  assert.ok(start.rival.s>start.player.s)
  let pass=0, lean=0, bump=false
  const gears=new Set()
  const r=run(controls,({player:p,rival:o,bump:contact})=>{
    assert.ok(Math.abs(p.x)<width(p.s))
    assert.ok(Math.abs(o.x)<width(o.s))
    if(!pass && p.s>o.s)pass=p.s
    if(p.s>850 && p.s<910)lean=Math.max(lean,p.lean)
    gears.add(p.gear)
    bump ||= contact>0
  })
  assert.ok(pass>980&&pass<FINISH)
  assert.ok(lean>.76&&lean<1.06)
  assert.ok(gears.has(3)&&gears.has(6))
  assert.equal(bump,false)
  assert.equal(r.result,'Victory')
  assert.ok(r.player.finish>31&&r.player.finish<34)
  assert.ok(r.gap>0)
  assert.ok(Math.abs(r.player.finish-r.time)<STEP)
})

test('a steady steering input carries the lean into the corner',()=>{
  for(const entry of [790,800,814]){
    let peak=0, drop=0
    const result=run(p=>p.s<COAST?{...controls(p),steer:p.s>entry&&p.s<(entry===814?940:925)?1:0}:controls(p),({player:p})=>{
      if(p.s<entry||p.s>865)return
      peak=Math.max(peak,p.lean)
      drop=Math.max(drop,peak-p.lean)
    })
    assert.ok(result.player.finish)
    assert.ok(peak>.74)
    assert.ok(drop<.1,'bike stood up by '+(drop*180/Math.PI).toFixed(1)+' degrees')
  }
})

test('the last downshift happens under braking before full lean, and third holds to the exit',()=>{
  let last=5
  run(controls,({player:p})=>{
    if(p.gear<last&&p.s<COAST){
      assert.ok(p.brake>.7)
      assert.ok(Math.abs(p.lean)<.45)
    }
    if(p.s>825&&p.s<947)assert.equal(p.gear,3)
    last=p.gear
  })
})

test('the suspension follows the raised coastal repairs without launching either bike',()=>{
  for(const marker of [670,684]){
    let onRepairs=false
    const r=run(p=>controls(p,marker),({player,rival})=>{
      for(const b of [player,rival])if(b.s>1140&&b.s<1765){
        assert.ok(b.air<.001)
        if(Math.abs(b.heave)>.001)onRepairs=true
      }
    })
    assert.ok(r.player.finish&&onRepairs)
  }
})

test('the fork and shock cross a service repair in wheelbase order',()=>{
  const r=newRace(),p=r.player
  let front=0,rear=0,frame=0
  while(p.s<18&&!r.result){
    step(r,open)
    if(p.s<9)continue
    const offset=.706*p.vx/p.v
    assert.equal(p.frontStep,roadRelief(p.s+.706,p.x+offset))
    assert.equal(p.rearStep,roadRelief(p.s-.706,p.x-offset))
    if(!front&&p.frontStep<-.004)front=p.s
    if(!rear&&p.rearStep<-.004)rear=p.s
    if(!frame&&p.ripple<-.002)frame=p.s
  }
  assert.ok(front>10&&frame>front)
  assert.ok(Math.abs(rear-front-1.412)<STEP*p.v)
})

test('free wheels cannot transmit road ripples or brake load through the arms',()=>{
  const r=newRace(),p=r.player
  while(!r.result&&p.flight<.17)step(r,open)
  assert.ok(p.air>.1)
  for(let j=0;j<20;j++){
    step(r,{gas:0,brake:1,steer:0})
    assert.ok(p.air>0)
    assert.ok(p.frontStep===0&&p.rearStep===0)
    assert.ok(Math.abs(p.surge)<.003&&p.posture<.01)
  }
})

test('the rider looks through the bend before tipping in and holds the upper body inside on exit',()=>{
  const r=newRace(),p=r.player
  const reach=s=>{
    while(!r.result&&p.s<s)step(r,controls(p))
    assert.ok(!r.result)
  }
  reach(780)
  assert.ok(p.gaze>.1&&Math.abs(p.lean)<.04)
  reach(813)
  assert.ok(p.hips>p.shoulders+.06&&p.shoulders>0)
  reach(867)
  assert.ok(p.shoulders>.7&&p.hips>.7&&p.posture<.1)
  reach(930)
  assert.ok(p.shoulders>p.hips+.05&&p.gaze<.2)
})

test('braking earlier changes the winner without changing the opposing pace',()=>{
  const slow=run(p=>controls(p,670))
  const fast=run(controls)
  assert.equal(slow.result,'Second place')
  assert.ok(slow.gap<0)
  // Running alongside No. 27 on the coast costs both riders a few hundredths.
  assert.ok(Math.abs(fast.player.finish+fast.gap-slow.rival.finish)<.08)
  const snapshot=structuredClone(slow)
  step(slow,open)
  assert.deepEqual(snapshot,slow)
})

test('flight follows gravity, ends in suspension compression and depends on speed',()=>{
  function jump(gas){
    const r=newRace(),p=r.player
    let height=0,start=0,landing=0,compression=0
    while(p.s<680 && r.time<24){
      const vy=p.vy, air=p.air
      step(r,{...open,gas})
      assert.ok(Math.abs(p.y-elevation(p.s)-p.air)<.0002)
      height=Math.max(height,p.air)
      if(p.air>.001&&!start)start=p.s
      if(air>.01&&p.air>.01)assert.ok(Math.abs(p.vy-vy+9.81*STEP)<1e-8)
      if(p.landed>.05&&!landing)landing=p.s
      if(landing)compression=Math.min(compression,p.heave)
    }
    assert.ok(start>CREST-20&&start<CREST+5)
    assert.ok(landing>CREST&&landing<670)
    assert.ok(compression<-.01)
    return height
  }
  const fast=jump(1)
  assert.ok(fast>.4&&fast<.78)
  assert.ok(jump(.5)<fast*.5)
})

test('a crossfall change on the landing does not launch either bike twice',()=>{
  const r=newRace()
  const touchdown=new Set()
  while(r.player.s<695&&!r.result){
    step(r,open)
    for(const b of [r.player,r.rival]){
      if(b.landed>.05)touchdown.add(b)
      if(touchdown.has(b))assert.ok(b.air<.0002)
    }
  }
  assert.equal(touchdown.size,2)
})

test('the lead bike absorbs the raised lip and carries its momentum into the landing',()=>{
  const r=newRace(),b=r.rival
  let peak=0,airtime=0,landings=0
  while(b.s<685&&!r.result&&r.time<14){
    const velocity=b.vy+b.heaveV, height=b.y+b.heave, flying=b.air>0
    step(r,open)
    if(b.s<560)continue
    const next=b.vy+b.heaveV
    assert.ok(Math.abs(b.y+b.heave-height-.5*(velocity+next)*STEP)<1e-9)
    if(flying)assert.ok(Math.abs(next-velocity+9.81*STEP)<1e-9)
    if(!flying&&b.air>0)assert.ok(b.brace>.2,'take weight on the pegs before takeoff')
    if(b.air>0){
      assert.equal(b.heave,SAG)
      peak=Math.max(peak,b.air)
      airtime+=STEP
    }else if(flying){
      landings++
      assert.ok(b.heaveV<0&&b.brace>.7)
    }
  }
  assert.equal(landings,1)
  assert.ok(peak>.7&&peak<1.1)
  assert.ok(airtime>.55&&airtime<.85)
})

test('No. 27 settles before the lip, pitches up and then picks up drive before landing',()=>{
  const r=newRace(),b=r.rival
  let approach=1,launch=0,highest=0,coast=1
  while(!b.closing&&!r.result&&r.time<12){
    step(r,open)
    if(b.s<CREST-30)continue
    if(!launch&&!b.air)approach=Math.min(approach,b.gas)
    if(!b.air)continue
    const pitch=b.pitch+b.dive
    if(!launch){
      launch=pitch
      assert.ok(b.gas>approach+.1)
    }
    highest=Math.max(highest,pitch)
    coast=Math.min(coast,b.gas)
    assert.equal(b.load,0)
    assert.ok(Math.abs(b.lean)<.08)
  }
  assert.ok(b.closing>0&&coast<.05&&b.gas>.1)
  assert.ok(highest>launch+.01&&highest>b.pitch+b.dive+.01)
})

test('the rear tyre loads first and pitches the fork down into contact',()=>{
  const r=newRace(),b=r.rival
  while(!b.closing&&!r.result&&r.time<12)step(r,open)
  assert.ok(b.closing>0&&b.wheelLift>0)
  const pitch=b.pitch+b.dive
  let rearOnly=0
  for(let i=0;i<18;i++){
    const freeSpeed=b.frontSpeed
    step(r,open)
    assert.equal(b.air,0)
    assert.ok(b.load>0)
    if(b.frontLoad>0)break
    assert.ok(freeSpeed-b.frontSpeed>0&&freeSpeed-b.frontSpeed<.01)
    assert.equal(b.frontStep,0)
    rearOnly+=STEP
  }
  assert.ok(rearOnly>.01&&rearOnly<.06)
  assert.ok(b.frontLoad>0&&b.frontLoad<b.load)
  assert.ok(b.pitch+b.dive<pitch-.01&&b.pitchV<0)
  const landingSpeed=b.frontSpeed
  step(r,open)
  assert.ok(b.frontSpeed<landingSpeed-.1)
})

test('the rider folds on the descent and keeps weight on the pegs through touchdown',()=>{
  const r=newRace(),b=r.rival
  let apex=0,atApex=0
  while(!b.closing&&r.time<12&&!r.result){
    step(r,open)
    if(b.air>apex){
      apex=b.air
      atApex=seatLift(b)
    }
  }
  assert.ok(b.closing>0)
  const atContact=seatLift(b)
  assert.ok(atApex-atContact>.01,'knees should start bending before impact')
  for(let i=0;i<Math.round(.1/STEP);i++)step(r,open)
  const compressed=seatLift(b)
  assert.ok(compressed>.01&&compressed<atContact)
  assert.ok(atContact-compressed<.025,'rider collapsed onto the seat')
  for(let i=0;i<Math.round(.5/STEP);i++)step(r,open)
  assert.ok(Math.abs(seatLift(b))<.01)
})

test('the suspension, shoulders and helmet take the landing in sequence',()=>{
  const r=newRace()
  const traces=[[],[]]
  while(r.player.s<675&&!r.result&&r.time<14){
    const eye=ridingPose(r)
    step(r,open)
    if(r.player.s<565)continue
    const next=ridingPose(r)
    assert.ok(Math.abs(next.y-eye.y)<.3*STEP,'helmet jumped relative to the bars')
    assert.ok(Math.abs(next.chin-eye.chin)<.23*STEP,'gaze snapped down at the landing')
    for(const [i,b] of [r.player,r.rival].entries()){
      if(b.closing||traces[i].length)traces[i].push([-b.heave,b.flex,b.nod])
    }
  }
  for(const trace of traces){
    assert.ok(trace.length>0)
    const [shock,shoulders,neck]=[0,1,2].map(i=>{
      const values=trace.map(row=>row[i])
      return values.indexOf(Math.max(...values))*STEP
    })
    assert.ok(shock>0&&shock<shoulders&&shoulders<neck&&neck<.32)
  }
})

test('free wheels respond to motor torque and brakes without changing the jump trajectory',()=>{
  const launch=newRace()
  while(launch.player.s<CREST)step(launch,open)
  function fly(gas,brake){
    const r=structuredClone(launch)
    for(let i=0;i<68;i++)step(r,{gas,brake,steer:0})
    return r.player
  }
  const drive=fly(1,0),coast=fly(0,0),braking=fly(0,1)
  assert.ok(drive.air>.3)
  assert.equal(drive.air,braking.air)
  assert.equal(drive.v,coast.v)
  assert.equal(drive.frontSpeed,coast.frontSpeed)
  assert.ok(braking.frontSpeed<coast.frontSpeed)
  assert.ok(drive.rearSpeed>coast.rearSpeed&&coast.rearSpeed>braking.rearSpeed)
  assert.ok(drive.pitch>coast.pitch&&coast.pitch>braking.pitch)
  assert.ok(drive.rpm<=14000&&drive.rpm>coast.rpm&&coast.rpm>braking.rpm)
})

test('missing the turn, running into the other bike and sustained left steering all end the race',()=>{
  const straight=run(p=>({...controls(p),steer:0}))
  assert.equal(straight.result,'Off course')
  assert.ok(straight.player.s>800&&straight.player.s<970)
  const contact=run(()=>open)
  assert.equal(contact.result,'Contact')
  const left=run(()=>({...open,steer:-1}))
  assert.equal(left.result,'Off course')
  assert.ok(left.player.x<0&&left.player.s<200)
})

test('a brush beside the rear wheel does not change longitudinal position',()=>{
  const r=newRace(),p=r.player
  r.rival.s=p.s+1.44
  r.rival.x=p.x-.3
  p.vx=-1.6
  const clean=structuredClone(r)
  clean.rival.s+=3
  step(clean,open)
  step(r,open)
  assert.ok(r.bump>0)
  assert.ok(p.vx>r.rival.vx)
  assert.ok(Math.abs(p.s-clean.player.s)<.00001)
  assert.ok(r.rival.vx<clean.rival.vx)
})

test('a glancing pass at the braking boards costs speed without ending the race',()=>{
  const r=newRace(),p=r.player,o=r.rival
  let brushes=0
  while(!r.result&&p.s<785){
    const speed=p.v,closing=p.v-o.v,bump=r.bump
    step(r,{...open,steer:p.s>688&&p.s<704?1:0})
    if(r.bump>bump){
      brushes++
      assert.ok(closing>6.5)
      assert.ok(p.v<speed&&speed-p.v<1)
      assert.ok(p.vx>o.vx)
    }
  }
  assert.equal(brushes,1)
  assert.equal(r.result,'')
  assert.ok(p.s>o.s)
  assert.equal(r.bump,0)
})

test('a small rear tap separates the tyres while hard rear and side impacts end the run',()=>{
  function hit(gap,offset,closing,side){
    const r=newRace(),p=r.player,o=r.rival
    Object.assign(o,{s:p.s+gap,x:p.x-offset,v:p.v-closing,vx:0,lean:p.lean})
    p.vx=-side
    step(r,open)
    return r
  }
  const tap=hit(2.054,0,1.5,0)
  assert.equal(tap.result,'')
  assert.ok(tap.bump>0&&tap.player.v<tap.rival.v)
  assert.ok(tap.rival.s-tap.player.s>=2.05-1e-9)
  assert.equal(hit(2.07,0,9,0).result,'Contact')
  assert.equal(hit(.05,.82,1,6).result,'Contact')
})

test('a short trip onto the coast verge costs grip and speed but the rider can finish',()=>{
  let peak=0,entry=0,slow=Infinity,grip=Infinity,rock=0
  // Run wide on the straight after the bend and come back before the kink.
  const r=run(p=>p.s>1060&&p.s<1215?{...open,steer:p.s<1145?-1:1}:controls(p),({player:p})=>{
    if(p.verge<.5)return
    entry||=p.v
    slow=Math.min(slow,p.v)
    grip=Math.min(grip,p.cornerGrip)
    peak=Math.max(peak,Math.abs(p.x)-width(p.s))
    rock=Math.max(rock,Math.abs(p.rock))
  })
  assert.ok(peak>.4&&entry-slow>2)
  assert.ok(grip<8&&rock>.003)
  assert.equal(r.offTime,0)
  assert.equal(r.player.verge,0)
  assert.ok(r.player.finish)
})

function wide(s,side,distance,lean=0){
  const r=newRace(),x=side*(width(s)+distance)
  Object.assign(r.player,{s,x,v:32,lean,vx:0,vy:32*grade(s,x),y:surfaceY(s,x)})
  step(r,open)
  return r
}

test('leaning over an open verge with both tyres on asphalt is safe',()=>{
  const r=wide(1095,-1,-.05,-.44)
  assert.equal(r.result,'')
  assert.equal(r.player.verge,0)
  assert.equal(r.offTime,0)
})

test('extended and deep departures still end the race',()=>{
  const grass=wide(1095,-1,.4)
  for(let i=0;i<.5/STEP;i++)step(grass,open)
  assert.equal(grass.result,'')
  for(let i=0;i<.6/STEP;i++)step(grass,open)
  assert.equal(grass.result,'Off course')
  assert.ok(Math.abs(grass.player.x)-width(grass.player.s)<.65)
  assert.equal(wide(1095,-1,1.1).result,'Off course')
})

test('the recovery margin stops at kerbs, rails, air fences, signs and poles',()=>{
  assert.equal(wide(70,-1,.1).result,'')
  assert.equal(wide(70,-1,.25).result,'Off course')
  assert.equal(wide(562,1,.06).result,'Off course')
  assert.equal(wide(567,1,.2).result,'')
  assert.equal(wide(820,-1,.23).result,'Off course')
  assert.equal(wide(658,-1,.12).result,'Off course')
  assert.equal(wide(584,1,.12).result,'Off course')
})

test('sitting in the wake only helps while the bikes are in line',()=>{
  function speed(gap,dx){
    const r=newRace()
    r.rival.s=r.player.s+gap
    r.rival.x=r.player.x+dx
    step(r,open)
    return r.player.v
  }
  assert.ok(speed(5,0)>speed(5,1.5))
  assert.equal(speed(5,1.5),speed(30,0))
})

test('No. 27 can retake the lead without clipping a rider who lifts on the coast',()=>{
  let pass=0,reply=0
  const r=run(p=>rider(p,{lift:1380,resume:1480}),({player:p,rival:o,bump})=>{
    if(!pass&&p.s>o.s)pass=p.s
    if(pass&&!reply&&p.s<o.s)reply=p.s
    assert.equal(bump,0)
    if(Math.abs(p.s-o.s)<1)assert.ok(Math.abs(p.x-o.x)>.86)
  })
  assert.ok(pass>980&&pass<1380&&reply>1380)
  assert.equal(r.result,'Second place')
})

test('a blocked rival checks speed and commits to an open side',()=>{
  const start=newRace()
  // Set the scene on the straight between the bend and the first kink.
  while(start.time<16.2&&!start.result)step(start,controls(start.player))
  for(const [x,side] of [[-.9,1],[-.42,-1]]){
    const r=structuredClone(start),p=r.player,o=r.rival
    o.passSide=0
    Object.assign(p,{s:o.s+7,x,v:o.v-5,vx:0})
    p.y=elevation(p.s)
    let brake=0
    for(let t=0;t<5/STEP&&!r.result&&p.s>=o.s;t++){
      step(r,{...open,gas:.93})
      brake=Math.max(brake,o.brake)
      if(o.passSide)assert.equal(o.passSide,side)
      assert.ok(Math.abs(o.x)<width(o.s)-.5)
      assert.equal(r.bump,0)
    }
    assert.ok(brake>.04)
    assert.ok(o.s>p.s&&side*(o.x-p.x)>.85)
  }
})

test('an early turn-in can catch the inside wall with both tyres on the road',()=>{
  const corner=entry=>run(p=>p.s<COAST?{...controls(p),steer:p.s>entry&&p.s<925?1:0}:controls(p))
  // With the smoother roll-in, the second line clears the first
  // stones but clips the return where the wall recess ends.
  for(const [entry,from,to] of [[780,860,871],[784,875,883]]){
    const tight=corner(entry)
    assert.equal(tight.result,'Off course')
    const b=tight.player
    assert.ok(b.s>from&&b.s<to)
    assert.ok(b.x>0&&b.x<width(b.s)-.7)
  }
  assert.equal(corner(800).result,'Victory')
})

test('rolling out of the bend keeps the road in view during a pass',()=>{
  let peak=0,opposite=0,glance=0,alongside=false
  const r=run(controls,({player:p,rival:o,sight,lookV})=>{
    if(p.s<COAST)peak=Math.max(peak,Math.abs(p.rollRate))
    if(p.s>=940&&p.s<1040)opposite=Math.min(opposite,p.lean)
    if(p.s>990&&p.s<1430){
      if(Math.abs(o.s-p.s)<1)alongside=true
      glance=Math.max(glance,Math.abs(sight))
      // The eyes move faster once the road starts to turn again.
      assert.ok(Math.abs(lookV)<(p.s<1190?.5:.8))
    }
  })
  assert.ok(peak<1.43&&opposite>-.13)
  assert.ok(r.player.finish&&alongside&&glance>.08&&glance<.23)
})

test('a full stop, downshift and restart work without reverse travel',()=>{
  const r=newRace(),p=r.player
  for(let t=0;t<8/STEP;t++)step(r,{gas:0,brake:1,steer:0})
  assert.equal(p.v,0)
  assert.equal(p.gear,1)
  const s=p.s
  for(let t=0;t<2/STEP;t++)step(r,open)
  assert.ok(p.s>s+8&&p.v>10)
})

test('fixed physics steps give identical finishes across different rendering cadences',()=>{
  const reference=run(controls)
  for(const fps of [24,30,90,144,240])assert.deepEqual(run(controls,undefined,fps),reference)
})

test('weight transfers through the suspension and the driven wheel slips under power',()=>{
  const r=newRace(),p=r.player
  for(let i=0;i<36;i++)step(r,open)
  assert.ok(p.rearSpeed>p.v&&p.frontLoad<.4*p.load)
  const brake={gas:0,brake:1,steer:0}
  step(r,brake)
  assert.ok(p.dive>0,'the fork cannot dive instantly')
  for(let i=0;i<48;i++)step(r,brake)
  assert.ok(p.dive<0&&p.frontLoad>.7*p.load)
  assert.ok(p.frontSpeed<p.v)
})

test('a loaded rear tyre shares grip between drive and cornering',()=>{
  const r=newRace(),p=r.player
  while(p.s<932&&!r.result)step(r,controls(p))
  const upright=structuredClone(r)
  upright.player.lean=0
  const unloaded=structuredClone(upright)
  unloaded.player.frontLoad=.9*p.load
  for(const race of [r,upright,unloaded])step(race,open)
  assert.ok(p.thrust>0&&p.thrust<upright.player.thrust)
  assert.ok(unloaded.player.thrust<p.thrust)
  assert.ok(p.scrub>0)
})

test('the helmet banks progressively and the rider stays inside as the bike stands up',()=>{
  let lean=0,tilt=0,exit=false
  const r=run(controls,r=>{
    const p=r.player
    lean=Math.max(lean,p.lean)
    tilt=Math.max(tilt,-r.tilt)
    if(p.s>940&&p.s<963&&p.rollRate<-1&&p.hips>Math.sin(p.lean))exit=true
    if(p.air)assert.equal(p.load,0)
    assert.ok(Math.abs(r.tiltV)<.9&&Math.abs(r.horizonV)<.8)
  })
  assert.ok(r.player.finish&&exit)
  assert.ok(tilt>.18*lean&&tilt<.45*lean)
})
