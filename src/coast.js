import * as T from 'three'
import {skyDir,skyProjection} from './model.js'
import {terrainLight,terrainDepth} from './contact.js'
import {cloudLight,sunFilter} from './daylight.js'
import {END, width, point, smooth, mix, rng, seaY} from './track.js'
import {TAU, grid, Batch, color} from './geometry.js'
import {seaSpray,fallMist,emit,drift} from './atmosphere.js'

// Long grass hides the top of the fractured slate. On the exposed points
// the ground falls away within metres of the roadside fence.
function bluff(s,centre,span){
  const d=(s-centre)/span
  return Math.exp(-d*d)
}
// Distance from the left verge to the cliff edge. A fault leaves a
// long straight face between successive inlets, with short broken ends.
const points=[
  [1100,8.15],[1111,8],[1125,12],[1130,21],[1157,15],[1163,11.6],
  [1182,21],[1189,24],[1194,18],[1212,17],[1225,28],[1231,33],
  [1236,29],[1244,46],[1259,25],[1265,38],[1278,91],[1285,96],
  [1289,62],[1295,63],[1300,34],[1314,51],[1317,47],[1334,68],
  [1344,39],[1351,91],[1357,127],[1365,98],[1371,161],[1385,131],
  [1391,85],[1406,29],[1413,22],[1416,11],[1434,8],[1476,9],
  [1495,11],[1504,21],[1513,23],[1522,16],[1531,18],[1543,56],
  [1553,67],[1559,121],[1562,107],[1569,147],[1576,219],[1585,241],
  [1594,206],[1601,205],[1605,235],[1616,223],[1624,156],[1646,176],
  [1655,261],[1659,254],[1676,394],[1689,411],[1695,371],[1706,358],
  [1718,223],[1736,135],[1741,164],[1751,116],[1768,51],[1780,64],
  [1793,66],[1807,32],[1825,17.88]
]
export function coast(s){
  if(s>=1100&&s<=1825){
    let i=1
    while(s>points[i][0])i++
    const [a,u]=points[i-1],[b,v]=points[i]
    const broken=stone(.068*s,27.84)+.37*stone(.216*s,39.62)
    return mix(u,v,(s-a)/(b-a))+(1.7+.033*Math.min(u,v))*broken*smooth(1100,1118,s)*smooth(1825,1810,s)
  }
  const cap=(a,w)=>bluff(s,a,w)
  const swell=s<1100?56*cap(456,101)+13*cap(706,38)+24*cap(856,55)+73*cap(948,42):
    66*cap(1773,39)+17*cap(1880,37)
    +76*cap(2051,55)+48*cap(2027,20)+63*cap(2086,19)+483*cap(2260,134)+298*cap(2390,105)+616*cap(2671,101)
    +126*cap(2239,24)+65*cap(2161,23)-55*cap(2188,21)+9*cap(2105,18)-21*cap(2069,6)+18*cap(2041,8)-24*cap(2017,5)
  return 8.6+1.7*Math.sin(.113*s)+.88*Math.sin(.43*s)+.35*Math.cos(.811*s)+
    swell*(.949+.061*Math.sin(s*.054)+.023*Math.cos(.161*s))
}

