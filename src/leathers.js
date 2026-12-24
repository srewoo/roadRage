import * as T from 'three'
import {TAU,grid,canvasMap} from './geometry.js'
import {smooth,mix,rng} from './track.js'
import {mesh,finish} from './model.js'

function emblem(c,x,y,w,h) {
  c.save()
  c.translate(x,y)
  c.scale(w,h)
  for(const [r,color] of [[1,'#2b1014'],[.96,'#dbcaba'],[.88,'#171617']]){
    c.fillStyle=color
    c.beginPath();c.ellipse(0,0,r,r,0,0,TAU);c.fill()
  }
  c.fillStyle='#f4f0ec'
  c.fill(new Path2D('M-.68 .38 L.07 -.63 L.31 -.35 L.08 -.37 L-.14 .07 L.21 -.08 L.32 -.31 L.73 .38 L.42 .38 L.27 .12 L-.18 .24 L-.28 .38Z'))
  c.restore()
}

// Pattern pieces share borders. Piping and raised seams are carried into
// the tangent-space normal map, including the bellows above the knee.
function suitMap(kind,{number,kit}) {
  const random=rng(2488)
  const map=canvasMap(1024,1536,(c,w,h)=>{
    const apex=number===27,orange=number===8
    const red=apex?'#a10b1a':orange?kit.paint:kit.dark
    const scarlet=apex?'#b90318':orange?'#ed4d07':kit.paint
    const white=apex?'#d4d0c5':kit.accent,black=number===64?'#0a1727':'#0d0e10'
    const panel=(path,tint,weight=1)=>{
      const p=new Path2D(path)
      c.fillStyle=tint;c.fill(p)
      c.lineWidth=13*weight;c.strokeStyle='#0d000732';c.stroke(p)
      c.lineWidth=7*weight;c.strokeStyle='#0e0305a2';c.stroke(p)
      c.lineWidth=3.65*weight;c.strokeStyle=apex?'#612229b4':'#17212b95';c.stroke(p)
      c.lineWidth=1.44*weight;c.strokeStyle=apex?'#f2ab96ab':'#e6e2d9a6'
      c.setLineDash([7,6]);c.stroke(p);c.setLineDash([])
    }
    const pleats=(x,y,span,interval,count,shift)=>{
      for(let i=0;i<count;i++){
        const yy=y+interval*i
        c.beginPath();c.moveTo(x,yy);c.bezierCurveTo(x+span*.25,yy+shift-26,x+span*.77,yy-20,x+span,yy+shift)
        for(const [w,tint] of [[interval*.77,'#08050a84'],[interval*.55,'#ac363736'],[2.3,'#ffdddc73']]) {
          c.strokeStyle=tint;c.lineWidth=w;c.stroke()
        }
      }
    }
    c.fillStyle=red;c.fillRect(0,0,w,h)
    if(kind==='arm'){
      panel('M-7 0H256Q301 249 232 511L298 899L201 1539H-7Z',black)
      panel('M726 -10H1034V1547H728L683 960L769 712L734 466Z',black)
      panel('M367 -10 Q252 278 310 476L429 694Q479 790 407 912L271 1536H185L277 853L235 346L292 -10Z',scarlet)
      panel('M204 26Q530 69 847 21L746 340Q568 196 292 376Z',white)
      panel('M342 357Q451 247 591 259L728 309L677 442Q522 455 386 433Z',red)
      pleats(244,226,158,10,15,15)
      if(apex)emblem(c,490,365,102,41)
      else{
        panel(orange?'M220 361L760 273L746 385L264 462Z':'M270 231L745 310L688 432L322 364Z',orange?black:kit.paint,.73)
        c.textAlign='center'
        c.font='italic 900 81px Arial';c.fillStyle=orange?white:black
        c.fillText(number,510,381)
      }
      panel('M503 435Q524 497 503 576L479 697L440 822L444 1243L550 1234L594 889L579 734L601 577Q626 495 633 448Z',white,.75)
      panel('M291 410L404 663L318 800L274 695Z','#321b20',.55)
      panel('M563 931L628 803L714 922L656 1251L577 1228Z',scarlet,.72)
      panel('M606 719Q661 661 707 699L749 856L710 944Q637 1014 571 943L610 854Z',apex?'#610814':red,.79)
      pleats(227,477,178,13,13,7)
      pleats(657,391,104,9,8,13)
      panel('M23 1204L617 1236L1010 1158V1540H23Z',black)
    } else if(kind==='leg'){
      panel('M-8 -8H284L358 709L307 1302H-8Z',black)
      panel('M742 -6H1032V1544H704L626 763L729 380Z',black)
      panel('M238 56L622 1Q629 246 696 538L573 639L395 588Z',scarlet)
      panel('M245 84L414 109L420 477L377 544L315 398Z',apex?'#84101a':red)
      panel('M410 286L434 268L456 482L430 512Z',white,.68)
      panel('M626 2L861 69L778 540L666 498Z',red)
      panel('M672 164L839 150L728 419L682 348Z',white,.58)
      // Stretch gusset around the seat, stitched into the thigh panel.
      panel('M-6 -5H1034V262L857 283Q607 199 487 256L314 357L229 417L-6 342Z','#30191d')
      panel('M334 324Q521 182 696 220L777 277Q593 218 442 313Z',apex?'#770710':red,.75)
      pleats(279,68,397,11,15,-18)
      panel('M284 539Q540 457 748 561L729 707Q517 583 295 724Z',apex?'#88101b':red)
      pleats(319,549,399,10,15,-1)
      panel('M341 699Q493 584 679 717L642 907Q529 944 423 867Z',apex?'#910516':red)
      panel('M270 886L383 807Q552 955 709 798L795 849L740 1053H308Z',scarlet)
      panel('M-7 1012L293 929Q505 1028 711 943L1030 1009V1540H-7Z',black)
      panel('M374 969L694 951L730 1152Q565 1210 474 1128L368 1073Z',apex?'#990714':red)
      panel('M312 957Q413 957 512 963L488 1148L260 1132Z','#1b161a',.59)
      // A padded cuff and articulated shin guard sit over the leathers.
      panel('M-8 1135H1032V1545H-8Z','#101114')
      panel('M205 1145Q476 1188 845 1143L821 1193Q540 1304 395 1247L225 1219Z','#bbb7b1',.62)
      panel('M458 1177L651 1169L620 1214L407 1219Z','#171619',.5)
      pleats(172,1259,347,17,8,12)
      panel('M556 1233L753 1198L736 1367L608 1433L500 1393L520 1318Z','#24252a',.62)
      panel('M490 1307L595 1256L693 1252L635 1310L517 1342Z','#c0bbb2',.59)
      panel('M535 1307L600 1271L641 1269L607 1294Z','#211e20',.47)
    } else {
      for(let i=0;i<2;i++){
        c.save()
        if(i){c.translate(w,0);c.scale(-1,1)}
        panel('M-6 -8H398L296 536L339 1001L171 1422H-6Z',black)
        panel('M102 2L316 64L307 568L261 837L183 436Z','#30282a')
        panel('M184 299Q329 569 358 990L300 1178L233 820Z',red)
        panel('M289 491L309 440L351 828L354 1049L318 910Z',white,.57)
        panel('M129 1437L219 856L365 904L502 1112L517 1545H108Z',white)
        panel('M145 1258L184 946Q256 826 322 915L305 1064Q219 1055 198 1279Z',scarlet)
        pleats(212,907,98,9,15,-14)
        panel('M40 560L230 524L264 883L175 919Z','#151518')
        pleats(219,658,64,14,12,-29)
        c.restore()
      }
      panel('M302 201Q489 145 706 198L706 414Q512 324 319 416Z',apex?'#760816':red)
      pleats(346,241,325,16,8,7)
      panel('M350 406Q510 323 676 405L635 971Q506 1038 383 970Z',apex?'#ac091c':red,.72)
      panel('M328 497Q313 801 399 958L393 994Q261 869 328 497Z',black,.61)
      panel('M696 497Q711 801 625 958L631 994Q763 869 696 497Z',black,.61)
      panel('M358 1393Q374 1083 510 941Q652 1081 688 1393Z',red)
      panel('M282 838Q471 990 733 854L807 1356L687 1489Q516 1294 337 1498L214 1377Z',white,.79)
      panel('M405 889Q515 924 618 886C572 974 561 1096 582 1449Q515 1417 437 1451C451 1125 448 994 405 889Z',apex?'#a6111c':red,.58)
      panel('M229 712Q333 812 389 943L279 1168L209 1127Z',apex?'#870212':red,.76)
      panel('M795 712Q691 812 635 943L745 1168L815 1127Z',apex?'#870212':red,.76)
      // Bellows open out behind the shoulders, where the armholes
      // pull forward. Leave the centre pad and its binding smooth.
      pleats(271,855,94,12,17,36)
      pleats(660,891,94,12,17,-36)
      pleats(355,391,312,10,13,3)
      if(apex)emblem(c,512,733,84,71)
      else{
        // Sew the race bib into the back hump. Its UVs run up from
        // the waist, so the number turns with the tucked rider.
        if(orange){
          panel('M315 784L692 572L717 681L303 901Z',black)
          panel('M308 912L713 695L724 769L313 982Z',white,.58)
          panel('M313 1067L705 852L701 945L322 1151Z',kit.paint,.61)
        }else{
          panel('M299 1064L512 898L729 1064L680 802L512 634L348 803Z',kit.paint)
          panel('M355 1060L512 962L673 1060L663 1013L512 916L365 1013Z',white,.65)
          panel('M232 845L326 746L418 935L279 1074Z',kit.paint)
          panel('M792 845L698 746L606 935L745 1074Z',kit.paint)
        }
        c.save();c.translate(512,735);c.scale(.85,-1)
        c.textAlign='center';c.textBaseline='middle';c.font='italic 1000 199px Arial'
        c.strokeStyle=black;c.lineWidth=18;c.lineJoin='round'
        c.strokeText(number,-4,0,226);c.fillStyle=white;c.fillText(number,-4,0,226)
        c.restore()
      }
      c.save();c.translate(514,552);c.scale(1,-1)
      c.font='900 italic 43px Arial';c.fillStyle='#f8f2e6';c.textAlign='center';c.fillText(apex?'APEX':orange?'FORGE':'TIDE',0,0)
      c.restore()
    }
    for(let j=0;j<128;j++)for(let i=0;i<86;i++){
      if(i>32&&i<55)continue
      c.fillStyle='#0f000457';c.beginPath();c.arc(i*12+(j%2)*6,j*12,2.2,0,TAU);c.fill()
    }
    for(let j=0;j<64000;j++){
      c.fillStyle=random()<.5?'#12080318':'#f4e8c71a'
      c.fillRect(random()*w,random()*h,1+random()*5,1+random()*2)
    }
  })
  map.flipY=false
  return map
}


