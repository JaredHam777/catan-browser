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
function tray(){
 const el=document.createElement('div')
 el.style.cssText='position:fixed;z-index:100;left:50%;top:45%;transform:translate(-50%,-50%);width:min(90vw,440px);background:#102d32;border:5px solid #a36b38;box-shadow:0 12px 50px #0009;border-radius:18px;overflow:hidden;text-align:center;font: bold 20px Georgia;color:#ffe3ac'
 const title=document.createElement('div')
 title.style.padding='12px'
 title.setAttribute('role','status')
 const renderer=new T.WebGLRenderer({antialias:true})
 renderer.setSize(880,480,false)
 renderer.domElement.style.cssText='display:block;position:static;width:100%;height:auto;aspect-ratio:11/6'
 renderer.shadowMap.enabled=true
 el.append(title,renderer.domElement)
 document.body.append(el)
 const scene=new T.Scene()
 const camera=new T.OrthographicCamera(-4.4,4.4,2.4,-2.4,.1,50)
 camera.position.set(0,-2,16)
 camera.lookAt(0,0,.5)
 const light=new T.DirectionalLight(0xffffff,2.3)
 light.position.set(-3,4,9)
 light.castShadow=true
 light.shadow.mapSize.set(1024,1024)
 light.shadow.bias=-.0003
 const felt=new T.Mesh(new T.PlaneGeometry(16,10),new T.MeshStandardMaterial({color:0x18504b}))
 felt.receiveShadow=true
 scene.add(felt,light,new T.AmbientLight(0xffffff,1.45))
 const dice=[false,true].map(red=>{
  const mesh=new T.Mesh(new T.BoxGeometry(),values.map(n=>material(n,red)))
  mesh.castShadow=true
  scene.add(mesh)
  return mesh
 })
 return {el,renderer,scene,camera,dice,title}
}
let view
export async function showRoll(label,numbers,opening=false){
 const frames=trajectory(numbers)
 const {el,renderer,scene,camera,dice,title}=view??=tray()
 el.hidden=false
 title.textContent=label
 const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:opening?780:1250
 const start=performance.now()
 await new Promise(resolve=>{
  function tick(now){
   const t=duration?Math.max(0,Math.min(1,(now-start)/duration)):1
   const frame=frames[Math.round(t*(frames.length-1))]
   dice.forEach((mesh,i)=>{
    mesh.position.copy(frame[i].p)
    mesh.quaternion.copy(frame[i].q)
   })
   renderer.render(scene,camera)
   if(t<1)requestAnimationFrame(tick)
   else resolve()
  }
  requestAnimationFrame(tick)
 })
 title.textContent=label+' · '+numbers.join(' + ')+' = '+(numbers[0]+numbers[1])
 await new Promise(resolve=>setTimeout(resolve,opening?480:850))
 el.hidden=true
}

