import * as T from 'three'
import {canvasMap, TAU} from './geometry.js'
import {rng,smooth} from './track.js'
import {brakeFingers,glove,gloveMaterials} from './gloves.js'
import {fairing} from './cowling.js'
import {glow} from './daylight.js'
import {mesh, group, finish, box, ball, bar, ring, tube, loft, weld} from './model.js'

function carbon(motorHide) {
  const map=canvasMap(256,256,c=>{
    for(let j=0;j<32;j++)for(let i=0;i<32;i++){
      const tilt=(i+j)%4<2
      const x=i*8,y=j*8
      c.fillStyle=tilt?'#17191c':'#242629';c.fillRect(x,y,8,8)
      c.fillStyle=tilt?'#27272a':'#36373b'
      for(let h=1;h<8;h+=2)if(tilt)c.fillRect(x+h,y,1,8);else c.fillRect(x,y+h,8,1)
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(4,4)
  return finish(0x615b55,.217,.374,{map,normalMap:motorHide,normalScale:new T.Vector2(2.621,2.34),clearcoat:.196,clearcoatRoughness:.092,clearcoatNormalMap:motorHide,clearcoatNormalScale:new T.Vector2(1.42,1.44),side:T.DoubleSide})
}

// Local profiles are dimensioned in millimetres. Bevels retain the highlights
// on rounded castings, counterbores and machined edges at helmet distance.
function casting(owner,mat,path,depth,r,p) {
  const g=new T.ExtrudeGeometry(path,{
    depth,steps:1,curveSegments:18,bevelThickness:r,bevelSize:r,bevelSegments:4
  })
  const uv=g.attributes.uv
  for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*.007,uv.getY(j)*.007)
  g.scale(.001,.001,.001)
  return mesh(owner,g,mat,p)
}
function gaugeShape(w,h,brow){
  const path=new T.Shape()
  path.moveTo(-w,-h*.61)
  path.lineTo(-w,h*.23)
  path.bezierCurveTo(-w,h*.66,-w*.71,h*.95,-w*.48,h)
  path.quadraticCurveTo(0,h+brow,w*.48,h)
  path.bezierCurveTo(w*.71,h*.95,w,h*.66,w,h*.23)
  path.lineTo(w,-h*.61)
  path.quadraticCurveTo(w,-h,w*.82,-h)
  path.lineTo(-w*.82,-h)
  path.quadraticCurveTo(-w,-h,-w,-h*.61)
  return path
}
function dash(bike,m,renderer) {
  const o=group(bike,[0,.873,-.592])
  o.rotation.x=-1.061
  const backing=finish(0x0a0c0e,.268,.291,{specularIntensity:.754})
  casting(o,m.rubber,gaugeShape(79,41,9),31,6,[0,0,-.023])
  casting(o,m.gun,gaugeShape(79,42,7),5,3,[0,0,.01])
  const body=gaugeShape(77,41,9)
  const opening=gaugeShape(66,32,3)
  for(const curve of opening.curves){
    for(const v of ['v0','v1','v2','v3'])if(curve[v])curve[v].y-=5
  }
  body.holes.push(opening)
  casting(o,backing,body,7,1.6,[0,0,.0165])
  for(const side of [-1,1]){
    tube(o,m.black,[[side*.044,.045,.025],[side*.068,.035,.025],[side*.081,.019,.024],[side*.081,-.013,.022]],.0026)
    for(const [tx,y] of [[.074,.004],[.073,-.021],[.047,.032]]){
      const x=side*tx
      bar(o,m.steel,[x,y,.024],[x,y,.026],.0027)
      bar(o,m.black,[x,y,.026],[x,y,.0263],.0014,.0014,6)
    }
    tube(o,m.black,[[side*.01,.047,.003],[side*.078,.028,0],[side*.099,.027,-.029],[side*.136,.038,-.076]],.00643)
  }
  const colors=[0x82ee57,0xd1ff27,0xffc60d,0xffac13,0xff2912,0xff0d03]
  const lamps=colors.map((c,j)=>{
    const x=.0084*(j-2.5),y=.0361-x*x*2
    bar(o,m.gun,[x,y,.024],[x,y,.026],.0039)
    const mat=finish(0x342e27,.235,.16,{emissive:c})
    mat.userData.lit=new T.Color(c)
    ball(o,mat,[x,y,.0261],[.0016,.0016,.00145])
    return mat
  })
  // WebGL reads back the painted canvas each time a digit changes.
  const lcd=canvasMap(720,300,()=>{},{willReadFrequently:true})
  const ctx=lcd.image.getContext('2d')
  // The cover is bonded to the LCD. Its outer surface reflects the
  // passing sky, independently of the contrast of the digits beneath.
  const display=finish(0x394242,.177,.012,{map:lcd,emissive:0xd6e3db,emissiveMap:lcd,
    emissiveIntensity:.205,specularIntensity:.846,ior:1.49,clearcoat:.724,clearcoatRoughness:.175})
  display.userData.lit=new T.Color(0xd6e3db)
  const face=new T.ShapeGeometry(gaugeShape(65,30,3),32)
  const uv=face.attributes.uv
  // A shallow crown on the moulded lens catches a band of reflected sky.
  const n=new T.Vector3()
  for(let j=0;j<uv.count;j++){
    const x=uv.getX(j),y=uv.getY(j)
    n.set(x*.00267,y*.00642+.464,1).normalize()
    face.attributes.normal.setXYZ(j,n.x,n.y,n.z)
    uv.setXY(j,x/130+.5,y/63+.478)
  }
  face.scale(.001,.001,.001)
  mesh(o,face,display,[0,-.005,.0192])
  for(let j=0;j<7;j++)for(const i of [-1,1]){
    const x=i*(.032+.0053*j)
    bar(o,m.steel,[x,.035-.00027*j*j,.0246],[x,.035-.00027*j*j,.0253],.00142)
  }
  weld(o)
  let last=''
  return b=>{
    const rpm=b.rpm/14000
    const kmh=Math.round(b.v*3.6)
    const ticks=Math.floor(rpm*38)
    // The backlight and the shift lamps hold their output as the day fades.
    const g=glow.value
    for(const mat of [...lamps,display]){
      const lit=mat.userData.lit
      mat.emissive.setRGB(lit.r*g.x,lit.g*g.y,lit.b*g.z)
    }
    lamps.forEach((mat,j)=>mat.emissiveIntensity=rpm>.708+j*.049?6.1:.003)
    const id=[kmh,ticks,b.gear,b.position].join(' ')
    if(id===last)return
    last=id
    const back=ctx.createLinearGradient(0,0,0,300)
    back.addColorStop(0,'#596867');back.addColorStop(.56,'#869390');back.addColorStop(1,'#909e90')
    ctx.fillStyle=back;ctx.fillRect(0,0,720,300)
    ctx.fillStyle='#3b4844'
    ctx.font='bold 18px monospace'
    for(let j=0;j<38;j++){
      const x=96+j*14,y=50+31*(1-j/38)**4
      if(j%6===0)ctx.fillText(2+j/3,x-4,y-4)
      ctx.globalAlpha=j>=ticks?.17:.89
      ctx.fillRect(x,y,10,99-y)
      ctx.globalAlpha=1
    }
    ctx.fillRect(84,105,554,3)
    ctx.font='bold 55px Arial';ctx.fillText('P'+b.position,398,176)
    ctx.font='bold 26px Arial';ctx.fillText('km/h',396,234)
    ctx.font='italic bold 166px Arial';ctx.fillText(String(kmh).padStart(3,' '),108,235)
    ctx.fillRect(504,113,109,129)
    ctx.font='bold 127px Arial';ctx.fillStyle='#96a798';ctx.fillText(b.gear,522,225)
    ctx.fillStyle='#283131';ctx.font='bold 21px monospace';ctx.fillText('GEAR',529,265)
    lcd.needsUpdate=true
    // Upload before the scene draws so a changed digit can't stall the
    // first reflection face that samples the LCD.
    renderer.initTexture(lcd)
  }
}
// The jig and fork tubes follow the steering axis. The hex flats are
// milled first, then bored and chamfered on the lathe.
function nut(owner,mat,x,y,z,size,diameter,h,rotation=0){
  const shape=new T.Shape()
  const r=(size-1.13)/Math.sqrt(3)
  for(let j=0;j<=6;j++){
    const a=rotation+TAU*j/6
    shape[j?'lineTo':'moveTo'](Math.sin(a)*r,Math.cos(a)*r)
  }
  const hole=new T.Path()
  hole.absarc(0,0,diameter*.5+.59,0,TAU,false)
  shape.holes.push(hole)
  casting(owner,mat,shape,h-1.24,.62,[x,y+.00062,z]).rotation.x=-Math.PI/2
}

function machined(){
  const rnd=rng(282),N=512
  const raw=new Uint8Array(4*N*N)
  for(let y=0,j=0;y<N;y++){
    const pass=rnd()-.5
    for(let x=0;x<N;x++,j+=4){
      const scratch=rnd()<.063?4.81:.292
      raw[j]=Math.min(254,Math.max(0,127+scratch*(rnd()-.5)*47))
      raw[j+1]=Math.min(254,Math.max(0,127+scratch*(rnd()-.5)*66+pass*4.5))
      raw[j+2]=251
      raw[j+3]=255
    }
  }
  const texture=new T.DataTexture(raw,N,N)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.anisotropy=8
  texture.needsUpdate=true
  return texture
}

function yoke(owner,m,plate){
  const p=new T.Shape()
  p.moveTo(-109,37)
  p.quadraticCurveTo(0,34,109,37)
  p.bezierCurveTo(158,36,155,-32,111,-34)
  p.lineTo(66,-31)
  p.bezierCurveTo(32,-31,31,-56,0,-56)
  p.bezierCurveTo(-31,-56,-32,-31,-66,-31)
  p.lineTo(-111,-34)
  p.bezierCurveTo(-155,-32,-158,36,-109,37)
  const bore=(x,y,r)=>{
    const path=new T.Path()
    path.absarc(x,y,r,0,TAU,false)
    p.holes.push(path)
  }
  bore(0,-19,23)
  for(const side of [-1,1]){
    const cutout=new T.Path()
    cutout.absellipse(76*side,-1,25,17.8,0,TAU,false,side*.24)
    p.holes.push(cutout)
    bore(39*side,24,3.5)
  }
  casting(owner,plate,p,18,1.65,[0,.904,-.429]).rotation.x=-Math.PI/2
  for(const i of [-1,1]){
    const x=.039*i
    bar(owner,m.steel,[x,.917,-.453],[x,.925,-.453],.0046,.00395)
    bar(owner,m.black,[x,.925,-.453],[x,.9254,-.453],.0021,.0021,6)
    ring(owner,m.chrome,[x,.9248,-.453],.0036,.00053,'y')
    tube(owner,m.steel,[[i*.041,.906,-.46],[i*.075,.884,-.47],[i*.102,.882,-.43]],.009)
  }
  bar(owner,m.chrome,[0,.88,-.458],[0,.93,-.46],.0034)
  ring(owner,m.gold,[0,.925,-.46],.0035,.00085,'y')
  tube(owner,m.rubber,[[0,.924,-.46],[.013,.897,-.465],[.066,.838,-.477],[.083,.83,-.503]],.0026)
}
// The translucent moulding shows the fluid level. Approximate the path
// length through the amber DOT fluid using the chord of the reservoir.
function reservoir(cap,attitude,side,nylon,plastic){
  const polymer=finish(0xffffff,.367,.016,{clearcoat:.348,clearcoatRoughness:.181})
  const base=polymer.onBeforeCompile
  polymer.customProgramCacheKey=()=>'fluid'
  polymer.onBeforeCompile=shader=>{
    base(shader)
    shader.uniforms.level=attitude
    shader.vertexShader='varying vec3 jar;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\njar=position;')
    shader.fragmentShader='uniform vec2 level; varying vec3 jar;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        vec3 eye=normalize(vViewPosition);
        float edge=max(0.,dot(normalize(vNormal),eye));
        float height=jar.y-.0015-dot(jar.xz,level);
        float full=1.-smoothstep(-.0013,.0004,height);
        float meniscus=4.*full*(1.-full);
        float fade=1.-smoothstep(.005,.019,abs(jar.y));
        vec3 plastic=vec3(.207,.192,.143);
        vec3 amber=vec3(.346,.289,.177)*exp(-vec3(.35,.54,.867)*edge);
        vec3 tint=mix(plastic*.76,amber,full);
        diffuseColor.rgb=tint*(.628+.361*fade+.147*meniscus);
      `)
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        // The lid shelters the top of the vessel from the sky.
        float scatter=.04+.144*full+.084*fade+.12*meniscus;
        totalEmissiveRadiance+=tint*scatter*(1.-.358*edge);
      `)
  }
  bar(cap,polymer,[0,-.037,0],[0,-.003,0],.01991,.02004,64,true)
  for(const [y,r,k] of [[-.034,.01993,.00052],[-.009,.02,.00061]]){
    ring(cap,plastic,[0,y,0],r,k,'y')
  }
  const tab=group(cap,[0,-.028,.01962])
  tab.rotation.y=side*-.117
  for(let i=0;i<4;i++)box(tab,plastic,[.001,.0037*i,0],[i%3?.004:.009,.00067,.0014],.00023)
  weld(tab)
  const pos=t=>[Math.sin(t)*.0224,.0106,Math.cos(t)*.0224]
  tube(cap,nylon,[-.71,-.62,-.55,-.48].map(pos),.00094,6)
}


