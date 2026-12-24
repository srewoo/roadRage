import {coastPace,COAST} from '../src/race.js'
import {curvature,smooth,clamp} from '../src/track.js'

// Reference rider shared by the race tests. Through the coastal bend it
// follows fixed markers. On the corners beyond, it holds the centre of the
// road at a share of the pace the rivals read from the same curvature.
// `lift` and `resume` close the throttle over a stretch of the coast.
// `keep` keeps to the starting lane through the village, for laps that
// begin wherever the last one ended.
export function rider(p,{marker=684,pace=1.03,lift=Infinity,resume=Infinity,keep=false}={}){
  if(p.s<COAST)return {
    gas:p.s<marker||p.s>918,
    brake:p.s>=marker&&p.v>45&&p.s<846,
    steer:p.s>814&&p.s<940?1:keep&&p.s<600?clamp(-(p.x+.34)*.45-p.vx*.25,-.6,.6):0
  }
  const cap=coastPace(p.s)*pace
  const k=curvature(p.s+.28*p.v),demand=k*p.v*p.v
  const hold=Math.sign(k)*smooth(3.16,12,Math.abs(demand))*smooth(.0014,.004,Math.abs(k))
  return {
    gas:p.v<cap-1&&(p.s<lift||p.s>resume),
    brake:p.v>cap+1,
    steer:clamp(hold+clamp(-p.x*.45-p.vx*.25,-.6,.6),-1,1)
  }
}
