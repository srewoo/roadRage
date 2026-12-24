import * as T from 'three'

export const TAU = Math.PI*2
export const vec = (a) => new T.Vector3(...a)
export const color = c => new T.Color(c)
export function canvasMap(w,h,paint,options) {
  const c=document.createElement('canvas')
  c.width=w; c.height=h
  paint(c.getContext('2d',options),w,h)
  const t=new T.CanvasTexture(c)
  t.colorSpace=T.SRGBColorSpace
  t.anisotropy=8
  return t
}
// Keep transforms and draw ranges independent, but upload repeated static
// data only once. The key finds candidates. An exact comparison protects
// subtle differences such as paint seams and baked light on each bike.
export function shareStaticBuffers(root){
  const cache=new Map()
  function shared(attr){
    if(attr.usage!==T.StaticDrawUsage||attr.isInterleavedBufferAttribute)return attr
    const a=attr.array
    const key=[a.constructor.name,attr.itemSize,attr.normalized,a.length,a[0],a[a.length>>1],a[a.length-1]].join('/')
    const match=cache.get(key)
    if(!match){cache.set(key,attr);return attr}
    if(match===attr||match.constructor!==attr.constructor||match.gpuType!==attr.gpuType)return attr
    const bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength)
    const other=new Uint8Array(match.array.buffer,match.array.byteOffset,a.byteLength)
    for(let i=0;i<bytes.length;i++)if(bytes[i]!==other[i])return attr
    return match
  }
  root.traverse(o=>{
    if(!o.isMesh)return
    const g=o.geometry
    if(g.index)g.setIndex(shared(g.index))
    for(const name in g.attributes)g.setAttribute(name,shared(g.attributes[name]))
  })
}

export function surface(colors,uvs,vertices,indices,normals) {
  const g=new T.BufferGeometry()
  g.setIndex(indices)
  const attr=(n,k,v)=>g.setAttribute(n,new T.Float32BufferAttribute(v,k))
  attr('position',3,vertices)
  if(uvs.length) attr('uv',2,uvs)
  if(colors.length) attr('color',3,colors)
  if(normals?.length) attr('normal',3,normals)
  else g.computeVertexNormals()
  return g
}

// Spatially batch static triangles so the frustum can reject a stretch of
// roadside in one go. UVs are in real metres unless overridden by the caller.
export class Batch {
  constructor(){
    this.vertices=[]; this.colors=[]; this.uv=[]; this.index=[]
  }
  vertex(p,c,u,v) {
    // Spreading three numbers per vertex dominates the loading profile.
    this.vertices.push(p[0],p[1],p[2])
    if(c.isColor)this.colors.push(c.r,c.g,c.b)
    else this.colors.push(c[0],c[1],c[2])
    this.uv.push(u,v)
  }
  quad(a,b,c,d,tint,w=1,h=1,u=0,v=0,bottom=tint) {
    const i=this.vertices.length/3
    this.vertex(a,bottom,u,v); this.vertex(b,bottom,u+w,v)
    this.vertex(c,tint,u+w,v+h); this.vertex(d,tint,u,v+h)
    this.index.push(i,i+1,i+2,i,i+2,i+3)
  }
  // Oriented cuboid, with baked occlusion at its foot.
  box(pos,w,h,d,a,tint,base=tint) {
    const [x,y,z]=pos, co=Math.cos(a),si=Math.sin(a)
    const pts=[]
    for(let k=0;k<8;k++) {
      const dx=k&1?w*.5:-w*.5, dz=k&2?d*.5:-d*.5
      pts.push([x+co*dx-si*dz,y+(k&4?h:0),z+si*dx+co*dz])
    }
    for(const [l,r] of [[0,2],[2,3],[3,1],[1,0]])
      this.quad(pts[l],pts[r],pts[r+4],pts[l+4],tint,(l^r)===1?w:d,h,0,0,base)
    this.quad(pts[6],pts[7],pts[5],pts[4],tint,w,d)
    this.quad(pts[0],pts[1],pts[3],pts[2],base,w,d)
  }
  line(a,b,r,tint,end=r,segments=6){
    const dir=vec(b).sub(vec(a)).normalize()
    const x=new T.Vector3().crossVectors(dir,Math.abs(dir.y)>.99?new T.Vector3(0,0,1):new T.Vector3(0,1,0)).normalize()
    const z=new T.Vector3().crossVectors(dir,x)
    let pa,pb
    for(let j=0;j<=segments;j++){
      const angle=j*TAU/segments
      const shift=x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(z,Math.sin(angle))
      const p=vec(a).addScaledVector(shift,r).toArray()
      const q=vec(b).addScaledVector(shift,end).toArray()
      if(j)this.quad(pa,p,q,pb,tint,1/segments,vec(a).distanceTo(vec(b)),(j-1)/segments)
      pa=p;pb=q
    }
  }
  add(group,material,cast=true,receive=true) {
    if(!this.index.length)return
    const mesh=new T.Mesh(surface(this.colors,this.uv,this.vertices,this.index,this.normals),material)
    mesh.castShadow=cast
    mesh.receiveShadow=receive
    group.add(mesh)
    return mesh
  }
}

export function grid(slices,rows,vertex) {
  const batch=new Batch()
  for(let i=0;i<=rows;i++)for(let j=0;j<=slices;j++){
    vertex(batch,j/slices,i/rows,j,i)
    if(j===slices||i===rows)continue
    const a=i*(slices+1)+j
    batch.index.push(a,a+1,a+slices+2,a,a+slices+2,a+slices+1)
  }
  return surface(batch.colors,batch.uv,batch.vertices,batch.index)
}