// Combine the photographed leather grain with relief from the cut edges,
// stitching and perforations. Work in the same UV space as each garment
// so these features follow the folds as the rider moves.
function embossed(hide,panel,kind) {
  const w=panel.image.width,h=panel.image.height
  const ink=panel.image.getContext('2d').getImageData(0,0,w,h).data
  const height=new Float32Array(w*h)
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d')
  const span=kind==='back'?2:1
  // Preserve the scale of the grain around the body as well as along
  // the sleeves. The panels, stitching and folds have a separate scale.
  const columns=span,rows=kind==='leg'?3:2
  for(let i=0;i<columns;i++)for(let j=0;j<rows;j++)
    ctx.drawImage(hide.image,Math.round(w*i/columns),Math.round(h*j/rows),
      Math.round(w*(i+1)/columns)-Math.round(w*i/columns),Math.round(h*(j+1)/rows)-Math.round(h*j/rows))
  const image=ctx.getImageData(0,0,w,h)
  const p=image.data
  for(let j=0;j<height.length;j++){
    const i=j*4
    height[j]=.9*ink[i]+.407*ink[i+1]+.247*ink[i+2]
  }
  for(let y=4;y<h-4;y++){
    for(let x=4;x<w-4;x++){
      const j=x+y*w,i=j*4
      const dx=height[j-1]-height[j+1]+.57*(height[j-4]-height[j+4])
      const dy=height[j-w]-height[j+w]+.57*(height[j-4*w]-height[j+4*w])
      const grainStrength=.0161-.0047*smooth(63,184,ink[i+1])
      const nx=(p[i]-127.5)*grainStrength+dx*.0032
      const ny=(p[i+1]-127.5)*grainStrength+dy*.0032
      const grain=(p[i+2]-251)*.681
      const inv=127/Math.sqrt(1+nx*nx+ny*ny)
      p[i]=128+inv*nx;p[i+1]=128+inv*ny;p[i+2]=128+inv
      // Smooth, dyed panels polish at the high points. Stitching,
      // perforations and the darker stretch inserts stay rough.
      const lacquer=smooth(29,202,ink[i])*(1-.38*smooth(61,211,ink[i+1]))
      const insert=kind==='back'?smooth(144,241,Math.abs(x-w*.5))*(1-smooth(901,1120,y))
        :kind==='leg'?smooth(423,525,y)*(1-smooth(719,829,y)):0
      p[i+3]=194-99*lacquer+31*insert-grain*lacquer
        +Math.min(48,.133*(Math.abs(dx)+Math.abs(dy)))
    }
  }
  const grain=new T.DataTexture(new Uint8Array(image.data.buffer),w,h)
  grain.generateMipmaps=true
  grain.magFilter=T.LinearFilter
  grain.minFilter=T.LinearMipmapLinearFilter
  grain.needsUpdate=true
  grain.anisotropy=12
  return grain
}
export function leather(m,kind){
  const map=suitMap(kind,m)
  const grain=embossed(m.hide.normalMap,map,kind)
  const relief=kind==='leg'?1.035:1.147
  const suit=finish(m.number===27?0xaaa5a0:0xc7c7c4,kind==='leg'?.896:kind==='back'?.94:.822,0,{map,normalMap:grain,
    normalScale:new T.Vector2(relief,relief),specularIntensity:kind==='leg'?.59:kind==='back'?.64:.681})
  const compile=suit.onBeforeCompile
  suit.onBeforeCompile=shader=>{
    compile(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      'float roughnessFactor=roughness*texture2D(normalMap,vNormalMapUv).a;')
  }
  return suit
}
function updateNormals(g,segments){
  const normal=g.attributes.normal
  const p=g.attributes.position.array,n=normal.array
  // Each grid cell has corners A B across the row and D C below.
  // Share the four position reads across ABC and ACD. The two writes
  // to the common diagonal retain the original Float32 rounding order.
  const stride=(segments+1)*3
  n.fill(0)
  for(let row=0;row<p.length-stride;row+=stride){
    for(let a=row;a<row+stride-3;a+=3){
      const b=a+3,d=a+stride,c=d+3
      const ax=p[c]-p[b],ay=p[c+1]-p[b+1],az=p[c+2]-p[b+2]
      const bx=p[a]-p[b],by=p[a+1]-p[b+1],bz=p[a+2]-p[b+2]
      const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx
      n[a]+=x;n[a+1]+=y;n[a+2]+=z
      n[b]+=x;n[b+1]+=y;n[b+2]+=z
      n[c]+=x;n[c+1]+=y;n[c+2]+=z
      const dx=p[d]-p[c],dy=p[d+1]-p[c+1],dz=p[d+2]-p[c+2]
      const cx=p[a]-p[c],cy=p[a+1]-p[c+1],cz=p[a+2]-p[c+2]
      const u=dy*cz-dz*cy,v=dz*cx-dx*cz,w=dx*cy-dy*cx
      n[a]+=u;n[a+1]+=v;n[a+2]+=w
      n[c]+=u;n[c+1]+=v;n[c+2]+=w
      n[d]+=u;n[d+1]+=v;n[d+2]+=w
    }
  }
  // The deformed positions are hot in cache. Bound them here instead
  // of scanning each sleeve and trouser leg twice again for a sphere.
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity
  for(let i=0;i<n.length;i+=3){
    x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i])
    y0=Math.min(y0,p[i+1]);y1=Math.max(y1,p[i+1])
    z0=Math.min(z0,p[i+2]);z1=Math.max(z1,p[i+2])
    const x=n[i],y=n[i+1],z=n[i+2]
    const scale=1/(Math.sqrt(x*x+y*y+z*z)||1)
    n[i]=x*scale;n[i+1]=y*scale;n[i+2]=z*scale
  }
  g.boundingBox??=new T.Box3()
  g.boundingSphere??=new T.Sphere()
  g.boundingBox.min.set(x0,y0,z0)
  g.boundingBox.max.set(x1,y1,z1)
  g.boundingBox.getBoundingSphere(g.boundingSphere)
  normal.needsUpdate=true
  const a=new T.Vector3(),b=new T.Vector3()
  for(let j=0;j<normal.count;j+=segments+1){
    a.fromBufferAttribute(normal,j).add(b.fromBufferAttribute(normal,j+segments)).normalize()
    normal.setXYZ(j,a.x,a.y,a.z)
    normal.setXYZ(j+segments,a.x,a.y,a.z)
  }
}

