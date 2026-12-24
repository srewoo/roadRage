import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newRace,rollOut,step,STEP} from '../src/race.js'
import {grade,surfaceY,width} from '../src/track.js'
import {feedback} from '../src/results.js'
import {rider} from './rider.js'

const open={gas:1,brake:0,steer:0}
function race(ride={},watch){
  const r=newRace(),p=r.player
  while(!r.result&&r.time<45){
    step(r,rider(p,ride))
    assert.equal(r.contacts,0,'unexpected contact at '+p.s)
    watch?.(r)
  }
  assert.ok(p.finish)
  return r
}

test('the staggered field races for position, with independent takeoffs, braking and lean',()=>{
  const grid=newRace()
  assert.deepEqual(grid.rivals.map(b=>b.number),[27,8,64])
  assert.equal(grid.rival,grid.rivals[0])
  const passes=[],places=new Set()
  const stats=grid.rivals.map(()=>({peak:0,lean:0,landings:0}))
  const r=race({},r=>{
    places.add(r.player.position)
    for(const [i,b] of r.rivals.entries()){
      const a=stats[i]
      assert.ok(Math.abs(b.x)<width(b.s)-.45)
      if(b.wheelLift>0)a.launch??=r.time
      if(b.brake>.2)a.brake??=b.s
      if(b.wheelLift===0&&a.flying)a.landings++
      a.flying=b.wheelLift>0
      a.peak=Math.max(a.peak,b.wheelLift)
      a.lean=Math.max(a.lean,b.lean)
    }
    for(const b of r.riders)for(const o of r.riders){
      if(b.lastS<=o.lastS&&b.s>o.s){
        assert.ok(Math.abs(b.x-o.x)>1)
        passes.push([b.number,o.number])
      }
    }
  })
  assert.deepEqual([...places],[4,3,2,1])
  assert.ok(passes.some(([a,b])=>a===27&&b===8))
  assert.ok(passes.some(([a,b])=>a===27&&b===64))
  assert.equal(r.result,'Victory')
  for(const a of stats){
    assert.equal(a.landings,1)
    assert.ok(a.peak>.3&&a.lean>.75)
  }
  for(const key of ['launch','brake','lean'])assert.equal(new Set(stats.map(a=>a[key])).size,3)
})

test('all four places agree with the live timing beam, including late replies',()=>{
  for(const [index,pace] of [1.03,.99,.96,.93].entries()){
    const r=race({pace})
    assert.equal(r.player.position,index+1)
    assert.equal(r.result,['Victory','Second place','Third place','Fourth place'][index])
    assert.match(feedback(r),/No\. 27/)
    const table=structuredClone(r.standings)
    for(let i=0;i<2/STEP;i++)rollOut(r)
    const actual=r.riders.map(b=>({number:b.number,time:b.finish})).sort((a,b)=>a.time-b.time)
    assert.deepEqual(table,actual)
    assert.deepEqual(r.standings,actual)
    assert.equal(r.gap,r.rival.finish-r.player.finish)
    for(const b of r.riders)assert.equal(actual[b.position-1].number,b.number)
  }
})

test('earlier braking lets No. 8 pass on the descent and the player respond on exit',()=>{
  let ahead=false,reply=false
  const r=race({marker:655,pace:1},({player:p,rivals:[,orange]})=>{
    if(p.s>650&&p.s<810&&orange.s>p.s)ahead=true
    if(p.s>1013&&ahead&&orange.s<p.s)reply=true
  })
  assert.ok(ahead&&reply)
  assert.equal(r.player.position,3)
})

test('a small lateral offset is enough to hold a lane for a closing player',()=>{
  let passed=false
  race({marker:670},({player:p,rivals:[,,b]})=>{
    if(p.s>b.s&&p.lastS<=b.lastS){
      assert.ok(Math.abs(p.x-b.x)>.9)
      passed=true
    }
  })
  assert.ok(passed)
})

test('No. 64 backs out of a lane the player closes against the verge',()=>{
  // On the straight after the bend, with No. 64 committed to the right
  // and closing, the player moves across. The rival has to brake and drop
  // back without touching the player or leaving the road.
  const r=newRace(),p=r.player,[lead,orange,b]=r.rivals
  while(r.time<16.2&&!r.result)step(r,rider(p))
  lead.s=p.s+120
  orange.s=p.s+90
  Object.assign(p,{x:.8,vx:0})
  Object.assign(b,{s:p.s-4,x:p.x+1.4,v:p.v+4,vx:0,passSide:1,passTarget:0,yieldTime:0})
  for(const q of [p,b])q.y=surfaceY(q.s,q.x)
  let brake=0
  for(let t=0;t<2/STEP&&!r.result;t++){
    step(r,{gas:.85,brake:0,steer:t*STEP<.9?.6:0})
    brake=Math.max(brake,b.brake)
    assert.equal(r.contacts,0)
    assert.equal(r.bump,0)
    assert.ok(Math.abs(b.x)<width(b.s)-.5)
  }
  assert.equal(r.result,'')
  assert.ok(brake>.5)
  assert.ok(p.s-b.s>6)
})

// Put a rider on the road at a station, lane, speed and lateral speed.
function place(b,s,x,v,vx=0){
  Object.assign(b,{s,x,v,vx,y:surfaceY(s,x),vy:v*grade(s,x)})
}

test('each competitor can cancel a pass when another rider converges into its path',()=>{
  for(const number of [27,8,64])for(const closing of [false,true]){
    const r=newRace(),b=r.rivals.find(o=>o.number===number)
    const [left,right]=r.rivals.filter(o=>o!==b)
    place(r.player,5,0,60)
    place(b,0,0,65)
    b.passSide=-1
    b.passTarget=0
    place(left,5.6,-2.2,closing?60:66,closing?1.12:0)
    place(right,5.5,1.52,66)
    step(r,open)
    assert.equal(b.passSide,closing?0:-1)
    if(closing){
      assert.equal(b.drive,0)
      assert.ok(b.stop>.8)
    }
    for(let i=0;i<1/STEP;i++){
      step(r,open)
      assert.equal(r.contacts,0)
      assert.ok(r.player.s-b.s>2)
    }
  }
})

test('the strongest aligned tow applies once and moves with the leading bike',()=>{
  const acceleration=(near,far)=>{
    const r=newRace(),[a,b,c]=r.rivals
    place(a,45,-1,60)
    place(b,6,near,60)
    place(c,10,far,60)
    place(r.player,0,0,60)
    step(r,open)
    return r.player.accel
  }
  assert.ok(acceleration(0,2)>acceleration(-2,2))
  assert.equal(acceleration(0,0),acceleration(0,2))
  assert.ok(acceleration(2,0)>acceleration(2,-2))
})

test('a rider covers the inside only for a challenger closing before turn-in',()=>{
  function line(speed){
    const r=newRace(),[a,b,c]=r.rivals
    place(a,730,-.85,60)
    place(b,770,1,55)
    place(c,785,-1,54)
    place(r.player,722,-.82,speed)
    step(r,open)
    return a.line
  }
  assert.ok(line(64)>line(58))
})

test('contact between competitors separates them without shaking the player',()=>{
  const r=newRace(),[a,b]=r.rivals
  place(a,12,-.18,62,.55)
  place(b,12,.18,62,-.55)
  step(r,open)
  assert.ok(b.x-a.x>.7&&a.vx<b.vx)
  assert.ok(r.contacts)
  assert.equal(r.bump,0)
  assert.equal(r.result,'')
})
