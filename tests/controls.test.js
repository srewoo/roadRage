import {test} from 'node:test'
import assert from 'node:assert/strict'
import {keyMap,readControls,stick,readPad,touchSteer} from '../src/controls.js'
import {newRace,step,STEP} from '../src/race.js'

test('fine steering yields to full steering and resumes when the full key lifts',()=>{
  const held=new Map([['KeyW',keyMap.KeyW]]),input={}
  for(const [fine,full,arrow,sign] of [['KeyQ','KeyA','ArrowLeft',-1],['KeyE','KeyD','ArrowRight',1]]){
    function check(steer){
      readControls(held,undefined,input)
      assert.deepEqual(input,{gas:1,brake:0,steer})
    }
    held.set(fine,keyMap[fine])
    check(.3*sign)
    held.set(full,keyMap[full])
    check(sign)
    held.set(arrow,keyMap[arrow])
    held.delete(full)
    check(sign)
    held.delete(arrow)
    check(.3*sign)
    held.delete(fine)
    check(0)
  }
})

test('opposing steering keys cancel across strengths and release independently',()=>{
  const held=new Map([['KeyQ',keyMap.KeyQ],['KeyE',keyMap.KeyE]]),input={}
  readControls(held,undefined,input)
  assert.equal(input.steer,0)
  held.set('KeyD',keyMap.KeyD)
  readControls(held,undefined,input)
  assert.equal(input.steer,0)
  held.delete('KeyQ')
  readControls(held,undefined,input)
  assert.equal(input.steer,1)
})

test('releasing a steering key restores analog input without losing throttle or brake',()=>{
  const pad={gas:.6,brake:0,steer:.42},input={}
  const held=new Map([['KeyS',keyMap.KeyS],['KeyQ',keyMap.KeyQ]])
  readControls(held,pad,input)
  assert.deepEqual(input,{gas:.6,brake:1,steer:-.3})
  held.delete('KeyQ')
  readControls(held,pad,input)
  assert.deepEqual(input,{gas:.6,brake:1,steer:.42})
  held.set(1,-.25)
  readControls(held,pad,input)
  assert.deepEqual(input,{gas:.6,brake:1,steer:-.25})
})

test('standard pads have proportional triggers, a quiet centre and full lock',()=>{
  const pad={connected:true,mapping:'standard',axes:[-.04],buttons:[]}
  assert.deepEqual(readPad(pad),{gas:0,brake:0,steer:0,start:false,pause:false,reset:false,practice:false,hud:false,kick:false})
  pad.buttons[2]={pressed:true}
  assert.ok(readPad(pad).practice)
  for(const sign of [-1,1]){
    assert.equal(stick(sign),sign)
    assert.ok(stick(sign*.25)*sign>0)
    assert.ok(stick(sign*.25)*sign<stick(sign*.5)*sign)
  }
  pad.buttons[6]={value:.48}
  pad.buttons[7]={value:1}
  pad.buttons[8]={pressed:true}
  pad.buttons[14]={pressed:true}
  pad.buttons[9]={pressed:true}
  const state=readPad(pad)
  assert.ok(state.brake>.4&&state.brake<.5)
  assert.equal(state.gas,1)
  assert.equal(state.steer,-1)
  assert.ok(state.pause)
  assert.ok(state.hud)
  assert.equal(readPad({...pad,connected:false}),undefined)
  assert.equal(readPad({...pad,mapping:''}),undefined)
})

test('a thumb can steer proportionally through neutral without lifting',()=>{
  assert.deepEqual([0,40,80,100,120,160,200].map(x=>touchSteer(x,60,140)),[-1,-1,-.5,0,.5,1,1])
})

test('short steering inputs adjust the line progressively with bounded roll acceleration',()=>{
  const start=newRace()
  const gas={gas:1,brake:0,steer:0}
  while(start.time<3)step(start,gas)
  function tap(duration,steer){
    const r=structuredClone(start)
    let peak=0
    for(let i=0;i<2/STEP;i++){
      const before=r.player.rollRate
      step(r,i*STEP<duration?{...gas,steer}:gas)
      const limit=r.player.rollRate*before>0&&Math.abs(r.player.rollRate)>Math.abs(before)?10.01:21
      assert.ok(Math.abs(r.player.rollRate-before)<=limit*STEP)
      peak=Math.max(peak,Math.abs(r.player.rollRate))
    }
    assert.equal(r.result,'')
    assert.ok(peak<1.57)
    return r.player.x
  }
  const zero=tap(0,0),trim=tap(.1,.35),short=tap(.1,1),long=tap(.25,1)
  const left=tap(.1,keyMap.KeyA),fineLeft=tap(.1,keyMap.KeyQ),fineRight=tap(.1,keyMap.KeyE)
  assert.ok(left<fineLeft&&fineLeft<zero&&zero<fineRight&&fineRight<trim)
  assert.ok(zero<trim&&trim<short&&short<long)
  assert.ok(short-zero>.12&&short-zero<.32)
  assert.ok(left<zero-.12)
})

test('a quick direction reversal settles without an extra weave',()=>{
  const r=newRace(),baseline=newRace()
  for(let i=0;i<5/STEP;i++){
    const t=i*STEP,steer=t<3?0:t<3.17?1:t<3.34?-1:0
    step(r,{gas:1,brake:0,steer})
    step(baseline,{gas:1,brake:0,steer:0})
  }
  assert.ok(Math.abs(r.player.vx-baseline.player.vx)<.04)
  assert.ok(Math.abs(r.player.x-baseline.player.x)<.22)
  assert.ok(Math.abs(r.player.lean-baseline.player.lean)<.015)
})
