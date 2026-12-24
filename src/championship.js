// A short points series over the same course. The field finds pace from
// one round to the next, so the last round is the hardest to win.
export const ROUNDS=3
// Two sprints set the order and a three-lap feature settles it.
export const FORMAT=[{laps:1,name:'Sprint'},{laps:1,name:'Sprint'},{laps:3,name:'Feature  /  3 laps'}]
export const roundFormat=round=>FORMAT[Math.min(round,ROUNDS)-1]
const POINTS=[25,20,16,13]
const form=[.985,1,1.015]

export function newSeries(numbers=[0,27,8,64]){
  return {round:1,done:false,points:Object.fromEntries(numbers.map(n=>[n,0])),last:{}}
}

// Scale the rivals for this round without touching the player's machine.
export function roundSetup(series,setup){
  const k=form[Math.min(series.round,ROUNDS)-1]
  return {...setup,laps:roundFormat(series.round).laps,rivals:{...setup.rivals,power:setup.rivals.power*k,corner:setup.rivals.corner*(.5+.5*k)}}
}

// Finishing order by rider number. A rider who did not finish scores
// nothing and the others keep the places they held on the road.
export function classify(race){
  if(race.standings)return {order:race.standings.map(o=>o.number),retired:[]}
  const others=race.rivals.slice().sort((a,b)=>a.position-b.position).map(b=>b.number)
  return {order:others,retired:[race.player.number]}
}

export function scoreRound(series,{order,retired=[]}){
  if(series.done)return series
  series.last={}
  for(const [i,number] of order.entries()){
    series.last[number]=POINTS[i]??0
    series.points[number]+=series.last[number]
  }
  for(const number of retired)series.last[number]=0
  if(series.round>=ROUNDS)series.done=true
  else series.round++
  return series
}

// Most points first. Ties go to the better result in the latest round.
export function table(series){
  return Object.keys(series.points).map(Number)
    .map(number=>({number,points:series.points[number],last:series.last[number]??0}))
    .sort((a,b)=>b.points-a.points||b.last-a.last||a.number-b.number)
}
