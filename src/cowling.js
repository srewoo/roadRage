import * as T from 'three'
import {TAU,canvasMap,grid} from './geometry.js'
import {rng} from './track.js'
import {cloudLight,sunFilter} from './daylight.js'
import {mesh,tube,bar,finish,surroundings,controls,overStem,probeReflection,exteriorReflection,shutterPath} from './model.js'

// Radius tightens at the shoulders. The top and bottom rails meet at
// the mounting ears, where the screen overlaps the painted glass fibre.
function arc(u,v){
  const t=2*u-1,r=Math.abs(t)
  const y=.868+.114*r*r-.013*Math.sin(3.14*r)**2-.017*Math.exp(-(((r-.31)/.084)**2))
  const z=-.689+.182*r**1.92+.07*(r*r-r**5)
  const crown=1.074-.091*t*t
  // The mould turns outwards at the base and sweeps back to the lip.
  const depth=.126*(v-v**5)*(.54+2.11*r**8)*(1-r*r)
  return [.262*t,y+(crown-y)*v,z+(-.56+.053*t*t-z)*v-depth]
}

function residue(){
  const random=rng(716)
  return canvasMap(1536,640,(c,w,h)=>{
    function speck(x,y,r,tint){
      c.fillStyle=tint
      c.beginPath()
      c.ellipse(x,y,r,r*(.37+random()*.7),random()*TAU,0,TAU)
      c.fill()
    }
    for(let j=0;j<5824;j++){
      const x=random()*w,y=random()*h
      const r=.236+random()**12*2.43
      speck(x,y,r,random()<.37?'#644c34aa':'#fff6e7bb')
    }
    // Small radiating marks, bits of trapped grit and longer streaks
    // drawn out by air flowing up and around the bubble.
    for(const [u,v,size] of [[.102,.418,19],[.277,.36,7.8],[.237,.532,4.3],[.81,.25,13],
      [.909,.385,6],[.532,.801,4.5],[.382,.527,3.1],[.548,.232,6.1],[.872,.405,3.2],[.132,.427,5]]){
      const x=w*u,y=h*v,dir=(u-.5)*1.56
      c.save()
      c.translate(x,y)
      c.rotate(dir)
      const r=size*.912
      for(let k=0;k<124;k++){
        const a=random()*TAU
        const d=r*random()**3*(k<75?2.3:7.1)
        const px=d*Math.cos(a),py=d*Math.sin(a)*.69
        const radius=(.49+r*.318)*random()**3+.333
        speck(px,py,radius,k%4?'#f1e3bf86':'#45281a92')
        if(k%6===0){
          c.beginPath();c.moveTo(px,py);c.lineTo(px+random()*5,py-6-random()**2*r*3)
          c.strokeStyle='#fff0c62d';c.lineWidth=.51+random()*1.18;c.stroke()
        }
      }
      speck(-r*.33,-r*.28,.58*r,'#fffde7da')
      speck(r*.22,r*.27,.42*r,'#452612b7')
      c.restore()
    }
    for(let j=0;j<414;j++){
      const x=random()*w,y=random()*h
      c.strokeStyle=j%2?'#fffde837':'#1415121d';c.lineWidth=random()*.87+.26
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+random()*56-23,y+36,x+7+random()*59,y+random()*174)
      c.stroke()
    }
    for(let j=0;j<291;j++){
      const u=random()*.767+4.231,v=random()*.087
      c.beginPath();c.arc((.384+.281*random())*w,(1.632+.438*random())*h,530+random()*481,u,u+v)
      c.lineWidth=.411+random()*.866
      c.strokeStyle=j%4?'#fafffd2d':'#fffeca65';c.stroke()
    }
  })
}