function hash(x,y){
  let h=Math.imul(x,2891336453)^Math.imul(y,1039802221)
  h=Math.imul(h^(h>>>16),2246822519)
  return ((h^(h>>>13))>>>0)/2147483648-1
}
export function stone(x,y){
  const a=Math.floor(x),b=Math.floor(y)
  const u=smooth(0,1,x-a),v=smooth(0,1,y-b)
  return mix(mix(hash(a,b),hash(a+1,b),u),mix(hash(a,b+1),hash(a+1,b+1),u),v)
}
// Sheltered hollows carry the tallest gorse. Short patches follow the
// exposed beds of rock running across the upland slope.
export function shelter(s,q){
  const gully=stone(.034*s+.073*q,.054*q)
  const cover=stone(.143*s-.091*q,.174*q+.023*s)
  return smooth(-.651,.792,gully+.547*cover+.421*bluff(s,1098,52)*smooth(1.,4.,q))
}
// Inclined ribs shed water into the troughs immediately below. The
// exposed rock and the scrub above the walls follow the same channels.
export function heatherBank(s,q){
  const bed=.072*s+.114*q+.46*stone(.057*s,.151*q)
  return stone(bed,s*.032-q*.011)+.341*stone(.177*s,.271*q)
}
export function moor(s,q){
  const channel=stone(.017*s+.041*q,.013*q)
  const dip=stone(.067*s,.162*q-.103*s)
  const scarp=stone(.026*s+.112*q+channel*.41,.025*q)
  const bench=stone(.327*s-.173*q,.498*q)
  const ledges=1.56*scarp+.614*dip+1.02*smooth(.076,.419,scarp+.178*dip)
  const shoulder=.16*q+3.22*channel+2.51*stone(s*.023,q*.043)
    +ledges*(1.-.823*smooth(19,68,q))
  const bank=smooth(.126,6.2+2.72*channel,q)
  const ridge=heatherBank(s,q)
  const outcrop=smooth(1190,1260,s)*smooth(3.1,17,q)*(.581*ridge+1.443*smooth(.266,.541,ridge))
  return -.083+bank*(1.73+.49*channel+.84*scarp+.439*dip+.299*bench)
    +smooth(3.16,24+5*channel,q)*shoulder+outcrop
    +smooth(2.,42.,q)*bluff(s,1116,101)*(8.81+.92*channel+.948*scarp)
    +smooth(13,101,q)*(8.81*stone(.009*s,.009*q)+.056*q)
}
// Streams cut across the exposed beds on the south faces. Keep a
// continuous cut through pasture, exposed cliff and wave-cut shelf.
function erosion(s,q){
  if(s<1180||q<11)return 0
  const face=.69*bluff(s,1247+.128*q,44)+.844*bluff(s,1358+.113*q,49)
    +bluff(s,1551+.082*q,47)+.58*bluff(s,1621-.092*q,42)+.776*bluff(s,1744+.117*q,71)
    +bluff(s,2007+.18*q,49)+bluff(s,2172+.061*q,47)
  if(face<.022)return 0
  const cutBack=coast(s)-q
  const depth=smooth(.022,.946,face)*smooth(11,41,q)*smooth(1180,1217,s)*smooth(36,0,cutBack)
  if(!depth)return 0
  const strike=q-.434*s+3.8*stone(s*.052,q*.065)+1.23*stone(s*.194,q*.23)
  const bed=stone(.058*strike,.017*s)+.271*stone(.106*strike,s*.044)
  const joint=stone(.163*strike,s*.088)
  const cut=stone(.024*strike,.013*s)
  const gorge=smooth(.094,.762,cut+.723*bed+.157*joint)
  const ledge=smooth(.027,.241,-bed+.164*joint)
  // Narrow ribs of harder slate remain proud of the washed-out turf.
  const rib=stone(.234*strike+.24*joint,.062*s)
  const crack=smooth(.213,.718,joint+.297*rib)
  const breakage=stone(.34*s,.294*q)+.371*stone(.77*s,.73*q)
  const fracture=breakage*(.253+1.148*ledge+.348*gorge)
  const gully=4.15*gorge+1.08*cut+1.13*joint+2.04*crack+.83*rib-ledge*(1.37+.813*bed)+1.41*bed
  return depth*(fracture*.84+Math.max(.34*gully,gully))
}
export function pasture(s,q){
  const shore=smooth(530,640,s)
  // The road runs along a shoulder. Follow the land down towards a cove,
  // then back up across the spine of the next headland.
  const wind=.104*stone(s*.53,q*.43)+.043*Math.sin(s*.26-q)
  const gradient=(.175+.031*stone(s*.027,q*.049))*(1+-.36*bluff(s,1063,57)+.547*bluff(s,1165,94)+.88*bluff(s,1392,116))
  const scrub=.197*stone(s*.13,q*.096)+.152*stone(s*.15,q*.44)
  // The farms on the headlands occupy a broad shelf. Drainage cuts
  // into its seaward edge, leaving a gentler grade across the fields.
  const roll=.79*stone(s*.012,q*.014)+.31*stone(s*.028,q*.021)+.97*Math.cos(.014*s+.021*q)
  const cliff=bluff(s,1271,54)+.94*bluff(s,1357,47)
  const hollow=bluff(s,1398,24)+.61*bluff(s,1189,43)+.47*bluff(s,1739,36)
  const shelf=4.03*cliff-4.63*hollow+2.45*bluff(s,1621,86)+2.09*bluff(s,2022,73)
  const inlet=bluff(s,1581,29)+.449*bluff(s,1713,39)+1.28*bluff(s,2102,37)
  const rise=.023*q+2.63*stone(s*.009,q*.007)+1.35*stone(s*.014,q*.012)
  // The long spines behind the bays dip towards the sea. Lower saddles
  // separate the exposed points from the higher land behind the farms.
  const ridge=-.37*bluff(s,1254+.19*q,42)*smooth(15,37,q)
    +4.96*bluff(s,1656-.19*q,83)*bluff(q,192,84)
    +6.06*bluff(s,1352+.071*q,22)*bluff(q,97,39)
    +7.32*bluff(s,1674+.048*q,46)*bluff(q,356,132)
    +7.9*bluff(s,2033+.47*q,59)*bluff(q,81,63)
    +21.4*bluff(s,2164+.37*q,127)*bluff(q,278,178)
    +31*bluff(s,2510-.33*q,146)*bluff(q,136,131)
  const gate=smooth(609,628,s)*smooth(714,668,s)
  return -.064-erosion(s,q)-gate*smooth(.14,3.17,q)*(.24+.224*Math.min(q,4))+smooth(.14,2.3,q)*(wind+.226-.34*shore)
    +smooth(1,8,q)*scrub-shore*gradient*Math.min(25,q)*smooth(.89,5.1,q)
    +smooth(6,42,q)*roll+smooth(7,34,q)*(shelf+ridge)
    -smooth(1.8,15,q)*(2.95*bluff(s,1484,58)+1.73*bluff(s,1646,73)+2.*bluff(s,1739,35))
    +smooth(1.3,9,q)*bluff(s,901,43)*(.183-.051*Math.min(q,23)+.18*stone(s*.094,q*.12))
    +smooth(32,165,q)*(rise-8.26*inlet-1.64*bluff(s,1399,81))
    -smooth(117,313,q)*10.2*bluff(s,1687,74)
    -smooth(89,218,q)*(13.63*bluff(s,2158+.073*(q-372),28)+12.16*bluff(s,2192-.02*(q-493),52)*smooth(385,516,q))
}

