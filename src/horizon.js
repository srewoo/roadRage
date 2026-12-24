import * as T from 'three'
import {clipRange} from './culling.js'

// A row of vertices across the terrain is an opaque skyline for objects
// behind it. Keep the lowest elevation and farthest depth in each angular
// cell, including both sides of a boundary. The helmet and its reflection
// camera share the same eye position. Near shadow casters stay active.
export function visibility(world){
  const samples=2048, scale=samples/(2*Math.PI)
  const horizons=Array.from({length:7},()=>new Float32Array(samples))
  // All distance bands end on whole metres. Rounding up selects the
  // same band without taking a logarithm for every skyline interval.
  const bands=Uint8Array.from({length:3901},(_,d)=>Math.max(0,Math.ceil(Math.log2(d/64))))
  // The skyline needs only the angular cell, not a continuous angle.
  // Fold to one octant. Each lookup interval spans at most one boundary,
  // so testing that boundary recovers the original cell at full precision.
  const cells=Uint16Array.from({length:samples},(_,i)=>Math.floor(Math.atan(i/samples)*scale))
  const edges=Float64Array.from({length:samples/8},(_,i)=>Math.tan((i+1)/scale))
  function sector(x,z){
    const u=Math.abs(x),v=Math.abs(z)
    if(u===v||!u||!v)return Math.floor(Math.atan2(x,z)*scale)
    const slope=u<v?u/v:v/u
    let cell=cells[Math.floor(slope*samples)]
    if(slope>=edges[cell])cell++
    if(u>v)cell=samples/4-1-cell
    if(z<0)cell=samples/2-1-cell
    return x<0?-1-cell:cell
  }
  // Use small bounds for distant terrain. A tall tree at the back of
  // a long bank should not force the entire bank over the skyline.
  function bound(box){
    const p=box.getCenter(new T.Vector3())
    return {x:p.x,z:p.z,y:box.max.y+.39,r:Math.hypot(box.max.x-p.x,box.max.z-p.z)+.72}
  }
  function hidden({x,z,y,r},eye){
    const dx=x-eye.x,dz=z-eye.z,d=Math.sqrt(dx*dx+dz*dz)
    const close=d-r
    if(close<142)return false
    const h=horizons[Math.min(6,Math.floor(Math.log2(close/64)))]
    const slope=(y-eye.y)/(y>eye.y?close:d+r)
    const mid=Math.atan2(dx,dz)*scale,id=Math.floor(mid)
    if(h[id&(samples-1)]<slope)return false
    const radius=Math.asin(r/d)*scale+1
    for(let i=Math.floor(mid-radius);i<=mid+radius;i++){
      if(h[i&(samples-1)]<slope)return false
    }
    return true
  }
  const parts=[],blocksPerRun=6
  const masks=[T.FrontSide,T.BackSide,T.DoubleSide].map(side=>new T.MeshDepthMaterial({side,colorWrite:false}))
  world.updateMatrixWorld()
  for(const obj of world.children){
    const box=new T.Box3().setFromObject(obj)
    const whole=bound(box)
    // The shadow cascades and six reflection views share these static
    // bounds. Roadside strips are much longer than they are wide.
    const boxLimit=box.expandByScalar(obj.geometry.hasAttribute('joint')?1.25:.014)
    const trim={start:0,end:Infinity}
    obj.intersectsFrustum=clipRange(obj,f=>f.intersectsObject(obj)&&f.intersectsBox(boxLimit),true,trim)
    obj.matrixAutoUpdate=false
    obj.matrixWorldAutoUpdate=false
    // Fill depth from the nearby road, banks, walls and buildings first.
    // Layer 4 is helmet-only. Share the exact triangles and leave the
    // colour draw order intact, including ties at the distant shoreline.
    const {geometry,material}=obj
    let depth
    if((material.isMeshStandardMaterial||geometry.hasAttribute('gravel'))&&
       !obj.isInstancedMesh&&!geometry.hasAttribute('joint')&&!material.transparent&&!material.alphaTest){
      depth=new T.Mesh(geometry,masks[material.side])
      depth.layers.set(4)
      depth.renderOrder=-1
      depth.matrixAutoUpdate=false
      depth.intersectsFrustum=obj.intersectsFrustum
      obj.add(depth)
    }
    const runs=[]
    if(whole.r>12&&trim.blocks){
      for(let i=0;i<trim.blocks.length;i+=blocksPerRun){
        const box=trim.blocks[i].clone()
        for(let j=i+1;j<i+blocksPerRun&&j<trim.blocks.length;j++)box.union(trim.blocks[j])
        runs.push(bound(box))
      }
    }
    parts.push({obj,depth,whole,runs,trim})
  }
  const rows=world.userData.ridges
  return eye=>{
    for(const buffer of horizons)buffer.fill(-Infinity)
    for(const row of rows){
      let j=0,first=0,low=0,far=0,lastSlope=0,lastDistance=0
      for(let k=0;k<row.length;k+=3){
        const x=row[k]-eye.x,z=row[k+2]-eye.z
        const d=Math.sqrt(x*x+z*z)
        const a=sector(x,z), slope=(row[k+1]-eye.y-.31)/d
        if(k===0){j=first=a;low=lastSlope=slope;far=lastDistance=d;continue}
        let n=a
        if(n-j>samples/2)n-=samples
        if(n-j<-samples/2)n+=samples
        low=Math.min(slope,low)
        far=Math.max(far,d)
        if(j!==n){
          // Start the first cell at a boundary and finish the last one
          // at a boundary too. Never extrapolate past the ends of a row.
          const change=n>j?1:-1
          if(k>3&&far<bands.length-1&&far>3&&Math.abs(n-j)<samples*.19){
            const h=horizons[bands[Math.ceil(far)]]
            for(let i=j+change;i!==n;i+=change){
              const id=i&(samples-1)
              if(h[id]<low)h[id]=low
            }
            if(j!==first){
              const id=j&(samples-1)
              if(h[id]<low)h[id]=low
            }
          }
          j=a
          low=Math.min(slope,lastSlope)
          far=Math.max(d,lastDistance)
        }
        lastSlope=slope
        lastDistance=d
      }
    }
    for(let j=1;j<horizons.length;j++){
      const h=horizons[j],prev=horizons[j-1]
      for(let i=0;i<samples;i++)if(h[i]<prev[i])h[i]=prev[i]
    }
    for(const {obj,depth,whole,runs,trim} of parts){
      const dx=whole.x-eye.x,dz=whole.z-eye.z
      const near=dx*dx+dz*dz<(142+whole.r)**2
      if(depth)depth.visible=near
      obj.visible=near||!hidden(whole,eye)
      trim.start=0;trim.end=Infinity
      if(!obj.visible||near||runs.length<2)continue
      let first=0,last=runs.length-1
      while(first<=last&&hidden(runs[first],eye))first++
      if(first>last){obj.visible=false;continue}
      while(last>first&&hidden(runs[last],eye))last--
      trim.start=blocksPerRun*first
      trim.end=blocksPerRun*(last+1)
    }
  }
}
