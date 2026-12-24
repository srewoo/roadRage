import * as T from 'three'
import {canvasMap,TAU} from './geometry.js'
import {skyDir} from './model.js'
import {cloudLight,sunFilter,dusk,glow,nocturnal} from './daylight.js'

// The flags and the lean of the trees give the breeze its heading.
// Roofs and sea stacks sit in the same air a few metres higher up.
export const breeze=new T.Vector3(.846,0,.533)

// Every puff is a camera-facing quad whose four vertices start at the
// emitter. Its whole path is a function of the race clock, so replays,
// pauses and any frame rate show the same smoke in the same place.
const quad=`
  attribute vec3 color;
  uniform float clock;
  uniform vec3 wind;
  varying vec2 st;
  varying vec3 at;
  varying float fade,seed;
  float hash(float n){return fract(sin(n*91.345)*47453.5453);}
  void place(vec3 p,float size){
    at=p;
    st=uv;
    vec4 mv=viewMatrix*vec4(p,1.);
    mv.xy+=(uv-.5)*size;
    gl_Position=projectionMatrix*mv;
  }`

// Warm smoke leaves the pot upright, cools within a few metres and
// then travels with the wind. The gusts belong to the moment a puff
// was released, which keeps a meandering plume in one piece.
const plumeVert=quad+`
  uniform vec4 shape;
  void main(){
    float life=shape.x*(.8+.4*hash(color.y*7.1));
    float turn=clock/life+color.x;
    float age=fract(turn)*life,born=clock-age;
    seed=color.y+.137*floor(turn);
    float lift=shape.y*((1.-exp(-.55*age))/.55+.16*age);
    float carry=age-(1.-exp(-1.4*age))/1.4;
    vec3 veer=vec3(sin(.61*born+6.*color.x),0.,cos(.47*born+4.*color.x));
    vec3 p=position+vec3(0.,lift,0.)+wind*carry*(1.+.22*sin(.33*born+9.*color.x))
      +veer*.3*length(wind)*.16*age
      +(vec3(hash(seed),hash(seed+.3),hash(seed+.7))-.5)*(.04+.13*age);
    fade=smoothstep(0.,.3,age)*pow(1.-age/life,1.6)/(1.+.5*age);
    place(p,(shape.z+shape.w*sqrt(age))*(.85+.3*hash(seed+.5))*color.z);
  }`

// A swell reaches each rock at the same moment as its ring of wash.
// Most waves only lap at the foot. A few throw water well up the face,
// where drag stops the drops and the wind carries the finest of them.
const sprayVert=quad+`
  void main(){
    float period=${(TAU/2.16).toFixed(4)};
    float turn=(.879*(.57*position.x+.82*position.z)+2.16*clock)/${TAU.toFixed(5)};
    float force=hash(floor(turn)*.173+color.x*31.);
    force*=force;
    float t=fract(turn)*period-.4*hash(color.y*3.7);
    seed=color.y+.211*floor(turn);
    float reach=sqrt(color.z);
    float v0=(2.+9.*force)*reach*(.1+.9*hash(seed+.2)),drop=2.4;
    float slowed=(1.-exp(-1.5*t))/1.5;
    float bearing=${TAU.toFixed(5)}*hash(seed+.4);
    vec3 p=position+vec3(0.,(v0+drop)*slowed-drop*t,0.)
      +vec3(cos(bearing),0.,sin(bearing))*(.3+1.3*hash(seed+.6))*reach*slowed
      +wind*.55*(t-slowed);
    fade=force*smoothstep(0.,.14,t)*(1.-smoothstep(.4*period,.92*period,t))
      *smoothstep(-.5,.3,p.y-position.y)*step(0.,t);
    place(p,(.3+max(t,0.))*pow(color.z,.6)*(.6+.8*hash(seed+.8)));
  }`

