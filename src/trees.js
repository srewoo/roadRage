import * as T from 'three'
import {color,vec,TAU} from './geometry.js'
import {rng,mix} from './track.js'

const up=new T.Vector3(0,1,0)
const offset=(az,length,rise)=>new T.Vector3(Math.cos(az)*length,rise,Math.sin(az)*length)

// Keep the annual rings perpendicular to the local grain as it changes
// direction. Forks start inside the parent limb so the bark overlaps.
function branch(batch,path,radii,segments,tint,seed){
  let u,dist=seed
  path.forEach((p,k)=>{
    const tangent=path[Math.min(path.length-1,k+1)].clone().sub(path[Math.max(0,k-1)]).normalize()
    if(!k)u=Math.abs(tangent.y)<.92?up.clone():new T.Vector3(0,0,1)
    else dist+=path[k-1].distanceTo(p)
    u.addScaledVector(tangent,-u.dot(tangent)).normalize()
    const v=new T.Vector3().crossVectors(tangent,u)
    const next=batch.vertices.length/3
    const w=TAU*radii[0]*.84
    for(let j=0;j<=segments;j++){
      const a=j*TAU/segments
      const furrow=Math.sin(a*5+seed+k*.21)*.079+Math.cos(3*a+seed)*.093
      const r=radii[k]*(1+furrow)
      const point=p.clone().addScaledVector(u,r*Math.cos(a)).addScaledVector(v,r*Math.sin(a))
      batch.vertex(point.toArray(),tint,j/segments*w+seed,dist*.538)
      if(k&&j){
        const b=next+j,prev=b-segments-1
        batch.index.push(prev-1,prev,b,prev-1,b,b-1)
      }
    }
  })
}

