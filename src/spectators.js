import * as T from 'three'
import {Batch,color,TAU} from './geometry.js'
import {rng,width,point,heading,mix,clamp,smooth,crowds} from './track.js'
import {ground} from './landscape.js'

// Sections of freestanding barriers with projecting feet and rounded corners.
function barrier(batch,start,side,n,paved){
  const steel=color(0x8b8e90),shoe=color(0x585e5c)
  const groundY=(s,x)=>paved?.091:ground(s,x)
  const pos=(s,h=0)=>{
    const x=side*(width(s)+.354)
    return point(s,x,groundY(s,x)+h)
  }
  for(let i=0;i<n;i++){
    const a=start+2.33*i,b=a+2.31
    for(const j of [-1,1]){
      const s=j<0?a:b
      batch.box(pos(s),.51,.057,.112,heading(s),shoe)
      batch.line(pos(s),pos(s,1.064),.02,steel,.02,10)
      for(let k=0;k<5;k++){
        const bend=t=>pos(s-j*.089*(1-Math.cos(t*Math.PI*.1)),1.064+.089*Math.sin(t*Math.PI*.1))
        batch.line(bend(k),bend(k+1),.02,steel,.02,9)
      }
    }
    batch.line(pos(a+.089,1.153),pos(b-.089,1.153),.02,steel,.02,10)
    batch.line(pos(a,.185),pos(b,.185),.019,steel)
    for(let j=1;j<17;j++){
      const s=a+(b-a)*j/17
      batch.line(pos(s,.185),pos(s,1.14),.0084,steel,.0084,5)
    }
  }
  // On a bank the rigid steel chord stands slightly off the verge.
  // The fingers follow the horizontal tube and avoid the rounded returns.
  return s=>{
    const a=start+2.33*clamp(Math.floor((s-start)/2.33),0,n-1)+.089
    const length=2.31-.178,t=clamp((s-a)/length,.022,.978)
    const l=pos(a,1.153),r=pos(a+length,1.153)
    return l.map((v,i)=>mix(v,r[i],t))
  }
}

// One axis per observer in the static geometry. Weight the turn through
// hips, shoulders and neck, with the feet fixed to the verge.
function turn(material,rider){
  material.onBeforeCompile=shader=>{
    shader.uniforms.riderPosition=rider
    shader.vertexShader=`uniform float riderPosition;
      attribute vec4 joint;
      attribute vec2 sight;
      mat2 swivel(){
        float gap=riderPosition-joint.z;
        // Each person tracks a point on the road with a small reaction delay.
        float azimuth=atan(sight.y,-gap);
        float angle=clamp(azimuth-sight.x,-1.03,1.29)*joint.w;
        return mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
      }
      `+shader.vertexShader
    .replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      objectNormal.xz=swivel()*objectNormal.xz;
    `)
    .replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.xz=swivel()*(transformed.xz-joint.xy)+joint.xy;
    `)
  }
  return material
}

