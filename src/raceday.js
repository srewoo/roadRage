import * as T from 'three'
import {Batch,canvasMap,color,vec} from './geometry.js'
import {point,width,heading,FINISH,rng,airFences,serviceDrops} from './track.js'
import {ground} from './landscape.js'

const cream=color(0xf1f0df),red=color(0xc12e1e),navy=color(0x1a2b43),steel=color(0x9a9993)
const rope=color(0x584f43)

// Tie each end to a pole below the service lines. The cable carries the
// tension while the free ends of the pennants lift in the sea breeze.
function bunting(scene,batch,material,depth,a,b){
  const pole=(s,side)=>vec(point(s,side*(width(s)+(side<0?.566:.54))+.042*Math.sin(2.2*s+.83)*6.7,6.7))
  const left=pole(a,-1),right=pole(b,1)
  const n=Math.round(left.distanceTo(right)/.53)
  const cord=t=>{
    const p=left.clone().lerp(right,t)
    p.y-=3.54*t*(1-t)
    return p
  }
  const flags=new Batch()
  for(let i=0;i<n;i++){
    batch.line(cord(i/n).toArray(),cord((i+1)/n).toArray(),.013,rope,.013,4)
    const tint=[red,cream,navy,cream][i%4]
    const k=flags.vertices.length/3
    for(let j=0;j<=5;j++){
      const drop=j/5
      for(const side of [-1,1]){
        const t=(i+.5+side*.383*(1-.993*drop))/n
        const p=cord(t)
        p.y-=.492*drop
        flags.vertex(p.toArray(),tint,side*2,drop)
      }
      const l=k+2*j
      if(j)flags.index.push(l-2,l-1,l,l-1,l+1,l)
    }
  }
  const pieces=flags.add(scene,material)
  pieces.customDepthMaterial=depth
  pieces.geometry.computeBoundingBox()
  pieces.geometry.boundingBox.expandByScalar(.38)
  pieces.geometry.computeBoundingSphere()
  pieces.geometry.boundingSphere.radius+=.38
}

// Open, pegged canvas shelters on sloping ground. The ridge is level,
// so each leg has a different length and the valance hangs vertically.
function shelter(batch,s,d,paint){
  const x=width(s)+d
  const [cx,cy,cz]=point(s,x,ground(s,x))
  const a=heading(s),co=Math.cos(a),si=Math.sin(a)
  const p=(u,y,v)=>[cx+co*u+si*v,cy+y,cz+si*u-co*v]
  const shade=paint.clone().multiplyScalar(.47)
  const corners=[[-1.73,-2.7],[1.73,-2.7],[1.73,2.7],[-1.73,2.7]]
  for(let i=0;i<4;i++){
    const [u,v]=corners[i],[w,t]=corners[(i+1)%4]
    const leg=point(s+v,x+u,ground(s+v,x+u)-.31)
    batch.line(leg,p(u,2.59,v),.041,steel)
    batch.line(p(u,2.27,v),p(u*.73,2.64,v*.82),.026,steel)
    batch.line(p(u,2.51,v),p(w,2.51,t),.047,steel)
    batch.quad(p(u,2.24,v),p(w,2.24,t),p(w,2.64,t),p(u,2.64,v),paint,1,1,0,0,shade)
    batch.quad(p(u,2.24,v),p(w,2.24,t),p(w,2.29,t),p(u,2.29,v),cream)
    const peak=(x,z)=>p(.004*x,3.83,z*.36)
    batch.quad(p(u,2.64,v),p(w,2.64,t),peak(w,t),peak(u,v),paint)
    batch.line(p(u,2.64,v),peak(u,v),.027,shade)
  }
  batch.quad(p(1.71,-.4,-2.68),p(1.71,-.4,2.68),p(1.71,2.5,2.68),p(1.71,2.5,-2.68),shade)
}

