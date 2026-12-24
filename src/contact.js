import * as T from 'three'
import {clipRange} from './culling.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// The sun sees a rigid assembly as one silhouette, regardless of how
// many different finishes it has. Keep both sidedness and every triangle.
// Each hinge still moves independently, as do the arms and legs of the suit.
export function shadowCasters(root){
  const groups=[]
  root.traverse(o=>{
    o.layers.enable(3)
    if(o.isGroup)groups.push(o)
    if(o.castShadow)o.layers.enable(5)
    // A thin component can miss four of the six faces of the reflection
    // cube while its bounding sphere still overlaps all of them.
    if(o.isMesh)o.intersectsFrustum=clipRange(o,f=>f.intersectsObject(o))
  })
  for(const group of groups){
    const buckets=new Map()
    for(const part of group.children){
      if(!part.isMesh||!part.castShadow||part.geometry.attributes.position.usage!==T.StaticDrawUsage)continue
      const side=part.material.shadowSide??[T.BackSide,T.FrontSide,T.DoubleSide][part.material.side]
      if(!buckets.has(side))buckets.set(side,[])
      buckets.get(side).push(part)
    }
    for(const [shadowSide,parts] of buckets){
      if(parts.length<2)continue
      const shapes=parts.map(part=>{
        const g=new T.BufferGeometry(),src=part.geometry
        g.setAttribute('position',src.attributes.position.clone().applyMatrix4(part.matrix))
        g.setIndex(src.index??Array.from({length:src.attributes.position.count},(_,j)=>j))
        part.castShadow=false
        part.layers.disable(5)
        return g
      })
      const shell=new T.Mesh(mergeGeometries(shapes),new T.MeshDepthMaterial({shadowSide}))
      shell.castShadow=true
      shell.layers.set(5)
      group.add(shell)
    }
  }
}

// The cascades cover trees and buildings. Here the nearest texels are
// smaller than a millimetre, so a brake hose can shade the clamp below it.
const chaser=new T.Matrix4()
export const riderLights=Array.from({length:3},(_,i)=>({
  riderLight:{value:new T.Matrix4()},
  riderTravel:{value:new T.Vector3()},
  riderTile:{value:new T.Vector2(i===1?.25:.75,i===0?.25:.75)},
  overTank:{value:new T.Vector3()},bodywork:{value:null}
}))
const depth=new T.DepthTexture(4096,4096,T.FloatType)
depth.compareFunction=T.LessEqualCompare
depth.minFilter=depth.magFilter=T.LinearFilter
// Only depth is sampled. WebGLRenderer still requires a colour attachment.
const atlas=new T.WebGLRenderTarget(4096,4096,{depthTexture:depth,format:T.RedFormat})
const sun=new T.OrthographicCamera(-1,1,1,-1,.1,5)
const lightDistance=2.45,riderRadius=1.357
sun.layers.set(5)
const mask=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false})
const target=new T.Vector3()
const handTravel={value:new T.Vector3()}
export function bikeShadows(renderer,scene,bike,field,direction,race,shutter){
  handTravel.value.set(0,0,-race.player.v*shutter).applyQuaternion(bike.quaternion)
  const draw=(object,matrix,x,y,z,radius,index)=>{
    target.set(x,y,z).applyQuaternion(object.quaternion).add(object.position)
    sun.position.copy(target).addScaledVector(direction,lightDistance)
    sun.zoom=1/radius
    sun.lookAt(target)
    sun.updateProjectionMatrix()
    sun.updateMatrixWorld()
    matrix.multiplyMatrices(sun.projectionMatrix,sun.matrixWorldInverse)
    atlas.viewport.set((index%2)*2048,(index>>1)*2048,2048,2048)
    renderer.setRenderTarget(atlas)
    renderer.render(scene,sun)
  }
  scene.overrideMaterial=mask
  renderer.autoClear=false
  renderer.setRenderTarget(atlas)
  renderer.clear(false,true,false)
  draw(bike,chaser,0,.961,-.361,.724,0)
  for(const [i,rival] of field.entries()){
    const {riderLight,riderTravel}=riderLights[i]
    riderTravel.value.set(0,0,-race.rivals[i].v*shutter).applyQuaternion(rival.quaternion)
    if(rival.visible)draw(rival,riderLight.value,0,.683,0,riderRadius,i+1)
    else riderLight.value.makeScale(0,0,0).setPosition(10,0,0)
  }
  renderer.autoClear=true
  scene.overrideMaterial=null
}

