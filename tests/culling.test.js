import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {clipRange} from '../src/culling.js'
import {visibility} from '../src/horizon.js'

test('a leaning part is culled by its actual orientation even when the world box overlaps',()=>{
  const camera=new T.PerspectiveCamera(90,1,.1,15)
  const view=new T.Frustum().setFromProjectionMatrix(camera.projectionMatrix)
  const mesh=new T.Mesh(new T.BoxGeometry(4,.1,.1))
  const visible=clipRange(mesh,f=>f.intersectsObject(mesh))
  mesh.position.set(3.3,0,-3)
  mesh.scale.set(1.36,.86,.91)
  for(const sign of [1,-1]){
    mesh.rotation.y=sign*Math.PI/4
    mesh.updateMatrixWorld()
    assert.ok(view.intersectsBox(new T.Box3().setFromObject(mesh)))
    assert.equal(visible(view),sign<0)
  }
})

test('partial draws keep every visible triangle when changing views',()=>{
  const view=new T.Frustum(),matrix=new T.Matrix4()
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,40)
  const a=new T.Vector3(),bounds=new T.Box3()
  for(const fixed of [true,false]){
    const g=new T.PlaneGeometry(2,30,6,512)
    const mesh=new T.Mesh(g)
    mesh.position.set(4,2,-12)
    mesh.updateMatrixWorld()
    const visible=clipRange(mesh,()=>true,fixed)
    for(const y of [14,-12,2,40]){
      if(!fixed){
        mesh.rotation.z=y*.017
        mesh.updateMatrixWorld()
      }
      camera.position.set(4-(y-2)*Math.tan(mesh.rotation.z),y,0)
      camera.updateMatrixWorld()
      view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      const hit=visible(view)
      assert.equal(hit,y!==40)
      const {start,count}=g.drawRange
      assert.ok(count<g.index.count)
      for(let i=0;i<g.index.count;i+=3){
        if(hit&&i>=start&&i<start+count)continue
        bounds.makeEmpty()
        for(let k=i;k<i+3;k++){
          a.fromBufferAttribute(g.attributes.position,g.index.getX(k)).applyMatrix4(mesh.matrixWorld)
          bounds.expandByPoint(a)
        }
        assert.ok(!view.intersectsBox(bounds))
      }
    }
  }
})

test('a ridge hides only the low ends of a bank and releases them on approach',()=>{
  const world=new T.Group()
  // The ridge spans the full width of the bank. Its centre rises above it.
  world.userData.ridges=[new Float32Array([-40,5,50,-32,5,50,-21,5,50,21,5,50,32,5,50,40,5,50])]
  const g=new T.PlaneGeometry(4,36,48,144)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getY(i)
    p.setXYZ(i,x,Math.abs(x)<5?44:0,260+p.getX(i))
  }
  const bank=new T.Mesh(g,new T.MeshBasicMaterial())
  world.add(bank)
  const cull=visibility(world)
  const all=new T.Frustum()
  for(const plane of all.planes)plane.constant=1e4
  for(const far of [true,false,true]){
    cull(new T.Vector3(0,1,far?0:200))
    assert.ok(bank.visible&&bank.intersectsFrustum(all))
    const {start,count}=g.drawRange
    if(far){
      assert.ok(start>0&&start+count<g.index.count)
      for(let i=0;i<g.index.count;i++){
        if(i<start||i>=start+count)assert.equal(p.getY(g.index.getX(i)),0)
      }
    }else{
      assert.equal(start,0)
      assert.equal(count,g.index.count)
    }
  }
})
