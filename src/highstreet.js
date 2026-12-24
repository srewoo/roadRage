import * as T from 'three'
import {canvasMap,color,TAU} from './geometry.js'
import {heading,point,width,rng,roadRelief} from './track.js'

const limestone=color(0xc9bca5), iron=color(0x252a28), cream=color(0xf5eace)
const lead=color(0x565852),brass=color(0xb99b5d)
const shops=[
  ['THE HARBOUR INN','#75352c'],
  ['KELLY & SONS','#264e48'],
  ['POST OFFICE','#ad2920'],
  ['ISLAND BAKERY','#294154']
]

// The long fascia and the projecting sign share a coat of paint.
// Leave a gutter between them so the lettering survives the mip chain.
export function signPaint(){
  const map=canvasMap(2048,1024,ctx=>{
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    for(const [i,[name,paint]] of shops.entries()){
      const y=i*256
      ctx.fillStyle=paint
      ctx.fillRect(0,y,1536,256)
      ctx.strokeStyle='#d6b974'
      ctx.lineWidth=4
      ctx.strokeRect(20,y+19,1220,218)
      ctx.fillStyle='#fff3cf'
      ctx.font='bold 130px Georgia, serif'
      ctx.fillText(name,630,y+133,1160)
      ctx.beginPath()
      ctx.arc(1408,y+128,99,0,TAU)
      ctx.stroke()
      if(i===2){
        ctx.font='bold 84px Arial'
        ctx.fillText('PO',1408,y+130)
      }else{
        ctx.font='italic bold 146px Georgia, serif'
        ctx.fillText(i===0?'H':name[0],1405,y+136)
      }
      const random=rng(i+8)
      for(let j=0;j<4700;j++){
        ctx.fillStyle=j%2?'#fff1d919':'#0b0c102a'
        ctx.fillRect(random()*1528,y+random()*256,1+random()*4,random()*6)
      }
    }
    ctx.fillStyle='#efe8d0'
    ctx.fillRect(1536,560,512,108)
    ctx.fillStyle='#1a2026'
    ctx.font='bold 76px Georgia, serif'
    ctx.fillText('TELEPHONE',1792,620,459)
    ctx.translate(1792,256)
    ctx.fillStyle='#1a2026'
    ctx.beginPath()
    ctx.arc(0,0,240,0,TAU)
    ctx.fill()
    ctx.strokeStyle='#ffde93'
    ctx.lineWidth=9
    ctx.beginPath()
    ctx.arc(0,0,224,0,TAU)
    ctx.stroke()
    ctx.fillStyle='#ffde93'
    for(let i=0;i<60;i++){
      const major=i%5===0
      ctx.fillRect(major?-8:-3,-207,major?16:6,major?49:18)
      ctx.rotate(TAU/60)
    }
    ctx.rotate(-1.01)
    ctx.fillRect(-11,-129,22,166)
    ctx.rotate(2.16)
    ctx.fillRect(-8,-181,16,231)
  })
  return new T.MeshStandardMaterial({map,roughness:.57,alphaTest:.48,side:T.DoubleSide})
}

export function shopfront(batch,pt,box,s,side,length,eave){
  const index=side<0?(s>30&&s<40?0:s>202&&s<218?2:-1):
    s>112&&s<125?1:s>383&&s<399?3:-1
  if(index<0)return
  const {trim,sign}=batch,paint=color(shops[index][1])
  const span=length*.44,y=Math.min(2.67,eave-.68)
  // Projecting painted timber cornice and brass-edged sign on chains.
  box(0,y,-.162,span*2,.492,.301,paint)
  box(0,y+.481,-.188,span*2+.14,.064,.407,lead)
  box(0,y-.018,-.158,span*2+.075,.057,.372,paint)
  const v=.75-index*.25
  const face=(i,h)=>pt(-side*span*i,y+h,-.314)
  sign.quad(face(-1,.036),face(1,.036),face(1,.48),face(-1,.48),cream,.609,.242,.003,v+.004)
  const t=-span+.29,h=y+.376
  const p=(d,r)=>pt(t,r,-d)
  trim.line(p(.11,h),p(1.386,h),.036,iron)
  trim.line(p(.145,Math.min(eave-.08,h+.632)),p(.938,h),.026,iron)
  for(const d of [.547,1.134])trim.line(p(d,h),p(d,h-.244),.012,iron)
  box(t,h-1.054,-.84,.104,.86,.84,iron)
  const q=(i,j)=>pt(t-.053,h-.624+j*.392,-.84+side*i*.392)
  sign.quad(q(-1,-1),q(1,-1),q(1,1),q(-1,1),cream,.119,.24,.628,v+.005)
  if(index===2||y<2.5)return
  const lo=-span+1.05,hi=span-.31
  for(const t of [lo,hi]){
    trim.line(pt(t,y-.68),pt(t,y-.415,-1.242),.022,iron)
    trim.line(pt(t,y),pt(t,y-.415,-1.242),.023,iron)
  }
  const stripes=Math.floor((hi-lo)/.244)|1
  for(let j=0;j<stripes;j++){
    const a=lo+(hi-lo)*j/stripes,b=lo+(hi-lo)*(j+1)/stripes
    const c=j%2?cream:paint
    const edge=(u,h=0)=>pt(u,y-.414-h,-1.252)
    trim.quad(pt(a,y,-.264),pt(b,y,-.264),edge(b),edge(a),c)
    trim.quad(edge(a),edge(b),edge(b,.113),edge(a,.113),c)
  }
}

