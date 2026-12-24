import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { TAU, vec, grid } from './geometry.js'
import {shadeBikes} from './contact.js'

export const group=(parent,p=[0,0,0])=>{
  const g=new T.Group()
  parent.add(g);g.position.set(...p)
  return g
}

// The sea and the sky share one projection. Cloud fields compress
// towards the far horizon where they catch light on the wave faces.
export const skyDir=new T.Vector3(1.39,1,.61).normalize()
const skySpan=3.054
const alignSun=Math.atan2(skyDir.x,-skyDir.z)-2*Math.atan(Math.tan(Math.PI*(1.0412-.59497))/skySpan)
export const skyProjection=`
  vec2 skyUv(vec3 d){
    // A single turn of the panorama. Open out the cumulus ahead while
    // keeping the bright part of the source over the sun behind us.
    float halfAngle=.5*(atan(d.x,-d.z)-(${alignSun.toFixed(5)}));
    float longitude=-2.*atan(${skySpan}*sin(halfAngle),cos(halfAngle));
    float altitude=asin(clamp(d.y,0.,1.));
    // Triple the angle in Mercator space so the sky opens up
    // vertically as well as horizontally without stretching the clouds.
    float t=tan(min(altitude,1.57));
    float scaled=atan(t*(3.+4.*t*t))+.028*sin(altitude*8.12)*exp(-altitude*2.8);
    return vec2(longitude*.159155+.0412,(scaled+.046*cos(altitude))*.31831+.5);
  }`
export const shutter=1/408
export const shutterPath={value:new T.Vector3()}
export const sunlight=5.96/skyDir.y
export const surroundings={value:null}
export const controls={value:null}
export const bodywork={value:null}
export const overTank={value:new T.Vector3()}
export const overStem={value:new T.Vector3()}
// Filter passing scenery over at least half a 60 Hz frame. The road
// shutter alone is short enough for a post to flash past in a glint.
// Keep the filter independent of display cadence and replay speed.
const reflectionSpan=Math.max(1,1/(120*shutter))
export const exteriorReflection=`
uniform vec3 shutterPath;
vec3 exterior(vec3 ray,float lod){
  // A curved surface can reflect many texels into a single pixel even
  // on polished paint. Combine that footprint with the material lobe.
  float scale=.5*float(textureSize(surroundings,0).x);
  vec3 dx=dFdx(ray)*scale,dy=dFdy(ray)*scale;
  lod=.5*log2(exp2(2.*lod)+max(dot(dx,dx),dot(dy,dy)));
  vec4 centre=textureLod(surroundings,ray,lod);
  // Alpha stores 1 + inverse range. Include the edges of passing objects
  // on the sky side of the silhouette so both sides fade together.
  float around=textureLod(surroundings,ray,max(lod,3.5)).a;
  float invRange=max(0.,mix(centre.a,around,.58)-1.);
  vec3 arc=(shutterPath-ray*dot(ray,shutterPath))*invRange*${reflectionSpan.toFixed(4)};
  float extent=scale*length(arc)*exp2(-lod);
  if(extent<.5)return centre.rgb;
  // Combine the width of one third of the streak with the surface
  // roughness. Three overlapping footprints span the full exposure.
  float level=lod+.5*log2(1.+extent*extent/9.);
  vec3 streak=textureLod(surroundings,ray-arc/3.,level).rgb
             +textureLod(surroundings,ray,level).rgb
             +textureLod(surroundings,ray+arc/3.,level).rgb;
  return mix(centre.rgb,streak/3.,.88*smoothstep(.5,1.6,extent));
}
`
// Use the depth stored in the probe to reproject nearby objects from
// the reflecting surface. Misses see the distant environment.
export const probeReflection=`
vec3 nearby(highp samplerCube photo,vec3 rel,vec3 dir,vec3 fallback,float lod,float guess){
  float d=dot(dir,rel);
  vec3 v=rel+dir*max(.047,guess-d*.86);
  vec4 sample1=textureLod(photo,v,max(.74,lod*.71));
  float z=-sample1.a;
  float q=z*z-dot(rel,rel)+d*d;
  float travel=sqrt(max(.0001,q))-d;
  if(z<=0.||travel<=.009||q<=0.)return fallback;
  vec4 hit=textureLod(photo,rel+dir*travel,lod);
  // Fade tangential intersections and the boundary of the local
  // capture instead of switching from bodywork to open sky in one pixel.
  float valid=smoothstep(0.,.007,q)*smoothstep(0.,.065,-hit.a)
    *(1.-smoothstep(.02,.147,abs(z+hit.a)))*smoothstep(.009,.072,travel);
  return mix(fallback,hit.rgb,valid*.947);
}
`

