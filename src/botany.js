import * as T from 'three'
import {canvasMap,TAU} from './geometry.js'
import {rng} from './track.js'

// The scans contain individual leaves and blades, each with its own mask.
// Assemble small fans of stems with the leaf bases attached to the twigs.
function cutouts(rgb,alpha){
  const atlas=document.createElement('canvas')
  const w=atlas.width=rgb.image.width,h=atlas.height=rgb.image.height
  const c=atlas.getContext('2d',{willReadFrequently:true})
  c.drawImage(alpha.image,0,0)
  const mask=c.getImageData(0,0,w,h).data
  c.drawImage(rgb.image,0,0)
  const pix=c.getImageData(0,0,w,h)
  for(let i=0;i<mask.length;i+=4)pix.data[i+3]=mask[i]
  c.putImageData(pix,0,0)
  return atlas
}

function atlas(draw){
  return canvasMap(2048,2048,c=>{
    for(let i=0;i<4;i++){
      c.save()
      c.translate(i%2*1024,Math.floor(i/2)*1024)
      c.beginPath();c.rect(3,3,1018,1018);c.clip()
      draw(c,i)
      c.restore()
    }
  })
}

const leafShapes=[[4,2,67,187],[77,7,80,177],[168,14,61,155],[242,19,68,154],[322,2,67,195]]
const nettles=[[190,2,139,222],[319,119,118,177],[97,178,131,180],[344,8,69,157]]
const blades=[[4,5,66,454],[70,119,23,306],[169,107,25,240],[306,81,88,341],[421,12,38,453]]
function leaf(c,source,shape,x,y,length,tilt,span){
  const [u,v,w,h]=shape
  const k=source.width/470
  c.save()
  c.translate(x,y)
  c.rotate(tilt)
  c.drawImage(source,u*k,v*k,w*k,h*k,-span/2,-length,span,length)
  c.restore()
}

function sprays(source,hedge,open=false){
  const rand=rng(hedge?607:796)
  const noise=()=>rand()*2-1
  const shapes=hedge?nettles:leafShapes
  return atlas((c,variant)=>{
    const shrub=!!hedge
    // Keep gaps between sprays so the shadows below retain individual leaves.
    const bloom=shrub&&variant>0
    function floret(x,y,d){
      c.save()
      c.translate(x,y);c.rotate(rand()*TAU)
      c.fillStyle=rand()<.34?'#fda902':'#ffd414'
      c.beginPath();c.ellipse(0,-d,d*.85,d*1.28,noise(),0,TAU);c.fill()
      c.fillStyle='#ffec77'
      c.beginPath();c.ellipse(d*.77,0,d*.67,d*.45,-.56,0,TAU);c.fill()
      c.fillStyle='#d6770a'
      c.beginPath();c.ellipse(0,d*.36,d*.61,d*.45,.7,0,TAU);c.fill()
      c.restore()
    }
    function twig(x,y,dir,length,level){
      const dx=length*Math.sin(dir),dy=-length*Math.cos(dir)
      const ex=x+dx,ey=y+dy
      c.beginPath()
      c.moveTo(x,y)
      c.quadraticCurveTo(x+.46*dx+noise()*length*.085,y+.56*dy,ex,ey)
      c.strokeStyle=level>1?'#534432':'#5d613b'
      c.lineWidth=1.6+level*level*.57
      c.stroke()
      if(level>0){
        for(let i=-1;i<=1;i++){
          if(level<3&&rand()<.035)continue
          const at=i===0?1:.58+.42*rand()
          const a=dir*.85+i*(.4+.64*rand())+noise()*.39
          twig(x+dx*at,y+dy*at,a,length*(.48+.245*rand()),level-1)
        }
        return
      }
      for(let j=0;j<9;j++){
        const s=(j+.4)*.116
        const lx=x+dx*s,ly=y+dy*s
        const shape=shapes[Math.floor(rand()*shapes.length)]
        const size=shrub?24+rand()*38:open?29+rand()*40:34+rand()*59
        const t=dir+(j%2?1:-1)*(.4+rand()*1.75)
        if(lx<size*.74||lx>1024-size*.74||ly<size*.74||ly>1024-size*.74)continue
        leaf(c,source,shape,lx,ly,size,t,size*(shrub?.12+rand()*.41:.19+rand()*.39))
        if(bloom&&rand()<.107*variant&&ly<810&&s>.28){
          floret(lx,ly,size*(.157+rand()*.197))
          if(rand()<.6)floret(lx+noise()*14,ly+noise()*12,size*.17)
        }
      }
    }
    const density=open?2+variant%2:shrub?6+variant%2:3+Math.floor(variant*.61)
    for(let i=0;i<density;i++){
      const x=512+noise()*(shrub?137:66)
      const dir=shrub?noise()*.71:(i-(density-1)*.5)*.469+noise()*.25
      if(open)twig(x,963-rand()*41,dir,298+rand()*52+17*variant,2)
      else twig(x,969-rand()*113,dir,(shrub?218:233)+rand()*(76-66*Math.abs(dir)),3)
      if(!open&&i===Math.floor(.52*density)){
        c.save();c.globalCompositeOperation='source-atop';c.fillStyle='#13160d6e';c.fillRect(0,0,1024,1024);c.restore()
      }
    }
  })
}