const shape={
  arm:[[-.255,.083,.113],[-.18,.087,.121],[-.08,.089,.12],[0,.092,.114],
    [.13,.087,.1],[.35,.074,.086],[.48,.071,.078],[.66,.069,.073],
    [.8,.066,.064],[.94,.068,.066],[1,.068,.069],[1.12,.064,.063],
    [1.24,.066,.061],[1.46,.062,.057],[1.67,.053,.048],[1.88,.043,.042],[2,.039,.035]],
  leg:[[-.19,.052,.059],[-.1,.092,.082],[0,.109,.101],[.13,.112,.114],
    [.35,.107,.115],[.53,.094,.106],[.77,.081,.086],[.94,.080,.092],[1,.084,.092],
    [1.14,.073,.079],[1.27,.073,.075],[1.36,.078,.08],[1.47,.076,.079],
    [1.487,.085,.088],[1.527,.086,.088],[1.597,.080,.084],[1.61,.076,.08],
    [1.72,.071,.076],[1.88,.062,.067],[2.07,.047,.048]]
}
function profile(knots,t){
  const j=knots.findIndex(row=>row[0]>=t)
  if(j<1)return knots[j===0?0:knots.length-1].slice(1)
  const [u,x,y]=knots[j-1],[v,w,h]=knots[j]
  const r=(t-u)/(v-u)
  return [mix(x,w,r),mix(y,h,r)]
}
const bell=(x,w)=>Math.exp(-((x/w)**2))
function wrinkles(t,a,leg){
  const b=t+.037*Math.cos(a*2+.56)+.032*Math.sin(a*4.75+6*t)
  const c=Math.sin(46*b+.68*Math.cos(24*t+a))+.336*Math.cos(87*b-2.8*a)+.179*Math.cos(137*b+5*a)
  const fold=.0078*c*(.91*bell(t-.816,.18)+.709*bell(t-1.21,.198)+(leg?.101:.273)*bell(t-.284,.17))
  const concertina=leg?bell(t-.68,.088)*smooth(.25,.8,Math.cos(a)):bell(t-.52,.18)*bell(a+1.2,.45)
  const ribs=.0038*concertina*Math.sin(188*t+3*Math.cos(a))
    +(leg?.0028*bell(t-1.73,.102)*Math.sin(t*242+.89*Math.sin(a)):0)
  const seam=.0014*Math.exp(-((Math.sin(a*2.9+Math.sin(t*4.5))/.17)**2))
  // Over the elbow slider the hide is in tension. The slack folds
  // into the crook of the arm as it closes over the tank.
  const slack=leg?1:.312+.639*smooth(.26,-.633,Math.sin(a))
  const crease=leg?0:(.0068*bell(t-.812-.063*Math.cos(4*a),.031)
    -.0031*bell(t-1.202+.031*Math.sin(5*a),.056))*smooth(.613,-.21,Math.sin(a))
  const pull=leg?0:.00274*Math.cos(49*b+1.05*Math.sin(15*t-2*a))*bell(t-.544,.169)
    +.00236*Math.sin(57*b-5*a)*bell(t-1.438,.211)
  return fold*slack+pull-crease+ribs+seam+.00044*Math.sin(18*a+3*t)*Math.sin(31*t-11*a)
}

