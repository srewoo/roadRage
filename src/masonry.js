import * as T from 'three'
import {Batch,grid,TAU} from './geometry.js'
import {rng,point,smooth,wallEdge,wallTop} from './track.js'

export function masonry(maps){
  const stone=new T.MeshStandardMaterial({map:maps.lichen,normalMap:maps.lichenN,
    normalScale:new T.Vector2(1.19,1.19),roughness:.83,vertexColors:true,side:T.DoubleSide})
  stone.onBeforeCompile=shader=>{
    shader.uniforms.slate={value:maps.cliff}
    shader.fragmentShader='uniform sampler2D slate;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 lichen=texture2D(map,vMapUv,-.36).rgb;
      vec3 land=texture2D(slate,vMapUv*.447).rgb;
      float grain=texture2D(map,vMapUv*1.92,-.34).g;
      float y=dot(lichen,vec3(.31,.63,.06));
      float growth=smoothstep(.093,.269,lichen.g+.22*(land.g-.13));
      float crust=smoothstep(.168,.256,land.g+grain*.42-lichen.r*.43);
      vec3 rock=mix(vec3(y),lichen,.23)*vec3(.88,.986,1.114)*1.32;
      rock+=vec3(.024,.026,.031)+land*.268+max(.0,grain-.064)*.46;
      rock=mix(rock,vec3(.61,.667,.69)*(.58+1.85*y),growth*.83);
      rock=mix(rock,vec3(.422,.302,.068)*(.47+2.*y),crust*.417);
      diffuseColor.rgb*=rock;`)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        // Warm diffuse fill from sunlit tarmac on the lower faces.
        vec3 n=normal*mat3(viewMatrix);
        float road=1.-smoothstep(-.65,.83,n.y);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.168,.151,.124)*road;
      `)
  }
  return stone
}