const frag=cloudLight+`
  uniform vec3 tint,toSun,fogColor;
  uniform float density,fogDensity;
  varying vec2 st;
  varying vec3 at;
  varying float fade,seed;
  float grain(vec2 p){
    vec3 q=fract(p.xyx*.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float value(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),
      mix(grain(i+vec2(0.,1.)),grain(i+1.),f.x),f.y);
  }
  void main(){
    vec2 q=2.*st-1.;
    float turn=seed*40.;
    vec2 r=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*q;
    float wisp=.62*value(r*1.7+seed*17.)+.38*value(r*4.3-seed*9.);
    float a=smoothstep(1.,.12,length(q)+.62*(wisp-.5))*fade*density;
    if(a<.003)discard;
    // The sun reaches the top and the near side of a thin puff. Looking
    // towards the sun the drops scatter far more light than they absorb.
    vec3 ray=normalize(at-cameraPosition);
    float forward=pow(max(0.,dot(ray,toSun)),5.);
    float sun=sunshine(at)*(.74+.26*q.y+.9*forward);
    vec3 c=tint*(vec3(.31,.39,.5)+vec3(2.3,2.14,1.9)*sun)*(.86+.28*wisp);
    float path=max(0.,length(at-cameraPosition)-4.);
    float marine=exp(-.037*max(0.,at.y))*smoothstep(78.,586.,path);
    vec3 air=mix(vec3(.222,.336,.526),fogColor,smoothstep(108.,826.,path));
    c=mix(air,c,exp(-(fogDensity*path+.213*marine)*vec3(.87,1.,1.26)));
    gl_FragColor=vec4(c,a);
  }`

// Leave the alpha of the frame alone. The road stores its shadow there
// and the shutter compares it between neighbouring samples.
function veil(vertexShader,uniforms){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,vertexShader,fragmentShader:frag,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    uniforms:{...sunFilter,toSun:{value:skyDir},fogColor:{value:new T.Color(0xadc8e7)},fogDensity:{value:.00068},...uniforms}
  })
}

// Coal and peat smoke is thin and slightly blue against a dark roof.
export const chimneySmoke=clock=>veil(plumeVert,{clock,wind:{value:breeze.clone().multiplyScalar(2.4)},
  shape:{value:new T.Vector4(6.4,1.05,.3,.62)},tint:{value:new T.Color(.4,.41,.45)},density:{value:.7}})
// Fine drops hang at the foot of a fall and drift across the rock.
export const fallMist=clock=>veil(plumeVert,{clock,wind:{value:breeze.clone().multiplyScalar(1.5)},
  shape:{value:new T.Vector4(4.6,.42,.7,1.5)},tint:{value:new T.Color(.93,.96,1)},density:{value:.42}})
export const seaSpray=clock=>veil(sprayVert,{clock,wind:{value:breeze.clone().multiplyScalar(5.2)},
  tint:{value:new T.Color(.93,.96,1)},density:{value:.42}})

// Phase, seed and strength travel in the colour slot of the batch.
// For spray the first value identifies the rock, so its puffs share a wave.
export function emit(batch,p,count,strength,random,rock){
  for(let i=0;i<count;i++)batch.quad(p,p,p,p,[rock??(i+random())/count,random(),strength])
}

// Only the helmet camera needs these. The bounds cover the whole drift
// so a plume stays on screen after its chimney has left the frame.
export function drift(mesh,reach){
  if(!mesh)return
  mesh.layers.set(4)
  // Draw after the panes and the wash that lie behind the drifting air.
  mesh.renderOrder=2
  const g=mesh.geometry
  g.computeBoundingBox()
  g.boundingBox.expandByScalar(reach)
  g.computeBoundingSphere()
  g.boundingSphere.radius+=reach
  return mesh
}

