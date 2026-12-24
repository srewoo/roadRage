import * as T from 'three'
import {Batch, canvasMap, color, vec, TAU} from './geometry.js'
import {width, point, rng, heading, FINISH, BRAKE_BOARD, TURN_IN, mix, smooth, boundaries, wallEdge, gates, terraces,
  boards, coastBoards, poles, poleOffset, farmPoles, serviceDrops} from './track.js'
import {masonry,wall} from './masonry.js'
import {flags,pavement} from './footway.js'
import {spectators} from './spectators.js'
import {raceDay} from './raceday.js'
import {church,kiosk,lanterns,shopfront,signPaint} from './highstreet.js'
import {ground} from './landscape.js'
import {surroundings} from './model.js'
import {chimneySmoke,emit,drift,lamplight,lanternPool,fireflies} from './atmosphere.js'
import {coast} from './coast.js'

const random=rng(7729)
const pick=a=>a[Math.floor(random()*a.length)]
const between=(a,b)=>mix(a,b,random())
// Draw from a private generator so later additions leave the village as built.
const pick2=(rand,a)=>a[Math.floor(rand()*a.length)]
const white=color(0xf5f4e8),black=color(0x171919),iron=color(0x858788)
const stone=color(0xd5d3c9)
const grey=color(0x524f49)
const shell=color(0xcac7bb)

// Garden plants share the wall's local axes. A bent set of leaflets
// shadows the slate and stone below it, even from a grazing angle.
function sprig(b,pt,t,y,d,size,rand,flower){
  const crown=color(flower||0x5e752c)
  const n=flower?32:46
  for(let j=0;j<n;j++){
    const az=j*2.39996,dx=Math.cos(az),dz=Math.sin(az)
    const radius=size*Math.sqrt(rand())
    const base=y+size*(.86-.93*radius/size+rand()*.46)
    const r=size*(.18+rand()*.42)
    const p=(a,f,h)=>pt(t+dx*(radius+r*f)-dz*r*a,base+h*r,d+dz*(radius+r*f)+dx*r*a)
    const edge=rand()*.88-.86
    const leaf=crown.clone().multiplyScalar((.65+1.3*rand())*(.84+(base-y)*3))
    const foot=p(0,-.71,-.59),tip=p(0,1,edge)
    b.quad(foot,p(-.49,.12,.02),tip,p(.49,.086,-.095),leaf,1,1,0,0,leaf.clone().multiplyScalar(.37))
  }
}
function windowBox(b,pt,box,t,y,w,random){
  const wood=color(random()<.38?0x375343:0x85482b)
  const n=Math.max(4,Math.floor(w*7))
  const c=[0xa9182c,0xb13445,0xffead9,0x6c4687][Math.floor(random()*4)]
  box(t,y,-.078,w*.93,.117,.17,wood,wood.clone().multiplyScalar(.51))
  box(t,y+.104,-.078,w*.96,.032,.186,wood)
  box(t,y+.128,-.078,w*.906,.012,.155,color(0x31241a))
  for(let j=0;j<n;j++){
    const u=t+((j+.5)/n-.5)*w*.87
    const h=y+.116+random()*.05
    sprig(b,pt,u,h,-.081,.084+random()*.054,random)
    for(let k=0;k<4;k++){
      const x=u+(random()-.46)*.122,v=h+.043+random()*.103
      sprig(b,pt,x,v,-.11-.084*random(),.022+.028*random(),random,c)
    }
  }
}
function entrance(b,pt,box,t,y,h,paint,cap,rand){
  const ash=color(0x3c4240),cream=color(0xd8d6cb)
  const trim=rand()<.49?paint:cream
  const top=y+h+.024
  const pos=(x,v,z)=>pt(t+x,top+v,z)
  const beam=(p,q,r,c=trim)=>b.trim.line(pos(...p),pos(...q),r,c,r,4)
  const surround=rand()
  if(surround>.38){
    for(const i of [-1,1]){
      box(t+i*.571,y-.02,-.032,.12,h+.06,.147,trim,trim.clone().multiplyScalar(.58))
      box(t+i*.574,top-.089,-.064,.163,.109,.169,trim)
      box(t+i*.57,y-.041,-.06,.165,.287,.149,ash)
    }
    box(t,top,-.039,1.347,.136,.173,trim)
    box(t,top+.12,-.058,1.429,.04,.271,cream)
  }
  if(cap&&surround<.815){
    const run=.614+rand()*.248
    const slope=.195+.104*rand()
    for(const i of [-1,1]){
      const x=i*.626
      box(t+x,top-.517,-.103,.084,.672,.131,trim)
      box(t+x,top+.068,-run*.507,.079,.109,run,trim)
      beam([x,-.445,-.09],[x,.098,-run*.84],.048)
      beam([x,-.272,-.08],[x,.107,-run*.526],.024)
    }
    const p=(i,s)=>pos(.814*i,.215+slope*(1-s),-s*run)
    b.roof.quad(p(-1,0),p(1,0),p(1,1),p(-1,1),color(0xa3a6b3),.762,.453)
    for(const i of [-1,1])b.trim.line(p(i,.01),p(i,1),.045,ash,.046,4)
    box(t,top+.124,-run,1.681,.092,.071,trim)
    b.trim.line(p(-1,1),p(1,1),.047,grey)
  }
  if(rand()<.684){
    const x=t+(rand()>.5?-1:1)*.784
    const lamp=(v,d=-.141)=>pt(x,y+v,d)
    box(x,y+1.578,-.019,.106,.225,.082,ash)
    b.trim.line(lamp(1.711,-.042),lamp(1.833),.024,ash)
    b.trim.line(lamp(1.816),lamp(1.851),.137,ash,.044,6)
    b.trim.line(lamp(1.621),lamp(1.816),.067,color(0xb9b295),.097,6)
    b.trim.line(lamp(1.602),lamp(1.633),.034,black,.086,6)
    for(let k=0;k<6;k++){
      const u=Math.sin(TAU*k/6),v=Math.cos(TAU*k/6)
      b.trim.line(pt(x+u*.072,y+1.623,-.141+v*.072),pt(x+.1*u,y+1.817,-.141+v*.1),.006,ash)
    }
  }
}

