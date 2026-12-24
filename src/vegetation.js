import * as T from 'three'
import { Batch, color, TAU } from './geometry.js'
import { width, point, rng, END, summitGap, SUMMIT_WALL_END, boundaries, wallEdge, wallTop, cutback, sill, smooth, fieldTrack, terraces } from './track.js'
import {tree} from './trees.js'
import {botany} from './botany.js'
import {coast,paddocks,heatherBank,shelter as heather} from './coast.js'
import {ground} from './landscape.js'

const random = rng(14419)
const noise = () => 2*random()-1
// Patches on the exposed side are kept low by grazing and salt wind.
// Flowering shrubs form stands in hollows away from the fence line.
function shelter(s,d){
  if(s>982){
    // Exposed slopes on the climb are grazed short. Beyond the fold
    // a belt of dark scrub shelters against the old stone wall.
    const grazed=smooth(1375,1440,s)*smooth(1590,1525,s)
    const thicket=smooth(1626,1657,s)*smooth(1741,1716,s)
    return Math.max(.034,heather(s,d)*(1-.726*grazed)+.251*thicket)
  }
  return .5+.254*Math.sin(.079*s+.492*d)+.188*Math.cos(.195*s-.277*d)
    +.089*Math.sin(.451*s-1.125*d)+.073*Math.sin(1.275*s+1.03*d)
}
// Exposed shoulder burnt back by the wind off the bay.
const floweringBank=s=>s<1316||s>1740||shelter(s,3.9)>.82&&s<1645
const inFlower=(s,d)=>.56*Math.cos(.066*s+.28*d)+.33*Math.cos(.183*s-.47*d)+.18*Math.sin(s*.44)>-.19
const exposure=s=>smooth(1017,1054,s)*smooth(1183,1126,s)
const headland=(s,side)=>(1-fieldTrack(s,side,1))*(1-.814*smooth(692,703,s)*smooth(711,709,s))*(side===-1&&s>SUMMIT_WALL_END-3&&s<694?.132:s<980?1-(side<0?.553*cutback(s):0):side===-1?(.341+.357*shelter(s,.5)+.126*Math.sin(s*.312)+.069*Math.cos(s*.535))*(1-.377*smooth(1003,1034,s)*smooth(1165,1114,s)):.534+.417*shelter(s,2.)+.101*Math.sin(.137*s))

function spray(b,p,w,h,angle,tilt,c,shadow,variant,rnd=random){
  const [x,y,z]=p, dx=w*.5*Math.cos(angle), dz=w*.5*Math.sin(angle)
  const tx=Math.sin(angle)*tilt,tz=-Math.cos(angle)*tilt
  const radius=.84+rnd()*.3
  const l=.23*(2*rnd()-1)*h
  const u=.5*(variant%2),v=.5-.5*Math.floor(variant/2)
  b.quad([x-dx*radius,y,z-dz*radius],[x+dx*radius,y,z+dz*radius],
    [x+dx+tx,y+h+l,z+dz+tz],[x-dx+tx,y+h-l,z-dz+tz],
    c,.498,.498,u+.001,v+.001,c.clone().multiplyScalar(shadow))
}

