/* Forward and rear-view cameras, and the projection that places rival riders
   on screen with crest occlusion and distance fog. */
window.ApexSceneryCamera = (() => {
  'use strict';

  function create(scene) {
    const {camber, clamp, coast, course, grade, ground, point, roadHalf, tangent} = scene;

    // Camera impulses use simulation age, never wall-clock time. Pausing or
    // stopping therefore cannot start a free-running shake or desynchronise rivals.
    const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    function makeCamera(w,h,s) {
      const d=s.distance||0, inside=s.camera==='cockpit';
      const speed=clamp((s.speed||0)/225,0,1.1);
      const normalRear=inside ? .18 : scene.coastal||scene.londonRoute ? 3.70 : 5.95;
      const normalHeight=inside?1.47:scene.coastal||scene.londonRoute?1.62:2.48;
      const crash=s.crash, fall=crash?clamp((crash.roll||0)/1.42,0,1):0;
      const eased=fall*fall*(3-2*fall), side=crash?.side===-1?-1:1;
      const impact=s.impact, age=Math.max(0,impact?.age||0), strength=clamp(impact?.severity||0,0,1);
      // One damped shoulder/helmet recoil, followed by a much smaller rebound.
      const kick=impact&&age<.82?strength*Math.exp(-age*8.8)*(Math.cos(age*22)-.23*Math.sin(age*31))*(reducedMotion?.matches ? .18 : 1):0;
      const hitSide=impact?.side===-1?-1:1;
      const scrape=clamp(impact?.scraping||0,0,1)*speed*(1-eased*.72);
      const chatter=reducedMotion?.matches?0:scrape*(Math.sin(d*15.4)*.0018+Math.sin(d*27.1)*.0011);
      const rear=normalRear+(inside?.20:.32)*eased;
      const cameraD=d-rear, normalYaw=Math.atan(tangent(d+(inside?3:5)));
      const yaw=normalYaw+hitSide*kick*(inside?.020:.009)+side*eased*(inside?.028:.012);
      const cos=Math.cos(yaw), sin=Math.sin(yaw);
      const base=point(d,(s.lateral||0)*roadHalf);
      const lean=clamp((s.leanAngle||0)/51,-1,1);
      const f=h*(inside?1.01:1.105)*(1-.06*speed);
      const height=normalHeight-(inside?1.015:.21)*eased;
      const roll=lean*(inside?.106:.027)*(1-eased)+side*(inside?(crash?.roll||0):.018*eased)+hitSide*kick*(inside?.055:.019)+chatter;
      let horizon=h*((inside?.485:.433)+.014*(s.pitch||0)*(1-eased));
      const vibrate=(Math.sin(d*1.4)*.002+Math.sin(d*.34)*.005)*speed*(s.offroad?4:1)*(1-eased*.8);
      const slide=reducedMotion?.matches?0:eased*speed*(Math.sin(d*5.1)*.0035+Math.sin(d*11.7)*.002);
      const offset=inside?side*eased*.16-hitSide*kick*.035:0;
      const surface=ground(cameraD,(s.lateral||0)*roadHalf+offset);
      const y=surface+height-.051*(s.heave||0)*(1-eased)+vibrate+slide+kick*(inside?-.027:.022);
      const viewGrade=grade(d+7)*Math.cos(yaw)+(inside?eased*.017:0);
      if(!inside){
        // The chase camera gently lowers and drifts back while retaining the
        // rider's contact point. The fallen sprite stays planted on the asphalt.
        const oldY=ground(d-normalRear,(s.lateral||0)*roadHalf)+normalHeight-.051*(s.heave||0)+vibrate;
        const oldGrade=grade(d+7)*Math.cos(normalYaw);
        horizon+=f*((base[1]-y)/rear-(base[1]-oldY)/normalRear+oldGrade-viewGrade);
      }
      return {d:cameraD,x:base[0]-sin*rear+cos*offset,y,
        z:base[2]-cos*rear-sin*offset, sin,cos,roll,yaw,grade:viewGrade,
        f,horizon,cone:(w*Math.abs(Math.cos(roll))+h*Math.abs(Math.sin(roll)))/(2*f),height,camber:camber(d),rain:s.weather==='rain',
        time:s.time||0,fog:.5+.5*Math.sin(cameraD*.005+1.2)};
    }
    function projectRival(w,h,state,rival) {
      if(!rival||!Number.isFinite(rival.distance)||!w||!h)return null;
      const cam=makeCamera(w,h,state),lat=rival.lateral||0,p=point(rival.distance,lat*roadHalf);
      const dx=p[0]-cam.x,dz=p[2]-cam.z,forward=dx*cam.sin+dz*cam.cos;
      if(forward<=.24||forward>480)return null;
      const scale=cam.f/forward, across=(dx*cam.cos-dz*cam.sin)*scale;
      const tilt=Math.sin(cam.roll),cos=Math.cos(cam.roll);
      const vertical=cam.horizon-h*.5-(p[1]-cam.y-cam.grade*forward)*scale;
      const x=w*.5+across*cos+vertical*tilt, y=h*.5-across*tilt+vertical*cos;
      if(x< -scale*.9||x>w+scale*.9||y< -scale*.25||y-1.7*scale>h)return null;
      // Ray test against the verge and road crown. A crest hides the wheels before
      // the helmet, while the chute/camera pullback permits close outside passes.
      let hidden=0;
      if(forward>19)for(let m=cam.d+6;m<rival.distance-3;m+=Math.max(5,forward/32)){
        const t=(m-cam.d)/(rival.distance-cam.d);
        const worldX=cam.x+t*dx;
        const u=(worldX-course(m))/Math.hypot(1,tangent(m));
        const land=scene.coastal&&coast.bridge(m)&&Math.abs(u)>6.25?coast.waterLevel:ground(m,u);
        const intercept=cam.y+(land-cam.y)/t;
        hidden=Math.max(hidden,intercept-p[1]);
      }
      if(hidden>1.43)return null;
      const fog=cam.rain?(1-Math.exp(-Math.max(forward-12,0)*(.0058+cam.fog*.005)))*.94:
        (1-Math.exp(-Math.max(forward-28,0)*.0021))*.72;
      return {x,y,scale,height:1.45*scale,depth:forward,roll:-cam.roll,clipY:hidden>.09?y-hidden*scale*cos:null,
        fog,fogColor:cam.rain?'rgb(121,134,141)':scene.londonRoute?'rgb(163,173,174)':scene.coastal?'rgb(173,173,158)':'rgb(158,163,158)',occluded:false};
    }
    // This is a physical backwards camera, not a flipped forward frame. The mirror
    // compositor reflects the finished world + rival image exactly once.
    function makeRearCamera(w,h,state,side) {
      const d=Number.isFinite(state.distance)?state.distance:0;
      const handed=side===1?1:-1,heading=Math.atan(tangent(d));
      const yaw=heading+Math.PI-handed*.11, sin=Math.sin(yaw),cos=Math.cos(yaw);
      const lateral=(state.lateral||0)*roadHalf+handed*.52;
      const base=point(d+.12,lateral),height=1.12-.025*(state.heave||0);
      const roll=-clamp((state.leanAngle||0)/51,-1,1)*.14;
      const f=w/(2*Math.tan(.72)),horizon=h*.46;
      return {d:d+.12,x:base[0],y:base[1]+height,z:base[2],sin,cos,yaw,
        skyYaw:heading-handed*.11,grade:-grade(d-4)*Math.cos(heading),roll,f,horizon,
        cone:(w*Math.abs(Math.cos(roll))+h*Math.abs(Math.sin(roll)))/(2*f),height,
        camber:camber(d),rain:state.weather==='rain',time:state.time||0,
        fog:.5+.5*Math.sin(d*.005+1.2),rear:true};
    }
    function projectRearRival(w,h,state,rival,side=-1) {
      if(!rival||!Number.isFinite(rival.distance)||!w||!h||rival.distance>=(state.distance||0)-.20)return null;
      const cam=makeRearCamera(w,h,state,side),p=point(rival.distance,(rival.lateral||0)*roadHalf);
      const dx=p[0]-cam.x,dz=p[2]-cam.z,depth=dx*cam.sin+dz*cam.cos;
      if(depth<=.24||depth>300)return null;
      const scale=cam.f/depth,across=(dx*cam.cos-dz*cam.sin)*scale;
      const tilt=Math.sin(cam.roll),cos=Math.cos(cam.roll);
      const vertical=cam.horizon-h*.5-(p[1]-cam.y-cam.grade*depth)*scale;
      const x=w*.5+across*cos+vertical*tilt,y=h*.5-across*tilt+vertical*cos;
      if(x< -scale*.9||x>w+scale*.9||y< -scale*.25||y-1.7*scale>h)return null;
      let hidden=0;
      // Walk the actual ray backwards. A preceding crest must hide a following
      // rider just as it does in the forward view, without sampling ahead of us.
      if(depth>14)for(let m=cam.d-4;m>rival.distance+2;m-=Math.max(3,depth/32)){
        const t=(m-cam.d)/(rival.distance-cam.d),worldX=cam.x+t*dx;
        const u=(worldX-course(m))/Math.hypot(1,tangent(m));
        const land=scene.coastal&&coast.bridge(m)&&Math.abs(u)>6.25?coast.waterLevel:ground(m,u);
        hidden=Math.max(hidden,cam.y+(land-cam.y)/t-p[1]);
      }
      if(hidden>1.43)return null;
      const fog=cam.rain?(1-Math.exp(-Math.max(depth-12,0)*(.0058+cam.fog*.005)))*.94:
        (1-Math.exp(-Math.max(depth-28,0)*.0021))*.72;
      return {x,y,scale,height:1.45*scale,depth,roll:-cam.roll,clipY:hidden>.09?y-hidden*scale*cos:null,
        fog,fogColor:cam.rain?'rgb(121,134,141)':scene.londonRoute?'rgb(163,173,174)':scene.coastal?'rgb(173,173,158)':'rgb(158,163,158)',occluded:false};
    }

    return {makeCamera, projectRival, makeRearCamera, projectRearRival};
  }

  return {create};
})();