// The tape on the road is the timing line. Centre the gantry on the
// same station so the rider can judge the last few bike lengths.
function gantry(scene,batch){
  const span=width(FINISH)+.83
  const [cx,cy,cz]=point(FINISH),a=heading(FINISH)
  const p=(x,h,z)=>[cx+Math.cos(a)*x-Math.sin(a)*z,cy+h,cz+Math.sin(a)*x+Math.cos(a)*z]
  const tube=(a,b,r=.039)=>batch.line(a,b,r,steel,r,8)
  for(const z of [-.269,.269]){
    for(const h of [5.16,6.44])tube(p(-span,h,z),p(span,h,z),.063)
    for(let i=0;i<14;i++){
      const u=span*(i/7-1),v=u+span/7
      tube(p(u,i%2?6.44:5.16,z),p(v,i%2?5.16:6.44,z))
    }
  }
  for(const side of [-1,1]){
    const x=span*side
    for(const z of [-.269,.269])for(const k of [-1,1])
      tube(p(x+k*.26,1.62,z),p(x+k*.26,6.46,z),.057)
    for(let j=0;j<9;j++){
      const h=1.62+.535*j
      tube(p(x-.26*side,h,-.269),p(x-.26*side,h+.535,.269))
      tube(p(x-.26*side,h,.269),p(x-.26*side,h+.535,-.269))
    }
    for(const h of [1.62,2.31,4.92,5.14,6.44])
      batch.box(p(x,h,0),.67,.097,.67,a,steel)
  }
  const map=canvasMap(2048,320,(ctx,w,h)=>{
    ctx.fillStyle='#141720'
    ctx.fillRect(0,0,w,h)
    for(const x of [0,w-384])for(let j=0;j<5;j++)for(let i=0;i<6;i++){
      ctx.fillStyle=(i+j)%2?'#20222a':'#f8f5e9'
      ctx.fillRect(x+i*64,j*64,64,64)
    }
    ctx.fillStyle='#edf339'
    for(const x of [396,w-416])ctx.fillRect(x,0,20,h)
    ctx.textAlign='center'
    ctx.fillStyle='#fffef2'
    ctx.font='italic 1000 289px Arial'
    ctx.fillText('FINISH',w/2,263)
  })
  const cloth=new Batch()
  const edge=span+.31
  cloth.quad(p(-edge,5.09,.35),p(edge,5.09,.35),p(edge,6.51,.35),p(-edge,6.51,.35),cream)
  cloth.add(scene,new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.83}))
}

// Padded barriers follow the outside of the bend, leaving breaks
// for the chevrons and the marshal access. The straps pinch each
// block of foam and the vinyl rounds over the top.
function airFence(at,start,side,n,distance){
  const rnd=rng(start*113)
  const web=color(0x282727)
  for(let j=0;j<n;j++){
    const s=start+2.05*j, {pads,trim}=at(s)
    const fabric=(j%4<2?red:cream).clone().multiplyScalar(.82+.29*rnd())
    const height=.971+rnd()*.078
    const setback=distance+.057*rnd()
    const eye=(t,h,d)=>{
      const station=s+t
      const x=side*(width(station)+setback+d)
      return point(station,x,h+Math.min(.06,ground(station,x)))
    }
    const profile=[[-.21,.03],[.043,0],[.52,-.035],[.91,0],[.991,.046],[1,.139],[.984,.391],[.917,.452],[-.21,.45]]
    let last,u
    for(const t of [0,.021,.076,.28,.39,.421,.485,.93,1.54,1.61,1.647,1.731,1.974,2.027,2.047]){
      const dip=Math.max(0,1-Math.min(Math.abs(t-.407),Math.abs(t-1.632))/.087)
      const round=Math.max(0,1-Math.min(t,2.047-t)/.084)
      const seam=.041*dip+.082*round
      const next=profile.map(([y,d],k)=>eye(t,height*y-seam*Math.max(0,y),
        d+seam*(1-4*d)+.016*Math.sin(k*23+t*16)))
      if(last)for(let k=1;k<next.length;k++){
        const strap=(u>=.39&&t<=.421)||(u>=1.61&&t<=1.647)
        const c=strap?web:fabric,base=k<=2?c.clone().multiplyScalar(k===1?.21:.64):c
        pads.quad(last[k-1],next[k-1],next[k],last[k],c,t-u,.39,u,k*.39,base)
      }
      if(t===0||t===2.047)trim.quad(next[0],next[3],next[7],next[8],fabric)
      last=next
      u=t
    }
  }
}

