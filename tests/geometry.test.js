import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {shareStaticBuffers} from '../src/geometry.js'

test('only identical static attributes share storage across separate draws',()=>{
  const root=new T.Group()
  const a=new T.PlaneGeometry(),b=a.clone()
  // Same size and sampled values, with a single differing component.
  b.attributes.normal.setX(1,.001)
  for(const g of [a,b]){
    g.attributes.position.setUsage(T.StreamDrawUsage)
    root.add(new T.Mesh(g))
  }
  shareStaticBuffers(root)
  assert.equal(a.index,b.index)
  assert.equal(a.attributes.uv,b.attributes.uv)
  assert.notEqual(a.attributes.normal,b.attributes.normal)
  assert.notEqual(a.attributes.position,b.attributes.position)
  b.setDrawRange(3,3)
  assert.equal(a.drawRange.start,0)
})
