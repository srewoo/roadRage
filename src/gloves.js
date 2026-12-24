import * as T from 'three'
import {TAU,canvasMap,grid} from './geometry.js'
import {rng,smooth} from './track.js'
import {mesh,finish,group,loft,tube,bar,ball,weld} from './model.js'

function hideMap(blue){
  const rnd=rng(141)
  const paint=canvasMap(1024,1536,(c,w,h)=>{
    const piece=(p,fill,thin=false)=>{
      const edge=new Path2D(p)
      c.fillStyle=fill;c.fill(edge)
      c.lineWidth=thin?8:17;c.strokeStyle='#070709';c.stroke(edge)
      c.lineWidth=thin?4:11;c.strokeStyle='#42454c';c.stroke(edge)
      c.lineWidth=thin?2:7;c.strokeStyle='#19191c';c.stroke(edge)
      c.setLineDash([9,7]);c.lineWidth=thin?1.4:2.1;c.strokeStyle='#aaa5a0';c.stroke(edge)
      c.setLineDash([])
    }
    const azure=blue?'#074ee8':'#212025'
    c.fillStyle='#16171a';c.fillRect(0,0,w,h)
    piece('M68 0H952L865 551L86 568Z',azure)
    if(blue){
      piece('M317 0L298 261L349 424L30 545V0Z','#1d1f24')
      piece('M659 0L703 316L674 388L964 498V0Z','#15161b')
    }
    piece('M161 434L870 419L995 829L68 851Z','#101115')
    piece('M280 498L772 460L796 581L277 608Z','#212328')
    piece('M98 700L830 631L946 783L109 857Z','#222329')
    piece('M110 741L760 668L816 766L147 801Z','#16171a',true)
    piece('M183 875L303 889L376 1179L321 1377L134 1285Z','#2a2b2e')
    piece('M727 890L825 813L865 1327L711 1250L670 1141Z','#232427')
    piece('M319 863L464 801Q514 863 691 789L674 1225L499 1349L316 1229Z','#222327')
    if(blue){
      for(let row=0;row<15;row++)for(let j=0;j<21;j++){
        const x=308+(j+(row%2)*.5)*19,y=817+row*16
        c.fillStyle='#c9c7c3';c.beginPath();c.arc(x,y+2,5,0,TAU);c.fill()
        c.fillStyle='#060608';c.beginPath();c.arc(x,y,5,0,TAU);c.fill()
      }
      piece('M409 654Q474 664 557 709Q557 832 717 938Q471 957 401 849Z','#dad8d5')
    }else piece('M457 835L532 774Q567 821 629 747L629 812Q591 933 538 1124L445 1112Q513 999 457 835Z','#f4f5f2')
    piece(blue?'M271 877Q551 954 742 886L740 966Q530 1079 267 957Z':'M170 993Q545 1109 839 959L832 1047Q524 1217 162 1061Z',azure)
    piece('M152 1120Q525 1297 815 1076L853 1393H147Z','#121318')
    piece('M307 474L601 480L577 553L335 563Z','#1b1b22',true)
    c.fillStyle='#cdc3ab';c.font='italic 1000 44px Arial';c.fillText('APEX',365,535)
    c.strokeStyle='#acaca9';c.lineWidth=3
    c.beginPath();c.ellipse(765,930,44,65,.13,0,TAU);c.stroke()
    c.fillStyle='#ddd9d0'
    c.fill(new Path2D('M731 953L766 880L788 932L768 922L752 950Z'))
    for(let j=0;j<144;j++)for(let k=0;k<95;k++){
      c.fillStyle='#0806068b';c.beginPath();c.arc((k+(j%2)*.5)*11,j*11,1.64,0,TAU);c.fill()
    }
    for(let k=0;k<30000;k++){
      c.fillStyle=rnd()<.61?'#ffe4be1e':'#07090a53'
      c.fillRect(rnd()*w,rnd()*h,rnd()*5,rnd()*4)
    }
  })
  paint.flipY=false
  return paint
}