// Each garment is one continuous skin. Section frames turn gradually
// around the joint. Cloth on the inner radius compresses into the bend.
export function limb(frame,material,side,kind) {
  const leg=kind==='leg',profileRows=shape[kind]
  const n=64,h=172,rows=[]
  const g=grid(n,h,(b,u,v,j,k)=>{
    const t=mix(profileRows[0][0],profileRows.at(-1)[0],v)
    const angle=(u-.5)*TAU,cos=Math.cos(angle),sin=Math.sin(angle)
    const [w,d]=profile(profileRows,t),raise=wrinkles(t,angle,leg)
    if(!j)rows.push({t,points:new Float64Array(4*(n+1))})
    // The slack panels in the crook of the arm bunch up as the
    // elbow closes. The outer seam and protective cup stay taut.
    const slack=leg?0:raise*bell(t-1,.385)*smooth(.492,-.54,sin)
    rows[k].points.set([(w+raise)*cos,(d+raise)*sin,slack*cos,slack*sin],4*j)
    b.vertex([0,t,0],[1,1,1],u,v)
  })
  const pos=g.attributes.position,vertices=pos.array
  pos.setUsage(T.StreamDrawUsage)
  g.attributes.normal.setUsage(T.StreamDrawUsage)
  mesh(frame,g,material)
  const a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3(),radial=new T.Vector3(),bin=new T.Vector3(),q=new T.Vector3()
  const axis=new T.Vector3(),inside=new T.Vector3(),out=new T.Vector3()
  const seam=new T.Vector3(),top=new T.Vector3(),back=new T.Vector3()
  return (root,hinge,end,jacket)=>{
    if(!leg){
      // Sew the top of each sleeve into the jacket. The armhole stays
      // on the rib cage while the deltoid follows the moving upper arm.
      seam.set(side*.102,1.125,-.059).applyMatrix4(jacket)
      top.setFromMatrixColumn(jacket,1)
      back.setFromMatrixColumn(jacket,2).multiplyScalar(side)
    }
    a.set(root[0]-hinge[0],root[1]-hinge[1],root[2]-hinge[2]).negate()
    b.set(end[0]-hinge[0],end[1]-hinge[1],end[2]-hinge[2])
    // Wrap the leather around the elbow with a circular fillet tangent
    // to both bones. Its inner seam has much less distance to cover.
    const angle=leg?0:a.angleTo(b),radius=.082
    const inset=radius*Math.tan(.5*angle)
    const bunch=1.02*smooth(1.45,2.13,angle)-.655
    const upper=a.length(),lower=b.length()
    axis.copy(a).normalize()
    inside.copy(b).addScaledVector(axis,-axis.dot(b)).normalize()
    let j=0
    for(const {t,points} of rows){
      const r=t-1,along=r*(r<0?upper:lower)
      if(leg){
        d.copy(a).lerp(b,smooth(.744,1.256,t)).normalize()
        const blend=bell(r,.134)*.049
        q.set(...hinge).addScaledVector(a,Math.min(r,0)-blend).addScaledVector(b,Math.max(r,0)+blend)
      }else if(Math.abs(along)<inset){
        const turn=angle*(.5+.5*along/inset)
        const u=Math.sin(turn),v=Math.cos(turn)
        d.copy(axis).multiplyScalar(v).addScaledVector(inside,u)
        q.set(...hinge).addScaledVector(axis,radius*u-inset).addScaledVector(inside,radius*(1-v))
        out.copy(axis).multiplyScalar(u).addScaledVector(inside,-v)
      }else{
        d.copy(r<0?a:b)
        q.set(...hinge).addScaledVector(d,r)
        d.normalize()
      }
      bin.set(0,d.z*side,-d.y*side).normalize()
      radial.crossVectors(bin,d)
      // Ease the thigh into the seat of the suit. The padded outer
      // seam continues towards the belt instead of ending on the hip.
      if(leg&&t<.25){
        const tuck=smooth(.25,-.19,t)
        q.x-=side*.047*tuck
        q.y-=.018*tuck
      }
      if(!leg&&t<.31){
        const weight=smooth(.31,-.207,t)
        q.lerp(seam,weight)
        radial.lerp(top,weight).normalize()
        bin.lerp(back,weight)
        bin.addScaledVector(radial,-bin.dot(radial)).normalize()
      }
      const shell=leg||Math.abs(along)>=inset?0:.032*(1-(along/inset)**2)**3
      const padX=shell*radial.dot(out),padY=shell*bin.dot(out)
      const rx=radial.x,ry=radial.y,rz=radial.z,bx=bin.x,by=bin.y,bz=bin.z
      const qx=q.x,qy=q.y,qz=q.z
      for(let k=0;k<points.length;k+=4){
        const x=points[k]+bunch*points[k+2],y=points[k+1]+bunch*points[k+3]
        const pad=Math.max(0,x*padX+y*padY)*14
        vertices[j++]=qx+x*rx+y*bx+out.x*pad
        vertices[j++]=qy+x*ry+y*by+out.y*pad
        vertices[j++]=qz+x*rz+y*bz+out.z*pad
      }
    }
    pos.needsUpdate=true
    updateNormals(g,n)
  }
}