// A square stone bell tower stands above the trees in the churchyard.
// Model the projecting string courses, buttresses and recessed belfry
// individually. The silhouette is visible from the foot of the climb.
export function church(batch){
  const {ashlar:stone,roof,trim,sign}=batch
  const s=96.3,a=heading(s),[x,y,z]=point(s,10.69)
  const p=(u,h,v)=>[x+Math.cos(a)*u-Math.sin(a)*v,y+h,z+Math.sin(a)*u+Math.cos(a)*v]
  const ashlar=color(0xf2ebdc).multiplyScalar(1.27)
  const box=(b,u,h,v,w,l,d,c)=>b.box(p(u,h,v),w,l,d,a,c)
  box(stone,0,-2,0,6.42,20.7,6.42,ashlar)
  for(const [h,r] of [[5.6,3.39],[12.95,3.36],[17.31,3.46],[18.69,3.35]])
    box(trim,0,h,0,r*2,.216,r*2,limestone)
  for(const i of [-1,1])for(const j of [-1,1]){
    for(const [h,r,l] of [[-1.6,1.51,7.24],[5.6,1.23,7.43],[12.96,.932,6.78]]){
      box(stone,i*3,h,j*3,r,l,r,ashlar)
      box(trim,i*3,h+l-.093,j*3,r+.115,.154,r+.115,limestone)
    }
    trim.line(p(i*3,19.8,j*3),p(i*3,21.23,j*3),.514,limestone,.074,8)
  }
  const louvre=(at,x,y,w,h)=>{
    const slot=(u,v,depth)=>at(x+u*w,y+v*h,depth)
    trim.quad(slot(-.5,0,.013),slot(.5,0,.013),slot(.5,.76,.013),slot(-.5,.76,.013),iron)
    trim.quad(slot(-.5,.76,.013),slot(.5,.76,.013),slot(.003,1,.013),slot(-.003,1,.013),iron)
    for(const i of [-.5,.5]){
      trim.line(slot(i,0,.025),slot(i,.76,.025),.082,limestone)
      trim.line(slot(i,.76,.025),slot(0,1,.025),.084,limestone)
    }
    for(let j=0;j<9;j++)trim.line(slot(-.44,.072*j+.04,.04),slot(.44,.072*j+.04,.04),.038,lead)
  }
  for(let n=0;n<4;n++){
    const c=Math.cos(n*TAU/4),k=Math.sin(n*TAU/4)
    const side=(t,h,d)=>p(t*c+k*(3.21+d),h,(3.21+d)*c-k*t)
    for(const j of [-1,0,1])louvre(side,j*1.27,13.74,.87,2.91)
    for(let i=-2;i<=2;i++){
      const q=side(i*1.14,18.88,-.23)
      trim.box(q,.557,.644,.57,a,limestone)
    }
    if(n>0&&n<3)continue
    trim.line(side(0,10.18,0),side(0,10.18,.122),1.582,brass,1.53,32)
    const dial=(u,h)=>side(u*1.496,10.18+h*1.496,.13)
    sign.quad(dial(-1,-1),dial(1,-1),dial(1,1),dial(-1,1),cream,.248,.496,.751,.502)
    for(const j of [-1,1])louvre(side,j*.63,2.24,.91,2.862)
  }
  box(stone,0,-2,-10.6,8.6,9.2,15.4,ashlar)
  for(const i of [-1,1]){
    roof.quad(p(i*4.54,7.05,-2.9),p(i*4.54,7.05,-18.64),p(0,11,-18.64),p(0,11,-2.9),cream,6,2.3)
    for(let j=0;j<4;j++){
      const v=-5-j*3.66
      box(stone,i*4.33,-1,v+.95,.8,8.49,.61,ashlar)
      louvre((t,h,d)=>p(i*(4.3+d),h,v-t-.74),0,2.6,1.65,3.93)
    }
  }
  stone.quad(p(-4.3,7,-18.3),p(4.3,7,-18.3),p(.01,11,-18.3),p(-.01,11,-18.3),ashlar,4,2)
}