let rivalHide
export function gloveMaterials(m,blue) {
  const map=blue?hideMap(true):(rivalHide??=hideMap(false))
  const grain=m.suede.normalMap.clone()
  grain.repeat.set(blue?.559:1.437,blue?.491:1.624);grain.needsUpdate=true
  const grainScale=new T.Vector2().setScalar(blue?1.38:.89)
  const options={normalMap:grain,normalScale:grainScale,clearcoatNormalMap:grain,
    clearcoatNormalScale:grainScale,clearcoat:blue?.153:.362,clearcoatRoughness:blue?.221:.201}
  const shellGrain=grain.clone()
  shellGrain.repeat.set(blue?.21:.172,blue?.089:.239)
  shellGrain.needsUpdate=true
  return {
    skin:finish(blue?0xe6e2de:0xf3efe8,blue?.392:.347,.059,{map,...options}),
    trim:finish(blue?0x18181d:0x18171b,blue?.556:.39,.04,options),
    stitch:finish(blue?0x806959:0xb79e68,.483,.093),
    shell:finish(blue?0x252428:0x1f1d1d,blue?.333:.382,.027,{specularIntensity:.635,clearcoat:.157,clearcoatRoughness:.244,
      normalMap:shellGrain,normalScale:new T.Vector2(1.47,1.43),
      clearcoatNormalMap:shellGrain,clearcoatNormalScale:new T.Vector2(1.07,1.07)}),
    band:finish(blue?0x103fc6:0x474747,.317,.093,options)
  }
}

