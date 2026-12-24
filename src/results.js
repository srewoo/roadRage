import {BRAKE_BOARD,CREST,BEND_EXIT} from './track.js'

const session=new Map()

// Compare at the same precision as the timing display. Keep a session
// best even if the browser blocks storage for this page.
export function personalBest(kind,seconds){
  const key='roadRage:best:'+kind
  const time=Math.round(seconds*1000)
  let best=session.get(key)??Infinity
  try{
    const stored=Number(localStorage.getItem(key))
    if(Number.isSafeInteger(stored)&&stored>0)best=Math.min(best,stored)
  }catch{}
  if(time<best){
    session.set(key,time)
    try{localStorage.setItem(key,String(time))}catch{}
    return Number.isFinite(best)?'New best   /   '+((best-time)/1000).toFixed(3)+' s faster':'First time recorded'
  }
  const gap=time===best?'Matched best':'+'+((time-best)/1000).toFixed(3)+' s'
  return 'Best '+(best/1000).toFixed(3)+' s   /   '+gap
}

export function feedback(r){
  const p=r.player
  if(r.free&&r.practiceTime)return r.practiceTime.toFixed(3)+' s over the full course'+(r.remounts?'   /   '+r.remounts+(r.remounts>1?' falls':' fall'):'   /   Clean run')
  if(r.practiceTime)return r.practiceTime.toFixed(3)+' s from the crest approach to the exit'
  if(r.standings){
    const split=Math.abs(r.gap).toFixed(3)
    return p.finish.toFixed(3)+' s   /   '+split+' s '+(r.gap>=0?'ahead of':'behind')+' No. 27'
  }
  const bend=p.s>CREST&&p.s<=BEND_EXIT+1
  const advice=bend&&(!r.brakeAt||r.brakeAt>BRAKE_BOARD)&&p.s>BRAKE_BOARD?'Brake between the 150 and 100 boards.':
    r.result==='Contact'?'Leave a bike’s width before pulling alongside.':
    bend&&p.s>790&&p.x>0?'Turn in later, at the first chevron.':
    bend&&r.entrySpeed>51?'Slow down more before the first chevron.':
    bend&&p.s>790?'Hold right through the bend.':'Keep both wheels on the road.'
  return Math.floor(p.s)+' m   /   '+advice
}

export function braking(r){
  const details=[]
  if(r.brakeAt){
    const d=Math.round(BRAKE_BOARD-r.brakeAt)
    details.push(d===0?'Braked at the 100 board':'Braked '+Math.abs(d)+' m '+(d>0?'before':'after')+' the 100 board')
  }else if(r.entrySpeed)details.push('No braking after the crest')
  if(r.entrySpeed)details.push(Math.round(r.entrySpeed*3.6)+' km/h at the first chevron')
  return details.join('   /   ')
}