export const bikeDepth={motorDepth:{value:depth},lights:{value:riderLights.map(o=>o.riderLight.value)},tiles:{value:riderLights.map(o=>o.riderTile.value)}}
// Convert light-space depth to the radius of the solar disc on the
// receiver, using the centre of the moving bike as the blocker plane.
export const shadowDisk=new T.Vector2(sun.far-sun.near,sun.near-lightDistance)
  .multiplyScalar(.00465/(2*riderRadius))

// The sun spans about half a degree. At 11 metres a wire only covers a
// fraction of its disc, whereas the tyre touching the road cuts a sharp
// silhouette. Split the casters by depth in each SunLight cascade.
export function sunShadows(moving){
  const count=moving?7:4
  const road=moving?'':'float roadSun=1.;\n'
  return road+T.ShaderChunk.shadowmap_pars_fragment.replace(/float cascadeShadow = getShadow\([\s\S]*?\);/,`
    mat4 projection=sunShadowMatrix[cascadeOffset+i];
    mat3 axes=transpose(mat3(projection));
    vec3 scale=vec3(length(axes[0]),length(axes[1]),length(axes[2]));
    vec3 q=(projection*shadowWorldPosition).xyz;
    q.z+=sunLightShadow.shadowBias;
    // Sample the passing scenery over one exposure. The small moving
    // parts cast sharp shadows on one another in a separate atlas.
    vec3 motion=vec3(0.);
    ${moving?`
      vec3 travel=max(localLight.x,localLight.y)<.5?handTravel:riderTravel;
      motion=mat3(projection)*travel;
      q.z-=scale.z*(.024+length(travel)*.87);
    `:''}
    vec3 split=vec3(0.,0.,5.*scale.z);
    vec2 texel=sunLightShadow.shadowRadius/sunLightShadow.shadowMapSize;
    float angle=interleavedGradientNoise(gl_FragCoord.xy)*PI2;
    float closeCover=0.,highLight=0.;
    for(int j=0;j<${count};j++){
      vec2 offset=vogelDiskSample(j,${count},angle)*max(texel,.006*scale.xy);
      vec3 tap=q+vec3(offset,0.)+motion*((float(j)+.5)/${count}.-.5);
      closeCover+=texture(shadowMap,tap-split)-texture(shadowMap,tap);
    }
    for(int j=0;j<13;j++){
      vec2 offset=vogelDiskSample(j,13,angle)*max(texel,.05*scale.xy);
      highLight+=texture(shadowMap,q-split+vec3(offset,0.)+motion*((float(j)-6.)/13.));
    }
    highLight/=13.;
    ${moving?'':`
      // Keep the light above the bikes for the road's motion blur.
      // Match the cascade fade used for the combined shadow below.
      float openSun=mix(1.,highLight,sunLightShadow.shadowIntensity);
      roadSun=mix(openSun,roadSun,smoothstep(cascade.z,cascade.y,viewDepth));
    `}
    float cascadeShadow=mix(1.,(1.-closeCover/${count}.)*highLight,sunLightShadow.shadowIntensity);
  `)
}

