import * as T from 'three'
import {smooth} from './track.js'
import {canvasMap,grid,vec} from './geometry.js'
import {cloudLight,sunFilter} from './daylight.js'
import {mesh,bar,box,finish,tube,loft,ring,surroundings,bodywork as tankProbe,overTank,skyDir,group,weld,shutterPath,exteriorReflection,probeReflection} from './model.js'

// Interpolating a net of section curves lets neighbouring laminates share a
// flange. x is measured out from the chassis, negative z points to the nose.
const curve=points=>new T.CatmullRomCurve3(points.map(vec),false,'catmullrom',.477)
function skin(frame,mat,side,sections,project,form) {
  const rails=sections.map(curve)
  const n=88,h=13*(sections.length-1),columns=[]
  for(let j=0;j<=n;j++){
    columns.push(new T.CatmullRomCurve3(rails.map(c=>c.getPoint(j/n)),false,'catmullrom',.44))
  }
  const geo=grid(n,h,(b,u,v,j)=>{
    const {x,y,z}=columns[side>0?j:n-j].getPoint(v)
    const uv=project?project(y,z):[u,v]
    b.vertex([(form?form(y,z):x)*side,y,z],[1,1,1],...uv)
  })
  // Faces can run from the sill up or the brow down. Orient the
  // laminate before baking occlusion and applying the shadow offset.
  const normals=geo.attributes.normal
  let outward=0
  for(let j=0;j<normals.count;j++)outward+=normals.getX(j)*side
  if(outward<0){
    const index=geo.index.array
    for(let j=0;j<index.length;j+=3)[index[j],index[j+2]]=[index[j+2],index[j]]
    geo.computeVertexNormals()
  }
  mesh(frame,geo,mat)
}

