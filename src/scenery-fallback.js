/* Canvas 2D terrain renderer, used when WebGL is unavailable or its context
   is lost. Projects the same course survey and art as the WebGL path. */
window.ApexSceneryFallback = (() => {
  'use strict';

  function create(scene) {
    const {buildTrack, clamp, coast, ecology, frac, hasRail, london, minD, point, railOffset, roadHalf, scuffCorners, scuffs,
      shelterAt, smooth, step, surfaceWetness} = scene;
    const {alternate, asphalt, atlas, biome, floraPhoto, isBoard, isTree, makeCanvas, meadow, soil, stoneMap} = scene.textures;

    let tile, tileReady=false;
    function groundTile(){
      if(tile && (tileReady || !asphalt.loaded || !soil.loaded || !meadow.loaded)) return tile;
      tile=makeCanvas(1024,1024);
      const c=tile.getContext('2d'), meter=1024/28;
      function tiled(im,mask,side) {
        if(!im.loaded) {c.fillStyle=mask;c.fillRect(0,0,1024,1024);return;}
        const pattern=makeCanvas(side,side);pattern.getContext('2d').drawImage(im,0,0,side,side);
        c.fillStyle=c.createPattern(pattern,'repeat');c.fillRect(0,0,1024,1024);
      }
      tiled(soil,'#95836b',192);
      c.fillStyle='rgba(69,75,51,.17)';c.fillRect(0,0,1024,1024);
      if(meadow.loaded){
        const layer=makeCanvas(1024,1024), lc=layer.getContext('2d');
        lc.drawImage(meadow,0,0,1024,1024);lc.globalCompositeOperation='destination-in';
        const mask=lc.createLinearGradient(0,0,1024,0);
        mask.addColorStop(0,'#000');mask.addColorStop(.18,'#000');mask.addColorStop(.31,'transparent');
        mask.addColorStop(.69,'transparent');mask.addColorStop(.82,'#000');mask.addColorStop(1,'#000');
        lc.fillStyle=mask;lc.fillRect(0,0,1024,1024);c.globalAlpha=.74;c.drawImage(layer,0,0);c.globalAlpha=1;
      }
      c.save();c.beginPath();c.rect(512-meter*roadHalf,0,meter*roadHalf*2,1024);c.clip();
      tiled(asphalt,'#575955',183);
      for(const u of (scene.londonRoute?[-4.47,4.47]:[-4.47,-.077,.077,4.47])){
        c.fillStyle=Math.abs(u)>1?'rgba(223,224,212,.88)':'rgba(224,172,85,.89)';
        c.fillRect(512+u*meter-meter*.051,0,meter*.102,1024);
      }
      if(scene.londonRoute){c.fillStyle='rgba(226,228,217,.89)';for(let y=0;y<28;y+=12)c.fillRect(512-.065*meter,y*meter,.13*meter,3*meter);}
      c.restore();tileReady=asphalt.loaded&&soil.loaded&&meadow.loaded;return tile;
    }
    const soakedImages=new WeakMap();
    const fallbackZones=new WeakMap(),rockPatterns=new WeakMap();
    function zoneTile(base,index){
      if(!index)return base;
      let tiles=fallbackZones.get(base);if(!tiles){tiles=[];fallbackZones.set(base,tiles);}
      if(tiles[index]&&(index!==2||tiles[index].stoneReady===!!alternate[2].loaded))return tiles[index];
      const out=makeCanvas(1024,1024),c=out.getContext('2d'),edge=(14-roadHalf)*1024/28;
      c.drawImage(base,0,0);c.save();c.beginPath();c.rect(0,0,edge-3,1024);c.rect(1024-edge+3,0,edge,1024);c.clip();
      if(index===2&&alternate[2].loaded){c.globalAlpha=.72;c.drawImage(stoneMap(),0,0,1024,1024);c.globalAlpha=1;}
      c.globalCompositeOperation='multiply';c.fillStyle=index===1?'#b0b9a0':index===2?'#d8d9d1':'#e2d6b8';c.fillRect(0,0,1024,1024);c.restore();
      out.stoneReady=!!alternate[2].loaded;return tiles[index]=out;
    }
    let reflectedCanvas;
    function soaked(image) {
      if(!image)return image;
      if(soakedImages.has(image))return soakedImages.get(image);
      const c=makeCanvas(image.naturalWidth||image.width,image.naturalHeight||image.height), out=c.getContext('2d');
      out.filter='saturate(.58) brightness(.64)';out.drawImage(image,0,0,c.width,c.height);
      out.filter='none';out.globalCompositeOperation='source-atop';out.fillStyle='rgba(55,76,89,.12)';out.fillRect(0,0,c.width,c.height);
      soakedImages.set(image,c);return c;
    }
    function fallbackGlints(ctx,w,h,cam,lanes) {
      if(!reflectedCanvas)reflectedCanvas=makeCanvas(320,180);
      const mirror=reflectedCanvas, m=mirror.getContext('2d');
      const rx=mirror.width/w,ry=mirror.height/h;
      // Reflection scanlines are expressed in the unbanked road view. Undo the
      // helmet roll on the captured source before sampling them, avoiding a second
      // tilted ghost of the guardrail across the pavement during a ground slide.
      m.clearRect(0,0,mirror.width,mirror.height);m.save();m.scale(rx,ry);
      m.translate(w*.5,h*.5);m.rotate(cam.roll);m.translate(-w*.5,-h*.5);
      m.drawImage(ctx.canvas,0,0,w,h);m.restore();
      const horizon=cam.horizon+cam.grade*cam.f;
      for(const row of lanes){
        const dx=row.x-roadHalf*row.scale, rw=2*roadHalf*row.scale;
        const sy=clamp((2*horizon-row.y)*ry,0,mirror.height-2);
        function glint(x,width,alpha){
          const start=clamp(x,0,w-.05), stop=clamp(x+width,0,w);
          if(stop-start<.09)return;
          ctx.globalAlpha=alpha;
          ctx.drawImage(mirror,start*rx,sy,(stop-start)*rx,1.25,start,row.y,stop-start,row.h);
        }
        glint(dx,rw,(.13+.14*smooth(6,55,row.z))*(1-.64*shelterAt(row.d)));
        const cell=Math.floor(row.d/18),cx=3.15*Math.sin(cell*2.17+.74);
        const wet=surfaceWetness(row.d,cx/roadHalf);
        if(wet>.69) {
          const half=(.46+.66*(wet-.69)/.31)*row.scale;
          glint(row.x+cx*row.scale-half,half*2,.3*(wet-.69)/.31);
        }
      }
      ctx.globalAlpha=1;
    }

    function drawFallback(ctx,w,h,cam) {
      if(!scene.chunks.length){buildTrack();scene.shape.length=0;}
      const atlasImage=atlas(), baseTile=groundTile();
      const roadImages=[0,1,2,3].map(i=>{const tile=zoneTile(baseTile,i);return cam.rain?soaked(tile):tile;});
      const lanes=[];
      function screen(p){
        const dx=p[0]-cam.x,dz=p[2]-cam.z,z=dx*cam.sin+dz*cam.cos;
        if(z<=.12) return null;
        const scale=cam.f/z;
        return {x:w*.5+(dx*cam.cos-dz*cam.sin)*scale,y:cam.horizon-(p[1]-cam.y-cam.grade*z)*scale,scale,z};
      }
      ctx.save();ctx.translate(w*.5,h*.5);ctx.rotate(-cam.roll);ctx.translate(-w*.5,-h*.5);
      const extend=Math.max(4,(Math.abs(Math.sin(cam.roll))*w+Math.abs(Math.cos(cam.roll))*h-h)*.5+8);
      const extendX=Math.max(4,(Math.abs(Math.cos(cam.roll))*w+Math.abs(Math.sin(cam.roll))*h-w)*.5+8);
      if(scene.londonRoute)london.fallback(ctx,w,h,cam,point,screen,faceScreen);
      else if(scene.coastal)coast.fallback(ctx,w,h,cam,point,screen,faceScreen,scene.shedFaces,meadow);
      let previous=null, previousZ=0;
      const rows=Math.max(100,Math.round((h-cam.horizon+2*extend)*.8));
      const nearest=Math.max(.13,cam.f*cam.height/(h+extend-cam.horizon)*.8);
      for(let i=0;i<=rows;i++){
        const z=1/(1/615+(1/nearest-1/615)*i/rows);
        const atD=cam.d+z;
        const zone=scene.coastal||scene.londonRoute?null:ecology(atD),roadImage=roadImages[scene.coastal||scene.londonRoute?0:zone.granite>.42?2:zone.ridge>.52?3:1];
        const a=screen(point(atD,0));
        if(!a) continue;
        if(previous && a.y>=previous.y-.01 && previous.y<h+extend){
          const sourceY=frac(atD/28)*1024;
          const tileWidth=a.scale*28;
          const lineHeight=Math.max(1,a.y-previous.y+.7);
          const sourceHeight=clamp((previousZ-z)*1024/28,1,1024-sourceY);
          if(cam.rain)lanes.push({x:a.x,y:previous.y,h:lineHeight,scale:a.scale,z,d:atD});
          if(scene.londonRoute){
            const left=5.25,right=5.14;
            ctx.drawImage(roadImage,(14-left)*1024/28,sourceY,(left+right)*1024/28,sourceHeight,a.x-a.scale*left,previous.y,a.scale*(left+right),lineHeight);
          }else if(scene.coastal){
            const onBridge=coast.bridge(atD),left=onBridge?6.24:coast.verge(atD),right=onBridge?6.24:10;
            ctx.drawImage(roadImage,(14-left)*1024/28,sourceY,(left+right)*1024/28,sourceHeight,a.x-a.scale*left,previous.y,a.scale*(left+right),lineHeight);
          }else ctx.drawImage(roadImage,0,sourceY,1024,sourceHeight,a.x-tileWidth*.5,previous.y,tileWidth,lineHeight);
          for(const side of (scene.coastal||scene.londonRoute?[]:[-1,1])){
            let x=side>0?a.x+tileWidth*.5:a.x-tileWidth*.5;
            const piece=tileWidth*.27;
            if(piece<.2)continue;
            for(let j=0;j<40 && (side>0 ? x<w+extendX : x> -extendX);j++,x+=piece*side) {
              ctx.drawImage(roadImage,side>0?748:0,sourceY,276,sourceHeight,side>0?x:x-piece,previous.y,piece+.5,lineHeight);
            }
          }
          const cover=shelterAt(atD);
          if(cover>.001){
            ctx.fillStyle='rgba(13,23,30,'+(cover*(cam.rain?.28:.42))+')';
            ctx.fillRect(a.x-a.scale*6.25,previous.y,a.scale*12.55,lineHeight);
          }
        }
        previous=a;previousZ=z;
        if(a.y>h+extend)break;
      }
      for(const mark of scuffs){
        if(mark.b[0]<cam.d-1||mark.a[0]>cam.d+120)continue;
        const p=scuffCorners(mark).map(screen);
        if(p.some(v=>!v))continue;
        ctx.globalAlpha=mark.strength*(1-smooth(18,32,cam.time-mark.time))*.76;
        ctx.fillStyle=cam.rain?'#1a272c':'#101517';ctx.beginPath();
        for(const [j,i]of [0,1,3,2].entries())j?ctx.lineTo(p[i].x,p[i].y):ctx.moveTo(p[i].x,p[i].y);
        ctx.closePath();ctx.fill();
      }
      ctx.globalAlpha=1;
      const scenery=[];
      // Clip concrete panels against the near plane so the overhead slab continues
      // all the way over the rider even with the camera inside a bay.
      function faceScreen(vertices){
        const result=[];
        function viewZ(p){return (p[0]-cam.x)*cam.sin+(p[2]-cam.z)*cam.cos;}
        for(let i=0;i<vertices.length;i++){
          const A=vertices[i],B=vertices[(i+1)%vertices.length];
          const za=viewZ(A),zb=viewZ(B);
          if(za>=.32)result.push(screen(A));
          if((za>=.32)!==(zb>=.32)){
            const t=(.32-za)/(zb-za);
            result.push(screen(A.map((v,n)=>v+(B[n]-v)*t)));
          }
        }
        return result;
      }
      for(const face of scene.shedFaces)if(!face.offshore && face.d>cam.d-8 && face.d<cam.d+470)scenery.push(face);
      for(let d=Math.floor((cam.d-8)/step)*step;d<cam.d+300;d+=step){
        for(const side of [-1,1]) {
          if(!hasRail(d,side)||(scene.coastal&&coast.bridge(d)))continue;
          const a=screen(point(d,side*railOffset,.72)),b=screen(point(d+step,side*railOffset,.72));
          if(a&&b)scenery.push({d,rail:[a,b]});
        }
      }
      for(const f of scene.flora) {
        if(f.d<cam.d-8)continue;
        if(f.d>cam.d+500)break;
        if(f.kind===1 && f.d>cam.d+70 || scene.coastal&&f.kind===7&&f.u< -7.7)continue;
        scenery.push(f);
      }
      scenery.sort((a,b)=>b.d-a.d||(scene.londonRoute?Number(a.material===5)-Number(b.material===5):0));
      for(const item of scenery){
        if(cam.rain)ctx.globalAlpha=clamp(1-.73*smooth(24,410,item.d-cam.d),.25,1);
        if(item.vertices){
          const proj=faceScreen(item.vertices);
          if(proj.length<3)continue;
          const isLamp=item.material===12||item.material===19;
          const c=item.material===9?[.18,.27,.25]:item.color;
          const A=item.vertices[0],B=item.vertices[1],C=item.vertices[2],u=B.map((v,i)=>v-A[i]),v=C.map((v,i)=>v-A[i]);
          let N=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],len=Math.hypot(...N)||1;
          N=N.map(n=>n/len);if(N[0]*(cam.x-A[0])+N[1]*(cam.y-A[1])+N[2]*(cam.z-A[2])<0)N=N.map(n=>-n);
          const lighting=isLamp?1:cam.rain?.78+.22*Math.max(0,N[1]):.58+.46*Math.max(0,-N[0]*.63+N[1]*.73-N[2]*.27)+.08*Math.max(0,N[1]);
          const channels=c.map((v,i)=>Math.round(255*v*lighting*(cam.rain&&!isLamp?[.64,.70,.76][i]:1)));
          ctx.fillStyle='rgb('+channels.join(',')+')';ctx.beginPath();ctx.moveTo(proj[0].x,proj[0].y);
          for(let i=1;i<proj.length;i++)ctx.lineTo(proj[i].x,proj[i].y);ctx.closePath();ctx.fill();
          if(item.material===15&&alternate[2].loaded&&proj.length===4){
            let pattern=rockPatterns.get(ctx);if(!pattern){pattern=ctx.createPattern(stoneMap(),'repeat');rockPatterns.set(ctx,pattern);}
            const dominant=Math.abs(N[1])>Math.max(Math.abs(N[0]),Math.abs(N[2]))?1:Math.abs(N[0])>Math.abs(N[2])?0:2;
            const texture=p=>(dominant===0?[p[1],p[2]]:dominant===1?[p[0],p[2]]:[p[0],p[1]]).map(v=>v*.29*512);
            const t=texture(A),b=texture(B),e=texture(C),ux=b[0]-t[0],uy=b[1]-t[1],vx=e[0]-t[0],vy=e[1]-t[1],det=ux*vy-vx*uy;
            if(Math.abs(det)>.01){
              const dx=proj[1].x-proj[0].x,dy=proj[1].y-proj[0].y,ex=proj[2].x-proj[0].x,ey=proj[2].y-proj[0].y;
              const a=(dx*vy-ex*uy)/det,b=(dy*vy-ey*uy)/det,c=(ex*ux-dx*vx)/det,d=(ey*ux-dy*vx)/det;
              pattern.setTransform(new DOMMatrix([a,b,c,d,proj[0].x-a*t[0]-c*t[1],proj[0].y-b*t[0]-d*t[1]]));
              ctx.save();ctx.globalAlpha*=.28;ctx.fillStyle=pattern;ctx.fill();ctx.restore();
            }
          }
          if(item.material===11){ctx.strokeStyle='rgba(43,51,50,.14)';ctx.lineWidth=.65;ctx.stroke();}
          if(item.material===9){
            const X=proj.reduce((n,v)=>n+v.x,0)/proj.length,Y=proj.reduce((n,v)=>n+v.y,0)/proj.length;
            ctx.fillStyle='#dddccc';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 '+Math.max(1,proj[0].scale*.29)+'px sans-serif';ctx.fillText(scene.londonRoute?'A3 LONDON':scene.coastal?'CAPE MERIDIAN':'SNOW SHED 02',X,Y);
          }
          continue;
        }
        if(item.rail){
          const [a,b]=item.rail;
          ctx.fillStyle=cam.rain?'#626e73':'#757871';ctx.fillRect(a.x-.07*a.scale,a.y,.14*a.scale,.72*a.scale);
          ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(b.x,b.y+.20*b.scale);ctx.lineTo(a.x,a.y+.20*a.scale);ctx.fill();
          ctx.strokeStyle=cam.rain?'#9ca7aa':'#c1bdad';ctx.lineWidth=Math.max(.6,a.scale*.045);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();continue;
        }
        const p=screen(item.p);if(!p)continue;
        const ht=item.height*p.scale;
        const photo=floraPhoto(item.kind);
        const ratio=photo?.loaded ? photo.naturalWidth/photo.naturalHeight : item.ratio;
        const wd=ht*ratio;
        if(p.x+wd*.5< -extendX || p.x-wd*.5>w+extendX)continue;
        if(isBoard(item.kind)) {
          const board=item.kind-8;
          ctx.drawImage(biome(),1024+(board%3)*1024/3,1024+Math.floor(board/3)*512,1024/3,512,p.x-wd*.5,p.y-ht-.91*p.scale,wd,ht);
        }else if(isTree(item.kind) || item.kind>=5) {
          if(photo?.loaded)ctx.drawImage(cam.rain?soaked(photo):photo,p.x-wd*.5,p.y-ht,wd,ht);
        }else {
          const cell=item.kind-1,raise=item.kind===2||item.kind===3?1.7:item.kind===4?.51:0;
          ctx.drawImage(cam.rain?soaked(atlasImage):atlasImage,cell%2*256,Math.floor(cell/2)*256,256,256,p.x-wd*.5,p.y-ht-raise*p.scale,wd,ht);
        }
      }
      ctx.globalAlpha=1;
      if(cam.rain){
        fallbackGlints(ctx,w,h,cam,lanes);
        const fog=ctx.createLinearGradient(0,cam.horizon-h*.1,0,cam.horizon+h*.3);
        fog.addColorStop(0,'rgba(119,134,142,0)');fog.addColorStop(.28,'rgba(119,134,142,.32)');fog.addColorStop(1,'rgba(119,134,142,0)');
        ctx.fillStyle=fog;ctx.fillRect(-w,cam.horizon-h*.14,w*3,h*.5);
      }
      ctx.restore();
    }
    function drawRearFallback(ctx,w,h,cam) {
      if(!scene.chunks.length){buildTrack();scene.shape.length=0;}
      const low=Math.max(minD,cam.d-280),high=cam.d+3;
      const screen=p=>{
        const dx=p[0]-cam.x,dz=p[2]-cam.z,z=dx*cam.sin+dz*cam.cos;
        if(z<.24)return null;
        const scale=cam.f/z;
        return {x:w*.5+(dx*cam.cos-dz*cam.sin)*scale,y:cam.horizon-(p[1]-cam.y-cam.grade*z)*scale,z,scale};
      };
      function clip(vertices){
        const result=[],depth=p=>(p[0]-cam.x)*cam.sin+(p[2]-cam.z)*cam.cos;
        for(let i=0;i<vertices.length;i++){
          const a=vertices[i],b=vertices[(i+1)%vertices.length],za=depth(a),zb=depth(b);
          if(za>=.25)result.push(screen(a));
          if((za>=.25)!==(zb>=.25)){const t=(.25-za)/(zb-za);result.push(screen(a.map((v,k)=>v+(b[k]-v)*t)));}
        }
        return result;
      }
      function polygon(vertices,color){
        const p=clip(vertices);if(p.length<3)return;
        if(p.every(v=>v.x< -3)||p.every(v=>v.x>w+3)||p.every(v=>v.y< -3)||p.every(v=>v.y>h+3))return;
        ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);
        for(let i=1;i<p.length;i++)ctx.lineTo(p[i].x,p[i].y);ctx.closePath();ctx.fill();
      }
      const patch=(d,z,l,r,color,up=0)=>polygon([point(d,l,up),point(d,r,up),point(z,r,up),point(z,l,up)],color);
      ctx.save();ctx.translate(w*.5,h*.5);ctx.rotate(-cam.roll);ctx.translate(-w*.5,-h*.5);
      for(let d=Math.floor(low/4)*4;d<high;d+=4){
        const z=d+4,far=Math.max(0,cam.d-d),fog=cam.rain?clamp(far/310,0,.66):clamp(far/550,0,.40);
        const road=cam.rain?52:83,shade=Math.round(road+(130-road)*fog);
        if(scene.coastal){
          const sea=[point(d,-400),point(d,-8),point(z,-8),point(z,-400)];sea.forEach(p=>p[1]=coast.waterLevel);
          polygon(sea,cam.rain?'#536c75':'#427f89');
        }
        patch(d,z,-80,-roadHalf,cam.rain?'#657065':scene.londonRoute?'#858b70':'#899176');
        patch(d,z,roadHalf,scene.londonRoute?50:95,cam.rain?'#657065':scene.londonRoute?'#858b70':'#899176');
        if(scene.londonRoute){patch(d,z,6.6,16.0,'#626963');patch(d,z,11.16,11.29,'#c3c5b6',.02);}
        patch(d,z,-roadHalf,roadHalf,'rgb('+shade+','+(shade+3)+','+(shade+4)+')',.01);
        for(const u of[-4.47,4.47])patch(d,z,u-.055,u+.055,'#c7c9bd',.025);
        if(scene.londonRoute){if(((Math.floor(d/4)%3)+3)%3===0)patch(d,d+3,-.065,.065,'#ccd0c5',.028);}
        else for(const u of[-.077,.077])patch(d,z,u-.045,u+.045,'#c4a46a',.027);
        for(const side of[-1,1])if(hasRail(d,side)){
          const u=side*railOffset;
          polygon([point(d,u,.56),point(z,u,.56),point(z,u,.82),point(d,u,.82)],cam.rain?'#89949a':'#aab1aa');
        }
      }
      // Low-resolution mirrors use only nearby solid faces and sparse existing
      // trees. No wet-screen readback or large texture transform per frame.
      const details=[];
      for(const face of scene.shedFaces)if(face.d>cam.d-150&&face.d<cam.d+5&&!face.offshore)details.push(face);
      for(const f of scene.flora){if(f.d<low)continue;if(f.d>high)break;if(isTree(f.kind)||isBoard(f.kind))details.push(f);}
      details.sort((a,b)=>a.d-b.d);
      for(const item of details){
        const distance=cam.d-item.d;ctx.globalAlpha=cam.rain?clamp(1-distance/330,.28,1):clamp(1-distance/620,.55,1);
        if(item.vertices){
          const tone=cam.rain?.68:.85;
          polygon(item.vertices,'rgb('+item.color.map(v=>Math.round(v*255*tone)).join(',')+')');
        }else{
          const p=screen(item.p);if(!p)continue;
          const height=item.height*p.scale,photo=floraPhoto(item.kind);
          const width=height*(photo?.loaded?photo.naturalWidth/photo.naturalHeight:item.ratio);
          if(p.x+width*.5<0||p.x-width*.5>w||height<.5)continue;
          if(isBoard(item.kind)){ctx.fillStyle='#667272';ctx.fillRect(p.x-width*.5,p.y-height-.91*p.scale,width,height);}
          else if(photo?.loaded)ctx.drawImage(photo,p.x-width*.5,p.y-height,width,height);
        }
      }
      ctx.globalAlpha=1;ctx.restore();
    }

    return {drawFallback, drawRearFallback, resetTile() { tileReady = false; tile = null; }};
  }

  return {create};
})();
