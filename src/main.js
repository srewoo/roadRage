import * as T from 'three'
import {cameraRig, textures} from './render.js'
import {lightCourse} from './daylight.js'
import {shareStaticBuffers} from './geometry.js'
import {newRace, rollingStart, practiceStart, freeRide, rollIn, rollOut, step, STEP} from './race.js'
import {personalBest,feedback,braking} from './results.js'
import {landscape} from './landscape.js'
import {village} from './village.js'
import {vegetation} from './vegetation.js'
import {motorcycles} from './bikes.js'
import {audio} from './sound.js'
import {keyMap,readControls,readPad,touchSteer} from './controls.js'
import {createHUD} from './hud.js'
import {newSeries,roundSetup,scoreRound,classify,table,roundFormat,ROUNDS} from './championship.js'
import {FINISH} from './track.js'
import {recorder,delta,loadSplits,saveSplits,deltaText} from './delta.js'
import {options,loadOptions,setOption,cycle,titles,labels,hints,paints,raceSetup,arcade} from './settings.js'
import {laneRider} from './arcade.js'

const $=s=>document.querySelector(s)
const input={gas:0,brake:0,steer:0,kick:false}
// A kick is a single action. Hand it to exactly one physics step.
let kickQueued=false
// Track bindings separately so releasing an arrow key or a thumb
// cannot release a second binding still held on the same control.
const held=new Map()
const arrows=document.querySelectorAll('#touch button')
let pad, padIndex=-1, usingPad=false
loadOptions()
// Remember the machine a run was set on. Each class keeps its own best.
let series=null
function grid(practice){
  let setup=raceSetup()
  const round=!practice&&options.event==='series'
  if(round){
    if(!series||series.done)series=newSeries()
    setup=roundSetup(series,setup)
  }
  const free=!practice&&options.event==='free'
  const r=practice?practiceStart(setup):free?freeRide(setup):rollingStart(setup)
  r.machine=options.bike
  r.kind=(practice?'bend':free?'free':'race')+(r.laps>1?':x'+r.laps:'')+(options.bike==='superbike'?'':':'+options.bike)+(arcade()?':arcade':'')
  r.round=round?series.round:0
  // Three falls are survivable in a race and any number on a free ride.
  // Bend practice keeps its instant verdict.
  r.recover=practice?0:free?99:3
  r.assist=options.assist==='on'?1:0
  splits=practice?null:recorder()
  bestSplits=practice?null:loadSplits(r.kind)?.at
  seen={kicks:0,misses:0,shoves:0,remounts:0,lap:0}
  return r
}
// Arcade handling turns steering presses into lane changes.
const lanes=laneRider()
let splits=null,bestSplits=null,seen={kicks:0,misses:0,shoves:0,remounts:0,lap:0},toastUntil=0
// Call out what just happened: the physics only keeps counters.
const notices={kicks:'Kick landed',misses:'Missed',shoves:'Shoved back',remounts:'Crashed'}
function announce(now){
  const toast=$('#toast')
  for(const k in notices){
    if(race[k]>seen[k]){
      toast.textContent=k==='remounts'&&race.recover<10?'Crashed  /  '+(race.recover-race.remounts)+' left':notices[k]
      toast.dataset.kind=k
      toast.hidden=false
      toastUntil=now+1300
      if(k==='remounts')flash()
    }
    seen[k]=race[k]
  }
  // The cut back to the village: cover it, and never blend across it.
  if(race.lap>seen.lap){
    toast.textContent=(race.lap===race.laps-1?'Final lap':'Lap '+(race.lap+1)+' of '+race.laps)+'  /  '+race.lastLap.toFixed(2)+' s'
    toast.dataset.kind='lap'
    toast.hidden=false
    toastUntil=now+2200
    flash()
  }
  seen.lap=race.lap
  if(!toast.hidden&&now>toastUntil)toast.hidden=true
  const laps=$('#hud .lapcount')
  laps.hidden=race.laps<2
  const text='Lap '+(race.lap+1)+' / '+race.laps
  if(!laps.hidden&&laps.textContent!==text)laps.textContent=text
}
function flash(){
  document.body.classList.remove('remount')
  void document.body.offsetWidth
  document.body.classList.add('remount')
  remember()
}
function showDelta(){
  const node=$('#hud .delta')
  if(!splits){node.hidden=true;return}
  const progress=race.lap*FINISH+race.player.s
  splits.add(progress,race.time)
  const d=delta(splits.at,bestSplits,progress)
  node.hidden=d===null
  if(d===null)return
  const text=deltaText(d)
  if(node.textContent!==text)node.textContent=text
  node.dataset.sign=d<0?'ahead':'behind'
}
// Points are awarded once, when the round ends. Restarting before that
// reruns the round; afterwards the result stands.
function showSeries(){
  const list=$('#series'),scoring=mode==='end'&&race.round>0&&!!series
  list.hidden=!scoring
  if(!scoring)return
  if(!race.scored){
    scoreRound(series,classify(race))
    race.scored=true
  }
  list.replaceChildren()
  for(const {number,points,last} of table(series)){
    const row=document.createElement('li')
    row.dataset.number=number
    const label=document.createElement('strong')
    label.textContent=number?'No. '+number:'You'
    const gain=document.createElement('small')
    gain.textContent='+'+last
    const total=document.createElement('span')
    total.textContent=points+' pts'
    row.append(label,gain,total)
    list.append(row)
  }
}
let race=grid(),mode='loading',dirty=true,then=0,bank=0,coasting=false
// Present a pose between the last two 180 Hz physics ticks. A high-refresh
// display can otherwise alternate between one and two steps of travel.
const previous=newRace(), pose=newRace()
const poseKeys=['head','buffet','reach','lift','following','look','bump','time','sight','horizon','tilt','sway']
function remember(){
  for(const [i,b] of race.riders.entries())Object.assign(previous.riders[i],b)
  for(const k of poseKeys)previous[k]=race[k]
}
function interpolate(){
  const t=bank/STEP
  for(const k of poseKeys)pose[k]=previous[k]+t*(race[k]-previous[k])
  for(const [i,b] of race.riders.entries()){
    const a=previous.riders[i],out=pose.riders[i]
    for(const k in b)out[k]=a[k]+t*(b[k]-a[k])
    out.gear=b.gear
    out.position=b.position
  }
  return pose
}
const frontages=[]
const audioEngine=audio(frontages)
const progress=$('progress')
const countdown=$('#countdown')
const count=$('#count')
const coach=$('#coach')
const cue=$('#coach span')
const updateHUD=createHUD($('#hud'))
const hudToggle=$('#hud-toggle')
function showHUD(visible){
  document.body.toggleAttribute('data-clean',!visible)
  hudToggle.setAttribute('aria-pressed',String(visible))
}
function toggleHUD(){
  const visible=document.body.hasAttribute('data-clean')
  showHUD(visible)
  try{localStorage.setItem('roadRage:hud',visible?'on':'off')}catch{}
}
try{showHUD(localStorage.getItem('roadRage:hud')!=='off')}catch{}
hudToggle.onclick=()=>{
  toggleHUD()
  hudToggle.blur()
}
function coachBend(){
  const s=race.player.s
  const tip=s<710?'Brake between 150 and 100':s<915?'Hold right at the first chevron':'Stand the bike up and accelerate'
  if(cue.textContent!==tip)cue.textContent=tip
}
let tester
// Bend practice has its own retry and labels. A free ride is the full course.
const bend=()=>!!race.practice&&!race.free
function pauseHelp(){
  if(usingPad)return 'RT  Throttle   /   LT  Brake   /   Left stick  Steer   /   B  Kick   /   '+(bend()?'X  Retry':'Y  Restart')
  if(matchMedia('(any-pointer:coarse)').matches)return 'Slide between the arrows to fine-tune your line.'
  return 'W  Throttle   /   S  Brake   /   A D  Steer   /   Q E  Fine steer   /   Space  Kick   /   '+(bend()?'B  Retry':'R  Restart')
}
function shortcuts(){
  $('#practice kbd').textContent=usingPad?'X':'B'
  $('#alternate kbd').textContent=bend()?(usingPad?'Y':'R'):(usingPad?'X':'B')
  $('#hud-toggle kbd').textContent=usingPad?'View':'H'
  if(mode==='paused')$('#result p').textContent=pauseHelp()
}
function showStandings(order){
  const list=$('#standings')
  list.hidden=!order
  if(!order)return
  list.replaceChildren()
  for(const {number,time} of order){
    const row=document.createElement('li')
    row.dataset.number=number
    const label=document.createElement('strong')
    label.textContent=number?'No. '+number:'You'
    const split=document.createElement('span')
    split.textContent=time.toFixed(3)+' s'
    row.append(label,split)
    list.append(row)
  }
}
function changeMode(state,time=performance.now()) {
  if(state==='countdown'||state==='play'&&mode!=='countdown')remember()
  mode=state
  coasting=mode==='end'&&(!!race.standings||!!race.practiceTime)
  if(coasting&&bank>=STEP){remember();bank=0}
  document.body.className=state
  document.body.classList.toggle('finished',coasting)
  $('#intro').hidden=mode!=='ready'
  coach.hidden=!bend()||(mode!=='play'&&mode!=='countdown')
  if(!coach.hidden)coachBend()
  countdown.hidden=true
  $('#result').hidden=mode!=='paused'&&mode!=='end'
  if(mode!=='play'&&mode!=='countdown') {
    held.clear()
    for(const button of arrows)button.classList.remove('active')
    audioEngine.stop(coasting?.32:.038)
  }
  if(mode==='paused'||mode==='end'){
    const paused=mode==='paused'
    showSeries()
    const final=!paused&&race.round>0&&!!series?.done
    $('#event-name').textContent=race.free?'FREE RIDE':race.practice?'BEND PRACTICE':race.round?'Championship  /  Round '+race.round+' of '+ROUNDS+'  /  '+roundFormat(race.round).name:'RoadRage'
    $('h1').textContent=final?['Champion','Runner-up','Third overall','Fourth overall'][table(series).findIndex(r=>r.number===0)]:race.result||'Paused'
    $('#result p').textContent=paused?pauseHelp():feedback(race)
    showStandings(race.standings)
    $('#record').textContent=coasting&&!tester?personalBest(race.kind,race.practiceTime??race.player.finish):''
    if(coasting&&!tester&&splits&&race.player.finish)saveSplits(race.kind,race.player.finish,splits.at)
    $('#toast').hidden=true
    $('#telemetry').textContent=paused||coasting&&!race.practice?'':braking(race)
    $('#next').textContent=paused?'Resume':race.free?'Ride again':race.practice?'Retry bend':final?'New championship':race.round?'Next round':'Race again'
    $('#alternate span').textContent=bend()?'Race menu':'Practice bend'
    shortcuts()
  }
  $('#round').textContent=mode!=='ready'?'':race.free?'Free ride  /  No rivals, no game over':race.round?'Championship  /  Round '+race.round+' of '+ROUNDS+'  /  '+roundFormat(race.round).name:race.laps>1?'3 laps':''
  dirty=true
  then=time
}
function reset(){
  if(mode==='loading')return
  race=grid();bank=0
  changeMode('ready')
}
function signal(n){
  countdown.dataset.count=n
  count.textContent=n||'GO!'
  countdown.hidden=false
  audioEngine.signal(n===0,race)
}
function start(practice=false){
  if(mode==='end'||practice)reset()
  if(mode==='ready'){
    if(practice)race=grid(true)
    changeMode('countdown')
    const seconds=practice?2:3
    signal(seconds)
    then=performance.now()+seconds*1000
  }else if(mode==='paused'){
    audioEngine.start()
    changeMode('play')
  }
}
function launch(){
  start(mode==='end'&&bend())
}
function practiceBend(){
  if(mode==='ready'||mode==='paused'||mode==='end'||mode==='play'&&bend()){
    const throttle=Array.from(held).find(([,v])=>v==='gas')
    start(true)
    if(throttle)held.set(...throttle)
  }
}
// During the countdown, then is the time of the green light. Use that
// instant as the origin for physics on both input and display frames.
function updateLights(now){
  if(race.time<0&&then-now<1000){
    bank=rollIn(race,1+(now-then)/1000,remember)
    dirty=true
    audioEngine.update(race)
  }
  const left=Math.max(0,Math.ceil((then-now)/1000))
  if(left>=Number(countdown.dataset.count))return
  if(left===0){
    changeMode('play',then)
    audioEngine.start()
  }
  signal(left)
}
// Advance to each input change before applying it. A tap between two
// display frames must affect just the physics ticks while it was held.
function advance(now){
  if(mode==='countdown')updateLights(now)
  if(mode!=='play'||now<=then)return
  bank+=Math.min((now-then)/1000,.25)*(tester?.rate??1)
  then=now
  readControls(held,pad,input)
  while(bank>=STEP&&!race.result){
    if(bank<2*STEP)remember()
    input.kick=kickQueued
    kickQueued=false
    step(race,tester?.drive()??(arcade()?lanes(race,input,STEP):input))
    bank-=STEP
  }
  if(race.result)changeMode('end',now)
}

