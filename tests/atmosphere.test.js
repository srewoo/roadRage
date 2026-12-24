import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Batch} from '../src/geometry.js'
import {rng} from '../src/track.js'
import {breeze,emit,drift} from '../src/atmosphere.js'

test('the breeze is a level unit heading',()=>{
  assert.ok(Math.abs(breeze.length()-1)<.001)
  assert.equal(breeze.y,0)
})

test('each puff is one quad at the emitter with its phase spread over a cycle',()=>{
  const batch=new Batch(),at=[3,7,-2]
  emit(batch,at,8,1.2,rng(5))
  assert.equal(batch.vertices.length,8*4*3)
  assert.equal(batch.index.length,8*6)
  for(let i=0;i<batch.vertices.length;i+=3)assert.deepEqual(batch.vertices.slice(i,i+3),at)
  for(let i=0;i<8;i++){
    const [phase,seed,strength]=batch.colors.slice(i*12,i*12+3)
    assert.ok(phase>=i/8&&phase<(i+1)/8)
    assert.ok(seed>=0&&seed<1)
    assert.equal(strength,1.2)
  }
  // The corners of the quad arrive in the texture coordinates.
  assert.deepEqual(batch.uv.slice(0,8),[0,0,1,0,1,1,0,1])
})

test('spray from one rock shares the identity of that rock',()=>{
  const batch=new Batch()
  emit(batch,[0,0,0],5,2,rng(9),.37)
  for(let i=0;i<5;i++)assert.equal(batch.colors[i*12],.37)
})

test('drifting air is helmet-only and stays in view for its whole reach',()=>{
  const batch=new Batch()
  emit(batch,[10,5,-4],4,1,rng(2))
  const mesh=drift(batch.add(new T.Group(),new T.MeshBasicMaterial(),false,false),20)
  assert.equal(mesh.layers.mask,1<<4)
  assert.equal(mesh.geometry.boundingSphere.radius,20)
  assert.deepEqual(mesh.geometry.boundingBox.min.toArray(),[-10,-15,-24])
  assert.deepEqual(mesh.geometry.boundingBox.max.toArray(),[30,25,16])
  assert.equal(drift(undefined,20),undefined)
})

test('dusk takes the sun out, and lamps keep their colour under the grade',async()=>{
  const {setLight,sunFilter,grade,glow,dusk,nocturnal}=await import('../src/daylight.js')
  const lamp={visible:false}
  nocturnal.add(lamp)
  assert.equal(setLight('dusk'),true)
  assert.equal(sunFilter.sunUp.value,0)
  assert.equal(dusk.value,1)
  assert.equal(lamp.visible,true)
  assert.ok(grade.value.z>grade.value.x&&grade.value.z<1)
  for(const axis of ['x','y','z'])assert.ok(Math.abs(grade.value[axis]*glow.value[axis]-1)<1e-9)
  // Anything but dusk is the tuned afternoon, untouched.
  assert.equal(setLight('day'),false)
  assert.equal(sunFilter.sunUp.value,1)
  assert.equal(dusk.value,0)
  assert.equal(lamp.visible,false)
  assert.deepEqual(grade.value.toArray(),[1,1,1])
  assert.deepEqual(glow.value.toArray(),[1,1,1])
  nocturnal.delete(lamp)
})

test('light is a stored option that defaults to day',async()=>{
  const {choices,defaults,labels,hints}=await import('../src/settings.js')
  assert.deepEqual(choices.light,['day','dusk'])
  assert.equal(defaults.light,'day')
  for(const mode of choices.light)assert.ok(labels.light[mode]&&hints.light[mode])
})
