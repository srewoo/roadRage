import test from 'node:test'
import assert from 'node:assert/strict'
import {newRace,practiceStart,step,COAST} from '../src/race.js'
import {rider} from './rider.js'
import {width} from '../src/track.js'
import {recorder,delta,saveSplits,loadSplits,deltaText,GAP} from '../src/delta.js'

const flat={gas:1,brake:0,steer:0}
const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}

test('without remounts a fall still ends the race at once',()=>{
  const race=newRace()
  while(!race.result&&race.time<40)step(race,flat)
  assert.match(race.result,/^(Off course|Contact)$/)
  assert.equal(race.remounts,0)
})

test('a fall puts the rider back on the road, slow and upright, with the clock running',()=>{
  const race=newRace()
  race.recover=3
  let before
  while(!race.remounts&&race.time<40){before={s:race.player.s,time:race.time};step(race,flat)}
  const p=race.player
  assert.equal(race.remounts,1)
  assert.equal(race.result,'')
  assert.ok(Math.abs(p.x)<.1&&Math.abs(p.x)<width(p.s))
  assert.ok(p.v<=6.5&&p.v>0&&Math.abs(p.lean)<.4)
  assert.ok(p.s<=before.s-10&&p.s>before.s-25)
  assert.ok(race.time>before.time)
  assert.equal(p.number,0)
  for(const o of race.rivals)assert.ok(Math.abs(o.s-p.s)>=5.5||Math.abs(o.s-before.s)>=8)
})

test('the allowance runs out and practice never remounts',()=>{
  const race=newRace()
  race.recover=1
  while(!race.result&&race.time<60)step(race,flat)
  assert.equal(race.remounts,1)
  assert.match(race.result,/^(Off course|Contact)$/)
  const bend=practiceStart()
  bend.recover=3
  while(!bend.result&&bend.time<40)step(bend,flat)
  assert.equal(bend.remounts,0)
  assert.match(bend.result,/^(Off course|Contact)$/)
})

test('a rider can remount, ride on and still be classified',()=>{
  const race=newRace()
  race.recover=3
  while(!race.result&&race.time<90){
    const p=race.player,late=race.remounts>0,clean=rider(p,{marker:760,pace:.97})
    step(race,late?{...clean,gas:clean.gas||p.s<COAST&&p.v<36}:{gas:1,brake:0,steer:0})
  }
  assert.ok(race.remounts>=1)
  assert.ok(race.standings,'finished: '+race.result+' at '+Math.floor(race.player.s))
  assert.equal(race.player.position,4)
})

test('splits interpolate each mark and compare against the best run',()=>{
  const run=recorder()
  run.add(-5,0);run.add(5,1);run.add(25,2)
  assert.equal(run.at[0],.5)
  assert.equal(run.at[1],1.25)
  assert.equal(run.at[2],1.75)
  assert.equal(delta(run.at,[.4,1.5,2],24),-.25)
  assert.equal(delta(run.at,[.4,1.5,2],5),.5-.4)
  assert.equal(delta(run.at,null,24),null)
  assert.equal(delta(run.at,[.4],3*GAP),null)
  assert.equal(deltaText(-.254),'−0.25')
  assert.equal(deltaText(.1),'+0.10')
})

test('only a quicker run replaces the stored splits',()=>{
  const s=store()
  assert.equal(loadSplits('race',s),null)
  assert.equal(saveSplits('race',29.5,[.5,1.25],s),true)
  assert.equal(saveSplits('race',29.9,[.6,1.4],s),false)
  assert.deepEqual(loadSplits('race',s).at,[.5,1.25])
  assert.equal(saveSplits('race',29.1,[.4,,1.1],s),true)
  assert.deepEqual(loadSplits('race',s),{finish:29.1,at:[.4,null,1.1]})
  s.setItem('roadRage:splits:race','{bad')
  assert.equal(loadSplits('race',s),null)
})

