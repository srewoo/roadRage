export const FINISH = 1870
export const CREST = 585.5
export const BRAKE_BOARD = 708
export const TURN_IN = 810
export const BEND_EXIT = 1013
export const SUMMIT_WALL_END = 630.12
export const summitGap = [586.94,590.74]
export const END = FINISH + 950
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const mix = (a, b, t) => a + (b - a) * t
export const damp = (x, y, rate, dt) => mix(x,y,1-Math.exp(-dt*rate))
export function smooth(a,b,x) {
  const t = clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}
export function rng(seed) {
  return () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
}

// Centreline parametrised by plan distance, in metres. Positive bends turn right.
// Beyond the coastal bend the road runs through five corners of rising
// severity: a flat kink, a left to lift for, a braking right, a medium
// left and a second braking right before the run to the line.
export function curvature(s) {
  return .00063 * Math.cos((s-12)*.020) * (.28+.72*smooth(0,55,s)) * smooth(520,390,s)
    + .00031 * Math.sin(s*.036) * smooth(440,330,s)
    + (smooth(808.82,866.82,s)-smooth(898.18,962.18,s))/105
    + 2*.00097 * (smooth(1093,1191,s)-smooth(1192,1290,s))
    - 3*.00109 * (smooth(1192,1290,s)-smooth(1324,1429,s))
    + 4.5*.00123 * (smooth(1320,1416,s)-smooth(1453,1567,s))
    - 3*.00129 * (smooth(1451,1573,s)-smooth(1595,1716,s))
    + 4*.00124 * (smooth(1602,1728,s)-smooth(1747,1865,s))
    - .00097 * (smooth(1740,1857,s)-smooth(1903,2030,s))
    + .00118*smooth(1960,2120,s)
}

// Integral of a smooth change in gradient, continuous through both joins.
function shoulder(s,a,b) {
  const t=clamp((s-a)/(b-a))
  return (b-a)*t*t*t*(1-.5*t)+Math.max(0,s-b)
}

// The far side of the brow falls away on a constant radius.
function fall(s,a,b) {
  const d=clamp(s-a,0,b-a)
  return .5*d*d/(b-a)+Math.max(0,s-b)
}

// Centres and half-lengths of the three stretches of new chip seal.
// Both the tyre model and the surface material follow these joins.
export const resurfaced=[[1201.3,22.75],[1506.4,34.71],[1706.5,14.82]]
// Reinstated service crossings. Station, inspection cover offset, skew
// across the lane and settlement in metres. Index by metre because both
// the road mesh and every tyre sample use the same survey.
const crossings=[]
for(const cut of [[13.7,-1.63,.076,.0034],[78.6,1.38,-.14,.0057],[153.1,-1.17,-.209,.0043],
  [203.5,2.12,.165,.0039],[278.2,-2.28,.104,.0058],[364.7,.92,-.095,.0037],[448.2,-1.37,.27,.0053],
  [537.3,2.39,-.116,.0033],[747.9,-2.59,.151,.0038],[829.1,1.6,-.18,.0046],
  [977.2,-2.44,.132,.0042],[1135.4,1.97,.189,.0045],[1314.8,-2.47,-.24,.0057],
  [1436.3,2.1,-.061,.0047],[1618.9,-1.62,-.118,.0054],[1788.1,2.4,.206,.0038],[1840.6,-1.93,-.047,.0049]]){
  for(let i=Math.floor(cut[0])-10;i<cut[0]+10;i++)crossings[i]=cut
}
export const crossingAt=s=>crossings[Math.floor(s)]
// Short wavelengths go through the tyres and the two ends of the
// suspension. Keep them out of the grade used for gravity and grip.
export function roadRelief(s,x){
  const cut=crossingAt(s)
  const d=cut?s-cut[0]+cut[2]*x:0
  const dip=cut?cut[3]*(.31*smooth(3.4,0,Math.abs(d+3.7))-smooth(2.82,0,Math.abs(d))):0
  const wear=.68+.27*Math.sin(s*.087+.69*x)+.19*Math.cos(s*.043-x*1.35)
  const chatter=.00187*Math.sin(s*.892+x)+.00117*Math.cos(s*1.53-x*.72)
  const swell=.00314*Math.cos(.407*s+.632*x)+.00238*Math.sin(.296*s-x)
  return (dip+wear*(swell+chatter))*smooth(4.2,2.79,Math.abs(x))
}
function roadworks(s) {
  if(s<1135||s>1765)return 0
  let d=Infinity
  for(const [centre,half] of resurfaced)d=Math.min(d,Math.abs(centre-s)-half)
  // The new course sits 9 mm proud of the old asphalt. The surface
  // approaching either end has settled in shallow transverse waves.
  return .009*smooth(4,-4,d)-.005*smooth(15,4,Math.abs(d-6))
    +smooth(42,6,Math.abs(d))*(.0041*Math.cos(.551*s-.63)+.00287*Math.sin(.456*s+.33))
}