// Flat-topped umbels break up into little fans on forked green stems.
function parsley(c,x,y,lean,scale,rand){
  c.save()
  c.translate(x,y)
  c.rotate(lean*.33)
  c.scale(scale,scale)
  const span=37+rand()*38
  const n=6+Math.floor(5*rand())
  for(let j=0;j<n;j++){
    const t=(j+rand()*.92)*2/n-1
    const dx=span*t,dy=27*t*t+13*rand()
    c.lineWidth=1.5+rand()*1.8
    c.strokeStyle='#a4ac68'
    c.beginPath();c.moveTo(0,61);c.quadraticCurveTo(dx*.77,dy+19,dx,dy);c.stroke()
    for(let k=0;k<13;k++){
      const u=rand()-.5,v=rand()-.5
      c.fillStyle=v>.21?'#9fba70':rand()>.6?'#eeecc4':'#fffdf6'
      c.beginPath();c.ellipse(dx+22*u,dy+17*v+9*u*u,1.8+rand()*3.6,1.6+rand()*3,rand()*3,0,TAU);c.fill()
    }
  }
  c.restore()
}

function meadow(src){
  const rand=rng(293),flowers=rng(137)
  return atlas((c,variant)=>{
    const noise=()=>2*rand()-1
    // The taller stalks flower above the green sward in early summer.
    if(!variant){
      const seed=rng(5381)
      for(let i=0;i<48;i++){
        const x=212+seed()*594,dx=.568*(x-512)+seed()*376-148
        const y=55+seed()**1.37*518,ex=x+dx
        c.lineWidth=1.87+seed()*2.9
        c.strokeStyle=seed()>.63?'#d7c38b':'#8f8c5b'
        c.beginPath();c.moveTo(x,1017)
        c.quadraticCurveTo(x+dx*.221,497,ex,y)
        c.stroke()
        c.fillStyle=seed()<.7?'#bfab77':'#acb76f'
        c.beginPath();c.ellipse(ex,y,2.13+seed()*3.6,11+seed()*32,Math.atan2(dx*.78,611-y),0,TAU);c.fill()
      }
    }
    for(let i=0;i<460;i++){
      const x=512+noise()*429
      const lean=.34*(x-512)/512+noise()*.24
      const h=(275+rand()**1.76*639)*(1-.00084*Math.abs(x-512))
      const blade=blades[Math.floor(rand()*blades.length)]
      leaf(c,src,blade,x,1017,h,lean,h*(.011+rand()*.047))
      if(variant&&rand()<(variant===1?.089:.029*variant)&&h>402){
        const ex=x+h*Math.sin(lean),ey=1017-h*Math.cos(lean)
        const petal=rand()*8.4+6.3
        if(variant===1){
          if(flowers()<.513)parsley(c,ex,ey-54,lean,petal*.079,flowers)
          continue
        }
        c.fillStyle=rand()<.36?'#ffe560':'#ffcb00'
        for(let k=0;k<6;k++){
          const t=TAU*k/6
          c.beginPath();c.ellipse(ex+Math.sin(t)*petal,ey+Math.cos(t)*petal,petal*.61,petal*.97,-t,0,TAU)
          c.fill()
        }
        c.fillStyle='#ea9d15'
        c.beginPath();c.arc(ex,ey,petal*.57,0,TAU);c.fill()
      }
    }
  })
}