export function creaseBack(g){
  const {position:p,uv,normal}=g.attributes
  const a=new T.Vector3(),d=new T.Vector3()
  for(let j=0;j<uv.count;j++){
    const v=uv.getY(j),u=uv.getX(j),angle=(u-.5)*TAU
    const t=v+.014*Math.cos(4*angle+v*12)+.03*Math.sin(2*angle-v*6)
    const waist=(.0047*Math.cos(t*103)+.0021*Math.sin(131*t+angle*4))*bell(v-.325,.098)
    const pull=v+.032*Math.cos(angle*3.9+7.5*v)+.041*Math.sin(angle*2.1-8*v)
    const shoulderFold=bell(Math.abs(angle)-1.21,.39)*bell(v-.587,.096)
    const ribsAtArm=.0034*Math.sin(176*v-4.6*Math.cos(2*angle))*shoulderFold
    const ripple=.0029*bell(v-.517,.139)*Math.sin(74*pull+3*angle)*bell(angle,1.96)
    const depth=waist+ribsAtArm+ripple
    const ribs=.00287*Math.sin(284*v+3*Math.cos(angle))*bell(v-.288,.065)*bell(angle,.941)
    a.fromBufferAttribute(p,j).addScaledVector(d.fromBufferAttribute(normal,j),depth+ribs)
    // Foam aero hump under the leather, running up to the nape.
    const pad=bell(angle,.541)*bell(v-.672,.134)
    const shoulder=bell(Math.abs(angle)-.889,.436)*bell(v-.678,.137)
    // The jacket curves back into the hip panel. Ease the lower waist
    // around the upper thigh where the rider folds forwards.
    a.x*=1.-.091*bell(v-.302,.145)
    a.z+=.019*bell(v-.218,.181)*Math.sin(angle)**2
    a.y+=.094*pad+.041*shoulder
    a.z+=.049*pad+.021*shoulder-.026*bell(v-.421,.178)*bell(angle,1.08)
    p.setXYZ(j,a.x,a.y,a.z)
  }
  updateNormals(g,88)
}

