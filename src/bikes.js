import * as T from 'three'
import {slip} from './race.js'
import {shadowCasters,riderLights} from './contact.js'
import {bakeOcclusion} from './occlusion.js'
import {cockpit} from './cockpit.js'
import {point, heading} from './track.js'
import {materials,group,lightBike} from './model.js'
import {superbike} from './superbike.js'
import {racer} from './rider.js'

// The bikes share one chassis design with individual bodywork and trim.
const colours={
  27:{paint:'#a70615',accent:'#fbefe7',dark:'#760918',helmet:'#c6d604'},
  8:{paint:'#ff6105',accent:'#fff4d7',dark:'#17181e',helmet:'#f6f4ed'},
  64:{paint:'#03cec0',accent:'#effcff',dark:'#102344',helmet:'#00e1d3'}
}

export async function motorcycles(scene,bike,maps,renderer,race){
  const ride=cockpit(bike,materials(maps),renderer)
  ride(race.player)
  await bakeOcclusion(renderer,bike)
  shadowCasters(bike)
  const pack=group(scene),models=[],contacts=[]
  pack.name='opponents'
  for(const [i,b] of race.rivals.entries()){
    const m=materials(maps)
    m.number=b.number
    m.kit=colours[b.number]
    if(m.number!==27){
      m.red.color.set(m.kit.paint)
      m.yellow.color.set(m.kit.helmet)
    }
    const root=group(pack)
    const machine=superbike(root,m)
    const animate=racer(machine.frame,m)
    machine.update(b)
    animate(b)
    lightBike(root,riderLights[i])
    await bakeOcclusion(renderer,root)
    shadowCasters(root)
    models.push({root,machine,animate})
    contacts.push(machine.contacts)
  }
  // The player's paintwork shares one hue. Keep each finish's own depth
  // so the lacquered edges and the tank stay distinct in any colour.
  const painted=[],hsl={},to={},tint=new T.Color()
  bike.traverse(o=>{
    const c=o.material?.color
    if(!c||painted.some(([mat])=>mat===o.material))return
    c.getHSL(hsl)
    if(hsl.h>.58&&hsl.h<.72&&hsl.s>.45)painted.push([o.material,hsl.l/.4])
  })
  const chassis={}
  const update=r=>{
    ride(r.player)
    for(const [i,other] of r.rivals.entries()){
      const {root,machine,animate}=models[i]
      root.visible=other.s<r.player.s+570&&other.s>r.player.s-6
      if(!root.visible)continue
      const b=Object.assign(chassis,other)
      // Place the model at the wheel plane. The fork and swingarm then
      // solve the clearance of each tyre independently from the pitch.
      b.air=b.wheelLift
      b.heave+=b.ripple
      b.dive+=b.rock
      // The mass of the rider moves to the inside, so the machine can
      // run a few degrees more upright than the combined centre of mass.
      b.lean-=.059*b.hips+.098*b.shoulders
      root.position.set(...point(b.s,b.x,b.air))
      root.rotation.set(b.pitch,-heading(b.s)-Math.atan2(b.vx,b.v)-slip(other),-b.lean,'YXZ')
      machine.update(b)
      machine.contacts.slider.copy(animate(b))
    }
    return contacts
  }
  update.paint=colour=>{
    tint.set(colour).getHSL(to)
    for(const [mat,depth] of painted)mat.color.setHSL(to.h,to.s,Math.min(.95,to.l*depth))
  }
  return update
}