function flankLivery(m) {
  const map=canvasMap(2048,1280,(c,w,h)=>{
    c.fillStyle='#97000d'
    c.fillRect(0,0,w,h)
    const stripe=(p,fill)=>{c.fillStyle=fill;c.fill(new Path2D(p))}
    stripe('M0 0H2048V104L187 1040H0Z','#860516')
    stripe('M0 1014L1773 91L1899 51L0 1085Z','#b00213')
    stripe('M0 890L1100 190L1402 62L0 992Z','#17171c')
    stripe('M0 879L1210 149L1331 113L0 914Z','#8f0a14')
    stripe('M176 1178L1327 848L1221 973L0 1265Z','#7c0611')
    stripe('M621 829L725 526Q740 481 792 478L1217 435Q1231 434 1217 495L1157 809Q1152 847 1128 851L637 863Q612 863 621 829Z','#760918')
    if(m.number!==27){
      const {paint,accent,dark}=m.kit
      c.fillStyle=paint;c.fillRect(0,0,w,h)
      stripe('M0 0H2048L0 873Z',dark)
      stripe('M0 858L2048 0V88L0 932Z',accent)
      stripe('M0 948L2048 119V153L0 990Z',dark)
      stripe('M534 890L681 422L1347 391L1181 855Z',dark)
      c.fillStyle=dark;c.fillRect(1540,887,417,189)
      c.fillStyle=accent;c.font='italic 900 111px Arial'
      c.fillText(m.number===8?'FORGE':'TIDE',1561,1023,374)
    }
    c.translate(905,817)
    c.transform(.909,-.04,-.182,1.,0,0)
    c.fillStyle=m.number===27?'#c7c9d2':m.kit.accent
    c.font='900 463px Arial';c.textAlign='center'
    c.fillText(m.number,0,0)
    c.resetTransform()
    c.save()
    c.translate(950,1010);c.rotate(-.225)
    c.fillStyle='#f5f2df';c.fillRect(-92,-32,184,64)
    c.font='italic 1000 47px Arial';c.fillStyle='#080b0c';c.fillText(m.number===8?'V / 4':m.number===64?'R / 3':'R / 4',0,18)
    c.restore()
  })
  return finish(0x94a0a2,.168,.213,{map,side:T.DoubleSide,clearcoat:.964,clearcoatRoughness:.061})
}
function tail(chassis,m,trim){
  loft(chassis,m.suede,[[0,.8,.498,.117,.025],[0,.779,.408,.158,.047],[0,.752,.227,.151,.051],[0,.775,.083,.111,.04],[0,.79,.052,.082,.019]],.63)
  const subframe=group(chassis,[0,.773,.329])
  subframe.rotation.x=-.044
  const frame=group(subframe,[0,-.773,-.329])
  loft(frame,trim,[[0,.896,.773,.026,.027],[0,.878,.746,.091,.05],[0,.82,.645,.106,.084],[0,.766,.499,.112,.071],[0,.717,.218,.126,.061]],.62)
  const map=canvasMap(2048,640,(c,w,h)=>{
    c.fillStyle=m.kit.paint;c.fillRect(0,0,w,h)
    c.fillStyle=m.number===27?'#880419':m.kit.dark
    c.fill(new Path2D('M0 0 H2048 V235 L1024 72 L0 235Z'))
    c.fillStyle='#fbefe7'
    c.fill(new Path2D('M0 26L1024 75L2048 26V48L1024 80L0 48Z'))
    if(m.number!==27){
      c.fillStyle=m.kit.dark
      c.fill(new Path2D(m.number===8?'M88 126H596L720 520H155Z M1960 126H1452L1328 520H1893Z':'M0 323L1024 109L2048 323V540L1024 349L0 540Z'))
      c.fillStyle=m.kit.accent
    }
    c.font='italic 1000 351px Arial'
    c.textAlign='center'
    c.fillText(m.number,1571,468,305)
    c.fillText(m.number,418,468,305)
    c.fillStyle=m.number===27?'#5f0012':m.kit.dark;c.fill(new Path2D('M0 635 L1024 536L2048 635Z'))
  })
  const paint=finish(0xb6b9b7,.244,.127,{map,clearcoat:.641,clearcoatRoughness:.152})
  // Broad seat cowl. The flanks roll inwards into the undertray, leaving
  // the race numbers on the angled faces and a narrower lower edge.
  const hump=loft(frame,paint,[
    [0,.908,.861,.00001,.00001],[0,.906,.859,.066,.031],
    [0,.893,.848,.104,.055],[0,.874,.828,.137,.079],
    [0,.867,.782,.164,.082],[0,.853,.729,.175,.087],
    [0,.843,.663,.171,.084],[0,.831,.562,.157,.074],
    [0,.823,.471,.143,.061],[0,.804,.407,.134,.058],[0,.753,.22,.096,.024]
  ],.443,'z',96,7)
  const {position,uv}=hump.geometry.attributes
  for(let i=0;i<uv.count;i++){
    let x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const waist=Math.max(0,Math.min(1,(.877-y)*9))
    x*=1-.161*waist
    const side=Math.abs(x)
    y-=side*side*1.083
    if(m.number!==27){
      const tip=smooth(.57,.86,z)
      // A high, tapered single seat and a flatter, broad short tail.
      x*=1+tip*(m.number===8?-.15:.083)
      y+=tip*(m.number===8?.038:-.012)
      z+=tip*(m.number===8?.042:-.021)
    }
    position.setXYZ(i,x,y,z)
    uv.setXY(i,.496+x*(2.132+1.86*(.816-z)),.5+(y-.899+.213*side+.234*(.817-z))*5.18)
  }
  hump.geometry.computeVertexNormals()
  const panel=finish(0x101013,.488,.124,{normalMap:m.suede.normalMap,normalScale:new T.Vector2(.47,.42)})
  for(const side of [-1,1]){
    tube(frame,m.gun,[[.071,.85,.829],[.116,.809,.779],[.14,.779,.704],[.141,.758,.61],[.126,.758,.511]].map(([x,y,z])=>[side*x,y,z]),.0035)
    tube(frame,m.black,[[side*.113,.777,.59],[side*.104,.728,.454],[side*.121,.715,.232]],.018)
    tube(frame,m.gun,[[side*.077,.806,.683],[side*.129,.787,.573],[side*.136,.757,.447],[side*.132,.745,.276]],.009)
  }
  // A removable close-out panel under the upswept lip, with a recessed
  // housing and quarter-turn fasteners at all four corners.
  loft(frame,panel,[[0,.839,.852,.063,.009],[0,.829,.847,.074,.032],
    [0,.827,.819,.092,.049],[0,.806,.769,.092,.053],[0,.796,.715,.102,.053],
    [0,.779,.649,.118,.043],[0,.76,.543,.12,.036]],.548,'z',64,7)
  const well=group(frame,[0,m.number===8?.843:.813,m.number===8?.877:m.number===64?.827:.843])
  well.rotation.x=.254
  box(well,m.suede,[0,0,0],[.126,.069,.019],.008)
  box(well,panel,[0,0,.009],[.114,.061,.009],.004)
  for(let j=0;j<3;j++)box(well,m.rubber,[0,.014-.012*j,.013],[.061,.004,.004],.002).rotation.x=-.47
  for(const i of [-1,1])for(const d of [-1,1]){
    bar(well,m.steel,[i*.049,.019*d,.012],[i*.049,.019*d,.015],.0041)
    bar(well,m.black,[i*.049,.019*d,.015],[i*.049,.019*d,.0155],.00187,.00187,6)
  }
  weld(well)
}
function nose(frame,m,trim,inside){
  // Each side of the intake turns in towards the headstock. A swept
  // return flange connects the painted brow and the bubble screen.
  const enamel=finish(m.number===27?0x790212:m.kit.paint,.127,.267,{side:T.DoubleSide,clearcoat:1,clearcoatRoughness:.067})
  const metal=finish(0x171719,.165,.597,{side:T.DoubleSide})
  const glassPoint=(u,v)=>{
    const t=(u-.5)*Math.PI
    const a=Math.cos(t),s=Math.sin(t)
    const curve=Math.sin(Math.PI*v)
    const rake=(1-a)**1.78
    const x=(.187-.023*v+.008*curve+.028*rake)*s
    const y=1.013-.184*a+v*(.044+.328*a)+.042*curve*a-.006*rake
    const z=-.52-.413*a+v*(.036+.281*a)-.045*curve*a-.007*rake
    return [x,y,z]
  }
  const rimPoint=(u,v)=>glassPoint(.5+.5*(1-u),v)
  const leftRight=[0,.17,.33,.5,.67,.835,1]
  const top=leftRight.map(u=>rimPoint(u,.213-.001*u))
  const underside=[[.234,.987,-.507],[.24,.988,-.556],[.229,.958,-.676],[.19,.907,-.798],
    [.129,.835,-.896],[.076,.797,-.936],[.0001,.782,-.955]]
  const lip=[[.225,.962,-.498],[.234,.961,-.559],[.218,.917,-.684],[.185,.847,-.807],
    [.127,.774,-.913],[.058,.729,-.941],[.0001,.708,-.947]]
  const cheek=[[.255,.751,-.402],[.247,.764,-.554],[.227,.777,-.659],[.212,.774,-.743],
    [.182,.764,-.813],[.132,.729,-.893],[.047,.709,-.917]]
  const skirt=[[.242,.698,-.407],[.236,.706,-.557],[.202,.703,-.68],[.179,.702,-.763],
    [.154,.694,-.824],[.092,.681,-.873],[.018,.673,-.89]]
  const sideBlade=leftRight.map((_,j)=>{
    const q=cheek[j]
    return [q[0]-.031,q[1]+.012,q[2]+.009]
  })
  for(const i of [-1,1]){
    const path=points=>points.map(([x,y,z])=>[i*x,y,z])
    const insideLip=lip.map(([x,y,z])=>[x*.914,y+.002,z+.02])
    const rolled=lip.map(([x,y,z])=>[x+.0012,y+.003,z-.001])
    const tips=top.map(([x,y,z])=>[x+.006,y-.003,z-.004])
    skin(frame,enamel,i,[insideLip,lip,rolled,underside,tips,top])
    skin(frame,metal,i,[top,top.map(([x,y,z])=>[x*.948,y-.011,z+.011])])
    const duct=insideLip.map(([x,y,z],j)=>[x*.657,y+.002-.01*j,z+.056])
    skin(frame,inside,i,[insideLip,duct])
    const sill=[[.206,.742,-.404],[.153,.709,-.459],[.133,.704,-.555],[.128,.707,-.791],[.141,.723,-.827],[.107,.739,-.89],cheek[6]]
    skin(frame,inside,i,[sideBlade,sill])
    skin(frame,metal,i,[sill,duct])
    tube(frame,trim,path([[.143,.798,-.43],[.153,.844,-.503],[.168,.876,-.617],[.144,.821,-.746]]),.033)
    tube(frame,metal,path([[.109,.883,-.453],[.18,.891,-.495],[.182,.835,-.604],[.186,.819,-.717]]),.008)
    tube(frame,enamel,path(sideBlade.slice(0,5)),.004)
    tube(frame,metal,path([[.073,.913,-.491],[.144,.955,-.553],[.18,.977,-.536],[.19,.999,-.531]]),.013)
    tube(frame,metal,path([[.187,.998,-.53],[.187,.991,-.539],[.195,.979,-.571],[.174,.94,-.687]]),.015)
    skin(frame,enamel,i,[sideBlade,cheek,skirt,skirt.map(([x,y,z])=>[x-.041,y+.005,z+.03])])
    const bridge=[
      [.187,.784,-.786],[.17,.786,-.837],[.131,.762,-.892],[.092,.729,-.921],[.06,.717,-.93],[.034,.708,-.936],[.0001,.696,-.936]
    ]
    const joined=[...cheek.slice(3),[.039,.695,-.904],[.018,.695,-.907],[.0001,.694,-.91]]
    skin(frame,enamel,i,[joined,bridge,lip.slice(3)])
    tube(frame,trim,path(insideLip),.0039)
    tube(frame,metal,path([[.213,.966,-.5],[.21,.962,-.517],[.193,.939,-.547],[.188,.895,-.662],[.134,.844,-.815]]),.011)
    tube(frame,metal,path([[.215,.971,-.507],[.177,.959,-.526],[.146,.912,-.61],[.111,.884,-.699]]),.016)
    tube(frame,metal,path([[.184,.946,-.51],[.143,.922,-.486],[.09,.906,-.453]]),.01)
    // A narrow gasket under the screen follows the curvature of the
    // painted return. The outside of the acrylic laps over the gasket.
    const edge=Array.from({length:41},(_,j)=>rimPoint(j/40,.239))
    const band=Array.from({length:41},(_,j)=>rimPoint(j/40,.324-.039*j/40))
    skin(frame,enamel,i,[top.map(([x,y,z])=>[x+.0008,y-.008,z-.003]),edge,band])
    tube(frame,trim,path(band),.0041,10)
    // The small fasteners pierce both the clear blade and the return.
    for(const t of [.022,.114,.24,.387]){
      const [x,y,z]=rimPoint(t,.255)
      bar(frame,metal,[i*(x-.016),y,z+.003],[i*(x+.009),y,z-.006],.0073,.006,24)
      bar(frame,m.chrome,[i*(x+.008),y,z-.005],[i*(x+.011),y,z-.008],.005,.005,20)
      bar(frame,m.gun,[i*(x+.011),y,z-.008],[i*(x+.012),y,z-.009],.0027,.0027,6)
    }
    // Instrument stays, steering adjusters and wire runs inside the fairing.
    ring(frame,m.alloy,[i*.086,.912,-.451],.028,.003,'y')
    bar(frame,m.steel,[i*.087,.821,-.452],[i*.087,.934,-.452],.029)
    bar(frame,m.gold,[i*.087,.934,-.452],[i*.087,.947,-.452],.021,.019,6)
    bar(frame,m.alloy,[i*.087,.947,-.452],[i*.087,.952,-.452],.011)
    bar(frame,m.black,[i*.087,.952,-.452],[i*.087,.956,-.452],.006)
    tube(frame,metal,path([[.062,.867,-.514],[.124,.966,-.518],[.145,.902,-.454],[.161,.889,-.407]]),.006)
    tube(frame,m.black,path([[.177,.881,-.5],[.137,.919,-.624],[.196,.853,-.611],[.205,.885,-.432]]),.007)
  }
  // The other screen crosses bright water, fence lines and sky at a
  // different velocity. Resolve it with the player's acrylic after exposure.
  const clear=group(frame)
  clear.name='rivalScreen'
  const optical=(rim=false)=>new T.ShaderMaterial({
    transparent:true,blending:T.NoBlending,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{...sunFilter,surroundings,tankProbe,overTank,shutterPath,toSun:{value:skyDir},roadDepth:{value:null},bead:{value:rim}},
    vertexShader:`varying vec3 eye,face;
      varying vec2 st;
      void main(){
        face=mat3(modelMatrix)*normal;
        st=uv;
        vec4 p=modelViewMatrix*vec4(position,1.);
        eye=p.xyz*mat3(viewMatrix);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:cloudLight+`varying vec3 eye,face;
      varying vec2 st;
      uniform highp samplerCube surroundings,tankProbe;
      ${exteriorReflection}
      ${probeReflection}
      uniform highp sampler2D roadDepth;
      uniform vec3 toSun,overTank;
      uniform bool bead;
      layout(location=1) out highp vec4 deflection;
      void main(){
        ivec2 px=ivec2(gl_FragCoord.xy);
        if(gl_FragCoord.z>texelFetch(roadDepth,px,0).r+.000003)discard;
        vec3 v=normalize(eye);
        vec3 n=faceforward(normalize(face),v,normalize(face));
        float f=.081+.752*pow(1.-max(0.,dot(n,-v)),4.);
        vec3 reflected=reflect(v,n);
        vec3 env=exterior(reflected,1.4);
        vec3 rel=cameraPosition-overTank+eye;
        vec3 c=nearby(tankProbe,rel,reflected,env,1.6,.308);
        vec3 inner=refract(v,n,1./1.58);
        vec3 from=mat3(viewMatrix)*eye;
        float thickness=bead?.019:.0037;
        vec3 next=from+mat3(viewMatrix)*inner*thickness/abs(dot(inner,n));
        vec2 bend=next.xy/-next.z-from.xy/-from.z;
        // Across the curved bubble the normal at the far interface
        // turns in the direction of the ray travelling in the acrylic.
        if(!bead){
          vec3 tangent=inner-n*dot(inner,n);
          vec3 outer=normalize(n+tangent*thickness*(2.3+1.45*st.y));
          vec3 through=mat3(viewMatrix)*refract(inner,outer,1.58);
          if(through.z<-.15){
            vec2 delta=through.xy/-through.z-from.xy/-from.z;
            bend+=delta*min(.69,.008/max(.001,length(delta)));
          }
        }
        deflection=vec4(bend,1.,1.);
        float cone=1.+66.*dot(fwidth(reflected),fwidth(reflected));
        float sun=sunshine(cameraPosition+eye)*pow(max(0.,dot(reflected,toSun)),768./cone)/cone;
        float a=f+.216;
        float lip=smoothstep(.961,1.,st.y);
        vec3 hue=mix(c,env,.186)*f+vec3(.005,.008,.013)+vec3(3.9,3.64,3.2)*sun;
        if(bead){
          vec3 through=exterior(normalize(inner*2.-v),2.32);
          hue=.137*through+.284*c+.113*env+vec3(.023,.029,.037)+sun*11.8;
          a=.887;
        }else{
          hue+=lip*(vec3(.129,.144,.158)+.339*c);
          a+=lip*.132;
        }
        gl_FragColor=vec4(hue,a);
      }`
  })
  mesh(clear,grid(108,52,(b,u,v)=>b.vertex(glassPoint(u,v),[1,1,1],u,v)),optical())
  tube(clear,optical(true),Array.from({length:90},(_,j)=>glassPoint(j/89,1)),.00254,18)
  for(const u of [0,1]){
    const side=2*u-1
    // A rubber welt covers the cut end of the screen. The lower half
    // bolts to a short aluminium stay below the rider's sight line.
    const rail=Array.from({length:12},(_,j)=>glassPoint(u,j/11))
    tube(frame,m.black,rail,.0048)
    const tab=rail.slice(0,7).map(([x,y,z])=>[x-side*.006,y-.002,z-.003])
    tube(frame,m.gun,tab,.0098)
    const stay=[tab[4],[side*.182,.989,-.526],[side*.145,.963,-.531],[side*.117,.928,-.505]]
    tube(frame,m.gun,stay,.012)
    for(const v of [.091,.482]){
      const [x,y,z]=glassPoint(u,v)
      bar(frame,m.steel,[x,y,z],[x+side*.008,y,z],.0063,.0054,18)
      bar(frame,m.alloy,[x+side*.008,y,z],[x+side*.009,y,z],.0037,.0037,12)
      bar(frame,m.gun,[x+side*.009,y,z],[x+side*.0094,y,z],.0021,.0021,6)
    }
  }
  for(const i of [-1,1]){
    const dark=finish(0x0a0a0c,.197,.355)
    const block=[i*.148,.912,-.575]
    box(frame,dark,block,[.084,.085,.127],.012).rotation.x=.169
    for(let j=0;j<4;j++){
      const y=.876+j*.016,z=-.531-.013*j
      bar(frame,m.steel,[i*.181,y,z],[i*.198,y,z],.011,.009,14)
      bar(frame,m.alloy,[i*.198,y,z],[i*.201,y,z],.006,.006,6)
      bar(frame,m.black,[i*.201,y,z],[i*.203,y,z],.003,.003,6)
    }
    for(let j=0;j<3;j++){
      const z=-.633-j*.012
      tube(frame,j===0?m.steel:m.gun,[[i*.131,.873,z-.035],[i*.187,.93-j*.017,z],[i*.195,.906-j*.017,-.589],[i*.169,.912-j*.006,-.495]],.004)
    }
    for(const y of [.81,.836,.865])tube(frame,dark,[[i*.162,y,-.58],[i*.183,y,-.635],[i*.15,y-.011,-.793]],.0065)
    bar(frame,m.gold,[i*.143,.951,-.523],[i*.147,.966,-.522],.015,.013,8)
    bar(frame,m.alloy,[i*.147,.966,-.522],[i*.148,.968,-.522],.01,.009,6)
  }
  box(frame,m.black,[0,.924,-.586],[.198,.119,.067],.019).rotation.x=-.69
  bar(frame,m.gun,[-.127,.91,-.476],[.127,.91,-.476],.03)
}
export function bodywork(frame,m,trim){
  const paint=flankLivery(m)
  const inside=finish(0x09090b,.55,.1,{side:T.DoubleSide})
  const lacquer=finish(m.number===27?0x790618:m.kit.dark,.201,.281,{side:T.DoubleSide,clearcoat:1,clearcoatRoughness:.08})
  const rail0=[[.22,.456,.071],[.22,.425,.004],[.22,.393,-.081],[.22,.357,-.196],[.22,.338,-.26],[.21,.352,-.327]]
  const rail1=[[.22,.465,.066],[.22,.459,-.002],[.23,.422,-.129],[.23,.374,-.229],[.22,.35,-.294],[.19,.395,-.348]]
  const rail2=[[.22,.476,.045],[.24,.484,-.109],[.25,.482,-.211],[.25,.49,-.297],[.24,.499,-.364],[.19,.506,-.408]]
  const rail3=[[.21,.506,-.011],[.24,.544,-.152],[.27,.561,-.257],[.26,.592,-.361],[.25,.61,-.449],[.19,.61,-.515]]
  const rail4=[[.22,.555,-.074],[.23,.607,-.192],[.24,.649,-.302],[.24,.678,-.435],[.23,.694,-.547],[.19,.697,-.659]]
  const rail5=rail4.map(([x,y,z])=>[x-.008,y+.009,z-.003])
  // A single pressed surface carries the number across the main fairing.
  // Rolling the front and bottom edges inwards catches a narrow reflection
  // off the ground without introducing a kink across the number itself.
  const flank=(y,z)=>.263-.332*(z+.227)**2-.628*(y-.509)**2
    +.0098*Math.tanh((y-.604+.331*(z+.304))/.021)
    -.018*Math.tanh((.405-y+.246*(z+.164))/.018)
    -.021*smooth(.294,.431,-z)*smooth(.672,.414,y)
  for(const rail of [rail0,rail1,rail2,rail3,rail4,rail5]){
    for(const p of rail)p[0]=flank(p[1],p[2])
  }
  const inner=rail5.map(([x,y,z])=>[x-.068,y-.027,z+.014])
  const inlet=rail1.map(([x,y,z])=>[x-.054,y-.012,z+.01])
  for(const i of [-1,1]){
    const path=points=>points.map(([x,y,z])=>[x*i,y,z])
    skin(frame,paint,i,[rail0,rail1,rail2,rail3,rail4,rail5],(y,z)=>[(.16-z)/.884,(y-.268)/.512],flank)
    skin(frame,lacquer,i,[rail5,inner])
    skin(frame,trim,i,[rail0.map(([x,y,z])=>[x-.03,y-.01,z]),rail0])
    skin(frame,trim,i,[rail0.map(([x,y,z])=>[x-.046,y-.09,z-.034]),inlet,inner])
    skin(frame,trim,i,[rail5,inner.map(([x,y,z])=>[x+.004,y+.027,z+.042]),
      [[.15,.65,.05],[.159,.697,-.115],[.16,.761,-.243],[.171,.798,-.372],[.119,.857,-.53],[.08,.835,-.64]]])
    tube(frame,trim,path([rail0[0],rail1[0],rail2[0],rail3[0],rail4[0]]),.004)
    tube(frame,m.red,path([rail0[5],rail1[5],rail2[5],rail3[5],rail4[5]]),.004)
    // Return the cut edge behind the front wheel, down to the oil tray.
    const leading=[rail0[5],rail1[5],rail2[5],rail3[5],rail4[5]]
    skin(frame,inside,i,[leading,leading.map(([x,y,z])=>[x-.06,y,z+.04])])
    const skirt=[[.118,.146,.322],[.128,.133,.153],[.122,.131,-.03],[.128,.14,-.244],[.124,.156,-.336],[.129,.195,-.357]]
    const splitter=[[.139,.181,.308],[.154,.175,.15],[.156,.172,-.059],[.155,.174,-.254],[.165,.225,-.362],[.143,.349,-.398]]
    const duct=[[.143,.188,.301],[.155,.187,.146],[.16,.195,-.07],[.157,.181,-.242],[.168,.231,-.351],[.137,.34,-.378]]
    // The catch tray turns up behind the sump, inside the link pipe.
    // Only the outside of the lower fairing carries the gloss finish.
    const fold=skirt.map(([x,y,z])=>[x-.021,y-.003,z])
    const keel=skirt.map(([,y,z])=>[0,y-.006,z])
    skin(frame,lacquer,i,[fold,skirt,splitter,duct])
    skin(frame,trim,i,[keel,fold])
    // The heat liner faces the crankcase across the inside of the tray.
    skin(frame,inside,i,[fold,duct.map(([x,y,z])=>[x-.027,y+.021,z]),duct])
    const edge=[keel[0],fold[0],skirt[0],splitter[0],duct[0]]
    skin(frame,trim,i,[edge,edge.map(([x,y,z])=>[x*.895,y+.029,z+.004]),
      [[0,.287,.308],[.074,.292,.308],[.105,.297,.304],[.113,.318,.297],[.124,.341,.284]]])
    skin(frame,inside,i,[duct,duct.map(([x,y,z])=>[x-.06,y+.044,z]),inlet])
    // The undertray kicks back into the black radiator duct and ends in
    // a narrow lip, leaving room for the header and the oil cooler.
    const blade=[
      [[.169,.203,-.182],[.173,.208,-.233],[.171,.227,-.302],[.15,.253,-.368]],
      [[.179,.212,-.191],[.187,.224,-.247],[.184,.235,-.311],[.156,.26,-.371]],
      [[.192,.308,-.231],[.207,.306,-.279],[.204,.31,-.348],[.173,.32,-.365]],
      [[.212,.361,-.169],[.227,.355,-.24],[.221,.349,-.326],[.196,.363,-.344]],
      [[.215,.377,-.159],[.224,.36,-.237],[.222,.351,-.319],[.211,.372,-.336]]
    ]
    skin(frame,lacquer,i,blade)
    skin(frame,inside,i,[blade[0],blade[0].map(([x,y,z])=>[x-.039,y+.022,z+.009])])
    skin(frame,inside,i,[blade.map(row=>row[0]),blade.map(([[x,y,z]])=>[x-.042,y,z+.013])])
    tube(frame,m.red,path(blade[4]),.0031)
    tube(frame,m.black,path([[.163,.187,-.109],[.158,.209,-.221],[.158,.226,-.269],[.139,.259,-.355]]),.012)
    tube(frame,m.ti,path([[.117,.218,-.143],[.15,.246,-.15],[.17,.29,-.186],[.167,.317,-.214]]),.009)
    tube(frame,m.steel,path([[.112,.336,-.103],[.156,.298,-.161],[.169,.293,-.21],[.144,.302,-.236]]),.012)
    for(const [x,y,z] of [[flank(.459,.018),.459,.018],[flank(.657,-.428),.657,-.428],[.148,.157,-.087],[.163,.194,-.29],[.147,.161,.072]]){
      bar(frame,m.gun,[i*(x-.004),y,z],[i*(x+.003),y,z],.007)
      bar(frame,m.chrome,[i*(x+.003),y,z],[i*(x+.004),y,z],.005,.005,8)
      bar(frame,m.gun,[i*(x+.004),y,z],[i*(x+.005),y,z],.002,.002,6)
    }
  }
  // The top of the fuel cell has indents for the rider's elbows.
  const lacquerTank=finish(m.number===27?0x500009:m.kit.dark,.141,.271,{specularIntensity:.281,clearcoat:.504,clearcoatRoughness:.051})
  const tank=loft(frame,lacquerTank,[[0,.788,.157,.05,.048],[0,.812,.104,.135,.093],[0,.839,.021,.175,.139],
    [0,.821,-.084,.189,.142],[0,.811,-.203,.187,.145],[0,.817,-.262,.171,.138],
    [0,.812,-.348,.142,.121],[0,.82,-.413,.111,.068],[0,.796,-.425,.083,.032]],.897,'z',128,11)
  const body=tank.geometry.attributes.position
  for(let j=0;j<body.count;j++){
    const x=body.getX(j),y=body.getY(j),z=body.getZ(j)
    const scallop=Math.exp(-(((z+.063)/.122)**2+((y-.79)/.092)**2))
    const crease=Math.exp(-(((z+.174)/.137)**2+((Math.abs(x)-.104)/.043)**2))
    const elbow=Math.exp(-(((z+.146)/.147)**2+((y-.863)/.083)**2))
    const sleeve=Math.exp(-(((z+.076)/.165)**2+((Math.abs(x)-.114)/.088)**2))
    body.setX(j,x*(1-.138*scallop)*(1-.121*elbow))
    const relief=.063*sleeve*smooth(.018,.069,Math.abs(x))*smooth(.784,.912,y)
    body.setY(j,y+.149*Math.max(0,y-.839)*crease-relief)
  }
  tank.geometry.computeVertexNormals()
  ring(frame,m.gun,[0,.956,-.204],.049,.007,'y')
  bar(frame,m.steel,[0,.951,-.204],[0,.959,-.204],.046)
  tail(frame,m,trim)
  const bonnet=group(frame,[0,-.062,0])
  nose(bonnet,m,trim,inside)
  weld(bonnet)
}

