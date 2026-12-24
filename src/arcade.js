import {clamp,width} from './track.js'

// Arcade riding keeps the bike in one of three lanes. A press moves it
// one lane over, and holding the key carries on across the road.
const repeat=.3
export const laneX=(s,lane)=>lane*.5*width(s)
export const nearestLane=(s,x)=>clamp(Math.round(x/(.5*width(s))),-1,1)

export function laneRider(){
  let race=null,lane=0,side=0,held=0
  return (current,input,dt)=>{
    const p=current.player
    // A new grid, a restart or a remount puts the rider back in a lane.
    if(current!==race||p.v<8){race=current;lane=nearestLane(p.s,p.x)}
    const press=Math.abs(input.steer)>.2?Math.sign(input.steer):0
    if(press&&press!==side){lane=clamp(lane+press,-1,1);held=0}
    else if(press){
      held+=dt
      if(held>=repeat){lane=clamp(lane+press,-1,1);held=0}
    }
    side=press
    const target=laneX(p.s,lane)
    // The arms follow the move: pressure on the bars towards the lane.
    return {gas:input.gas,brake:input.brake,kick:input.kick,steer:clamp(.7*(target-p.x),-1,1),lane:target}
  }
}