export function elevation(s) {
  // Rounded crown with a steep approach and a falling landing.
  const d = s-CREST
  return roadworks(s) -13.108 + .06562*s - .334*smooth(39,-8,s)
    - .00208*(shoulder(s,227,381)-shoulder(s,437,545))
    + .024293*shoulder(s,40,146)
    + .020412*shoulder(s,344,421)
    + .0132743*shoulder(s,344.648,464.648)
    - .080293*shoulder(s,395,587)
    - .0133063*shoulder(s,486.581,588)
    // Shorten the climb and steepen the last approach, keeping the
    // overall rise as far as the braking zone unchanged.
    + .067*(shoulder(s,503,577)-shoulder(s,658,773))
    - .023972477*(shoulder(s,161,289)-shoulder(s,658,773))
    - .05*shoulder(s,CREST-4,CREST+4)
    + .032*shoulder(s,CREST+16,CREST+32)
    - .108*fall(s,CREST+39,CREST+118)
    + .07*shoulder(s,705,773)
    - .057*shoulder(s,790,898)
    - 0.017997437*shoulder(s,724.971,838.971)
    + 0.046997437*shoulder(s,717,924)
    // Ease the descent at the apex where the lane crosses a shelf.
    + .095*(shoulder(s,801,867)-shoulder(s,888,954))
    - .0442*(shoulder(s,746,814)-shoulder(s,941,993))
    + 0.055 * Math.max(0,s-996) * smooth(940,1260,s)
    + (1.35*Math.sin(s*.021) + .47*Math.sin(s*.034+.2))*smooth(516,306,s)
    - 5.96*smooth(1130,1299,s)*smooth(1570,1316,s)
    + (2.1*Math.cos(s*.011) + 1.4*Math.sin(s*.016))*smooth(1180,1430,s)
    + (1.5*Math.cos(.0201*(s-1279))-.645*Math.cos(.0154*(s-1623)))*smooth(1070,1230,s)*smooth(1950,1790,s)
    + (.129*Math.sin(.049*s+.83)+.078*Math.cos(.074*s))*smooth(1054,1203,s)
    + (.014*Math.sin(.157*s) + .003*Math.cos(s*.313))*smooth(111,174,Math.abs(d))
}
// A shallow dip and a raised join in the left lane change the
// departure angle. The line near the centre runs over a smoother crown.
const lip = (s,x) => .109*smooth(-.413,-1.316,x)*(
  smooth(CREST-5.995,CREST-.805,s)*smooth(CREST+21,CREST+6,s)
  -.44*smooth(CREST-26,CREST-5.995,s)*smooth(CREST+18,CREST+4,s))