export function glove(owner,m,cloth,i,center,player=false){
  const o=group(owner,center)
  // From the forearm towards the knuckles. A gauntlet flares over the
  // jacket cuff and is cinched in two places around the wrist.
  const sections=[
    [.173,-.071,.341,.069,.071],[.132,-.055,.284,.066,.064],
    [.097,-.046,.228,.065,.059],[.074,-.033,.191,.061,.055],
    [.066,-.026,.177,.075,.069],[.059,-.018,.161,.073,.064],
    [.05,-.014,.145,.069,.061],[.042,-.007,.136,.064,.054],
    [.032,-.003,.126,.067,.057],[.027,0,.114,.067,.054],
    [.021,.004,.096,.058,.048],[.017,.008,.079,.058,.046],
    [.012,.009,.065,.057,.046],[.007,.009,.054,.059,.045],
    [.005,.009,.039,.061,.045],[0,.01,.02,.06,.041],
    [0,.009,.003,.059,.039],[0,.009,-.012,.057,.035],
    [0,.005,-.028,.048,.031],[0,-.005,-.036,.038,.023],[0,-.006,-.04,.024,.012]
  ]
  const cut=player ? sections.map(([x,y,z,w,h])=>[i*x*.72,y,z,w*.92,h*.913]) : [
    [0,0,.175,.061,.054],[0,0,.168,.07,.065],[0,0,.158,.07,.064],
    [0,0,.145,.069,.062],[0,0,.139,.067,.061],[0,0,.131,.064,.057],
    [0,0,.124,.063,.056],[0,0,.118,.067,.061],[0,0,.11,.066,.059],
    [0,0,.101,.061,.057],[0,0,.094,.057,.051],[0,0,.086,.057,.05],
    [0,.002,.076,.055,.047],...sections.slice(13).map(([x,y,z,w,h])=>[i*x*.4,y,z,w,h])
  ]
  const skin=loft(o,cloth.skin,cut,.857,'z',72,6)
  const {position:p,normal,uv}=skin.geometry.attributes
  const a=new T.Vector3(),b=new T.Vector3()
  for(let j=0;j<uv.count;j++){
    const u=uv.getX(j),v=uv.getY(j),r=(u-.5)*TAU
    const roll=.00118*Math.sin(146*v+1.66*Math.cos(4*r)+Math.sin(31*v-7*r))
    const buckle=.00088*Math.sin(211*v+2*Math.sin(r*3)+r*2)
    const crease=(roll+buckle*.68)*(1-smooth(.62,.85,v))*(.66+.38*Math.cos(r*3.5+31*v))
    const bands=.0016*(Math.exp(-(((v-.41)/.009)**2))+Math.exp(-(((v-.65)/.011)**2)))
    a.fromBufferAttribute(p,j).addScaledVector(b.fromBufferAttribute(normal,j),crease+bands)
    p.setXYZ(j,a.x,a.y,a.z)
  }
  skin.geometry.computeVertexNormals()
  // Articulated hard knuckle protector with a stitched leather surround.
  const shellPoint=(u,v,h=0)=>{
    const t=(u-.5)*2, f=Math.sqrt(.07+1-t*t)
    const z=.006+((player?.05:.047)*v-.011)*f-.012*i*t-.007*t*t
    const x=t*.053
    if(player){
      // One moulded bridge over all four knuckles. The soft surround
      // curls down at the ends, where the two outer fingers sit lower.
      const lobe=.5-.5*Math.cos(8*Math.PI*u-.07)
      const ridge=smooth(0,.28,v)*smooth(1,.57,v)
      const y=.016+.042*f-.035*(v-.322)**2+.002*lobe*ridge-.0039*i*t
      return [x+i*.0017,y+h,z-.0024*v-.0013*lobe+.0003]
    }
    return [x+i*.003,.018+.044*f-.034*(v-.47)**2-.00251*Math.cos(u*24.8)*f+h,z]
  }
  const guard=grid(64,14,(b,u,v)=>b.vertex(shellPoint(1-u,v),[1,1,1],u,v))
  mesh(o,guard,cloth.trim)
  for(const v of [0,1])tube(o,m.rubber,Array.from({length:36},(_,j)=>shellPoint(j/35,v)),.00136)
  if(player){
    // Roll the padded edge over the leather at the base of the fingers.
    const edge=(u,v)=>shellPoint(1-u,1+v*.079,.0014-.006*v*v)
    mesh(o,grid(64,7,(b,u,v)=>b.vertex(edge(u,v),[1,1,1],u,v*.18)),cloth.trim)
    for(let n=1;n<29;n++)tube(o,cloth.stitch,
      [shellPoint(n/30,.93,.00055),shellPoint((n+.57)/30,.93,.00055)],.000355,5)
    const cap=(u,v,h=0)=>{
      const t=u*2-1
      const f=Math.sqrt(1-.927*t**4)
      const w=(2*v-1)*f
      const rise=.0066*(1-t**6)*(1-w*w)
      return shellPoint(.5+.435*t,.412+.361*w+.016*Math.cos(11.1*t),h+.00237+rise)
    }
    mesh(o,grid(76,24,(b,u,v)=>b.vertex(cap(1-u,v),[1,1,1],u,v)),cloth.shell)
    for(const v of [0,1]){
      tube(o,m.rubber,Array.from({length:57},(_,j)=>cap(j/56,v,-.00074)),.00189)
      tube(o,cloth.shell,Array.from({length:57},(_,j)=>cap(j/56,v,.00057)),.00096)
    }
    // Recessed vents between the four lobes of the rigid guard.
    for(const centre of [.229,.5,.771]){
      const groove=(t,v)=>cap(centre+.013*t,.366+v*.375+.061*(i*t)**2,.00025)
      mesh(o,grid(6,12,(b,u,v)=>b.vertex(groove(1-u*2,v),[1,1,1],u,v)),m.black)
      for(const sign of [-1,1])tube(o,cloth.shell,Array.from({length:12},(_,j)=>groove(sign,j/11)),.00069,6)
    }
    for(const u of [0,1])tube(o,m.rubber,Array.from({length:13},(_,k)=>cap(u,k/12)),.00111)
  }else for(const j of [0,1,2,3]){
    const u=.127+j*.248
    // Each cup sits proud of a rolled leather opening. Follow the
    // curved glove instead of cutting the edge of the outer knuckles.
    const cup=(a,r,h)=>shellPoint(u+.103*r*Math.cos(a),.463+.385*r*Math.sin(a),h)
    const raised=grid(32,12,(b,t,v)=>{
      const r=1-v*.999
      const h=.0007+.0052*Math.sqrt(1-r*r)
      b.vertex(cup(-TAU*t,r,h),[1,1,1],.5+.31*r*Math.cos(TAU*t),.5-.47*r*Math.sin(TAU*t))
    })
    mesh(o,raised,cloth.shell)
    tube(o,m.rubber,Array.from({length:24},(_,k)=>cup(k*TAU/24,1.016,.00087)),.00134,8,true)
    tube(o,cloth.trim,Array.from({length:24},(_,k)=>cup(k*TAU/24,1.071,.00123)),.00077,6,true)
  }
  for(let j=0;j<4;j++){
    const x=i*(.036-j*.024)
    if(player&&i>0&&j>=2)continue
    const z=-.006+i*x*.212
    const finger=group(o,[x,.004,z])
    finger.rotation.y=-i*.17
    const end=j===0?.89:1
    const grip=loft(finger,cloth.trim,[[0,.006,.017,.012,.025],[0,.016,-.006,.015,.026],
      [0,.016,-.023,.014,.022],[0,.01,-.035,.014,.016],[0,.001,-.039,.011,.013]],.85)
    grip.scale.y=end
    tube(finger,cloth.trim,[[0,.013,-.032],[0,-.009,-.037],[0,-.027,-.029],[0,-.037,-.014],[0,-.036,.006]],.0121)
    ball(finger,cloth.shell,[0,.035,-.012],[.012,.009,.017])
    tube(finger,m.steel,[[.008,.037,.001],[.009,.038,-.01],[.009,.034,-.024]],.0014)
    for(let k=0;k<3;k++){
      tube(finger,m.rubber,[[-.011,.028-k*.003,-.024-k*.003],[0,.037-k*.003,-.024-k*.003],[.01,.029-k*.003,-.024-k*.003]],.00141)
    }
    // These fingers stay wrapped around the grip. Only the two brake
    // fingers below need separate joints and draws.
    finger.updateMatrix()
    for(const part of [...finger.children]){
      part.applyMatrix4(finger.matrix)
      o.add(part)
    }
    o.remove(finger)
  }
  // The web of the thumb follows the grip underneath the index finger.
  // Bind the outer edge where the two folded pieces meet.
  const thumb=loft(o,cloth.trim,[[-i*.018,.004,.094,.024,.021],[-i*.028,.004,.074,.028,.028],
    [-i*.038,-.002,.056,.026,.03],[-i*.044,-.01,.034,.023,.026],
    [-i*.049,-.023,.013,.016,.021],[-i*.05,-.032,-.005,.014,.014],
    [-i*.046,-.033,-.022,.012,.011],[-i*.044,-.028,-.036,.003,.004]],.974,'z',48,8)
  const thumbLine=(start,end,r,material,offset)=>{
    const {position,normal}=thumb.geometry.attributes
    const edge=[]
    for(let j=start;j<=end;j++){
      const col=24-i*offset
      const k=49*j+col
      edge.push(a.fromBufferAttribute(position,k).addScaledVector(b.fromBufferAttribute(normal,k),.00024).toArray())
    }
    tube(o,material,edge,r)
  }
  thumbLine(4,51,.00196,m.rubber,7)
  thumbLine(6,48,.00085,cloth.trim,9)
  thumbLine(6,43,.00143,cloth.trim,14)
  for(let a=6;a<34;a+=2)thumbLine(a,a+1,.00052,cloth.stitch,11)
  tube(o,cloth.trim,[[-i*.043,.034,.09],[-i*.046,.031,.071],[-i*.053,.028,.055],[-i*.054,.024,.037]],.00145)
  for(let n=0;n<4;n++){
    const g=n*.0051
    tube(o,m.rubber,[[-i*.046,.027-g*.51,.048-g],[-i*.058,.022-g*.6,.045-g],[-i*.062,.013-g*.84,.041-g]],.00146)
  }
  // Follow the displaced surface so piping lies on the leather through the folds.
  for(const [row,r,mat] of [[player?75:84,.0022,cloth.band],[60,.00174,cloth.trim],[42,.0021,cloth.trim],[24,.0024,m.rubber]]){
    const path=[]
    for(let j=13;j<=59;j++){
      const index=(row+Math.round(1.2*Math.cos(j*.19)))*73+j
      a.fromBufferAttribute(p,index).addScaledVector(b.fromBufferAttribute(normal,index),-.00029)
      path.push(a.toArray())
    }
    tube(o,mat,path,r)
  }
  if(player){
    // Two folded straps close the gauntlet around the wrist. The piping,
    // bar tacks and the raised free ends follow the wrinkles underneath.
    for(const mid of [39,54]){
      const end=i<0?51:46
      const at=(u,v,lift=0)=>{
        const j=16+u*(end-16)
        const row=mid+2.6*Math.cos(j*.141)+(v-.5)*6.7
        const cell=Math.floor(j)+Math.floor(row)*73
        const sample=buf=>{
          const a=new T.Vector3().fromBufferAttribute(buf,cell)
          const b=new T.Vector3().fromBufferAttribute(buf,cell+73)
          const temp=new T.Vector3()
          a.lerp(temp.fromBufferAttribute(buf,cell+1),j%1)
          b.lerp(temp.fromBufferAttribute(buf,cell+74),j%1)
          return a.lerp(b,row%1)
        }
        const h=.0018+.0013*Math.sin(v*Math.PI)+.0031*smooth(.74,1,u)+lift
        return sample(p).addScaledVector(sample(normal).normalize(),h).toArray()
      }
      mesh(o,grid(48,12,(b,u,v)=>b.vertex(at(u,v),[1,1,1],u,v)),cloth.trim)
      for(const v of [0,1]){
        tube(o,m.black,Array.from({length:47},(_,k)=>at(k/46,v)),.00151)
        for(let j=3;j<37;j++){
          const q=v?.806:.194
          tube(o,cloth.stitch,[at(j/39,q,.00026),at((j+.71)/39,q,.00027)],.000556,6)
        }
      }
      tube(o,cloth.trim,Array.from({length:12},(_,k)=>at(1,k/11)),.00177)
    }
  }
  if(!player){
    // Stitched wrist slider, moulded ribs and vented knuckle bridge.
    const q=(a,z,r)=>[i*r*Math.cos(a),r*Math.sin(a)*.924,z]
      // A wrap-around leather strap anchors the articulated knuckles.
      const buckle=grid(36,9,(b,u,v)=>{
        const a=-.88+u*2.526
        const t=.053+.022*v+.007*Math.sin(a+.137)
        b.vertex(q(a,t,.062+.002*Math.sin(v*3.142)),[1,1,1],u,.23*v)
      })
      mesh(o,buckle,m.white)
      for(const z of [.053,.075]){
        tube(o,cloth.trim,Array.from({length:35},(_,j)=>{
          const a=-.88+j*2.526/34
          return q(a,z+.007*Math.sin(a+.137),.0623)
        }),.0019)
      }
      for(let j=0;j<7;j++){
        const a=-.664+.333*j,t=.064+.007*Math.sin(a+.137)
        bar(o,cloth.trim,q(a,t,.063),q(a,t,.0661),.004,.0038,10)
      }
    ball(o,cloth.shell,[i*.061,.01,.137],[.015,.041,.042])
    const trim=Array.from({length:38},(_,j)=>{
      const t=j*TAU/38
      return q(.14+.485*Math.sin(t),.136+.031*Math.cos(t),.0755)
    })
    tube(o,m.white,trim,.0016,6,true)
    tube(o,m.white,[q(.49,.149,.079),q(.2,.118,.079),q(-.18,.13,.079),q(.16,.133,.08)],.0018)
    for(const z of [.078,.085,.094,.161])tube(o,cloth.trim,Array.from({length:37},(_,j)=>
      q((j/36-.25)*Math.PI,z,(z>.15?.068:.056)+.0016*Math.sin(j*.35))),.0024)
    for(let j=0;j<5;j++){
      const p=shellPoint(.09+.2*j,.32,.002)
      ball(o,m.ti,p,[.0107,.0042,.01])
      ball(o,m.black,[p[0],p[1]+.0032,p[2]],[.005,.0021,.0061])
    }
    tube(o,m.white,[q(.07,.03,.061),q(.31,.04,.062),q(.83,.036,.062),q(1.52,.032,.06),q(2.35,.04,.058)],.003)
  }
  weld(o)
  return o
}