export function shadeBikes(shader,light=riderLights[0]){
  const {riderLight,riderTravel,riderTile}=light
  Object.assign(shader.uniforms,{motorDepth:bikeDepth.motorDepth,riderLight,riderTravel,riderTile,handTravel,stemLight:{value:chaser}})
  shader.vertexShader='uniform mat4 riderLight,stemLight; uniform vec2 riderTile; varying vec3 localLight;\n'+shader.vertexShader.replace(
    '#include <project_vertex>',`
      #include <project_vertex>
      vec3 n=normalize(transformedNormal*mat3(viewMatrix));
      vec3 p=(modelMatrix*vec4(transformed,1.)).xyz;
      vec3 front=(stemLight*vec4(p+.00132*n,1.)).xyz;
      bool mount=max(max(abs(front.x),abs(front.y)),abs(front.z)*2.87)<.997;
      vec3 q=mount?front:(riderLight*vec4(p+.00235*n,1.)).xyz;
      localLight=q*vec3(.25,.25,.5)+vec3(mount?vec2(.25):riderTile,.499897);
    `)
  shader.fragmentShader=`uniform highp sampler2DShadow motorDepth;
    uniform vec3 handTravel,riderTravel;
    varying vec3 localLight;
    float closeShadow(){
      vec2 t=vec2(.82/4096.);
      vec3 a=vec3(t.x,t.y*.334,0.);
      vec3 b=vec3(t.x*.334,-t.y,0.);
      return .247*(texture(motorDepth,localLight-a)+texture(motorDepth,localLight+a)+
        texture(motorDepth,localLight-b)+texture(motorDepth,localLight+b))+.012;
    }
    `+shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',sunShadows(true))
    .replace('#include <lights_fragment_begin>',T.ShaderChunk.lights_fragment_begin.replace(
      'getSunLightInfo( sunLight, directLight );',
      'getSunLightInfo( sunLight, directLight );\n directLight.color *= closeShadow();'))
}

// Sunlight is fixed over this thirty-second run. Resolve the folds of
// distant headlands once, before the moving shadow cascades take over.
const hills=new T.Matrix4()
const relief=new T.DepthTexture(6144,3072,T.UnsignedIntType)
relief.compareFunction=T.LessEqualCompare
relief.minFilter=relief.magFilter=T.LinearFilter
export function bakeTerrain(renderer,scene,land,direction){
  const map=new T.WebGLRenderTarget(relief.image.width,relief.image.height,{depthTexture:relief,format:T.RedFormat})
  const light=new T.OrthographicCamera()
  light.layers.set(6)
  light.position.copy(direction).multiplyScalar(3100)
  light.lookAt(0,0,0)
  light.updateMatrixWorld()
  const bounds=new T.Box3()
  for(const part of land.children){
    if(part.material.transparent||part.material.isShaderMaterial||part.material.alphaTest>0)continue
    part.layers.enable(6)
    bounds.union(new T.Box3().setFromObject(part).applyMatrix4(light.matrixWorldInverse))
  }
  light.left=bounds.min.x-3
  light.right=bounds.max.x+3
  light.bottom=bounds.min.y-3
  light.top=bounds.max.y+3
  light.near=-bounds.max.z-1
  light.far=-bounds.min.z+1
  light.updateProjectionMatrix()
  hills.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
  scene.overrideMaterial=mask
  renderer.shadowMap.autoUpdate=false
  renderer.setRenderTarget(map)
  renderer.render(scene,light)
  renderer.setRenderTarget(null)
  renderer.shadowMap.autoUpdate=true
  scene.overrideMaterial=null
}

export const terrainDepth={reliefDepth:{value:relief},terrainMatrix:{value:hills}}
export function terrainLight(shader){
  Object.assign(shader.uniforms,terrainDepth)
  shader.vertexShader='uniform mat4 terrainMatrix; varying vec3 hillside;\n'+shader.vertexShader.replace(
    '#include <project_vertex>',`
      #include <project_vertex>
      vec3 worldN=normalize(transformedNormal*mat3(viewMatrix));
      vec3 p=(modelMatrix*vec4(transformed,1.)).xyz;
      hillside=.5+.5*(terrainMatrix*vec4(p+.274*worldN,1.)).xyz;
    `)
  shader.fragmentShader=`uniform highp sampler2DShadow reliefDepth;
    varying vec3 hillside;
    float otherSide(){
      vec3 c=hillside-vec3(0.,0.,.000126);
      vec2 t=vec2(.62)/vec2(textureSize(reliefDepth,0));
      vec3 a=vec3(t.x,t.y*.35,0.);
      vec3 b=vec3(t.x*.35,-t.y,0.);
      return .083+.22925*(texture(reliefDepth,c+a)+texture(reliefDepth,c-a)
        +texture(reliefDepth,c+b)+texture(reliefDepth,c-b));
    }
    `+shader.fragmentShader.replace('#include <lights_fragment_begin>',T.ShaderChunk.lights_fragment_begin.replace(
      'getSunLightInfo( sunLight, directLight );',
      'getSunLightInfo( sunLight, directLight );\n directLight.color *= mix(1.,otherSide(),smoothstep(31.,67.,length(vViewPosition)));'))
}
