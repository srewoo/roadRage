/* Sierra Pass. World coordinates are metres (east, elevation, forward).
   Photographic surface maps: Asphalt 02 and Forest Ground 03 by Rob Tuytel,
   plus Rocky Terrain by Amal Kumar. Poly Haven CC0. See /a/asphalt_02, /a/forrest_ground_03 and /a/rocky_terrain at polyhaven.com. */
window.ApexWorld = (() => {
  'use strict';
  const step = 4, chunkSize = 64;
  const minD = -128, maxD = 4928;
  let coastal=false, londonRoute=false, courseId='sierra';
  const coast=window.ApexCoast, london=window.ApexLondon;
  const clamp = (a,b,c) => Math.max(b,Math.min(c,a));
  const frac = x => x - Math.floor(x);
  const rand = x => frac(Math.sin(x*127.1+311.7)*43758.5453);
  const model = window.ApexWorldModel.create();
  const {curvature, roadCurve, elevation, grade, shelterAt, surfaceWetness, coverAt, point,
    roadHalf, railOffset, hasRail, collisionRailOffset} = model;

  // Short rubber / case-contact scuffs remain fixed to the surveyed surface.
  // A bounded history is cleared on restart or stage switch, never joined across
  // a recovery teleport, and is sampled only while the sliding bike is grounded.
  const scuffs=[];
  let scuffSample=null,scuffClock=0,scuffCourse=courseId;
  function updateScuffs(s){
    const time=s.time||0,d=s.distance||0,crash=s.crash;
    if(scuffCourse!==courseId||time<scuffClock-.08||(scuffSample&&d<scuffSample.d-5)){
      scuffs.length=0;scuffSample=null;scuffCourse=courseId;
    }
    scuffClock=time;
    while(scuffs.length&&time-scuffs[0].time>32)scuffs.shift();
    if(!crash||crash.phase==='recover'||crash.roll<.32||(s.speed||0)<5){scuffSample=null;return;}
    const u=(s.lateral||0)*roadHalf+(crash.side||1)*.19*clamp(crash.roll/1.42,0,1);
    const current={d,u,time,id:s.impact?.id};
    if(Math.abs(u)>roadHalf-.18){scuffSample=null;return;}
    if(scuffSample){
      const previous=scuffSample, distance=Math.hypot(d-previous.d,u-previous.u);
      if(distance<.28)return;
      if(distance<9&&Math.abs(u-previous.u)<2.2&&time-previous.time<.24){
        const pieces=Math.max(1,Math.ceil(distance/.8));
        for(let i=0;i<pieces;i++){
          const a=i/pieces,b=(i+1)/pieces, jitter=(rand(d*13+i)-.5)*.025;
          const from=[previous.d+(d-previous.d)*a,previous.u+(u-previous.u)*a+jitter];
          const to=[previous.d+(d-previous.d)*b,previous.u+(u-previous.u)*b+jitter];
          const wet=s.weather==='rain'?surfaceWetness((from[0]+to[0])*.5,u/roadHalf):0;
          scuffs.push({a:from,b:to,time,width:.075+.045*rand(d+i),strength:(.48+.15*rand(d*3+i))*(1-wet*.48),wet});
        }
        if(scuffs.length>256)scuffs.splice(0,scuffs.length-256);
      }
    }
    scuffSample=current;
  }
  function scuffCorners(mark){
    const a=mark.a,b=mark.b,dx=b[1]-a[1],dz=b[0]-a[0],length=Math.hypot(dx,dz)||1;
    const U=mark.width*.5*dz/length,D=-mark.width*.5*dx/length;
    return [point(a[0]+D,a[1]+U,.023),point(a[0]-D,a[1]-U,.023),
      point(b[0]+D,b[1]+U,.023),point(b[0]-D,b[1]-U,.023)];
  }

  let shape=[],chunks=[],flora=[],shedFaces=[];
  const worlds=new Map();
  function selectCourse(name){
    const next=name==='london'&&london?'london':name==='coast'&&coast?'coast':'sierra';
    if(next===courseId)return next;
    worlds.set(courseId,{shape,chunks,flora,shedFaces});
    courseId=next;coastal=next==='coast';londonRoute=next==='london';
    model.selectCourse(next);
    const world=worlds.get(next)||{shape:[],chunks:[],flora:[],shedFaces:[]};
    ({shape,chunks,flora,shedFaces}=world);
    textures.requestArt();textures.resetBiome();fallback.resetTile();
    return next;
  }

  // The modules below share this one record. Values scenery.js reassigns are
  // exposed as getters so every module always reads the selected course.
  const scene = {step, chunkSize, minD, maxD, clamp, frac, rand, coast, london, scuffs, scuffCorners, skyLayout, ...model,
    get coastal() { return coastal; }, get londonRoute() { return londonRoute; }, get courseId() { return courseId; },
    get shape() { return shape; }, get chunks() { return chunks; }, get flora() { return flora; }, get shedFaces() { return shedFaces; },
    fail() { failed = true; }};
  const textures = scene.textures = window.ApexSceneryTextures.create(scene);
  const {skyImage, makeCanvas} = textures;
  scene.buildTrack = window.ApexSceneryTrack.create(scene).buildTrack;
  const {makeCamera, projectRival, makeRearCamera, projectRearRival} = window.ApexSceneryCamera.create(scene);
  const {startGL} = window.ApexSceneryGL.create(scene);
  const fallback = window.ApexSceneryFallback.create(scene);
  const {drawFallback, drawRearFallback} = fallback;

  let renderer, failed=false;
  function drawRearView(ctx,w,h,state,side=-1) {
    if(!ctx||!(w>0)||!(h>0))return;
    const cam=makeRearCamera(w,h,state,side);
    backdrop(ctx,w,h,cam);
    // Rear draws never update the crash-scuff history or mutate simulation state.
    if(!renderer&&!failed){try{renderer=startGL();failed=!renderer;}catch(e){failed=true;}}
    if(renderer&&!failed)renderer.copyRear(ctx,w,h,cam);
    else drawRearFallback(ctx,w,h,cam);
  }

  function skyLayout(w,h,cam){
    const wid=Math.max(w*1.53,h*2.7), ht=londonRoute?Math.max(h*.72,Math.min(h*.87,wid*.30)):coastal?Math.max(h*.96,Math.min(h*1.12,wid*.35)):Math.max(h*.57,Math.min(h*.68,wid*.28));
    return {w:wid,h:ht,x:(w-wid)*.5-(cam.skyYaw??cam.yaw)*w*.40,y:cam.horizon+cam.grade*cam.f-ht*(londonRoute?.76:coastal?.565:.773)};
  }
  const skyCeilings=new WeakMap();
  function skyCeiling(image){
    let ceiling=skyCeilings.get(image);if(ceiling)return ceiling;
    ceiling=makeCanvas(512,128);const c=ceiling.getContext('2d');
    c.drawImage(image,0,0,image.naturalWidth,1,0,0,512,1);
    const row=c.getImageData(0,0,512,1).data,pixels=c.createImageData(512,128),mean=[0,0,0];
    for(let x=0;x<512;x++)for(let k=0;k<3;k++)mean[k]+=row[x*4+k]/512;
    for(let y=0;y<128;y++)for(let x=0;x<512;x++){
      const local=Math.pow(y/127,20),i=(y*512+x)*4;
      for(let k=0;k<3;k++)pixels.data[i+k]=mean[k]*(1-local)+row[x*4+k]*local;
      pixels.data[i+3]=255;
    }
    c.putImageData(pixels,0,0);skyCeilings.set(image,ceiling);return ceiling;
  }
  function backdrop(ctx,w,h,cam) {
    ctx.save();
    ctx.translate(w*.5,h*.5);ctx.rotate(-cam.roll);ctx.translate(-w*.5,-h*.5);
    ctx.fillStyle=cam.rain?'#8c999f':londonRoute?'#adb9bc':'#a2bbc9';ctx.fillRect(-w,-h,w*3,h*3);
    const image=skyImage(cam.rain);
    if(image.loaded) {
      const box=skyLayout(w,h,cam);
      ctx.fillStyle=cam.rain?'#7a8588':londonRoute?'#67735e':coastal?'#60898c':'#6e7563';ctx.fillRect(-w,box.y+box.h-1,w*3,h*2);
      // Continue the exact top scanline into its ambient sky colour. A fallen
      // helmet can see beyond the crop without a rectangle, stretched cloud
      // streaks, or a repeated mirrored cloud pattern at the image boundary.
      const ceiling=Math.max(w,h)*1.45;
      ctx.drawImage(skyCeiling(image),box.x,box.y-ceiling,box.w,ceiling+1);
      ctx.drawImage(image,box.x,box.y,box.w,box.h);
      if(cam.rain){
        const bank=ctx.createLinearGradient(0,cam.horizon-h*.17,0,cam.horizon+h*.14);
        bank.addColorStop(0,'rgba(128,144,154,0)');bank.addColorStop(.58,'rgba(128,144,154,'+(.18+cam.fog*.21)+')');bank.addColorStop(1,'rgba(126,139,147,.44)');
        ctx.fillStyle=bank;ctx.fillRect(-w,0,w*3,h);
      }
    } else {
      const g=ctx.createLinearGradient(0,0,0,h*.55);g.addColorStop(0,'#7da4bc');g.addColorStop(1,'#d1cbb2');
      ctx.fillStyle=g;ctx.fillRect(-w,-h,w*3,h*2);
    }
    ctx.restore();
  }
  function draw(ctx,w,h,state) {
    if(!w||!h)return;
    updateScuffs(state);
    const cam=makeCamera(w,h,state);
    backdrop(ctx,w,h,cam);
    window.ApexEnvironment?.drawSky?.(ctx,w,h,cam,courseId,state);
    if(!renderer&&!failed){try{renderer=startGL();failed=!renderer;}catch(e){console.warn('3D terrain fallback',e);failed=true;}}
    if(renderer&&!failed){ctx.drawImage(renderer.render(cam,w,h),0,0,w,h);}
    else drawFallback(ctx,w,h,cam);
  }
  return {draw,drawRearView,projectRearRival,selectCourse,projectRival,elevation,roadCurve,curvature,grade,roadHalf,hasRail,railOffset,collisionRailOffset,surfaceWetness,shelterAt,coverAt,shadeAt:coverAt};
})();