// This glass moves with the bike. Composite it after integrating motion in
// the road behind it, preserving a sharp glint even over moving asphalt.
export function screenGlass(depth,direction){
  const screen=new T.Scene()
  const pane=new T.Mesh(grid(180,64,(b,u,v)=>{
    const r=Math.abs(2*u-1),drop=Math.min(1,v/.144)
    const t=Math.max(0,(v-.144)/.856)
    const p=arc(u,t)
    // Clear tabs overlap the mounting rail, with a small rounded
    // return on the camera side of each rubber grommet.
    const reach=(1-drop)*(.003+.001*r*r+.008*Math.exp(-(((r-.916)/.064)**2)))
    p[1]-=reach
    p[2]+=reach*(.421+.56*drop)+.0038*(1-drop*drop)
    b.vertex(p,[1,1,1],u,t-reach/Math.max(.036,.206-.205*r*r))
  }),new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{...sunFilter,roadDepth:{value:depth},grime:{value:residue()},surroundings,controls,overStem,shutterPath,toSun:{value:direction}},
    vertexShader:`varying vec3 eye,face;
      varying vec2 st;
      void main(){
        face=mat3(modelMatrix)*normal;
        vec4 p=modelViewMatrix*vec4(position,1.);
        eye=p.xyz*mat3(viewMatrix);
        st=uv;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:cloudLight+`uniform highp samplerCube surroundings, controls;
      uniform vec3 toSun,overStem;
      ${exteriorReflection}
      ${probeReflection}
      layout(location=1) out highp vec4 deflection;
      uniform highp sampler2D roadDepth,grime;
      varying vec3 eye,face;
      varying vec2 st;
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy);
        if(gl_FragCoord.z>texelFetch(roadDepth,p,0).r+.000021)discard;
        vec3 ray=normalize(eye);
        vec3 n=faceforward(normalize(face),ray,normalize(face));
        float x=st.x*2.-1.;
        float span=.213-.205*x*x;
        float delta=(1.-st.y)*span;
        // A rounded bead has a finite projected thickness even where the
        // sheet turns almost edge-on at the fasteners.
        float footprint=length(vec2(dFdx(delta),dFdy(delta)));
        delta/=max(1.,.76*footprint*float(textureSize(roadDepth,0).y));
        float base=st.y*span;
        vec2 q=vec2(st.x,max(0.,st.y)*(1.-.7*x*x)+x*x*.54);
        vec4 dust=texture2D(grime,q);
        // Trace the offset between the two faces of a 3.2 mm bubble.
        // The polished, thicker edge turns the rays towards the road.
        float rolled=1.-smoothstep(.0007,.0117,delta);
        float mount=smoothstep(.34,.864,abs(x));
        float apron=1.-smoothstep(-.001,.0023,base);
        float seat=1.-smoothstep(.001,.009+.007*mount,base)*(1.-.711*apron);
        vec3 across=normalize(cross(n,dFdx(eye)));
        vec3 lensN=normalize(n+across*(.81*rolled-.62*seat));
        vec3 bent=refract(ray,lensN,1./1.58);
        vec3 travel=bent*(.0032+.003*seat+.0012*mount)/max(.67,abs(dot(bent,lensN)));
        vec3 localRay=mat3(viewMatrix)*eye;
        vec3 outRay=localRay+mat3(viewMatrix)*travel;
        vec2 uvShift=outRay.xy/max(.01,-outRay.z)-localRay.xy/max(.01,-localRay.z);
        // At the second surface the ray has moved along both principal
        // curves. Use the normal derivatives of the actual mould to
        // find the angle at exit, including the turn into the fasteners.
        vec3 dx=dFdx(eye),dy=dFdy(eye);
        float a=dot(cross(dx,dy),n);
        vec3 slope=(dFdx(n)*dot(cross(travel,dy),n)+dFdy(n)*dot(cross(dx,travel),n))
                   *sign(a)/max(1.e-9,abs(a));
        vec3 outN=normalize(lensN+slope);
        vec3 through=mat3(viewMatrix)*refract(bent,outN,1.58);
        vec2 shift=through.xy/max(.15,-through.z)-localRay.xy/-localRay.z;
        uvShift+=shift*min(.86,(.003+.005*mount)/max(.001,length(shift)));
        deflection=vec4(uvShift*(1.+.86*rolled),0.,1.);
        vec3 refl=reflect(ray,lensN);
        vec3 street=exterior(refl,1.37);
        // A reflected fork cap is only a few hand widths from the
        // bubble. Account for the offset from the steering stem.
        vec3 rel=cameraPosition+eye-overStem;
        vec3 hardware=nearby(controls,rel,refl,street,1.68,.211);
        hardware/=1.+hardware*.48;
        float f=pow(1.-clamp(abs(dot(lensN,ray)),0.,1.),3.23);
        float glint=exp(-pow(abs(delta-.00316)*698.,2.));
        float rim=1.-smoothstep(.0058,.0094,delta);
        float rollR=exp(-pow(abs(delta-.00751)*1212.,2.));
        float blur=1.+37.*dot(fwidth(refl),fwidth(refl));
        float light=sunshine(cameraPosition+eye)*smoothstep(.394,1.56,exterior(toSun,1.8).g);
        float sun=light*pow(max(0.,dot(refl,toSun)),267./blur)/blur;
        // Two acrylic interfaces. A slight change in curvature across
        // the sheet doubles the reflection on the outside of a bend.
        vec3 second=reflect(ray,normalize(outN+.006*across));
        vec3 reflection=mix(street,exterior(second,1.92),.374);
        vec3 transmitted=mix(reflection,hardware,.547+.31*mount);
        float alpha=.335+.347*f+.047*pow(max(st.y,0.),5.);
        vec3 col=vec3(.014,.014,.013)+transmitted*(.073+.166*mount+.304*f)+1.88*sun;
        vec3 edges=vec3(.015,.016,.018)+transmitted*.09+street*.018+glint*(.068+street*.547+hardware*.983)+rollR*.041;
        edges+=vec3(.262,.243,.216)*max(0.,hardware.r-hardware.b);
        col=mix(col,edges,rim*.954);
        alpha=mix(alpha,.739,rim*.791);
        float ear=smoothstep(.649,.979,abs(x))*(1.-.43*st.y);
        float band=max(seat,.581*ear);
        // A thick clear flange seats the upper bolts. The return bends
        // towards the sky and picks up a narrow image of the controls.
        vec3 returnRay=reflect(ray,normalize(n+across*(.34+.22*st.y)));
        vec3 lip=nearby(controls,rel,returnRay,exterior(returnRay,1.38),1.21,.22);
        // Keep the very bright reflection of the fork adjusters in
        // the narrow return. A face-on view transmits most of the light.
        float angle=pow(1.-abs(dot(n,ray)),3.);
        lip*=((.113+.283*angle)*(.46+.54*light))/(1.+.24*max(lip.g,lip.r));
        col+=ear*(lip+.234*street*pow(1.-max(0.,st.y),3.));
        col+=seat*glint*(.186+hardware*.812);
        col+=band*(transmitted*.244+vec3(.041,.042,.043)+hardware*.174);
        alpha+=band*.081;
        // Rubber behind the clear tab masks the reflected sky.
        col*=1.-.894*apron;
        alpha*=1.-.482*apron;
        // Fine scuffs light up as they pass into sun. Dried specks
        // nearer the lip remain visible in ambient skylight.
        float incidence=light*abs(dot(n,toSun));
        float flash=light*pow(max(0.,dot(refl,toSun)),18.);
        float mark=min(1.,dust.a*(.872+1.13*incidence+.922*flash));
        float sky=textureLod(surroundings,vec3(0.,1.,0.),5.1).g;
        vec3 grit=dust.rgb*(.192+.231*min(sky,1.2)+1.43*incidence+1.69*flash);
        // Fine abrasion scatters the solar reflection over a wider angle
        // than the undamaged acrylic. It disappears as the sun is occluded.
        col+=vec3(1.,.91,.74)*flash*(.062+.32*dust.a);
        col=mix(col,grit,mark);
        alpha=mix(alpha,1.,mark);
        gl_FragColor=vec4(col,min(1.,alpha));
      }`
  }))
  screen.add(pane)

  // Polished return. A half-round section turns towards the cockpit at
  // the shoulders, where the acrylic is thick enough to take the bolts.
  const lip=new T.Mesh(grid(384,36,(b,u,v)=>{
    const at=t=>new T.Vector3(...arc(Math.max(0,Math.min(1,t)),1))
    const along=at(u+.001).sub(at(u-.001)).normalize()
    const up=at(u).sub(new T.Vector3(...arc(u,.62))).normalize()
    const across=along.clone().cross(up).normalize()
    up.crossVectors(across,along)
    const r=Math.abs(u*2-1),a=TAU*v
    const radius=(.0032+.00665*r**6)
    const q=at(u).addScaledVector(up,radius*(Math.cos(a)-.67)).addScaledVector(across,radius*.88*Math.sin(a))
    b.vertex(q.toArray(),along.toArray(),u,v)
  }),new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:pane.material.uniforms,
    vertexShader:'attribute vec3 color; varying vec3 beadAxis;\n'+pane.material.vertexShader.replace(
      'face=mat3(modelMatrix)*normal;','face=mat3(modelMatrix)*normal; beadAxis=mat3(modelMatrix)*color;'),
    fragmentShader:cloudLight+`uniform highp samplerCube surroundings,controls;
      ${exteriorReflection}
      uniform highp sampler2D roadDepth,grime;
      uniform vec3 toSun;
      varying vec3 eye,face;
      varying vec2 st;
      varying vec3 beadAxis;
      layout(location=1) out highp vec4 deflection;
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy);
        if(gl_FragCoord.z>texelFetch(roadDepth,p,0).x+.000023)discard;
        vec3 v=normalize(eye);
        vec3 n=faceforward(normalize(face),v,normalize(face));
        vec3 ray=reflect(v,n);
        float f=.083+.84*pow(1.-max(0.,dot(-v,n)),3.2);
        vec3 inner=refract(v,n,1./1.58);
        // Environment seen through the cylinder on its way back out.
        vec3 leaving=normalize(2.*inner-v);
        // The cylindrical edge spans only a few pixels. Each one
        // reflects a much wider part of the world than the flat sheet.
        float lod=clamp(log2(103.*length(fwidth(ray))),2.1,5.67);
        vec3 street=exterior(ray,lod);
        vec3 instrument=textureLod(controls,ray,lod).rgb;
        vec3 through=textureLod(controls,leaving,max(2.36,lod-1.)).rgb;
        vec3 glint=mix(instrument,street,.474);
        float light=max(glint.r,glint.g);
        glint*=.766+.441*smoothstep(.397,1.294,light);
        // Reflection off the cylindrical cross-section is narrow along
        // the rim but fans out across it. Integrate the solar disc over
        // that fan, allowing trees and houses to interrupt the streak.
        vec3 h=normalize(toSun-v);
        float axis=dot(normalize(beadAxis),h);
        float spread=1.-abs(dot(h,n));
        float unshaded=sunshine(cameraPosition+eye)*smoothstep(.517,1.93,exterior(toSun,1.6).g);
        float sun=unshaded*exp(-1630.*axis*axis-14.32*spread);
        float t=2.*st.x-1.;
        vec3 c=vec3(.035,.034,.034)+glint*(.176+.863*f)+through*.063;
        c+=vec3(1.,.954,.893)*sun*5.12;
        c+=vec3(.042,.041,.033)*max(0.,n.y);
        vec2 bend=vec2(mat3(viewMatrix)*inner);
        deflection=vec4(bend*.025,0.,1.);
        gl_FragColor=vec4(c,.694+.188*f+.068*t*t);
      }`
  }))
  pane.add(lip)

  return {screen,pane}
}

export function fairing(bike,m,weave) {
  const rail=(side,u,v)=>{
    const p=arc(.5+side*.5*u,0)
    const x=side*(.262*u+.016*(1-v)*u)
    return [x,p[1]-(.136-.009*u**6)*(1-v),p[2]-.056*(1-v)]
  }
  const resin=finish(0x0f1013,.341,.3,{side:T.DoubleSide,clearcoat:.35,clearcoatRoughness:.237})
  const grommet=finish(0x34363a,.356,.63)
  const lines=Array.from({length:91},(_,j)=>arc(j/90,0))
  tube(bike,resin,lines,.004,12)
  for(const i of [-1,1]){
    // Tinted mounting flange and the exposed, clear return around the ear.
    const flange=(u,v)=>{
      const h=(.008+.029*u*u+.012*Math.sin(1.81*Math.PI*u)**2)*Math.min(1.,Math.sqrt(10*(1-u)))
      const q=arc(.5+i*.5*u,v*Math.min(.71,h/(.204-.197*u*u)))
      q[2]-=.006+.002*Math.sin(v*Math.PI)
      return q
    }
    const rim=grid(72,14,(b,u,v)=>b.vertex(flange(u,v),[1,1,1],u,v))
    const shaded=finish(0x09257c,.194,.292,{side:T.DoubleSide,clearcoat:.62,clearcoatRoughness:.071})
    mesh(bike,rim,shaded)
    tube(bike,shaded,Array.from({length:60},(_,j)=>flange(j/59,1)),.00138)
    const inner=grid(72,14,(b,u,v)=>b.vertex(rail(i,u,v),[1,1,1],u,v))
    mesh(bike,inner,weave)
    // Mould the wing between the painted upper bead and the cut-out
    // above the lever. Both edges meet the screen rail and fold forward
    // beneath the grip. Keep the clearance through full steering travel.
    const curve=points=>new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    const path=curve([arc(.5+.5*i,0),
      [i*.281,.969,-.507],[i*.323,.945,-.512],[i*.351,.928,-.517],
      [i*.378,.901,-.516],[i*.388,.881,-.518],[i*.393,.855,-.523],
      [i*.391,.828,-.532],[i*.378,.802,-.547],
      [i*.344,.772,-.561],[i*.302,.735,-.581]
    ])
    const hem=curve([rail(i,1,0),
      [i*.266,.855,-.563],[i*.277,.886,-.561],[i*.295,.896,-.557],
      [i*.313,.899,-.558],[i*.328,.888,-.559],[i*.341,.867,-.56],
      [i*.349,.831,-.559],[i*.349,.8,-.56],
      [i*.333,.766,-.568],[i*.302,.735,-.581]
    ])
    const wingAt=(u,v)=>{
      const q=path.getPoint(u).lerp(hem.getPoint(u),v)
      const bend=Math.sin(v*Math.PI)*Math.sin(u*Math.PI)
      q.x+=i*.004*bend
      q.y+=.006*bend
      q.z-=.017*bend
      return q.toArray()
    }
    const wing=grid(58,28,(b,u,v)=>b.vertex(wingAt(u,v),[1,1,1],u,v))
    mesh(bike,wing,weave)
    // The duct liner continues below the lever recess towards the fork.
    const liner=grid(56,12,(b,u,v)=>{
      const q=hem.getPoint(u)
      const depth=.249*(1.-.98*Math.min(1,(u/.282)**2))+.021*Math.max(0,u-.616)
      b.vertex([q.x*(1-.24*v)-i*.107*(1-u)**3,q.y-v*depth,
        q.z-depth*((.35+.36*u)*v+.135*Math.sin(Math.PI*v))],[1,1,1],u,v)
    })
    mesh(bike,liner,weave)
    tube(bike,m.blue,Array.from({length:42},(_,j)=>wingAt(.76*j/41,0)),.00458,24)
    tube(bike,resin,Array.from({length:19},(_,j)=>wingAt(.76+.24*j/18,0)),.0046,18)
    tube(bike,resin,Array.from({length:48},(_,j)=>wingAt(j/47,1)),.0032)
    for(const [u,r] of [[.274,.0044],[.584,.0045],[.923,.0087]]){
      const [x,y,z]=arc(.5+i*.5*u,.012)
      bar(bike,m.black,[x,y-.008,z-.009],[x,y,z],r*1.43,r*1.02)
      bar(bike,grommet,[x,y-.004,z],[x,y+.004,z+.004],r*1.21,r)
      bar(bike,m.steel,[x,y+.002,z+.0025],[x,y+.0038,z+.0045],r*1.178,r*1.107)
      bar(bike,m.chrome,[x,y+.004,z+.004],[x,y+.007,z+.005],r*1.041,r*.78,36)
      bar(bike,m.gun,[x,y+.007,z+.005],[x,y+.0073,z+.0053],r*.37,r*.37,6)
    }
  }
}