export function cockpit(bike,m,renderer) {

  const weave=carbon(m.suede.normalMap)
  const peening=machined()
  const grit=peening.clone()
  grit.repeat.set(.683,.648)
  grit.needsUpdate=true
  const plate=finish(0x575554,.188,.813,{normalMap:grit,normalScale:new T.Vector2(1.472,2.081),anisotropy:.648,anisotropyRotation:1.18,clearcoat:.107,clearcoatRoughness:.176})
  const glaze=peening.clone()
  glaze.repeat.set(1.8,1.73)
  glaze.needsUpdate=true
  m.blue.clearcoatNormalMap=glaze
  m.blue.clearcoatNormalScale.set(.102,.121)
  const white=finish(0x938977,.428,.009,{clearcoat:.222,clearcoatRoughness:.166,emissive:0x1e1a0d})
  const levels=[]
  const resin=finish(0x0a0909,.106,.441,{normalMap:peening,normalScale:new T.Vector2(.482,.443)})
  const nylon=finish(0x100f0e,.178,.348,{normalMap:peening,normalScale:new T.Vector2(.282,.232)})
  const readout=dash(bike,m,renderer)
  const stem=group(bike,[0,.916,-.423])
  const steerAxis=new T.Vector3(0,Math.cos(.398),Math.sin(.398))
  const barMount=group(stem,[0,-.929,.423])
  const handles=[],cloth=gloveMaterials(m,true)
  fairing(bike,m,weave)
  // Tank, headstock, top yoke and steering stem.
  const tank=loft(bike,m.blue,[
    [0,.807,.25,.106,.091],[0,.864,.121,.152,.166],[0,.884,-.081,.199,.165],
    [0,.888,-.177,.225,.158],[0,.884,-.227,.237,.149],[0,.876,-.269,.229,.147],
    [0,.865,-.308,.224,.127],[0,.846,-.336,.197,.097],[0,.814,-.359,.144,.063],
    [0,.791,-.382,.081,.031],[0,.781,-.395,.013,.008]
  ],.778,'z',132,9)
  // Pressed shoulders and the centre crease of the tank change the
  // reflected sky as the rider comes across the bike.
  const surface=tank.geometry.attributes.position
  for(let k=0;k<surface.count;k++){
    const x=surface.getX(k),y=surface.getY(k),z=surface.getZ(k)
    const a=Math.exp(-((z+.241)**2)/.008)*Math.min(1,Math.max(0,(y-.92)*11))
    const seam=.0126*Math.exp(-((x/.041)**2))
    const flank=.008*Math.exp(-((Math.abs(x)-.151)**2)/.00374)
    // The tank flares by the knees and narrows for steering lock.
    const shoulder=smooth(.035,.187,Math.abs(x))*smooth(.806,.951,y)*smooth(-.147,-.288,z)
    surface.setY(k,y+a*(seam+flank)-.018*smooth(.881,1.06,y)+.009*shoulder)
    surface.setZ(k,z-.011*shoulder*smooth(-.379,-.324,z))
  }
  tank.geometry.computeVertexNormals()
  loft(bike,m.blue,[[0,.78,-.217,.167,.071],[0,.778,-.323,.193,.075],[0,.758,-.408,.177,.052],[0,.744,-.451,.094,.027]],.724)
  for(const i of [-1,1]){
    tube(bike,m.black,[[i*.139,.812,-.309],[i*.169,.833,-.349],[i*.139,.819,-.417],[i*.11,.864,-.481]],.021)
    tube(bike,m.alloy,[[i*.081,.813,-.367],[i*.122,.852,-.353],[i*.147,.822,-.388]],.009)
  }
  const axis=group(barMount,[0,.929,-.423])
  axis.rotation.x=.398
  const clamp=group(axis,[0,-.922,.429])
  yoke(clamp,m,plate)
  box(clamp,m.gun,[0,.861,-.439],[.268,.048,.071],.022)
  const stud=(x,z,y,r,h,mat,n=32,r2=r)=>bar(clamp,mat,[x,y,z],[x,y+h,z],r,r2,n)
  const collar=(x,z,y,r,h,mat,n=48,r2=r)=>bar(clamp,mat,[x,y,z],[x,y+h,z],r,r2,n,true)
  const inside=finish(0x080709,.66,.12,{side:T.BackSide})
  const hub=(x,z,y,outer,inner,mat)=>{
    const g=new T.RingGeometry(inner,outer,72,2)
    mesh(clamp,g,mat,[x,y,z]).rotation.x=-Math.PI/2
  }
  const metal=finish(0xeee7dc,.103,.921,{normalMap:peening,normalScale:new T.Vector2(.151,.215)})
  stud(0,-.41,.884,.036,.018,m.gun)
  collar(0,-.41,.898,.024,.026,m.alloy)
  hub(0,-.41,.924,.024,.018,m.steel)
  hub(0,-.41,.925,.0218,.0148,m.alloy)
  collar(0,-.41,.9226,.035,.0018,m.steel,72,.0344)
  hub(0,-.41,.9244,.0344,.022,plate)
  ring(clamp,metal,[0,.9245,-.41],.0327,.00033,'y')
  ring(clamp,m.gun,[0,.9243,-.41],.0285,.00028,'y')
  ring(clamp,m.chrome,[0,.925,-.41],.0219,.0011,'y')
  nut(clamp,metal,0,.925,-.41,34,18,15.7,.134)
  collar(0,-.41,.896,.0085,.045,inside,48,.0091)
  collar(0,-.41,.941,.009,.0008,m.alloy,48,.0104)
  ring(clamp,m.chrome,[0,.9408,-.41],.011,.0011,'y')
  for(let j=0;j<6;j++)ring(clamp,m.steel,[0,.9351-.0011*j,-.41],.009,.00041,'y')
  const forkBody=finish(0xaf7c31,.134,.937)
  const anodised=finish(0xd9a451,.148,.927,{normalMap:peening,normalScale:new T.Vector2(.364,.308),anisotropy:.446,anisotropyRotation:1.57,clearcoat:.413,clearcoatRoughness:.088})
  const knob=finish(0x266dbc,.091,.721,{clearcoat:.723,clearcoatRoughness:.119})
  const screw=finish(0xfff0d7,.134,.899,{normalMap:peening,normalScale:new T.Vector2(.082,.154)})
  for(const i of [-1,1]) {
    const x=i*.111,z=-.429
    for(const [y,r,h,mat] of [[.756,.032,.139,m.black],[.893,.026,.032,plate],[.924,.025,.004,m.gun],
      [.928,.023,.007,forkBody],[.938,.015,.004,forkBody]])stud(x,z,y,r,h,mat,64)
    // Sunk adjuster ring with a convex shoulder and fine turning marks.
    // The top is a shallow conical seat, so the reflection turns around
    // it as the rider banks the bike.
    const shoulder=[[.021,.9275],[.0237,.928],[.0244,.9285],[.0245,.9294],[.0243,.9314],
      [.0232,.9319],[.0233,.9334],[.025,.9337],[.0255,.9344],[.0255,.9367],
      [.024,.9382],[.02355,.9383],[.02362,.9396],[.02308,.94024],[.0218,.94062],
      [.0211,.94078],[.01976,.94122],[.0184,.94104],[.0179,.94081],[.01768,.9399],[.01661,.93989],[.0162,.94047],
      [.0153,.94125],[.0148,.9416],[.0143,.9418],[.013,.94184],[.0124,.9414]]
    const turn=new T.LatheGeometry(shoulder.map(p=>new T.Vector2(...p)),96)
    mesh(clamp,turn,anodised,[x,0,z])
    ring(clamp,forkBody,[x,.932,z],.02356,.00064,'y')
    ring(clamp,m.gold,[x,.9368,z],.0251,.00042,'y')
    ring(clamp,forkBody,[x,.9405,z],.0212,.0003,'y')
    ring(clamp,m.steel,[x,.9399,z],.01696,.00034,'y')
    nut(clamp,anodised,x,.942,z,24,14.75,14.1,.242*i+.14)

    nut(clamp,screw,x,.956,z,19,11.24,4.08,.182*i-.17)
    collar(x,z,.942,.0076,.018,m.steel)
    collar(x,z,.959,.0079,.004,screw,48,.0068)
    collar(x,z,.962,.0068,.0046,knob,48,.006)
    hub(x,z,.9666,.006,.0038,knob)
    collar(x,z,.943,.0037,.024,inside,24)
    for(const [y,r,w,mat] of [[.924,.027,.001,m.gun],[.927,.025,.0007,m.alloy],[.937,.0239,.00046,m.gold],
      [.939,.0235,.00044,anodised],[.941,.015,.00067,forkBody],[.9595,.009,.0007,m.alloy],[.9666,.0052,.00042,knob]]){
      ring(clamp,mat,[x,y,z],r,w,'y')
    }
    for(let j=0;j<8;j++){
      const angle=TAU*j/8+.052*i
      const u=x+.0201*Math.sin(angle),v=z+.0201*Math.cos(angle)
      stud(u,v,.94071,.00155,.00046,m.gun,20)
      stud(u,v,.94117,.00127,.00066,screw,12,.00107)
      ring(clamp,m.chrome,[u,.94183,v],.000926,.00021,'y')
      stud(u,v,.94183,.00068,.00007,m.black,6)
    }
    // Steering head, harness, brake line, ferrules and lever pivots.
    for(const d of [.159,.184,.197,.238]){
      const a=d*i
      bar(barMount,m.gun,[a,.901,-.421],[a+.009*i,.901,-.421],.024,.023,24)
      bar(barMount,m.alloy,[a,.901,-.421],[a+.00194*i,.901,-.421],.0243,.0244,24)
    }
    const bent=(points,r,mat=m.black)=>tube(barMount,mat,points.map(([x,y,z])=>[i*x,y,z]),r,12)
    bent([[.072,.873,-.467],[.124,.85,-.426],[.177,.87,-.389],[.191,.909,-.386],[.196,.927,-.407]],.0063)
    bent([[.105,.819,-.523],[.157,.807,-.44],[.21,.862,-.37],[.212,.901,-.396]],.0052)
    bent([[.13,.861,-.458],[.134,.854,-.404],[.176,.896,-.388],[.176,.914,-.401]],.0074,m.gun)
    for(let k=0;k<5;k++)ring(barMount,k%2?screw:m.black,[i*(.168+k*.0025),.894+k*.0017,-.388-k*.0012],.0076,.00089)
    for(const d of [0,.024]){
      const u=i*(.181+d)
      bar(barMount,m.gun,[u,.919,-.43],[u,.942,-.43],.0091)
      nut(barMount,m.steel,u,.942,-.43,12,6,4.5,.42*i)
      bar(barMount,m.black,[u,.942,-.43],[u,.945,-.43],.003)
    }
    bar(barMount,m.ti,[i*.177,.921,-.411],[i*.194,.934,-.407],.006)
    bar(barMount,m.steel,[i*.105,.887,-.439],[i*.35,.914,-.401],.016,.014)
    bar(barMount,m.black,[i*.24,.908,-.421],[i*.349,.914,-.396],.018)
    const gripEnd=group(barMount,[i*.354,.914,-.397])
    gripEnd.rotation.y=-i*.225
    const collarEnd=(d,r,l,mat,r2=r)=>bar(gripEnd,mat,[i*d,0,0],[i*(d+l),0,0],r,r2,36)
    collarEnd(0,.018,.0043,m.rubber,.0186)
    collarEnd(.0043,.0186,.001,m.rubber,.016)
    collarEnd(.005,.015,.0026,m.steel)
    collarEnd(.0076,.016,.0063,m.gun,.0154)
    collarEnd(.0139,.0154,.004,resin,.012)
    collarEnd(.0179,.012,.0006,m.alloy,.009)
    collarEnd(.0185,.009,.0005,m.black)
    for(const d of [.003,.0085,.0105,.0125])ring(gripEnd,m.black,[i*d,0,0],d>.004?.0156:.0187,.00047)
    weld(gripEnd)
    const pod=group(barMount,[i*.218,.909,-.412])
    pod.rotation.set(i===-1?.377:.282,-i*.202,-i*.192)
    box(pod,resin,[0,0,0],[.046,.064,.054],.009)
    box(pod,nylon,[0,.032,-.002],[.035,.014,.032],.005)
    if(i===1)box(pod,finish(0xd41106,.223,.068,{clearcoat:.98,clearcoatRoughness:.101}),[.003,.009,.031],[.023,.024,.012],.004).rotation.x=-.23
    for(const r of [.178,.196,.245])bar(barMount,m.steel,[i*r,.9,-.418],[i*(r+.007),.9,-.412],.023)
    tube(barMount,m.rubber,[[i*.244,.899,-.421],[i*.212,.909,-.506],[i*.128,.826,-.533],[i*.077,.837,-.514],[i*.072,.875,-.43]],.006)
    const rx=i*(i===1?.149:.139),rz=i===1?-.478:-.482
    const left=i===-1
    const cap=group(barMount,[rx,left?.951:.955,rz])
    cap.rotation.z=i*.133
    cap.rotation.x=left?.019:-.142
    cap.scale.setScalar(left?.962:1.04)
    const can=(y,r,h,mat,n=44,r2=r)=>bar(cap,mat,[0,y,0],[0,y+h,0],r,r2,n)
    can(-.051,.014,.011,m.gun,40,.019)
    can(-.043,.019,.007,white,44,.02)
    const level={value:new T.Vector2()}
    levels.push({level,cap})
    reservoir(cap,level,i,nylon,white)
    can(-.004,.0202,.005,m.rubber)
    can(0,.022,.011,nylon,52,.022)
    can(.011,.0218,.0016,resin,52,.019)
    ring(cap,resin,[0,.011,0],.02076,.0012,'y')
    ring(cap,m.gun,[0,.0124,0],.0177,.00092,'y')
    can(.0125,.0187,.0006,resin)
    for(const [y,r,w,mat] of [[-.036,.0198,.00086,white],[-.024,.0197,.00049,white],[-.003,.02,.001,m.ti],[.003,.022,.00068,m.gun],[.013,.017,.00043,m.steel],[.013,.009,.00046,m.gun]])ring(cap,mat,[0,y,0],r,w,'y')
    for(let k=0;k<42;k++){
      const x=.0219*Math.sin(k*TAU/42),z=.0219*Math.cos(k*TAU/42)
      bar(cap,m.gun,[x,.001,z],[x,.01,z],.00057,.00057,6)
    }
    for(const d of [-1,1]){
      bar(cap,m.steel,[.012*d,.013,.004*d],[.012*d,.0136,.004*d],.00165)
      bar(cap,m.rubber,[.012*d,.0136,.004*d],[.012*d,.0137,.004*d],.0009,.0009,6)
    }
    weld(cap)
    tube(barMount,m.black,[[rx,.903,rz],[i*.184,.899,-.47],[i*.192,.925,-.446],[i*.188,.93,-.409]],.0071)
    tube(barMount,left?m.black:m.steel,[[i*.11,.887,-.464],[i*.117,.916,-.502],[i*.127,.921,-.499],[rx,.919,rz]],.0041)
    bar(barMount,m.gun,[i*.118,.921,rz],[i*.146,.921,rz],.0066)
    bar(barMount,m.chrome,[i*.126,.921,rz],[i*.13,.921,rz],.007)
    tube(barMount,m.rubber,[[i*.219,.93,-.421],[i*.206,.943,-.445],[i*.18,.929,-.469],[i*.176,.917,-.466]],.0041)
    if(left){
      box(pod,forkBody,[0,.038,-.002],[.026,.004,.024],.002)
      box(pod,m.gun,[0,.04,-.002],[.026,.006,.024],.002)
      box(pod,m.black,[0,.043,-.002],[.019,.002,.021],.001)
      box(pod,anodised,[0,.044,-.002],[.015,.006,.017],.002).rotation.set(.112,.15,-.327)
      box(pod,metal,[0,.047,-.001],[.012,.003,.014],.0009).rotation.set(.112,.15,-.327)
      for(const s of [-1,1]) {
        bar(pod,m.gold,[s*.0106,.042,-.0102],[s*.0106,.0435,-.0102],.00155)
        bar(pod,m.gun,[s*.0106,.0435,-.0102],[s*.0106,.0437,-.0102],.00087,.00087,6)
      }
      bar(pod,m.steel,[0,-.004,.024],[0,-.004,.039],.013)
      bar(pod,metal,[0,-.004,.039],[0,-.004,.041],.0096)
      ring(pod,m.gun,[0,-.004,.041],.0103,.00098,'z')
    }else{
      bar(barMount,m.black,[i*.196,.929,-.409],[i*.196,.945,-.409],.013,.01)
      bar(barMount,m.steel,[i*.196,.944,-.409],[i*.196,.948,-.409],.008,.006,6)
      box(pod,m.gun,[0,.038,-.001],[.03,.01,.03],.003)
      box(pod,m.gun,[0,.043,-.001],[.022,.002,.02],.001)
      tube(pod,m.steel,[[-.007,.044,.001],[-.006,.044,-.005],[.002,.044,-.003],[.006,.044,-.005]],.00068)
      tube(pod,m.steel,[[-.006,.044,.003],[.003,.044,.005],[.005,.044,.002]],.00058)
    }
    weld(pod)
    for(const d of [-1,1])bar(pod,m.steel,[d*.013,.019,.027],[d*.013,.019,.03],.0029,.0029,6)
    const lever=group(barMount,[i*.202,.911,-.452])
    box(barMount,m.gun,[i*.198,.91,-.442],[.029,.024,.044],.006)
    bar(barMount,m.steel,[i*.202,.898,-.452],[i*.202,.925,-.452],.007)
    bar(barMount,m.black,[i*.202,.925,-.452],[i*.202,.926,-.452],.003,.003,6)
    const end=[i*.148,-.019,left?-.012:-.032]
    const blade=tube(lever,m.alloy,[[0,0,0],[i*.034,0,left?-.03:-.024],[i*.103,-.012,left?-.022:-.016],end],.006)
    ball(lever,m.chrome,end,[.01,.01,.01])
    const hand=glove(barMount,m,cloth,i,[i*.303,.909,-.411],true)
    const squeeze=!left&&brakeFingers(hand,lever,blade.geometry.parameters.path,m,cloth)
    handles.push({hand,lever,squeeze})
  }
  box(bike,m.black,[0,.748,-.54],[.388,.14,.122],.026)
  box(bike,m.rubber,[0,.751,-.682],[.343,.147,.082],.02)
  for(const i of [-1,1]) {
    tube(bike,m.rubber,[[i*.218,.852,-.592],[i*.198,.802,-.58],[i*.153,.786,-.536],[i*.124,.843,-.51],[i*.119,.865,-.414]],.01)
    tube(bike,m.steel,[[i*.167,.823,-.508],[i*.146,.781,-.5],[i*.089,.789,-.527],[i*.085,.863,-.574]],.006)
    tube(bike,m.gun,[[i*.225,.807,-.432],[i*.222,.881,-.542],[i*.185,.88,-.585],[i*.096,.848,-.558]],.009)
  }
  weld(clamp)
  weld(barMount)
  weld(bike)
  return b=>{
    readout(b)
    // Fork dive follows longitudinal load with the springs' phase lag.
    // In a coordinated turn the free surface banks with the machine.
    const residual=b.lean*.239+.013*b.rollRate
    for(const {level,cap} of levels){
      level.value.set(residual-cap.rotation.z,(b.dive+b.rock)*10.68+cap.rotation.x)
    }
    stem.quaternion.setFromAxisAngle(steerAxis,-b.bar)
    for(const {hand,lever,squeeze} of handles){
      const reach=.51*b.shoulders+.49*b.hips
      hand.rotation.y=.398*reach
      hand.rotation.z=-b.lean*.106+.54*b.surge
      if(squeeze){
        hand.rotation.x=-b.gas*.268+b.brake*.12-.191*reach
        lever.rotation.y=-b.brake*.19
        squeeze()
      }else hand.rotation.x=-.205+.068*b.brake+.077*reach
    }
  }
}