// Let the bikes carry on as the result fades in. Ease the last part
// of the shot to a still without changing the physics step or the split.
function finishShot(now){
  const elapsed=Math.min(1.6,(now-then)/1000)
  const tail=Math.max(0,elapsed-.4)/1.2
  const until=(race.practiceTime??race.player.finish)+elapsed-1.2*tail**3*(1-.5*tail)
  while(race.time+STEP<=until){
    if(race.time+STEP*2>until)remember()
    rollOut(race)
  }
  bank=Math.max(0,until-race.time)
  coasting=elapsed<1.6
  audioEngine.update(race)
  dirty=true
}
function key(id,k,time){
  if(k==null&&!held.has(id))return
  if(k==='gas' && (mode==='ready'||mode==='paused')){
    start()
    if(mode==='play')then=time
  }else advance(time)
  if(k!=null && (mode==='countdown'||mode==='play')){
    held.set(id,k==='left'?-1:k==='right'?1:k)
  }else held.delete(id)
}
// Options. Machine and rival changes take effect on the next grid; the
// view, paint, graphics, light and sound change at once.
const panel=$('#options'),rows=$('#options ul')
let applyLive=()=>{}
// The start screen names what left and right do in the chosen handling.
function rideHints(){
  $('#steer-hint').textContent=arcade()?'Change lane':'Steer'
  $('#fine-hint').hidden=arcade()
}
rideHints()
function showOptions(){
  rideHints()
  for(const row of rows.children){
    const key=row.dataset.key,value=options[key]
    row.querySelector('output').textContent=labels[key][value]
    const pending=(key==='bike'||key==='difficulty'||key==='distance'||key==='ride')&&mode!=='ready'?'Applies to the next race':key==='distance'&&options.event==='series'?'Set by the championship: two sprints, then 3 laps':''
    row.querySelector('small').textContent=pending||hints[key]?.[value]||''
  }
}
function change(key,direction){
  if(!setOption(key,cycle(key,direction)))return
  if(key==='event')series=null
  if(key==='ride')series=null
  if(key==='assist')race.assist=options.assist==='on'?1:0
  if((key==='bike'||key==='difficulty'||key==='event'||key==='distance'||key==='ride')&&mode==='ready')reset()
  applyLive(key)
  showOptions()
}
for(const key in titles){
  const row=document.createElement('li')
  row.dataset.key=key
  // Built node by node: an extension page takes no markup from strings.
  const part=(tag,text='',step)=>{
    const node=document.createElement(tag)
    node.textContent=text
    if(step)node.dataset.step=step
    return node
  }
  row.append(part('span',titles[key]),part('button','‹',-1),part('output'),part('button','›',1),part('small'))
  for(const b of row.querySelectorAll('button')){
    b.setAttribute('aria-label',(b.dataset.step<0?'Previous ':'Next ')+titles[key].toLowerCase())
    b.onclick=()=>change(key,Number(b.dataset.step))
  }
  rows.append(row)
}
function toggleOptions(open=panel.hidden){
  if(open&&mode!=='ready'&&mode!=='paused'&&mode!=='end')return
  panel.hidden=!open
  if(open){
    showOptions()
    rows.querySelector('button[data-step="1"]').focus()
  }else document.activeElement?.blur()
}
function optionKey(e){
  const row=document.activeElement?.closest?.('#options li')
  if(e.code==='Escape'||e.code==='KeyO')toggleOptions(false)
  else if(!row)return
  else if(e.code==='ArrowLeft'||e.code==='ArrowRight')change(row.dataset.key,e.code==='ArrowLeft'?-1:1)
  else if(e.code==='ArrowUp'||e.code==='ArrowDown'){
    const next=e.code==='ArrowUp'?row.previousElementSibling:row.nextElementSibling
    next?.querySelector('button[data-step="1"]').focus()
  }else return
  e.preventDefault()
}
$('#options-open').onclick=()=>toggleOptions()
$('#options-close').onclick=()=>toggleOptions(false)
function pause(){
  if(mode==='countdown')reset()
  else if(mode==='play')changeMode('paused')
}
function usePad(active){
  if(usingPad===active)return
  usingPad=active
  document.body.toggleAttribute('data-pad',active)
  shortcuts()
}
function pollController(){
  if(padIndex<0||document.hidden||!document.hasFocus()||!panel.hidden)return
  const prev=pad
  pad=readPad(navigator.getGamepads()[padIndex])
  if(!pad){
    padIndex=-1
    if(usingPad)pause()
    usePad(false)
    return
  }
  const go=pad.start&&!prev?.start||pad.gas>.15&&!(prev?.gas>.15)
  const practice=pad.practice&&!prev?.practice
  const menu=pad.pause&&!prev?.pause
  const restart=pad.reset&&!prev?.reset
  const hud=pad.hud&&!prev?.hud
  if(go||menu||practice||restart||hud||pad.steer||pad.brake)usePad(true)
  if(hud)toggleHUD()
  if(pad.kick&&!prev?.kick&&mode==='play')kickQueued=true
  if(restart)reset()
  else if(practice)practiceBend()
  else if(menu&&(mode==='play'||mode==='countdown'))pause()
  else if(menu||go)launch()
}
addEventListener('gamepadconnected',e=>{
  if(e.gamepad.mapping==='standard'){
    padIndex=e.gamepad.index
    pad=undefined
    usePad(true)
  }
})
addEventListener('keydown',e=>{
  // Leave browser shortcuts alone. macOS also sends no keyup for a key
  // released under Command, which would leave that control held.
  if(e.ctrlKey||e.metaKey||e.altKey)return
  if(!panel.hidden)return optionKey(e)
  if(e.code==='KeyO'&&!e.repeat)return toggleOptions(true)
  if(e.code==='KeyC'&&!e.repeat)return change('camera',1)
  if((e.code==='Space'||e.code==='KeyK')&&mode==='play'){
    e.preventDefault()
    if(!e.repeat)kickQueued=true
    return
  }
  const go=e.code==='Enter'||e.code==='Space'
  if(go&&e.target instanceof HTMLButtonElement)return
  if(e.code in keyMap||go)e.preventDefault()
  if(e.repeat)return
  // The development review already uses lowercase h for its measurements.
  if(e.code==='KeyH'&&(!tester||e.shiftKey)){
    usePad(false)
    toggleHUD()
  }
  if(go||e.code in keyMap||e.code==='KeyR'||e.code==='KeyB')usePad(false)
  if(e.code==='KeyB')practiceBend()
  if(e.code==='KeyR'){
    const throttle=Array.from(held).find(([,v])=>v==='gas')
    reset()
    if(throttle)key(throttle[0],'gas',e.timeStamp)
  }
  if(e.code==='Escape'||e.code==='KeyP'){
    if(mode==='paused')start()
    else pause()
  }
  if(go)launch()
  if(e.code in keyMap)key(e.code,keyMap[e.code],e.timeStamp)
})
addEventListener('keyup',e=>key(e.code,null,e.timeStamp))
addEventListener('blur',()=>{if(!tester)pause()})
// A phone can hide the page without moving focus.
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!tester)pause()})
addEventListener('resize',()=>dirty=true)
$('#launch').onclick=$('#next').onclick=launch
$('#practice').onclick=practiceBend
$('#alternate').onclick=()=>bend()?reset():practiceBend()
$('#pause').onclick=pause
for(const b of arrows){
  const control=b.dataset.control
  const steering=control==='left'||control==='right'
  b.onpointerdown=e=>{
    usePad(false)
    b.setPointerCapture(e.pointerId)
    b.classList.add('active')
    if(control==='kick'){kickQueued=mode==='play';return}
    key(e.pointerId,control,e.timeStamp)
  }
  if(steering)b.onpointermove=e=>{
    if(!held.has(e.pointerId))return
    const left=arrows[0].getBoundingClientRect(),right=arrows[1].getBoundingClientRect()
    const value=touchSteer(e.clientX,left.x+left.width/2,right.x+right.width/2)
    key(e.pointerId,value,e.timeStamp)
    arrows[0].classList.toggle('active',value<-.05)
    arrows[1].classList.toggle('active',value>.05)
  }
  b.onlostpointercapture=e=>{
    key(e.pointerId,null,e.timeStamp)
    b.classList.remove('active')
    if(steering)for(let i=0;i<2;i++)arrows[i].classList.remove('active')
  }
}
T.DefaultLoadingManager.onProgress=(_,done,total)=>progress.value=67*done/total
async function main(){
  const mark=n=>performance.mark('rr:'+n)
  mark('start')
  const maps=await textures()
  mark('textures')
  const {scene,renderer,render,bike,camera,resize,relight}=cameraRig($('#game'),maps)
  // Without this the canvas would freeze on the last frame with no explanation.
  $('#game').addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    pause()
    $('#load small').textContent='The graphics driver reset. Reload the page to continue.'
    $('#load').hidden=false
  })
  const next=async value=>{progress.value=value;await new Promise(requestAnimationFrame)}
  mark('rig')
  if(import.meta.env.DEV)window.__rr={renderer,scene,camera,relight}
  await next(71)
  const world=new T.Group()
  scene.add(world)
  const sea=landscape(world,maps)
  mark('landscape')
  const observe=village(world,maps,frontages)
  mark('village')
  await next(82)
  vegetation(world,maps)
  mark('vegetation')
  world.name='terrain'
  const machines=await motorcycles(scene,bike,maps,renderer,race)
  mark('bikes')
  await next(90)
  applyLive=key=>{
    if(key==='colour')machines.paint(paints[options.colour])
    if(key==='camera'||key==='graphics')resize()
    if(key==='sound')audioEngine.mute(options.sound==='off')
    if(key==='light')relight(options.light)
    dirty=true
  }
  relight(options.light)
  machines.paint(paints[options.colour])
  audioEngine.mute(options.sound==='off')
  shareStaticBuffers(scene)
  lightCourse(renderer,scene,world,maps.sky)
  mark('light')
  await renderer.compileAsync(scene,camera)
  mark('compile')
  // Group opaque finishes that share one shader across each cube face.
  scene.traverse(obj=>{
    if(!obj.isMesh||obj.material.transparent||!obj.layers.isEnabled(3))return
    const program=renderer.properties.get(obj.material).currentProgram
    if(program)obj.renderOrder=program.id
  })
  function draw(frame){
    const contacts=machines(frame)
    sea(frame,contacts)
    observe(frame)
    render(frame)
  }
  // First use still uploads geometry and mip chains, and compiles the
  // shadow/reflective variants. Draw representative views under the
  // loading screen. Nothing advances the player's clock or controls.
  const preview=newRace()
  const leads=preview.rivals.map(b=>b.s-preview.player.s)
  preview.time=-1 // reset the exposure history for the actual start
  for(const s of [1230,570,196,17,0]){
    preview.player.s=s
    for(const [i,b] of preview.rivals.entries())b.s=s+leads[i]
    draw(preview)
    mark('preview'+s)
    await next(progress.value+1.8)
  }
  changeMode('ready')
  if(import.meta.env.DEV && location.search.includes('test')){
    tester=(await import('./review.js')).review(()=>race,()=>{reset();race=newRace(location.search.includes('laps')?{laps:3}:undefined)},changeMode)
  }
  let lastFrame=then
  const animate=now=>{
    const dt=Math.max(0,(now-lastFrame)/1000)
    lastFrame=now
    pollController()
    if(coasting)finishShot(now)
    if(mode==='play'||mode==='countdown')advance(now)
    if(mode==='play'){
      if(bend())coachBend()
      announce(now)
      showDelta()
      audioEngine.update(race)
      dirty=true
    }
    if(dirty){
      if(mode==='play'||mode==='countdown')updateHUD(race)
      const frame=mode==='play'||mode==='countdown'||coasting?interpolate():race
      draw(frame)
      tester?.report(dt)
      dirty=false
      $('#load').hidden=true
    }
    requestAnimationFrame(animate)
  }
  requestAnimationFrame(animate)
}
main().catch(e=>{$('#load small').textContent=e.message;console.error(e)})