const solid=new WeakSet()
export function finish(color,roughness=.4,metalness=.06,extra={}) {
  const ctor=extra.clearcoat||extra.specularIntensity!==undefined?T.MeshPhysicalMaterial:T.MeshStandardMaterial
  const mat=new ctor({color,roughness,metalness,...extra})
  if(!Object.keys(extra).length)solid.add(mat)
  if(!extra.transparent)mat.onBeforeCompile=shader=>{
    shadeBikes(shader,mat.userData.lighting)
    Object.assign(shader.uniforms,{surroundings,controls,bodywork,overStem,overTank,shutterPath},mat.userData.lighting)
    shader.vertexShader='attribute float skyAccess; centroid varying float visibility;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n visibility=skyAccess;')
    shader.fragmentShader=`uniform highp samplerCube surroundings,controls,bodywork;
      uniform vec3 overStem,overTank;
      centroid varying float visibility;
      ${exteriorReflection}
      ${probeReflection}
      `+shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>', T.ShaderChunk.envmap_physical_pars_fragment.replace(
        'return envMapColor.rgb * envMapIntensity;',
        `float lod=clamp(log2(1.+88.*roughness*roughness),0.,8.);
         vec3 r=exterior(reflectVec,lod);
         vec3 point=cameraPosition-transformDirectionByInverseViewMatrix(normalize(vViewPosition),viewMatrix)*length(vViewPosition);
         vec3 rel=point-overStem;
         vec3 dist=point-overTank;
         // Use the depth of the instrument or garment seen by the probe.
         // Exit rays that miss a nearby part keep the unshifted sky.
         float d=length(rel);
         if(d<.79) r=mix(r,nearby(controls,rel,reflectVec,r,lod,.44),1.-smoothstep(.48,.79,d));
         float e=length(dist);
         if(e<1.3) r=mix(r,nearby(bodywork,dist,reflectVec,r,lod,.51),1.-smoothstep(.57,1.3,e));
         // Preserve the sky reflected in polished metal without clipping
         // it to the same value as a glint of direct sunlight.
         float contrast=.406+.619*smoothstep(.143,.972,max(r.b,r.r));
         return mix(r*(1.30-.52*smoothstep(.183,.427,roughness))*contrast,envMapColor.rgb*envMapIntensity,smoothstep(.445,.81,roughness));`))
      // The probes already contain the sky, road and shaded interior.
      // Adding the hemispheric light again lifts every specular black.
      .replace('#include <lights_fragment_maps>',`
        radiance=vec3(0.);
        clearcoatRadiance=vec3(0.);
        #include <lights_fragment_maps>
      `)
      // A fine cylindrical highlight spreads across the pixel aperture.
      // Combine the widths in quadrature so a polished adjuster retains
      // its reflection when several normals fall inside a single pixel.
      .replace('#include <lights_physical_fragment>',T.ShaderChunk.lights_physical_fragment.replace(
        'material.roughness += geometryRoughness;',
        'material.roughness = length(vec2(material.roughness,geometryRoughness*.52));'))
      .replace('#include <aomap_fragment>',`
        // Local diffuse bounce from the roadside and tarmac. Use
        // broad lobes of the helmet probe to retain the sky direction
        // and the colour of the ground through passing shadows.
        vec3 nw=normal*mat3(viewMatrix);
        vec3 side=normalize(cross(nw,abs(nw.y)<.9?vec3(0.,1.,0.):vec3(0.,0.,1.)));
        vec3 tangent=cross(side,nw);
        vec3 bounce=.25*(textureLod(surroundings,nw+.81*side,6.77).rgb+
          textureLod(surroundings,nw-.81*side,6.77).rgb+
          textureLod(surroundings,nw+.81*tangent,6.77).rgb+
          textureLod(surroundings,nw-.81*tangent,6.77).rgb);
        // The underside sees a large solid angle of sunlit aggregate.
        // Use the low-frequency road reflection to fill it as the rider
        // rises out of the shadow of the bike and returns to the road.
        float down=1.-smoothstep(-.72,.36,nw.y);
        vec3 ground=textureLod(surroundings,vec3(.28*nw.x,-1.,.28*nw.z),6.5).rgb;
        vec3 roadBounce=min(bounce,vec3(.75))*vec3(.517,.535,.57)+min(ground,vec3(.415))*(.239+.916*down);
        reflectedLight.indirectDiffuse+=roadBounce*diffuseColor.rgb*(1.-metalnessFactor);
        float access=.139+.861*pow(saturate(visibility),1.317);
        reflectedLight.indirectDiffuse *= access;
        // Tight specular lobes are already occluded along the reflected
        // ray by the two local probes. Only broad lobes see the full
        // hemisphere sampled by the diffuse visibility bake.
        float broad=smoothstep(.089,.476,material.roughness);
        reflectedLight.indirectSpecular *= mix(sqrt(access),access,broad);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= mix(1.,access,.246+.754*smoothstep(.089,.476,material.clearcoatRoughness));
        #endif
      `)
      .replace('#include <opaque_fragment>',`
        #include <opaque_fragment>
        // Only the local reflection probes need distance in alpha.
        // The main camera keeps the actual coverage of each part.
        #ifdef OPAQUE
          if(overTank.x>9000.)gl_FragColor.a=-length(vViewPosition);
        #endif
      `)
  }
  return mat
}
export function mesh(o,g,m,p=[0,0,0]) {
  const a=new T.Mesh(g,m)
  a.position.set(...p)
  a.receiveShadow=true
  a.castShadow=!m.transparent
  o.add(a)
  return a
}
export function box(o,m,p,size,r=.003) {
  // RoundedBoxGeometry duplicates the corners of every triangle. Index
  // matching vertices before batching, preserving the normal and UV seams
  // for the helmet, both reflection probes and all shadow views.
  return mesh(o,mergeVertices(new RoundedBoxGeometry(...size,2,r),1e-8),m,p)
}
export function ball(o,m,p,size) {
  const a=mesh(o,new T.SphereGeometry(1,36,24),m,p)
  a.scale.set(...size);return a
}
export function bar(o,m,p,q,r,r2=r,n=24,open=false) {
  const start=vec(p),end=vec(q)
  const dir=end.clone().sub(start)
  const a=mesh(o,new T.CylinderGeometry(r2,r,dir.length(),n,1,open),m,start.lerp(end,.5).toArray())
  a.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())
  return a
}
export function tube(o,m,pts,r,n=8,closed=false) {
  const path=new T.CatmullRomCurve3(pts.map(vec),closed)
  return mesh(o,new T.TubeGeometry(path,Math.max(pts.length*4,18),r,n,closed),m)
}
export function ring(o,m,p,r,w,axis='x') {
  const a=mesh(o,new T.TorusGeometry(r,w,10,64),m,p)
  if(axis==='x')a.rotation.y=Math.PI*.5
  if(axis==='y')a.rotation.x=Math.PI*.5
  return a
}

