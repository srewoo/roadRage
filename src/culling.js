import * as T from 'three'

// Pull the six camera planes into chassis space once per view. The
// support corner of each box stays tight even at full lean. Only the
// sign of a plane distance is used, so no normalisation is necessary.
const axes=new T.Matrix3(),origin=new T.Vector3(),local=new T.Frustum()
function localView(f,matrix){
  axes.setFromMatrix4(matrix).transpose()
  origin.setFromMatrixPosition(matrix)
  for(let i=0;i<6;i++){
    const p=f.planes[i],out=local.planes[i]
    out.normal.copy(p.normal).applyMatrix3(axes)
    out.constant=p.distanceToPoint(origin)
  }
  return local
}

// Trim whole runs of off-screen triangles from the ends of a draw.
// Long banks, walls and welded bike assemblies often cross several
// reflection faces. Keep the original order, buffers and draw count.
export function clipRange(mesh,visible,fixed=false,trim=null){
  const g=mesh.geometry,index=g.index?.array,p=g.attributes.position
  if(mesh.isInstancedMesh||g.hasAttribute('joint'))return visible
  const stride=3*(fixed?768:256)
  const split=index&&index.length>=stride*3&&p.usage===T.StaticDrawUsage
  if(fixed&&!split)return visible
  if(!fixed&&!g.boundingBox)g.computeBoundingBox()
  const spans=[],point=new T.Vector3()
  for(let start=0;split&&start<index.length;start+=stride){
    const bounds=new T.Box3()
    const end=Math.min(index.length,start+stride)
    for(let i=start;i<end;i++)bounds.expandByPoint(point.fromBufferAttribute(p,index[i]))
    if(fixed)bounds.applyMatrix4(mesh.matrixWorld)
    spans.push(bounds.expandByScalar(fixed?.014:.0001))
  }
  // The skyline can rule out a shared prefix and suffix for all views.
  // Each frustum can then narrow that range independently.
  if(trim&&split)trim.blocks=spans
  return f=>{
    if(!visible(f))return false
    const view=fixed?f:localView(f,mesh.matrixWorld)
    if(!fixed&&!view.intersectsBox(g.boundingBox))return false
    if(!split)return true
    let first=trim?.start??0
    let last=(trim?Math.min(trim.end,spans.length):spans.length)-1
    while(first<=last&&!view.intersectsBox(spans[first]))first++
    if(first>last)return false
    while(last>first&&!view.intersectsBox(spans[last]))last--
    g.setDrawRange(first*stride,Math.min(index.length,(last+1)*stride)-first*stride)
    return true
  }
}