// Field boundaries follow the folds of the headlands. The same two
// coordinates determine the mowing pattern and the runs of fieldstone.
function plot(s,q){
  return [(s-992+.247*q+6.2*Math.sin(q*.034+s*.009))/76,
    (q+.088*s+6.8*Math.sin(s*.042))/64]
}
export function grassColor(s,q,a){
  const [u,v]=plot(s,q)
  const a1=Math.floor(u),a2=Math.floor(v)
  const fold=hash(a1,a2)
  const graze=hash(a1+1,a2-4)
  const fx=stone(.043*s,.068*q)
  const tilth=hash(a1-4,a2+1)*1.034
  const cut=s*Math.cos(tilth)+q*Math.sin(tilth)
  const row=stone(cut*.334+fx*.21,s*.016)
  const line=Math.min(Math.abs(Math.round(u)-u),Math.abs(Math.round(v)-v))
  const margin=smooth(.06,.184,line)
  const swath=(.54*row+.43*Math.sin(cut*1.14+fx*.59))*(.017+.021*graze)*margin
  const shade=.935+.138*fx+fold*.203+swath
  const olive=.058*stone(s*.144,q*.096)+.148*fold
  const scrub=smooth(3.,13.,q)*smooth(.381,.924,shelter(s,q)+.26*stone(s*.451,q*.217))
  const gain=(1-.411*scrub)*mix(1.,shade*(.517+.483*smooth(.0,.048,line)),smooth(1.,15.,q))*a
  const hay=margin*smooth(13,54,q)*graze
  return [gain*(.934+olive+hay*.153),gain*(.941+.076*fold),gain*(.897-olive*.5-.183*hay)]
}
export function paddocks(scene,s0,n,material,shrubs){
  const parts=new Batch(),brush=new Batch(),random=rng(29823+s0)
  const stoneColor=color(0xcfccc2).multiplyScalar(1.926)
  const base=color(0xa6aa93)
  function run(length,path,axis){
    let last
    for(let j=0;j<=length;j++){
      const [s,q]=path(j)
      const interruption=stone(s*.025+2.41,q*.019)+.166*stone(s*.093,q*.115)
      const distance=coast(s)-q-11*smooth(.215,3.48,Math.abs(erosion(s,q)))
      if(q<8.2||distance<1.6||s<s0-.75||s>s0+n+.75||interruption<-.649){last=undefined;continue}
      const x=-width(s)-q
      const p=pasture(s,q),g=stone(s*.42,q*.36)
      if(last&&Math.abs(p-last.p)>.817){last=undefined;continue}
      const grown=smooth(8.2,13.5,q)*smooth(1.6,9,distance)*smooth(-.649,-.244,interruption)
      const h=(.586+.282*g+.261*stone(s*.12,q*.082))*grown-.073
      const a=point(s,x,p-1.35),b=point(s,x,p+h)
      const c=point(s+axis*.69,x+.69*(1-axis),p+h-.06)
      const e=point(s+axis*.69,x+.69*(1-axis),p-1.35)
      const thicket=grown*smooth(-.77,.568,stone(s*.058+14,q*.042)+stone(s*.364,q*.272)*.258)
      if(grown>.14){
        const burst=.866+.655*thicket
        const blossom=stone(s*.033,q*.048)>.697
        for(let k=0;k<3;k++){
          const a=.352*s+2.09*k
          const extent=(.742+random()*.657)*burst
          const u=extent*Math.cos(a),v=extent*Math.sin(a)
          const y=p-.324
          const lateral=.33+(random()-.5)*1.76
          const mid=point(s+lateral*axis,x+lateral*(1-axis),y)
          const top=h+.642*grown+1.051*thicket*(.458+.575*random())
          const pt=(s,t)=>[mid[0]+s*u+.19*t,mid[1]+t,mid[2]+s*v-.326*t]
          const hue=blossom?color(0xc1af8a):color(0xa4a390)
          hue.multiplyScalar(.661+.37*random())
          brush.quad(pt(-1,0),pt(1,0),pt(1,top*.949),pt(-1,top*1.06),hue,.496,.496,blossom?.502:.002,.502,hue.clone().multiplyScalar(.274))
        }
      }
      const size=thicket*(.166+.174*stone(s*.368,q*.252))
      const d=point(s+axis*.33,x+.33*(1-axis),p+h+.064+size)
      if(last){
        const tint=stoneColor.clone().multiplyScalar(1.171+.676*g)
        const grass=color(0xb8b68e).lerp(color(0x787d44),thicket).multiplyScalar(1.+.53*g)
        parts.quad(last.a,a,b,last.b,tint,.62,.73,j*.62,0,base)
        parts.quad(last.c,c,e,last.e,base,.62,.73,j*.62,0,tint)
        parts.quad(last.b,b,d,last.d,grass,.64,.58,j*.64,0,tint)
        parts.quad(last.d,d,c,last.c,tint,.64,.58,j*.64,0,grass)
      }
      last={a,b,c,d,e,p}
    }
  }
  let far=10
  for(let i=0;i<=n;i+=3)far=Math.max(far,coast(s0+i))
  for(let k=1;k<12;k++){
    run(n,j=>{
      const s=s0+j
      const q=k*64-.088*s-6.8*Math.sin(s*.042)
      return [s,q]
    },0)
  }
  for(let k=Math.floor((s0-1008)/76);k<=Math.ceil((s0+n-960+far*.25)/76);k++){
    run(Math.ceil(far),q=>{
      let s=k*76+992-.247*q
      for(let j=0;j<3;j++)s+=(k-plot(s,q)[0])*76
      return [s,q]
    },1)
  }
  parts.add(scene,material,true)
  brush.add(scene,shrubs,true)
}
const foot=[]
function toe(s){
  const i=2*s
  if(foot[i]===undefined){
    const run=19.91+4.89*Math.sin(s*.055)+3.97*stone(s*.023,54)+9.3*bluff(s,1242,64)+11.52*bluff(s,1646,157)+smooth(1910,2150,s)*(19.51+10.81*stone(s*.029,611))
    let line=0
    for(let j=-24;j<=24;j++){
      const d=j*run/24
      line=Math.max(line,coast(s+d)+Math.sqrt(Math.max(0,run*run-d*d)))
    }
    foot[i]=line+2.7*stone(s*.081,17)+1.74*stone(s*.32,12)
  }
  return foot[i]
}