function foliage(map,grass=false,oak=false) {
  map.anisotropy=12
  const mat=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.36,alphaToCoverage:true,vertexColors:true})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.canopy={value:oak?1:0}
    shader.uniforms.grassBlade={value:grass?1:0}
    shader.fragmentShader='uniform float grassBlade,canopy;\n'+shader.fragmentShader
    .replace('#include <normal_fragment_begin>',`
      float faceDirection=gl_FrontFacing?1.:-1.;
      vec2 st=fract(vMapUv*2.)-vec2(.5,.41);
      // Approximate the outward and upward normals of the cluster. The
      // thin leaf blades transmit light through their backs as well.
      vec3 up=mat3(viewMatrix)*vec3(0.,1.,0.);
      vec3 blade=vNormal*sign(dot(up,vNormal));
      vec3 across=cross(up,blade);
      vec3 normal=normalize(mix(up*.79+blade*.524, vNormal, canopy)+st.x*across*.923+st.y*up*.44);
      vec3 nonPerturbedNormal=normal;
    `)
    .replace('#include <map_fragment>',`
      vec4 sampleLeaf=texture2D(map,vMapUv,-.18+canopy*.24);
      float mask=max(.28,sampleLeaf.a);
      vec3 tint=mix(vec3(1.027,1.137,1.525),vec3(.89,.978,1.046),grassBlade);
      diffuseColor.rgb*=sampleLeaf.rgb*tint*min(2.,1./mask);
      float span=length(fwidth(vMapUv))*2048.;
      float correction=1.+(canopy*.99+grassBlade*.454+.34)*smoothstep(4.,41.,span);
      diffuseColor.a*=min(1.,sampleLeaf.a*correction);
    `)
    .replace('#include <alphatest_fragment>',`
      // Preserve the area of fine stems across mip levels. The shadow
      // pass uses a fixed mask, the helmet image has four coverage samples.
      float feather=clamp(fwidth(diffuseColor.a)*.61,.127,.399);
      diffuseColor.a=smoothstep(alphaTest-feather,alphaTest+feather,diffuseColor.a);
      if(diffuseColor.a<=.0)discard;
    `)
    .replace('#include <opaque_fragment>',`
      float back=saturate(dot(normalize(vViewPosition),-directLight.direction));
      vec3 bounce=diffuseColor.rgb*vec3(.342,.415,.294)*(.48+sampleLeaf.g);
      outgoingLight+=bounce*openSky+diffuseColor.rgb*directLight.color*vec3(.54,.583,.342)*pow(back,3.);
      float pale=grassBlade*smoothstep(.394,.788,min(sampleLeaf.g,sampleLeaf.b));
      outgoingLight+=pale*(vec3(.338,.298,.289)+diffuseColor.rgb*.415);
      float flower=smoothstep(.281,.586,sampleLeaf.r-sampleLeaf.b)*smoothstep(.018,.274,sampleLeaf.g);
      outgoingLight+=flower*vec3(.468,.251,.014)*(.344+directLight.color.r*.106);
      vec3 veins=vec3(.992,.951,.704)*smoothstep(.045,.166,sampleLeaf.g);
      outgoingLight+=canopy*diffuseColor.rgb*(veins*openSky*.69+.102*directLight.color);
      #include <opaque_fragment>
    `)
  }
  return mat
}
export function botany(maps){
  const leaf=cutouts(maps.leaf,maps.leafAlpha)
  const oak=sprays(leaf,false,true),hedge=sprays(leaf,false)
  const scrub=sprays(cutouts(maps.sprig,maps.sprigAlpha),true)
  const grass=meadow(cutouts(maps.blades,maps.bladesAlpha))
  return {oak:foliage(oak,false,true),hedge:foliage(hedge),gorse:foliage(scrub),tufts:foliage(grass,true)}
}
