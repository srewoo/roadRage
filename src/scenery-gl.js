/* WebGL terrain renderer: uploads the course mesh and texture atlases, then
   draws road, scenery, crash scuffs and camera-facing flora each frame, with a
   mirrored pass for wet-road reflections. */
window.ApexSceneryGL = (() => {
  'use strict';

  function create(scene) {
    const {buildTrack, chunkSize, clamp, minD, point, rand, scuffCorners, scuffs, shedEnd, shedStart, skyLayout, smooth} = scene;
    const {alternate, asphalt, atlas, biome, floraPhoto, isBoard, isTree, makeCanvas, meadow, skyImage, soil, treeMap} = scene.textures;
    const {vertex, fragment} = window.ApexSceneryShaders;

    function startGL() {
      const canvas=makeCanvas(2,2);
      const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'high-performance'});
      if(!gl) return null;
      function compile(type,src) {
        const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
        if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
        return s;
      }
      const program=gl.createProgram();
      const derivatives=gl.getExtension('OES_standard_derivatives');
      gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));
      gl.attachShader(program,compile(gl.FRAGMENT_SHADER,(derivatives?'#extension GL_OES_standard_derivatives : enable\n#define SURFACE_DERIVATIVES\n':'')+fragment));gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const attrs=['position','uv','tint','material'].map(k=>gl.getAttribLocation(program,k));
      const unis={};
      for(const k of ['eye','camera','lens','pixelAspect','roadMap','earthMap','treeMap','atlasMap','meadowMap','biomeMap','mirrorPlane','mirrorPass','stormParams','isCoast','isLondon','skyBox','screenParams','reflectedMap','skyMap']) unis[k]=gl.getUniformLocation(program,k);
      const geometry=new Map(),fx=gl.createBuffer(),scuffBuffer=gl.createBuffer();
      function mesh(){
        let buffer=geometry.get(scene.courseId);
        if(!buffer){
          buildTrack();buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
          gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(scene.shape),gl.STATIC_DRAW);scene.shape.length=0;
          geometry.set(scene.courseId,buffer);
        }
        return buffer;
      }
      const textures=[], sources=[asphalt,soil,treeMap(),atlas(),meadow,biome()];
      const mip=gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
      const done=[];let textureCourse=scene.courseId;
      for(let i=0;i<sources.length;i++) {
        gl.activeTexture(gl.TEXTURE0+i);
        const texture=gl.createTexture();textures.push(texture);gl.bindTexture(gl.TEXTURE_2D,texture);
        const rgba=[[87,88,86,255],[135,119,92,255],[0,0,0,0],[0,0,0,0],[102,103,82,255],[0,0,0,0]][i];
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(rgba));
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.uniform1i(unis[['roadMap','earthMap','treeMap','atlasMap','meadowMap','biomeMap'][i]],i);
      }
      function updateTextures(){
        if(textureCourse!==scene.courseId){
          textureCourse=scene.courseId;done[2]=undefined;done[5]=undefined;
        }
        for(let i=0;i<sources.length;i++) {
          if(i===2) {treeMap();if(done[i]===scene.textures.treeVersion)continue;}
          else if(i===5) {biome();if(done[i]===scene.textures.biomeCount)continue;}
          else if(done[i] || (i!==3 && !sources[i].loaded)) continue;
          const im=sources[i];
          gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);
          let bitmap=im;
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
          if(i===2 || i===3 || i===5) {
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
          }else if(mip){
            gl.texParameterf(gl.TEXTURE_2D,mip.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(mip.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
          }
          gl.generateMipmap(gl.TEXTURE_2D);done[i]=i===5 ? scene.textures.biomeCount : i===2?scene.textures.treeVersion:true;
        }
      }
      const reflectedTexture=gl.createTexture(), dummyTexture=gl.createTexture(), skyTexture=gl.createTexture();
      const reflectionFbo=gl.createFramebuffer(), reflectionDepth=gl.createRenderbuffer();
      let reflectedW=0,reflectedH=0,skyLoaded=null;
      function prepareSample(unit,texture,pixel){
        gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(pixel));
      }
      prepareSample(6,reflectedTexture,[0,0,0,0]);prepareSample(6,dummyTexture,[0,0,0,0]);
      prepareSample(7,skyTexture,[115,133,146,255]);
      gl.uniform1i(unis.reflectedMap,6);gl.uniform1i(unis.skyMap,7);
      function prepareSky(sky){
        if(sky.loaded&&skyLoaded!==sky){
          gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,skyTexture);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sky);skyLoaded=sky;
        }
      }
      function reflectionTarget(width,height){
        const w=Math.max(80,Math.round(width*.36)),h=Math.max(48,Math.round(height*.36));
        gl.bindFramebuffer(gl.FRAMEBUFFER,reflectionFbo);
        if(w!==reflectedW||h!==reflectedH){
          reflectedW=w;reflectedH=h;
          gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,reflectedTexture);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
          gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,reflectedTexture,0);
          gl.bindRenderbuffer(gl.RENDERBUFFER,reflectionDepth);
          gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,reflectionDepth);
        }
        gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,dummyTexture);
        gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      }
      function bind(buffer){
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        for(let i=0;i<4;i++){
          gl.enableVertexAttribArray(attrs[i]);gl.vertexAttribPointer(attrs[i],[3,2,3,1][i],gl.FLOAT,false,36,[0,12,20,32][i]);
        }
      }
      const pool=new Float32Array(9*6*6400);
      function sprites(cam,shadow) {
        let count=0;
        // Search range once instead of traversing the whole pass every frame.
        let lo=0,hi=scene.flora.length;
        const far=cam.rear?cam.d+8:cam.d+(shadow?235:620), near=cam.rear?cam.d-300:cam.d-18;
        while(lo<hi){ const m=(lo+hi)>>1;if(scene.flora[m].d<=far)lo=m+1;else hi=m; }
        function store(p,uv,light,m){
          pool[count++]=p[0];pool[count++]=p[1];pool[count++]=p[2];
          pool[count++]=uv[0];pool[count++]=uv[1];
          pool[count++]=light;pool[count++]=light;pool[count++]=light;
          pool[count++]=m;
        }
        let rearStart=0;
        if(cam.rear){let hi=lo;while(rearStart<hi){const m=(rearStart+hi)>>1;if(scene.flora[m].d<near)rearStart=m+1;else hi=m;}}
        // Keep foliage alpha in far-to-near order in either viewing direction.
        for(let i=cam.rear?rearStart:lo-1;cam.rear?i<lo:i>=0;i+=cam.rear?1:-1){
          if(count+270>pool.length)break;
          const item=scene.flora[i]; if(item.d<near)break;
          const kind=item.kind, delta=Math.abs(item.d-cam.d), p=item.p;
          if(!scene.coastal && !scene.londonRoute && shadow && item.d>shedStart-6 && item.d<shedEnd+20)continue;
          if(shadow && !isTree(kind) && kind!==5 && kind!==7 || kind===1 && delta>95 || kind===4 && delta>190 || kind===6 && delta>165)continue;
          if(kind>=5 && kind<=7 && !alternate[kind-5].loaded)continue;
          const dx=p[0]-cam.x,dz=p[2]-cam.z;
          const forward=dx*cam.sin+dz*cam.cos, across=dx*cam.cos-dz*cam.sin;
          if(forward< -item.height || Math.abs(across)>Math.max(0,forward)*cam.cone+item.height*(shadow?1.8:.61)+3)continue;
          let A,B,C,D;
          const ht=item.height;
          const photo=floraPhoto(kind);
          const ratio=photo?.loaded ? photo.naturalWidth/photo.naturalHeight : item.ratio;
          const half=ht*ratio*.5;
          let u0=0,u1=1,v0=0,v1=1;
          if(isTree(kind)){
            const cell=kind===14?1:kind===15?2:0;
            u0=(cell%2)*.5+.0015;v0=Math.floor(cell/2)*.5+.0015;u1=u0+.497;v1=v0+.497;
          }else if(kind>0) {
            const cell=kind>=5?kind-5:kind-1;
            u0=(cell%2)*.5+.001;v0=Math.floor(cell/2)*.5+.001;u1=u0+.498;v1=v0+.498;
          }
          if(isBoard(kind)) {
            const board=kind-8;
            u0=.5+board%3/6+.001;v0=.5+Math.floor(board/3)*.25+.001;u1=u0+1/6-.002;v1=v0+.248;
          }
          if(shadow) {
            const length=ht*(kind===7?.89:1.55);
            // Project the conifer silhouette away from the low western light.
            const xoff=length*.74,zoff=-length*.64;
            const wx=half*.65,wz=half*.74;
            // Subdivide to keep the shadow on the crowned road and rolling roadside bank.
            for(let j=0;j<5;j++){
              const a=j/5,b=(j+1)/5;
              const edge=(t,side) => point(item.d+zoff*t+side*wz,item.u+xoff*t+side*wx,.082);
              const left=edge(a,-1),right=edge(a,1),leftEnd=edge(b,-1),rightEnd=edge(b,1);
              const light=.36, m=isTree(kind)?8:10;
              const Vb=v1-(v1-v0)*b,Va=v1-(v1-v0)*a;
              const Auv=[u0,Vb], Buv=[u1,Vb], Cuv=[u0,Va], Duv=[u1,Va];
              store(leftEnd,Auv,light,m);store(rightEnd,Buv,light,m);store(left,Cuv,light,m);
              store(left,Cuv,light,m);store(rightEnd,Buv,light,m);store(right,Duv,light,m);
            }
            continue;
          }else{
            const raise=isBoard(kind) ? .91 : kind===2 || kind===3 ? 1.70 : kind===4 ? .51 : 0;
            const wx=half*cam.cos,wz=-half*cam.sin;
            A=[p[0]-wx,p[1]+ht+raise,p[2]-wz];B=[p[0]+wx,p[1]+ht+raise,p[2]+wz];
            C=[A[0],p[1]+raise,A[2]];D=[B[0],p[1]+raise,B[2]];
          }
          if((isTree(kind) || (kind>=5 && kind<=7)) && rand(item.id)>.5) [u0,u1]=[u1,u0];
          const back=cam.rear&&isBoard(kind);
          const light=back?.43:item.lit, m=back?5:isTree(kind)?6:kind>=5?9:7;
          const aa=[u0,v0],bb=[u1,v0],cc=[u0,v1],dd=[u1,v1];
          store(A,aa,light,m);store(B,bb,light,m);store(C,cc,light,m);
          store(C,cc,light,m);store(B,bb,light,m);store(D,dd,light,m);
        }
        if(count){bind(fx);gl.bufferData(gl.ARRAY_BUFFER,pool.subarray(0,count),gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,count/9);}
        return count/9;
      }
      const scuffPool=new Float32Array(256*6*9);
      function drawScuffs(cam){
        let count=0;
        for(const mark of scuffs){
          if(cam.rear?(mark.b[0]<cam.d-165||mark.a[0]>cam.d+3):(mark.b[0]<cam.d-3||mark.a[0]>cam.d+165))continue;
          const fade=1-smooth(18,32,cam.time-mark.time),corners=scuffCorners(mark);
          const uv=[[0,mark.a[0]],[1,mark.a[0]],[0,mark.b[0]],[1,mark.b[0]]];
          for(const i of [0,1,2,2,1,3]){
            const p=corners[i],t=uv[i];
            scuffPool.set([p[0],p[1],p[2],t[0],t[1],mark.strength*fade,mark.wet,0,17],count);count+=9;
          }
        }
        if(count){
          bind(scuffBuffer);gl.bufferData(gl.ARRAY_BUFFER,scuffPool.subarray(0,count),gl.DYNAMIC_DRAW);
          gl.depthMask(false);gl.drawArrays(gl.TRIANGLES,0,count/9);gl.depthMask(true);
        }
      }
      canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();scene.fail();});
      function render(cam,w,h) {
        const scale=cam.rear?1:Math.min(window.devicePixelRatio||1,1.30,1680/w,980/h);
        const width=Math.max(2,Math.round(w*scale)),height=Math.max(2,Math.round(h*scale));
        // Rear optics use a small lower-left viewport in this same context. The main
        // image has already been copied to Canvas; no full-size buffers are resized
        // or duplicated for either mirror. The next normal render restores its view.
        if(cam.rear){
          if(canvas.width<width||canvas.height<height){canvas.width=Math.max(canvas.width,width);canvas.height=Math.max(canvas.height,height);}
        }else if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
        const geo=mesh();gl.uniform1f(unis.isCoast,scene.coastal?1:0);gl.uniform1f(unis.isLondon,scene.londonRoute?1:0);
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height);updateTextures();if(scene.coastal||scene.londonRoute||cam.rain)prepareSky(skyImage(cam.rain));
        gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
        gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform3f(unis.eye,cam.x,cam.y,cam.z);
        gl.uniform4f(unis.camera,cam.cos,cam.sin,cam.grade,Math.cos(cam.roll));
        gl.uniform4f(unis.lens,2*cam.f/h,1-2*cam.horizon/h,Math.sin(cam.roll),0);
        gl.uniform1f(unis.pixelAspect,h/w);
        gl.uniform3f(unis.mirrorPlane,cam.camber,cam.grade,cam.height);
        gl.uniform1f(unis.mirrorPass,0);
        gl.uniform4f(unis.stormParams,cam.rain?1:0,cam.time,cam.height,.0058+cam.fog*.005);
        const box=skyLayout(w,h,cam);
        gl.uniform4f(unis.skyBox,box.x/w,box.y/h,box.w/w,box.h/h);
        gl.uniform4f(unis.screenParams,width,height,cam.horizon/h+cam.grade*cam.f/h,-Math.tan(cam.roll)*w/h);
        const a=scene.chunks[clamp(Math.floor((cam.d-(cam.rear?310:25)-minD)/chunkSize),0,scene.chunks.length-1)];
        const b=scene.chunks[clamp(Math.ceil((cam.d+(cam.rear?12:665)-minD)/chunkSize),0,scene.chunks.length-1)];
        let reflectedSprites=0;
        if(cam.rear){gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,dummyTexture);}
        if(cam.rain&&!cam.rear){
          reflectionTarget(width,height);
          gl.uniform1f(unis.mirrorPass,1);bind(geo);
          const mid=scene.chunks[clamp(Math.ceil((cam.d+270-minD)/chunkSize),0,scene.chunks.length-1)];
          gl.drawArrays(gl.TRIANGLES,a.first,mid.first+mid.count-a.first);
          reflectedSprites=sprites(cam,false);
          gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height);
          gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,reflectedTexture);
          gl.uniform1f(unis.mirrorPass,0);
        }
        bind(geo);gl.drawArrays(gl.TRIANGLES,a.first,b.first+b.count-a.first);
        drawScuffs(cam);
        if(cam.rain&&!cam.rear){bind(fx);gl.drawArrays(gl.TRIANGLES,0,reflectedSprites);}
        else {if(!cam.rear){gl.depthMask(false);sprites(cam,true);gl.depthMask(true);}sprites(cam,false);}
        return canvas;
      }
      return {render,copyRear(ctx,w,h,cam){render(cam,w,h);ctx.drawImage(canvas,0,canvas.height-h,w,h,0,0,w,h);}};
    }

    return {startGL};
  }

  return {create};
})();