function crag(s,r){
  const head=coast(s), spread=toe(s)-head
  const wave=Math.sin(r*Math.PI)
  const drift=stone(.091*s,r*5)*1.65+stone(s*.37-r,9*r)*1.19
  const cape=smooth(1161,1296,s)
  const bank=bluff(s,1252,106)
  const q=head+spread*r+wave*(.741*drift+cape*(1.88*stone(.053*s,r*4)+1.137*stone(.118*s-r,3*r)))
  const x=-width(s)-q
  const [X,h,Z]=point(s,x,pasture(s,head)+erosion(s,head))
  // Inclined beds, cross joints and a wave-cut foot. Use world coordinates
  // here so a promontory facing up the road has the same scale of fractures.
  const strata=.83*X+.56*Z
  const strike=.83*Z-.56*X
  const height=Math.max(2.23,h-seaY)
  const heave=stone(strata*.079,strike*.067)+.38*stone(strike*.18,strata*.197)
  const fold=stone(strike*.016,strata*.009)
  const bedding=strata*.137+r*(1.13+fold*1.17)+1.02*fold-.363*heave
  const split=stone(bedding,strike*.041)+.78*stone(bedding*1.87,strike*.197)
  const slab=stone(strata*.35+.07*strike+r*1.9,strike*.48)+.43*stone(strata*.78+r*4.,strike*.32)
  const crack=Math.max(0,1-Math.abs(split+.52)*4.14)
  const broken=smooth(0,.14,r)
  // Exposed bedding rises at an oblique angle. Erosion leaves alternately
  // grassed ledges and bare, steep risers running along these planes.
  const terrace=stone(strike*.094+1.7*r,strata*.147-r*2.58)
  const joint=stone(strike*.26+3.6*r,strata*.223+r*5.41)
  const slope=bedding*.389+.566*stone(.023*strata,.021*strike)-r*(1.724-.73*fold)+heave*.41+.107*terrace
  const seam=slope-Math.floor(slope)
  const fault=stone(strike*.031,strata*.024)
  const ledge=(.041+.091*smooth(-.47,.72,fault+heave))*(smooth(.016,.142,seam)-smooth(.142,.996,seam))
  const ravine=stone(strata*.05-r*(1.11+fold)+1.83*fold,strike*.037)+.157*joint
  // Below a fault scarp a sloping shelf can run well out to sea.
  const shelf=smooth(-.21,.417,fault+.137*heave+.34*fold)
  const grade=mix(r**1.92,mix(r,smooth(.0,.63,r),.86*shelf),smooth(-.417,.624,ravine+.79*fault))
  const terraceSlope=mix(grade,r**(1.12+.36*fold),.201+.24*bank)
  const face=terraceSlope+wave*(ledge-.038+heave*.046+split*.033+.071*crack+.091*ravine-.047*terrace)
       +cape*wave*(.106*stone(.032*strata+.089*strike-2.6*r,strike*.023)+.049*joint)
  const edge=smooth(0,.281-.176*shelf,r)
  // Shelves left by waves run out under the breaking water. Where
  // a gully reaches the sea the cliff continues to the tide line.
  const platform=smooth(.49,.79,r)*shelf*(1.-smooth(.881,1.,r))
  const cut=erosion(s,q)
  let base=h-(height+1.79)*Math.max(face,.43*r)*(.27+.73*edge)-cut*(1-smooth(.681,1,r))
  // Along the bay the fault cuts across the shoreline at a shallow
  // angle. Hard beds project out to sea, above a low wave-cut shelf.
  const bay=smooth(1489,1513,s)*smooth(1593,1567,s)*smooth(19,38,q)*smooth(273,229,q)
  const cove=smooth(1961,1983,s)*smooth(2045,2014,s)*smooth(17,37,q)*smooth(164,132,q)
  const spur=smooth(1214,1238,s)*smooth(1309,1283,s)*smooth(19,38,q)*smooth(132,114,q)
  const wall=bay+cove+spur
  let grass=0
  if(wall){
    const strike=spur?q+1.39*(s-1252):q-(bay?1.68:2.24)*(s-(bay?1520:1990))
    const plane=spur?1225+.408*q+Math.max(0,10-.77*Math.abs(q-59))
      -Math.max(0,5-.714*Math.abs(q-84))+Math.max(0,4.5-.689*Math.abs(q-97))
      :bay?Math.min(1529+.065*q,1496+.48*q)
      -Math.max(0,11-.63*Math.abs(q-57))+Math.max(0,12-.77*Math.abs(q-87))
      +Math.max(0,17-.61*Math.abs(q-163))+.32*Math.max(0,q-181)
      :1968+.341*q+Math.max(0,8.76-.713*Math.abs(q-55))-Math.max(0,7.5-.31*Math.abs(q-104))
    const channel=stone(strike*.055,.024*s)
    const rib=stone(strike*.215,.076*s)+.24*stone(.736*strike,.196*s)
    const notch=1-smooth(1.9,7.3,Math.abs(strike-(spur?71:105)+rib))
    // Close joints on the east side of each buttress leave a series
    // of distinct slabs that dip in the same direction as the beds.
    const band=(spur?.064:bay?.043:.032)*strike+.19*channel+.065*rib
    const f=band-Math.floor(band)
    const fin=Math.min(f*1.48,(1-f)*3.46)-.537
    const run=s-plane+1.233*channel+.67*rib-(spur?5.465:10.24)*notch+(spur?4.27:3.48)*fin
    const scarp=smooth(76,161,q)+.245*channel-.53*spur
    const top=h-.034*(q-head)+.465*channel+.312*rib+1.233*fin
    const low=seaY+.52+.142*run+2.31*channel+.573*rib
    // An oblique bed of harder rock creates a broad bench between
    // two steep faces. Near the head of the cove it dips below the tide.
    const dip=(spur?.413:bay?.232:-.269)*q+2.38*stone(.043*strike,42)
    const rake=run+dip*.124
    const rise=seaY+height*.451+rake*(1.367+.576*scarp+.135*rib)
    const level=seaY+height*.403+3.74*Math.sin(dip*.31)+.317*rake+channel
    const bench=Math.min(rise+4.41,level)
    const y=Math.min(top,Math.max(low,rise,bench))-(.283+.55*spur)*cut
    const amount=wall*smooth(0,.136,r)*smooth(1,.867,r)
    base=mix(base,y,amount)
    grass=amount*smooth(.742,-.09,top-y+.625*joint+1.17*fin)
  }
  const y=mix(base,seaY+.317+1.093*heave,platform*(1-wall))
    +broken*(slab*.617+split*.338+heave*.353+joint*.516)*(1-.57*wall)
  const turf=1-smooth(.011,.223-.126*shelf+.086*bank,r+(.176*split+.135*heave)*edge)
  const moss=1-smooth(.051,.544,r-.053*bank+.34*fault+.043*wall+.104*heave+.18*split-.067*slab-.094*terrace-.066*stone(strata,s)-.238*ravine)
  const light=(.829-.125*heave+.079*slab+.108*joint+.081*stone(.92*strata,q))
    *(1-.082*wave-.61*crack-.461*smooth(.016,.177,ledge)-.317*smooth(.18,.93,ravine))
  return {pos:[X,y,Z],light,moss:moss-.44*smooth(.1,4,Math.abs(cut)),turf:Math.max(turf,grass)}
}

const currents=`
  uniform highp sampler2DShadow reliefDepth;
  uniform float clock;
  varying vec3 seaShadow;
  float daylight(){
    if(any(greaterThan(abs(seaShadow-.5),vec3(.499))))return 1.;
    return texture(reliefDepth,seaShadow-vec3(0.,0.,.000137));
  }
  varying vec3 pos;
  varying float shore;
  float hash(vec2 p){
    vec3 q=fract(p.xyx*.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float value(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
      mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  float swell(vec2 p){
    return value(p+vec2(.31,-.56)*clock)+.51*value(p*2.37-.53*clock)+.28*value(p*5.66+.33*clock);
  }`
const waterVert=`uniform mat4 terrainMatrix;
  varying vec3 seaShadow,pos;
  varying float shore;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    pos=p.xyz;shore=uv.y;
    seaShadow=.5+.5*(terrainMatrix*p).xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }`