// The low cottage at the start is within reach of the passing bike.
// Model the bulging courses from the scanned height field. The boundary
// stays flush with the window jambs and the three sides of the building.
function stoneProfile(image){
  const canvas=document.createElement('canvas')
  const n=canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d')
  ctx.drawImage(image,0,0,n,n)
  const data=ctx.getImageData(0,0,n,n).data
  return (u,v)=>{
    const x=(Math.floor(n*u)&511),y=511-(Math.floor(n*v)&511)
    return data[4*(y*n+x)]/255
  }
}
function roughcast(face,pt,sample,a,b,l,h,tile,paint){
  const cols=Math.ceil((b-a)/.021),rows=Math.ceil((h-l)/.021)
  const stride=cols+1
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const t=mix(a,b,i/cols),y=mix(l,h,j/rows)
    const u=t/tile+.019*Math.sin(y*3.23+t*.97)+.008*Math.sin(t*4.9-y*4.63)
    const v=y/tile+.011*Math.cos(3.29*t+.86*y)+.009*Math.sin(2.27*y-t*2.159)
    const x=u+.0062*Math.sin(21*v+Math.sin(31*u))
    const z=v+.0062*Math.sin(21*u+Math.sin(31*v))
    const bow=.023*Math.cos(t*4.32+y*.71)+.013*Math.sin(y*9+t*7.2)
    const grain=sample(x+.006,z+.006)
    const depth=(.019+bow+.084*(grain-.65))*Math.min(1,i/3,(cols-i)/3,j/3,(rows-j)/3)
    const k=face.vertices.length/3
    face.vertex(pt(t,y,-depth),paint.clone().multiplyScalar(.811+.298*grain),u,v)
    if(i&&j)face.index.push(k-stride-1,k-stride,k,k-stride-1,k,k-1)
  }
}
// The sashes overlap on separate planes at the back of the reveal.
function frontage(batch,pt,box,face,tint,paint,frame,s,length,eave,stories,opening,pavement,profile) {
  const garden=rng(Math.floor(s*6563))
  const planted=!opening&&garden()<.315
  const left=-length/2,right=length/2
  const count=Math.max(3,Math.floor(length/2.36))
  const ww=opening?1.725:between(.735,1.557)
  const door=Math.floor(random()*count)
  const bars=pick([1,2,2,3,3,4])
  const cols=opening?3:bars
  const rows=pick([1,1,1,2,2])
  const bays=opening?[{t:-4,w:1.06,isDoor:true},{t:4.024-s,w:ww}]:
    Array.from({length:count},(_,j)=>({t:left+(j+.5)*length/count,w:j===door?1.03:ww,isDoor:j===door}))
  const base=opening?.539:between(.545,.858)
  const recess=opening?.208:between(.069,.377)
  const cottage=stories===1&&Math.sin(1.637*s)>.057
  const timber=frame.clone().multiplyScalar(.701+.4*garden())
  const glazingBars=cottage?Math.max(2,cols):cols
  const threshold=t=>Math.max(pavement(t-.6),pavement(t+.6))+.102
  const patina=tint.clone().multiplyScalar(.71)
  const stonework=opening||face===batch.milk
  const tile=opening?3.321:stonework?3.041:2.36
  const wall=(a,b,l,h)=>{
    if(b-a<.001||h-l<.001)return
    if(opening&&b>-.1&&h>.01)return roughcast(face,pt,profile,a,b,l,h,tile,tint)
    const slab=(bottom,top,low,high)=>face.quad(pt(a,bottom),pt(b,bottom),pt(b,top),pt(a,top),
      tint.clone().multiplyScalar(high),(b-a)/tile,(top-bottom)/tile,a/tile,bottom/tile,tint.clone().multiplyScalar(low))
    if(l<-.01&&h>.28){
      slab(l,-.012,.29,.516)
      slab(-.012,.258,.61,.99)
      slab(.258,h,.99,1.07)
    }else slab(l,h,l<0?.44:.893,1.073)
  }
  let last=left
  for(const {t,w,isDoor} of bays){
    const lo=t-w*.5,hi=t+w*.5
    wall(last,lo,-1.18,eave)
    last=hi
    let floor=-1.18
    for(let f=0;f<stories;f++){
      const entry=isDoor&&f===0
      const step=threshold(t)
      // The terraced houses step up the hill. Keep the upstairs lintels
      // level and set the ground-floor bays above the sloping footway.
      const y=entry?step:f===0?base+(opening?0:Math.min(.44,Math.max(-.47,step-.12))):f*2.71+base
      const h=entry?2.17:opening?1.404:cottage?1.063+.117*Math.sin(s):f===0?1.427+.217*Math.cos(s*.39):1.192+.157*Math.cos(s*.61)
      const top=y+h
      wall(lo,hi,floor,y)
      floor=top
      for(const x of [lo,hi]) {
        face.quad(pt(x,y),pt(x,top),pt(x,top,recess),pt(x,y,recess),patina,h/2,recess/2)
      }
      for(const v of [y,top]){
        face.quad(pt(lo,v),pt(hi,v),pt(hi,v,recess),pt(lo,v,recess),patina,w/2,recess/2)
      }
      if(entry){
        const doorBox=(u,h,d,...rest)=>box(u,y+h,d,...rest)
        const inset=paint.clone().multiplyScalar(.68)
        const brass=color(0xba9953)
        box(t,y,recess+.048,w,h,.102,paint,inset)
        for(const i of [-1,1])box(t+i*(w*.5-.029),y,recess-.045,.062,h,.089,paint)
        for(const i of [-1,1])for(const dy of [.257,1.083]){
          const l=t+i*.204
          doorBox(l,dy,recess-.014,.312,.664,.026,inset)
          for(const q of [-1,1]){
            doorBox(l+.164*q,dy-.015,recess-.027,.026,.703,.036,paint)
            doorBox(l,dy+.333+.333*q,recess-.027,.36,.025,.035,paint)
          }
        }
        doorBox(t,1.812,recess-.018,w-.116,.282,.032,black)
        for(const i of [-1,0,1])doorBox(t+i*.232,1.812,recess-.046,.021,.282,.032,paint)
        doorBox(t,.967,recess-.045,.332,.063,.043,brass)
        doorBox(t,.975,recess-.07,.27,.026,.008,black)
        doorBox(t+.33,1.079,recess-.069,.049,.193,.061,brass)
        doorBox(t+.301,1.156,recess-.117,.124,.024,.021,brass)
        doorBox(t+.297,1.124,recess-.124,.095,.033,.023,brass)
        const stoneBase=stone.clone().multiplyScalar(.484)
        box(t,y-.42,-.064,1.234,.371,.468,stoneBase,grey)
        box(t,y-.048,-.066,1.293,.061,.493,color(0x827e76),grey)
        box(t,y+.003,-.022,1.086,.024,.352,grey)
        if(!opening)entrance(batch,pt,box,t,y,h,paint,(stories===2||top<eave-.619)&&frame!==white,garden)
        continue
      }
      // Curtains and dark rooms can be seen through the lower pane.
      const lining=color(pick([0xcec7b2,0xedeee8,0xf4ebde,0xe6e6e0]))
      const closed=opening?.315:between(.05,.481)
      // A few rooms have a lamp on. The shop keeps its lights on all day.
      const room=rng(Math.floor(911*s+577*t)+13*f+5)
      room()
      if(room()<(opening?.9:f?.07:.17)){
        const flip=room()<.5,d=recess+.211
        const warm=color(room()<.8?0xffd9a8:0xe9e4d2).multiplyScalar(.8+.7*room())
        batch.lamp.quad(pt(lo,y,d),pt(hi,y,d),pt(hi,top,d),pt(lo,top,d),warm,flip?-1:1,1,flip?1:0)
      }else box(t,y,recess+.22,w+.01,h,.018,color(0x17191c))
      // By dusk most households have a light on behind a drawn blind.
      const blind=rng(Math.floor(733*s+419*t)+29*f+11)
      blind()
      if(blind()<(opening?1:f?.46:.6)){
        const cloth=color(pick2(blind,[0xffb45e,0xffc98a,0xf6d9b0,0xffa04a,0xe8d6c0,0x9fc0ff]))
          .multiplyScalar(1.5+1.3*blind())
        const d=recess+.07
        batch.lamp.quad(pt(lo,y,d),pt(hi,y,d),pt(hi,top,d),pt(lo,top,d),cloth,1,.996,0,1)
      }
      const lit=between(.39,.87)*(.292+1.93*garden())
      for(const i of [-1,1]){
        let prev=null
        for(let k=0;k<=18;k++){
          const x=t+i*w*(.498-closed*k/18)
          const dist=recess+.123+.022*Math.cos(k*2.15)
          const hue=lining.clone().multiplyScalar((.196+.082*Math.sin(k*2.15))*(opening?1.88:lit*(.827+.316*Math.sin(3.87*t))))
          const bot=pt(x,y+.033+.008*Math.sin(k*2),dist)
          const up=pt(x-i*.052*k/18,top,dist+.02)
          if(prev)batch.trim.quad(prev.bot,bot,up,prev.up,hue,1,1,0,0,prev.hue)
          prev={bot,up,hue}
        }
      }
      for(const x of [lo,hi])box(x,y,recess-.032,.109,h+.03,.093,frame)
      for(const v of [y,top])box(t,v-.033,recess-.046,w+.062,.067,.09,frame)
      const glass=color(pick([0x718591,0x708692,0x92a194,0x3c5669,0x7f8183,0x343b42]))
      const ajar=Math.sin(s*7.42+t*14.6+1.62*f)>.71&&!opening?.212:0
      for(let k=0;k<2;k++) {
        const v=y+h*.5*k+(k?0:ajar)
        const d=recess+.026-.042*k
        batch.window.quad(pt(lo,v,d),pt(hi,v,d),pt(hi,v+h*.5,d),pt(lo,v+h*.5,d),glass)
        const tints=opening?color(0xcacecc).multiplyScalar(1.09):frame
        for(let j=1;j<glazingBars;j++)box(lo+j*w/glazingBars,v,d-.021,opening?.011:.022,h*.5,opening?.009:.031,tints)
        if(opening){
          for(const q of [1,2])box(t,v+q*h/6,d-.021,w,.009,.017,tints)
        }else if(rows>1||cottage)box(t,v+.25*h,d-.023,w,.02,.027,tints)
        box(t,v-.025,d-.059,w,.057,.075,frame,timber)
        for(const x of [lo+.065,hi-.065])box(x,v,d-.033,.034,h*.5,.047,frame)
      }
      box(t,y-.107,.008,w+.245,.109,opening?.449:.363,frame,frame.clone().multiplyScalar(.73))
      box(t,y-.036,-.015,w+.259,.051,opening?.469:.383,frame,timber)
      if(planted&&f===0&&garden()>.299)windowBox(batch.trim,pt,box,t,y+.012,w,garden)
      if(!opening&&random()<.59)box(t,top+.015,.007,w+.296,.153,.075,shell,shell.clone().multiplyScalar(.723))
    }
    wall(lo,hi,floor,eave)
  }
  wall(last,right,-1.18,eave)
}


