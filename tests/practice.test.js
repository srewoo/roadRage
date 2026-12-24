import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newRace,practiceStart,rollIn,rollOut,step,STEP} from '../src/race.js'
import {BEND_EXIT} from '../src/track.js'
import {braking,feedback,personalBest} from '../src/results.js'

const open={gas:1,brake:0,steer:0}
const corner=p=>({gas:p.s<684||p.s>918,brake:p.s>=684&&p.v>45&&p.s<846,steer:p.s>814&&p.s<940?1:0})
function practice(input=corner){
  const r=practiceStart()
  rollIn(r,1)
  for(let i=0;i<15/STEP&&!r.result;i++)step(r,input(r.player))
  return r
}

test('a practice retry restores all four bikes exactly as they arrive in a full race',()=>{
  const race=newRace(),r=practiceStart()
  rollIn(r,1)
  while(race.player.s<r.player.s&&!race.result)step(race,open)
  for(const key of ['player','rival','riders','head','lift','horizon','pressure','sight'])assert.deepEqual(r[key],race[key])
  const missed=practice(()=>open)
  assert.equal(missed.result,'Contact')
  assert.match(feedback(missed),/150 and 100/)
  assert.equal(missed.practiceTime,undefined)
  const again=practiceStart()
  rollIn(again,1)
  assert.deepEqual(again,r)
})

test('bend timing stops at the exit and reports actual brake and turn-in data',()=>{
  const r=practice()
  assert.equal(r.result,'Bend clear')
  assert.ok(r.player.s>=BEND_EXIT&&r.player.s<BEND_EXIT+.5)
  assert.ok(r.practiceTime>9&&r.practiceTime<=r.time&&r.time-r.practiceTime<STEP)
  assert.ok(r.brakeAt>=684&&r.brakeAt<684.5)
  assert.match(braking(r),/24 m before.*165 km\/h/)
  const time=r.practiceTime
  for(let i=0;i<180;i++)rollOut(r)
  assert.equal(r.practiceTime,time)
  assert.equal(r.player.finish,0)
  assert.equal(r.rival.finish,0)
  assert.equal(r.result,'Bend clear')
})

test('practice and race bests stay separate at displayed millisecond precision',()=>{
  assert.match(personalBest('bend',9.55),/First/)
  assert.match(personalBest('race',29.101),/First/)
  assert.match(personalBest('bend',9.5002),/0.050 s faster/)
  assert.match(personalBest('bend',9.5004),/Matched/)
  assert.match(personalBest('race',29.155),/29.101 s.*\+0.054 s/)
})

test('a rider catching No. 27 at the practice exit leaves room during the result',()=>{
  for(const [brake,turn,release] of [[685,820,915],[685,810,915],[670,800,900]]){
    const r=practice(p=>({gas:p.s<brake||p.s>release,brake:p.s>=brake&&p.v>45&&p.s<846,steer:p.s>turn&&p.s<release?1:0}))
    const {player:p,rival:o}=r
    assert.ok(r.practiceTime)
    for(let i=0;i<180;i++){
      rollOut(r)
      assert.equal(r.bump,0)
      if(Math.abs(p.s-o.s)<1.7)assert.ok(Math.abs(p.x-o.x)>.3)
    }
  }
})
