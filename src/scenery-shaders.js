/* GLSL for the terrain pass: one program shades road, verge, rock, foliage,
   water, signs and tunnel surfaces, selected per vertex by `material`. */
window.ApexSceneryShaders = (() => {
  'use strict';
  const vertex = `
  attribute vec3 position; attribute vec2 uv; attribute vec3 tint; attribute float material;
  uniform vec3 eye; uniform vec3 mirrorPlane; uniform float mirrorPass; uniform vec4 camera; uniform vec4 lens; uniform float pixelAspect;
  varying vec2 texCoord; varying vec3 color; varying float kind; varying float depth; varying vec3 worldPoint;
  void main(){
    vec3 p=position-eye;
    float x=p.x*camera.x-p.z*camera.y;
    float z=p.z*camera.x+p.x*camera.y;
    if(mirrorPass>.5) p.y=2.*(mirrorPlane.x*x+mirrorPlane.y*z-mirrorPlane.z)-p.y;
    float y=p.y-camera.z*z;
    vec2 pixel=vec2(x*lens.x, y*lens.x+lens.y*z);
    vec2 rolled=vec2(camera.w*pixel.x-lens.z*pixel.y,lens.z*pixel.x+camera.w*pixel.y);
    gl_Position=vec4(rolled.x*pixelAspect,rolled.y,z*1.0004-.241,z);
    if(mirrorPass>.5 && (material<2.5||(material>13.5&&material<14.5)||(material>15.5&&material<16.5)))gl_Position=vec4(-2.,-2.,0.,1.);
    texCoord=uv; color=tint; kind=material; depth=z;worldPoint=position;
  }`;
  const fragment = `
  precision highp float;
  uniform sampler2D roadMap; uniform sampler2D earthMap; uniform sampler2D treeMap; uniform sampler2D atlasMap; uniform sampler2D meadowMap; uniform sampler2D biomeMap;
  uniform sampler2D reflectedMap; uniform sampler2D skyMap;
  uniform float isCoast; uniform float isLondon; uniform vec3 eye; uniform vec4 stormParams; uniform vec4 skyBox; uniform vec4 screenParams;
  varying vec2 texCoord; varying vec3 color; varying float kind; varying float depth; varying vec3 worldPoint;
  vec3 surfaceNormal(){
    #ifdef SURFACE_DERIVATIVES
      vec3 normal=normalize(cross(dFdx(worldPoint),dFdy(worldPoint)));
      if(dot(normal,eye-worldPoint)<0.)normal=-normal;
      return normal;
    #else
      return vec3(0.,1.,0.);
    #endif
  }
  float graniteZone(float d){return (1.-max(isCoast,isLondon))*smoothstep(850.,1160.,d)*(1.-smoothstep(1630.,1810.,d));}
  float ridgeZone(float d){return (1.-max(isCoast,isLondon))*smoothstep(2250.,2650.,d);}
  vec3 stoneSample(vec2 uv){return texture2D(treeMap,vec2(.5015)+fract(uv)*.497).rgb;}
  vec3 rockSurface(vec3 tint){
    // Triplanar mineral detail keeps vertical cuts isotropic. A horizontal
    // ground UV stretched up a wall produces implausible metre-wide stripes.
    vec3 weights=pow(abs(surfaceNormal()),vec3(4.));weights/=max(.001,weights.x+weights.y+weights.z);
    vec3 stone=stoneSample(worldPoint.yz*.29)*weights.x+
      stoneSample(worldPoint.xz*.29)*weights.y+stoneSample(worldPoint.xy*.29)*weights.z;
    float grain=texture2D(earthMap,vec2(worldPoint.x+worldPoint.z*.61,worldPoint.y+worldPoint.z*.32)*.71).r;
    float mineral=texture2D(meadowMap,worldPoint.xz*.016+worldPoint.y*.009).r;
    float seam=pow(abs(sin(worldPoint.y*.49+worldPoint.x*.037+worldPoint.z*.018+mineral*2.4)),.33);
    float fissure=1.-smoothstep(.045,.10,abs(fract(worldPoint.y*.16+worldPoint.z*.013+mineral*.18)-.5));
    vec3 granite=mix(vec3(.53,.55,.53),vec3(.79,.77,.71),smoothstep(.20,.66,stone.r));
    vec3 coastal=mix(vec3(.46,.44,.38),vec3(.68,.62,.52),smoothstep(.22,.68,stone.r));
    vec3 rock=mix(granite,coastal,isCoast);
    rock*=.78+mineral*.19+grain*.20+seam*.025-fissure*.055;
    return rock*mix(vec3(1.),tint*1.4,.68);
  }
  float shelter(float d){return (1.-max(isCoast,isLondon))*smoothstep(1860.,1868.,d)*(1.-smoothstep(1976.,1984.,d));}
  float water(vec2 pos){
    float x=pos.x,d=pos.y+isCoast*119.8,cell=floor(d/18.);
    float cx=3.15*sin(cell*2.17+.74);
    float dz=(d-cell*18.-9.-1.5*sin(cell*1.327))/(4.15+1.7*cos(cell*.83));
    float dx=(x-cx+.18*sin(d*1.43+x)+.14*sin(d*.52-x*2.))/(1.07+.49*sin(cell*1.81+.6));
    float edge=dx*dx+dz*dz+.13*sin(d*2.03+x*5.7)+.08*sin(d*.97-x*8.3);
    float pool=1.-smoothstep(.62,1.27,edge);
    float tyre=1.-smoothstep(.13,.54,abs(abs(abs(x)-2.32)-.76));
    float film=.54+.049*sin(d*.083+x*.7)+.039*sin(d*.027-x*.41)-.113*tyre;
    return mix(film+(1.-film)*pool,.19+.077*min(abs(x)/4.65,1.)+.022*sin(d*.12),shelter(d));
  }
  vec3 stormGrade(vec3 c) {
    float light=dot(c,vec3(.28,.59,.13));
    return mix(vec3(light),c,.65)*vec3(.57,.65,.72)+vec3(.023,.027,.029);
  }
  vec3 reflected(vec2 uv) {
    vec4 object=texture2D(reflectedMap,clamp(uv,vec2(.001),vec2(.999)));
    vec2 screen=vec2(uv.x,1.-uv.y);
    // Mirror the panorama about the camera's local road horizon.
    float across=screen.x-.5;
    float horizon=screenParams.z+screenParams.w*across;
    vec2 sky=vec2(screen.x,2.*horizon-screen.y);
    vec2 lookup=clamp((sky-skyBox.xy)/skyBox.zw,vec2(.002),vec2(.998));
    vec3 background=texture2D(skyMap,lookup).rgb;
    return object.rgb+background*(1.-object.a);
  }
  vec3 wetRoad(vec3 dry,float paint){
    float wet=water(texCoord);
    float pool=smoothstep(.68,.98,wet);
    vec2 coord=gl_FragCoord.xy/screenParams.xy;
    vec2 grit=vec2(texture2D(roadMap,texCoord*.51).r,texture2D(roadMap,texCoord.yx*.51+vec2(.312)).g)-vec2(.375);
    // Ripples disperse in puddles. The world-space cell and phase remain on the road.
    vec2 cell=floor(texCoord*2.5), st=fract(texCoord*2.5)-.5;
    float phase=fract(stormParams.y*1.46+sin(dot(cell,vec2(.73,2.7)))*3.15);
    float radius=length(st), edge=radius-phase*.66;
    float ring=exp(-edge*edge*450.)*sin(edge*64.)*(1.-phase)*pool;
    vec2 smear=(grit*vec2(.021,.035)*(1.-pool*.75) + ring*st*.012) *
      (.35+.65*(1.-smoothstep(18.,74.,depth)));
    vec3 ref=reflected(coord+smear);
    float grazing=pow(clamp(1.-stormParams.z/max(.8,depth),0.,1.),2.);
    float gran=grit.x*grit.y*7.+grit.x*.43;
    float spec=clamp(.045+wet*.14+grazing*.23+pool*(.35+.13*grazing)+gran*.14,0.,.87)*(1.-shelter(texCoord.y)*.54);
    vec3 diffuse=dry*mix(vec3(.45,.50,.55),vec3(.35,.41,.45),pool);
    vec3 result=mix(diffuse,ref,spec);
    return mix(result,mix(dry*vec3(.63,.69,.71),ref,.12+grazing*.2+pool*.15),paint);
  }
  void main(){
    float alpha=1.; vec3 base=color;
    if(kind<.5){
      vec3 asphalt=texture2D(roadMap,texCoord*.21).rgb;
      float patch=texture2D(roadMap,texCoord*.026+vec2(.19,.38)).r;
      float fine=texture2D(roadMap,texCoord*.83+vec2(.31,.18)).g;
      float tyre=exp(-pow((abs(texCoord.x)-2.3)*1.45,2.));
      float slab=floor(texCoord.y/29.);
      float extent=1.05+.28*sin(slab*2.13),centre=2.75*sin(slab*1.71);
      float repair=(1.-smoothstep(extent-.045,extent+.025,abs(texCoord.x-centre)))*
        (1.-smoothstep(2.3,2.42,abs(mod(texCoord.y,29.)-13.5)))*step(.32,fract(sin(slab*2.871)*41.37));
      float border=smoothstep(extent-.09,extent-.04,abs(texCoord.x-centre))*repair;
      base=asphalt*vec3(.91,.94,.98)*(.87+.18*patch-.035*tyre)+vec3(.013,.017,.023)+(fine-.40)*.045;
      base=mix(base,base*.64+vec3(.017,.020,.022),repair*.70);
      base*=1.-border*.11;
      float dust=smoothstep(4.12,4.67,abs(texCoord.x)+.08*sin(texCoord.y*1.7))*(.14+.18*patch);
      base=mix(base,vec3(.43,.39,.31),dust*(1.-stormParams.x*.6));
    }else if(kind<1.5){
      vec3 earth=texture2D(earthMap,texCoord*.185).rgb;
      float patch=texture2D(earthMap,texCoord*.029).r;
      float grass=smoothstep(5.55,12.0,abs(texCoord.x))*(.79+patch*.15);
      float gravel=texture2D(roadMap,texCoord*.35).r;
      vec3 hillside=texture2D(meadowMap,texCoord*.033+vec2(.21,.11)).rgb;
      float stony=clamp((hillside.r-hillside.g)*4.,0.,.6);
      vec3 meadow=mix(hillside*vec3(1.06,1.17,1.12),vec3(dot(hillside,vec3(.30,.56,.14)))*vec3(1.12,1.12,1.07),stony);
      vec3 shoulder=vec3(.17,.16,.14)+earth*.48+gravel*.19;
      float verge=smoothstep(5.1,11.4,abs(texCoord.x)+(patch-.51)*7.5);
      base=mix(shoulder,meadow*(.74+patch*.42)+earth*.17,verge)*(.88+patch*.24);
      if(isCoast>.5){
        float fleck=dot(earth,vec3(.33));
        vec3 grass=vec3(.30,.29,.16)+vec3(.40,.32,.16)*fleck;
        base=mix(base,mix(grass,vec3(.68,.58,.41),smoothstep(.53,.72,hillside.r)),verge*.56);
      }else if(isLondon>.5){
        base=mix(base,vec3(.27,.34,.23)+earth*.21,verge*.66);
      }else{
        float granite=graniteZone(texCoord.y),ridge=ridgeZone(texCoord.y);
        float forest=(1.-granite*.88-ridge*.66);
        vec3 duff=mix(vec3(.19,.22,.16),vec3(.39,.36,.25),patch)*(.78+gravel*.45);
        base=mix(base,duff,verge*forest*.64);
        float exposure=smoothstep(5.9,18.,abs(texCoord.x))*granite;
        base=mix(base,rockSurface(vec3(.93,.95,.96)),exposure*(.46+.44*patch));
        base=mix(base,base*vec3(1.06,1.02,.91),ridge*verge*.65);
      }
    }else if(kind<2.5){
      float grit=texture2D(roadMap,texCoord*.9).r;
      float fade=texture2D(earthMap,texCoord*.14).r;
      float wear=smoothstep(.31,.61,grit)*.46+smoothstep(.59,.77,fade)*.22;
      base=mix(color*(.8+.32*grit),vec3(.34,.35,.35),clamp(wear,0.,1.));
    }else if(kind<3.5){
      float grain=texture2D(roadMap,texCoord*vec2(.18,1.4)).r;
      base=color*(.91+.21*grain);
    }else if(kind<4.5){
      vec3 grit=texture2D(earthMap,texCoord*.69).rgb;
      float grain=texture2D(roadMap,texCoord*.28).r;
      base=color*(.62+dot(grit,vec3(.33))*.56+grain*.23);
    }else if(kind<5.5){base=color;}
    else if(kind<6.5){
      vec4 leaf=texture2D(treeMap,texCoord);
      if(leaf.a<.32) discard;
      base=leaf.rgb*color; alpha=smoothstep(.32,.8,leaf.a);
    }else if(kind<7.5){
      vec4 sprite=texture2D(atlasMap,texCoord);
      if(sprite.a<.29) discard;
      base=sprite.rgb*color; alpha=smoothstep(.29,.83,sprite.a);
    }else if(kind>8.5 && kind<9.5){
      vec4 leaf=texture2D(biomeMap,texCoord);
      if(leaf.a<.29) discard;
      base=leaf.rgb*color; alpha=smoothstep(.29,.8,leaf.a);
    }else if(kind>13.5&&kind<14.5){
      float t=stormParams.y;
      vec2 p=texCoord;
      vec2 swell=vec2(sin(p.y*.083+p.x*.055+t*.65),sin(p.x*.123-p.y*.044+t*.49));
      vec2 q=vec2(p.x*.018,p.y*.041)+swell*.036+vec2(t*.0019,-t*.006);
      vec3 wave=texture2D(biomeMap,vec2(.002)+.496*fract(q)).rgb;
      vec3 crossSea=texture2D(biomeMap,vec2(.002)+.496*fract(p*vec2(.036,.052)+vec2(.17,t*.003))).rgb;
      vec3 lit=mix(wave,crossSea,.22)*vec3(.94,1.075,1.09);
      float sheen=smoothstep(.45,.72,wave.r)*smoothstep(.27,.63,crossSea.g);
      float sun=pow(max(0.,1.-abs(gl_FragCoord.x/screenParams.x-.12)*2.),3.);
      lit+=vec3(.26,.185,.10)*sun*sheen;
      vec3 rainSea=mix(vec3(dot(lit,vec3(.29,.57,.14))),lit,.42)*vec3(.78,.88,.93);
      vec2 screen=vec2(gl_FragCoord.x/screenParams.x,1.-gl_FragCoord.y/screenParams.y);
      vec3 farSea=texture2D(skyMap,clamp((screen-skyBox.xy)/skyBox.zw,vec2(.002),vec2(.998))).rgb;
      base=mix(mix(lit,rainSea,stormParams.x),farSea,smoothstep(85.,330.,depth));
    }else if(kind>14.5&&kind<15.5){
      base=rockSurface(color);
    }else if(kind>15.5&&kind<16.5){
      float froth=texture2D(earthMap,vec2(texCoord.y*.15+stormParams.y*.017,texCoord.x*.82)).r;
      float ripple=sin(texCoord.y*.45+stormParams.y+texCoord.x*9.);
      alpha=smoothstep(.24,.65,froth+.19*ripple)*(1.-abs(texCoord.x*2.-1.))*.83;
      base=vec3(.84,.89,.83);
    }else if(kind>16.5&&kind<17.5){
      float grit=texture2D(roadMap,texCoord*vec2(4.3,.79)).r;
      float edge=1.-smoothstep(.24,.50,abs(texCoord.x-.5));
      alpha=color.r*edge*(.43+.57*smoothstep(.16,.58,grit));
      base=mix(vec3(.035,.043,.045),vec3(.08,.115,.13),color.g);
    }else if(kind>20.5){
      float row=floor(texCoord.y/.082);
      vec2 brick=vec2(texCoord.x/.245+mod(row,2.)*.5,texCoord.y/.082);
      vec2 edge=fract(brick);
      float joint=max(1.-smoothstep(.025,.065,min(edge.x,1.-edge.x)),1.-smoothstep(.035,.085,min(edge.y,1.-edge.y)));
      float variation=fract(sin(dot(floor(brick),vec2(12.9898,78.233)))*43758.5453);
      float grit=texture2D(earthMap,texCoord*2.7).r;
      base=mix(color*(.84+variation*.24+grit*.11),vec3(.49,.47,.41),joint*.61);
    }else if(kind>18.5){
      float flash=.62+.38*pow(max(0.,cos(stormParams.y*1.40)),12.);
      base=color*flash;
    }else if(kind>11.5){
      base=color;
    }else if(kind>10.5){
      float pores=texture2D(roadMap,texCoord*.72).r;
      float streak=texture2D(earthMap,vec2(texCoord.x*.24,texCoord.y*.059)).r;
      float seam=1.-smoothstep(.008,.024,min(fract(texCoord.x*.25),1.-fract(texCoord.x*.25)));
      vec2 tie=abs(fract(texCoord*vec2(.53,.79)+.21)-.5);
      float peg=(1.-smoothstep(.009,.019,length(tie)))*(1.-smoothstep(19.,46.,depth));
      base=color*(.71+pores*.47+streak*.25-seam*.115-peg*.22);
      float lightDistance=abs(mod(texCoord.x-1866.,16.)-2.);
      base+=vec3(.085,.060,.025)*exp(-lightDistance*.78-abs(texCoord.y-3.63)*1.61);
    }else{
      float shadow=kind>9.5 ? texture2D(biomeMap,texCoord).a : texture2D(treeMap,texCoord).a;
      if(shadow<.15) discard;
      base=vec3(.09,.12,.135);alpha=shadow*color.r*(1.-smoothstep(35.,210.,depth));
    }
    if((kind>.5&&kind<1.5)||(kind>3.5&&kind<4.5)||(kind>10.5&&kind<11.5)||(kind>14.5&&kind<15.5)||kind>20.5){
      vec3 normal=surfaceNormal();
      float sunny=.58+.46*max(0.,dot(normal,normalize(vec3(-.63,.73,-.27))))+.08*max(0.,normal.y);
      float overcast=.78+.22*max(0.,normal.y);
      base*=mix(sunny,overcast,stormParams.x);
    }
    if(stormParams.x>.5){
      if(kind<.5 || (kind>1.5 && kind<2.5)) base=wetRoad(base,kind>1.5 ? 1. : 0.);
      else if(kind<11.5||(kind>14.5&&kind<15.5)||kind>20.5)base=stormGrade(base);
      float mist=1.-exp(-max(depth-12.,0.)*stormParams.w);
      if(kind<13.5||kind>14.5)base=mix(base,vec3(.476,.526,.554),mist*.94);
    }else{
      float fog=1.-exp(-max(depth-28.,0.)*.0021);
      vec3 haze=mix(mix(vec3(.62,.64,.62),vec3(.68,.68,.62),isCoast),vec3(.64,.68,.68),isLondon);
      if(kind<13.5||kind>14.5)base=mix(base,haze,fog*.72);
    }
    if(kind<2.5){
      float inside=shelter(texCoord.y)*(1.-smoothstep(6.2,7.4,abs(texCoord.x)));
      float opening=smoothstep(-3.8,4.8,texCoord.x)*smoothstep(.09,.39,abs(fract((texCoord.y-1860.-texCoord.x*.62)/8.)-.5));
      float ambient=mix(.52,.72,stormParams.x)+opening*mix(.23,.075,stormParams.x);
      base*=mix(vec3(1.),vec3(ambient*.95,ambient,ambient*1.04),inside);
    }
    alpha*=1.-smoothstep(420.,620.,depth);
    if(alpha<.012) discard;
    gl_FragColor=vec4(base,alpha);
  }`;

  return {vertex, fragment};
})();
