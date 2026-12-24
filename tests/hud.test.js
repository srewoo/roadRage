import {test} from 'node:test'
import assert from 'node:assert/strict'
import {rider} from './rider.js'
import {clockText,raceTiming} from '../src/hud.js'
import {newRace,rollingStart,rollIn,step} from '../src/race.js'

test('the race clock carries rounded milliseconds into the next minute',()=>{
  assert.equal(clockText(-.5),'0:00.000')
  assert.equal(clockText(6.0123),'0:06.012')
  assert.equal(clockText(59.9998),'1:00.000')
})

test('the gap uses the time the next rider passed our position, even if we stop',()=>{
  const r=newRace(),p=r.player,o=r.rival
  o.s=4
  const sample=raceTiming(r)
  r.time=.1
  o.s=10
  p.s=8.5
  // The rival covered 6 m in 100 ms, passing 8.5 m at 75 ms.
  const split=sample()
  assert.equal(split.number,27)
  assert.ok(Math.abs(split.gap-.025)<1e-6)
  assert.deepEqual(sample(),split)
  r.time=.3
  o.s=18
  o.v=35
  assert.ok(Math.abs(sample().gap-.225)<1e-6)
})

test('overlapping bikes can occupy both sides and clear independently',()=>{
  const r=newRace(),[left,right]=r.rivals
  const sample=raceTiming(r)
  left.s=r.player.s+1.6
  right.s=r.player.s+1.9
  function sides(){
    const {left,right}=sample()
    return [left,right]
  }
  assert.deepEqual(sides(),[true,true])
  left.s+=1
  assert.deepEqual(sides(),[false,true])
  right.x=r.player.x
  assert.deepEqual(sides(),[false,false])
})

test('the live gap follows all three rivals and switches to second place when leading',()=>{
  const r=rollingStart(),p=r.player,read=raceTiming(r),at30Hz=raceTiming(r)
  for(let i=1;i<=30;i++){
    rollIn(r,i/30)
    read()
    at30Hz()
  }
  const opponents=new Set(),positions=new Set()
  let i=0
  while(!r.result&&r.time<35){
    step(r,rider(p))
    const info=read()
    if(++i%6)continue
    const display=at30Hz()
    assert.equal(info.leading,p.position===1)
    const next=r.rivals.find(b=>b.position===(info.leading?2:p.position-1))
    assert.equal(display.number,next.number)
    assert.ok(display.gap>=0&&Math.abs(info.gap-display.gap)<.0005)
    opponents.add(display.number)
    positions.add(p.position)
  }
  assert.deepEqual([...opponents],[27,8,64])
  assert.deepEqual([...positions],[4,3,2,1])
  assert.equal(r.result,'Victory')
})