// Reflections come from the same houses, clouds and trees as the rider
// sees. Old panes have small differences of slope inside the sash.
function glazing(maps){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{surroundings,distortion:{value:maps.lime}},
    vertexShader:`
      attribute vec3 color;
      varying vec3 tint,incident,face;
      varying vec2 st;
      void main(){
        tint=color;
        st=uv;
        face=mat3(modelMatrix)*normal;
        vec4 p=modelMatrix*vec4(position,1.);
        incident=p.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`uniform samplerCube surroundings;
      uniform sampler2D distortion;
      varying vec3 tint,incident,face;
      varying vec2 st;
      void main(){
        vec3 incoming=normalize(incident);
        vec3 grain=texture2D(distortion,st*.53).rgb;
        float dirt=texture2D(distortion,st*vec2(2.76,.57)).r;
        vec3 n=normalize(face+vec3(0.,sin(tint.b*65.)*.028+.015*sin(st.y*4.),.013*cos(st.x*4.))+.124*(grain-.537));
        vec3 ray=reflect(incoming,n);
        float fresnel=pow(max(0.,1.-abs(dot(n,incoming))),4.);
        // Project onto the opposite frontage using its distance across
        // the lane. This keeps the trees moving behind the sash.
        vec3 dir=normalize(ray+incident*(abs(dot(n,ray))/7.41));
        vec3 view=textureLod(surroundings,dir,1.047+dirt*.68).rgb;
        float patina=smoothstep(.041,.385,tint.r+.161*dirt);
        vec3 pane=tint*(.063+.231*dirt)+view*vec3(.983,1.012,1.067)*(.39+.814*patina);
        float haze=smoothstep(.32,.77,grain.r*.317+dirt*.59+.121*grain.g);
        pane+=vec3(.068,.062,.053)*haze;
        gl_FragColor=vec4(pane,.127+.597*fresnel+.149*dirt+.074*patina);
      }`
  })
}

function gable(batch,t,pt,box,eave,roof,depth,trim,tint,rand) {
  const sign=Math.sign(t)
  const line=(y,d,Y,D,x,r,c)=>batch.trim.line(pt(t+sign*x,y,d),pt(t+sign*x,Y,D),r,c,r,9)
  const lead=color(0x41454a)
  for(const u of [0,depth]) {
    line(eave-.08,u,eave+roof,depth*.5,.075,.054,stone)
    line(eave-.189,u,eave+roof-.109,depth*.5,.02,.026,grey)
  }
  // Inset attic casement with lintel, sill and a shaded recess.
  if(rand()<.48){
    const d=depth*.5,y=eave+.207,w=.72+rand()*.23,h=.84+.24*rand()
    box(t+.023*sign,y,d,.053,h,w,black)
    box(t+.044*sign,y+.053,d,.033,h*.57,w-.12,color(0x323b3e))
    for(const j of [-1,1])box(t+.077*sign,y,d+j*w*.5,.154,h+.045,.066,trim)
    for(const v of [0,.55,1])box(t+.073*sign,y+h*v,d,.134,.061,w+.081,trim)
    box(t+.077*sign,y,d,.143,h,.032,trim)
    box(t+.096*sign,y-.078,d,.226,.077,w+.245,tint)
    box(t+.058*sign,y+h+.07,d,.136,.129,w+.206,shell)
    for(const i of [-1,1]){
      const pos=(z,r)=>pt(t+.073*sign,y+h*r,d+i*z)
      batch.window.quad(pos(.027,.035),pos(w*.5-.041,.035),pos(w*.5-.041,.97),pos(.027,.97),color(0x627183))
    }
  }else{
    for(let i=-2;i<=2;i++)box(t+sign*.019,eave+.32+.056*i,depth*.5,.042,.034,.407,grey,black)
  }
  // Some end walls carry a small stair window facing the next garden.
  const detail=rng(Math.round((t+roof+eave)*1795))
  if(detail()<.42){
    const d=depth*(.564+.186*detail())
    const y=eave-2.12,h=1.304,w=.68+.263*detail()
    const pos=(x,z,v)=>pt(t+sign*x,y+v,d+z)
    box(t+sign*.013,y,d,.033,h,w,color(0x1e201e))
    box(t+sign*.036,y+.049,d,.018,h-.089,w-.06,color(0x33302a))
    batch.window.quad(pos(.071,-w*.49,.013),pos(.071,w*.49,.013),
      pos(.071,w*.49,h),pos(.071,-w*.49,h),color(0x798c91))
    for(const z of [-.5,0,.5])box(t+sign*.084,y,d+w*z,.068,h,z?.061:.024,trim)
    for(const v of [0,.27,.51,.76,1])box(t+sign*.09,y+v*h,d,.069,.51===v||v%1===0?.067:.033,w+.05,trim)
    box(t+sign*.061,y+h+.066,d,.127,.114,w+.267,shell)
    box(t+sign*.107,y-.096,d,.221,.096,w+.283,tint)
  }
  if(detail()<.51){
    const plant=(a,h,z)=>pt(t+sign*(.054-z),h,a)
    const center=.86+detail()*1.33
    const top=Math.min(eave+.55,1.89+detail()*4.3)
    // A woody leader branches into smaller shoots near the gutters.
    const bark=color(0x53412c)
    function shoot(u,v,drift,n,r){
      let start=plant(u,v,-.033)
      for(let i=0;i<n;i++){
        drift=drift*.89+(detail()-.526)*.63
        u=Math.max(.159,Math.min(depth*.48,u+drift*.163))
        v+=.121+.076*detail()
        if(v>top+.084)break
        const next=plant(u,v,-.052)
        batch.trim.line(start,next,r,bark)
        if(detail()>.18)sprig(batch.trim,plant,u,v,-.096,.10+.20*detail(),detail)
        if(r>.014&&i>4&&detail()<.228)shoot(u,v,(detail()-.5)*2.65,3+8*detail(),.009)
        start=next
      }
    }
    for(let i=0;i<5;i++)shoot(center,-.25,(detail()-.6)*1.84,(.55+detail()*.62)*top/.151,.021)
  }

  const d=.326+rand()*1.58
  const top=eave-.3+roof*.318
  if(rand()<.56){
    line(-.297,d,top,d,.097,.062,lead)
    line(top,d,top+.14,d+.138,.097,.058,lead)
    for(let y=.36;y<top;y+=1.41)box(t+.079*sign,y,d,.189,.06,.152,black)
    for(const y of [1.63,eave-.46])line(y,d,y+.074,d+.487,.079,.031,lead)
  }
  if(rand()<.73){
    box(t+.059*sign,1.026,d+.412,.126,.514,.34,color(0x858582))
    box(t+.124*sign,1.058,d+.418,.02,.45,.297,stone)
    line(1.535,d+.412,eave-.48,d+.441,.031,.018,grey)
    line(eave-.48,d+.441,eave-.382,0,.03,.014,black)
  }
  if(rand()<.65){
    const z=depth*.56
    const metal=color(0x555550)
    line(eave+roof-.64,z,eave+roof+1.26,z,.173,.018,metal)
    line(eave+roof+1.26,z-.91,eave+roof+1.26,z+.746,.173,.016,metal)
    for(let i=0;i<6;i++){
      const k=z-.79+i*.27,r=.42-.029*i
      batch.trim.line(pt(t-r,eave+roof+1.26,k),pt(t+r,eave+roof+1.26,k),.012,metal)
    }
  }
}

// The cheeks and ridge of a dormer die into the existing slate slope.
function dormer(batch,pt,box,t,eave,roof,depth,frame){
  const front=.45,run=(depth*.5+.21)/(roof+.15)
  const y=eave-.15+(front+.21)/run
  const h=Math.min(1.22,roof*.48),peak=h+.361
  const end=v=>front+v*run
  const p=(u,v,d=front)=>pt(t+u,y+v,d)
  box(t,y-.063,front,1.184,h+.063,.062,grey)
  box(t,y+.023,front-.036,.986,h-.111,.012,black)
  batch.window.quad(p(-.48,.066,front-.044),p(.48,.066,front-.044),
    p(.48,h-.088,front-.044),p(-.48,h-.088,front-.044),color(0x627d83))
  for(const i of [-1,1]){
    const x=.58*i
    batch.roof.quad(p(x,-.07),p(x,h-.033,end(h)),p(x,h,end(h)),p(x,h),stone,.86,.65)
    batch.roof.quad(p(x*1.14,h-.044,front-.16),p(x*1.14,h-.044,end(h)),p(0,peak,end(peak)),p(0,peak,front-.16),stone,.84,.49)
    batch.trim.line(p(x*1.14,h-.044,front-.16),p(0,peak,front-.16),.051,frame,.051,5)
    batch.trim.line(p(x,-.04,front-.017),p(x,h,end(h)),.049,grey)
    box(t+i*.523,y,front-.062,.121,h,.131,frame)
  }
  batch.trim.quad(p(-.58,h-.067),p(.58,h-.067),p(.008,peak),p(-.008,peak),shell)
  box(t,y,front-.061,.037,h,.047,frame)
  for(const v of [0,.48,.92])box(t,y+h*v,front-.066,1.081,.064,.084,frame)
  box(t,y-.028,front-.029,1.253,.051,.283,shell)
}

function cottage(batch,s,x,length,stories,profile) {
  const extra=rng(8713+Math.floor(s*1e4))
  const opening=!!profile
  const side=Math.sign(x), left=-length/2,right=length/2
  const terrace=side<0&&s>30&&s<58
  const uphill=side<0&&s>205&&s<227
  const depth=terrace?5.62:between(5.6,8)
  const roof=terrace?2.181:between(1.749,3.15)+(opening?.673:uphill?-.465:0)
  const eave=opening?2.192:terrace?2.862:stories*2.591+between(.115,.642)+(uphill?.271:0)
  const a=heading(s)+(opening||terrace?0:.035*Math.sin(1.519*s)), dx=Math.cos(a),dz=Math.sin(a)
  const [cx,cy,cz]=point(s,x)
  const pt=(t,h,d=0)=>[cx+side*dx*d+dz*t,cy+h,cz+side*dz*d-dx*t]
  const box=(t,h,d,len,ht,w,c,base=c)=>batch.trim.box(pt(t,h,d),w,ht,len,a,c,base)
  const bare=!terrace&&random()<.29&&s>15
  const finish=bare?batch.stone:opening||!terrace&&random()<.294?batch.milk:batch.lime
  const face=uphill?batch.lime:finish
  const start=face.vertices.length
  const tint=bare?color(0xffffff).multiplyScalar(1.45):color(pick([0xfff8e9,0xffffff,0xf8eed9,0xfffafa,0xefecec,0xe6e9e5,0xe1dad0]))
  const paint=color(s<15?0x185456:pick([0x2b4540,0x762c26,0x384746,0x1c3641,0x24252a,0xe1e1d9,0x285656]))
  const windowPaint=opening?paint:random()<.53||uphill?white:paint
  if(uphill){
    // Replastered cottages with oxblood doors and pale sash windows.
    tint.set(s<216?0xe9dfc5:0xd4cfbb)
    paint.set(0x6c231a)
  }
  if(opening)tint.set(0xe7edf0).multiplyScalar(1.063)
  if(terrace)tint.set(0xe6ebed).multiplyScalar(.803)
  if(!bare&&!uphill&&!opening&&!terrace){
    if(s>63&&s<82||s>212&&s<260)tint.set(side===1?0xebcca0:0xc0d4ce)
    if(s>118&&s<155||s>347&&s<365)tint.set(side===1?0xd7b7ac:0xe6ce99)
    if(s>270&&s<300||s>395)tint.set(0xb1bcc3)
  }
  const low=tint.clone().multiplyScalar(.61)
  for (const d of [0,depth]) {
    if(d)face.quad(pt(left,-1,d),pt(right,-1,d),pt(right,eave,d),pt(left,eave,d),tint,length/2,(eave+1)/2,0,0,low)
    box(0,eave-.178,d,length,.175,.143,opening?grey:stone)
    box(0,eave-.09,d,length,.115,.23,grey)
    if(!d)batch.trim.line(pt(left,eave-.136,-.178),pt(right,eave-.136,-.178),.072,black,.072,9)
  }
  for(const t of [left,right]){
    if(!opening&&(!terrace||s<39)&&t===left)gable(batch,t,pt,box,eave,roof,depth,windowPaint,tint,extra)
    if(!opening&&!terrace&&Math.sin(s*6.32)>.042){
      const cut=rng(Math.floor(s*36363))
      const rock=bare?color(0xa69e91):tint.clone().multiplyScalar(.803+cut()*.256)
      const direction=Math.sign(t)
      const count=Math.round((eave+.53)/.336)
      const h=(eave+.531)/count
      for(let j=0;j<count;j++){
        const y=eave-.561-h*j
        const u=j%2?.263:.405,d=j%2?.496:.284
        const shade=rock.clone().multiplyScalar(.79+cut()*.236)
        box(t-direction*(u*.5-.027),y,-.021,u,h-.017,.052,shade)
        box(t+.012*direction,y,d*.5-.036,.063,h-.018,d,shade)
      }
    }
    // Keep the same courses and tangent direction across the entire gable.
    const base=face.vertices.length/3
    face.quad(pt(t,-1),pt(t,-1,depth),pt(t,eave,depth),pt(t,eave),tint,depth/2,(eave+1)/2,0,0,low)
    const middle=depth*.5
    face.vertex(pt(t,eave+roof,middle),tint,middle*.5,(eave+roof+1)*.5)
    face.index.push(base+3,base+2,base+4)
    for(const d of [0,depth]) {
      const over=t+Math.sign(t)*.17
      batch.trim.line(pt(over,eave-.09,d),pt(over,eave+roof,middle),.076,grey)
    }
    if(terrace?t===left||s>50:random()<.75) {
      const chimney=t-Math.sign(t)*.345
      const chimneyTint=tint.clone().multiplyScalar(.583+.272*Math.cos(s*.472))
      face.box(pt(chimney,eave+roof-.93,depth*.5),.94,2.16,.59,a,chimneyTint,tint)
      box(chimney,eave+roof-.42,depth*.5,.64,.479,1.014,grey,black)
      box(chimney,eave+roof+1.19,depth*.5,.74,.14,1.08,grey)
      box(chimney,eave+roof+1.31,depth*.5,.68,.06,1.02,stone)
      // One hearth in three is lit, and it draws through a single pot.
      const hearth=rng(Math.floor(4177*s+31*t))
      hearth()
      const flue=hearth()<.34?(hearth()<.5?-1:1):0
      for(const d of terrace||Math.cos(s+t)<.19?[-.207,.207]:[-.27,0,.27]){
        const dh=between(1.614,1.93)+(terrace?.247:0)
        const terra=color(pick([0xb27d54,0xd8bc92,0x814a36,0x8d7562]))
        batch.trim.line(pt(chimney,eave+roof+1.34,depth*.5+d),pt(chimney,eave+roof+dh,depth*.5+d),.105,terra,.085,9)
        batch.trim.line(pt(chimney,eave+roof+dh-.074,depth*.5+d),pt(chimney,eave+roof+dh,depth*.5+d),.112,terra,.103,12)
        batch.trim.line(pt(chimney,eave+roof+dh-.164,depth*.5+d),pt(chimney,eave+roof+dh-.138,depth*.5+d),.097,grey,.099,12)
        if(flue&&Math.sign(d)===flue)emit(batch.smoke,pt(chimney,eave+roof+dh+.05,depth*.5+d),40,.8+.5*hearth(),hearth)
      }
    }
  }
  for(const d of [-.21,depth+.21]){
    const slate=color(0xa1a5ad).multiplyScalar(between(.6,1))
    if(opening&&d<0){
      // The eye passes close enough to see the lapped edges of these slates.
      const rand=rng(381)
      const rows=Math.ceil((depth*.5-d)/.164)
      for(let j=0;j<rows;j++){
        const base=j/rows,top=(j+1.19)/rows
        let u=left-.18
        while(u<right+.18){
          const v=Math.min(right+.18,u+.232+rand()*.16)
          const overlap=.019+rand()*.013
          const tint=slate.clone().multiplyScalar(.923+.703*rand())
          const tile=(x,f,y=0)=>pt(x,eave-.15+(roof+.15)*f+y,mix(d,depth*.5,f))
          const p=tile(u,base,overlap),q=tile(v,base,overlap)
          batch.roof.quad(p,q,tile(v,top),tile(u,top),tint,(v-u)*.64,.177,u*.64,j*.16)
          batch.trim.quad(tile(u,base),tile(v,base),q,p,grey,1,1,0,0,black)
          u=v
        }
      }
      for(const t of [right-.34,right+.05]){
        const end=(f,h)=>pt(t,eave-.16+(roof+.15)*f+h,mix(d,depth*.5,f))
        batch.roof.quad(end(0,0),end(1,0),end(1,.176),end(0,.176),stone,2.44,.122)
      }
      for(let j=0;j<11;j++){
        const p=(f,x,y)=>pt(right+x,eave+.014+(roof+.15)*f+y,mix(d,depth*.5,f))
        const l=j/11,r=(j+1)/11
        batch.roof.quad(p(l,-.35,.023),p(l,.066,.023),p(r,.066,0),p(r,-.35,0),stone,.35,.337,j*.483,.5)
      }
      continue
    }
    batch.roof.quad(pt(left-.18,eave-.15,d),pt(right+.18,eave-.15,d),pt(right+.18,eave+roof,depth*.5),pt(left-.18,eave+roof,depth*.5),slate,length/2.6,1.8)
  }
  batch.trim.line(pt(left-.21,eave+roof,depth*.5),pt(right+.21,eave+roof,depth*.5),.115,grey)
  const ridge=[]
  for(let i=0;i<=8;i++)ridge.push(...pt(mix(left,right,i/8),eave+roof,depth*.5))
  batch.roof.ridges.push(new Float32Array(ridge))
  if(!opening&&roof>1.97&&Math.cos(s*1.427)>(stories===1?-.21:.59)){
    for(const t of length>8.3?[-length*.238,length*.238]:[0])
      dormer(batch,pt,box,t,eave,roof,depth,windowPaint)
  }
  // Keep the flagstones on grade, even as the adjacent houses step up the hill.
  if(opening)for(let t=left;t<right;t+=.15+extra()*.69){
    const y=point(s+t,side*width(s+t))[1]-cy+.036
    sprig(batch.trim,pt,t,y,-.066,.028+extra()*.053,extra)
  }
  const slope=t=>point(s+t,side*width(s+t))[1]-cy
  const curb=opening?.013:.095
  if(!opening)for(let t=left;t<right;t+=.932){
    const end=Math.min(t+.932,right)
    const h=.206+.058*Math.sin(s+t*.73)
    batch.paving.quad(pt(t,slope(t),-.013),pt(end,slope(end),-.013),
      pt(end,slope(end)+h,-.013),pt(t,slope(t)+h,-.013),stone,.714,.193,t,0,grey)
  }
  for(const t of [left+.117,right-.112]) {
    const h=slope(t)
    const pipe=opening?grey:black
    batch.trim.line(pt(t,h+.16,-.064),pt(t,eave-.225,-.064),.052,pipe,.054,9)
    batch.trim.line(pt(t,eave-.225,-.064),pt(t,eave-.157,-.178),.052,pipe)
    batch.trim.line(pt(t,h+.16,-.064),pt(t,h+.08,-.16),.051,pipe)
    for(let y=h+.34;y<eave-.3;y+=1.54) {
      batch.trim.line(pt(t,y,-.063),pt(t,y+.059,-.063),.061,grey,.062,9)
      box(t,y,-.043,.165,.037,.069,grey)
    }
  }
  frontage(batch,pt,box,face,tint,paint,windowPaint,s,length,eave,stories,opening,t=>curb+slope(t),profile)
  shopfront(batch,pt,box,s,side,length,eave)
  face.heights??=[]
  for(let j=start;j<face.vertices.length;j+=3){
    const t=dz*(face.vertices[j]-cx)-dx*(face.vertices[j+2]-cz)
    face.heights.push(face.vertices[j+1]-cy-slope(t)-curb)
  }
}
// Vinyl impact sleeves. Webbing compresses the foam at three heights and
// loose fabric puckers towards the vertical overlap.
function pad(batch,s,x,sway=0,height=1.785+.114*Math.sin(s*.42)+(s>600&&s<652?.505:0)) {
  const seed=.42*s
  const foot=ground(s,x)
  const base=point(s,x,foot-.026)
  const top=point(s,x+sway*height,foot+height)
  const fabric=color(0xe16919).multiplyScalar(.637+.14*Math.cos(s))
  const straps=[.181,.566,.951]
  const cinch=(u,v)=>v+.006*Math.cos(u*TAU+seed)+.002*Math.sin(u*TAU*3+v)
  const cross=(u,v,wrap=0)=>{
    const a=u*TAU+.168*Math.sin(s)
    const seam=.5+.038*Math.sin(v*10+s)
    const dist=Math.abs(u-seam)
    const pull=Math.min(...straps.map(k=>Math.abs(cinch(u,v)-k)))
    const fold=40*v+3*Math.sin(4*a+v*13)+4.64*Math.cos(3*a-seed)
    const crease=(.5+.5*Math.cos(fold))**2
    let r=.241-.026*Math.exp(-126*pull)-.015*Math.exp(-625*pull*pull)
      +.011*Math.sin(4*a+v*2.11)+.006*Math.cos(a*3-v*10)-.018*crease*(.56+.44*Math.cos(a+seed+11*v))
      +.01*Math.exp(-2401*dist*dist)+wrap
    if(v>.979)r*=1-.47*((v-.979)/.021)**2
    return [mix(base[0],top[0],v)+r*Math.sin(a),mix(base[1],top[1],v)+.004*Math.cos(fold),mix(base[2],top[2],v)+r*Math.cos(a)]
  }
  const b=batch.pads
  for(let k=0;k<=110;k++){
    const v=k/110
    for(let j=0;j<=44;j++){
      const u=j/44
      const dist=Math.min(...straps.map(t=>Math.abs(cinch(u,v)-t)))
      const tint=fabric.clone().multiplyScalar((.986+.041*Math.sin(u*57+v*22))*(1-.36*Math.exp(-34*dist))*(.72+.28*Math.min(1.,v*5)))
      const index=b.vertices.length/3
      b.vertex(cross(u,v),tint,u+.19,v)
      if(j&&k)b.index.push(index-46,index-45,index,index-46,index,index-1)
    }
  }
  const webbing=color(0x332e24)
  for(const v of straps){
    const strap=(u,t)=>cross(u,2*v-cinch(u,v)+t,.012)
    for(let j=0;j<60;j++){
      const a=j/60,b=(j+1)/60
      batch.trim.quad(strap(a,-.009),strap(b,-.009),strap(b,.009),strap(a,.009),webbing)
    }
  }
  for(const u of [.013,.492]){
    const seam=v=>cross(u+.019*Math.sin(10*v+s),v,.002)
    for(let j=0;j<58;j++)batch.trim.line(seam(j/58),seam((j+1)/58),.0056,color(0xa83906),.0056,5)
  }
}

function pole(batch,s,x,last){
  const a=heading(s)
  const sway=.042*Math.sin(2.2*s+.83)
  const foot=point(s,x,-.31),top=point(s,x+sway*8.56,8.56)
  batch.bark.line(foot,top,.129,color(0xe0e7ed).multiplyScalar(2.57),.092,13)
  batch.trim.box(point(s,x+sway*8.17,8.17),.99,.081,.118,a,grey)
  for(const h of [2.28,3.61,4.14,7.81,8.17]){
    const p=point(s,x+sway*h,h)
    batch.trim.line(p,point(s,x+sway*h,h+.037),.134-.004*h,iron,.134-.004*h,14)
    batch.trim.box(point(s,x-.094+sway*h,h-.151),.06,.221,.096,a,grey)
  }
  pad(batch,s,x,sway)
  for(const k of s>612?[-.315]:[-.315,.39]){
    const d=x+sway*8.17+k
    batch.trim.line(point(s,d,8.18),point(s,d,8.35),.042,iron)
    for(const h of [8.236,8.288,8.349])batch.trim.line(point(s,d,h),point(s,d,h+.03),.072,black,.055,11)
    if(last){
      const p=vec(point(last[0],last[1]+k,8.35)),q=vec(point(s,d,8.35))
      let prev=p.toArray()
      for(let j=1;j<=24;j++){
        const u=j/24,next=p.clone().lerp(q,u).toArray()
        next[1]-=4*u*(1-u)*((s>612?.744:.94)+k*.165)
        const gauge=s>612?.0148:.0104
        batch.trim.line(prev,next,gauge,black,gauge,6)
        prev=next
      }
    }
  }
  return [s,x+sway*8.17]
}
function board(scene,trim,s,side,label,w,h) {
  const map=canvasMap(384,300,(ctx,W,H)=>{
    ctx.fillStyle='#14181a';ctx.fillRect(0,0,W,H)
    ctx.fillStyle='#20242a';ctx.fillRect(8,8,W-16,H-16)
    ctx.fillStyle='#141819'
    if(label==='>'){
      ctx.fillStyle='#f4e64d';ctx.fillRect(0,0,W,H)
      ctx.beginPath();ctx.moveTo(50,0);ctx.lineTo(190,0);ctx.lineTo(340,150);ctx.lineTo(190,300);ctx.lineTo(50,300);ctx.lineTo(190,150);ctx.fillStyle='#141819';ctx.fill()
    }else{
      ctx.fillStyle='#dddcd2';ctx.font='900 218px Arial';ctx.textAlign='center';ctx.fillText(label,W/2,226,W*.858)
    }
    const rand=rng(s)
    for(let i=0;i<2200;i++){
      ctx.fillStyle=rand()<.53?'#fff3':'#39291340'
      ctx.fillRect(rand()*W,rand()*H,1+rand()*2,1+rand()*1.6)
    }
    for(const y of [24,H-24]){
      ctx.fillStyle='#333'
      ctx.beginPath();ctx.arc(W*.5,y,4,0,TAU);ctx.fill()
      ctx.fillStyle='#aaa'
      ctx.beginPath();ctx.arc(W*.5,y-1,2.6,0,TAU);ctx.fill()
    }
  })
  const m=new T.Mesh(new T.BoxGeometry(w,h,.026),new T.MeshLambertMaterial({map}))
  const a=heading(s)+side*.23,x=side*(width(s)+.83),y=s===BRAKE_BOARD?.748:1.43
  const [cx,cy,cz]=point(s,x,y)
  const behind=(d,v)=>[cx+d*Math.sin(a),cy+v,cz-d*Math.cos(a)]
  m.rotation.y=-a
  m.position.set(cx,cy,cz)
  const foot=ground(s,x)-.44
  trim.box(behind(.106,foot-y),.089,y-foot+h*.469,.084,a,grey)
  trim.box(behind(.021,-h*.501),w+.012,h+.008,.017,a,iron)
  for(const k of [-1,1])trim.box(behind(.049,h*.42*k-.032),w*.77,.064,.046,a,iron)
  m.receiveShadow=m.castShadow=true
  scene.add(m)
}

// Runoff marks begin at pavement height. Pass the height from each
// house's own sloping foundations so stains cross the courses of stone.
function weather(material,maps,key){
  const previous=material.onBeforeCompile
  material.customProgramCacheKey=()=>key+'-render'
  material.onBeforeCompile=shader=>{
    previous.call(material,shader)
    shader.uniforms.salt={value:maps.damage}
    shader.uniforms.film={value:maps.moss}
    shader.vertexShader='attribute float wallHeight; varying vec3 wallCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      wallCoord=vec3(position.x,wallHeight,position.z);
    `)
    shader.fragmentShader='uniform sampler2D salt,film; varying vec3 wallCoord;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 uvWall=vec2(wallCoord.x-wallCoord.z,wallCoord.y);
      float wet=texture2D(film,uvWall*vec2(.35,.529)).r;
      float chalk=texture2D(salt,uvWall*vec2(.444,.31),-.47).r;
      float fleck=texture2D(film,uvWall*vec2(1.41,1.243),-.37).r;
      float vertical=texture2D(salt,uvWall*vec2(.817,.12)).r;
      float drip=1.-smoothstep(.022,.071,vertical);
      float dirt=smoothstep(.021,.154,wet+.58*chalk);
      float seep=smoothstep(.103,.212,vertical+.61*wet+.15*fleck);
      float capillary=1.-smoothstep(.062,.658,wallCoord.y+1.18*wet+.674*fleck-.37*seep-.22*drip-.06*dirt);
      float paintChip=smoothstep(.021,.119,.185-chalk-.61*fleck+.025*drip);
      float flood=1.-smoothstep(.027,.083,wallCoord.y+.19*chalk);
      diffuseColor.rgb*=vec3(.931+.195*wet)-vec3(.372,.425,.504)*(drip+.49*seep)*paintChip;
      diffuseColor.rgb*=1.-vec3(.703,.758,.864)*capillary*(.264+.674*paintChip+.18*(1.-dirt))-.098*flood;
    `)
  }
}

// Farm roofs are visible across the bays, beyond the village. Set each
// foundation separately on the shelf between the field walls.
function farmstead(group,s,d,angle,barn=false){
  const {trim:batch,ashlar,roof}=group
  const hearth=rng(Math.floor(613*s))
  hearth()
  const x=d+Math.sign(d)*width(s)
  const [cx,cy,cz]=point(s,x,ground(s,x))
  const a=heading(s)+angle,c=Math.cos(a),k=Math.sin(a)
  const p=(u,h,v)=>[cx+u*c-v*k,cy+h,cz+v*c+u*k]
  const box=(u,h,v,w,height,l,tint,base)=>batch.box(p(u,h,v),w,height,l,a,tint,base)
  const w=barn?4.46:3.24,l=barn?8.67:6.93,h=barn?3.33:5.28
  const peak=h+(barn?1.67:2.45)
  const walls=color(s%3===0?0xf5eeda:s%3===1?0xccc6b8:0xe4e5df)
  const slate=color(barn?(s%2?0x634234:0x4e5650):0x3e444b)
  const masonry=barn?ashlar:batch
  const wall=barn?stone:walls
  masonry.box(p(0,-.42,0),2*w,h+.42,2*l,a,wall,wall.clone().multiplyScalar(.65))
  ashlar.box(p(0,-4.82,0),2*w+.091,5.04,2*l+.091,a,stone,grey)
  for(const i of [-1,1]){
    const v=i*l
    masonry.quad(p(-w,h,v),p(w,h,v),p(.01,peak,v),p(-.01,peak,v),barn?stone:walls,2*w,peak-h)
    roof.quad(p(0,peak,-l-.19),p(i*(w+.21),h-.109,-l-.19),
      p(i*(w+.21),h-.109,l+.19),p(0,peak,l+.19),slate.clone().multiplyScalar(5.37),1.77,l*.81)
    box(i*w,h-.17,0,.27,.135,2*l+.38,grey)
    batch.line(p(i*(w+.18),h-.097,v),p(i*(w+.18),h-.097,-v),.078,grey)
    batch.line(p(i*(w+.08),-1,v*.963),p(i*(w+.08),h-.118,v*.963),.063,grey)
    if(barn){
      box(-.76,-.47,v*1.003,4.18,3.54,.12,black)
      for(let j=-3;j<=3;j++)box(i*w,.17,j*2.36,.19,3.17,.208,grey)
      const paint=color(s%2?0x8b3826:0x4a6254)
      for(const k of [-1,1]){
        const x=-.76+k*1.09
        box(x,-.49,v*1.016,2.12,3.45,.089,paint,paint.clone().multiplyScalar(.37))
        for(const h of [.24,2.70])box(x,h,v*1.024,2.11,.128,.087,grey)
        batch.line(p(x+k,.31,v*1.024),p(x-k,2.76,v*1.024),.061,grey,.061,4)
      }
      for(let j=-16;j<=16;j++)batch.line(p(0,peak,j*.55),p(i*(w+.23),h-.09,j*.55),.034,slate,.034,4)
    }else{
      const doorPaint=color(s%3===1?0x82312b:0x234037)
      box(0,peak-.83,v*.887,1.09,2.03,.94,stone)
      box(0,peak+1.17,v*.887,1.26,.208,1.12,grey)
      box(0,h+.29,v,.69,.89,.124,grey)
      for(const u of [-.29,.29])batch.line(p(u,peak+1.37,v*.887),p(u,peak+1.922,v*.887),.166,color(0x814c35),.121,9)
      // The kitchen range at one end of a farmhouse burns all year.
      if(i<0&&hearth()<.6)emit(group.smoke,p(.29,peak+1.97,v*.887),44,1.15+.5*hearth(),hearth)
      for(const u of [-1.63,1.63])for(const y of [.73,3.29]){
        box(u,y,v,1.02,1.39,.12,black)
        box(u,y,v*1.012,.045,1.39,.043,white)
        box(u,y+.69,v*1.012,1.03,.061,.05,white)
        box(u,y-.096,v,1.17,.097,.37,stone)
        // The farm kitchen and a bedroom above it are lit by dusk.
        if(hearth()<.55){
          const d=v+i*.064,cloth=color(hearth()<.5?0xffb45e:0xf6d9b0).multiplyScalar(1.6+hearth())
          group.lamp.quad(p(u-.5,y,d),p(u+.5,y,d),p(u+.5,y+1.39,d),p(u-.5,y+1.39,d),cloth,1,.996,0,1)
        }
      }
      for(const u of [-4.86,-2.41,0,2.41,4.86])for(const y of [.73,3.29]){
        const door=!u&&y<1
        box(i*w,door?-.56:y,u,.165,door?2.79:1.39,1.068,door?doorPaint:grey)
        if(door){
          box(i*(w+.096),2.23,u,.164,.14,1.46,white)
          box(i*(w+.24),-.28,u,.65,.57,1.48,stone)
          box(i*(w+.11),1.02,u,.067,.14,.308,iron)
        }
        if(!door){
          box(i*w,y-.059,u,.347,.112,1.291,white)
          for(const j of [-1,0,1])box(i*(w+.103),y,u+j*.527,.062,1.39,j?.102:.038,stone)
          box(i*(w+.103),y+.676,u,.065,.063,1.094,white)
          if(hearth()<.42){
            const d=i*(w+.09),cloth=color(hearth()<.6?0xffb45e:0xf6d9b0).multiplyScalar(1.5+hearth())
            group.lamp.quad(p(d,y,u-.5),p(d,y,u+.5),p(d,y+1.39,u+.5),p(d,y+1.39,u-.5),cloth,1,.996,0,1)
          }
        }
      }
    }
  }
}

// The light and the keeper's cottage stand on the same headland.
// Its stepped gallery stays legible across the water on the climb.
function lighthouse(batch){
  const s=1618,x=-139
  const [cx,cy,cz]=point(s,x,ground(s,x))
  const red=color(0xa82d1b),glass=color(0x394555)
  const p=(y,r=0,a=0)=>[cx+Math.cos(a)*r,cy+y,cz+Math.sin(a)*r]
  const ring=(h,r,to,top,tint)=>batch.line(p(h),p(to),r,tint,top,32)
  ring(-2.7,4.88,1.6,4.5,grey)
  ring(1.6,4.55,2,4.37,stone)
  ring(2,4.27,12.5,3.4,white)
  ring(12.5,3.4,17,3.05,red)
  ring(17,3.05,21.4,2.7,white)
  ring(21.4,2.7,22.4,3.61,stone)
  ring(22.4,3.61,22.75,3.61,black)
  ring(22.75,2.28,23.9,2.19,red)
  ring(23.9,2.18,26.52,2.18,glass)
  ring(26.52,2.53,27.8,1.32,red)
  ring(27.8,1.33,28.16,.01,red)
  ring(28,.094,29.7,.06,black)
  for(let i=0;i<16;i++){
    const a=TAU*i/16
    batch.line(p(22.72,3.54,a),p(23.9,3.54,a),.048,black)
    batch.line(p(23.9,3.54,a),p(23.9,3.54,a+TAU/16),.064,black)
    batch.line(p(23.86,2.18,a),p(26.61,2.18,a),.078,stone)
  }
  for(const y of [4,8.2,13.9,18.4])for(const a of [0,Math.PI/2]){
    batch.box(p(y,4.42-.082*y,a),.46,1.49,.93,a,black)
    batch.box(p(y,4.42-.082*y,a),.73,.157,1.17,a,stone)
  }
}

function stockFence(at,side){
  const rand=rng(side+3464)
  const zinc=color(0x807c6f)
  const openings=gates(side)
  let next=0
  let previous,remaining=0,hinge
  // Older paddocks follow the old field edges. Repairs use shorter
  // runs of new posts and pull the strands taut between strainers.
  let spacing=2.624,drift=0
  for(let s=side>0?525:673;s<2310;s+=spacing+1.414*rand()+(side<0?1.29*smooth(984,1037,s)*smooth(1211,1146,s):0)){
    const gate=openings[next]?.[0]??Infinity
    const lo=gate-2.07,hi=gate+2.07
    if(hinge&&s<hi+2.19)s=hi
    else if(s>lo-1.42&&s<hi)s=lo
    const jamb=s===lo||s===hi
    const {bark,trim}=at(s)
    const corner=jamb||remaining--<=0
    if(corner){
      remaining=14+Math.floor(12*rand())
      if(s>998){
        remaining-=5
        spacing=1.81+1.41*rand()
        drift=.3+.76*rand()
      }
    }
    const verge=side<0?1.187+2.27*smooth(711,675,s):2.25
    const arc=drift*(.49+.878*Math.sin(s*.034)+.416*Math.cos(s*.127))
    const line=verge+.084*Math.sin(s*.23)+.088*(rand()-.5)+arc
    const setback=jamb?2.428:mix(side<0?line:Math.max(line,wallEdge(s,side)-width(s)+.88),
      2.428,smooth(14,3,Math.abs(s-gate)))
    const x=side*(width(s)+setback)
    const y=ground(s,x)
    const a=heading(s),si=Math.sin(a),co=Math.cos(a)
    const h=.871+.139*rand()+.051*Math.cos(s*.26)+(corner?.17:0)+.455*smooth(618,635,s)*smooth(655,646,s)
    const r=corner?.078:.035+.017*rand()
    const dx=(rand()-.52)*(corner?.017:.176),dt=(rand()-.5)*.11
    const top=(height,d=0)=>point(s+dt*height,x+d+dx*height,y+height)
    const timber=color(0xd2e9f2).multiplyScalar(2.34+1.167*rand())
    const base=timber.clone().multiplyScalar(.326)
    // Sawn posts weather to silver above the damp grass line. Shear
    // each upright first and then staple the wire to its seaward edge.
    const start=bark.vertices.length
    bark.box(top(-.224),2*r,h+.224,1.893*r,a+.426*(rand()-.5),timber,base)
    const bevel=.18*(rand()-.5),foot=point(s,x,y)[1]
    for(let k=start;k<bark.vertices.length;k+=3){
      if(bark.vertices[k+1]<foot)continue
      bark.vertices[k+1]+=bevel*(bark.vertices[k]-bark.vertices[start])
      bark.vertices[k]+=(dx*co+dt*si)*(h+.224)
      bark.vertices[k+2]+=(dx*si-dt*co)*(h+.224)
    }
    // Reflector plates face approaching traffic at the edge of the
    // exposed road. Leave the wire and the gate hinges unobstructed.
    if(corner&&side<0&&!jamb&&s>979){
      const plate=(dy,w,height,tint,d)=>{
        const at=top(h+dy)
        at[0]-=si*d
        at[2]+=co*d
        trim.box(at,w,height,.021,a,tint)
      }
      plate(-.395,.156,.377,white,.092)
      plate(-.312,.16,.206,black,.106)
      plate(-.26,.117,.101,color(0xc42515),.118)
    }
    if(corner)for(const i of (jamb?[s===lo?-1:1]:[-1,1])){
      const t=s+i*1.368,q=side*(width(t)+setback)
      bark.line(top(.834),point(t,q,ground(t,q)-.047),.057,timber,.068,6)
    }
    // A galvanised five-bar gate is braced back to the hinge post.
    if(s===lo)hinge=top
    if(s===hi){
      previous=null
      next++
      const A=hinge(.201),B=top(.201)
      const steel=color(side<0?0x64655f:0x994928)
      const atBar=(t,h)=>A.map((x,j)=>mix(x,B[j],t)+(j===1?h:0))
      for(const h of [0,.162,.393,.642,.908])trim.line(atBar(.027,h),atBar(.974,h),h===.908?.031:.019,steel)
      for(const t of [.027,.514,.974])trim.line(atBar(t,-.021),atBar(t,.936),.033,steel)
      trim.line(atBar(.027,.019),atBar(.974,.902),.021,steel)
      for(const h of [.083,.805])trim.line(atBar(0,h),atBar(.046,h),.04,zinc)
      hinge=null
    }
    const wire=[.211,.443,.681,.889].map((f,j)=>{
      const p=top(f*(corner?h-.17:h),side*r)
      if(previous){
        const a=previous[j],mid=a.map((x,k)=>(x+p[k])*.5)
        mid[1]-=.026+.063*rand()
        const r=(j===3?.00548:.00372)*(s>610&&s<664?1.61:1)
        trim.line(a,mid,r,zinc,r,3)
        trim.line(mid,p,r,zinc,r,3)
      }
      return p
    })
    previous=wire
  }
}

export function village(scene,maps,frontages) {
  const mats={}
  for(const n of ['stone','moss','bark','lime','slate']){
    mats[n]=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map:maps[n],normalMap:maps[n+'N']??null,roughness:.91})
  }
  mats.roof=mats.slate
  mats.pads=new T.MeshStandardMaterial({vertexColors:true,normalMap:maps.leatherN,normalScale:new T.Vector2(1.67,1.67),side:T.DoubleSide,roughness:.405})
  mats.paving=flags(maps)
  mats.window=glazing(maps)
  mats.lichen=masonry(maps)
  mats.lime.normalScale.set(2.8,2.8)
  mats.lime.onBeforeCompile=shader=>{
    shader.uniforms.mortar={value:maps.relief}
    shader.fragmentShader='uniform sampler2D mortar;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`
      vec2 uv=vMapUv+.135*texture2D(mortar,vMapUv*.243).rg;
      vec2 grainUV=mat2(.932,.362,-.362,.932)*uv*1.41;
      diffuseColor*=mix(texture2D(map,uv),texture2D(map,grainUV),.38);
      float relief=texture2D(mortar,uv*.698+.31).r;
      float fine=texture2D(mortar,grainUV*2.12).r;
      diffuseColor.rgb*=.661+.648*relief+.246*fine;`)
    .replace('#include <normal_fragment_maps>',`
      vec3 plaster=texture2D(normalMap,uv).xyz*2.-1.;
      normal=normalize(tbn*vec3(plaster.xy*normalScale,plaster.z));
    `)
  }
  // Thick limewash follows the shape of the stone underneath. The paint is
  // still rough where the outer coat has weathered through along the joints.
  mats.milk=mats.lime.clone()
  mats.milk.normalScale.set(1.84,1.84)
  mats.milk.onBeforeCompile=shader=>{
    shader.uniforms.raised={value:maps.relief}
    shader.uniforms.detail={value:maps.stoneN}
    shader.uniforms.wear={value:maps.moss}
    shader.fragmentShader='uniform sampler2D raised,detail,wear;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 uv=vMapUv+.067*texture2D(wear,vMapUv*.514).rg+.011*texture2D(wear,vMapUv*1.74).rg;
      uv+=.0062*sin(21.*vMapUv.yx+sin(31.*vMapUv));
      float bump=texture2D(raised,uv).r*.64+.36*texture2D(raised,uv*.81+vec2(.27,.61)).r;
      float a=texture2D(wear,vMapUv*.57).g;
      float chip=texture2D(wear,vMapUv*1.67).r;
      float flake=smoothstep(.018,.251,.467-bump-a*.574+chip*.801);
      diffuseColor.rgb*=mix(1.17+bump*.457+chip*.526,.08+chip*.82,flake);
    `)
    .replace('#include <normal_fragment_maps>',`
      vec3 rockN=texture2D(detail,uv).xyz*2.-1.;
      vec3 stoneN=texture2D(detail,uv*2.48).xyz*2.-1.;
      vec3 paintN=texture2D(normalMap,vNormalMapUv*1.66).xyz*2.-1.;
      normal=normalize(tbn*vec3(rockN.xy*1.13+stoneN.xy*.613+paintN.xy*1.81,1.));
    `)
  }
  for(const m of ['stone','lime','milk'])weather(mats[m],maps,m)
  mats.trim=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.589})
  mats.sign=signPaint()
  const smokeClock={value:0}
  mats.smoke=chimneySmoke(smokeClock)
  mats.lamp=lamplight()
  mats.pool=lanternPool()
  mats.fly=fireflies(smokeClock)
  mats.ashlar=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map:maps.stone,normalMap:maps.stoneN,roughness:.87})
  const sections=new Map()
  function at(s) {
    const k=Math.floor(s/64)
    if(!sections.has(k)){
      const part={}
      for(const key of ['pads','paving','window','stone','moss','milk','roof','lime','trim','bark','sign','ashlar','smoke','lamp','pool','fly'])part[key]=new Batch()
      part.roof.ridges=scene.userData.ridges
      sections.set(k,part)
    }
    return sections.get(k)
  }
  for(const side of [-1,1]){
    const rows=terraces(side)
    if(side<0){
      cottage(at(3),3.613,-3.531,15.208,1,stoneProfile(maps.relief.image))
      frontages.push([-4,11.217,-3.531])
    }
    if(side<0)pavement(at(3),-1,-4,11.339,3.531,true)
    for(const [start,end,d] of rows) {
      const terrace=start===31
      pavement(at(start),side,start,end,d+(terrace?0:.448))
      for(let s=start;s<end-6;){
        const l=Math.min(terrace?8.694:between(7.24,13.68),end-s)
        const x=side*(d+(terrace?0:1.01*random()**1.54)),floors=terrace||start===54?1:pick([1,2,2,1,2])
        cottage(at(s),s+l/2,x,l,floors)
        frontages.push([s,s+l,x])
        s+=l+(terrace?.16:between(.311,2.79))
      }
    }
    for(const [start,end,h] of boundaries(side))for(let s=start;s<end;s+=48)
      wall(scene,mats,side,s,Math.min(end,s+48),h)
    stockFence(at,side)
  }
  for(const [s,d,len] of [[-33.4,-6.32,10.5],[-21.66,-6.98,11.28]]){
    cottage(at(s),s,d,len,2)
    frontages.push([s-len/2,s+len/2,d])
  }
  church(at(96))
  kiosk(at(206))
  lanterns(at)
  lighthouse(at(1618).trim)
  for(const [s,d,a,barn] of [[1134,26,.69,true],[1199,11.4,-.21],[1221,13,.15,true],[1339,-14,.37],
    [1421,12.41,.028],[1443,12.32,.58,true],[1478,56,.38,true],[1581,-22,.19,true],[1597,-21,.186],
    [1630,-93,.12],[1619,-104,1.69,true],[1642,-108,.15,true],[1720,11.47,-.174],[1739,12.6,-.281,true],
    [1899,16.1,.3],[1919,18.4,.56,true],
    [2058,-97,-.28],[2044,-93,1.31,true],[2362,-208,.91],[2351,-193,-.66,true],[2446,-150,-.23]]){
    farmstead(at(s),s,d,a,barn)
  }
  // A whitewashed pier caps the return into the first driveway.
  const pier=at(4).milk
  const [x,y,z]=point(3.702,width(4)+.497,-.297)
  const from=pier.vertices.length
  pier.box([x,y,z],.741,1.11,1.06,heading(4),white.clone().multiplyScalar(1.68),white)
  pier.box([x,y+1.097,z],.813,.112,1.148,heading(4),stone,grey)
  for(let j=from;j<pier.vertices.length;j+=3)pier.heights.push(pier.vertices[j+1]-y-.24)
  // A weathered five-bar field gate, with a short return up the bank.
  const wood=color(0x928876), post=color(0xb2a18a)
  const farm=at(294)
  const gate=(s,h,d=3.34)=>point(s,width(s)+d,ground(s,width(s)+d)+h)
  for(const s of [291.69,294.95]){
    farm.bark.box(gate(s,-.18),.172,1.573,.165,heading(s),post)
    let prev=3.34
    for(let j=1;j<=5;j++){
      const d=3.34+j*2.173
      farm.bark.box(gate(s,-.17,d),.109,1.425,.104,heading(s)+.126*Math.sin(s+j),wood)
      for(let k=0;k<4;k++){
        const h=.24+k*.279
        farm.trim.line(gate(s,h,prev),gate(s,h,d),.006,grey,.006,4)
      }
      prev=d
    }
    for(const h of [.218,1.118]){
      farm.trim.line(gate(s,h),gate(s+(s<294?.471:-.471),h),.032,grey)
    }
  }
  for(let i=0;i<5;i++)farm.trim.box(gate(293.32,.187+.226*i),.042,.079,3.014,heading(293),wood)
  for(const s of [291.912,294.728]){
    farm.trim.box(gate(s,.127,3.287),.067,1.142,.117,heading(s),wood)
    farm.trim.line(gate(s,1.127,3.296),gate(293.32,.195,3.296),.053,wood,.053,4)
  }
  let last
  // Leave room for the feet of the crowd rails and gaps in the stonework.
  for(const s of poles)last=pole(at(s),s,width(s)+poleOffset(s),last)
  // Power for the farms follows the inland verge between the wall runs.
  last=null
  for(const s of farmPoles)
    last=pole(at(s),s,wallEdge(s,1)+.62,last)
  // Service drops to the cottages. Seat the sleeves back from the kerb.
  for(const [s,crossing] of serviceDrops){
    const top=width(crossing)+.54+.042*Math.sin(2.2*crossing+.83)*8.17
    pole(at(s),s,-width(s)-.566,[crossing,top])
  }
  // Fireflies gather over the long grass beyond the village, a dozen
  // or so to a patch, on both sides of the road and short of the cliff.
  const swarm=rng(9241)
  for(let i=0;i<46;i++){
    const s=500+1340*swarm(),side=swarm()<.5?-1:1
    const edge=wallEdge(s,side),room=side<0?Math.min(16,coast(s)-edge+width(s)-3):16
    if(room<3)continue
    for(let j=0;j<12+12*swarm();j++){
      const sj=s+14*(swarm()-.5),x=side*(edge+1.2+room*swarm()**1.5)
      emit(at(sj).fly,point(sj,x,ground(sj,x)+.35+1.7*swarm()),1,.6+.4*swarm(),swarm)
    }
  }
  const observe=spectators(scene,at)
  const wind=raceDay(scene,at)
  // Short timber uprights protect the exposed ends of the stone walls.
  for(const end of [-6.5,12.48,97,263,320,391,472]){
    const s=end-.204,x=-wallEdge(end,-1)-.183
    const h=end===472?1.632:1.274+.063*Math.sin(end)
    at(s).bark.line(point(s,x,-.28),point(s,x,h+.013),.111,color(0xb6a28b),.11,12)
    pad(at(s),s,x,0,h)
  }
  for(const [s,label] of coastBoards)board(scene,at(s).trim,s,-1,label,label==='>'?.904:1.44,label==='>'?.798:1)
  for(const s of boards){
    // With the two bikes nose to tail a single left-hand board can be
    // invisible until the last instant. Pair the distance markers.
    for(const side of s<TURN_IN?[-1,1]:[-1]){
      board(scene,at(s).trim,s,side,s<TURN_IN?String(BRAKE_BOARD+100-s):'>',s<TURN_IN?1.44:.904,s<TURN_IN?1:.798)
    }
  }
  for(const side of [-1,1]){
    const x=(width(FINISH)+.83)*side
    pad(at(FINISH),FINISH,x)
    at(FINISH).trim.box(point(FINISH,x,-.14),.14,5.4,.14,heading(FINISH),grey)
    for(let i=0;i<5;i++)for(let j=0;j<15;j++){
      at(FINISH).trim.box(point(FINISH,x+.18*(i-2),2.43+.18*j),.181,.181,.085,heading(FINISH),(j+i)%2?black:white)
    }
  }
  for(const group of sections.values())for(const [key,b] of Object.entries(group)){
    const veiled=['window','smoke','lamp','pool','fly'].includes(key)
    const part=b.add(scene,mats[key],!veiled,!veiled||key==='window'||key==='lamp')
    if(part&&veiled)part.layers.set(4)
    if(key==='smoke')drift(part,26)
    if(key==='fly')drift(part,3)
    if(part&&b.heights)part.geometry.setAttribute('wallHeight',new T.Float32BufferAttribute(b.heights,1))
  }
  return race=>{observe(race);wind(race.time);smokeClock.value=race.time}
}