// A single glazed kiosk on the wide paving by the post office. The
// glazing shares the cottages' live reflections and recessed frames.
export function kiosk({trim,window,sign}){
  const s=206.21,a=heading(s),[x,y,z]=point(s,-width(s)-.946,.092)
  const p=(u,h,v)=>[x+u*Math.cos(a)-v*Math.sin(a),y+h,z+u*Math.sin(a)+v*Math.cos(a)]
  const red=color(0xb61913),dark=color(0x6b1510)
  const box=(u,h,v,w,l,d,c)=>trim.box(p(u,h,v),w,l,d,a,c)
  box(0,-.154,0,1.038,.319,1.038,iron)
  box(0,.15,0,.923,2.16,.923,iron)
  for(const i of [-1,1])for(const j of [-1,1])
    box(i*.443,.15,j*.443,.123,2.135,.123,red)
  for(let i=0;i<4;i++){
    const c=Math.cos(i*TAU/4),k=Math.sin(i*TAU/4)
    const pane=(u,h,d)=>p(u*c-d*k,h,u*k+d*c)
    const rail=(u,h,d,w,l,t,col)=>trim.box(pane(u,h,d),w,l,t,a+i*TAU/4,col)
    const face=(batch,h,t,d,tint,v=0)=>batch.quad(pane(-.392,h,d),pane(.392,h,d),pane(.392,h+t,d),pane(-.392,h+t,d),tint,.244,.102,.753,v)
    face(window,.347,1.685,.471,color(0x51738b))
    rail(0,.16,.469,.823,.207,.053,red)
    for(const j of [-1,1])rail(j*.206,.334,.486,.024,1.705,.035,red)
    for(let j=0;j<=8;j++)rail(0,.34+j*.207,.486,.823,.031,.036,red)
    rail(0,2.006,.467,.847,.26,.076,red)
    face(sign,2.045,.168,.507,cream,.349)
    if(i===3)rail(.321,.96,.534,.037,.204,.066,brass)
  }
  box(0,2.26,0,1.066,.069,1.066,dark)
  for(let j=0;j<8;j++){
    const w=1.04*Math.sqrt(1-(j/8)**2)
    box(0,2.329+j*.023,0,w,.025,w,red)
  }
}

export function lanterns(at){
  for(const [s,side] of [[-4.84,1],[27.93,-1],[74.97,1],[122,-1],[160.4,1],[201,-1],[242,1],[281,-1],[319,-1],[362,1],[413,-1],[449.3,1]]){
    const batch=at(s).trim
    const p=(h,d=0)=>point(s,side*(width(s)+.363-d),h)
    const a=heading(s)
    batch.line(p(-.26),p(6.69),.085,iron,.049,10)
    batch.line(p(-.13),p(.826),.139,iron,.113,10)
    for(const h of [.83,1.3,5.8,6.56])batch.line(p(h),p(h+.069),.107,lead,.077,10)
    batch.line(p(6.61),p(6.86,1.21),.041,iron,.034,9)
    batch.line(p(6.08),p(6.786,.88),.024,iron)
    batch.box(p(6.794,1.491),.685,.125,.289,a,iron)
    batch.box(p(6.745,1.5),.571,.053,.222,a,cream)
    batch.line(p(6.922,1.178),p(6.922,1.78),.063,lead,.026,8)
    // At dusk the lens is lit, and its light falls on the carriageway
    // with the inverse square of the distance from the head.
    const {lamp,pool}=at(s)
    const lens=(t,d)=>{const [x,y,z]=p(6.738,d);return [x+Math.sin(a)*t,y,z-Math.cos(a)*t]}
    lamp.quad(lens(-.27,1.4),lens(.27,1.4),lens(.27,1.6),lens(-.27,1.6),[5.4,3.9,2.3],1,.996,0,2)
    const head=side*(width(s)-1.137),high=6.74,w=width(s)
    const rows=24,cols=12,first=pool.vertices.length/3
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const ds=j-rows/2,x=(2*i/cols-1)*w
      const d2=ds*ds+(x-head)**2
      const fall=high**3/(d2+high*high)**1.5*(1-(Math.abs(ds)/(rows/2))**4)
      pool.vertex(point(s+ds,x,roadRelief(s+ds,x)+.012),[5.2*fall,2.8*fall,1.1*fall],i,j)
      if(i&&j){
        const k=first+j*(cols+1)+i
        pool.index.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)
      }
    }
  }
}