// The index and middle fingers cover the front brake. Both stay on the
// blade as it pivots and the wrist rolls off the throttle.
export function brakeFingers(hand,lever,blade,m,cloth){
  const a=.047,b=.04
  const fingers=[-.012,-.036].map((x,j)=>{
    const base=group(hand,[x,.022,-.002+.16*x-.0008*j])
    const tip=group(base,[0,0,-a])
    loft(base,cloth.trim,[[0,0,.011,.014,.017],[0,0,-.011,.013,.016],
      [0,0,-.033,.012,.013],[0,0,-a,.012,.012],[0,0,-a-.007,.009,.009]],.84)
    ball(base,cloth.shell,[0,.012,-.025],[.011,.006,.015])
    for(const z of [-.036,-.04,-.044])
      tube(base,m.rubber,[[-.01,.007,z],[0,.014,z-.002],[.01,.007,z]],.0015)
    tube(tip,cloth.trim,[[0,0,.004],[0,0,-.016],[0,0,-.032],[0,-.002,-.044],
      [0,-.011,-.052],[0,-.022,-.053],[0,-.032,-.047],[0,-.035,-.037]],.0116,14)
    ball(tip,cloth.trim,[0,-.035,-.037],[.0116,.0115,.0116])
    ball(tip,cloth.shell,[0,.01,-.013],[.01,.004,.013])
    for(const z of [-.027,-.031])
      tube(tip,m.rubber,[[-.01,.006,z],[0,.012,z-.001],[.01,.006,z]],.0013)
    tube(tip,cloth.trim,[[.011,0,-.012],[.011,0,-.038],[.0107,-.008,-.051],
      [.01,-.021,-.053],[.009,-.031,-.047]],.00165)
    weld(base)
    weld(tip)
    return {base,tip,contact:blade.getPoint(j?.507:.607)}
  })
  const offset=new T.Vector3(),inverse=new T.Quaternion()
  return ()=>{
    inverse.copy(hand.quaternion).invert()
    for(const {base,tip,contact} of fingers){
      offset.copy(contact).applyQuaternion(lever.quaternion).add(lever.position)
        .sub(hand.position).applyQuaternion(inverse).sub(base.position)
      const bend=Math.acos(T.MathUtils.clamp((offset.lengthSq()-a*a-b*b)/(2*a*b),-1,1))
      const {x,y,z}=offset
      const lift=Math.atan2(y,Math.hypot(x,z))+Math.atan2(b*Math.sin(bend),a+b*Math.cos(bend))
      base.rotation.set(lift,Math.atan2(-x,-z),0,'YXZ')
      // The padded finger wraps the blade on a 17.6 mm centreline.
      tip.rotation.x=Math.asin(.0176/b)-bend
    }
  }
}