// Uneven courses of split fieldstone. Each stone has a broken face, a
// rounded shoulder and an inset edge darkened where it beds on its neighbours.
export function wall(scene,mats,side,start,end,high){
  const random=rng(918+start*147+side*43)
  const rand=(min,max)=>min+(max-min)*random()
  const edge=s=>wallEdge(s,side)
  const top=s=>wallTop(s,high)
  const length=end-start
  const bed=grid(5,Math.ceil(length*2),(b,u,v,j)=>{
    const s=start+v*length, k=side>0?j:5-j
    const inset=[.078,.088,.094,.224,.477,.493][k]
    const h=[-.26,.45,.96,.98,.97,-.4][k]
    b.vertex(point(s,side*(edge(s)+inset),h*top(s)),[.245,.258,.256],s/2,h*.6)
  })
  const fill=new T.Mesh(bed,mats.moss)
  fill.castShadow=fill.receiveShadow=true
  scene.add(fill)
  // The continuous core blocks the fields behind the individual stones.
  // Use the actual upper edge so gaps and lowered walls stay open.
  const ridge=[],positions=bed.getAttribute('position')
  for(let j=side>0?2:3;j<positions.count;j+=6)
    ridge.push(positions.getX(j),positions.getY(j),positions.getZ(j))
  scene.userData.ridges.push(new Float32Array(ridge))
  const b=new Batch()
  // Store consecutive stones together across all courses. This lets a
  // reflection face skip the parts of a long wall outside its frustum.
  const strips=Array.from({length:Math.ceil(length)},()=>[])
  const levels=Math.round((high+.096)/.208)
  const bedHeight=(s,k)=>{
    const f=k/levels
    return (top(s)+.116)*f-.116+Math.sin(f*Math.PI)*(.046*Math.sin(s*2.8+k*1.2)+.043*Math.sin(s*.35+k*5.1)+.042*Math.cos(.48*s+1.9*k))
  }
  for(let row=0;row<=levels;row++){
    const coping=row===levels
    const repair=side===1&&start>975&&start<1649
    let prev=start
    while(prev<end-.002){
      const soldier=coping&&repair&&Math.sin(.35*prev)+Math.sin(.104*prev)>.68
      const len=rand(.172,.743)*(soldier?.62:coping?.769:.949+.294*Math.cos(.377*prev+row*2.65))
      const next=prev+len+.153>end?end:prev+len
      const s=(prev+next)*.5
      b.index=strips[Math.floor(s-start)]
      const ds=.532*(next-prev)
      const low=bedHeight(s,row)
      const high=coping?low+rand(.087,.213)*(soldier?1.35:.92):bedHeight(s,row+1)
      const dh=(high-low)*.559
      const y=(high+low)*.5
      const count=11
      const reach=rand(.048,.152)
      const shape=rand(.216,.791)
      const tilt=rand(-.307,.307),skew=rand(-.224,.224)
      const col=rand(.61,1.48)*(side>0?s>1000?1.916:1.5:1.186)
      const r=rand(.92,1.13),blue=rand(.83,1.07)
      // Adjacent runs come from the same quarry. The sheltered lower
      // courses carry moss, while exposed slate bleaches along the top.
      const slate=.5+.32*Math.sin(s*.087+side)+.18*Math.cos(s*.033)
      const damp=smooth(.77,.12,y)*smooth(-.35,.68,Math.sin(s*.61+side)+.53*Math.sin(s*.241))
      const bedTint=col*(.79+.44*slate)*(1-.463*damp)
      const red=r*(1.092-.178*slate-.19*damp),green=1+.061*damp,cool=blue*(.883+.222*slate-.327*damp)
      // Whitewash the ends of village walls and alternate dark and
      // light bands on the low inside stones at the apex.
      const marked=side>0&&s>843&&s<941&&low<.387
      const endPaint=s<478&&Math.min(s-start,end-s)<.891&&length<46
      const paint=marked?(Math.floor(s/2.74)%2?.216:3.19):endPaint?3.17:1
      const u0=random(),v0=random(),scale=rand(.43,1.09)
      const slope=(top(next)-top(prev))/(next-prev)
      const startIndex=b.vertices.length/3
      function corner(f,h,d,ao){
        const along=s+ds*(f+h*skew)
        const height=y+dh*(h+f*tilt)+(along-s)*slope*(coping?.69:.24)
        const x=side*(edge(along)+d+height*(.036+.026*Math.cos(.34*s)))
        const coat=1+(paint-1)*smooth(.18,-.04,d)*smooth(.28,.79,ao)
        const shade=bedTint*coat*ao*(.43+.57*smooth(-.14,.367,height))
        b.vertex(point(along,x,height),[red*shade,green*shade,cool*shade],
          u0+scale*(ds*f+.37*d),v0+scale*(dh*h+.69*d))
      }
      corner(rand(-.36,.36),rand(-.32,.32),-reach,1)
      const arc=[]
      for(let j=0;j<count;j++){
        const a=-side*(j+.075+rand(-.19,.19))*TAU/count
        const half=x=>Math.sign(x)*Math.abs(x)**shape*rand(.891,1.108)
        arc.push([half(Math.cos(a)),half(Math.sin(a))])
      }
      for(let band=0;band<4;band++){
        const base=startIndex+1+band*count
        for(let j=0;j<count;j++){
          const [f,h]=arc[j]
          if(!band)corner(f*rand(.56,.84),h*rand(.58,.84),-reach*rand(.704,1.116),rand(.86,1.08))
          if(band===1)corner(f,h,rand(-.048,.023),coping&&h>0?.99:rand(.504,.788))
          if(band===2)corner(f*1.047,h*1.019,rand(.078,.18),coping&&h>0?1:.34)
          if(band===3)corner(f*rand(.68,1.05),h*rand(.61,1.04),rand(.408,.57),coping?.86:.42)
          const a=base+j,c=base+(j+1)%count
          if(!band)b.index.push(startIndex,a,c)
          else b.index.push(a-count,a,c,a-count,c,c-count)
        }
      }
      const rear=startIndex+1+count*3
      for(let j=1;j<count-1;j++)b.index.push(rear,rear+j+1,rear+j)
      prev=next
    }
  }
  b.index=[].concat(...strips)
  b.add(scene,mats.lichen)
}