test('a free ride has the road to itself, survives falls and times the full course',async()=>{
  const {freeRide}=await import('../src/race.js')
  const {FINISH}=await import('../src/track.js')
  const {feedback}=await import('../src/results.js')
  const race=freeRide()
  assert.ok(race.free&&race.practice&&race.recover>10)
  assert.equal(race.player.position,4)
  while(!race.result&&race.time<120){
    const p=race.player,clean=rider(p,{marker:760,pace:.97})
    step(race,race.remounts?{...clean,gas:clean.gas||p.s<COAST&&p.v<36}:{gas:1,brake:0,steer:0})
    assert.equal(race.contacts,0)
  }
  assert.equal(race.result,'Run complete')
  assert.ok(race.remounts>=1)
  assert.equal(race.practiceTime,race.player.finish)
  assert.ok(race.player.s>=FINISH)
  assert.match(feedback(race),/full course.*fall/)
  for(const b of race.rivals)assert.equal(b.finish,0)
})

test('the stability assist saves a run that an over-eager rider would lose',()=>{
  // Eight percent over the rivals' corner pace with the throttle pinned
  // wherever the brakes are off: too much for the tyres without the aids.
  const ride=assist=>{
    const race=newRace()
    race.assist=assist
    while(!race.result&&race.time<60){
      const p=race.player,base=rider(p,{pace:1.08})
      step(race,{...base,gas:p.s>COAST?!base.brake:base.gas})
    }
    return race
  }
  const raw=ride(0),aided=ride(1)
  assert.equal(raw.result,'Off course')
  assert.ok(raw.player.s>COAST)
  assert.ok(aided.player.finish,'assisted run ended '+aided.result+' at '+Math.floor(aided.player.s))
})

test('a three-lap race carries every gap and place across the line and classifies once',async()=>{
  const {FINISH,width}=await import('../src/track.js')
  const race=newRace({laps:3})
  const laps=[],gaps=[]
  let before
  while(!race.result&&race.time<150){
    const lap=race.lap
    before=race.riders.map(b=>({s:b.s,v:b.v,position:b.position}))
    step(race,rider(race.player,{pace:1.02,keep:true}))
    for(const b of race.riders)assert.ok(Math.abs(b.x)<width(b.s),'No. '+b.number+' off the road at '+Math.floor(b.s)+' on lap '+race.lap)
    if(race.lap===lap)continue
    laps.push(race.lastLap)
    // One physics step of travel, with the same order and speeds.
    for(const [i,b] of race.riders.entries()){
      const moved=b.s+FINISH-before[i].s
      assert.ok(moved>0&&moved<1,'rider '+b.number+' moved '+moved)
      assert.ok(Math.abs(b.v-before[i].v)<.5)
      assert.equal(b.position,before[i].position)
      assert.equal(b.finish,0)
    }
    gaps.push(race.rival.s-race.player.s)
  }
  assert.equal(laps.length,2)
  assert.equal(race.lap,2)
  assert.ok(race.standings&&race.standings.length===4,'ended '+race.result+' at '+Math.floor(race.player.s))
  assert.ok(race.player.finish>88&&race.player.finish<108)
  for(const t of laps)assert.ok(t>28&&t<36)
  assert.ok(Math.abs(laps[0]+laps[1]-race.lapStart)<1e-9)
  const times=race.standings.map(o=>o.time)
  assert.deepEqual(times,times.slice().sort((a,b)=>a-b))
  assert.ok(times.every(t=>t>80))
})

test('a sprint never starts another lap and a free ride can run three',async()=>{
  const {freeRide}=await import('../src/race.js')
  const sprint=newRace()
  while(!sprint.result&&sprint.time<60)step(sprint,rider(sprint.player))
  assert.equal(sprint.lap,0)
  const free=freeRide({laps:3})
  while(!free.result&&free.time<150)step(free,rider(free.player,{pace:1,keep:true}))
  assert.equal(free.result,'Run complete')
  assert.equal(free.lap,2)
})