// Course colours on telescopic poles. The leading edge is hoisted
// against the pole. Wind lifts the free edge and curves the hem.
function flags(at,scene,cloth,depth){
  for(const [start,side,count,setback] of [[19,-1,2,2.14],[95,1,1,2.12],[276,-1,2,2.01],
    [374,1,2,2.87],[482,1,1,4.6],[638,1,3,4.4],[832,1,2,2.16],[998,-1,2,2.66],
    [1212,-1,2,2.67],[1282,1,2,4.37],[1692,-1,2,2.69],[1827,-1,5,2.83],[1852,1,3,2.31],[1882,-1,3,2.55]]){
    const sails=new Batch()
    for(let i=0;i<count;i++){
      const s=start+i*4.3,x=side*(width(s)+setback)
      const p=vec(point(s,x,ground(s,x)))
      const height=4.85+.31*Math.cos(s)
      const pole=at(s).trim
      pole.line(p.clone().setY(p.y-.35).toArray(),p.clone().setY(p.y+height+.144).toArray(),.043,steel,.027)
      const tint=[red,navy,cream][i%3]
      const atUV=(u,v)=>[p.x+1.39*u,p.y+height-1.014*v-.21*u*u,p.z+.876*u]
      // Three lines of chequers by the hoist. Keep the outer panel plain
      // so that the changing light on folds is visible at speed.
      for(let j=0;j<12;j++)for(let k=0;k<8;k++){
        const u=j/12,v=k/8
        const check=j<3&&(j+k)%2
        sails.quad(atUV(u,v),atUV(u+1/12,v),atUV(u+1/12,v+.125),atUV(u,v+.125),
          check?(tint===cream?navy:cream):tint,1/12,.125,u,v)
      }
    }
    const part=sails.add(scene,cloth)
    part.customDepthMaterial=depth
    part.geometry.computeBoundingBox()
    part.geometry.boundingBox.expandByScalar(.61)
    part.geometry.computeBoundingSphere()
    part.geometry.boundingSphere.radius+=.61
  }
}

export function raceDay(scene,at){
  const time={value:0}
  function flutter(material){
    material.onBeforeCompile=shader=>{
      shader.uniforms.seconds=time
      shader.vertexShader='uniform float seconds;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float d=uv.y;
        float gust=sin(.8*position.x-.67*position.z-5.2*seconds);
        float ripple=sin(5.*position.x+2.4*position.z+8.*d-19.*seconds);
        // The pennant vertices use signed side indices (+/-2).
        // A rectangular flag uses true UVs, with zero at the hoist.
        if(abs(uv.x)<1.5){
          float fold=sin(9.*uv.x-13.*seconds+.34*position.z+1.4*d);
          float wave=uv.x*(.38*gust+.136*fold+.066*ripple);
          transformed.xz+=vec2(-.52,.85)*wave-vec2(.139,.088)*uv.x*fold*fold;
          transformed.y+=uv.x*(.127*gust+.065*fold);
        }else{
          float angle=.37+.29*gust+.22*d*ripple;
          transformed.xz+=vec2(.404,.281)*sin(angle)*d;
          transformed.y+=.492*(1.-cos(angle))*d;
        }
      `)
    }
    return material
  }
  const cloth=flutter(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true}))
  const depth=flutter(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide}))
  flags(at,scene,cloth,depth)
  for(const [s,side,n,d] of airFences)
    airFence(at,s,side,n,d)
  for(const [a,b] of serviceDrops)
    bunting(scene,at(a).trim,cloth,depth,a,b)
  for(const [s,d,c] of [[644,6,navy],[1282,6.64,cream],[1848,4.89,navy],[1854,4.89,cream],[1881,5.73,red],[1887,5.73,cream]])
    shelter(at(s).trim,s,d,c)
  gantry(scene,at(FINISH).trim)
  return seconds=>time.value=seconds
}
