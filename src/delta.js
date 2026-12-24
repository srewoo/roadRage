// Live comparison with the best run on this machine class. Times are taken
// at fixed marks along the course so braking early or late shows at once.
export const GAP=10
const key=kind=>'roadRage:splits:'+kind

export function recorder(){
  const at=[]
  let s0=null,t0=0
  return {
    at,
    // Interpolate each mark crossed since the last sample.
    add(s,t){
      if(s0!==null&&s>s0){
        for(let m=Math.max(0,Math.floor(s0/GAP)+1);m*GAP<=s;m++)at[m]=t0+(t-t0)*(m*GAP-s0)/(s-s0)
      }
      s0=s;t0=t
    }
  }
}
// Seconds ahead (negative) or behind the best run at the last mark passed.
export function delta(at,best,s){
  const m=Math.floor(s/GAP)
  return best&&m>=0&&Number.isFinite(at[m])&&Number.isFinite(best[m])?at[m]-best[m]:null
}
export function loadSplits(kind,storage=globalThis.localStorage){
  try{
    const stored=JSON.parse(storage.getItem(key(kind)))
    if(stored&&stored.finish>0&&Array.isArray(stored.at))return stored
  }catch{}
  return null
}
// Keep the splits only when the whole run was quicker.
export function saveSplits(kind,finish,at,storage=globalThis.localStorage){
  const best=loadSplits(kind,storage)
  if(best&&best.finish<=finish)return false
  const rounded=Array.from(at,t=>Number.isFinite(t)?Math.round(t*1000)/1000:null)
  try{storage.setItem(key(kind),JSON.stringify({finish,at:rounded}))}catch{}
  return true
}
export const deltaText=d=>(d<0?'−':'+')+Math.abs(d).toFixed(2)
