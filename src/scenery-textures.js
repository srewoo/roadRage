/* Photographic art and the texture atlases built from it: trees, granite,
   roadside boards and the small sign atlas. Atlases rebuild only when the
   course changes or another photo finishes loading. */
window.ApexSceneryTextures = (() => {
  'use strict';

  function create(scene) {
    const {rand} = scene;

    function load(name) {
      const image = new Image(), url=window.ApexAssets?.[name] || 'assets/'+name;
      let attempts=0;
      image.onerror=()=>{
        if(url.startsWith('data:') || attempts>=2)return;
        attempts++;
        setTimeout(()=>{image.src=url+(url.includes('?')?'&':'?')+'retry='+attempts;},attempts*450);
      };
      image.onload=() => { image.loaded=true; window.dispatchEvent(new Event('apex:asset')); };
      image.src=url;
      return image;
    }
    const pine=load('sierra-pine.webp');
    // The Sierra sky is only fetched once Sierra Pass is drawn; the other
    // courses never show it. Pine stays eager: every course can fall back to it.
    let sierraSky;
    const sierra=()=>sierraSky||={panorama:load('sierra-panorama.webp'),storm:load('sierra-storm.webp')};
    const asphalt=load('terrain-asphalt.webp'), soil=load('terrain-ground.webp'), meadow=load('terrain-meadow.webp');

    let coastArt, londonArt;
    const primaryTree=()=>scene.londonRoute?londonArt.tree:scene.coastal?coastArt.cypress:pine;
    const skyImage=rain=>scene.londonRoute?londonArt.panorama:scene.coastal?(rain&&coastArt.storm.loaded?coastArt.storm:coastArt.panorama):(rain&&sierra().storm.loaded?sierra().storm:sierra().panorama);
    const alternate=[load('sierra-fir.webp'),load('sierra-brush.webp'),load('sierra-granite.webp')];
    const extraTrees=[load('coast-cypress-young.webp'),load('sierra-pine-weathered.webp')];
    const isTree=kind=>kind===0||kind===14||kind===15;
    const isBoard=kind=>kind>=8&&kind<=13;
    const floraPhoto=kind=>scene.londonRoute&&(kind===14||kind===15)?primaryTree():kind===0?primaryTree():kind===14?(extraTrees[0].loaded?extraTrees[0]:primaryTree()):kind===15?(extraTrees[1].loaded?extraTrees[1]:pine):alternate[kind-5];
    let treeAtlas,treeVersion='';
    function treeMap(){
      const images=[primaryTree(),floraPhoto(14),floraPhoto(15)];
      const version=scene.courseId+[primaryTree(),...extraTrees,alternate[2]].map(im=>Number(!!im?.loaded)).join('');
      if(!treeAtlas)treeAtlas=makeCanvas(2048,2048);
      if(version!==treeVersion){
        const c=treeAtlas.getContext('2d');c.clearRect(0,0,2048,2048);
        images.forEach((im,i)=>{if(im?.loaded)c.drawImage(im,(i%2)*1024+3,Math.floor(i/2)*1024+3,1018,1018)});
        c.drawImage(stoneMap(),1027,1027,1018,1018);
        treeVersion=version;
      }
      return treeAtlas;
    }
    let graniteTile,graniteReady=false;
    function stoneMap(){
      if(graniteTile&&(graniteReady||!alternate[2].loaded))return graniteTile;
      graniteTile=makeCanvas(512,512);const c=graniteTile.getContext('2d'),im=alternate[2];
      c.fillStyle='#8b8b80';c.fillRect(0,0,512,512);
      if(im.loaded){
        for(let j=0;j<2;j++)for(let i=0;i<2;i++){
          c.save();c.translate(i?512:0,j?512:0);c.scale(i?-1:1,j?-1:1);
          c.drawImage(im,im.naturalWidth*.30,im.naturalHeight*.22,im.naturalWidth*.27,im.naturalHeight*.57,0,0,256,256);c.restore();
        }
        graniteReady=true;
      }
      return graniteTile;
    }
    let biomeAtlas, biomeCount=-1;
    function biome() {
      const loaded=alternate.reduce((n,a)=>n+Number(!!a.loaded),0)+(scene.coastal&&coastArt.panorama.loaded?10:0);
      if(!biomeAtlas)biomeAtlas=makeCanvas(2048,2048);
      if(loaded!==biomeCount){
        const c=biomeAtlas.getContext('2d');c.clearRect(0,0,2048,2048);
        alternate.forEach((im,i)=>{if(im.loaded)c.drawImage(im,i%2*1024+3,Math.floor(i/2)*1024+3,1018,1018);});
        if(scene.coastal&&coastArt.panorama.loaded){
          // The ocean uses genuine photographed surface detail. Four mirrored
          // quadrants meet seamlessly when sampled in world-space, with animated chop.
          const im=coastArt.panorama, iw=im.naturalWidth,ih=im.naturalHeight;
          for(let j=0;j<2;j++)for(let i=0;i<2;i++){
            c.save();c.translate(i===0?0:1024,j===0?0:1024);c.scale(i?-1:1,j?-1:1);
            c.drawImage(im,iw*.147,ih*.814,iw*.228,ih*.157,0,0,512,512);c.restore();
          }
        }
        // Roadside timing boards share the free quarter of the vegetation atlas.
        ['START','S1','S2','FINISH','SHED','PORTAL'].forEach((label,i)=>{
          c.save();c.translate(1024+(i%3)*1024/3,1024+Math.floor(i/3)*512);c.scale(2/3,1);
          const x=0,y=0;
          if(scene.londonRoute&&i>=4){
            c.fillStyle='#c2c6bb';c.fillRect(8,30,496,450);
            c.fillStyle='#174c3d';c.fillRect(14,36,484,438);
            c.strokeStyle='#e0e6d9';c.lineWidth=4;c.strokeRect(24,46,464,418);
            c.fillStyle='#f0f0df';c.textAlign='left';c.font='52px Arial';
            c.fillText(i===4?'London':'Putney',48,132);
            c.font='42px Arial';c.fillText(i===4?'Wandsworth':'Roehampton',48,197);
            c.fillStyle='#f1d66a';c.font='bold 68px Arial';c.fillText(i===4?'A3':'A306',48,286);
            c.strokeStyle='#eceddf';c.lineWidth=15;c.lineCap='square';c.beginPath();
            c.moveTo(390,395);c.lineTo(390,296);c.lineTo(i===4?390:328,258);c.stroke();
            c.fillStyle='#eceddf';c.beginPath();
            if(i===4){c.moveTo(365,278);c.lineTo(390,239);c.lineTo(415,278);}
            else {c.moveTo(323,288);c.lineTo(312,242);c.lineTo(361,253);}
            c.fill();c.font='30px Arial';c.textAlign='left';c.fillText(i===4?'NORTHBOUND':'LOCAL EXIT',48,403);
            c.restore();return;
          }
          if(i===4){
            c.fillStyle='#39382f';c.fillRect(16,46,480,420);c.fillStyle='#dec375';c.fillRect(21,51,470,410);
            c.strokeStyle='#434331';c.lineWidth=5;c.strokeRect(32,62,448,388);
            c.fillStyle='#343a32';c.textAlign='center';c.font='bold 57px sans-serif';c.fillText(scene.coastal?'MERIDIAN':'SNOW SHED',256,171);
            c.font='bold 47px sans-serif';c.fillText(scene.coastal?'INLET BRIDGE':'400 FT',256,264);c.fillRect(70,302,372,4);
            c.font='bold 44px sans-serif';c.fillText(scene.coastal?'600 FEET':'LIGHTS ON',256,385);c.restore();return;
          }
          if(i===5) {
            c.fillStyle='#323e3b';c.fillRect(2,10,508,492);c.fillStyle='#9fa79b';c.fillRect(7,17,498,478);
            c.fillStyle='#254341';c.fillRect(12,25,488,462);c.fillStyle='#ede9d7';c.textAlign='center';
            c.font='bold 53px sans-serif';c.fillText(scene.coastal?'CAPE MERIDIAN':'SIERRA PASS',256,189);c.fillRect(47,236,418,8);
            c.font='bold 56px sans-serif';c.fillText(scene.coastal?'LIGHT STATION':'SNOW SHED 02',256,350);c.restore();return;
          }
          c.fillStyle='#363e40';c.fillRect(x+54,y+16,404,478);
          c.fillStyle='#d3d4ca';c.fillRect(x+60,y+22,392,466);
          c.fillStyle='#a34f37';c.fillRect(x+64,y+26,384,68);
          c.textAlign='center';c.font='bold 31px sans-serif';c.fillStyle='#f0eee1';c.fillText(scene.londonRoute?'A3 LONDON':scene.coastal?'CAPE MERIDIAN':'SIERRA PASS',x+256,y+70);
          c.fillStyle='#303939';c.font='bold '+(label.length>3 ? 84 : 140)+'px sans-serif';c.fillText(label,x+256,y+299);
          c.fillRect(x+102,y+351,308,3);c.font='bold 24px sans-serif';c.fillText('TIMING CONTROL',x+256,y+403);c.restore();
        });
        biomeCount=loaded;
      }
      return biomeAtlas;
    }
    function makeCanvas(w,h) {
      const canvas=document.createElement('canvas'); canvas.width=w; canvas.height=h; return canvas;
    }
    // Generate four little roadside objects on one atlas: textured grass, sign faces, timing gate.
    function makeAtlas() {
      const a=makeCanvas(512,512), c=a.getContext('2d');
      for(let i=0;i<380;i++) {
        const x=15+rand(i+34)*221, y=239+rand(i+55)*8;
        const ht=(9+rand(i+67)*129)*(1-Math.abs(x-126)/180);
        const bent=(rand(i+94)-.5)*ht*.95;
        const color = [[107,98,61],[126,116,72],[156,139,83],[170,151,95],[97,95,62],[190,165,112]][i%6];
        c.strokeStyle='rgb('+color.join(',')+')';c.lineWidth=.7+rand(i+75)*1.9;
        c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+bent*.2,y-ht*.55,x+bent,y-ht);c.stroke();
        if(i%6===0){ c.strokeStyle='#b6a173';c.lineWidth=2;c.beginPath();c.moveTo(x+bent,y-ht);c.lineTo(x+bent-2,y-ht+ht*.14);c.stroke(); }
      }
      c.save();c.translate(384,124);c.rotate(Math.PI/4);c.fillStyle='#37372d';c.fillRect(-77,-77,154,154);
      c.fillStyle='#e9b957';c.fillRect(-74,-74,148,148);c.strokeStyle='#35362c';c.lineWidth=3;c.strokeRect(-68,-68,136,136);c.restore();
      c.strokeStyle='#2c302d';c.lineWidth=14;c.beginPath();c.moveTo(375,168);c.lineTo(375,148);c.bezierCurveTo(375,136,397,130,397,117);c.bezierCurveTo(397,107,379,100,379,91);c.stroke();
      c.fillStyle='#2c302d';c.beginPath();c.moveTo(365,98);c.lineTo(379,74);c.lineTo(393,98);c.fill();
      c.fillStyle='#d0cec1'; c.fillRect(41,283,174,220); c.strokeStyle='#434743';c.lineWidth=3;c.strokeRect(48,290,160,206);
      c.fillStyle='#353936';c.textAlign='center';c.font='bold 29px Arial';c.fillText('SPEED',128,331);c.fillText('LIMIT',128,365);c.font='bold 82px Arial';c.fillText('45',128,459);
      c.fillStyle='#e4dfc8';c.fillRect(350,282,66,197);c.fillStyle='#2e3332';c.fillRect(350,294,66,59);c.fillStyle='#e2ac50';c.fillRect(361,310,44,17);
      return a;
    }
    let atlas;
    // Course art is fetched the first time its course is selected.
    function requestArt() {
      if(scene.coastal&&!coastArt)coastArt={panorama:load('coast-panorama.webp'),storm:load('coast-storm.webp'),cypress:load('coast-cypress.webp')};
      if(scene.londonRoute&&!londonArt)londonArt={panorama:load('london-panorama.webp'),tree:load('london-tree.webp')};
    }

    return {asphalt, soil, meadow, pine, alternate, primaryTree, skyImage, isTree, isBoard, floraPhoto, treeMap, stoneMap, biome,
      makeCanvas, requestArt, atlas: () => atlas ||= makeAtlas(), resetBiome() { biomeCount = -1; },
      get treeVersion() { return treeVersion; }, get biomeCount() { return biomeCount; }, get coastArt() { return coastArt; }};
  }

  return {create};
})();