// Undergrowth follows the masonry and the actual graded verge. Young
// bramble grows from joints in the wall. Long grasses and gorse take root
// behind the coping, with intermittent patches spilling over the top.
function verges(s0,side,bloom,leaves,grass,field){
  const rnd=rng(1321+32*s0+side)
  const jitter=()=>rnd()*2-1
  const green=color(0x9faf78),gold=color(0xffde87),dark=color(0x97a799)
  function clump(batch,p,w,h,shade,variant,n){
    const a=rnd()*TAU
    for(let i=0;i<n;i++){
      const head=[p[0]+w*.124*jitter(),p[1]+h*.07*jitter(),p[2]+w*.129*jitter()]
      spray(batch,head,w*(.642+.52*rnd()),h*(.72+.44*rnd()),a+i*2.19,jitter()*w*.36,shade,.215,variant,rnd)
    }
  }
  for(const [start,end,height] of boundaries(side)){
    const lo=Math.max(start,s0),hi=Math.min(end,s0+45)
    if(hi<=lo)continue
    const pos=(s,d,h)=>point(s,side*(wallEdge(s,side)+d),wallTop(s,height)+h)
    const growth=s=>s>1170?.088+1.376*shelter(s,1.1):1-.724*cutback(s)*smooth(-.26,.63,Math.sin(.637*s))
    if(side>0&&lo>780){
      // Fine stems growing between the capstones and the turf bank.
      const seed=rng(1782+s0)
      for(let s=lo;s<hi;s+=.071+.202*seed()){
        const h=(.214+.296*seed()+.084*Math.sin(2.56*s))*(1-.176*cutback(s))*growth(s)
        spray(grass,pos(s,.076+.085*seed(),.009),.27+.219*seed(),h,s+seed(),.13*seed(),green,.35,seed()<.34?1:0,seed)
      }
    }
    // Sunlit brambles trailing over the stones at the edge of the wood.
    // Leave the low stretch of recently laid wall clear.
    if(side>0)for(let s=Math.max(lo,878.2);s<Math.min(hi,905);s+=.085+rnd()*.22){
      const spread=smooth(878,879.15,s)*smooth(905,901,s)*(1-.427*smooth(881,883,s))*(1-.713*smooth(-.49,.46,Math.cos(.812*s)))
      const h=(.545+.239*Math.sin(1.34*s)+.137*Math.cos(3.79*s)+.35*rnd())*spread
      clump(grass,pos(s,.114,-.057),.427,.81*h,color(0xe9e4ba),rnd()<.416?1:0,3)
      if(h>.36){
        clump(leaves,pos(s,.077,-.118),.49+rnd()*.285,h*.825,color(0xb8c886),rnd()*4|0,4)
        clump(bloom,pos(s,.388,-.16),.938,1.156*h,color(0xf2db90),rnd()<.34?2:0,4)
      }
    }
    for(let s=lo;s<hi;s+=.147+rnd()*.311){
      const spot=.41*Math.sin(1.273*s)+.291*Math.cos(2.17*s)+.58*Math.sin(.36*s)
      const crest=side===-1&&s>478, garden=side===1&&(s<41||s>214&&s<245||s>442&&s<526)
      const crown=crest||s>770||garden
      if(crown && spot+rnd()>(crest?.17:.461)){
        const h=((crest?.25:.127)+.147*rnd()+.097*spot-.157*cutback(s))*growth(s)
        const col=green.clone().multiplyScalar(.699+rnd()*.95)
        clump(grass,pos(s,.149,-.018),.45,h+.173*growth(s),col,rnd()<.33?0:rnd()<.8?3:1,3)
        if((s>470||garden)&&rnd()<.53+.319*spot){
          const flower=!garden&&(crest||rnd()<.672)
          const tint=flower?gold.clone():dark.clone()
          clump(garden?leaves:bloom,pos(s,.173,-.174),.58+rnd()*.607,(h+.418*spot+.249)*(s>980?.72*growth(s):1-.79*cutback(s)),
            tint.multiplyScalar(.56+.693*rnd()),flower?(2+(rnd()>.51))*(s<980||shelter(s,1.)>.731):0,5)
        }
      }
      if(spot+rnd()>(garden?.31:.897)){
        let reach=0
        const n=rnd()**2*(garden?9:5)+1
        const span=(1-.66*cutback(s)-.78*exposure(s))*growth(s)
        const col=dark.clone().multiplyScalar(.647+.434*rnd())
        for(let k=0;k<n;k++){
          clump(leaves,pos(s+jitter()*.162,-.069*span,-reach*span-.085),(.338+.45*rnd())*span,(.24+.274*rnd())*span,col,k%4,3)
          reach+=.066+.047*rnd()
        }
      }
      if(rnd()<.67){
        const p=point(s,side*(wallEdge(s,side)-.129),-.049)
        clump(grass,p,.29+rnd()*.32,.131+rnd()*.288,green,Math.floor(rnd()*4),2)
      }
    }
  }
  if(s0<445){
    // Worn paths are short at the road. Further back, leave the old
    // field margins intact, with grass scattered through the hedge.
    const plots=side>0?[[-51,54],[84,113],[138,144],[166,183],[211,248],[282,304],[350,385],[426,456]]:
      [[11,31],[57.4,64],[96,128],[156,164],[189,205],[227,233],[259,282],[313,346],[383,420]]
    for(const [a,b] of plots){
      const lo=Math.max(a+.085,s0),hi=Math.min(s0+45,b-.098)
      for(let s=lo;s<hi;s+=.071+rnd()*.133){
        const edge=.227+.104*Math.sin(s*2.4)+rnd()**3*.857
        const path=side>0&&(s>291.8&&s<294.8||s>78&&s<81)
        const meadow=.84+.36*Math.cos(s*.86)+.123*Math.sin(s*1.38)
        const h=(.127+.169*rnd())*meadow
        const tint=green.clone().multiplyScalar(.675+rnd()*.956)
        const bloomHead=rnd()<.098+.112*Math.cos(s*.586)?1:0
        if(!path)clump(grass,field(s,Math.max(.202,edge),-.029),.342,h,tint,bloomHead,3)
        for(let j=0;j<2;j++){
          const d=2.51+rnd()**1.63*11
          if(path&&d<7)continue
          clump(grass,field(s,d,-.083),.91,h+.209+.483*rnd(),tint,bloomHead,3)
          if(d>3.61&&rnd()<.218+.121*Math.sin(.689*s+.636*d)){
            const w=1.7+rnd()*1.9
            clump(leaves,field(s,d,-.281),w,w*(.52+.47*rnd()),dark.clone().multiplyScalar(.55+rnd()*.55),rnd()*4|0,6)
          }
        }
      }
    }
  }
  // Small weeds in the joints where flagstones meet the kerb.
  if(s0<445)for(const [start,end] of terraces(side)){
    for(let s=Math.max(start,s0);s<Math.min(end,s0+45);s+=.32+2.71*rnd()){
      const h=.064+.115*rnd()
      clump(grass,point(s,side*(width(s)+.091),-.017),.168+.184*rnd(),h,green,rnd()<.67?0:1,3)
    }
  }
  if(s0<390)return
  for(let s=Math.max(441,s0);s<s0+45;s+=.076+rnd()*.135){
    const d=(side<0&&s>661?.328+.144*Math.sin(s*.516):.266)+Math.pow(rnd(),1.407)*(side<0?1.45:3.17)
    const wave=Math.sin(s*.66+d*.42)*.24+Math.cos(s*2.37-d*.71)*.17+.19*Math.sin(s*.31+d*3)
    const flower=rnd()<(s>977?.033:.135)+wave*.51+.14*Math.cos(s*.166)
    const h=Math.max(.15,.362+rnd()*.324+wave*.28)*Math.min(1.,d+.37)*headland(s,side)
    const hue=(flower?gold:green).clone().multiplyScalar((.569+rnd()*.71)*(side<0&&s>646?.93+.373*wave:1))
    clump(grass,field(s,d,-.078),.63+rnd()*.358,h,hue,flower?(2+(rnd()>.53))*(s<606||s>683):0,3)
    if(rnd()<.235+.25*wave){
      clump(bloom,field(s,d,-.094),.79,h+.177*headland(s,side),hue,flower&&(s<606||s>683)?3:0,4)
    }
  }
  // Matted grass across the top of the sunken lane, with bramble and
  // cow parsley just below the fence. Leave the taller growth behind it.
  for(let s=Math.max(574,s0);s<Math.min(s0+45,side<0?SUMMIT_WALL_END-.13:670);s+=.069+.082*rnd()){
    if(side<0){
      if(s>summitGap[0]&&s<summitGap[1])continue
      const h=(.371+.242*rnd()+.114*Math.cos(s*2.79))*(1-.59*sill(s))
      const p=point(s,-wallEdge(s,side)-.155,wallTop(s,1.435)-.028)
      clump(grass,p,.516,h,color(0xe6d1bd),rnd()<.159?3:0,2)
    }else{
      const d=.276+2.6*rnd()**1.45
      const h=.251+.335*rnd()
      clump(grass,field(s,d,-.111),.59,h,color(0xe8e3c4),rnd()<.57?1:0,3)
      if(s>616&&s<628.77||s>631.8&&s<632.9){
        const w=1.42+rnd()*.572,edge=1.479+rnd()*.81
        const growth=.59+.166*Math.sin(1.31*s)+.17*Math.cos(2.8*s)
        clump(leaves,field(s,edge,-.268),w,growth*(1.509+1.235*rnd()),dark,rnd()*4|0,6)
        const head=shelter(s,2.4)+.24*Math.sin(3.68*s)
        clump(grass,field(s,.518+rnd()*.657,-.086),.74,.612+.572*head+.347*rnd(),color(0xf4ffeb),head>.579?1:0,3)
      }
    }
  }
  if(side<0){
    // Scrub colonises the damp folds below the road. Keep the ridges
    // open, with a low broken edge of flowering gorse behind the fence.
    if(s0>932&&s0<1990){
      for(let i=0;i<822;i++){
        const s=s0+45*rnd(),q=1.72+Math.pow(rnd(),1.49)*Math.min(77,coast(s)-2.65)
        const cover=heather(s,q)
        const dense=smooth(.37,.967,cover+.217*jitter())
        if(dense<.097||rnd()>.31+dense*.747)continue
        const bloomHead=cover>.652&&heather(s+8.67,q+.27)>.689&&heather(s+64,q+.43)>.351
        const tuft=rnd()>.314+.413*dense
        const h=(.52+.892*rnd())*(.475+.746*dense)*(tuft?.667:.838)
          *(1-.556*smooth(983,1036,s)*smooth(1154,1102,s)*smooth(11,4,q))
        const w=tuft?.961+.272*rnd():1.67+.79*rnd()
        const tone=tuft?color(0xdbc798):bloomHead?gold:color(0x979363)
        const shade=tone.clone().multiplyScalar(.556+.647*rnd())
        clump(tuft?grass:bloom,field(s,q,-.291),w,h,shade,bloomHead?(tuft?1:3):0,3)
      }
    }
    // The last sheltered joints before the gate carry flowering gorse.
    for(let s=Math.max(SUMMIT_WALL_END-10.3,s0);s<Math.min(SUMMIT_WALL_END-.27,s0+45);s+=.31+rnd()*.17){
      const top=point(s,-wallEdge(s,side)-.239,wallTop(s,1.435)-.141)
      const h=.394+.147*Math.sin(2.81*s)+.268*rnd()
      clump(bloom,top,.674+.193*rnd(),h,color(0xffe194),rnd()<.221?1:3,4)
    }
    return
  }
  for(let s=Math.max(630,s0);s<Math.min(650.5,s0+45);s+=.2+rnd()*.276){
    const d=1.496+rnd()**.81*1.64
    clump(grass,field(s,d,-.087),.726,.327+.498*rnd(),green,rnd()<.151?1:0,3)
  }
  // Gorse and coarse grass rooted in the drainage channels between ribs
  // of stone. Flowering stands spread along a hollow, thinning near the top.
  if(s0>1210&&s0<2000){
    const seed=rng(s0+3379)
    for(let i=0;i<996;i++){
      const s=s0+45*seed(),q=3.4+seed()**1.37*52
      const bed=heatherBank(s,q)
      const density=smooth(.162,-.73,bed+.221*(seed()-.5))
      if(density<.08)continue
      const tuft=seed()>.4+.26*density
      const flower=!tuft&&density>.69&&heather(s,q)>.631
      const tint=flower?gold:tuft?color(0xc6c5a1):color(0x89865e)
      const h=(.821+.923*seed())*(.447+.792*density)*(tuft?.519:1)
      const w=tuft?.692+.917*seed():1.32+1.66*seed()
      const a=seed()*TAU,p=field(s,q,-.313)
      const shade=tint.clone().multiplyScalar(.456+.677*seed())
      for(let j=0;j<3;j++)spray(tuft?grass:bloom,p,w,h,a+j*2.19,.39+.23*seed(),shade,.274,flower?2+(seed()<.431):0,seed)
    }
  }
  // Rough pasture on the high side, matted at the roots, with a few
  // dense stands of flowering gorse and exposed hollows between them.
  for(let j=0;j<154;j++){
    const s=s0+rnd()*45, d=1.457+rnd()**1.34*11
    const bush=shelter(s,d),flowering=bush+.159*jitter()>(s<977?.763:.633)&&!(s>610&&s<686)&&floweringBank(s)
    const h=(.736+rnd()*1.274)*Math.min(1,d*.37)*(s<965?1-.757*cutback(s):.304+.78*bush+.284*exposure(s))
    if(s>975&&bush<.36||s<441&&d<(s<426?5.58:4.33)||d<4.36 && (s>627&&s<650||s>554&&s<574||s>682&&s<748))continue
    clump(bloom,field(s,d,-.218),1.542+rnd()*.83,h,
      (flowering?gold:dark).clone().multiplyScalar((.486+.688*rnd())*(1+.638*exposure(s))),flowering&&inFlower(s,d)?3:0,4)
  }
}

