import * as T from 'three'
import { SunLight } from 'three/addons/lights/SunLight.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { smooth, point, heading } from './track.js'

import {slip,ridingPose} from './race.js'
import {visibility} from './horizon.js'
import {screenGlass} from './cowling.js'
import {bikeShadows,bakeTerrain,riderLights} from './contact.js'
import {probeRange,sunFilter,cloudLight,dusk,grade,setLight} from './daylight.js'
import {renderBudget,cameraView} from './settings.js'
import { surroundings,controls,overStem,overTank,bodywork,skyDir,skyProjection,sunlight,shutter,shutterPath } from './model.js'


const ahead = new T.Vector3()

// The local probes sit among the bars and bodywork. Fill the depth
// of the nearest opaque surfaces before shading the machines behind.
function nearFirst(a,b){
  return (a.z>.92)-(b.z>.92)||a.renderOrder-b.renderOrder||a.material.id-b.material.id||a.z-b.z||a.id-b.id
}

// The sky panorama ships as an eight-bit image of the radiance the sky
// shader keeps, on the sRGB curve. Expand it back to the linear half
// floats the shaders sample, so nothing downstream changes.
const skyPeak=2.61
async function skyMap(loader){
  const {image}=await loader.loadAsync('/textures/sky.jpg')
  const {width,height}=image
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const context=canvas.getContext('2d',{willReadFrequently:true})
  context.drawImage(image,0,0)
  const pixels=context.getImageData(0,0,width,height).data
  const linear=Uint16Array.from({length:256},(_,i)=>{
    const v=i/255
    return T.DataUtils.toHalfFloat(skyPeak*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4))
  })
  const data=new Uint16Array(pixels.length)
  for(let i=0;i<pixels.length;i++)data[i]=linear[pixels[i]]
  const one=T.DataUtils.toHalfFloat(1)
  for(let i=3;i<data.length;i+=4)data[i]=one
  const tex=new T.DataTexture(data,width,height,T.RGBAFormat,T.HalfFloatType)
  Object.assign(tex,{colorSpace:T.LinearSRGBColorSpace,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false,flipY:true})
  tex.needsUpdate=true
  return tex
}

export async function textures() {
  const maps={}
  const loader=new T.TextureLoader()
  await Promise.all(Object.entries({
    road:'asphalt_02_diff_2k',roadN:'asphalt_02_nor_gl_1k', broad:'aerial_asphalt_01_diff_2k',
    damage:'road_damaged_diff_1k', stone:'rock_wall_08_diff_2k',stoneN:'rock_wall_08_nor_gl_1k',
    lichen:'lichen_rock_diff_2k',lichenN:'lichen_rock_nor_gl_2k',
    relief:'rock_wall_08_disp_1k', moss:'mossy_stone_wall_diff_1k',mossN:'mossy_stone_wall_nor_gl_1k',
    lime:'white_stucco_02_diff_1k',limeN:'white_stucco_02_nor_gl_1k',
    slate:'roof_slates_02_diff_1k',slateN:'roof_slates_02_nor_gl_1k',
    lawn:'leafy_grass_diff_1k', field:'aerial_grass_rock_diff_2k', cliff:'aerial_rocks_02_diff_2k',
    bark:'bark_willow_diff_1k', leatherN:'leather_red_02_nor_gl_1k', grass:'grass_ground_diff_1k',
    leaf:'island_tree_01_leaves_diff_2k',leafAlpha:'island_tree_01_leaves_alpha_2k',
    sprig:'shrub_01_diff_2k',sprigAlpha:'shrub_01_alpha_2k',
    blades:'grass_medium_02_diff_2k',bladesAlpha:'grass_medium_02_alpha_2k',
    sky:'sky.jpg', environment:'environment.hdr'
  }).map(async([key,name])=>{
    if(key==='sky'||name.endsWith('.hdr')){
      const tex=key==='sky'?await skyMap(loader):await new HDRLoader().loadAsync('/textures/'+name)
      // The analytic sun and its shadow maps already supply the direct
      // beam. Keep the sky and cloud radiance in the environment map,
      // without a second, unshadowed solar disc in every glossy surface.
      if(key==='environment'){
        const pixels=tex.image.data
        const limit=T.DataUtils.toHalfFloat(5.2)
        for(let i=0;i<pixels.length;i+=4){
          const peak=Math.max(pixels[i],pixels[i+1],pixels[i+2])
          if(peak<=limit)continue
          const k=5.2/T.DataUtils.fromHalfFloat(peak)
          for(let j=i;j<i+3;j++)pixels[j]=T.DataUtils.toHalfFloat(T.DataUtils.fromHalfFloat(pixels[j])*k)
        }
      }
      tex.mapping=T.EquirectangularReflectionMapping
      tex.wrapS=T.RepeatWrapping
      maps[key]=tex
    } else {
      const tex=await loader.loadAsync('/textures/'+name+(key.endsWith('Alpha')?'.png':'.jpg'))
      if(!key.endsWith('N') && key!=='relief') tex.colorSpace=T.SRGBColorSpace
      tex.wrapS=tex.wrapT=T.RepeatWrapping
      tex.anisotropy=12
      maps[key]=tex
    }
  }))
  return maps
}