// Longitudinal cross sections [x,y,z,halfWidth,halfHeight]. Use a slightly
// squared ellipse for moulded panels and interpolate the section profiles.
export function loft(o,m,sections,power=1,axis='z',segments=40,rings=4) {
  const curves=[0,1,2,3,4].map(i=>new T.SplineCurve(sections.map((row,j)=>new T.Vector2(j,row[i]))))
  const signed=x=>Math.sign(x)*Math.abs(x)**power
  const g=grid(segments,(sections.length-1)*rings,(b,u,v)=>{
    const [x,y,z,w,h]=curves.map(c=>c.getPoint(v).y)
    const a=(u-.5)*TAU
    const dx=w*signed(Math.sin(a)),dy=h*signed(Math.cos(a))
    const p=axis==='y'?[x+dx,y,z+dy]:[x+dx,y+dy,z]
    b.vertex(p,[1,1,1],u,v)
  })
  // A longitudinal shell faces out when z decreases towards its nose.
  if((axis==='y'&&sections[0][1]>sections.at(-1)[1])||(axis==='z'&&sections[0][2]<sections.at(-1)[2])){
    const idx=g.index.array
    for(let k=0;k<idx.length;k+=3)[idx[k],idx[k+2]]=[idx[k+2],idx[k]]
    g.computeVertexNormals()
  }
  // Close lighting seams on smooth profiles.
  const normals=g.attributes.normal
  const av=new T.Vector3(),bv=new T.Vector3()
  for(let i=0;i<normals.count;i+=segments+1){
    av.fromBufferAttribute(normals,i).add(bv.fromBufferAttribute(normals,i+segments)).normalize()
    normals.setXYZ(i,av.x,av.y,av.z)
    normals.setXYZ(i+segments,av.x,av.y,av.z)
  }
  return mesh(o,g,m)
}

