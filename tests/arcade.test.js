import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newRace,freeRide,rollIn,step,STEP} from '../src/race.js'
import {laneRider,laneX,nearestLane} from '../src/arcade.js'
import {options,defaults,raceSetup,arcade} from '../src/settings.js'
import {width} from '../src/track.js'

const setup=()=>{Object.assign(options,defaults);return raceSetup()}
const idle={gas:1,brake:0,steer:0,kick:false}

test('arcade is the default handling and rides at a calmer pace',()=>{
  const s=setup()
  assert.equal(arcade(),true)
  assert.equal(s.arcade,true)
  assert.ok(s.limit.top<50&&s.launch<1)
  const race=newRace(s)
  assert.ok(race.player.v<48)
})

test('a tap moves one lane, settles without a wobble and holding carries on',()=>{
  const race=freeRide(setup());rollIn(race,1)
  const ride=laneRider()
  let t=0,peak=-9
  const run=(seconds,steer)=>{
    for(const end=t+seconds;t<end;t+=STEP)step(race,ride(race,{...idle,steer},STEP))
  }
  run(1,0)
  assert.ok(Math.abs(race.player.x-laneX(race.player.s,0))<.25)
  run(.08,1)
  for(const end=t+1.6;t<end;t+=STEP){
    step(race,ride(race,idle,STEP))
    peak=Math.max(peak,race.player.x-laneX(race.player.s,1))
  }
  assert.ok(Math.abs(race.player.x-laneX(race.player.s,1))<.2,'in the right lane')
  assert.ok(peak<.3,'no overshoot past the lane')
  // Held for longer than the repeat, the bike crosses to the far lane
  // and stops there instead of running off the road.
  run(1.6,-1)
  run(1,0)
  assert.equal(nearestLane(race.player.s,race.player.x),-1)
  assert.ok(Math.abs(race.player.x)<width(race.player.s)-1)
})

test('an arcade sprint can be finished from any lane without leaving the road',()=>{
  for(const lane of [-1,0,1]){
    const race=newRace(setup())
    const ride=laneRider()
    let t=0,out=-9,fastest=0
    while(!race.result&&t<90){
      const steer=t<.08?lane:0
      step(race,ride(race,{...idle,steer},STEP))
      t+=STEP
      out=Math.max(out,Math.abs(race.player.x)-width(race.player.s))
      fastest=Math.max(fastest,race.player.v)
    }
    assert.ok(race.player.finish>38,'slower than the 32 s simulation sprint')
    assert.notEqual(race.result,'Off course')
    assert.equal(race.remounts,0)
    assert.ok(out<-.8,'kept clear of the verge')
    assert.ok(fastest*3.6<175)
  }
})

test('simulation handling ignores lanes',()=>{
  options.ride='sim'
  const s=raceSetup()
  Object.assign(options,defaults)
  assert.equal(s.arcade,undefined)
  assert.equal(s.launch,undefined)
})