function ocean(clock,sky){
  const m=new T.ShaderMaterial({
    uniforms:{clock,...terrainDepth,...sunFilter,toSun:{value:skyDir},sky:{value:sky}},vertexShader:waterVert,
    fragmentShader:currents+cloudLight+`
    uniform sampler2D sky;
    uniform vec3 toSun;
    ${skyProjection}
    // Resolve sunlit crests in world space. The projected footprint
    // expands quickly towards the horizon, where glints merge into haze.
    float sparkle(vec2 p, float phase){
      vec2 cell=floor(p),f=fract(p)-.5;
      float strength=hash(cell+phase);
      vec2 center=vec2(hash(cell.yx*.7+3.41),hash(cell*.47+1.89))-.5;
      vec2 rel=f-center*.618;
      rel.x+=.129*rel.y;
      rel.y+=sin(clock*3.93+strength*29.)*.082;
      float d=length(rel*vec2(1.,1.71));
      float radius=.026+.143*strength*strength*strength;
      vec2 fw=fwidth(p);
      float size=.327*min(1.,length(fw));
      float lit=1.-smoothstep(.011,radius+size,d);
      float fade=radius/(radius+size*.57);
      // Unresolved glints merge into the sheen of the water. Retain
      // their average luminance instead of flashing single distant cells.
      fade*=mix(1.,fade, smoothstep(.16,1.05,length(fw)));
      return lit*fade*(.237+.763*strength)*(.45+.55*abs(cos(clock*2.88+phase+strength*84.)));
    }

    void main(){
      if(pos.z>-527. && pos.x>-260.)discard;
      vec3 d=pos-cameraPosition;
      float dist=length(d);
      vec2 p=pos.xz;
      vec2 wave=vec2(.82*p.x-.57*p.y,.57*p.x+.82*p.y);
      // Wind streaks group the small reflecting facets into long runs.
      // At a grazing angle several wavelets contribute to the same pixel.
      vec2 path=wave*vec2(.0135,.052);
      float cloud=value(p*.0056+clock*.004);
      float spray=value(path+.012*clock+cloud*.61);
      float chop=swell(wave*vec2(.041,.195)+spray*.32);
      float n=swell(wave*vec2(.284,.858)+chop*.37);
      float t=value(p*.027+clock*.012);
      float footprint=length(fwidth(wave));
      float spread=smoothstep(.935,18.,footprint);
      float wind=smoothstep(.166,.773,.24*chop+.774*spray-.14*t);
      float shoreWind=value(path*.39+2.31);
      float roughness=clamp(.496+.777*wind-.54*cloud+.311*(shoreWind-.5),.17,1.);
      vec2 ray=normalize(d.xz);
      // The rough water broadens the reflected solar disc and stretches
      // it across the bay, especially on the windward faces.
      float alignment=dot(ray,normalize(toSun.xz));
      float axis=max(alignment,0.);
      // Light scattered by wave faces outside the narrow specular lobe.
      float scatter=smoothstep(-.18,.76,alignment);
      float sunTrail=.001+.074*scatter*scatter+1.08*pow(axis,mix(36.,14.,roughness));
      float sun=daylight()*sunshine(pos);
      vec3 waterN=normalize(vec3(.076*(chop-.91),1.,.138*(n-.91)));
      vec3 reflection=reflect(d/dist,waterN);
      float litSky=texture2D(sky,skyUv(reflection)).g;
      float cumulus=smoothstep(.305,.547,litSky)*smoothstep(.009,.046,reflection.y);
      float shafts=smoothstep(.27,.757,value(vec2(3.4*ray.x-5.6*ray.y,cloud*.65-spray*.22)));
      vec2 drift=p+vec2(.093,-.34)*clock+.186*chop;
      float fine=sparkle(drift*vec2(1.34,.23),8.13);
      float medium=sparkle((drift+17.54)*vec2(.673,.121),.941);
      float wide=sparkle((drift+49.61)*vec2(.294,.069),3.7);
      float glare=mix(1.865*fine,medium*1.234,smoothstep(93.,378.,dist));
      glare+=mix(.341*medium,.686*wide,smoothstep(287.,534.,dist));
      float band=smoothstep(.864,1.243,n+.29*wind-.226*cloud+.221*shafts);
      glare*=.024+band*(.047+2.736*shoreWind)*(.29+.923*smoothstep(.073,.84,spray));
      float shimmer=smoothstep(1.241,1.55,chop*.71+.31*n);
      vec3 blue=vec3(.061,.156,.237);
      vec3 base=mix(vec3(.033,.205,.217),blue,smoothstep(41.,216.,dist+t*64.));
      base*=.378+.29*t+n*.283+.238*chop+.193*wind;
      vec3 swellColor=vec3(.126,.247,.357)*(.912+.155*cloud);
      base=mix(base,swellColor,smoothstep(143.,1608.,dist));
      base+=vec3(.236,.292,.319)*shimmer*(1.-smoothstep(206.,763.,dist));
      float facing=clamp(-d.y/dist,0.,1.);
      float fresnel=.021+.979*pow(1.-facing,5.);
      float gleam=glare*mix(12.73,6.81,spread)*roughness*(.016+2.22*sunTrail+.112*cumulus)
        *(.322+chop*.86)*(.098+1.946*shafts)*(.39+1.31*fresnel);
      base+=sunTrail*vec3(.043,.052,.055)*(.31+.75*roughness)+pow(axis,18.)*vec3(.135,.122,.114)*smoothstep(300.,1706.,dist);
      base+=vec3(.086,.104,.132)*cumulus*(.42+.58*fresnel)*(1.-smoothstep(140.,936.,dist));
      base+=vec3(.024,.034,.036)*wind*spread;
      base*=mix(vec3(.612,.688,.777),vec3(1.),sun);
      base+=vec3(1.,1.04,1.13)*mix(.083,1.,sun)*gleam*(1.-smoothstep(337.,1126.,dist));
      base=mix(base,vec3(.415,.567,.771),.51*smoothstep(345.,1724.,dist)+.49*smoothstep(1448.,4842.,dist));
      gl_FragColor=vec4(base,1.);
    }`
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(10000,10000),m)
  mesh.rotation.x=-Math.PI/2
  mesh.position.set(0,seaY,-1100)
  return mesh
}

function breaker(clock){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{clock,...terrainDepth,...sunFilter},vertexShader:waterVert,
    fragmentShader:currents+cloudLight+`
      void main(){
        // Swell advances along the same wind as the open sea. Only the
        // section over a shallow shelf curls, leaving streaks in the wash.
        vec2 wave=mat2(.82,.57,-.57,.82)*pos.xz;
        float set=value(wave*vec2(.031,.019)+.021*clock);
        float chop=swell(wave*vec2(.076,.162));
        float detail=swell(wave*vec2(.448,.871)+chop*.481);
        float run=value(wave*vec2(.080,.044)+vec2(.042,-.057)*clock+chop*.193);
        float beach=shore+.207*(chop-.91)+.239*(run-.56)+.29*(set-.61);
        float phase=.879*wave.y+2.16*clock+chop*2.52+3.43*run;
        float tide=.5+.5*cos(phase);
        // The lip breaks first on projecting rock. Farther out,
        // separate lines of white water dissolve into patches of spume.
        float surge=smoothstep(.138,.571,beach+.091*tide);
        float broken=.626*chop+.564*detail+.241*tide+.529*run+.247*set;
        float front=smoothstep(.48,.92,tide+.227*(run-.48));
        float foam=smoothstep(1.736,2.267,broken+.44*beach+.184*front);
        float lace=smoothstep(.338,.715,run+.226*chop-.171*set);
        float a=surge*(.278+.712*foam)*smoothstep(.209,.524,run+.247*shore);
        vec3 spray=mix(vec3(.038,.232,.285),vec3(1.42,1.594,1.769),foam*(.473+.527*lace));
        spray*=mix(vec3(.416,.515,.673),vec3(1.),daylight()*sunshine(pos));
        float mist=smoothstep(236.,1217.,length(pos-cameraPosition));
        gl_FragColor=vec4(mix(spray,vec3(.54,.702,.843),mist*.819),a);
      }`
  })
}