// Bolts, collars and painted fittings use the same shading model. Carry
// the three constant surface parameters on the rigid assembly instead
// of submitting a new draw for every alloy on every cube face.
function fittings(){
  const hardware=finish(0xffffff,1,1,{vertexColors:true})
  const shadeMetal=hardware.onBeforeCompile
  hardware.onBeforeCompile=shader=>{
    shadeMetal(shader)
    shader.vertexShader='attribute vec2 surface; flat varying vec2 finishRG;\n'+
      shader.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\nfinishRG=surface;')
    shader.fragmentShader='flat varying vec2 finishRG;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=finishRG.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=finishRG.y;')
  }
  return hardware
}
const hardware=fittings()

// The welded fittings normally share one material with the cockpit.
// Each machine needs its own light and reflection uniforms.
export function lightBike(root,lighting){
  const metal=fittings()
  root.traverse(part=>{
    if(!part.isMesh)return
    if(part.material===hardware)part.material=metal
    const mat=part.material
    if(mat.uniforms?.tankProbe){
      mat.uniforms.tankProbe=lighting.bodywork
      mat.uniforms.overTank=lighting.overTank
    }else if(!mat.transparent)mat.userData.lighting=lighting
  })
}

function setFinish(g,mat){
  const n=g.attributes.position.count
  const paint=new T.BufferAttribute(new Float32Array(n*3),3)
  const surface=new T.BufferAttribute(new Float32Array(n*2),2)
  for(let i=0;i<n;i++){
    paint.setXYZ(i,mat.color.r,mat.color.g,mat.color.b)
    surface.setXY(i,mat.roughness,mat.metalness)
  }
  g.setAttribute('color',paint)
  g.setAttribute('surface',surface)
}

export function weld(parent) {
  const byMat=new Map()
  for(const a of parent.children) if(a.isMesh&&!a.material.transparent){
    const key=solid.has(a.material)?hardware:a.material
    if(!byMat.has(key))byMat.set(key,[])
    byMat.get(key).push(a)
  }
  for(const [mat,parts] of byMat) {
    if(parts.length<2)continue
    const merged=mergeGeometries(parts.map(a=>{
      a.updateMatrix()
      const g=a.geometry
      if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
      if(mat!==hardware)g.deleteAttribute('color')
      else if(a.material!==hardware)setFinish(g,a.material)
      return g.applyMatrix4(a.matrix)
    }))
    if(!merged)continue
    for(const a of parts){parent.remove(a);a.geometry.dispose()}
    mesh(parent,merged,mat)
  }
}
export function materials(maps) {
  const leather=maps.leatherN
  leather.repeat.set(1.95,1.38)
  const textile={normalMap:leather,normalScale:new T.Vector2(.68,.68)}
  return {
    black:finish(0x141415,.283,.24),rubber:finish(0x121114,.67,.03),
    alloy:finish(0xaaa9a6,.143,.938),chrome:finish(0xd7d6d1,.114,.916),
    steel:finish(0x353538,.215,.79),gun:finish(0x171719,.207,.57),
    ti:finish(0x928577,.32,.81),gold:finish(0xfdd172,.108,.938),
    blue:finish(0x0037cc,.113,.241,{clearcoat:.899,clearcoatRoughness:.041}),
    red:finish(0x920012,.18,.359,{clearcoat:1,clearcoatRoughness:.105}),
    white:finish(0xf9eedc,.39,.02,textile),
    suede:finish(0x151517,.48,.02,textile),hide:finish(0x900910,.43,.035,textile),
    visor:finish(0x0c0f13,.088,.15,{clearcoat:.57,clearcoatRoughness:.072}),
    yellow:finish(0x9cb802,.161,.086,{clearcoat:1,clearcoatRoughness:.09}),
    glass:finish(0xa2b9d5,.15,.46,{transparent:true,depthWrite:false,opacity:.18,side:T.DoubleSide}),
  }
}
