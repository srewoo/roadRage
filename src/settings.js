// Player options. Stored per browser; every value has a safe default so a
// blocked or corrupted store can never stop the game from starting.
const KEY='roadRage:options'
export const titles={ride:'Handling',event:'Event',distance:'Distance',difficulty:'Difficulty',bike:'Bike',assist:'Stability',colour:'Colour',camera:'Camera',graphics:'Graphics',light:'Light',sound:'Sound'}
export const labels={
  ride:{arcade:'Arcade',sim:'Simulation'},
  event:{single:'Single race',series:'Championship',free:'Free ride'},
  distance:{sprint:'Sprint',laps:'3 laps'},
  difficulty:{rookie:'Easy',pro:'Normal',legend:'Hard'},
  bike:{superbike:'Superbike 1000',supersport:'Supersport 600',open:'Open 1100'},
  assist:{on:'Assisted',off:'Raw'},
  colour:{cobalt:'Cobalt',crimson:'Crimson',green:'Racing green',amber:'Amber',pearl:'Pearl',graphite:'Graphite'},
  camera:{helmet:'Helmet',wide:'Helmet wide',steady:'Level horizon',low:'Behind the screen'},
  graphics:{fast:'Fast',balanced:'Balanced',cinematic:'Cinematic'},
  light:{day:'Day',dusk:'Dusk'},
  sound:{on:'On',off:'Off'}
}
export const hints={
  ride:{arcade:'Three lanes, a calmer pace. Left and right change lane, the bike slows itself for corners',sim:'Full speed. You steer, brake and hold every line yourself'},
  event:{single:'One run to the flag',series:'Three rounds for points. The field gets faster',free:'The road to yourself. Falls cost time, never the run'},
  distance:{sprint:'One run, about 32 seconds',laps:'Three runs back to back, places carried over'},
  assist:{on:'Traction control, calmer steering, eased off the verge',off:'No rider aids'},
  difficulty:{rookie:'Limited to 210 km/h, slows itself for corners, lighter steering, slower rivals',pro:'Full speed. You brake for the corners',legend:'Rivals brake later and corner faster'},
  bike:{superbike:'The all-rounder',supersport:'Less power, quicker to turn, more grip',open:'More power, slower to turn'},
  graphics:{fast:'Smoothest. Slightly softer picture, shadows and reflections refresh on alternate frames',balanced:'Full sharpness. Reflections refresh on alternate frames',cinematic:'Every reflection, every frame'},
  light:{day:'Afternoon sun',dusk:'After sunset. Lamps lit, fireflies over the verges'}
}
export const choices=Object.fromEntries(Object.entries(labels).map(([key,map])=>[key,Object.keys(map)]))
export const options=Object.fromEntries(Object.entries(choices).map(([key,list])=>[key,list[0]]))
options.difficulty='pro'
export const defaults=Object.freeze({...options})

export function sanitize(stored){
  const clean={}
  for(const key in choices){
    const value=stored?.[key]
    clean[key]=choices[key].includes(value)?value:defaults[key]
  }
  return clean
}
export function loadOptions(storage=globalThis.localStorage){
  try{Object.assign(options,sanitize(JSON.parse(storage.getItem(KEY))))}catch{}
  return options
}
export function setOption(key,value,storage=globalThis.localStorage){
  if(!choices[key]?.includes(value))return false
  options[key]=value
  try{storage.setItem(KEY,JSON.stringify(options))}catch{}
  return true
}
// Step to the neighbouring choice, wrapping at either end.
export function cycle(key,direction=1){
  const list=choices[key],i=list.indexOf(options[key])
  return list[(i+direction+list.length)%list.length]
}

// Rival pace relative to the tuned field.
const pace={
  rookie:{power:.93,corner:.955,brake:9,top:57.2,ease:.97},
  pro:{power:1,corner:1,brake:0},
  legend:{power:1.035,corner:1.022,brake:-3}
}
// Power, roll response and tyre grip relative to the reference machine.
const machines={
  superbike:{power:1,roll:1,grip:1},
  supersport:{power:.9,roll:1.14,grip:1.035},
  open:{power:1.07,roll:.9,grip:.985}
}
export const paints={cobalt:'#0037cc',crimson:'#b00818',green:'#0b5a2b',amber:'#e27a05',pearl:'#e9e6dc',graphite:'#26282d'}
// The easy setting also restricts the player's machine.
// Arcade riding caps everyone well below race pace and starts the grid
// slower. The field keeps its order of difficulty under the same cap.
const calm={rookie:46,pro:47.5,legend:48.4}
export const arcade=()=>options.ride==='arcade'
export const raceSetup=()=>arcade()?{bike:machines[options.bike],
  rivals:{...pace[options.difficulty],top:calm[options.difficulty],ease:.97},
  laps:options.distance==='laps'?3:1,limit:{top:47.2,ease:1},launch:.72,arcade:true}
  :{bike:machines[options.bike],rivals:pace[options.difficulty],laps:options.distance==='laps'?3:1,
  ...(options.difficulty==='rookie'?{limit:{top:58.3,ease:1}}:{})}

// Balanced refreshes the reflection probes on alternate frames and keeps
// the close-range fairing probes for bikes near the camera. Cinematic
// re-renders every probe on every frame.
// Fast draws three quarters of the pixels each way, skips the close-range
// fairing probes and redraws the sun's shadow cascades on alternate frames.
const budgets={cinematic:{amortise:false,fairingRange:Infinity,scale:1},balanced:{amortise:true,fairingRange:22,scale:1},
  fast:{amortise:true,fairingRange:0,scale:.75,staggerShadows:true}}
export const renderBudget=()=>budgets[options.graphics]
// Field of view scale, share of head roll kept, and eye offset in metres.
const views={
  helmet:{fov:1,roll:1,shake:1,y:0,z:0},
  wide:{fov:1.17,roll:1,shake:1,y:0,z:0},
  steady:{fov:1,roll:.3,shake:0,y:0,z:0},
  low:{fov:1.06,roll:1,shake:1,y:-.075,z:-.05}
}
export const cameraView=()=>views[options.camera]