// A room seen from the street in daylight is close to black. What
// reads from the road is the lampshade and the wall right behind it.
// After sunset the same rooms are the brightest things in the street,
// and many more households have drawn a blind across a lit window.
// The row of the texture coordinate says which: 0 a room with its lamp
// on all day, 1 a blind lit at dusk, 2 the lens of a street lantern.
export function lamplight(){
  const map=canvasMap(256,256,(c,w,h)=>{
    c.fillStyle='#0a0705'
    c.fillRect(0,0,w,h)
    const halo=c.createRadialGradient(.63*w,.4*h,4,.63*w,.42*h,.62*w)
    halo.addColorStop(0,'rgba(255,176,98,.62)')
    halo.addColorStop(.35,'rgba(214,122,58,.24)')
    halo.addColorStop(1,'rgba(90,44,20,0)')
    c.fillStyle=halo
    c.fillRect(0,0,w,h)
    // A framed picture and the edge of a dresser catch the same light.
    c.fillStyle='rgba(120,78,44,.5)'
    c.fillRect(.14*w,.24*h,.2*w,.26*h)
    c.fillStyle='rgba(24,14,9,.85)'
    c.fillRect(.16*w,.27*h,.16*w,.2*h)
    c.fillRect(.42*w,.66*h,.5*w,.34*h)
    c.fillStyle='#2a1a10'
    c.fillRect(.618*w,.5*h,.024*w,.17*h)
    c.filter='blur(2.5px)'
    c.fillStyle='#ffe3b4'
    c.beginPath()
    c.moveTo(.555*w,.5*h);c.lineTo(.705*w,.5*h);c.lineTo(.67*w,.34*h);c.lineTo(.59*w,.34*h)
    c.fill()
  })
  return new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{map:{value:map},dusk,glow},
    vertexShader:`attribute vec3 color;
      varying vec3 tint;
      varying vec2 st;
      void main(){
        tint=color;st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`uniform sampler2D map;
      uniform float dusk;
      uniform vec3 glow;
      varying vec3 tint;
      varying vec2 st;
      void main(){
        float kind=floor(st.y+.002);
        vec2 uv=vec2(st.x,st.y-kind);
        vec3 c;
        if(kind<.5)c=texture2D(map,uv).rgb*tint*mix(vec3(1.),1.9*glow,dusk);
        else{
          if(dusk<.5)discard;
          if(kind<1.5){
            // The lamp stands to one side behind the cloth and its folds.
            vec2 q=uv-vec2(.5+.22*(tint.b-.5),.42);
            float folds=.88+.12*sin(44.*uv.x+2.6*sin(5.*uv.y+9.*tint.r));
            c=tint*(.3+.62*exp(-3.4*dot(q,q)))*folds*smoothstep(0.,.05,uv.y)*1.5*glow;
          }else c=tint*glow;
        }
        gl_FragColor=vec4(c,1.);
      }`
  })
}

// Lantern light adds to the skylight already on the road. Scaling what
// is there keeps the grain of the asphalt, the paint and the shadows of
// the bikes inside the pool. The vertex colour is lamp over sky, with
// the warmth of the lamp set against the cool evening grade.
export function lanternPool(){
  const pool=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
    blending:T.CustomBlending,blendSrc:T.DstColorFactor,blendDst:T.OneFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    vertexShader:`attribute vec3 color;
      varying vec3 gain;
      void main(){
        gain=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:'varying vec3 gain;void main(){gl_FragColor=vec4(gain,1.);}'
  })
  nocturnal.add(pool)
  pool.visible=false
  return pool
}

// Each insect wanders around its own patch of verge and glows for a
// moment every few seconds. It is small, opaque and writes depth, so
// the shutter streaks a near one past the helmet at the right rate.
export function fireflies(clock){
  const flies=new T.ShaderMaterial({
    uniforms:{clock,glow},
    vertexShader:`attribute vec3 color;
      uniform float clock;
      varying vec2 st;
      varying float lit;
      void main(){
        float a=6.2832*color.x,b=6.2832*color.y;
        float turn=clock/(2.6+2.6*color.y)+color.x;
        float beat=fract(turn);
        lit=smoothstep(0.,.07,beat)*(1.-smoothstep(.11,.3,beat))*color.z;
        vec3 p=position+vec3(1.5*sin(.31*clock+a)+.6*sin(.83*clock+b),
          .34*sin(.47*clock+a+b)+.14*sin(1.3*clock+a),
          1.5*cos(.27*clock+b)+.6*sin(.71*clock+a));
        vec4 mv=viewMatrix*vec4(p,1.);
        // Hold at least a pixel and a half, and spread the same light over it.
        float size=max(.03,-.0017*mv.z);
        lit*=.03*.03/(size*size);
        st=2.*uv-1.;
        mv.xy+=st*size;
        gl_Position=lit<.004?vec4(2.,2.,2.,1.):projectionMatrix*mv;
      }`,
    fragmentShader:`uniform vec3 glow;
      varying vec2 st;
      varying float lit;
      void main(){
        float r=dot(st,st);
        if(r>1.)discard;
        gl_FragColor=vec4(vec3(.66,1.,.2)*glow*(9.*lit*(1.-.6*r)),1.);
      }`
  })
  nocturnal.add(flies)
  flies.visible=false
  return flies
}
