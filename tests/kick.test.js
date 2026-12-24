import test from 'node:test'
import assert from 'node:assert/strict'
import {newRace,step} from '../src/race.js'

const ride={gas:1,brake:0,steer:0},boot={...ride,kick:true}
function level(race,offset=1){
  const p=race.player,o=race.rivals[0]
  Object.assign(o,{s:p.s+.3,x:p.x+offset,v:p.v,vx:0})
  for(const far of race.rivals.slice(1))far.s=p.s+80
  return o
}

test('a kick pushes a rider alongside away and costs them speed',()=>{
  const hit=newRace(),clean=newRace()
  const o=level(hit),same=level(clean)
  step(hit,boot);step(clean,ride)
  assert.equal(hit.kicks,1)
  assert.ok(o.vx>same.vx+2&&o.v<same.v-2)
  assert.ok(hit.player.vx<clean.player.vx&&hit.player.v<clean.player.v)
  assert.ok(o.yieldTime>0&&o.grudge===1)
  assert.equal(hit.result,'')
})

test('a kick has a cooldown and a miss costs drive',()=>{
  const race=newRace()
  level(race)
  step(race,boot);step(race,boot)
  assert.equal(race.kicks,1)
  const miss=newRace(),clean=newRace()
  for(const r of [miss,clean])for(const o of r.rivals)o.s=r.player.s+80
  step(miss,boot);step(clean,ride)
  assert.deepEqual([miss.kicks,miss.misses],[0,1])
  assert.ok(miss.player.v<clean.player.v)
})

test('riders out of reach cannot be kicked',()=>{
  for(const offset of [.3,1.8]){
    const race=newRace()
    level(race,offset)
    step(race,boot)
    assert.equal(race.kicks,0)
  }
})

test('a kicked rider shoves back once when level again, never unprovoked',()=>{
  const race=newRace(),calm=newRace()
  step(race,{...boot,kick:(level(race),true)})
  for(let i=0;i<360&&!race.result;i++){
    level(race,-1);level(calm,-1)
    step(race,ride);step(calm,ride)
  }
  assert.equal(race.shoves,1)
  assert.equal(calm.shoves,0)
  assert.equal(race.rivals[0].grudge,0)
})