// The old coast lane has settled either side of a resurfaced trench.
// Both axles follow these centimetre-scale hollows in the rendered road.
function repair(s,x){
  if(s<1024||s>1066||x>=0)return 0
  const long=smooth(1024,1034,s)*smooth(1066,1057,s)
  const hollow=Math.sin(.441*(s-1044.6))*.0093+.0033*Math.sin(.612*(s-1044.8))
  return long*smooth(0,-.81,x)*smooth(-3.4,-1.95,x)*hollow
}
// The old verge rises to meet the wall near the brow, then drains
// outwards once the wall ends and the road falls towards the coast.
function runoff(s,x){
  if(x>=-.55||s<=588||s>=697)return 0
  return .173*smooth(-1.42,-3.82,x)*smooth(616,645,s)*smooth(697,668,s)
    -.197*smooth(-.826,-3.693,x)*smooth(588,617,s)*smooth(646,617,s)
}
export const surfaceY=(s,x=0)=>elevation(s)+lip(s,x)+repair(s,x)-runoff(s,x)
// Sample along the actual path of the tyres when crossing a raised strip.
export const grade = (s,x=0,dx=0) => (surfaceY(s+.705,x+.705*dx)-surfaceY(s-.705,x-.705*dx))/1.41
// The opening, fence, gravel and interrupted edge marking use one survey.
// The second component is the direction the track turns behind the gate.
const uphillGates=[[1179,1],[1431,-1],[1484.28,-1],[1708,1]]
const coastGates=[[1194.18,-1],[1330,1],[1569,1]]
export const gates=side=>side>0?uphillGates:coastGates
export function fieldTrack(s,side,d){
  if(s<1162||s>1732||d>18)return 0
  for(const [gate,dir] of gates(side)){
    const offset=s-gate
    if(Math.abs(offset)>19)continue
    const turn=dir*.058*Math.max(0,d-2)**2
    return smooth(3.29+.515*smooth(2,0,d),1.94,Math.abs(offset-turn))*smooth(side>0?16:13,5,d)
  }
  return 0
}
// Start, end and setback of the village terraces and their footways.
const left=[[31,57.4,4.826],[64,96,4.33],[128,156,5.33],[164,189,4.82],[205,227,4.97],[233,259,5.93],[282,313,6.8],[346,383,4.7],[420,461,6.7]]
const right=[[54,84,7.42],[113,138,4.39],[144,166,5.76],[183,211,4.21],[248,282,4.25],[304,350,5.2],[385,426,6.4]]
export const terraces=side=>side<0?left:right

// The race and the scenery share the narrowest parts of the verge.
export const airFences=[[-27,-1,5,.184],[181,-1,2,.177],[245,1,3,.286],
  [390,-1,3,.188],[811,-1,13,.51],[846,-1,9,.48],[875,-1,6,.586],[926,-1,7,.553],
  [1104,1,4,.672],[1570,1,3,.458],[1829,-1,9,.541],[1853,1,7,.214],[1874,-1,8,.524]]
export const boards=[BRAKE_BOARD-50,BRAKE_BOARD,BRAKE_BOARD+50,TURN_IN,843,868,921,946]
// Distance to turn-in and chevrons for the two braking corners on the
// coast. They stand on the seaward verge, the outside of both corners.
export const coastBoards=[[1300,'100'],[1350,'50'],[1395,'>'],[1420,'>'],[1630,'100'],[1680,'50'],[1715,'>'],[1740,'>']]
export const poles=[10.83,44.6,80.24,132,166.86,214.4,250.9,283.32,324.9,359.36,398.21,441.1,482,529.55,560.36,583.35,602.2,630.36,660.25,734]
export const poleOffset=s=>s===630.36?.743:s===602.2?1.525:.54
export const farmPoles=[1079,1131,1170,1216,1251,1296,1330,1377,1417,1462,1497,1545,1592,1632,1678,1715,1756,1802,1841,1880,1916]
export const serviceDrops=[[30.92,44.6],[66,80.24],[176,166.86],[461,441.1]]
export const crowds=[[-18.39,-1,13,'wall'],[18.698,-1,9,'open'],[34.41,-1,6,'paving'],[86,1,17,'wall'],[190,-1,17,'open'],
  [266,-1,12,'wall'],[285,1,9,'open'],[372,1,11,'wall'],[407,-1,7,'wall'],
  [477,1,5,'wall'],[548,-1,5,'bank'],[562,1,4,'open'],[642,1,4,'bank'],[721,-1,6,'fence'],
  [995,-1,9,'fence'],[1105,1,4,'bank'],[1214,-1,7,'fence'],[1280,1,6,'bank'],
  [1568,1,3,'bank'],[1687,-1,11,'fence'],
  [1834,-1,21,'fence'],[1851,1,15,'wall'],[1862,-1,15,'fence'],[1877,1,12,'wall']
].map(([s,side,n,area])=>{
  const group={s,side,n,area}
  if(area==='open'||area==='paving'){
    const count=Math.ceil(n*.705/2.33)
    group.rails={start:s-.5*(2.33*count-.679*(n-1)),count}
  }
  return group
})

