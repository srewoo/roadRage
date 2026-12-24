import test from 'node:test'
import assert from 'node:assert/strict'
import {sanitize,choices,options,defaults,setOption,cycle,loadOptions,raceSetup,renderBudget,cameraView} from '../src/settings.js'
import {newSeries,scoreRound,table,classify,roundSetup,roundFormat,ROUNDS} from '../src/championship.js'
import {newRace,rollingStart,step} from '../src/race.js'

const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}

test('stored options fall back to defaults when missing or invalid',()=>{
  const clean=sanitize({difficulty:'godlike',bike:'open',extra:1})
  assert.equal(clean.difficulty,'pro')
  assert.equal(clean.bike,'open')
  assert.deepEqual(Object.keys(clean),Object.keys(choices))
  assert.deepEqual(sanitize(null),sanitize({}))
})

test('options persist, reject unknown values and wrap when cycled',()=>{
  const s=store()
  assert.equal(setOption('camera','sideways',s),false)
  assert.equal(setOption('camera','low',s),true)
  assert.equal(cycle('camera',1),'helmet')
  assert.equal(cycle('camera',-1),'steady')
  setOption('camera','helmet',s)
  assert.equal(loadOptions(s).camera,'helmet')
  assert.equal(loadOptions({getItem(){throw new Error('blocked')}}).camera,'helmet')
})

test('every choice resolves to a setup, a render budget and a view',()=>{
  for(const key in choices)for(const value of choices[key]){
    options[key]=value
    const {bike,rivals}=raceSetup()
    assert.ok(bike.power>0&&rivals.power>0)
    assert.equal(typeof renderBudget().amortise,'boolean')
    assert.ok(cameraView().fov>=1)
  }
  Object.assign(options,defaults)
})

test('the simulation setup leaves the tuned race untouched',()=>{
  options.ride='sim'
  const a=newRace(),b=newRace(raceSetup())
  Object.assign(options,defaults)
  const input={gas:1,brake:0,steer:0}
  for(let i=0;i<900;i++){step(a,input);step(b,input)}
  assert.equal(a.player.s,b.player.s)
  assert.equal(a.rivals[0].s,b.rivals[0].s)
})

test('bike classes and rival pace change straight-line speed as described',()=>{
  const run=setup=>{
    const r=newRace(setup),input={gas:1,brake:0,steer:0}
    for(let i=0;i<180*4;i++)step(r,input)
    return r
  }
  const base=run()
  const quick=run({bike:{power:1.07,roll:.9,grip:.985}})
  const light=run({bike:{power:.9,roll:1.14,grip:1.035}})
  assert.ok(quick.player.s>base.player.s&&base.player.s>light.player.s)
  const easy=run({rivals:{power:.93,corner:.955,brake:9}})
  assert.ok(easy.rivals[0].s<base.rivals[0].s)
  assert.equal(rollingStart({bike:{power:.9,roll:1.14,grip:1.035}}).player.tuneRoll,1.14)
})

test('a championship scores three rounds and then closes',()=>{
  const s=newSeries()
  scoreRound(s,{order:[0,27,8,64]})
  assert.deepEqual([s.round,s.points[0],s.points[64]],[2,25,13])
  scoreRound(s,{order:[27,8,64],retired:[0]})
  assert.deepEqual([s.round,s.points[0],s.points[27],s.last[0]],[3,25,45,0])
  scoreRound(s,{order:[0,8,27,64]})
  assert.equal(s.done,true)
  assert.equal(s.round,ROUNDS)
  assert.deepEqual(table(s).map(r=>[r.number,r.points]),[[27,61],[8,56],[0,50],[64,42]])
  const points={...s.points}
  scoreRound(s,{order:[0,27,8,64]})
  assert.deepEqual(s.points,points)
})

test('a tie on points goes to the better latest round',()=>{
  const s=newSeries()
  scoreRound(s,{order:[0,27,8,64]})
  scoreRound(s,{order:[27,0,8,64]})
  assert.deepEqual(table(s).slice(0,2).map(r=>r.number),[27,0])
})

test('a retirement keeps the rivals in road order, and rounds get harder',()=>{
  const race=newRace()
  race.result='Off course'
  const {order,retired}=classify(race)
  assert.deepEqual(retired,[0])
  assert.deepEqual(order,race.rivals.slice().sort((a,b)=>a.position-b.position).map(b=>b.number))
  const base={bike:{power:1,roll:1,grip:1},rivals:{power:1,corner:1,brake:0}}
  const first=roundSetup({round:1},base),last=roundSetup({round:3},base)
  assert.ok(first.rivals.power<1&&last.rivals.power>1)
  assert.equal(base.rivals.power,1)
  assert.equal(last.bike,base.bike)
})

test('the championship is two sprints and a three-lap feature, and Distance sets a single race',()=>{
  const base={bike:{power:1,roll:1,grip:1},rivals:{power:1,corner:1,brake:0},laps:1}
  assert.deepEqual([1,2,3].map(round=>roundSetup({round},base).laps),[1,1,3])
  assert.match(roundFormat(3).name,/3 laps/)
  assert.equal(raceSetup().laps,1)
  options.distance='laps'
  assert.equal(raceSetup().laps,3)
  assert.equal(newRace(raceSetup()).laps,3)
  Object.assign(options,defaults)
  assert.equal(newRace().laps,1)
})

test('on Easy a rider who only holds the throttle gets round, wins and keeps the limit after a fall',async()=>{
  const {safePace}=await import('../src/race.js')
  const {width}=await import('../src/track.js')
  options.difficulty='rookie'
  options.ride='sim'
  const setup=raceSetup()
  Object.assign(options,defaults)
  assert.ok(setup.limit&&setup.rivals.ease<1)
  for(const steer of [0,'corner']){
    const race=newRace(setup),p=race.player
    race.recover=3
    race.assist=1
    let top=0
    while(!race.result&&race.time<90){
      // No brake at all. Either hands off, or the key held towards each corner.
      const {curvature}=await import('../src/track.js'),k=curvature(p.s+.5*p.v)
      step(race,{gas:1,brake:0,steer:steer&&Math.abs(k)>.0025?Math.sign(k):0})
      top=Math.max(top,p.v)
      assert.ok(p.v<safePace(p.s)+6,'over the limit at '+Math.floor(p.s))
      for(const b of race.rivals)assert.ok(Math.abs(b.x)<width(b.s)-.4)
    }
    assert.equal(race.result,'Victory')
    assert.equal(race.remounts,0)
    assert.ok(top*3.6<212&&top*3.6>195)
    assert.ok(race.gap>.2&&race.gap<2.5,'won by '+race.gap)
  }
  // Overriding the limiter by force shows it survives a remount.
  const race=newRace(setup),p=race.player
  race.recover=3
  p.x=9
  step(race,{gas:1,brake:0,steer:0})
  assert.equal(race.remounts,1)
  assert.deepEqual([p.topSpeed,p.ease],[setup.limit.top,1])
})

test('Normal leaves the machine unrestricted',()=>{
  options.ride='sim'
  const setup=raceSetup()
  Object.assign(options,defaults)
  assert.equal(setup.limit,undefined)
  const race=newRace(setup)
  assert.deepEqual([race.player.topSpeed,race.player.ease,race.rivals[0].ease],[81.5,0,0])
})
