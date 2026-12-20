import * as T from './three.module.js'
import * as C from './cannon-es.js'

const up=new T.Vector3(0,0,1)
const faces=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].map(a=>new T.Vector3(...a))
const values=[5,2,3,4,1,6]
const dot=(a,b)=>a.clone().dot(b)
function top(q){
 const z=up.clone().applyQuaternion(q.clone().invert())
 return faces.reduce((best,f)=>dot(f,z)>dot(best,z)?f:best)
}

// Simulate before playback so a cube symmetry can map the upward face to
// the game roll without changing any contact point or snapping mid-flight.
function simulate(){
 const world=new C.World({gravity:new C.Vec3(0,0,-27),allowSleep:true})
 world.solver.iterations=16
 world.defaultContactMaterial.friction=.4
 world.defaultContactMaterial.restitution=.32
 function box(x,y,z,w,d,h,mass=0){
  const b=new C.Body({mass,position:new C.Vec3(x,y,z),shape:new C.Box(new C.Vec3(w,d,h))})
  world.addBody(b)
  return b
 }
 box(0,0,-1,6,4,1)
 for(const side of [-1,1]){
  box(side*5,0,2,1,4,5)
  box(0,side*3,2,6,1,5)
 }
 const bodies=[-1,1].map(side=>{
  const b=box(side*2.8,-.8,2+Math.random(),.5,.5,.5,1)
  b.velocity.set(-side*(4+Math.random()*4),2+Math.random()*4,2)
  b.angularVelocity.set(9+Math.random()*11,side*(8+Math.random()*9),Math.random()*10-5)
  b.quaternion.setFromEuler(Math.random(),Math.random(),Math.random())
  b.sleepTimeLimit=.2
  b.sleepSpeedLimit=.13
  return b
 })
 const frames=[]
 for(let i=0;i<360;i++){
  world.step(1/120)
  if(i%2===0)frames.push(bodies.map(b=>({
   p:new T.Vector3().copy(b.position),q:new T.Quaternion().copy(b.quaternion)
  })))
  if(bodies.every(b=>b.sleepState===C.Body.SLEEPING))break
 }
 return frames
}
export function trajectory(numbers){
 for(let attempt=0;attempt<8;attempt++){
  const frames=simulate()
  const end=frames.at(-1)
  if(end.some(({p,q})=>Math.abs(p.z-.5)>.03||top(q).clone().applyQuaternion(q).z<.999))continue
  end.forEach(({q},i)=>{
   const wanted=faces[values.indexOf(numbers[i])]
   const rotation=new T.Quaternion().setFromUnitVectors(wanted,top(q))
   for(const frame of frames)frame[i].q.multiply(rotation)
  })
  return frames
 }
 throw Error('Dice failed to settle')
}
function material(n,red){
 const c=document.createElement('canvas')
 c.width=c.height=128
 const ctx=c.getContext('2d')
 ctx.fillStyle=red?'#ab2f22':'#ffedc2'
 ctx.fillRect(0,0,128,128)
 ctx.strokeStyle=red?'#702217':'#c08e50'
 ctx.lineWidth=5
 ctx.strokeRect(0,0,128,128)
 ctx.fillStyle=red?'#fff3d4':'#31241c'
 for(const i of [[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]][n-1]){
  ctx.beginPath()
  ctx.arc(28+36*(i%3),28+36*Math.floor(i/3),11,0,2*Math.PI)
  ctx.fill()
 }
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace
 return new T.MeshStandardMaterial({map})
}

export function createDiceTable(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
 renderer.setSize(864,460,false)
 const scene=new T.Scene()
 const camera=new T.OrthographicCamera(-4.32,4.32,2.3,-2.3,.1,40)
 camera.position.set(0,-1.6,18)
 camera.lookAt(0,0,.4)
 const light=new T.DirectionalLight(0xfff5de,2.15)
 light.position.set(-3,4,9)
 scene.add(light,new T.AmbientLight(0xffffff,1.55))
 const tray=new T.Group()
 tray.name='Rolling table'
 scene.add(tray)
 const box=new T.BoxGeometry()
 function plank(x,y,z,w,d,h,color){
  const part=new T.Mesh(box,new T.MeshStandardMaterial({color}))
  part.scale.set(w,d,h)
  part.position.set(x,y,z)
  tray.add(part)
 }
 // Local units match the four collision walls and floor in simulate().
 plank(0,0,-.27,8.54,4.54,.5,0x633417)
 plank(0,0,-.035,8,4,.07,0x135547)
 for(const s of [-1,1]){
  plank(0,s*2.13,.18,8.52,.26,.4,0x99552c)
  plank(s*4.13,0,.18,.26,4,.4,0x99552c)
  plank(0,s*2.13,.39,8.52,.055,.02,0xedbc64)
  plank(s*4.13,0,.39,.055,4.2,.02,0xedbc64)
 }
 const dice=[false,true].map(red=>{
  const die=new T.Mesh(box,values.map(n=>material(n,red)))
  const shadow=new T.Mesh(new T.CircleGeometry(.54,24),
   new T.MeshBasicMaterial({color:0x071c14,transparent:true,depthWrite:false}))
  tray.add(shadow,die)
  return {die,shadow}
 })
 function pose({die,shadow},p,q){
  die.position.copy(p)
  die.quaternion.copy(q)
  shadow.position.set(p.x+.09,p.y-.06,.007)
  shadow.material.opacity=.37/Math.max(1,p.z*1.8)
 }
 function reset(numbers){
  dice.forEach((d,i)=>{
   const face=numbers?faces[values.indexOf(numbers[i])]:up
   pose(d,new T.Vector3(i?1:-1,0,.5),new T.Quaternion().setFromUnitVectors(face,up))
  })
  renderer.render(scene,camera)
 }
 reset()
 async function roll(numbers,opening,quick=false){
  const frames=trajectory(numbers)
  const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:quick?260:opening?850:1350
  const start=performance.now()
  await new Promise(resolve=>{
   function tick(now){
    const t=duration?T.MathUtils.clamp((now-start)/duration,0,1):1
    const frame=frames[Math.round(t*(frames.length-1))]
    dice.forEach((d,i)=>pose(d,frame[i].p,frame[i].q))
    renderer.render(scene,camera)
    if(t<1)requestAnimationFrame(tick)
    else resolve()
   }
   requestAnimationFrame(tick)
  })
 }
 return {roll,reset}
}
