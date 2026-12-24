import {FINISH} from './track.js'

// Time each rider past the same metre marks. Interpolate between marks so
// braking, a stationary player or a change of leader can't distort the gap.
export function raceTiming(race){
  const marks=new Map(race.riders.map(b=>[b,{s:b.s,at:new Float32Array(FINISH+1).fill(NaN)}]))
  let last=race.time
  return ()=>{
    const {time,player:p}=race
    const leading=p.position===1
    let next,left=false,right=false
    for(const b of race.riders){
      const record=marks.get(b)
      const from=record.s
      for(let m=Math.max(0,Math.floor(from)+1);m<=b.s&&m<=FINISH;m++){
        record.at[m]=last+(time-last)*(m-from)/(b.s-from)
      }
      record.s=b.s
      if(b===p)continue
      // Use the official order even after riders have crossed the finish.
      if(leading){
        if(!next||b.position<next.position)next=b
      }else if(b.position<p.position&&(!next||b.position>next.position))next=b
      const dx=b.x-p.x
      if(Math.abs(b.s-p.s)<2.05&&Math.abs(dx)>.3){
        if(dx<0)left=true
        else right=true
      }
    }
    last=time
    const front=leading?p:next,back=leading?next:p
    const {at}=marks.get(front)
    const m=Math.floor(back.s)
    // The rolling grid or a development seek can precede our first mark.
    let gap=(front.s-back.s)/Math.max(1,front.v)
    if(front.s>back.s&&Number.isFinite(at[m])){
      const end=front.s>=m+1?at[m+1]:time
      const fraction=(back.s-m)/Math.min(1,front.s-m)
      gap=time-at[m]-(end-at[m])*fraction
    }
    return {number:next.number,leading,gap:Math.max(0,gap),left,right}
  }
}

export function clockText(seconds){
  const ms=Math.max(0,Math.round(seconds*1000))
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
}

export function createHUD(root){
  const find=selector=>root.querySelector(selector)
  const position=find('.position'),place=find('.place'),total=find('.total')
  const target=find('.target'),gap=find('.interval')
  const clock=find('.seconds'),fraction=find('.fraction')
  const left=find('.left'),right=find('.right')
  let current,sample
  function text(node,value){
    if(node.textContent!==value)node.textContent=value
  }
  return race=>{
    if(current!==race){
      current=race
      sample=raceTiming(race)
      position.hidden=!!race.practice
      text(total,'/ '+race.riders.length)
    }
    const info=sample()
    if(race.time<0||document.body.hasAttribute('data-clean'))return
    if(!race.practice){
      text(place,String(race.player.position))
      text(target,'#'+info.number+(info.leading?' behind':' ahead'))
      if(target.dataset.number!==String(info.number))target.dataset.number=info.number
      text(gap,info.gap.toFixed(3))
    }
    const time=clockText(race.time)
    text(clock,time.slice(0,-4))
    text(fraction,time.slice(-4))
    left.classList.toggle('near',info.left)
    right.classList.toggle('near',info.right)
  }
}