function group(scene,batch,cloth,depth,{s:start,side,n,area,rails}){
  const random=rng(2349+start*83)
  const pick=a=>a[Math.floor(random()*a.length)]
  const rand=(a,b)=>mix(a,b,random())
  const bodies=new Batch(),joints=[],sight=[]
  const extra=rng(218454+start*1933)
  const paved=area==='paving'
  const grip=rails&&barrier(batch.trim,rails.start,side,rails.count,paved)
  const ink=color(0x151415),white=color(0xf5f3ea),steel=color(0x9a9a95)
  // People arrive in pairs and small groups, leaving gaps by the wall.
  // Back-row observers stand between shoulders to see the approaching bikes.
  const layout=rng(72261+37*start)
  let gap=2+Math.floor(layout()*3),lastCamera=-10,behind=false
  for(let j=0;j<n;j++){
    if(j===gap&&j<n-1){
      gap+=3+Math.floor(layout()*3)
      behind=false
      continue
    }
    const begin=bodies.vertices.length/3
    const pair=Math.sin(j*2.11+start)
    const back=area!=='bank'&&!paved&&!behind&&layout()<.479
    behind=back
    const step=area==='bank'?2.16:area==='fence'?1.065:rails?.679:.837
    const shift=back?(j&&j!==gap-1?-.312:.294):0
    const s=start+step*j+shift+(rails?.045:.121)*pair+rand(-.043,.046)
    const verge=area==='bank'?rand(2.83,3.55):area==='fence'?(back?rand(4.61,5.12):rand(3.17,3.69)):
      (rails?rand(.834,paved?1.056:1.176):rand(1.131,1.549))+(back?.927+layout()*.491:0)
    const height=rand(1.566,1.947),scale=height/1.8
    let stanceYaw=rand(.238,1.64)
    const w=rand(.886,1.187),slim=random()<.368
    let slack=rand(-.054,.151)+(!back&&rails?.094*extra():0)
    const pose=rand(-.139,.136)
    const top=color(pick([0x1d2e45,0xc6c9bb,0xb1362b,0x42454a,0x244078,0x484b51,0x161b23,0x40686a,0x76666c,0x932627,0x343c44]))
    if(rails&&pair>.694)top.set(j%2?0xa5292d:0xb3b3ab)
    if(area==='bank')top.set(j?0x929a9d:0x19222e)
    top.multiplyScalar(.61+.213*Math.abs(pair))
    const tee=color(pick([0xede8d3,0x3a3b41,0xc6342a,0x323640,0x8f9baa]))
    const marshal=j===0&&[18.698,86,285,477,548,642,995,1105,1214,1568,1851].includes(start)
    const jacket=random()<.48||marshal
    if(marshal){
      top.set(0xff5b0f).multiplyScalar(1.19)
      tee.set(0xe4ebe1)
      stanceYaw=.443
    }
    const skin=color(pick([0xc58366,0xa57351,0xdea77d,0xe5b89a,0xba8266,0xce936a,0xe0ac8a])).multiplyScalar(.634)
    const hair=color(pick([0x241812,0x1c1c1d,0x876345,0x34201a,0xb28252,0x564842,0xa69a8b]))
    const denim=color(pick([0x171b23,0x496179,0x213648,0x4a453e,0x58595c,0x202432]))
    const shoes=pick([ink,white,denim])
    const hat=area==='bank'?(j?ink:white):random()<.369?pick([ink,white,top,tee]):null
    const shades=random()<.297
    const filming=random()<.461&&s-lastCamera>2.14&&!marshal
    if(filming)lastCamera=s
    const camera=filming&&extra()<.27
    const phone=filming&&!camera
    const leadHand=extra()<.5?1:-1
    const gesture=extra()
    const cheer=!filming&&!marshal&&gesture<(start>1800?.255:.113)
    const shade=!filming&&gesture>.892
    const pocket=!filming&&gesture>.521&&!shade
    const rest=rails&&!back&&!filming&&!marshal&&gesture>.164&&gesture<.77
    if(rest){
      stanceYaw=1.487+.163*pair
      slack=.247+.067*pair
    }else if(!back&&!rails&&area!=='bank'){
      slack+=.094+.066*pair
    }
    const yaw=heading(s)+side*stanceYaw
    const c=Math.cos(yaw),a=Math.sin(yaw)
    const x=side*(width(s)+(rest?.354+.57*scale:verge))
    const base=paved?.085:ground(s,x)-(area==='bank'?.102:.023)
    const [cx,cy,cz]=point(s,x,base)
    const stance=extra()*.16-.08
    const heel=.08+extra()*.08
    const light=(c,k)=>c.clone().multiplyScalar(k)
    const p=(u,y,d=0)=>{
      u+=stance*smooth(.22,.934,y)
      return [cx+(c*u-a*d)*scale,cy+y*scale,cz+(a*u+c*d)*scale]
    }
    const line=(l,r,t,mat,q=t,k=7)=>bodies.line(p(...l),p(...r),t*scale,mat,q*scale,k)
    const box=(pt,l,h,d,mat)=>bodies.box(p(...pt),l*scale,h*scale,d*scale,yaw,mat)
    // Contours [height, depth, half width, half depth, light, lateral].
    const shape=(rows,mat,count=12,tailor=false)=>{
      let prev
      for(const [y,z,half,fat,shade=1,l=0] of rows){
        const ring=bodies.vertices.length/3
        for(let u=0;u<count;u++){
          const b=u*TAU/count,dx=Math.sin(b),dz=Math.cos(b)
          const wrinkle=tailor?.056*Math.sin(6*b+6*y+s)+.046*Math.cos(4*b-14*y)+.028*Math.sin(3*b+y*27+pose*7):0
          const sideShade=tailor&&y<1.54?1-.338*dx*dx*smooth(.24,.93,y):1
          const col=light(mat,Math.max(.125,shade+wrinkle*2.93)*sideShade)
          bodies.vertex(p(l+dx*half*(1+wrinkle),y,z+dz*fat*(1+wrinkle)),col,u/count,y)
          if(prev!==undefined){
            const i=(u+1)%count
            bodies.index.push(prev+u,prev+i,ring+i,prev+u,ring+i,ring+u)
          }
        }
        prev=ring
      }
    }
    const oval=(u,y,z,dx,dy,dz,mat,n=9)=>shape([[-1,.03],[-.73,.713],[0,1],[.73,.713],[1,.03]].map(([a,r])=>[y+dy*a,z,r*dx,r*dz,.901+.19*a,u]),mat,n)
    const chest=slim?.181:.211
    for(const i of [-1,1]){
      const stride=rand(-.066,.045)+i*leadHand*heel,ankle=i*rand(.098,.211),knee=i*rand(.063,.14)
      const cuff=i*.091
      box([ankle,.002,stride+.045],.113,.019,.238,light(shoes,.4))
      oval(ankle,.048,stride+.052,.055,.045,.13,shoes)
      shape([[.066,stride,.068,.079,.43,ankle],[.113,stride,.075,.088,.69,ankle],
        [.131,stride,.068,.081,.53,ankle],[.204,stride*.8,.067,.078,.82,ankle],
        [.34,stride*.48,.071,.081,.96,knee],[.46,.061,.073,.077,.79,knee],
        [.489,.069,.084,.09,.87,knee],[.524,.069,.078,.088,.93,knee],
        [.759,0,.098,.108,.79,cuff],[.909,0,.103,.13,.64,cuff],[1,0,.088,.114,.4,cuff]],denim,9,true)
    }
    const bulk=chest*w
    shape([[.839,0,bulk*.71,.128,.41],[.874,0,bulk*.95,.144,.67],[.938,slack*.12,bulk*.98,.15,.91],
      [.961,slack*.19,bulk*.944,.134,.778],[1.024,slack*.43,bulk*.93,.152,.94],
      [1.067,slack*.53,bulk*.967,.148,.76,pose*.296],[1.111,slack*.566,bulk*.909,.146,.66,pose*.41],
      [1.149,slack*.62,bulk*(slim?.767:.911),.151,.92,pose*.5],
      [1.181,slack*.72,bulk*(slim?.746:.859),.144,.682,pose*.597],
      [1.305,slack*.85,bulk*.946,.152,.94,pose],
      [1.381,slack,bulk,.143,1.02,pose],[1.475,slack,bulk,.106,.776,pose],
      [1.514,slack,bulk*.763,.096,.726,pose],[1.542,slack,.077,.084,.324,pose]],top,16,true)
    if(marshal){
      // Reflective tape follows the same creases as the over-jacket.
      shape([[.962,slack*.19,bulk*.967,.143],[1.018,slack*.41,bulk*.958,.159]],tee,16,true)
      shape([[1.12,slack*.58,bulk*.952,.158,1,pose*.43],
        [1.172,slack*.697,bulk*(slim?.792:.899),.154,1,pose*.574]],tee,16,true)
      box([pose-.095,1.318,slack+.139],.064,.095,.041,ink)
      line([pose-.11,1.411,slack+.139],[pose-.11,1.511,slack+.116],.007,ink)
    }
    if(jacket){
      for(const i of [-1,1]){
        line([pose+i*.064,1.51,slack+.076],[pose+i*.004,1.344,slack+.156],.011,light(top,.62))
        line([pose+i*.004,1.344,slack+.149],[i*.004,.891,.143],.005,light(top,.58))
      }
      box([pose,1.333,slack+.157],.01,.024,.009,steel)
      box([pose-.091,1.357,slack+.137],.057,.022,.014,tee)
    }else if(random()<.57) {
      for(let k=0;k<4;k++)box([pose,1.312-k*.026,slack+.154],.146-.017*k,.013,.007,tee)
    }

    const fold=!filming&&random()<.42&&!(cheer||shade)
    const aim=rand(1.375,back?1.856:1.705)
    const style=rng(Math.round(s*23612))
    const beard=!slim&&style()<.521
    const hoodie=jacket&&style()<.564&&!marshal
    if(hoodie){
      oval(pose,1.489,slack-.073,.158,.099,.129,light(top,.8),14)
      for(const i of [-1,1]){
        line([pose+i*.113,1.503,slack+.022],[pose+i*.038,1.487,slack+.092],.039,top,.026)
        line([pose+i*.043,1.503,slack+.094],[pose+i*.024,1.324+i*.023,slack+.153],.004,tee)
      }
    }else{
      shape([[1.506,slack+.006,.116,.097,.78,pose],[1.537,slack+.014,.095,.09,.49,pose],
        [1.546,slack+.015,.093,.09,.72,pose],[1.55,slack+.019,.069,.072,.58,pose]],top,17)
    }
    const armStart=bodies.vertices.length/3
    const ease=style()*.105-.012
    const hip=!fold&&!pocket&&!filming&&style()<.63
    const stripe=style()<(jacket?.47:.318)||marshal
    for(const i of [-1,1]){
      const shoulder=[pose+i*bulk*.86,1.418,slack]
      const elbow=[pose+i*(bulk+rand(.012,.082)),filming?1.238:1.129,slack+(filming?.195:fold?.076:rand(.006,.062))]
      let hand=phone?[pose+i*.074,aim-.019,slack+.363]:camera?[pose+i*.072,1.649,slack+.249]:
        fold?[pose-i*.111,1.168+i*.044,slack+.184]:[pose+i*(bulk+.012),.821,slack+.102]
      if(rest){
        // The hand grips the rail while the head turns. Solve in
        // shoulder axes so each spectator keeps both feet on grade.
        const u=pose+i*(bulk+.048)+stance
        const rail=s-side*u*scale
        const [tx,ty,tz]=grip(rail)
        hand=[((tx-cx)*c+(tz-cz)*a)/scale-stance,(ty-cy+.019)/scale,((tz-cz)*c-(tx-cx)*a)/scale-.009]
        elbow[0]=hand[0]+.061*i
        elbow[1]=hand[1]-.043
        elbow[2]=hand[2]-.239
      }else if(i===leadHand&&(cheer||shade)){
        elbow[0]=pose+i*(cheer?.342:.268)
        elbow[1]=cheer?1.663:1.488
        elbow[2]=slack+.238
        hand=[pose+i*(cheer?.255+.24*style():.087),cheer?1.913:1.724,slack+(cheer?.334+ease:.217)]
      }else if(!fold&&pocket&&(i===leadHand||gesture>.756)){
        elbow[2]=slack-.086
        hand=[pose+i*.152,.897,slack+.112]
      }else if(filming)elbow[1]+=.827*((camera?1.641:aim)-1.563)
      else if(!fold){
        if(hip&&i===-leadHand){
          elbow[0]+=i*.102
          elbow[2]=slack-.112
          hand=[pose+i*(bulk-.021),1.013,slack+.071]
        }else{
          elbow[2]-=ease
          hand[0]-=.048*i
          hand[2]+=ease+.044
          hand[1]+=.071+style()*.084
        }
      }
      const sleeve=shoulder.map((v,k)=>mix(v,elbow[k],.61))
      const wrist=elbow.map((v,k)=>mix(v,hand[k],.846))
      oval(...shoulder,.085,.081,.081,top,10)
      line(shoulder,sleeve,.087,top,.076,10)
      const blend=(l,r,t)=>l.map((v,k)=>mix(v,r[k],t))
      if(stripe){
        line(blend(shoulder,sleeve,.46),blend(shoulder,sleeve,.677),.085,tee,.083,11)
        line(blend(shoulder,sleeve,.732),blend(shoulder,sleeve,.786),.0835,tee,.083,11)
      }
      line(blend(shoulder,sleeve,.86),sleeve,.083,light(top,.69),.079,12)
      line(sleeve,blend(sleeve,elbow,.16),.079,light(top,.63),jacket?.073:.052,12)
      if(jacket){
        line(blend(elbow,wrist,.39),blend(elbow,wrist,.81),.069,top,.061,11)
        line(blend(elbow,wrist,.81),wrist,.06,light(top,.67),.046,11)
        line(blend(sleeve,elbow,.74),elbow,.073,light(top,.77),.076,11)
      }
      line(sleeve,elbow,jacket?.076:.053,jacket?top:skin,jacket?.07:.052,10)
      oval(...elbow,.057,.062,.057,jacket?top:skin)
      line(elbow,wrist,jacket?.063:.052,jacket?top:skin,jacket?.049:.034,10)
      line(wrist,hand,.033,skin,.037)
      if(rest){
        const [u,y,d]=hand
        oval(u,y,d,.046,.024,.043,skin)
        for(let k=-1.5;k<2;k++){
          const x=u+k*.0195
          line([x,y+.006,d+.021],[x,y-.003,d+.048],.012,skin,.011)
          line([x,y-.003,d+.048],[x,y-.053+.006*Math.abs(k),d+.035],.011,light(skin,.81),.009)
        }
      }else oval(...hand,.038,.06,.029,skin)
      if(cheer&&i===leadHand)for(let k=0;k<4;k++){
        const [u,y,d]=hand
        line([u+(k-1.5)*.015,y+.022,d],[u+(k-1.5)*.026,y+.14-.01*Math.abs(k-1.5),d+.024],.011,skin,.008)
      }
      if(phone)for(let k=0;k<4;k++){
        line([hand[0],aim+.017-k*.016,hand[2]+.021],[hand[0]-i*.034,aim+.015-k*.016,hand[2]+.027],.008,skin)
      }
    }
    if(phone){
      box([pose,aim-.044,slack+.373],.164,.088,.015,ink)
      box([pose+.046,aim+.004,slack+.382],.035,.033,.009,light(ink,2))
      line([pose+.052,aim+.019,slack+.385],[pose+.052,aim+.019,slack+.39],.009,ink)
    }
    if(camera){
      box([pose,1.606,slack+.184],.148,.11,.077,ink)
      line([pose,1.661,slack+.227],[pose,1.661,slack+.435],.052,light(ink,1.4),.062,16)
      line([pose,1.661,slack+.393],[pose,1.661,slack+.403],.063,light(tee,1.19),.063,16)
      line([pose,1.661,slack+.43],[pose,1.661,slack+.437],.046,color(0x293955),.046,16)
    }
    const neckStart=bodies.vertices.length/3
    const z=slack+.049
    line([pose,1.485,slack],[pose,1.638,z],.071,light(skin,.72),.065,11)
    if(marshal)for(const i of [-1,1]){
      oval(pose+i*.104,1.654,z,.027,.062,.046,ink)
      line([pose+i*.11,1.684,z],[pose+i*.066,1.802,z],.014,ink)
    }
    const stubble=beard?skin.clone().lerp(hair,.889):light(skin,slim?.862:.636)
    const jaw=slim?.064:.075,chin=slim?.043:.049
    shape([[1.552,z+.053,.016,.022,.36,pose],[1.569,z+.048,chin,.062,.73,pose],
      [1.597,z+.015,jaw,.095,.604,pose],[1.616,z+.009,jaw,.101,.855,pose]],stubble,18)
    shape([[1.604,z+.011,jaw*.993,.097,.443,pose],[1.631,z+.006,.079,.103,.736,pose],
      [1.651,z,.088,.108,.937,pose],[1.668,z-.004,.085,.094,.179,pose],
      [1.687,z-.003,.088,.113,hat?.421:1.01,pose],[1.717,z-.006,.09,.106,hat?.264:.768,pose],
      [1.755,z-.016,.079,.095,1,pose],[1.793,z-.02,.016,.027,.88,pose]],skin,20)
    line([pose,1.683,z+.099],[pose,1.639,z+.126],.0085,skin,.013)
    oval(pose,1.639,z+.117,.018,.009,.014,skin)
    line([pose-.023,1.614,z+.112],[pose+.023,1.614,z+.112],.0051,color(0x582d25))
    for(const i of [-1,1]){
      oval(pose+i*.087,1.645,z-.005,.014,.032,.018,light(skin,.93))
      oval(pose+i*.034,1.668,z+.094,.021,.011,.009,light(skin,.211))
      oval(pose+i*.034,1.668,z+.101,.014,.004,.003,light(white,.219))
      oval(pose+i*.032,1.668,z+.105,.006,.006,.002,ink)
      line([pose+i*.013,1.684,z+.11],[pose+i*.058,1.681,z+.083],.0075,light(hair,.55),.005)
      if(beard){
        line([pose,1.626,z+.109],[pose+i*.028,1.614,z+.104],.005,hair,.006)
        line([pose+i*.073,1.645,z+.018],[pose+i*.066,1.607,z+.031],.014,stubble,.021)
      }
      if(shades){
        oval(pose+i*.04,1.671,z+.099,.036,.022,.016,ink,12)
        line([pose+i*.033,1.683,z+.115],[pose+i*.064,1.684,z+.103],.0029,steel)
        line([pose+i*.07,1.677,z+.097],[pose+i*.096,1.672,z+.004],.005,ink)
      }
    }
    if(shades)line([pose-.016,1.67,z+.111],[pose+.016,1.67,z+.111],.005,ink)
    if(!hat&&slim){
      oval(pose,1.626,z-.084,.104,.179,.073,hair,12)
      for(const i of [-1,1])oval(pose+i*.086,1.63,z-.031,.036,.129,.076,hair)
    }
    const puff=hat?1:rand(.76,1.28)
    shape([[1.677,z-.066,.089,.062,.63,pose],[1.72,z-.016,.096,.117,.83,pose],
      [1.73+.041*puff,z-.023,.096,.113,1,pose],[1.757+.044*puff,z-.012,.057,.071,.98,pose],
      [1.768+.046*puff,z-.018,.004,.003,.876,pose]],hat||hair,14,!hat)
    if(hat){
      oval(pose,1.716,z+.126,.092,.009,.071,hat,14)
      box([pose,1.738,z+.097],.041,.017,.005,white)
    }
    const follow=rand(.752,1.019),lead=s+(filming?rand(-2.11,3.4):rand(-1.078,6.242))
    const pivot=p(pose,1.451,slack)
    const aimBias=(style()-.48)*(filming?.125:.34)
    // Keep the eye behind the lens, or tip the head down to see over
    // the wall. Spectators at the back lean past the person in front.
    const pitch=camera?.041:phone?.53*(1.669-aim):style()*.254-.033
    const tilt=camera?0:(style()-.5)*(back?.502:.266)
    const neck=new T.Vector3(...p(pose,1.545,z-.021))
    const headTurn=new T.Euler(c*pitch-a*tilt,0,a*pitch+c*tilt)
    const head=new T.Vector3()
    for(let k=begin;k<bodies.vertices.length/3;k++){
      if(k>=neckStart){
        head.fromArray(bodies.vertices,k*3).sub(neck).applyEuler(headTurn).add(neck)
        head.toArray(bodies.vertices,k*3)
      }
      const h=(bodies.vertices[3*k+1]-cy)/scale
      const shoulders=rest?0:camera?1:phone?.836:.29
      const weight=k>=armStart&&k<neckStart?shoulders:
        shoulders*smooth(.63,1.42,h)+(1-shoulders)*smooth(1.512,1.622,h)
      joints.push(pivot[0],pivot[2],lead,side*weight*follow)
      sight.push(stanceYaw+aimBias,Math.abs(x))
    }
  }
  const observers=bodies.add(scene,cloth)
  observers.geometry.setAttribute('joint',new T.Float32BufferAttribute(joints,4))
  observers.geometry.setAttribute('sight',new T.Float32BufferAttribute(sight,2))
  observers.customDepthMaterial=depth
}

export function spectators(scene,at){
  const rider={value:0}
  const cloth=turn(new T.MeshStandardMaterial({vertexColors:true,roughness:.723,side:T.DoubleSide}),rider)
  const depth=turn(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),rider)
  for(const crowd of crowds)group(scene,at(crowd.s),cloth,depth,crowd)
  return race=>rider.value=race.player.s
}

