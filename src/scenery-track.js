/* Builds the static world mesh for the selected course: road, verges, rails,
   the snow shed, timing boards and roadside flora, in 64 m chunks. */
window.ApexSceneryTrack = (() => {
  'use strict';

  function create(scene) {
    const {camber, chunkSize, clamp, coast, course, ecology, elevation, grade, ground, hasRail, london, maxD, minD,
      point, railOffset, rand, roadHalf, rockCut, shedEnd, shedStart, smooth, step} = scene;

    const amber=[.82,.63,.29], pale=[.85,.83,.73];
    function vtx(p,uv,col,m) {scene.shape.push(...p,...uv,...col,m);}
    function quad(a,b,c,d,uv,co,m) {
      vtx(a,uv[0],co,m);vtx(b,uv[1],co,m);vtx(c,uv[2],co,m);
      vtx(c,uv[2],co,m);vtx(b,uv[1],co,m);vtx(d,uv[3],co,m);
    }
    function strip(d,z,l,r,c,m,up=0) {
      const uv=[[l,d],[r,d],[l,z],[r,z]];
      quad(point(d,l,up),point(d,r,up),point(z,l,up),point(z,r,up),uv,c,m);
    }
    function wall(d,z,u1,h1,u2,h2,col,m=3) {
      quad(point(d,u1,h1),point(z,u1,h1),point(d,u2,h2),point(z,u2,h2),[[d,h1],[z,h1],[d,h2],[z,h2]],col,m);
    }
    function post(d,u,height,width,col) {
      const t=width*.56;
      const A=point(d-t,u-t), B=point(d-t,u+t), C=point(d+t,u-t), D=point(d+t,u+t);
      const lift=p=>[p[0],p[1]+height,p[2]];
      const uv=[[0,0],[1,0],[0,1],[1,1]];
      quad(A,B,lift(A),lift(B),uv,col,3);quad(B,D,lift(B),lift(D),uv,col.map(v=>v*.73),3);
      quad(C,A,lift(C),lift(A),uv,col.map(v=>v*1.12),3);
      quad(lift(A),lift(B),lift(C),lift(D),uv,col.map(v=>v*1.14),3);
    }
    function rail(d,z,side) {
      if(!hasRail(d,side)) return;
      const u=side*railOffset;
      post(d+.55,u+.11*side,.71,.185,[.42,.39,.33]);
      // Folded W-beam section; the alternating bands catch the low sun.
      const ridges=[[.77,0],[.748,-.055],[.704,-.095],[.657,0],[.608,-.012],[.556,-.087],[.51,0]];
      const tones=[[.75,.74,.67],[.67,.68,.65],[.38,.41,.41],[.48,.50,.50],[.69,.68,.62],[.43,.45,.45]];
      for(let j=0;j<ridges.length-1;j++){
        wall(d,z,u+side*ridges[j][1],ridges[j][0],u+side*ridges[j+1][1],ridges[j+1][0],tones[j]);
      }
      if(Math.round(d/4)%4===0) wall(d+.31,d+.53,u-side*.1,.728,u-side*.1,.65,[.83,.70,.41],5);
    }
    function shedSection(d,z) {
      const roof=u=>5.75-(u+6.5)*.054;
      const base=(m,u,ht)=>{
        const P=point(m,u);
        P[1]=elevation(m)+camber(m)*clamp(u,-roadHalf,roadHalf)+ht;
        return P;
      };
      function face(A,B,C,D,uv,color,material=11) {
        quad(A,B,C,D,uv,color,material);
        const station=(A[2]+B[2]+C[2]+D[2])*.25;
        scene.shedFaces.push({d:station,vertices:[A,B,D,C],color,material});
      }
      // The bay follows the road grade. The sloping cap directs snow and runoff
      // towards the downhill slope; the left retaining wall disappears into the cut.
      function horizontal(m,n,left,right,height,color,material=11) {
        face(base(m,left,height(left)),base(m,right,height(right)),base(n,left,height(left)),base(n,right,height(right)),
          [[m,left],[m,right],[n,left],[n,right]],color,material);
      }
      function side(m,n,u,bot,top,color,material=11) {
        const lo=bot(u),hi=top(u);
        face(base(m,u,lo),base(n,u,lo),base(m,u,hi),base(n,u,hi),
          [[m,lo],[n,lo],[m,hi],[n,hi]],color,material);
      }
      function cross(m,left,right,bot,top,color,material=11) {
        face(base(m,left,bot(left)),base(m,right,bot(right)),base(m,left,top(left)),base(m,right,top(right)),
          [[left,bot(left)],[right,bot(right)],[left,top(left)],[right,top(right)]],color,material);
      }
      const fixed=val=>()=>val;
      const upper=u=>roof(u)+.65, beam=u=>roof(u)-.37, low=fixed(-.25);
      const concrete=[.55,.55,.515], cool=[.39,.412,.412], edge=[.63,.64,.605];
      horizontal(d,z,-7.65,7.33,upper,[.58,.59,.55]);horizontal(d,z,-6.82,7.33,roof,cool);
      side(d,z,7.33,roof,upper,edge);side(d,z,-7.65,roof,upper,concrete);
      side(d,z,-6.31,low,roof,[.48,.505,.494]);side(d,z,-6.88,low,roof,concrete);
      // Concrete edge girder and its drip course stay visible through every bay.
      side(d,z,6.54,beam,roof,concrete);side(d,z,6.05,beam,roof,[.38,.40,.39]);
      horizontal(d,z,6.05,6.54,beam,cool);side(d,z,7.36,u=>upper(u)-.10,upper,[.40,.43,.43]);
      const first=d===shedStart,last=z===shedEnd;
      if(first||last) {
        const m=first?d:z;
        cross(m,-7.65,7.33,roof,upper,[.65,.65,.60]);
        cross(m,-6.88,-6.31,low,roof,edge);
        if(first){
          const left=-2.65,right=2.65;
          face(base(m-.045,left,upper(left)-.052),base(m-.045,right,upper(right)-.052),
            base(m-.045,left,roof(left)+.065),base(m-.045,right,roof(right)+.065),
            [[.835,.754],[.997,.754],[.835,.996],[.997,.996]],[1,1,1],9);
        }
      }
      const index=Math.round((d-shedStart)/step);
      if(index%2===0||last){
        const m=last?z-.69:d, n=m+.69;
        const column=[.50,.52,.50];
        side(m,n,5.98,low,beam,cool);side(m,n,6.62,low,beam,edge);
        cross(m,5.98,6.62,low,beam,column);cross(n,5.98,6.62,low,beam,edge);
        horizontal(m,n,-6.32,6.64,beam,[.36,.385,.39]);
        cross(m,-6.32,6.64,beam,roof,[.445,.46,.45]);cross(n,-6.32,6.64,beam,roof,[.49,.51,.49]);
        // Scuffed retroreflective delineators on the leading face of each pier.
        for(const h of [.83,1.06]){
          cross(m-.023,6.08,6.52,fixed(h),fixed(h+.115),[.73,.59,.26],5);
        }
      }
      if(index%4===1){
        const m=d+1.12,n=m+1.45;
        side(m,n,-6.282,fixed(3.51),fixed(3.78),[.22,.235,.225]);
        side(m+.055,n-.055,-6.253,fixed(3.565),fixed(3.735),[.96,.817,.606],12);
      }
    }
    function addFlora(d,u,height,kind,id) {
      if(!scene.coastal && !scene.londonRoute && d> shedStart-4 && d<shedEnd+4 && Math.abs(u)<10.7 && kind<8)return;
      if(!scene.coastal&&!scene.londonRoute&&d>2459&&d<2478&&u>19.5&&u<29.5)return;
      if(scene.coastal&&kind===0){
        height=Math.min(height*(.69+.12*rand(id+81)),Math.abs(u)<17?5.6:7.8);
        if(rand(id+308)<.66)kind=14;
      }else if(!scene.coastal&&!scene.londonRoute&&(kind===0||kind===5)&&rand(id+318)<.17+.61*Math.max(ecology(d).granite,ecology(d).ridge))kind=15;
      const p=point(d,u), ratio=kind===0 ? .43 : kind===1 ? 1.48 : 1;
      scene.flora.push({d,u,p,height,ratio,kind,id,lit:.76+rand(id+72)*.28});
    }
    function landmarkFace(a,b,c,e,uv,color,material,options){
      quad(a,b,c,e,uv,color,material);
      const d=options?.groupD??(a[2]+b[2]+c[2]+e[2])*.25;
      const seaStack=scene.coastal&&material===15&&(a[0]+b[0]+c[0]+e[0])*.25<course(d)-18;
      const underDeck=scene.coastal&&d>coast.bridgeStart-8&&d<coast.bridgeEnd+8&&Math.max(a[1],b[1],c[1],e[1])<elevation(d)-.045;
      scene.shedFaces.push({d,vertices:[a,b,e,c],color,material,offshore:seaStack||underDeck});
    }
    function buildTrack() {
      if(scene.chunks.length) return;
      const end=scene.londonRoute?6528:scene.coastal?5504:maxD, helpers={point,quad,strip,face:landmarkFace,wall,post,flora:addFlora,elevation,grade,ground,roadHalf,rand,smooth};
      for(let start=minD;start<end;start+=chunkSize){
        const first=scene.shape.length/9;
        for(let d=start;d<start+chunkSize;d+=step) {
          const z=d+step;
          if(scene.londonRoute)london.section(d,z,helpers);
          else if(scene.coastal){
            coast.section(d,z,helpers);
            if(d===1864||d===4500){
              post(d,6.57,2.04,.102,[.48,.49,.44]);
              addFlora(d-.13,6.57,1.26,d===1864?12:13,d);
            }
          }
          else if(d>=shedStart && d<shedEnd)shedSection(d,z);
          if(!scene.coastal&&!scene.londonRoute&&d===shedStart-120){post(d,6.42,2.09,.11,[.50,.49,.43]);addFlora(d-.15,6.42,1.28,12,991);}
          strip(d,z,-roadHalf,0,[1,1,1],0);strip(d,z,0,roadHalf,[1,1,1],0);
          for(const side of [-1,1]) {
            if(scene.londonRoute){
              strip(d,z,side*4.42,side*4.535,[.87,.88,.82],2,.009);rail(d,z,side);continue;
            }
            if(scene.coastal){
              strip(d,z,side*4.42,side*4.535,pale,2,.009);
              if(!coast.bridge(d))rail(d,z,side);
              continue;
            }
            const offsets=[4.65,5.35,6.6,8.7,12,18,28,43,72,132,268,540];
            for(let j=0;j<offsets.length-1;j++) strip(d,z,offsets[j]*side,offsets[j+1]*side,[1,1,1],1);
            strip(d,z,side*4.42,side*4.535,pale,2,.006);
            rail(d,z,side);
            const n=d/step*13+side*71;
            const zone=ecology(d),cut=Math.max(rockCut(d,side),zone.granite*.85);
            const density=clamp((.78+.17*Math.cos(d/140+side*.6)-cut*.42)*(.19+.81*zone.forest),.055,.95);
            const species=(id,far) => rand(id*.32+16)<.34+.33*Math.sin(d/197+side*.9)+(far?.12:0) ? 5 : 0;
            if(rand(n+2)<density*.83) addFlora(d+rand(n+13)*4,side*(10.8+rand(n+15)*21),5.8+rand(n+3)*8.8,species(n,false),n);
            if(rand(n+17)<density+.11) addFlora(d+rand(n+11)*4,side*(25+rand(n+19)*50),8+rand(n+3)*10,species(n+236,true),n+236);
            if(rand(n+31)<density*.85) addFlora(d+rand(n+43)*9,side*(15+rand(n+11)*30),3+rand(n+5)*8,species(n+871,false),n+871);
            if(rand(n+16)<density+.05) addFlora(d+rand(n+4)*4,side*(62+rand(n+11)*79),8+rand(n+5)*12,species(n+431,true),n+431);
            const k=n+127;
            if(rand(k+51)>.35) addFlora(d+rand(k+3)*4,side*(5.9+rand(k+41)**1.4*10),.16+rand(k+76)*.36,1,k);
            if(rand(n+9)<.39+zone.ridge*.23) addFlora(d+rand(n+2)*3,side*(6.4+rand(n+41)**1.2*19),.28+rand(n+26)*.59,6,n+51);
            if(rand(n+52)<.06+cut*.31) addFlora(d+rand(n+13)*3,side*(8.0+rand(n+62)*20),.56+rand(n+27)**2*(1.10+cut*2.7),7,n);
            if((d+128)%36===0 && !(d>=shedStart && d<shedEnd)) {
              const u=side*5.77;
              post(d,u,.79,.075,[.77,.76,.66]);
              addFlora(d,u,.56,4,n);
            }
          }
          window.ApexEnvironment?.section?.(d,z,helpers,{coastal:scene.coastal,courseId:scene.courseId});
          if(scene.londonRoute){if(d%12===0)strip(d,d+3,-.065,.065,[.88,.89,.83],2,.009);}
          else {strip(d,z,-.129,-.024,amber,2,.007);strip(d,z,.024,.129,amber,2,.007);}
          if(!scene.londonRoute&&(d+128)%184===96 && (scene.coastal?!coast.bridge(d):!(d>=shedStart && d<shedEnd))) {
            const u=(Math.floor((d+128)/184)%3===1 ? -1 : 1)*6.64;
            post(d,u,2.43,.091,[.54,.54,.48]);
            addFlora(d-.14,u,.95,Math.floor((d+128)/184)%3===1?3:2,d);
          }
          const length=scene.londonRoute?6000:scene.coastal?4800:4000, second=scene.londonRoute?2000:scene.coastal?1600:1332,third=scene.londonRoute?4000:scene.coastal?3200:2664;
          if(d===0 || d===second || d===third || d===length) {
            const station=d===0?0:d===second?1:d===third?2:3;
            const line=station===0?3:station*length/3;
            const board=station===0?22:line-6;
            post(board,5.92,1.93,.10,[.52,.51,.46]);
            addFlora(board-.17,5.92,1.02,8+station,station+1011);
            for(const side of [-1,1]) {
              post(line,side*5.18,.96,.068,[.36,.36,.32]);
              wall(line-.13,line+.13,side*5.18,.99,side*5.18,.81,[.27,.29,.27],5);
            }
            strip(line,line+.12,-roadHalf,0,[.65,.64,.56],2,.009);
            strip(line,line+.12,0,roadHalf,[.65,.64,.56],2,.009);
          }
        }
        scene.chunks.push({start,first,count:scene.shape.length/9-first});
      }
      // Frame the start from the forest edge, with a clear sightline into the valley.
      if(!scene.coastal&&!scene.londonRoute){addFlora(22,-12.6,13.5,0,84);addFlora(33,18.1,14.6,0,92);}
      scene.flora.sort((a,b)=>a.d-b.d);
    }

    return {buildTrack};
  }

  return {create};
})();
