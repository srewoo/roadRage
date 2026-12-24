import * as T from 'three'
import {color} from './geometry.js'
import {point,width,rng,smooth,roadRelief} from './track.js'

export function flags(maps){
  const mat=new T.MeshStandardMaterial({vertexColors:true,map:maps.broad,normalMap:maps.roadN,
    normalScale:new T.Vector2(.53,.49),roughness:.842,side:T.DoubleSide})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.lichen={value:maps.lichen}
    shader.uniforms.split={value:maps.damage}
    shader.fragmentShader='uniform sampler2D split,lichen;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`
      vec2 st=vMapUv;
      float pits=texture2D(split,st*.886,-.47).r;
      vec3 grit=texture2D(lichen,st*.824,-.39).rgb;
      vec3 salt=texture2D(lichen,st*2.92,-.26).rgb;
      float damp=texture2D(split,st*.368).g;
      float growth=smoothstep(.069,.265,grit.g+damp*.44);
      vec3 a=texture2D(map,st*.61).rgb;
      vec3 c=a*.45+.324*grit+.155*salt+.39*pits;
      c=mix(c,c.g*vec3(1.09,1.,.843),.67);
      c*=mix(vec3(.73,.722,.677),vec3(1.146,1.137,1.227),growth);
      diffuseColor.rgb*=c*(.583+.638*smoothstep(.016,.109,pits)+.323*damp);
    `)
  }
  return mat
}

// Each length of kerb has settled separately. Stone flags have a slight
// crossfall for drainage. The footway dips through the gates at either end.
export function pavement(b,side,start,end,reach,opening=false){
  const random=rng(6215+start*437+side)
  const noise=()=>random()-.5
  const path=b.paving
  const shade=color(0x4f4740),black=color(0x141512)
  const height=s=>{
    const ramp=smooth(start-.687,start+1.184,s)*smooth(end+.63,end-1.28,s)
    return opening?.008:.014+ramp*(.086+.009*Math.sin(2.57*s)+.015*Math.cos(.87*s)+.011*Math.sin(.39*s+side))
  }
  const top=(s,d,h=0)=>point(s,side*(width(s)+d),height(s)+h)
  const open=start-.69,close=end+.64
  const stone=color(0xb3afa9).multiplyScalar(1.31+.59*random())
  const granite=color(0xc3c0b7).multiplyScalar(1.994)
  const iron=color(0x766f68)
  let nextDrain=start+2+random()*4
  const d0=s=>.112+.032*Math.sin(s*.76)+.013*Math.cos(s*3.44)+.027*Math.cos(.287*s+side)
  const inner=s=>opening?.618:Math.max(.534,reach-width(s)+.646)
  const edge=(s,i)=>{
    const d=d0(s)+(opening?.006:.153)
    return d+(inner(s)-d)*i
  }
  const post=(s,i,h)=>top(s,edge(s,i),.026*i+h)
  for(let s=open;s<close-.001;){
    let t=Math.min(close,s+.786+.337*random())
    if(close-t<.31)t=close
    const worn=noise()*.017,stub=.013+.016*random()
    const tint=stone.clone().multiplyScalar((opening?2.85:1.22)*(.974+.427*noise()+.165*Math.cos(.588*s)))
    const lip=granite.clone().multiplyScalar(.93+.69*noise()+.238*Math.cos(.733*s))
    const strike=s=>point(s,side*(width(s)+d0(s)),.001)
    const gutter=s=>point(s,side*(width(s)-.136+.049*Math.sin(s*1.2)+.057*Math.cos(.71*s+side)),.0019)
    path.quad(gutter(s),gutter(t),strike(t),strike(s),tint.clone().multiplyScalar(opening?.964:.647),
      t-s,.217,s,0,lip.clone().multiplyScalar(opening?1.887:.689+.252*Math.sin(.678*s+side)))
    const far=opening?0:.014
    const base=s=>point(s,side*(width(s)+d0(s)+far),-.197)
    path.quad(base(s),base(t),top(t,d0(t)+far,-.006),top(s,d0(s)+far,-.006),shade,t-s,.267,s,.49,black)
    if(!opening){
      // A chipped arris changes the width of the highlight along the curb.
      let last
      for(let j=0;j<=6;j++){
        const d=j/6,u=s+.005+(t-s-.01)*d
        const gap=j===0||j===6
        const chip=.021*(random()**6)+.009*gap
        const x=d0(u)+chip*.39+noise()*.006,y=worn-.003*gap
        const slice=[[0,-height(u)-.128],[0,y-stub-chip],[.009+chip,y-.004],[stub+chip,y],[.139,y-.001],[.151,y-.012],[.151,-.045]]
        const row=slice.map(([d,h])=>top(u,x+d,h))
        if(last)for(let k=1;k<row.length;k++){
          const c=k===2||k===5?lip.clone().multiplyScalar(1.216):lip
          path.quad(last[k-1],row[k-1],row[k],last[k],c,(t-s)/6,k===1?.177:.064,u,1+k*.05,k===1?shade:c)
        }
        last=row
      }
    }
    const segments=opening||inner(s)<1.25?1:2
    for(let j=0;j<segments;j++){
      const v=j/segments,w=(j+1)/segments
      const delta=.0045*noise()
      const tint2=tint.clone().multiplyScalar(.896+.226*noise())
      path.quad(post(s,v,-.021),post(t,v,-.021),post(t,w,-.021),post(s,w,-.021),shade,t-s,.736,s,v)
      let last
      for(const [z,h] of [[s,-.014],[s+.018,0],[t-.016,.001],[t,-.014]]){
        const lo=post(z,v,delta+h),hi=post(z,w,h+delta+.006*noise())
        if(last)path.quad(last.lo,lo,hi,last.hi,tint2,z-last.z,(edge(s,w)-edge(s,v)),last.z,edge(s,v),tint)
        last={lo,hi,z}
      }
      for(const u of [open,close]){
        if(u!==s&&u!==t)continue
        path.quad(post(u,v,-.296),post(u,w,-.296),post(u,w,-.005),post(u,v,-.005),tint,.7,.246,s,v,shade)
      }
    }
    if(!opening&&s>nextDrain){
      const drain=(u,d,h)=>{
        const x=side*(width(s+u)+d)
        return point(s+u,x,h+roadRelief(s+u,x))
      }
      const slat=(a,c,d,e,h,tint)=>b.trim.quad(drain(a,d,h),drain(c,d,h),drain(c,e,h),drain(a,e,h),tint)
      slat(.091,.672,-.259,.071,.0046,iron)
      slat(.111,.652,-.238,.053,.0058,black)
      for(let k=0;k<11;k++)slat(.132+k*.048,.151+k*.048,-.24,.053,.0075,iron)
      slat(.106,.665,-.103,-.084,.0079,iron)
      nextDrain+=13+random()*9
    }
    s=t
  }
}