export function vegetation(scene,maps) {
  const bark=new T.MeshLambertMaterial({vertexColors:true,map:maps.bark,side:T.DoubleSide})
  const {oak,hedge,gorse,tufts}=botany(maps)
  const fences=new T.MeshLambertMaterial({map:maps.moss,vertexColors:true,side:T.DoubleSide})
  for(let s=432;s<END-1;s+=72)paddocks(scene,s,Math.min(END-s,72),fences,gorse)
  for(let s0=-60;s0<2320;s0+=45) {
    const wood=new Batch(), crowns=new Batch(),leaves=new Batch(), bloom=new Batch(), grass=new Batch()
    for(const side of [-1,1]){
      const field=(s,d,h=0)=>{
        const x=side*(width(s)+d)
        return point(s,x,ground(s,x)+h)
      }
      verges(s0,side,bloom,leaves,grass,field)
      // Coppiced oaks leave openings in front of houses for light. The
      // change from shelter to open hill should also read in their shadows.
      for(let j=0;j<5;j++){
        const s=s0+j*9+random()*7
        const village=s<482,grove=s>771&&s<965
        const behind=side>0 && (s>1005||s<570||s>704)
        if(village||grove&&side>0&&(s<857||s>912)||behind&&random()<.133){
          const edge=side>0&&(s>429||s>170&&s<180||s>214&&s<245||s>356&&s<379||s>12&&s<42)
            ||side<0&&s>313&&s<339
          const d=edge?2.48+random()*5.87:village?12+random()*13:9+random()*11
          const h=(6.55+random()*8)*(side<0&&s<51?.34:1)
          if(s<997||s>1234)tree(wood,crowns,field(s,d,-.51),h,false,s>1234?.62+.27*Math.cos(.041*s):0)
        }
      }
      const specials=side===1?[[3.623,3.91,8.156],[45.25,3.8,10.114],[141.75,3.4,8.74],[179.52,2.69,10.41],[475,3.1,11.53],[571.37,3.51,8.48],
        [849,4.93,7.1],[853.42,5.54,7.63],[866.45,5.39,7.45],[883.52,6.39,7.67],[896,4.29,9.59],[915,3.6,12.69],[1245,15.42,6.55],
        [1324,5.41,8.124],[1329,4.68,6.72],[1372,5.32,10.4],[1382,6.38,7.25],
        [1583,2.36,6.35],[1647,2.66,11.41],[1651,4.1,8.62],[1656,5.739,9.11],[1810,2.45,11.29]]:[[59.61,2.62,9.171],[159.1,2.72,10.83],[230.43,3.2,9.27],[822,7.53,5.12],[902.37,1.93,10.017],[912,2.48,13.76],[927,6.54,12.79]]
      for(const [s,d,h] of specials)if(s>=s0&&s<s0+45)tree(wood,crowns,field(s,d,-.68),h,s===902.37||s===912||s===3.623||s===59.61||s===1647,s>1220?.69+.316*Math.cos(.034*s):0)
      // Mature trees overhang the gaps between terraces. The lane opens
      // onto the exposed brow just beyond the last stand of trees.
      const avenue=side>0?[[-22.4,4.8,14.2],[-12.3,3.4,11.6],[103,3.8,14.9],[222,4,15.7],[234,3.4,16.7],[363,4.6,15.1],
        [445,3.1,16.8],[459,3.9,14],[491,4.2,17],[503,3.8,15.4],[514,2.8,14.1],
        [781,2.3,13.1],[797,2.2,15.8],[813,2.6,14.4],[829,3.2,15.7],[939,2.6,13.6],[957,3.1,12.8],
        [1116,5.3,11.8],[1210,3.6,12.9],[1257,4.2,12.4],[1489,2.9,12.7],[1503,2.5,14.8],[1515,3.1,13.9],
        [1636,2.7,12.5],[1661,3.3,14.4],[1752,4.1,11.7],[1780,3.1,14.8],[1794,2.4,14.1],[1890,3,13.4]]:
        [[-8.3,5.6,10.6],[113,3.5,15.2],[322,3.7,16.4],[338,4,13.8],[397,3.3,16.4],[469,3.1,15.7],[486,3.6,16.8],
        [499,2.8,14.4],[786,2.3,12.8],[801,2.8,15.2],[820,3.1,14.1],[952,2.8,14],[963,2.4,15.6],
        [1244,2.6,11.6],[1264,2.4,13.2],[1276,2.3,11.7],[1321,3.4,12.6],[1351,3.6,10.7],
        [1509,2.3,13.2],[1521,3.1,14.9],[1530,2.6,12.3],[1607,4.4,12.9],[1654,3.8,11.3],[1771,3.2,11.7],[1807,3.1,14.1]]
      for(const [s,d,h] of avenue)if(s>=s0&&s<s0+45)tree(wood,crowns,field(s,d,-.4),h,true,s>1000?.47:0)
      // Small, wind-pruned groups follow field corners and the lee of
      // the folds. Keep the exposed crests open to the sea.
      const copses=side>0?[[517,8,9.1],[721,11,6.7],[966,6,8.2],[1174,12,5.8],[1396,9,7.3],[1492,32,6.8],[1786,6,7.6]]:
        [[507,9,7.4],[1016,5.9,4.1],[1293,12,5.7],[1589,24,7.3],[1622,81,7.1],[1752,18,7.4]]
      for(const [s,d,h] of copses)if(s>=s0&&s<s0+45){
        const rand=rng(s)
        for(const shift of [-4.4,0,3.4]){
          const v=d+rand()*2.7
          tree(wood,crowns,field(s+shift,v,-.48),shift?h*(.48+.37*rand()):h,false,s>940?.91:.41)
        }
      }
      for(let s=s0;s<s0+45;s+=.39+random()*.52){
        const village=s<464
        const garden=village?(side===1&&(s<42||s>85&&s<111||s>214&&s<244||s>350&&s<380||s>428)
          ||side<0&&(s>97&&s<125||s>313&&s<345||s>385&&s<416)):false
        const nearWall=side===-1&&s>=469&&s<652||side===1&&s>785&&s<992
        const sheltered=s<532||side>0&&s>681&&s<850
        const ocean=side<0&&s>650
        if(!garden&&(village||ocean&&random()>.163))continue
        const close=nearWall||garden||sheltered
        const d=close?(garden?2.22:1.54)+random()*1.23:ocean?1.93+random()*3.7:1.79+random()**1.34*5.7
        const nearBoard=[658,708,758,810,843,868,921,946].some(x=>s>x-10&&s<x+3)
        const crowd=side>0&&(s>84&&s<101||s>366&&s<388||s>472&&s<487||s>559&&s<566||s>633&&s<650||s>1844&&s<1864)||side<0&&s>1861&&s<1879
        const position=field(s,d+(crowd?3.13:nearBoard?2.4:0),-.27)
        const tall=garden||sheltered
        let h=tall?1.92+noise()*.74+random():.56+random()*1.2
        if(ocean)h*=.55*headland(s,side)
        if(s>980&&side===1)h*=(.522+.943*shelter(s,d)+.132*Math.sin(.206*s+.435*d))*(1.-.51*exposure(s)*smooth(4.,1.7,d))
        if(side>0)h*=s<16?.739+.105*Math.sin(.67*s):1.-.742*cutback(s)
        if(side<0&&s>SUMMIT_WALL_END&&s<688)h*=.291
        if(nearWall&&side<0)h=(1.05+.41*random())*(s<SUMMIT_WALL_END?1-.693*sill(s)-.371*smooth(609,627,s):.25)
        h*=1-fieldTrack(s,side,d)
        const w=Math.min(2.65,h*1.31)
        const shade=.56+.61*random()
        const tint=color(tall?0xb7c4ad:0xe2d7ae).multiplyScalar(shade)
        const flower=!village&&random()<(nearWall&&side<0?.89:.39+.24*Math.sin(.08*s))
        const b=tall&&!flower?leaves:bloom
        for(let j=0;j<9;j++){
          const head=[position[0]+noise()*w*.144,position[1],position[2]+noise()*w*.19]
          const variant=b===leaves?Math.floor(4*random()):flower?(1+Math.floor(3*random()))*(s<985||floweringBank(s)&&shelter(s,d)>(ocean?.72:.555)):0
          const evergreen=b===bloom&&(!inFlower(s,d)||side>0&&s>610&&s<683)
          spray(b,head,w*(.51+.47*random()),h*(.78+.46*random()),j*2.39+s,noise()*(garden?.34:.46)*h,tint,.23,evergreen?0:variant)
        }
      }
      for(let s=s0;s<s0+45;s+=.143+random()*.22){
        const rural=s>441,wallside=side===1&&s<41||side===-1&&(s>99&&s<126||s>265&&s<306)
        if(!rural&&!wallside)continue
        const d=wallside?.23+.15*random():.15+random()**1.71*2.39-.133*smooth(946,1100,s)*smooth(.4,.97,Math.cos(s*.693+side)+.37*Math.sin(.219*s))
        const flower=s>549&&random()<.41+.16*Math.cos(s*.15)
        const h=(.14+random()*.27+random()**3*.29)*(wallside?.72:1)*headland(s,side)
        const tint=color(side<0&&s>646?0xbab798:0xd7d8bb).multiplyScalar(.63+.83*random())
        for(let j=0;j<3;j++){
          const a=s+j*1.911,w=.15+random()*.234,tilt=noise()*.117
          const dx=w*Math.cos(a),ds=w*Math.sin(a)
          const root=(i)=>field(s+i*ds,Math.max(.12-.15*smooth(946,1100,s),d+i*dx),-.046)
          const blade=(i)=>{
            const p=root(i)
            return [p[0]+tilt*Math.sin(a),p[1]+h*(1-i*tilt),p[2]+tilt*Math.cos(a)]
          }
          const k=flower?(1+(random()*3|0))*(s<949||shelter(s,d)>.44):0
          grass.quad(root(-1),root(1),blade(1),blade(-1),tint,.496,.496,(k%2)*.5+.002,.502-(k>>1)*.5,tint.clone().multiplyScalar(.41))
        }
      }
      if(s0>410)for(let j=0;j<(side===1?185:32);j++){
        const s=s0+random()*45,d=side===1?5+random()**2*35:3+random()*11
        if(side<0&&(s<638||d>coast(s)))continue
        const p=field(s,d,-.39)
        const tint=color(0xced391).multiplyScalar(.59+.61*random())
        const flowering=random()<.521+.269*Math.sin(.08*s+.16*d)
        const cover=headland(s,side)*(s>983?.441+1.273*shelter(s,d):1)*(1-fieldTrack(s,side,d))
        for(let i=0;i<3;i++){
          const k=flowering?(1+(random()*3|0))*((s<983||floweringBank(s)&&shelter(s,d)>.608)&&inFlower(s,d)):0
          spray(bloom,p,1.52+random()*2.23,(side<0?.58:1.14-.453*cutback(s)-.476*exposure(s))*(.71+random()*1.63)*cover,s+i*2.11,noise()*1.2,tint,.36,s>610&&s<683?0:k)
        }
      }
    }
    wood.add(scene,bark)
    crowns.add(scene,oak)
    leaves.add(scene,hedge)
    bloom.add(scene,gorse)
    grass.add(scene,tufts)
  }
}