// Walls, kerbs, paint and tyre limits share the same road survey.
export function width(s){
  const main=3.12+.42*smooth(460,660,s)+.08*Math.sin(s*.04)
  const village=smooth(5,31,s)*smooth(481,406,s)
  const lane=smooth(661,777,s)
  const narrow=.058*Math.cos(.117*s)+.125*Math.sin(.053*s)+.119*Math.cos(.029*s)
  const layby=.317*smooth(1022,1058,s)*smooth(1109,1081,s)
    +.258*smooth(1249,1284,s)*smooth(1311,1299,s)+.264*smooth(1730,1756,s)*smooth(1783,1765,s)
  const pinch=.704*smooth(819,867,s)*smooth(936,893,s)+.29*patch(s,1149,1161,19)
    +.324*patch(s,1397,1415,22)+.218*patch(s,1529,1552,16)+.256*patch(s,1613,1647,18)
    -.359*patch(s,1192,1197,13)-.434*patch(s,1481,1488,13)-.158*patch(s,1706,1726,17)
  return main+(village*.78+lane)*narrow+.061*village+layby+.075*lane*Math.sin(.016*s)-pinch
}
// The verges, fence openings and masonry all sample the same wall runs.
export function* boundaries(side){
  const ranges=side<0?[[-49,-6.5],[12.48,16.88],[26.9,30.37],[57.8,62],[97,126],[128,146],[148,168],[171,186],[263,295],[298,317],[320,345],[391,427],[429,452],[454,470],[472,summitGap[0]],[summitGap[1],SUMMIT_WALL_END]]:
    [[-51,3.39],[4.31,9.93],[11.02,43],[48,62],[64,78],[81,111],[165,182],[215,245],[295,303],[310,323],[326,345],[360,397],[399,416],[419,440],[442,529],
      [711,755],[790,BEND_EXIT],[1054,1172],[1184,1270],[1282,1422],[1510,1650],[1740,2260]]
  for(const [start,end] of ranges)yield [start,end,side>0&&start>1000?.754:side<0&&start>470?1.435:1.054+.063*Math.sin(start)]
}
// Gaps in the gorse above the lower courses on the bend.
export const cutback=s=>smooth(851,869,s)*smooth(915,893,s)
function patch(s,from,to,blend) {
  return smooth(from-blend,from,s)*smooth(to+blend,to,s)
}
export function wallEdge(s,side){
  const inside=side===1?smooth(765,839,s)*smooth(1004,942,s):0
  const drift=.067*Math.sin(s*.25)+.046*Math.sin(s*1.09)
  const edge=.377+drift-.25*inside+.016*cutback(s)
  // Walls turn back from the lane at passing places and repaired lengths.
  const recess=.43*patch(s,483,507,6)+.314*patch(s,582,601,4)+.279*patch(s,701,716,6)+.261*patch(s,630,636,10)
    +.463*patch(s,871,875,4)+.132*patch(s,886,905,5)+.273*patch(s,937,945,3)+1.158*patch(s,1103,1127,14)
    +.86*patch(s,1248,1262,8)+1.117*patch(s,1328,1344,11)
    +1.315*patch(s,1568,1576,8)+.664*patch(s,1750,1813,12)
  const country=smooth(986,1052,s)
  const bank=country*(.292+.291*Math.sin(.071*s)+.178*Math.cos(.173*s)+.295*Math.sin(.037*s))
  return width(s)+Math.max(.103,edge+bank+recess)
}