export function cameraRig(canvas,maps) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference:'high-performance' })
  // Waiting on every program's link log stalls the loading screen. Keep
  // the diagnostics for development builds only.
  renderer.debug.checkShaderErrors=!!import.meta.env?.DEV
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0xadc8e7,.00068)
  const camera = new T.PerspectiveCamera(61,1,.046,6200)
  // Window panes sample the moving environment probe. Keep them out
  // of that probe so the glass only reflects the view behind the rider.
  camera.layers.enable(4)
  scene.environment=maps.environment
  scene.environmentIntensity=.338
  // Align the bright bank around the sun in the original panorama.
  scene.environmentRotation.y=.626-Math.atan2(skyDir.z,skyDir.x)
  const sky = new T.Mesh(new T.SphereGeometry(4800,56,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{sky:{value:maps.sky},lightPos:{value:skyDir},dusk,grade},
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`varying vec3 ray;uniform sampler2D sky;uniform vec3 lightPos,grade;uniform float dusk;
      ${skyProjection}
      void main(){
        vec3 d=normalize(ray);
        vec2 uv=skyUv(d);
        vec3 raw=texture2D(sky,uv).rgb;
        vec2 pixel=1./vec2(textureSize(sky,0));
        vec2 q=pixel*vec2(1.,-1.);
        vec3 soft=.25*(texture2D(sky,uv+pixel).rgb+texture2D(sky,uv-pixel).rgb+
          texture2D(sky,uv+q).rgb+texture2D(sky,uv-q).rgb);
        // Haze scatters the light of low cloud banks over a wider angle.
        vec2 span=pixel*vec2(5.7,3.2);
        vec3 bank=.25*(texture2D(sky,uv+span).rgb+texture2D(sky,uv-span).rgb+
          texture2D(sky,uv+span*vec2(-1.,1.)).rgb+texture2D(sky,uv-span*vec2(-1.,1.)).rgb);
        vec3 cloud=mix(max(vec3(0.),mix(raw,soft,-.141)),bank,.57*(1.-smoothstep(.019,.082,d.y)));
        cloud*=2.61/max(2.61,max(max(cloud.r,cloud.g),cloud.b));
        // Thin high cloud strands above the cumulus layer.
        vec2 high=vec2(uv.x*.699+.098,uv.y*1.471+.178*uv.x-.328);
        high.y+=.015*sin(27.*high.x+1.5*high.y)+.003*sin(26.*high.y);
        float cirrus=smoothstep(.237,.853,texture2D(sky,high).g)*smoothstep(.042,.168,d.y)*(1.-smoothstep(.732,.851,high.y));
        float lum=dot(cloud,vec3(.24,.71,.05));
        float mist=mix(.127,.0,smoothstep(.0,.273,d.y));
        float height=smoothstep(.018,.089,d.y);
        float white=smoothstep(.292,.774,lum);
        // Light scattered through the longest paths near the sea softens
        // the underside of far cloud banks before the highlights clip.
        cloud*=mix(.763,1.,height);
        white*=mix(.437,.988,height);
        vec3 c=cloud*vec3(.904,1.48,1.823)+white*vec3(.817,.614,.414);
        c=mix(c,vec3(.752,.829,1.175),cirrus*.079*(1.-white));
        vec3 skyColor=mix(c,vec3(.581,.866,1.247),mist+.019);
        float nearSun=clamp(dot(d,lightPos),0.,1.);
        vec3 halo=vec3(1.,.928,.791)*(.28*pow(nearSun,9.)+.707*pow(nearSun,72.)+3.48*pow(nearSun,644.));
        vec3 blue=vec3(.024,.047,.086)*smoothstep(-.09,.19,d.y)*(1.-white);
        vec3 day=mix(vec3(.711,.841,1.161),skyColor+blue+halo,smoothstep(-.006,.027,d.y));
        if(dusk>0.){
          // After sunset the sky is the only lamp. An ember band lies along
          // the horizon where the sun went down, a rose band opposite it,
          // and the clouds turn to slate except where they face the glow.
          float up=max(d.y,0.);
          float toward=dot(normalize(d.xz+1e-5),normalize(lightPos.xz));
          float near=smoothstep(-.3,1.,toward);
          vec3 night=mix(vec3(.2,.235,.35),vec3(.034,.066,.168),1.-exp(-3.4*up));
          vec3 ember=mix(vec3(1.3,.5,.13),vec3(.62,.56,.4),smoothstep(0.,.16,up));
          night=mix(night,ember,.92*near*near*exp(-6.5*up));
          night+=vec3(.15,.075,.1)*exp(-9.*up)*smoothstep(.1,-1.,toward);
          vec3 lit=mix(vec3(.056,.064,.1),vec3(.9,.36,.2),near*near*exp(-2.6*up));
          night=mix(night,lit,.8*white);
          day=mix(day,night/grade,dusk);
        }
        gl_FragColor=vec4(day,1.);
      }`
  }))
  // Let the opaque scenery reject covered sky pixels in the helmet
  // and all six reflection views before running the sky shader.
  sky.renderOrder=100
  scene.add(sky)
  const sun=new SunLight(0xfff4e3,sunlight)
  sun.castShadow=true
  sun.shadow.mapSize.set(4096,4096)
  sun.position.copy(skyDir)
  sun.shadow.camera.far=91
  sun.shadow.bias=-.000032
  sun.shadow.normalBias=.00361
  sun.shadow.radius=.894
  const diffuse=new T.HemisphereLight(0xb6d5ff,0xe5c29a,.618)
  sun.layers.enable(3)
  sun.layers.enable(7)
  const drivingLayers=camera.layers.mask
  sun.shadow.camera.layers.mask=drivingLayers
  sun.shadow.camera.layers.enable(5)
  diffuse.layers.enable(3)
  scene.add(sun,diffuse)

  // Sample the road, trees, sunlit walls and sky as the bikes pass them.
  const reflections=new T.WebGLCubeRenderTarget(256,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const probe=new T.CubeCamera(.09,5200,reflections)
  surroundings.value=reflections.texture
  const cockpitMap=new T.WebGLCubeRenderTarget(256,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const field=new T.Frustum(),view=new T.Matrix4(),bounds=new T.Sphere(new T.Vector3(),1.62)
  const fairings=riderLights.map(light=>{
    const map=new T.WebGLCubeRenderTarget(384,{
      type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
    })
    const camera=new T.CubeCamera(.018,3.02,map)
    camera.layers.set(3)
    return {light,map,camera}
  })
  const stemProbe=new T.CubeCamera(.022,.86,cockpitMap)
  stemProbe.layers.set(3)
  const helmet=new T.Mesh(new T.SphereGeometry(1,48,32,0,Math.PI*2,0,2.38),
    new T.MeshStandardMaterial({color:0x0e121c,metalness:.59,roughness:.19}))
  helmet.scale.set(.153,.158,.17)
  helmet.layers.set(3)
  helmet.layers.enable(5)
  scene.add(helmet)
  let world,cull,pack
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
  // The shield needs depth testing, but only its two colour outputs are sampled.
  const shield=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4,count:2,resolveDepthBuffer:false})
  const {screen:visor,pane}=screenGlass(target.depthTexture,skyDir)
  const film=new T.Scene(), screen=new T.OrthographicCamera(-1,1,1,-1,0,1)
  // Keep the moving motorcycles separate from the scenery until after
  // the shutter. Both layers share the same multisampled depth buffer.
  const exposed=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType})
  const riders=exposed.clone()
  const layers={colorMap:{value:exposed.texture},riderMap:{value:riders.texture}}
  // Meter the road, sky and shadows above the dash. Retain just one
  // exposure value on the GPU and adapt over elapsed simulation time.
  let reading=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  let lastReading=reading.clone(), previousTime=-1
  const meter=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{...layers,history:{value:null},interval:{value:0}},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D colorMap,riderMap,history;
    uniform float interval;
    void main(){
      // Centre-weight the road ahead. A passing white wall or a sliver
      // of sky at the edge of a turn should have less pull on the iris.
      float logSum=0.,weight=0.;
      for(int y=0;y<14;y++)for(int x=0;x<24;x++){
        vec2 q=(vec2(x,y)+.5)/vec2(24.,14.)-.5;
        vec2 p=vec2(.5,.625)+q*vec2(.94,.69);
        vec4 bike=textureLod(riderMap,p,0.);
        vec3 color=bike.rgb+(1.-bike.a)*textureLod(colorMap,p,0.).rgb;
        float light=dot(color,vec3(.2126,.7152,.0722));
        float w=1./(1.+5.*dot(q,q));
        logSum+=w*log2(clamp(light,.022,.85));
        weight+=w;
      }
      float targetEv=clamp(.56*(-2.64-logSum/weight),-.35,.65);
      float old=log2(max(.01,textureLod(history,vec2(.5),0.).r));
      float speed=targetEv>old?3.1:5.7;
      float ev=interval<0.?targetEv:mix(old,targetEv,1.-exp(-speed*interval));
      gl_FragColor=vec4(exp2(ev),0.,0.,1.);
    }`
  }))
  meter.frustumCulled=false
  // Extract bright reflections before filtering so a pin-sized specular
  // hit can scatter light across a continuous patch of the sensor.
  const glareMap=new T.WebGLRenderTarget(1,1,{
    depthBuffer:false,type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const planes={value:new T.Vector2(camera.near,camera.far)}
  // Store the fastest static surface in each 2x2 footprint alongside
  // the bloom. A fragment of a leaf can sweep into an empty sky pixel.
  const highlights=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{...layers,depth:{value:target.depthTexture},planes},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform highp sampler2D colorMap,riderMap,depth;
    uniform vec2 planes;
    vec4 sampleLight(ivec2 p){
      vec4 bike=texelFetch(riderMap,p,0);
      vec3 c=bike.rgb+(1.-bike.a)*texelFetch(colorMap,p,0).rgb;
      float x=max(max(c.r,c.g),c.b);
      float z=texelFetch(depth,p,0).r;
      float inv=mix(1./planes.x,1./planes.y,z);
      return vec4(min(c,vec3(10.))*smoothstep(.78,1.96,x),bike.a==0.?inv:0.);
    }
    void main(){
      ivec2 p=ivec2(gl_FragCoord.xy)*2;
      // Repeat the last pixel of a partial 2x2 block. An out-of-bounds
      // depth of zero would put a fast foreground strip along the edge.
      ivec2 q=min(p+1,textureSize(depth,0)-1);
      vec4 a=sampleLight(p),b=sampleLight(ivec2(q.x,p.y));
      vec4 c=sampleLight(ivec2(p.x,q.y)),d=sampleLight(q);
      gl_FragColor=vec4(.25*(a+b+c+d).rgb,max(max(a.w,b.w),max(c.w,d.w)));
    }`
  }))
  highlights.frustumCulled=false
  // Occlusion belongs to the object being exposed. Apply it before opening
  // the shutter so stone seams, leaf edges and the verge smear with the road.
  const lens={value:new T.Vector2()},invSize={value:new T.Vector2()}
  const darken=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{planes,lens,invSize,zMap:{value:target.depthTexture},source:{value:target.texture},
      ...sunFilter,eye:{value:camera.matrixWorld},sunAtlas:{value:null},
      nearLight:{value:sun.shadow.getMatrix(0)},farLight:{value:sun.shadow.getMatrix(1)}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform highp sampler2D zMap,source;
    ${cloudLight}
    uniform highp sampler2DShadow sunAtlas;
    uniform mat4 eye,nearLight,farLight;
    uniform vec2 lens,invSize,planes;
    varying vec2 v;
    float hash(vec2 p){
      vec3 n=fract(p.xyx*vec3(.1031,.11369,.13787));
      n+=dot(n,n.yzx+19.19);
      return fract((n.x+n.y)*n.z);
    }
    float depthAt(vec2 uv) {
      return planes.x*planes.y/mix(planes.y,planes.x,textureLod(zMap,uv,0.).x);
    }
    vec3 unproject(vec2 uv,float z){
      return vec3((uv-.5)/lens,-1.)*z;
    }
    // Integrate sunlight in the first stretch of air up to the actual
    // surface. The two shadow cascades include the moving bikes and leaves.
    vec3 scatterAir(vec3 rgb,float z,float seed){
      vec3 ray=mat3(eye)*unproject(v,min(z,74.));
      if(length(ray)<3.)return rgb;
      float through=sunshine(eye[3].xyz+.5*ray);
      float lit=0.;
      for(int i=0;i<12;i++){
        float f=(float(i)+seed)/12.;
        vec4 p=vec4(eye[3].xyz+f*ray,1.);
        // The 91 m shadow range splits at 23.8 m with a short overlap.
        vec4 q=f*min(z,74.)<22.?nearLight*p:farLight*p;
        lit+=textureLod(sunAtlas,q.xyz,0.);
      }
      float mu=dot(normalize(ray),normalize(vec3(sunSlope.x,1.,sunSlope.y)));
      float phase=.51+.31/pow(1.25-mu,1.5);
      // The longest rays into the sky leave the low haze above
      // the road. Only the segment in the marine layer scatters.
      float depth=.00106*(length(ray)-3.)*exp(-.052*max(0.,ray.y));
      vec3 beam=vec3(1.,.898,.763)*through*(lit/12.)*phase;
      return mix(rgb,beam,1.-exp(-depth));
    }
    // Short-range horizon samples in view space, with the projection radius
    // scaled in metres. This brings out hardware seams and tyre contacts.
    float occlusion(vec2 uv,float z,float seed) {
      if(z>64.)return 1.;
      uv=(floor(uv/invSize)+.5)*invSize;
      vec3 pos=unproject(uv,z);
      vec2 dx=vec2(invSize.x,0.),dy=vec2(0.,invSize.y);
      vec3 l=pos-unproject(uv-dx,depthAt(uv-dx)),r=unproject(uv+dx,depthAt(uv+dx))-pos;
      vec3 b=pos-unproject(uv-dy,depthAt(uv-dy)),t=unproject(uv+dy,depthAt(uv+dy))-pos;
      vec3 normal=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
      float radius=clamp(z*.112,.045,1.06);
      vec2 stepSize=lens*radius/z;
      vec2 dir=vec2(cos(seed*6.283),sin(seed*6.283));
      float sum=0.;
      for(int i=0;i<28;i++){
        float t=(float(i)+.7)/28.;
        vec2 q=uv+floor(dir*stepSize*(.035+t*t)/invSize+.5)*invSize;
        vec3 d=unproject(q,depthAt(q))-pos;
        float lengthD=length(d);
        sum+=max(0.,dot(normal,d)/max(lengthD,.0001)-.065)*(1.-smoothstep(.12,1.,lengthD/radius));
        dir=mat2(-.73737,-.67549,.67549,-.73737)*dir;
      }
      return max(.28,1.-sum*.104);
    }

    void main(){
      vec4 c=texelFetch(source,ivec2(gl_FragCoord.xy),0);
      if(c.a==0.){gl_FragColor=c;return;}
      float z=depthAt(v);
      float seed=hash(floor(gl_FragCoord.xy));
      float ao=occlusion(v,z,seed);
      gl_FragColor=vec4(scatterAir(c.rgb*ao,z,seed),c.a);
    }`
  }))
  darken.frustumCulled=false
  const pass=new T.ShaderMaterial({
    uniforms:{
      ...layers,metering:{value:null},zMap:{value:target.depthTexture},
      windshield:{value:shield.texture},warp:{value:shield.textures[1]},glare:{value:glareMap.texture},velocity:{value:new T.Vector3()},
      rotation:{value:new T.Vector3()},invSize,lens,planes,frame:{value:0},grade
    },
    vertexShader:`varying vec2 v;
    void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`uniform highp sampler2D colorMap, riderMap, zMap, metering, glare, windshield, warp;
    vec3 scatter(vec2 uv,float lod){
      vec2 d=.626/vec2(textureSize(glare,int(lod)));
      return .25*(textureLod(glare,uv-d,lod).rgb+textureLod(glare,uv+d,lod).rgb
        +textureLod(glare,uv-vec2(d.x,-d.y),lod).rgb+textureLod(glare,uv+vec2(d.x,-d.y),lod).rgb);
    }
    uniform vec3 velocity,rotation,grade;
    uniform vec2 invSize, lens, planes;
    uniform float frame;
    varying vec2 v;
    float hash(vec2 p){
      vec3 n=fract(p.xyx*vec3(.1031,.11369,.13787));
      n+=dot(n,n.yzx+19.19);
      return fract((n.x+n.y)*n.z);
    }
    // For forward travel the direction of translation is independent
    // of the depth at a pixel. Look both ways along that line for nearer
    // surfaces that can cross the pixel while the shutter is open.
    float crossing(vec2 uv,vec2 translation,float original){
      float inverseRange=original;
      // Each cell spans two source pixels even when the final cell is partial.
      vec2 size=.5*vec2(textureSize(zMap,0));
      vec2 hi=vec2(textureSize(glare,0))-1.;
      vec2 h=uv*size;
      vec2 travel=translation*size*.5;
      float pixels=length(travel);
      // Sample at least once per texel across the first part of the
      // exposure. Otherwise thin rails can slip between adjacent taps.
      float stepSize=min(.033,.865/max(1.,pixels));
      for(int i=0;i<=28;i++){
        float tail=max(0.,float(i)-21.);
        float near=min(float(i),21.)*stepSize+(.81-21.*stepSize)*tail*tail/49.;
        vec2 gap=travel*near;
        float a=texelFetch(glare,ivec2(clamp(h+gap,vec2(0.),hi)),0).a;
        float b=texelFetch(glare,ivec2(clamp(h-gap,vec2(0.),hi)),0).a;
        float rate=min(.93,max(a,b));
        float overlap=smoothstep(-2.51,-.76,(rate-near)*pixels);
        inverseRange=max(inverseRange,rate*overlap);
      }
      return inverseRange;
    }
    // Highlight shoulder. Preserve midtone contrast and carry bright specular
    // reflections towards the white of an exposed action-camera sensor.
    vec3 filmic(vec3 c) {
      c=max(c,vec3(0.));
      c*=c/(c+.00596);
      float peak=max(max(c.r,c.g),c.b);
      float hi=max(0.,peak-.613);
      c*=(peak-hi+.433*hi/(hi+.433))/max(peak,.0001);
      return mix(c,vec3(1.),hi/(hi+5.5));
    }
    void main(){
      vec2 p=v-.5;
      float r2=dot(p,p);
      vec2 uv=.5+p*(.946+.113*r2);
      // The visor sits between the focus plane and the top yoke.
      // Filter both the rim glints and their refracted image together.
      vec4 pane=texture2D(windshield,uv);
      vec3 distortion=texture2D(warp,uv).xyz;
      vec2 offset=distortion.xy;
      // A highlight on the round return is often narrower than one
      // photosite. Resolve the image over the lens aperture before ISP.
      const float samples=29.;
      vec2 pixel=invSize*2.;
      float edge=max(textureLod(windshield,uv+pixel,0.).a,textureLod(windshield,uv-pixel,0.).a);
      if(pane.a>0. || edge>0. || textureLod(windshield,uv+vec2(pixel.x,-pixel.y),0.).a>0. ||
         textureLod(windshield,uv-vec2(pixel.x,-pixel.y),0.).a>0.){
        float remote=max(distortion.z,max(textureLod(warp,uv+pixel,0.).z,textureLod(warp,uv-pixel,0.).z));
        float coc=mix(.00241,.00055,smoothstep(.01,.26,remote));
        vec2 d=vec2(.851,.526)*coc*lens;
        for(int i=0;i<29;i++){
          vec2 p=uv+d*sqrt((float(i)+.4)/samples);
          pane+=textureLod(windshield,p,0.);
          offset+=textureLod(warp,p,0.).xy;
          d=mat2(-.73737,-.67549,.67549,-.73737)*d;
        }
        offset/=samples+1.;
        pane/=samples+1.;
      }
      uv+=offset*lens;
      float z=textureLod(zMap,uv,0.).x;
      float inv=mix(1./planes.x,1./planes.y,z);
      vec4 bike=texture2D(riderMap,uv);
      // Integrate the near cockpit over the aperture. Filter premultiplied
      // light and coverage together, including just outside the silhouette.
      float focusZ=z;
      if(bike.a<1.){
        vec2 d=lens*.00121,q=vec2(-d.x,d.y);
        focusZ=min(focusZ,min(min(textureLod(zMap,uv+d,0.).r,textureLod(zMap,uv-d,0.).r),
                              min(textureLod(zMap,uv+q,0.).r,textureLod(zMap,uv-q,0.).r)));
      }
      float nearInv=mix(1./planes.x,1./planes.y,focusZ);
      if(nearInv>.58){
        vec2 d=vec2(.921,.389)*lens*(min(1./.246,nearInv)-.58)*.000981;
        for(int i=0;i<13;i++){
          bike+=textureLod(riderMap,uv+d*sqrt((float(i)+.7)/13.),0.);
          d=mat2(-.73737,-.67549,.67549,-.73737)*d;
        }
        bike/=14.;
      }
      // Rotational blur follows the helmet as it looks into the turn.
      // Translation varies with depth, in contrast to rotation.
      vec3 ray=vec3((uv-.5)/lens,-1.);
      vec3 spin=cross(ray,rotation);
      vec2 translation=(velocity.xy+ray.xy*velocity.z)*lens;
      vec2 angular=(spin.xy+ray.xy*spin.z)*lens;
      vec3 c=bike.rgb;
      float seed=hash(gl_FragCoord.xy+frame);
      if(bike.a<1.) {
        // Mixed pixels can contain the depth of the bike. Use the
        // neighbouring scenery for their shutter speed instead.
        float rate=crossing(uv,translation,bike.a>0.?0.:min(1./.32,inv));
        vec2 smear=translation*rate+angular;
        smear/=max(1.,length(smear)*9.48);
        // Blur the road along the exposure, keeping the moving shadow
        // and tyre contact sharp. Only combine similar coverage. Dividing
        // out the shadow would invent sunlight in the shade of a wall.
        vec4 tex=textureLod(colorMap,uv,0.);
        float shade=max(tex.a,1.);
        // Keep at least one sample per pixel along long, bright streaks.
        float taps=ceil(clamp(1.36*length(smear/invSize),38.,192.));
        float count=.087;
        vec3 road=tex.rgb*count;
        for(int i=0;i<int(taps);i++) {
          float t=(float(i)+.25+.5*seed)/taps-.5;
          vec4 b=textureLod(colorMap,uv+smear*(1.12*t),0.);
          float w=1.-smoothstep(.381,.5,abs(t));
          w*=1.-smoothstep(.025,.2,abs(max(b.a,1.)-shade));
          road+=min(b.rgb,vec3(96.))*w;
          count+=w;
        }
        c+=(1.-bike.a)*road/count;
      }
      vec3 bloom=.036*scatter(uv,0.)+.035*scatter(uv,1.)+.034*scatter(uv,2.)
        +.029*scatter(uv,3.)+.024*scatter(uv,4.)+.015*scatter(uv,5.);
      c=((c+bloom)*(1.-pane.a)+pane.rgb)*(1.294-.425*r2)*texture2D(metering,vec2(.5)).r*grade;
      c=filmic(c);
      // Low-end toe and a small black level retain shape in the fairing.
      // Ease back the chroma before bringing up the deepest shadows.
      c=pow(c*vec3(1.014,1.,.992),vec3(.49));
      float lum=dot(c,vec3(.221,.697,.082));
      float mid=smoothstep(.11,.38,lum)*(1.-smoothstep(.683,.99,lum));
      c-=mid*(c-lum)*.064;
      c=vec3(.012,.013,.016)+.987*c*(.748+.282*smoothstep(.055,.514,c));
      gl_FragColor=vec4(c,bike.a);
    }`
  })
  film.add(new T.Mesh(new T.PlaneGeometry(2,2),pass))
  // The image processor sees the exposed frame through the lens. Apply
  // acutance after the shutter and refraction, including the near field.
  const negative=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType})
  const develop=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{source:{value:negative.texture},invSize,frame:pass.uniforms.frame},
    vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D source;
    uniform vec2 invSize;
    uniform float frame;
    varying vec2 uv0;
    const vec3 y=vec3(.228,.684,.088);
    vec4 box(vec2 p,vec2 d) {
      vec2 q=vec2(-d.x,d.y);
      return .25*(texture2D(source,p+d)+texture2D(source,p-d)+
                   texture2D(source,p+q)+texture2D(source,p-q));
    }
    float noise(vec2 p){
      vec3 n=fract(p.xyx*vec3(.1031,.11369,.13787));
      n+=dot(n,n.yzx+19.19);
      return fract((n.x+n.y)*n.z);
    }
    void main(){
      vec2 p=uv0-.5;
      vec2 shift=p*dot(p,p)*invSize*1.82;
      vec3 c=texture2D(source,uv0).rgb;
      c.r=mix(c.r,texture2D(source,uv0+shift).r,.45);
      c.b=mix(c.b,texture2D(source,uv0-shift).b,.45);
      // Sample the neighbouring photosites before the wider unsharp
      // mask. This also integrates thin leaf edges and distant sunflecks.
      vec4 adjacent=box(uv0,invSize*.746);
      float fine=dot(y,c-adjacent.rgb);
      c=mix(c,adjacent.rgb,.228+.14*smoothstep(.018,.089,abs(fine)));
      float l=dot(y,c);
      vec4 wide=.5*(box(uv0,invSize*vec2(4.312,1.713))+box(uv0,invSize*vec2(1.713,4.312)));
      float medium=l-dot(y,wide.rgb);
      // Taper sharpening wherever the filter spans both layers. The
      // unsharp mask would otherwise paint a bright line beside dark tyres.
      float coverage=(adjacent.a+2.*wide.a)/3.;
      float local=(fine*.292+medium*.161)*(1.-4.*coverage*(1.-coverage));
      float gain=local/(1.+abs(local)*11.);
      c+=gain*mix(.33,1.06,smoothstep(.015,.195,l))*(1.-.52*smoothstep(.834,.976,l));
      vec2 pos=gl_FragCoord.xy+frame;
      float n=noise(pos)+noise(pos.yx*1.754)-1.;
      float detail=smoothstep(.002,.023,abs(fine)+abs(medium));
      c+=mix(.006,.021,detail)*n;
      gl_FragColor=vec4(c,1.);
    }`
  }))
  develop.frustumCulled=false
  function resize() {
    const w=innerWidth,h=innerHeight
    camera.aspect=w/h
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(cameraView().fov*Math.max(.553, Math.min(1.19,.982/camera.aspect))))
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(devicePixelRatio*renderBudget().scale)
    renderer.setSize(w,h,false)
    const size=renderer.getDrawingBufferSize(new T.Vector2())
    target.setSize(size.x,size.y)
    negative.setSize(size.x,size.y)
    exposed.setSize(size.x,size.y)
    riders.setSize(size.x,size.y)
    shield.setSize(size.x,size.y)
    glareMap.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2))
    pass.uniforms.invSize.value.set(1/size.x,1/size.y)
    const m=camera.projectionMatrix.elements
    pass.uniforms.lens.value.set(m[0]*.5,m[5]*.5)
  }
  resize()
  addEventListener('resize',resize)
  const bike=new T.Group()
  scene.add(bike)
  const turn = new T.Quaternion(),lastOrientation=new T.Quaternion(),delta=new T.Quaternion()
  const lastEye=new T.Vector3()
  let frameCount=0
  function render(race) {
    const budget=renderBudget()
    const b=race.player,s=b.s,a=heading(s)+Math.atan2(b.vx,b.v||1)
    const eye=cameraView()
    const judder=eye.shake*race.bump*.03*Math.sin(s*1.22)
    const pitch=b.pitch+b.dive+b.rock
    bike.position.set(...point(s,b.x,b.air+b.heave+b.ripple))
    const {roll,x,y,z}=ridingPose(race)
    bike.rotation.set(pitch,-a-slip(b),-roll,'YXZ')
    camera.position.set(x,y+eye.y,z+eye.z)
    camera.position.applyQuaternion(bike.quaternion).add(bike.position)
    camera.rotation.set(race.horizon+.21*b.rock+judder,
      race.sight-heading(s)-.47*eye.shake*race.buffet,
      eye.roll*race.tilt-judder+.674*eye.shake*race.buffet,'YXZ')
    sky.position.copy(camera.position)

    ahead.set(Math.sin(a),(b.vy+b.heaveV)/Math.max(1,b.v),-Math.cos(a)).normalize()
    shutterPath.value.copy(ahead).multiplyScalar(b.v*shutter)
    const dt=race.time-previousTime
    // A cut, a restart or the first frame must not show a stale probe.
    const cut=!(dt>0&&dt<.095)
    // Spread the probe refreshes over the frames the budget allows.
    const phase=++frameCount%(budget.every??2)
    const full=!budget.amortise||cut
    const omega=pass.uniforms.rotation.value
    omega.set(0,0,0)
    if(dt>0&&dt<.095){
      // The eye travels across the bike as well as down the road.
      shutterPath.value.subVectors(camera.position,lastEye).multiplyScalar(shutter/dt)
      delta.copy(lastOrientation).invert().multiply(camera.quaternion)
      omega.set(delta.x,delta.y,delta.z).multiplyScalar(2*Math.sign(delta.w)*shutter/dt).clampLength(0,.0055)
    }
    lastEye.copy(camera.position)
    lastOrientation.copy(camera.quaternion)
    pass.uniforms.velocity.value.copy(shutterPath.value).negate().applyQuaternion(turn.copy(camera.quaternion).invert())
    pass.uniforms.frame.value=(race.time*61)%120
    if(!cull){
      pack=scene.getObjectByName('opponents')
      world=scene.getObjectByName('terrain')
      bakeTerrain(renderer,scene,world,skyDir)
      cull=visibility(world)
      scene.matrixWorldAutoUpdate=false
      for(const [i,root] of pack.children.entries()){
        const glass=root.getObjectByName('rivalScreen')
        Object.assign(fairings[i],{root,glass,mount:glass.parent})
        glass.matrixAutoUpdate=false
        for(const part of glass.children)part.material.uniforms.roadDepth.value=target.depthTexture
        visor.add(glass)
      }
    }
    cull(camera.position)
    world.visible=true
    helmet.position.copy(camera.position)
    helmet.quaternion.copy(camera.quaternion)
    helmet.translateZ(.119)
    helmet.translateY(.036)
    scene.updateMatrixWorld()

    // Resolve the sun at the current helmet position before taking
    // reflections. All views share the same moving casters for this frame.
    renderer.shadowMap.autoUpdate=false
    // The sun's cascades cost more triangles than the view itself. A
    // light budget redraws them on the frames the sky probe sits out.
    // The bikes keep their own contact shadows on the road every frame.
    renderer.shadowMap.needsUpdate=full||!budget.staggerShadows||phase===1
    camera.layers.set(7)
    renderer.setRenderTarget(reading)
    renderer.render(scene,camera)
    camera.layers.mask=drivingLayers
    // The asphalt samples the bikes' depth atlas even in the environment
    // probe. Populate it before the first road draw and keep it in sync.
    world.visible=false
    bikeShadows(renderer,scene,bike,pack.children,skyDir,race,shutter)
    world.visible=true
    bike.visible=pack.visible=false
    if(full||phase===0){
      probe.position.copy(camera.position)
      probeRange.value=true
      probe.update(renderer,scene)
      probeRange.value=false
    }
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(exposed)
    darken.material.uniforms.sunAtlas.value=sun.shadow.map.depthTexture
    renderer.render(darken,screen)
    world.visible=false
    bike.visible=true
    bodywork.value=controls.value=reflections.texture
    overTank.value.set(10000,10000,10000)
    overStem.value.set(10000,10000,10000)
    // A local capture samples the world, never its own render target.
    for(const light of riderLights){
      light.bodywork.value=reflections.texture
      light.overTank.value.set(10000,10000,10000)
    }
    scene.background=reflections.texture
    renderer.setOpaqueSort(nearFirst)
    stemProbe.position.set(0,1.006,-.422).applyQuaternion(bike.quaternion).add(bike.position)
    if(full||phase===1)stemProbe.update(renderer,scene)
    pack.visible=true
    field.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    let nearest=Infinity
    for(const f of fairings){
      f.visible=f.root.visible
      bounds.center.set(0,.72,0).applyMatrix4(f.root.matrixWorld)
      f.camera.position.set(.207,.917,-.126).applyMatrix4(f.root.matrixWorld)
      f.distance=f.camera.position.distanceTo(stemProbe.position)
      f.active=f.visible&&f.distance<budget.fairingRange&&(f.distance<2.39||field.intersectsSphere(bounds))
      if(!f.active||cut)f.stamp=-Infinity
    }
    // Under a budget, refresh the single stalest capture per frame.
    let due=null
    if(!full&&phase===1)for(const f of fairings){
      if(f.active&&(!due||f.stamp<due.stamp))due=f
    }
    // The corner of a 90° cube face reaches sqrt(3) times the far
    // distance. Reject whole machines beyond that plus their bounds
    // before traversing their individual parts on each of six faces.
    for(const f of fairings){
      if(f.active&&(full||f===due)){
        f.stamp=frameCount
        const reach=f.camera.children[0].far*Math.sqrt(3)+2
        for(const other of fairings){
          other.root.visible=other.visible&&other.camera.position.distanceTo(f.camera.position)<reach
        }
        bike.visible=helmet.visible=f.distance<reach
        f.camera.update(renderer,scene)
      }
      // A capture stays usable for the few frames until its next turn.
      f.usable=f.active&&frameCount-f.stamp<8
      if(f.usable&&f.distance<nearest){
        nearest=f.distance
        bodywork.value=f.map.texture
      }
    }
    bike.visible=helmet.visible=true
    overTank.value.set(-10000,0,0)
    for(const {light,map,camera,usable,root,visible} of fairings){
      root.visible=visible
      if(usable){
        light.overTank.value.copy(camera.position)
        light.bodywork.value=map.texture
        if(map.texture===bodywork.value)overTank.value.copy(camera.position)
      }else light.overTank.value.set(-10000,0,0)
    }
    overStem.value.copy(stemProbe.position)
    controls.value=cockpitMap.texture
    renderer.setOpaqueSort(null)
    scene.background=null
    // Clear only colour. The original per-sample depths still hide
    // anything behind the road crest, including partially visible tyres.
    sky.visible=false
    renderer.setClearAlpha(0)
    renderer.autoClearDepth=false
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.autoClearDepth=true
    world.visible=sky.visible=true
    renderer.setRenderTarget(riders)
    renderer.render(darken,screen)
    renderer.setRenderTarget(shield)
    for(const {root,glass,mount} of fairings){
      glass.visible=root.visible
      if(!glass.visible)continue
      glass.matrix.copy(mount.matrixWorld)
      glass.matrixWorldNeedsUpdate=true
    }
    pane.position.copy(bike.position)
    pane.quaternion.copy(bike.quaternion)
    renderer.render(visor,camera)
    renderer.setClearAlpha(1)
    renderer.setRenderTarget(glareMap)
    renderer.render(highlights,screen)
    meter.material.uniforms.interval.value=(dt<0||dt>.25||previousTime<0)?-1:dt
    previousTime=race.time
    meter.material.uniforms.history.value=lastReading.texture
    renderer.setRenderTarget(reading)
    renderer.render(meter,screen)
    pass.uniforms.metering.value=reading.texture
    const swap=reading
    reading=lastReading
    lastReading=swap
    renderer.setRenderTarget(negative)
    renderer.render(film,screen)
    renderer.setRenderTarget(null)
    renderer.render(develop,screen)
  }
  return {renderer,scene,camera,bike,render,resize,relight:setLight}
}