// Turf on the shoulder of the cliff uses the same field and fine
// ground cover as the adjoining hillside, down to individual stones.
export const turfShader=`
  uniform sampler2D grass,detail;
  vec3 turfAt(vec2 uv,sampler2D soilMap,sampler2D scree,out vec2 reliefN){
      vec2 drift=texture2D(detail,uv*.133).rg;
      vec2 tile=uv+.541*drift;
      vec3 base=texture2D(soilMap,tile).rgb;
      vec3 fine=texture2D(grass,uv*6.7).rgb;
      vec3 leaf=texture2D(detail,uv*5.3).rgb;
      vec3 second=texture2D(soilMap,mat2(.354,.579,-.579,.354)*tile).rgb;
      float grassPatch=smoothstep(.018,.163,second.g-base.b*.46);
      float moss=dot(base,vec3(.2,.706,.094));
      vec3 clump=mix(base,vec3(moss)*vec3(.859,1.073,.405),.512+.209*grassPatch);
      vec3 c=clump*vec3(.882,1.092,1.184)*(.48+fine.g*1.933+leaf.y*1.194+.116*grassPatch);
      vec3 broken=texture2D(scree,uv*1.42).rgb;
      float outcrop=smoothstep(.099,.185,second.r+leaf.b*.32-base.g*.18);
      float soil=texture2D(soilMap,uv*.249+.643*drift).g;
      float gorse=texture2D(grass,mat2(.92,.39,-.39,.92)*uv*1.81,-.341).g;
      c=mix(c,broken*vec3(.83,.899,.932),outcrop*(.164+.261*smoothstep(.15,.257,soil)));
      reliefN=clamp(vec2(gorse-base.g,fine.g-second.g),-.17,.17);
      return c*clamp(.863+soil*.938+gorse*.733,.57,1.537);
  }
`
function slate(maps){
  const material=new T.MeshLambertMaterial({map:maps.cliff,vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    terrainLight(shader)
    shader.uniforms.sward={value:maps.field}
    shader.uniforms.grass={value:maps.grass}
    shader.uniforms.detail={value:maps.lawn}
    const vary='varying vec3 cliffPos, cliffN;\n'
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      cliffPos=position;cliffN=normal;`)
    shader.fragmentShader='uniform sampler2D sward;\n'+turfShader+vary+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 w=pow(abs(cliffN),vec3(4.));
      w/=max(.0001,w.x+w.y+w.z);
      // Project the scan at a fixed scale on each exposed plane.
      // Dip each set of joints by rotating the scan, without stretching
      // its fractures down the steep walls of the coves.
      vec3 p=cliffPos*.115;
      mat2 dip=mat2(.906,.423,-.423,.906);
      vec3 c=texture2D(map,dip*p.zy,-.57).rgb*w.x
        +texture2D(map,p.xz,-.41).rgb*w.y+texture2D(map,transpose(dip)*p.xy,-.57).rgb*w.z;
      // Local folds turn the exposed seams across a headland. Their
      // spacing carries through the wave-cut platforms at the water.
      float strike=dot(cliffPos.xz,vec2(.83,.56));
      float crossDip=dot(cliffPos.xz,vec2(.56,-.83));
      float fold=sin(.046*strike+.013*crossDip)+.418*cos(.029*strike-.071*crossDip);
      float bedslope=.86*fold+.173*sin(.245*strike-.068*crossDip);
      vec2 uv=vec2(.87*cliffPos.x-.49*cliffPos.z+.29*cliffPos.y,
                  -.87*cliffPos.z-.49*cliffPos.x-.182*cliffPos.y)/13.32;
      vec2 reliefN;
      vec3 g=turfAt(uv,sward,map,reliefN);
      float chips=texture2D(map,vec2(p.x+.64*p.z,p.y-.31*p.x)*3.76,-.48).g;
      float spray=smoothstep(${seaY.toFixed(2)},${(seaY+3.43).toFixed(2)},cliffPos.y+chips*1.93);
      float layer=strike*.061+.258*cliffPos.y+.871*bedslope+.61*sin(.069*crossDip);
      float beds=texture2D(map,vec2(layer*.156,crossDip*.039+.024*cliffPos.y),-.55).r;
      float seam=texture2D(map,vec2(layer*.498+chips*.074,crossDip*.072+.043*cliffPos.y),-.49).g;
      float chalk=smoothstep(.308,.425,1.15*beds+.247*seam+.385*chips+.027*fold);
      float moss=clamp(vColor.g*.681+smoothstep(.685,.927,abs(cliffN.y))*.577
        +.182*(chips-.159)+.213*(beds-.171)-chalk*.571,0.,1.);
      float joint=smoothstep(.062,.252,dot(c,vec3(.227,.686,.087))+.27*chips);
      float cut=smoothstep(.121,.236,beds+.413*chips-.192*seam);
      float strata=smoothstep(.027,.151,abs(fract(layer+.426*chips)-.521));
      vec3 dry=mix(c,vec3(dot(c,vec3(.28,.56,.16))),.86)*vec3(1.853,1.844,1.888);
      dry*=(.782+.47*chips+.176*joint)*(.217+.783*spray);
      dry=mix(dry,dry*1.024+vec3(.034,.031,.027),chalk*spray);
      dry*=mix(vec3(.815,.911,1.01),vec3(1.067,1.01,.934),smoothstep(-1.,1.,fold));
      dry*=.342+.413*smoothstep(.068,.226,seam)+.264*cut+.568*strata;
      vec3 fresh=mix(max(vec3(.007),dry*1.17/(.916+.641*dry)-.016),g*vec3(.922,1.,.974),moss*spray);
      diffuseColor.rgb*=mix(fresh*max(.118,vColor.r),g*vec3(.757,.781,.706),vColor.b*smoothstep(.281,.794,abs(cliffN.y)));`)
      .replace('#include <color_fragment>', '')
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        vec3 planeN=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
        vec3 grassN=mat3(viewMatrix)*vec3(reliefN.x,0.,reliefN.y);
        normal=normalize(mix(normal,planeN,.923-.668*moss)+grassN*max(moss,vColor.b));
      `)
  }
  return material
}

// Isolated remnants of the same dipping beds as the mainland. Wave foam
// follows the foot of each rock, including the skerries around its base.
function stacks(scene,surface,foam,spray) {
  const rnd=rng(8621),rand=()=>2*rnd()-1
  const rocks=new Batch(),wash=new Batch(),burst=rng(3391)
  function stack(cx,cz,r,h,slant,offset){
    const N=26,rows=13
    const pts=[]
    for(let k=0;k<=rows;k++){
      const t=k/rows
      for(let j=0;j<=N;j++){
        const a=TAU*j/N
        const x=Math.cos(a),z=Math.sin(a)
        const seam=stone(3*x+offset-t*.39,2.67*z+offset+t*.74)
        const ledge=stone(x*7+2*t,z*7-3*t)
        const facet=1+.436*seam+.179*ledge
        const shoulder=Math.pow(1-t,.417+.198*stone(offset,5))*(1-.234*smooth(.47,.62,t+.139*seam))
        const X=cx+r*(.926*x*facet*shoulder+slant*t), Z=cz+r*(z*facet*shoulder+.26*t)
        const Y=seaY+h*(-.24+(1.14+(.24*ledge+.19*seam)*shoulder)*t+.141*x*shoulder)
        const b=rocks.vertices.length/3
        rocks.vertex([X,Y,Z],[.54+.253*seam+.156*ledge,.041,0],x,t)
        if(k&&j)rocks.index.push(b-N-2,b-N-1,b,b-N-2,b,b-1)
        if(!k&&j<N)pts.push([X,Z])
      }
    }
    const toe=(p,d)=>[cx+(p[0]-cx)*d,seaY+.14,cz+(p[1]-cz)*d]
    // The swell meets the weather side of the larger rocks head on.
    if(h>3.6)emit(spray,[cx+.571*r,seaY+.25,cz+.821*r],30,Math.min(3.2,h/3.4),burst,burst())
    for(let i=0;i<N;i++){
      const a=pts[i],b=pts[(i+1)%N]
      wash.quad(toe(a,1.94),toe(b,1.94),toe(b,.374),toe(a,.374),[1,1,1])
    }
  }
  for(const [s,q,r,h] of [[1233,111,4.25,2.94],[1272,143,6.5,3.77],[1495,367,15,13.72],
    [1464,386,7.5,4.4],[1548,367,11,9.84],[1694,488,13,7.1],[1814,233,9,8],
    [1519,135,9.7,6.7],[1514,102,5.2,3.9],[1531,232,14.4,6.3],[1554,288,10.6,9.44],
    [2024,188,9.5,11.2],[2056,227,6.8,6.4],[2153,357,12.5,9.4],[2110,290,6.3,5.7],[2023,199,6.6,4.31],[1998,156,4.17,3.03],
    [915,127,3.79,3.2],[809,76,4.3,3.75],[2244,493,14,8.4]]){
    const [x,,z]=point(s,-q-width(s))
    stack(x,z,r,h,.471+.253*stone(s,q),rnd()*100)
    for(let j=0;j<12;j++){
      const a=TAU*j/12,d=r*(.77+1.47*rnd()),size=.084+.45*rnd()**1.53
      stack(x+Math.sin(a)*d,z+Math.cos(a)*d,r*size,h*size*(.8+.44*rand()),.23+.29*rand(),rnd()*100)
    }
  }
  // The outer reefs follow the same coves as the far shore. The larger
  // stacks emerge first, with waves breaking over the lower shelves.
  for(let j=0;j<47;j++){
    const s=796*rnd(),[x,,z]=sound(s,.922)
    const r=4+16*rnd()**2
    stack(x+12*rand(),z+13+rand()*31,r,1.53+r*.481,.64,rnd()*100)
  }
  rocks.add(scene,surface,false,false)
  wash.add(scene,foam,false,false)
}

// Across the sound a low tongue of slate is visible first through
// the gap in the crest wall, then broadside beyond the turn.
function sound(s,u){
  const tip=smooth(0,35,s)*smooth(796,653,s)
  const gap=stone(s*.011,22)
  const band=stone(s*.042,u*.79)+.55*stone(s*.157,u*6)
  const crown=(17.24+9.54*bluff(s,114,89)+34*bluff(s,495,137)+6.79*gap+3.19*band)*tip
  const ridge=.46+.09*gap
  const d=Math.abs(u-ridge)/(u<ridge?ridge:1-ridge)
  const joint=stone(s*.113+u*.57,u*12)+.631*stone(s*.274,u*30)
  const fold=stone(s*.031-2.45*u,.007*s+u*.97)
  const shelf=smooth(.417+.17*fold,.886+.072*gap,d+.078*band+.037*joint)
  const cliff=smooth(.24,.638,d)
  const x=-314-s+band*4.604+cliff*(6.164*fold+2.423*joint)
  const z=-1676+.298*s+.14*crown+gap*53+(u-.5)*(193+44*gap)*Math.sqrt(tip)+band*9
    +cliff*(23*fold+5.328*joint)+36*bluff(s,153,38)-23*bluff(s,92,44)
  const y=seaY-4.46+crown*(1-.21*d-.757*shelf)+(1+1.47*cliff)*band
    +tip*cliff*(7.32*fold+4.42*joint)-9*smooth(.89,1,d)
  return [x,y,z,.462+.137*band+.098*joint+.173*fold,.286+.318*gap,smooth(.699,.401,d+.101*band+.213*fold)]
}
function headland(material){
  return new T.Mesh(grid(52,636,(b,u,v)=>{
    const [x,y,z,r,g,turf]=sound(v*796,u)
    b.vertex([x,y,z],[r,g,turf],u,v)
  }),material)
}

// Match rows by distance along the rock shelf. Adjacent sections can
// have very different widths on the side of a long headland.
function cliffFace(scene,material,start,n){
  const rock=new Batch()
  let last=0,previous=0,outer=0,step=0
  for(let k=0;k<=2*n;k++){
    const s=start+k*.5
    const high=toe(s),span=high-coast(s)
    const steps=Math.max(s>=1440&&s<=2304?86:45,Math.ceil(span/.86))
    const row=rock.vertices.length/3
    for(let j=0;j<=steps;j++){
      const u=j/steps,{pos,light,moss,turf}=crag(s,1-u)
      rock.vertex(pos,[light,moss,turf],u,k/(2*n))
    }
    if(k){
      let a=0,b=0
      while(a<previous||b<steps){
        const advance=a<previous&&(b===steps||outer-(a+.5)*step>=high-(b+.5)*span/steps)
        if(advance)rock.index.push(last+a,last+a+1,row+b),a++
        else rock.index.push(last+a,row+b+1,row+b),b++
      }
    }
    last=row;previous=steps;outer=high;step=span/steps
  }
  return rock.add(scene,material,false,false)
}

// A stream leaves each gully at the lip of the cliff and follows the
// rock to the tide. The strip shares the vertices of the face below it,
// so the water lies on every ledge without a separate survey.
function cascade(clock){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
    uniforms:{clock,...terrainDepth,...sunFilter},
    vertexShader:`uniform mat4 terrainMatrix;
      varying vec3 seaShadow,pos,slope;
      varying float shore,run;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        pos=p.xyz;run=1.-uv.x;shore=uv.y;slope=normal;
        seaShadow=.5+.5*(terrainMatrix*p).xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:currents+cloudLight+`
      varying vec3 slope;
      varying float run;
      void main(){
        float steep=smoothstep(.25,.85,1.-abs(normalize(slope).y));
        float across=2.*shore-1.;
        float fallen=14.*run-.55*pos.y;
        // The channel wanders between the joints. Water sheets over the
        // ledges, then parts into falling strands wherever the rock drops,
        // and the wet slate shows through the gaps between them.
        float bed=value(vec2(2.*across+.05*fallen,.11*fallen));
        float wander=.7*(value(vec2(.07*fallen,3.1))-.5);
        float reach=.3+.22*bed+.08*(value(vec2(9.*across,.7*fallen))-.5);
        float body=1.-smoothstep(.45*reach,reach,abs(across-wander));
        float strand=value(vec2(9.*across+.6*bed,.5*fallen-3.1*clock));
        float thread=value(vec2(21.*across,1.1*fallen-5.3*clock));
        float lace=value(vec2(5.*across,2.3*fallen-2.2*clock));
        float white=smoothstep(.36,.7,.6*strand+.4*thread+.22*steep)*(.3+.7*steep)
          +.4*(1.-steep)*smoothstep(.55,.8,lace);
        float a=body*(.24+.72*white)*smoothstep(0.,.03,run);
        // Smooth water on a ledge mirrors the sky above the cliff.
        vec3 c=mix(vec3(.1,.15,.18),vec3(1.42,1.594,1.769),white);
        c*=mix(vec3(.416,.515,.673),vec3(1.),daylight()*sunshine(pos));
        float mist=smoothstep(236.,1217.,length(pos-cameraPosition));
        gl_FragColor=vec4(mix(c,vec3(.54,.702,.843),mist*.819),a);
      }`
  })
}
// The deepest notches in the lip are the mouths of the streams.
function falls(scene,clock){
  const mouths=[]
  for(let s=1200;s<END-40;s+=.5){
    const depth=erosion(s,coast(s))
    const near=mouths.find(m=>Math.abs(m.s-s)<60)
    if(near){if(depth>near.depth)Object.assign(near,{s,depth})}
    else if(depth>1.4)mouths.push({s,depth})
  }
  const water=cascade(clock),haze=new Batch(),random=rng(5519)
  for(const {s} of mouths){
    const strip=cliffFace(scene,water,s-2,4)
    strip.renderOrder=1
    for(const r of [.55,1]){
      const [x,y,z]=crag(s,r).pos
      emit(haze,[x,Math.max(y,seaY)+.4,z],14,r<1?.7:1.3,random)
    }
  }
  drift(haze.add(scene,fallMist(clock),false,false),12)
}