// Start, end and usable width beyond the asphalt, measured to the
// near face of each obstacle. Only consulted when a bike runs wide.
function obstacles(side){
  const spans=[]
  for(const [s,edge,n,d] of airFences)if(side===edge)spans.push([s,s+n*2.05,d-.035])
  for(const {side:edge,rails} of crowds)if(side===edge&&rails)spans.push([rails.start,rails.start+rails.count*2.33,.334])
  for(const s of boards)if(side<0||s<TURN_IN)spans.push([s-.15,s+.15,s<TURN_IN?.13:.39])
  if(side<0)for(const [s] of coastBoards)spans.push([s-.15,s+.15,.39])
  if(side>0){
    for(const s of poles)spans.push([s-.24,s+.24,poleOffset(s)-.24])
    for(const s of farmPoles)spans.push([s-.24,s+.24,wallEdge(s,1)+.62-width(s)-.24])
  }else{
    for(const [s] of serviceDrops)spans.push([s-.24,s+.24,.566-.24])
  }
  return spans
}
const leftObstacles=obstacles(-1),rightObstacles=obstacles(1)
export const vergeObstacles=side=>side<0?leftObstacles:rightObstacles

// Low field boundary on the exposed stretch of the summit.
export const sill=s=>smooth(579,587,s)*smooth(604,591,s)
export function wallTop(s,h){
  const wear=.061*Math.sin(s*.49)+.089*Math.sin(s*.183)+.037*Math.sin(2.04*s)+.048*Math.cos(.891*s)
  const renew=-.264*patch(s,609,631,6)-.624*sill(s)+.137*cutback(s)-.295*patch(s,863,882,4)-.242*patch(s,874,877,2)+.115*patch(s,881,882,2)-.379*patch(s,886,901,4)
    -.118*patch(s,1067,1088,6)+.176*patch(s,1089,1129,4)
    -.218*patch(s,1227,1254,8)+.235*patch(s,1304,1325,8)
    -.245*patch(s,1351,1377,5)+.36*patch(s,1384,1403,3)
    -.309*patch(s,1520,1544,7)+.291*patch(s,1594,1633,4)
    -.224*patch(s,1761,1777,5)+.319*patch(s,1801,1826,3)
  return Math.max(.476,h+wear+renew)
}

export const bank = (s,x=0) => .025*Math.sin(.016*s)-curvature(s)*6
  +(runoff(s,x-.05)-runoff(s,x+.05))/.1
export const camber = (s,x) => x*bank(s)-.004*x*x
export const seaY = -2.75
const xs=[], zs=[], angles=[]
for(let i=0, x=0, z=0, a=0; i<=END+250; i++) {
  const s=i-125
  xs.push(x); zs.push(z); angles.push(a)
  const da=curvature(s+.5)
  x+=Math.sin(a+da*.5)
  z-=Math.cos(a+da*.5)
  a+=da
}
export function heading(s) {
  const k = clamp(s+125,0,angles.length-2), i = k|0
  return mix(angles[i],angles[i+1],k-i)
}
export function point(s,x=0,h=0) {
  const k = clamp(s+125,0,angles.length-2),i = k|0
  const a = mix(angles[i],angles[i+1],k-i)
  return [mix(xs[i],xs[i+1],k-i)+x*Math.cos(a),
    surfaceY(s,x)+h+camber(s,clamp(x,-3.8,3.8)),
    mix(zs[i],zs[i+1],k-i)+x*Math.sin(a)]
}
