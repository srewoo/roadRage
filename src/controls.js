import {clamp} from './track.js'

export const keyMap={
  ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',
  ArrowLeft:-1,KeyA:-1,KeyQ:-.3,ArrowRight:1,KeyD:1,KeyE:.3
}

export function readControls(held,pad,input){
  input.gas=pad?.gas??0
  input.brake=pad?.brake??0
  let left=0,right=0,touch=0
  for(const [id,v] of held){
    if(v==='gas')input.gas=1
    else if(v==='brake')input.brake=1
    else if(typeof id==='number')touch+=v
    else if(v<0)left=Math.min(left,v)
    else right=Math.max(right,v)
  }
  // Use the strongest key on each side. Opposing keys cancel.
  const steer=left&&right?0:left+right
  input.steer=clamp((steer+touch)||pad?.steer||0,-1,1)
}

// A quiet centre for worn sticks with enough sensitivity to trim the line.
export function stick(x){
  const u=clamp((Math.abs(x)-.09)/.91)
  return u===0?0:Math.sign(x)*u*(.57+.43*u*u)
}

export function readPad(pad){
  if(!pad?.connected||pad.mapping!=='standard')return
  const {buttons:b,axes}=pad
  const trigger=i=>clamp(((b[i]?.value??0)-.035)/.965)
  const down=i=>!!b[i]?.pressed
  return {
    gas:trigger(7),brake:trigger(6),
    steer:Number(down(15))-Number(down(14))||stick(axes[0]??0),
    start:down(0),pause:down(9),reset:down(3),practice:down(2),hud:down(8),kick:down(1)
  }
}

// A captured thumb can slide between the arrow centres through neutral.
export function touchSteer(x,left,right){
  return clamp(2*(x-left)/(right-left)-1,-1,1)
}