export function shoreline(scene,maps,clock){
  const rock=slate(maps),surf=breaker(clock)
  scene.add(ocean(clock,maps.sky),headland(rock))
  const spray=new Batch()
  stacks(scene,rock,surf,spray)
  drift(spray.add(scene,seaSpray(clock),false,false),16)
  falls(scene,clock)
  const random=rng(70813)
  const wet=new T.MeshStandardMaterial({map:maps.cliff,color:0x84878a,roughness:.594})
  const forms=[]
  for(let i=0;i<4;i++){
    const g=new T.IcosahedronGeometry(1,2)
    const pos=g.attributes.position
    for(let j=0;j<pos.count;j++){
      const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j)
      const k=.8+.19*Math.sin(8.7*x+3*y+3*i+z)*Math.sin(5.1*z-3.7*y+i)
      pos.setXYZ(j,x*k+.46*y,Math.min(.67+.11*i,y*k+.53*x),z*k)
    }
    g.computeVertexNormals()
    forms.push(g)
  }
  for(let s0=432;s0<END-1;s0+=72){
    const n=Math.min(END-s0,72)
    cliffFace(scene,rock,s0,n)
    const surfline=grid(9,n*2,(b,u,v,j,k)=>{
      const s=s0+k*.5
      const reach=32+14*stone(.07*s,26)+4.54*Math.sin(s*.231)+12*stone(.019*s,58)+6*stone(.267*s,8)
      const [x,,z]=point(s,-width(s)-toe(s)+12-(1-u)*(reach+12))
      b.vertex([x,seaY+.157,z],[1,1,1],v,u)
    })
    scene.add(new T.Mesh(surfline,surf))
    const wash=new Batch()
    for(let variant=0;variant<4;variant++){
      const stones=new T.InstancedMesh(forms[variant],wet,37)
      for(let j=0;j<37;j++){
        const s=s0+.5*Math.floor(random()*2*n)
        const shelf=random()**3*(11+23*(1+stone(s*.029,74)))
        const [x,,z]=point(s,-width(s)-toe(s)+7-shelf)
        const turns=.81+random()*.44
        const h=.28+random()**3*(3.42+2.13*stone(s*.033,9))+(j===0&&variant===2?3.3:0)
        const matrix=new T.Matrix4().makeRotationFromEuler(new T.Euler(.31*random(),turns,.29*random()))
        matrix.scale(new T.Vector3(h*1.31,h*.79,h*1.66)).setPosition(x,seaY-h*(.14+.31*random()),z)
        stones.setMatrixAt(j,matrix)
        stones.setColorAt(j,color(0xd9d5d2).multiplyScalar(.66+random()*.69))
        const rim=(a,d)=>[x+h*Math.cos(a)*d,seaY+.115,z+h*Math.sin(a)*d]
        for(let i=0;i<9;i++){
          const a=i*TAU/9,next=a+TAU/9
          wash.quad(rim(a,2.084),rim(next,2.084),rim(next,.29),rim(a,.29),[1,1,1])
        }
      }
      scene.add(stones)
    }
    wash.add(scene,surf,false,false)
  }
}

