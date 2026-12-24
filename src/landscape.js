import * as T from 'three'
import {slip} from './race.js'
import {terrainLight,bikeDepth,shadowDisk,sunShadows} from './contact.js'
import {FINISH, CREST, END, smooth, point, width,sill,SUMMIT_WALL_END,fieldTrack,terraces,resurfaced,crossingAt,roadRelief,gates} from './track.js'
import {grid,Batch} from './geometry.js'
import {coast, pasture, moor, heatherBank, shoreline, grassColor, turfShader} from './coast.js'

function asphalt(maps) {
  const [[first,a],[second,b],[last,c]]=resurfaced
  const nearestGate=side=>gates(side).map(([s])=>'abs(y-'+s.toFixed(2)+')').reduce((a,b)=>'min('+a+','+b+')')
  const mat=new T.MeshStandardMaterial({map:maps.road,normalMap:maps.roadN,
    normalScale:new T.Vector2(.508,.508),roughness:.799,vertexColors:true})
  const array=type=>({value:Array.from({length:3},()=>new type())})
  const riders=array(T.Vector4),treads=array(T.Vector4),bases=array(T.Vector2),loads=array(T.Vector2)
  const knees=array(T.Vector3),pipes=array(T.Vector3),cans=array(T.Vector3),angles={value:new Float32Array(3)}
  const twin={value:-1},leftPipe={value:new T.Vector3()},leftCan={value:new T.Vector3()}
  function track(race,contacts){
    for(const [i,b] of race.rivals.entries()){
      const {rear,front,slider,pipe,can}=contacts[i]
      riders.value[i].set(b.x,b.s,b.wheelLift,Math.sin(b.lean))
      angles.value[i]=b.vx/Math.max(1,b.v)+slip(b)
      treads.value[i].set(rear.x,rear.y,front.x,front.y)
      bases.value[i].set(-rear.z,-front.z)
      loads.value[i].set(b.load-b.frontLoad,b.frontLoad)
      knees.value[i].copy(slider)
      pipes.value[i].copy(pipe)
      cans.value[i].copy(can)
      if(contacts[i].leftCan){
        twin.value=i
        leftPipe.value.copy(contacts[i].leftPipe)
        leftCan.value.copy(contacts[i].leftCan)
      }
    }
  }
  mat.onBeforeCompile=shader=>{
    shader.uniforms.shadowDisk={value:shadowDisk}
    Object.assign(shader.uniforms,bikeDepth,{broad:{value:maps.broad},patches:{value:maps.damage},riders,treads,bases,loads,angles,knees,pipes,cans,twin,leftPipe,leftCan})
    shader.vertexShader='uniform mat4 lights[3]; uniform vec2 tiles[3]; varying vec3 rays[3]; attribute vec3 crossing; varying vec3 service;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`
        #include <project_vertex>
        service=crossing;
        vec4 world=modelMatrix*vec4(transformed,1.);
        for(int i=0;i<3;i++)rays[i]=(lights[i]*world).xyz*vec3(.25,.25,.5)+vec3(tiles[i],.5);
      `)
    shader.fragmentShader=`uniform highp sampler2DShadow motorDepth;
      uniform vec2 shadowDisk;
      varying vec3 rays[3]; uniform vec2 tiles[3];
      varying vec3 service;
      uniform sampler2D broad, patches;
      uniform vec4 riders[3],treads[3];
      uniform vec2 bases[3],loads[3];
      uniform vec3 knees[3],pipes[3],cans[3];
      uniform float angles[3];
      uniform int twin;
      uniform vec3 leftPipe,leftCan;
      // Fraction of the diffuse sky obscured by the exhaust. Evaluate
      // the solid angle along the pipe in the local plane of the road.
      float occludePipe(vec2 p,vec3 a,vec3 b){
        vec2 axis=b.xz-a.xz;
        float t=clamp(dot(p-a.xz,axis)/dot(axis,axis),0.,1.);
        vec3 q=mix(a,b,t);
        float h=max(q.y,.058);
        vec2 d=p-q.xz;
        float r=mix(.042,.065,t);
        return r*r/(h*h+dot(d,d));
      }
      float hash21(vec2 v) {
        vec3 q=fract(v.xyx*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noiseRoad(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
                   mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
      }
      `+shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',sunShadows(false)).replace('#include <map_fragment>',`
      // Metre coordinates. An old, sun-bleached course of chippings
      // shows between the darker wheel tracks and newer repairs.
      vec2 p=vMapUv*3.4;
      float x=p.x,y=p.y;
      float paintOffset=(.122*sin(.39*y-1.46)+.071*cos(.195*y))*(1.-smoothstep(58.,346.,y));
      float lane=abs(x+paintOffset+.018*sin(y*.47)+.023*sin(y*.118)+.016*noiseRoad(p*.97)-.01);
      float edgeDistance=vColor.g-abs(x);
      float bend=.151*sin(.121*y)+.082*cos(.054*y)+.319*(noiseRoad(vec2(y*.057,sign(x)+8.))-.5);
      float traffic=noiseRoad(vec2(x*.83,y*.051));
      float gauge=noiseRoad(vec2(y*.035,sign(x)+5.));
      float rut=abs(abs(lane-.496*vColor.g-bend)-.653-.194*gauge);
      float track=(1.-smoothstep(.037,.398+.071*sin(.166*y)+.194*traffic,rut))*(.357+.956*traffic);
      float age=noiseRoad(p*vec2(.201,.0146)+.364);
      float wash=noiseRoad(p*vec2(.63,.137));
      float laid=noiseRoad(p*vec2(1.24,.51));
      float wave=noiseRoad(p*vec2(3.78,2.07));
      float chip=noiseRoad(p*14.);
      float coarse=noiseRoad(p*vec2(78.,61.));
      vec2 warp=vec2(.285*wash+.118*wave,.264*laid+.085*chip);
      vec3 bed=texture2D(broad,(p+.379*warp)/19.7,-.53).rgb;
      float grit=texture2D(patches,(p+warp*.46)/3.93,-.5).r;
      float rough=texture2D(patches,p*vec2(.426,.105)+warp*.041,-.38).r;
      float variation=.19*(wave-.5)+.061*(chip-.5)+.28*(grit-.066)+.009*(coarse-.5);
      float crack=.176*(laid-.5)+variation+.099*(rough-.066);
      // Full-width resurfacing, lane repairs and service trenches. Vary
      // each cut and let the oldest edges crumble beyond the saw marks.
      float lipWear=(laid-.5)*.671+.285*(wave-.5)+.251*(wash-.5)+.6*crack;
      // Short pothole repairs cluster on old pavement. Keep the cuts
      // within their own stretch of road, including worn and angled lips.
      float slice=y+.189*x+lipWear;
      float row=floor((slice+11.)/22.);
      float lengthSeed=hash21(vec2(row,31.59)),widthSeed=hash21(vec2(row,2.7));
      float seal=hash21(vec2(row,74.4));
      float halfY=.373+4.172*lengthSeed*lengthSeed;
      float across=5.54*hash21(vec2(row,11.03))-2.77;
      vec2 rect=vec2(x-across,mod(slice+11.,22.)-11.+(8.-halfY)*(widthSeed*2.-1.));
      rect.x+=.081*rect.y*(seal-.32);
      rect.y-=rect.x*(.41*seal-.012);
      vec2 size=vec2(.417+widthSeed*widthSeed*1.927,halfY);
      vec2 lip=abs(rect)-size+.317;
      float patchEdge=length(max(lip,0.))+min(max(lip.x,lip.y),0.)-.317
        +crack*(.62+1.93*seal)+(.085+seal*.274)*(wash-.5);
      patchEdge+=11.*step(.52,hash21(vec2(row,7.4)));
      // The raised repair across the crown follows the arch.
      float pitch=abs(y-${(CREST-.76).toFixed(2)}+variation+.117*x)-3.79;
      patchEdge=min(patchEdge,pitch);
      float cutout=1.-smoothstep(-.068,.085,patchEdge);
      float joint=1.-smoothstep(.003,.043,abs(patchEdge));
      // Saw cuts reach the verge. A second, shorter patch surrounds
      // the casting. Both settle with the backfill under the wheels.
      float distanceToCut=abs(service.y)+service.z;
      float casing=max(abs(service.x)-.408,distanceToCut-.364);
      float crossingEdge=min(distanceToCut-.451-.142*wash,casing-.293)+.74*crack;
      float crossing=1.-smoothstep(-.039,.069,crossingEdge);
      float sealant=1.-smoothstep(.009,.071,abs(crossingEdge));
      float reach=y+5.33*sin(y*.048)+7.41*cos(y*.031)+.143*x;
      float run=floor((reach+13.)/81.);
      float side=hash21(vec2(run,15.3));
      float route=hash21(vec2(run,64.1));
      float dist=mod(reach+13.,81.)+.55*lipWear;
      float id=hash21(vec2(run+83.,41.1));
      float trenchX=(side>.51?-x:x)-1.08-route*1.39+.243*(wash-.53)+.121*(laid-.5);
      float trenchY=abs(dist-33.-9.*(side-.5))-4.-23.*route;
      float cut=max(abs(trenchX)-.254-.633*id+variation,trenchY);
      float site=smoothstep(.21,.57,route);
      float trench=(1.-smoothstep(-.126,.141,cut))*site;
      float join=(1.-smoothstep(.001,.033,abs(cut)))*site;
      float fresh=max(trench*(.39+.548*id),cutout*(1.-seal));
      fresh=max(fresh,.807*(1.-smoothstep(-.086,.126,pitch)));
      fresh=max(fresh,.81*crossing);

      // New chippings end at the edge of each roller pass. The join
      // wanders around the centre marks and splits in the older surface.
      float seamX=x+.207+.078*sin(y*.157)+.153*(wash-.46)+.47*crack;
      float stepY=y-.29*x+.469*sin(x*2.34+wash)+1.19*lipWear;
      float edgeCut=min(abs(stepY-${first})-${a},abs(stepY-${second})-${b});
      float taper=smoothstep(-.039,.072,seamX);
      float sealEdge=min(edgeCut+1.74*taper,abs(y+.14*x+lipWear-${last})-${c});
      float repair=1.-smoothstep(-.217,.348,sealEdge);
      fresh=max(fresh,repair*(.514+.429*taper));

      // A separate band of broken stone comes through on the old coast
      // lane, with a second narrower and much darker patch over the top.
      float lateral=y+.218*x+variation;
      float old=max(abs(x+1.473)-1.058,abs(lateral-1045.63)-16.05)+crack*1.325+.18*(wash-.48);
      float over=max(abs(x+1.741+.034*sin(y*1.876)+.132*(wash-.5))-.397,abs(lateral-1058.743)-2.362)+crack*.915;
      float worn=1.-smoothstep(-.033,.044,old);
      fresh=mix(fresh,.911,1.-smoothstep(-.023,.026,over));
      float saw=max(max(joint,join),1.-smoothstep(.005,.051,min(abs(over),abs(old))));
      saw=max(saw,1.-smoothstep(.004,.046,abs(sealEdge)));
      saw=max(saw,repair*(1.-smoothstep(.003,.034,abs(seamX))));
      saw*=.43+1.07*smoothstep(.25,.721,wave+.5*(chip-.5));
      float rural=smoothstep(435.,597.,y);
      float edgeBand=edgeDistance+.32*crack+.19*(laid-.5)-vColor.b*(.52+.51*wash);
      float curb=vColor.b*(1.-smoothstep(-.024,.127,edgeBand));
      fresh=max(fresh,.9*curb);
      // Different batches of chip seal run down either side of the
      // crown. At the outside edge rain rinses the tar off pale stone.
      float seam=smoothstep(-.095,.072,seamX);
      float course=noiseRoad(vec2(seam*3.8+.763,(y+3.37*x)/59.));
      float drain=1.-smoothstep(.119,.66+.53*wash,edgeDistance+.086*(laid-.5));
      float shoulderWear=rural*drain*(1.-.73*fresh);
      float loose=smoothstep(.097,.917,.41*age+.782*wash+grit-.196*track-.39*fresh+.132*rural+.22*shoulderWear);
      float breakUp=.026+.268*wash*wash+.056*sin(1.164*y)+.096*age;
      float lipWidth=edgeDistance+.069*(chip-.5)+variation+.32*(grit-.052)-breakUp;
      float rubble=1.-smoothstep(-.136,.178,lipWidth);
      float binder=noiseRoad(vec2(y*.032+seam*.71,3.873+x*.057))-.5;
      // Raised stones shed their binder first. Where that film
      // breaks up, a pale, matte bed borders darker islands of tar.
      // Stretch along the paths travelled by the tyres.
      float loss=noiseRoad(p*vec2(2.73,.448)+warp*1.39);
      float weather=.37*wash+.246*laid+.27*loss+.097*wave
        +.085*(chip-.4)+.57*(grit-.063)+.318*(rough-.065);
      float stripped=smoothstep(.546,.672,weather+.102*age-.113*track);
      float tar=1.-smoothstep(.274,.396,weather+.054*age-.036*track);
      float dried=(stripped-.301)*(.33+.48*rural+.27*age)*(1.-.63*fresh);
      float surface=mix(.072,.116,age)+.003*rural+.039*binder;
      surface-=.004*smoothstep(550.,624.,y)*(1.-smoothstep(690.,756.,y));
      surface*=1.+.211*(wash-.5)+.162*(laid-.5)+(.21+.275*rural)*(course-.5)
        -(.184+.231*age+.172*(wave-.5))*track-.128*saw;
      surface=mix(surface,.041+.076*id+.017*(wash-.5)-.012*track,trench*.798);
      surface=mix(surface,.046+.082*seal+.028*(laid-.5)-.016*track,cutout*clamp(.787-.099*seal+.341*(wash-.5),.48,.94));
      surface=mix(surface,.041+.028*wash+.013*(1.-taper)+.016*laid-.017*track,repair*(.91-.419*cutout));
      surface=mix(surface,.068+.015*(chip-.44),1.-smoothstep(-.061,.061,pitch));
      surface=mix(surface,.119+.043*(laid-.5)+.013*(wave-.5),worn);
      surface=mix(surface,.043+.037*wash,1.-smoothstep(-.014,.021,over));
      surface=mix(surface,.032+.044*laid+.013*wave-.014*track,crossing);
      surface*=1.+.238*dried-.261*(tar-.104)*(.48+.48*rural);
      // Match the angular size of aggregate and broken flint at speed.
      // Scans at two scales carry both the dark cracks and pale chips.
      vec2 grainUv=(p+vec2(.418*sin(y*.118)+.739*sin(y*.051),0.)+.16*warp)/4.61;
      vec2 rockUv=mat2(.577,.817,-.817,.577)*p/2.911;
      vec3 a=texture2D(map,grainUv,-.71).rgb;
      vec3 flecks=texture2D(map,rockUv,-.68).rgb;
      float wear=flecks.g,small=a.g;
      // The longitudinal crack in the aggregate scan continues through old
      // sections only. On sealed ground keep the finer turned aggregate.
      float fracture=(1.-smoothstep(.043,.085,small))*smoothstep(.54,.867,wash-.27*fresh);
      float fill=(1.-smoothstep(.032,.086,small))*(1.-fracture);
      float sand=mix(wear,mix(small,wear,fill),.255+.538*loose);
      surface=mix(surface,.042+.031*laid+.014*grit,curb);
      float polished=track*(.763+.613*wash-.431*fresh);
      // Loss of binder exposes broad, uneven patches of stone. The
      // trafficked strips and younger surface hold the fines longer.
      float openStone=smoothstep(.272,.771,.63*wash+.34*laid+.28*wave+.21*chip-.24*track-.19*fresh-.238);
      float finish=mix(.817,.406,polished)*(.605+.134*rural+.281*openStone+.238*binder+.218*dried-.124*tar);
      float mica=max(.0,sand-.162)*finish;
      vec3 flint=mix(flecks,a,.255+.538*loose);
      float scatter=finish*smoothstep(.177,.298,max(flint.g,bed.g*.827));
      float gritLight=(sand-.111)*9.26+(bed.g-.128)*3.421+3.367*(grit-.068)+.461*(coarse-.5);
      // The roller and traffic bed the aggregate down. Exposed faces
      // remain brightest on loose verges and in torn patches.
      float grain=clamp(1.+gritLight*finish*(.379+.063*rural+.158*loose+.165*worn-.104*fresh),.24,2.88);
      vec3 stone=mix(vec3(.938,.998,1.059),vec3(1.064,1.,.895),
        .478*worn+.259*course+.126*age+.142*loose+.415*shoulderWear);
      surface+=shoulderWear*(.025+.051*wash+.019*laid);
      stone+=vec3(.028,.006,-.033)*dried;
      // Fresh binder partially covers individual chips. Old tar opens
      // at seams and exposes pale flint on the high spots.
      stone+=clamp(flint-flint.g,-.048,.074)*3.167+vec3(-.017,.009,.063)*fresh;
      stone*=mix(vec3(1.04,1.013,.98),vec3(1.011,1.,.993),smoothstep(944.,1093.,y));
      vec3 base=stone*surface*grain+vec3(.217,.208,.194)*mica;
      base+=vec3(.067,.061,.049)*scatter*(.265+.224*rural+.344*openStone)*(1.-.63*fresh);
      // Fine chippings exposed between the worn tracks. Filter away
      // the pale faces once each chip covers less than a photosite.
      vec2 aggregate=p*121.;
      vec2 du=dFdx(aggregate),dv=dFdy(aggregate);
      float scale=sqrt(abs(du.x*dv.y-du.y*dv.x));
      float salt=noiseRoad(aggregate);
      float gritFace=(salt-.5)*.037+.087*(smoothstep(.76,.865,salt)-.079);
      base+=vec3(1.114,1.,.837)*gritFace*(1.-smoothstep(.56,2.06,scale))*(1.-.596*fresh)*(.94-.388*track);
      // Larger limestone fragments shed by old edges collect outside
      // the polished wheel tracks and along the seams of a repair.
      float debris=noiseRoad(.406*aggregate+.316*wave);
      float margin=1.-smoothstep(.089,.843,edgeDistance+.28*(wash-.5));
      float fractureEdge=1.-smoothstep(.017,.287,min(abs(cut)+1.-site,abs(patchEdge)));
      float rubbleMask=clamp(.032+.106*smoothstep(485.,604.,y)+.386*openStone+.128*loose+.617*margin+.317*fractureEdge-.145*track-.117*fresh,.087,1.);
      float shards=smoothstep(.678,.892,debris+.134*(chip-.5));
      float pits=smoothstep(.68,.914,1.-debris);
      float flakeSize=1.-smoothstep(1.48,4.36,scale);
      base+=vec3(.181,.167,.139)*(shards-.073)*rubbleMask*flakeSize;
      base*=1.-.655*pits*rubbleMask*flakeSize;
      base*=1.-.479*fracture-.61*saw-.269*sealant;
      // Aggregate bleeds through older wheel paths and at the torn
      // margins of repairs long after the saw cut has darkened.
      float fray=1.-smoothstep(.023,.674,min(min(abs(sealEdge),abs(cut)+1.-site),abs(patchEdge)));
      base*=1.+(.135+.087*fray)*(wave-.48)*(1.+loose*1.47);
      base*=1.+.22*fray*(laid-.487)+.169*fray*(wash-.48);
      base+=vec3(.079,.072,.063)*fray*shards*flakeSize;
      // Filter the narrow bead of tar on the joint over its pixel width.
      float split=seamX+.196*(loss-.52)+.367*(laid-.5)+.073*(chip-.5);
      float beadWidth=.011+.029*wash;
      float aa=max(.003,.5*fwidth(split));
      float bead=(1.-smoothstep(beadWidth-aa,beadWidth+aa,abs(split)))
        *min(1.,beadWidth/aa)*smoothstep(.41,.71,age+.21*wash-.46*fresh);
      base=mix(base,vec3(.027,.024,.023)*(.67+laid),bead*.83);
      // Broad rubber picked up under braking, then a narrow dark drive
      // line from the apex. Keep the strips broken by repaired asphalt.
      float bendPath=-.91+2.25*smoothstep(754.,871.,y)-1.99*smoothstep(877.,1022.,y);
      float lineX=x-bendPath+.036*sin(.099*y);
      float treadMark=texture2D(patches,vec2(lineX*2.7,y*.045)).g;
      float rubber=(1.-smoothstep(.045,.74,abs(lineX+.053*(wash-.5))))*
        smoothstep(679.,787.,y)*(1.-smoothstep(958.,1042.,y))*(.53+.57*traffic-.38*fresh);
      base*=1.-rubber*(.326+.87*(.09-treadMark));
      float chipBed=clamp(.154+grit*3.93+.492*chip+gritLight+.475*wave,.047,3.13);
      float soil=smoothstep(-.11,.094,-edgeDistance+variation+.068*(chip-.38));
      vec3 shoulder=mix(vec3(.164,.141,.115),vec3(.146,.106,.063),soil);
      base=mix(base,shoulder*chipBed,rubble*(.96-.765*curb));
      base*=1.-.48*vColor.b*(1.-smoothstep(.018,.062,abs(edgeBand)));
      base*=1.-.46*(1.-smoothstep(.009,.052,abs(lipWidth+.036)))*wash;
      base=max(base,vec3(.008));
      float dx=clamp(.615*fwidth(lane),.001,.065);
      float erosion=(grit-.07)*.35+.131*(rough-.067)+.068*(small-.10)+.016*(chip-.5);
      float border=.012*(1.-rural)+.007*(1.-smoothstep(762.,961.,y));
      float line=1.-smoothstep(.054-dx,.063+dx,lane+border+erosion+.012*(wave+chip-1.));
      // Widely spaced centre marks return after the bend.
      float openRoad=step(989.99,y);
      float period=mix(6.,9.,openRoad);
      float d=abs(mod(y-.33+3.08*smoothstep(180.,428.,y)+2.26*smoothstep(802.,854.,y)+openRoad,period)-.5*period);
      float end=mix(1.75,1.514,openRoad);
      float dash=1.-smoothstep(end-.04,end+.04+fwidth(d),d+wear*.19+.036*wave);
      float edge=abs(edgeDistance-.228-.039*sin(.12*y));
      float stripe=1.-smoothstep(.067-dx,.074+dx,edge+erosion);
      float edgeDash=1.-smoothstep(.614,.66,abs(mod(y+.81,2.25)-1.125)+.115*wave);
      float shoulderPaint=mix(.914,edgeDash,smoothstep(838.,865.,y)*(1.-smoothstep(924.,964.,y))*step(0.,x));
      float access=x<0.?${nearestGate(-1)}:${nearestGate(1)};
      float scuff=smoothstep(.134,.791,wash+.306*chip+.237*variation);
      shoulderPaint*=mix(1.,edgeDash,1.-smoothstep(4.43,4.59,access))*(.66+.39*scuff);
      float paint=max(line*dash,stripe*shoulderPaint*smoothstep(479.,527.,y));
      float finishStep=step(abs(y-${FINISH.toFixed(1)}),.48);
      paint=max(paint,finishStep*mod(floor(x*4.)+floor((y-${FINISH.toFixed(1)})*4.),2.));
      float eroded=smoothstep(.125,.229,wear*.57+grit*.61+a.g*.44+chip*.055+coarse*.048);
      float flake=smoothstep(.037,.071,rough+.034*small);
      // Paint wears through to the exposed stones, starting at the lip
      // of each stripe. Successive passes also lift sections at joints.
      float coastPaint=smoothstep(797.,998.,y);
      float rim=smoothstep(.013,.061,min(lane,edge)+erosion);
      float peeling=.343*wave+.223*chip+.228*laid+.226*wash+.116*rim+.144*saw+.073*openStone;
      float scoured=smoothstep(.564,.746,peeling-.169*coastPaint);
      float agePaint=mix(.73,.995,coastPaint)*(1.-(.31-.182*coastPaint)*fresh)*(1.-.706*scoured);
      float ink=paint*mix(eroded,1.,.847*coastPaint)*mix(flake,1.,.764*coastPaint)*agePaint*(1.-.86*crossing);
      base=mix(base,vec3(.687,.671,.626)*(.534+small*1.197+wear*.977),ink);
      // The set-back of the pavement follows the actual cottage runs.
      // Two faded yellow lines end at each gap in the kerb.
      float setback=edgeDistance-.387-.015*sin(.229*y)+.018*(laid-.5)+.51*erosion;
      float noParking=1.-smoothstep(.036-dx,.045+dx,abs(abs(setback)-.079));
      float yellow=noParking*smoothstep(.448,.488,vColor.b)*(.31+.63*agePaint)*(.59+.41*flake);
      base=mix(base,vec3(.64,.381,.044)*(.61+small*2.31),yellow);
      // Raised chequers catch the light on iron covers. Filter the
      // pattern into its mean reflectance beyond the near foreground.
      float pixel=max(.002,.43*fwidth(y));
      float metal=1.-smoothstep(-pixel,pixel,casing);
      if(metal>0.){
        vec2 diamond=fract(mat2(1.,1.,-1.,1.)*service.xy*13.);
        float rib=smoothstep(.26,.41,max(abs(diamond.x-.5),abs(diamond.y-.5)));
        float edgeRing=smoothstep(.016,.032,abs(casing+.036));
        float iron=.031+.055*mix(rib,.51,smoothstep(.007,.049,pixel))+.024*chip;
        base=mix(base,vec3(1.08,.988,.907)*iron*(.1+.9*edgeRing),metal);
      }
      diffuseColor.rgb*=base;
      `).replace('#include <color_fragment>','diffuseColor.rgb*=vColor.r;').replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.711+.201*course-.26*polished+.108*gritLight+.203*(wash-.452)-.156*shards*rubbleMask-.099*paint+.124*wave-.153*fresh-.21*saw-.53*mica+.121*dried-.116*tar-.35*bead-.158*rubber,.32,1.);
      roughnessFactor=mix(roughnessFactor,.365+.13*chip,metal);
      `).replace('#include <normal_fragment_maps>',`
      vec2 nRoad=texture2D(normalMap,grainUv,-.61).xy*2.-1.;
      vec2 nFine=texture2D(normalMap,rockUv,-.52).xy*2.-1.;
      nFine=mat2(.819,-.574,.574,.819)*nFine;
      normal=normalize(tbn*vec3(normalScale*finish*(nRoad*(.89+.76*loose)+.921*nFine)*(1.-.86*metal),1.));
      `).replace('#include <opaque_fragment>',`
      #include <opaque_fragment>
      // The contact patch and the bike's sun shadow travel with it.
      // Carry their attenuation in alpha for the shutter integration.
      // All three projections share the sun direction and texel scale.
      vec2 pixelRadius=.5*max(fwidth(rays[0].xy),max(fwidth(rays[1].xy),fwidth(rays[2].xy)));
      float shadow=1.,occlusion=1.;
      for(int i=0;i<3;i++){
        vec4 rider=riders[i];
        vec2 dBike=p-rider.xy;
        if(abs(dBike.y)>=6.2)continue;
        dBike.x-=angles[i]*dBike.y;
        if(abs(dBike.x)>=6.2)continue;
        // ANGLE on Direct3D needs literal indices for interpolated inputs.
        vec3 rayToBike=i==0?rays[0]:i==1?rays[1]:rays[2];
        vec3 slider=knees[i],pipe=pipes[i],silencer=cans[i];
        vec4 tread=treads[i];
        vec2 axles=bases[i],axleLoad=loads[i];
        vec2 wheel=dBike.y<0.?tread.xy:tread.zw;
        vec2 axle=dBike-vec2(wheel.x,dBike.y<0.?axles.x:axles.y);
        // The loaded footprint lengthens as weight moves between axles.
        float load=clamp(dBike.y<0.?axleLoad.x:axleLoad.y,0.,1.65);
        vec2 tyre=axle*vec2(dBike.y<0.?12.13:14.75,6.82)/mix(vec2(.86,.6),vec2(1.07,1.21),sqrt(load));
        float touch=dot(tyre,tyre);
        vec2 footprint=(dBike-vec2(.39*rider.w,.046))*vec2(3.41,1.397);
        // The contact is sharp at the flattened tread and opens into a
        // soft penumbra towards the leading and trailing edges.
        float gap=1.-smoothstep(.003,.117,wheel.y);
        float underside=dot(footprint,footprint);
        float contact=(1.-.996*exp(-touch*min(1.731,touch*.947))*gap)
          *(1.-.435*exp(-touch*.286)*(1.-smoothstep(.003,.283,wheel.y)))
          *(1.-.618*exp(-underside*(.755+.197*underside))*(1.-smoothstep(.02,.69,rider.z)));
        vec2 knee=dBike-vec2(slider.x,-slider.z);
        float height=max(0.,slider.y);
        float radius=.082+.38*height;
        float touchPad=exp(-dot(knee,knee)/(radius*radius));
        float nearKnee=exp(-dot(knee,knee)*42.);
        contact*=(1.-.974*touchPad*(1.-smoothstep(.004,.096,height)))
          *(1.-.441*nearKnee*(1.-smoothstep(.012,.253,height)));
        vec2 mass=(dBike-vec2(.711*rider.w,.017))*vec2(2.64,1.368);
        float belly=exp(-dot(mass,mass))*(1.-smoothstep(.01,.61,rider.z));
        float exhaust=occludePipe(dBike*vec2(1.,-1.),pipe,silencer);
        if(i==twin)exhaust+=occludePipe(dBike*vec2(1.,-1.),leftPipe,leftCan);
        contact*=(1.-(.187+.428*rider.w*rider.w)*belly)*(1.-.905*min(exhaust,1.));
        // Stationary shade moves across the lens with the tarmac. Only
        // carry the moving silhouette through the exposure, including
        // where a tyre and the shadow of the wall overlap.
        float movingLight=1.;
        if(all(lessThan(abs(rayToBike.xy-tiles[i]),vec2(.246)))){
          vec3 q=vec3(rayToBike.xy,min(.999,rayToBike.z-.001));
          // Grow the penumbra during flight, but retain a crisp edge at
          // the contact patch. Each bike occupies one quadrant of the atlas.
          float penumbra=max(.00055,rayToBike.z*shadowDisk.x+shadowDisk.y);
          penumbra=mix(penumbra,.00055,gap*exp(-touch*.12));
          // Integrate the projected pixel too, especially where a
          // grazing view compresses the shadow into just a few rows.
          vec2 disc=vec2(.5)*penumbra;
          vec2 radiusUV=min(vec2(.004),sqrt(disc*disc+pixelRadius*pixelRadius));
          float angle=interleavedGradientNoise(gl_FragCoord.xy)*PI2;
          movingLight=0.;
          for(int j=0;j<16;j++){
            vec2 tap=vogelDiskSample(j,16,angle)*radiusUV;
            movingLight+=texture(motorDepth,q+vec3(tap,0.))/16.;
          }
        }
        occlusion*=contact;
        shadow=min(shadow,movingLight);
      }
      if(occlusion<1.||shadow<1.){
        float contact=occlusion,movingLight=shadow;
        // The tyre occludes diffuse skylight. Preserve direct sunlight
        // wherever it reaches the road beside the contact patch.
        // A wire or pole can be the closest caster in the sun cascade.
        // It cannot admit light through the silhouette behind it.
        float visibility=directLight.color.r/sunLight.color.r;
        vec3 sun=reflectedLight.directDiffuse+reflectedLight.directSpecular;
        // Only carry the broad ratio of sky to sun with the bike. The
        // grit, paint and glints have to move with the road. Allow for
        // the average reflection of the sky off the dark aggregate.
        float fill=1.4*reflectedLight.indirectDiffuse.g/max(.001,material.diffuseColor.g);
        float beam=sunLight.color.g*max(0.,dot(nonPerturbedNormal,directLight.direction))*RECIPROCAL_PI;
        // In building or tree shade there is no direct sun for the bike
        // to block. Only tyre and body contact should follow it there.
        float shade=mix(fill/max(.0001,fill+beam*roadSun),1.,movingLight);
        vec3 direct=sun*min(1.,roadSun*movingLight/max(.0001,visibility))*smoothstep(.015,.78,contact);
        gl_FragColor.rgb+=direct-sun;
        float fraction=clamp(direct.g/max(.0001,gl_FragColor.g),0.,1.);
        gl_FragColor.rgb=mix(direct,gl_FragColor.rgb,contact);
        contact=mix(contact,1.,fraction);
        gl_FragColor.a=2.-contact*shade;
      }
      `)
  }
  return {mat,track}
}

export function ground(s,x){
  const q=Math.abs(x)-width(s)
  const h=.14*Math.sin(s*.24+x*.8)+.058*Math.sin(s*.54-x*1.4)
  if(q<.12)return -.044
  // Form a continuous level base beneath the graded paving and houses.
  const village=smooth(488,448,s)
  const pad=village*smooth(12,4,q)
  const access=fieldTrack(s,Math.sign(x),q)
  if(access)return (x<0?pasture(s,q):moor(s,q))*(1-access)+access*(q*(x<0?-.142:.157)-.055)
  if(x<0){
    const wall=smooth(455,476,s)*smooth(SUMMIT_WALL_END,SUMMIT_WALL_END-6,s)*(1-.786*sill(s))
    const slope=(1-pad)*pasture(s,q)-.094*pad+wall*smooth(.4,.93,q)*(1-smooth(1.2,5,q))*1.19
    // At the summit the gravel shoulder continues past the end of the wall.
    const gravel=smooth(622,630,s)*smooth(655,637,s)*smooth(3.75,1.24,q)
    return slope+gravel*(-.041-.029*q-slope)
  }
  if(s>=1024)return moor(s,q)
  const hills=3.2*Math.sin(.052*x+.023*s)+2.3*Math.cos(.047*s+.21*x)
  const bend=smooth(772,791,s)*smooth(987,951,s)*smooth(.52,1.28,q)*smooth(3.8,1.6,q)
  const lane=-.083+(1-pad)*(1.-.39*village*smooth(4,13,q))*(
    bend*(.67-.323*smooth(851,868,s)*smooth(913,894,s))
    +(h+.82+1.45*smooth(475,574,s))*smooth(.15,5.5,q)
    +smooth(4,22,q)*(hills+.184*q)+smooth(10,115,q)*9*Math.cos(.017*s+.031*x))
  if(s>973)return lane+(moor(s,q)-lane)*smooth(973,1024,s)
  // A sunken lane cuts through the shoulder of the hill at the summit.
  const crest=smooth(570,612,s)*smooth(708,662,s)
  if(!crest)return lane
  const bank=smooth(.18,3.68,q)*(2.64+.16*Math.sin(.31*s)+h+.094*Math.cos(q*2))
    -smooth(3,26,q)*1.87+smooth(6,27,q)*.61*Math.sin(.077*s+.53*q)
  return lane+crest*(bank-.068-lane)
}
// Keep world-space intervals across each headland. Connect rows with
// different widths at the actual lip of the cliff instead of stretching
// every cell of a field when the wall of an inlet turns towards the sea.
function hillside(side,s0,n,rows){
  const land=new Batch()
  land.gravel=[]
  const sample=(s,d)=>{
    const x=side*(width(s)+d)
    const p=point(s,x,ground(s,x))
    // Preserve the density of pasture detail even where a bank
    // turns towards the rider. Break up the turf at two scales.
    const a=(.834+.149*Math.sin(s*21+x*19)*Math.cos(s*13-x*7))*
      (1+.084*Math.sin(.093*s+x*.23)+.082*Math.sin(.184*s-x*.134+.69*Math.cos(s*.081)))
    const hue=side<0?grassColor(s,d,a):[a*1.151,a*1.114,a*.912]
    if(side>0&&s>1200&&d>3){
      const bed=heatherBank(s,d)
      const area=smooth(1200,1260,s)*smooth(3.,11.,d)
      const scrub=area*smooth(.071,-.766,bed)
      const dry=area*smooth(.163,.756,bed)
      hue[0]*=1.-.359*scrub+.341*dry
      hue[1]*=1.-.514*scrub+.113*dry
      hue[2]*=1.-.291*scrub+.093*dry
    }
    const ramp=fieldTrack(s,side,d)
    const apron=smooth(470,684,s)*smooth(.49,.017,d)*(.59+.183*Math.sin(.94*s+side)+.169*Math.cos(2.28*s))
    const turnout=side<0?smooth(622,630,s)*smooth(655,637,s)*smooth(1.9,.54,d+.161*Math.cos(s)):0
    land.gravel.push(Math.max(ramp,apron,turnout))
    land.vertex(p,hue,(p[0]*.87-p[2]*.49+.29*p[1])/13.32,(-p[2]*.87-p[0]*.49-.182*p[1])/13.32)
  }
  // When the asphalt edge breaks away, the bank must still meet the
  // underside of the road. The lip can recede up to 16.4 cm in a washout.
  const strips=[-.237,.04,.23,.51,.77,1.,1.45,1.91,2.2,2.69,3.2,4,4.7,5.5,6.5,7.5,9,10,11,12,13,14,15]
  let first=0,count=0
  const tri=side<0?(a,b,c)=>land.index.push(a,c,b):(a,b,c)=>land.index.push(a,b,c)
  for(let k=0;k<=n*2;k++){
    // The village lies inland. Carry the gardens under the backs of the
    // houses and the trees, then join the actual cliff edge at the brow.
    const s=s0+k*.5,edge=side>0?114:Math.max(coast(s),42*smooth(512,436,s))
    const row=land.vertices.length/3
    for(const d of strips)if(d<edge-.117)sample(s,d)
    for(let d=16;d<edge-.117;d+=d<47?1.1:d<180?1.78:2.56)sample(s,d)
    sample(s,edge)
    if(k%32===0)rows[k/32][side<0?0:1]=land.vertices.slice((row+1)*3)
    const size=land.vertices.length/3-row
    if(k){
      const last=Math.min(count,size)-1
      for(let i=0;i<last;i++){
        tri(first+i,first+i+1,row+i)
        tri(row+i,first+i+1,row+i+1)
      }
      for(let i=last;i<count-1;i++)tri(first+i,first+i+1,row+last)
      for(let i=last;i<size-1;i++)tri(row+i,first+last,row+i+1)
    }
    first=row
    count=size
  }
  return land
}

export function landscape(scene,maps) {
  const clock={value:0}
  shoreline(scene,maps,clock)
  const {mat:road,track}=asphalt(maps)
  const turf=new T.MeshLambertMaterial({map:maps.field,vertexColors:true,side:T.DoubleSide})
  turf.onBeforeCompile=shader=>{
    terrainLight(shader)
    shader.uniforms.grass={value:maps.grass}
    shader.uniforms.detail={value:maps.lawn}
    shader.uniforms.scree={value:maps.cliff}
    shader.uniforms.boulder={value:maps.lichen}
    shader.vertexShader='attribute float gravel; varying float apron;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n apron=gravel;')
    shader.fragmentShader='varying float apron; uniform sampler2D scree,boulder;\n'+turfShader+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 detailN;
      vec3 turf=turfAt(vMapUv,map,scree,detailN);
      // On the steepest facets the soil gives way to fractured slate.
      vec3 planeN=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
      vec3 slopeN=normalize(mix(vNormal,planeN*sign(dot(vNormal,planeN)),.417)*mat3(viewMatrix));
      vec3 p=(cameraPosition-vViewPosition*mat3(viewMatrix))*.173;
      vec3 blend=pow(abs(slopeN),vec3(4.));
      blend/=max(.0001,blend.x+blend.y+blend.z);
      // Project up the bank as well as down onto its crown. The planes of
      // exposed slate continue into the gullies, where the grass gives way.
      p.y+=.174*p.x+.29*p.z;
      vec2 seam=texture2D(boulder,vec2(.62*p.x-.72*p.z,p.y*1.94)).rg;
      p.xz+=.387*seam;
      vec3 rock=texture2D(scree,p.yz).rgb*blend.x+texture2D(scree,p.xz).rgb*blend.y+texture2D(scree,p.yx).rgb*blend.z;
      float split=texture2D(scree,vec2(.961*p.y+.111*p.x-.18*p.z,p.x-.83*p.z)).g;
      float face=1.-smoothstep(.712,.938,abs(slopeN.y)+.566*detailN.y+.617*(split-.157));
      float steep=smoothstep(.46,.977,face);
      rock=mix(rock*vec3(1.29,1.207,1.19),rock.ggg*vec3(1.113,1.172,1.246),steep);
      rock*=(.493+.654*smoothstep(.064,.277,split))*(.681+.537*smoothstep(.05,.235,seam.g));
      vec3 soil=mix(turf,rock,face*(.87+.125*steep));
      float apronEdge=smoothstep(.27,.83,apron+detailN.x*1.74);
      soil=mix(soil,vec3(.157,.129,.101)*(.31+split*2.94+seam.g*2.411),apronEdge);
      diffuseColor.rgb*=soil;
    `).replace('#include <opaque_fragment>',`
      // Diffuse transmission through the tips of grass above shaded slopes.
      outgoingLight+=diffuseColor.rgb*vec3(.167,.163,.113)*(1.-face);
      #include <opaque_fragment>
    `).replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      vec3 u=mat3(viewMatrix)*vec3(1.,0.,0.);
      vec3 w=mat3(viewMatrix)*vec3(0.,0.,1.);
      normal=normalize(mix(normal,planeN,.67*face)+u*detailN.x+w*detailN.y);
    `)
  }

  const ridges=scene.userData.ridges=[]
  const chunk=72
  for(let s0=-72; s0<END-1; s0+=chunk){
    const n=Math.min(END-s0,chunk)
    const crossings=[]
    const ribbon=grid(22,n*2,(b,u,v,j)=>{
      const s=s0+v*n,w=width(s),k=j-11,side=Math.sign(k)
      const outer=Math.abs(k)>10
      // A crumbling skirt meets the turf below the asphalt, leaving the
      // surveyed tyre surface and the position of the paint unchanged.
      const washout=smooth(956,1120,s)*(.065*Math.cos(.83*s+side)+.112*Math.sin(.328*s+side*2.4))
      const lip=.08+washout+.026*Math.cos(s*3.27+side)+.041*Math.sin(s*7.247*side+.14*s)
      const x=outer?side*(w+lip+.297+.117*Math.cos(s*3.84+side)):k*.1*(w+lip)
      const cut=crossingAt(s)
      // Interpolate signed distance across the centre. A third coordinate
      // keeps the reset between two cuts outside the visible repair.
      if(cut)crossings.push(x-cut[1],s-cut[0]+cut[2]*x,0)
      else crossings.push(0,0,20)
      const f=.68+.32*smooth(0,.516,w+.11-Math.abs(x))
      // Along a kerb the utility trench widens at dropped entrances.
      let verge=0
      if(s<470&&Math.abs(k)>=3)for(const [start,end] of terraces(side)){
        const reach=Math.max(start-s,s-end)
        verge=Math.max(verge,smooth(3.2,0,reach)*(.49+.51*smooth(-3.4,0,reach)))
      }
      b.vertex(point(s,x,outer?-.129:roadRelief(s,x)),[f,w,verge],x/3.4,s/3.4)
    })
    ribbon.setAttribute('crossing',new T.Float32BufferAttribute(crossings,3))
    const top=new T.Mesh(ribbon,road)
    top.receiveShadow=true
    scene.add(top)
    const rows=Array.from({length:1+Math.floor(n/16)},()=>[])
    for(const side of [-1,1]){
      const land=hillside(side,s0,n,rows)
      const mesh=land.add(scene,turf,false,true)
      mesh.geometry.setAttribute('gravel',new T.Float32BufferAttribute(land.gravel,1))
    }
    for(const [i,[left,right]] of rows.entries()){
      const row=[]
      for(let j=left.length-3;j>=0;j-=3)row.push(left[j],left[j+1],left[j+2])
      const vertices=ribbon.attributes.position
      for(let j=1;j<22;j++){
        const k=i*32*23+j
        row.push(vertices.getX(k),vertices.getY(k),vertices.getZ(k))
      }
      ridges.push(new Float32Array([...row,...right]))
    }
  }
  return (race,contacts)=>{clock.value=race.time;track(race,contacts)}
}