export function tree(wood,leaves,p,h,broad=false,wind=0){
  const rand=rng(7939+Math.abs(p[2]*7617)|0)
  const range=(a,b)=>mix(a,b,rand())
  const noise=()=>rand()*2-1
  const stem=color(0xf6f4ef).multiplyScalar(range(.82,1.583))
  const radius=h*(broad?range(.0194,.0226):range(.0156,.0261))
  const spread=broad?1.91:range(1.07,1.532)
  const trunk=[vec(p)]
  const rings=[1.79*radius]
  const count=7+(rand()*4|0),first=broad?range(.19,.266):range(.198,.369)
  const angle=rand()*TAU
  for(let i=0;i<=count;i++){
    const y=(.763-first)*i/count+first
    const last=trunk.at(-1)
    const drift=i?range(.012,.054):range(.019,.086)
    const dest=last.clone().add(offset(angle+noise()*1.85,h*drift,0))
    // Wind off the sea bends the leader inland. Shorter branches
    // survive on the windward face of the crown.
    dest.x+=.154*wind*h*(i?1/count:.39)
    dest.z+=.132*wind*h*(i?1/count:.39)
    dest.y=p[1]+h*y*(1-.147*wind)
    trunk.push(dest)
    rings.push(radius*(1-i/count*.81)*range(.866,1.078))
  }
  const root=trunk[0].clone().lerp(trunk[1],.427).add(offset(angle+2.,.532*radius,0))
  trunk.splice(1,0,root)
  rings.splice(1,0,radius*1.129)
  branch(wood,trunk,rings,13,stem,angle)

  const growth=range(.68,1.07)
  const green=color(0xebe2b4).lerp(color(0x9fc3b2),range(0,.93))
  // Young leaves at the end of a bough catch more light. The deeper
  // clusters stay cooler, particularly on trees in the lee of the wall.
  const tips=green.clone().lerp(color(0xffeda0),.39)
  leaves.normals??=[]
  function crown(pivot,direction,rise,length,scale=1){
    const tilt=range(.067,.181)
    // Branchlets have a common origin, with individual shoots twisting
    // away from it. Small gaps between them remain open to the sun.
    const shade=(.211+.958*Math.min(1.18,(pivot.y-p[1])/h))*range(.56,1.38)*growth
    const tint=green.clone().lerp(tips,Math.max(0,(pivot.y-p[1])/h-.53)).multiplyScalar(shade)
    const variant=rand()*4|0
    const axis=offset(direction,1,rise).normalize()
    const x=offset(direction+Math.PI*.5,1,0)
    const y=new T.Vector3().crossVectors(x,axis)
    const len=length*range(.89,1.23)*scale
    const extent=len*range(.483,.689)
    const tip=pivot.clone().addScaledVector(axis,len)
    const bend=range(-.69,.69)
    for(let j=0;j<2;j++){
      const a=bend+1.53*j
      const unit=x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y,Math.sin(a))
      const foot=sign=>pivot.clone().addScaledVector(unit,extent*sign*.72).addScaledVector(axis,-.112*len).toArray()
      const end=sign=>tip.clone().addScaledVector(unit,extent*sign).addScaledVector(up,-tilt*len+sign*len*.161)
        .addScaledVector(axis,sign*len*noise()*.079).toArray()
      const v=(variant+2*j)%4
      leaves.quad(foot(-1),foot(1),end(1),end(-1),tint,.498,.498,.001+v%2*.5,.501-(v>>1)*.5,tint.clone().multiplyScalar(.487))
      // Smooth the light over each spray, from its shaded attachment
      // towards the upper surface and the outermost backlit leaves.
      const normal=axis.clone().multiplyScalar(.623).addScaledVector(up,1.098)
      for(const s of [-1,1,1,-1]){
        const n=normal.clone().addScaledVector(unit,.645*s).normalize()
        leaves.normals.push(n.x,n.y,n.z)
      }
    }
  }

  function limb(src,az,reach,gain,radius,level){
    const path=[src]
    const steps=level===0?6:level===1?4:3
    const twist=noise()*(level===0?.96:.799)
    const rings=[radius*1.23]
    for(let i=1;i<=steps;i++){
      const t=i/steps
      const dir=az+(t-.36)*twist+noise()*.343
      const elbow=level===0?.68*Math.cos(t*5.9):0
      const slope=gain*(.96+elbow)+reach*noise()*.358
      const delta=offset(dir,reach/steps*range(.76,1.27),slope/steps)
      path.push(path[i-1].clone().add(delta))
      rings.push(radius*(1-t*.885)*range(.824,1.086))
    }
    branch(wood,path,rings,level===0?9:level===1?6:4,stem,rand()*4)
    const tip=path.at(-1)
    if(level===2){
      const length=Math.min(h*.137,range(1.07,1.504))
      for(let j=-1;j<=1;j++){
        const start=j===0?tip:path[j<0?1:2]
        crown(start,az+twist+j*range(.569,1.64),range(-.18,.916),length,j?.834:1.04)
      }
      return
    }
    const n=(level===0?4:3)+(broad?2:0)
    for(let i=0;i<n;i++){
      const t=(i+1)/n
      const idx=Math.ceil(t*steps)
      const root=path[idx].clone().lerp(path[idx-1],range(.007,.431))
      const a=az+t*twist+(i<n-1?(i%2?1:-1)*range(.55,1.55):noise()*.43)
      const r=rings[idx-1]*range(.38,.65)
      const size=level===0?.136:.075
      const run=h*size*range(.67,1.38)
      const up=h*size*range(-.45,1.182)+gain*.236
      limb(root,a,run,up,Math.max(.009,r),level+1)
    }
  }
  for(let k=0;k<=count;k++){
    const t=k/count
    const az=k*2.39996+angle+noise()*.515
    const r=rings[k+2]
    const reach=h*range(.161,.289)*spread*(1.139-.612*t)*(1+wind*.557*Math.cos(az-.8))
    const rise=h*(range(.11,.253)-.03*t)*(1-.534*wind)
    limb(trunk[k+2],az,reach,rise,r*range(.528,.717),0)
  }
  if(broad){
    // Low spreading boughs on mature oaks, crossing the leader at
    // different heights. Keep the windward growth sparse and low.
    for(let j=0;j<3;j++) {
      limb(trunk[j+2],angle+1.67+j*2.17,h*range(.33,.593),h*range(.018,.119),radius*range(.39,.527),0)
    }
  }
}

