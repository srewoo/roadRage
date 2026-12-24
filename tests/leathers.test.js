import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {limb} from '../src/leathers.js'

test('deformed sleeves and legs keep the original smooth normals and closed seam',()=>{
  const frame=new T.Group(),material=new T.MeshStandardMaterial()
  for(const [kind,root,joint,end] of [
    ['arm',[.19,1.14,-.04],[.34,.79,.01],[.29,.86,-.4]],
    ['leg',[.11,.86,.27],[.39,.59,-.06],[.16,.51,.18]]
  ]){
    const bend=limb(frame,material,1,kind)
    const g=frame.children.at(-1).geometry
    for(const x of [0,.08]){
      bend(root,joint,end,new T.Matrix4().makeTranslation(x,0,0))
      const ref=g.clone()
      ref.computeVertexNormals()
      const {normal,uv}=ref.attributes
      const a=new T.Vector3(),b=new T.Vector3()
      for(let i=0,start=0;i<uv.count;i++){
        if(uv.getX(i)===0)start=i
        if(uv.getX(i)!==1)continue
        a.fromBufferAttribute(normal,start).add(b.fromBufferAttribute(normal,i)).normalize()
        normal.setXYZ(start,a.x,a.y,a.z)
        normal.setXYZ(i,a.x,a.y,a.z)
      }
      const actual=g.attributes.normal.array
      assert.ok(actual.every((v,i)=>Math.abs(v-normal.array[i])<1e-6))
      ref.computeBoundingBox()
      assert.ok(g.boundingBox.equals(ref.boundingBox))
    }
  }
})
