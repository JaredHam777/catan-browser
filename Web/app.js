import {autoPass,record,sitesFor,detail,dashboard} from './luck.js'
let log={starts:{},rolls:[]}
import {tabletop,balance,assembly} from './tabletop.js'
import {playedCards,restoreCards,homes,positionHomes,hand,menu,menuAction,offers,resetTurn,building,cue,feedback} from './turn.js'
import * as T from './three.module.js'
const $ = id=>document.getElementById(id)
import {createDiceTable} from './dice.js'
const renderer=new T.WebGLRenderer({canvas:document.querySelector('#board canvas'),alpha:true,antialias:true,powerPreference:'high-performance'})
const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,.5,5000)
camera.up.set(0,0,1)
const sun=new T.DirectionalLight(0xffeed4,2.65)
sun.position.set(-300,300,500)
scene.add(sun,new T.HemisphereLight(0xe5f2ff,0xc7a376,1.34).translateZ(2))
const group=new T.Group()
scene.add(group)
const diceTable=createDiceTable($('dice'))
const palette=['#247ad5','#e03b31','#ff921d','#fff5e3']
const colors=palette.slice()
const colorNames=['Blue','Red','Orange','White']
const drawPieces=await tabletop()
let fast=false,confirmEnd=false
const declines=new Set()
function speedToggle(){
 return `<div class="row speed">AI speed ${btn(fast?'Fast':'Normal','speed')}</div>`
}
function swatches(seat){
 return `<div class="swatches">${palette.map((color,i)=>`<button data-cmd="color:${seat}:${i}" aria-pressed="${color===colors[seat]}" aria-label="Player ${seat+1} ${colorNames[i]}" title="${colorNames[i]}" style="background:${color}"></button>`).join('')}</div>`
}
const resources=['Brick','Lumber','Ore','Grain','Wool']
const offline=document.documentElement.hasAttribute('data-wasm') ? (await import('./offline.js')).play : null
// Seat 4 upgrades existing Harbor saves to Harbor v2.
const types={0:'Human',1:'AI - Heuristic',4:'AI - Neural 13M (Harbor v2)',5:'AI - Neural 30M (Meridian)'}

const paths=['Settlement','Road','City','Bank','End turn','Roll dice','Buy development','Play','Discard','Move robber','Steal','Take','Offer','Accept','Pass','Deal','Cancel']
// The terrain provides the lid. A second flat surface under it can fight for depth.
const hex=new T.CylinderGeometry(50,49.8,5,6,1,true).rotateX(Math.PI/2)
const block=new T.BoxGeometry()
const dockModel=makeDock()
const docks=[]
const world=await landscape(scene,renderer,sun)
const board=$('board'), focus=new T.Vector3(),ray=new T.Raycaster()
let yaw=0,tilt=.52,zoom=1,drag,flat=true
world.setFlat(flat)
const viewButtons=$('viewMode').querySelectorAll('button')
viewButtons.forEach((button,index)=>{
 button.onclick=()=>{
  flat=index===0
  viewButtons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
  world.setFlat(flat)
  update()
  if(state)draw(!lobby&&!paused&&!busy&&!seats[state.actor]&&state.winner<0)
 }
})
function project(e){
 const v=e.anchor.clone().project(camera)
 if(e.shore){
  const shore=e.shore.clone().project(camera)
  const angle=Math.atan2(shore.y-v.y,(v.x-shore.x)*camera.aspect)
  e.style.transform='translate('+(-50+54*Math.cos(angle))+'%,'+(-50+58*Math.sin(angle))+'%)'
 }
 e.hidden=Math.abs(v.z)>1 || (zoom>4 && e.classList.contains("token"))
 e.style.left=(1+v.x)*50+'%'
 e.style.top=(1-v.y)*50+'%'
}
// Briefly frame a computer placement while the camera is at its home pose.
let highlight
function followMove(previous,next){
 if(!seats[previous.actor]||fast||zoom!==1||yaw!==0||drag||!seats[next.actor]||
    matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const site=next.sites.find((v,i)=>v[3]!==previous.sites[i][3])
 const road=next.edges.find((v,i)=>v[2]!==previous.edges[i][2])
 const target=site||(road?[0,1].map(i=>(next.sites[road[0]][i]+next.sites[road[1]][i])/2):
   previous.robber!==next.robber?next.tiles[next.robber]:null)
 if(target)highlight={time:performance.now(),point:new T.Vector3(target[0],-target[1],0),weight:0}
}
function update(){
 if(!flat)world.detail(zoom,focus)
 const reserve=$('hand').hidden?0:$('hand').offsetHeight+14
 const height=board.clientHeight,width=board.clientWidth
 const free=Math.max(1,height-reserve)
 const distance=695*Math.max(height/free,1.125/camera.aspect)/zoom
 camera.position.set(Math.sin(yaw)*Math.sin(tilt),-Math.cos(yaw)*Math.sin(tilt),Math.cos(tilt)).multiplyScalar(distance).add(focus)
 if(!flat&&zoom>3){
  const lift=T.MathUtils.smoothstep(zoom,3,11)*(world.elevation(focus.x,focus.y)+2)
  camera.position.z=Math.max(camera.position.z+lift,world.elevation(camera.position.x,camera.position.y)+4)
  camera.lookAt(focus.x,focus.y,lift)
 }else camera.lookAt(focus)
 if(highlight){
  const k=highlight.weight
  const aim=highlight.point.clone().multiplyScalar(.42*k)
  camera.position.multiplyScalar(1-.27*k).add(aim)
  camera.lookAt(aim)
 }
 camera.setViewOffset(width,height,0,reserve/2,width,height)
 updateProjection()
 camera.updateMatrixWorld()
 for(const e of $('labels').children)project(e)
 positionHomes(screenPoint,drawPieces.bases)
}
// Keep the near plane in sync during both manual zoom and cinematic travel.
function updateProjection(){
 camera.near=Math.max(.45,(camera.position.z-55)*.1)
 camera.updateProjectionMatrix()
}
function groundPoint(e){
 const b=board.getBoundingClientRect()
 ray.setFromCamera(new T.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),camera)
 return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,1),0),new T.Vector3())
}
board.oncontextmenu=e=>e.preventDefault()
const contacts=new Map()
function gesture(){
 const [a,b]=contacts.values()
 if(!b)return a
 return {clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2,
  span:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))}
}
function captureGesture(){
 // Leave implicit capture on placement buttons until a tap becomes a gesture.
 for(const id of contacts.keys())board.setPointerCapture(id)
}
board.onpointerdown=e=>{
 if(e.pointerType!=='touch'&&e.button!==2)return
 if(!contacts.size&&highlight){highlight=null;update()}
 contacts.set(e.pointerId,e)
 drag=gesture()
 if(contacts.size>1||e.button===2)captureGesture()
}
function release(e){
 if(contacts.delete(e.pointerId))drag=gesture()
}
board.onpointerup=board.onpointercancel=release
board.onlostpointercapture=e=>{
 if(e.target===board)release(e)
}
board.onpointermove=e=>{
 if(!contacts.has(e.pointerId))return
 contacts.set(e.pointerId,e)
 const next=gesture()
 if(next.span){
  zoomAt(drag,next.span/drag.span,next)
 }else{
  const dx=next.clientX-drag.clientX,dy=next.clientY-drag.clientY
  if(!board.hasPointerCapture(e.pointerId)){
   if(Math.hypot(dx,dy)<6)return
   captureGesture()
  }
  yaw-=dx*.007
  tilt=T.MathUtils.clamp(tilt+dy*.006,.01,1.28)
  update()
 }
 drag=next
}
function zoomAt(e,factor,destination=e){
 const before=groundPoint(e),old=zoom
 zoom=T.MathUtils.clamp(old*factor,1,22)
 update()
 const after=groundPoint(destination)
 if(zoom>=old&&zoom>1&&before&&after)focus.add(before.sub(after)).clampLength(0,235)
 if(zoom<old)focus.multiplyScalar((1-1/zoom)/(1-1/old))
 update()
}
board.addEventListener('wheel',e=>{
 e.preventDefault()
 highlight=null;update()
 zoomAt(e,Math.exp(-e.deltaY*(e.deltaMode?.04:.0014)))
},{passive:false})
board.ondblclick=e=>{
 if(!e.target.closest('button')&&!contacts.size)$('resetView').click()
}
$('resetView').onclick=()=>{
 highlight=null;zoom=1;yaw=0;tilt=.52;focus.set(0,0,0);update()
}
renderer.setAnimationLoop(t=>{
 if(highlight){
  const age=t-highlight.time
  if(age>=1160||paused||lobby)highlight=null
  else highlight.weight=T.MathUtils.smoothstep(age,0,320)*(1-T.MathUtils.smoothstep(age,800,1160))
  update()
 }
 world.time.value=t*.001
 if(!flat){world.animate(t*.001);drawPieces.animate(t*.001,camera)}
 renderer.render(scene,camera)
})
const materials=new Map()
const outline=new T.MeshBasicMaterial({color:0x211d20,side:T.BackSide})
function mesh(shape,color,x,y,z,w=1,d=1,h=1){
 const piece=colors.includes(color)
 if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({
  color,emissive:piece?color:0,emissiveIntensity:.22,roughness:piece?.52:.9
 }))
 const obj=new T.Mesh(shape,materials.get(color))
 obj.position.set(x,-y,z)
 obj.scale.set(w,d,h)
 if(piece){
  const rim=new T.Mesh(shape,outline)
  if(shape===block)rim.scale.set(1+1.5/w,1+1.5/d,1+1.5/h)
  else rim.scale.setScalar(1.12)
  obj.add(rim)
 }
 obj.castShadow=obj.receiveShadow=true
 group.add(obj)
 return obj
}
// Local +Y points offshore. Both arms land at the port's buildable corners.
// Batch all of the small fittings into one shared geometry for the nine ports.
function makeDock(){
 const box=new T.BoxGeometry()
 const post=new T.CylinderGeometry(.48,.5,1,12).rotateX(Math.PI/2)
 const hoop=new T.TorusGeometry(1,.105,6,16)
 const rope=new T.TubeGeometry(new T.QuadraticBezierCurve3(
  new T.Vector3(0,0,0),new T.Vector3(0,5,-2),new T.Vector3(0,10,0)),12,.14,5)
 const parts=[]
 function part(shape,tint,x,y,z,w=1,d=1,h=1,angle=0){
  const g=shape.toNonIndexed().scale(w,d,h).rotateZ(angle).translate(x,y,z)
  parts.push([g,new T.Color(tint),d>w])
 }
 const timber=[0xb77c48,0xd29c65,0xc28950,0xb77f50,0xd3a16e]
 function pile(x,y){
  part(post,0x56331f,x,y,.55,1.7,1.7,10.5)
  part(post,0xb98b61,x,y,5.86,1.65,1.65,.16)
  for(const z of [4.7,5.02])part(hoop,0xc6ab76,x,y,z,.85,.85,1.4)
 }
 for(const side of [-1,1]){
  const angle=side*Math.atan2(11,22)
  const at=(u,v)=>[side*22+u*Math.cos(angle)-v*Math.sin(angle),u*Math.sin(angle)+v*Math.cos(angle)]
  for(const u of [-2.4,2.4])part(box,0x603922,...at(u,12),1.55,1.1,25,1.35,angle)
  for(let i=0;i<17;i++)part(box,timber[i%5],...at(0,.8+i*1.52),2.53,7.6,1.41,.68,angle)
  for(const u of [-3.6,3.6]){
   for(const v of [2,12,22])pile(...at(u,v))
   for(const v of [2,12])part(rope,0xcaa46b,...at(u,v),4.8,1,1,1,angle)
  }
 }
 for(const y of [23,30])part(box,0x603922,0,y,1.45,34,1.4,1.6)
 for(let i=0;i<22;i++)part(box,timber[(i*3)%5],(i-10.5)*1.54,26.6,2.57,1.43,10.4,.68)
 for(const x of [-16,0,16])pile(x,31.4)
 // Iron-hooped barrels, a slatted cargo crate and a mooring coil.
 for(const [x,y] of [[-13,28],[-9,27]]){
  part(post,0x94572d,x,y,4.95,3.65,3.65,4.1)
  for(const z of [3.45,5.95,6.85])part(hoop,0x343132,x,y,z,1.83,1.83,1.8)
  part(post,0xc48b54,x,y,7,3.36,3.36,.14)
 }
 part(box,0xa56632,12,27,5.12,4.5,4.5,4.5)
 for(const i of [-2,2]){
  part(box,0xe4b575,12+i,27,5.16,.48,4.8,4.85)
  part(box,0xe4b575,12,27+i,5.16,4.8,.48,4.85)
 }
 part(box,0xe4b575,12,27,7.52,5.1,.52,.22,.785)
 for(const r of [.7,1.05,1.4,1.75])part(hoop,0xe3c18c,6,27,3.1,r,r,1.5)
 const geo=new T.BufferGeometry(),pos=[],normal=[],color=[],uv=[]
 for(const [g,c,lengthwise] of parts){
  pos.push(...g.attributes.position.array)
  normal.push(...g.attributes.normal.array)
  const offset=pos.length*.017
  for(let i=0;i<g.attributes.position.count;i++){
   color.push(c.r,c.g,c.b)
   const u=g.attributes.uv.getX(i),v=g.attributes.uv.getY(i)
   if(lengthwise)uv.push(v,u+offset)
   else uv.push(u,v+offset)
  }
 }
 for(const [name,data] of [['position',pos],['normal',normal],['color',color]])
  geo.setAttribute(name,new T.Float32BufferAttribute(data,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 const canvas=document.createElement('canvas')
 canvas.width=512;canvas.height=256
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#fff'
 ctx.fillRect(0,0,512,256)
 for(let i=0;i<550;i++){
  const x=Math.random()*600-150,y=Math.random()*256
  ctx.strokeStyle='rgba(85,50,25,'+(.08+Math.random()*.32)+')'
  ctx.beginPath()
  ctx.moveTo(x,y)
  ctx.bezierCurveTo(x+60,y+3,x+110,y-4,x+150,y+1)
  ctx.stroke()
 }
 const wood=new T.CanvasTexture(canvas)
 wood.wrapS=wood.wrapT=T.RepeatWrapping
 wood.colorSpace=T.SRGBColorSpace
 const model=new T.Mesh(geo,new T.MeshStandardMaterial({map:wood,vertexColors:true,roughness:.85}))
 model.castShadow=model.receiveShadow=true
 return model
}
function label([x,y],css,text,z=6){

 const e=document.createElement(css==='hit'||css==='inspect'?'button':'span')
 e.className=css
 e.anchor=new T.Vector3(x,-y,z)
 project(e)
 e.textContent=text
 $('labels').append(e)
 return e
}
function draw(active,stateSnapshot=state){
 const state=stateSnapshot
 group.clear()
 $('labels').replaceChildren()
 const {sites,edges,tiles,ports}=state
 const mid=([a,b])=>[0,1].map(i=>(sites[a][i]+sites[b][i])/2)
 world.build(tiles)
 if(!flat)world.grade(sites,edges,drawPieces.plan(state,colors))
 tiles.forEach(([x,y,r,n],i)=>{
  mesh(hex,0x675e54,x,y,0)

  if(n){
   const token=label([x,y],'token',n)
   if(i===state.robber)token.classList.add('blocked')
   else if(n===state.roll)token.classList.add('producing')
   token.dataset.pips='•'.repeat(6-Math.abs(7-n))
   if(n===6||n===8)token.style.color='#c12d19'
   token.title=resources[r]
  }
 })
 for(const [index,port] of ports.entries()){
  const [x,y]=mid(port),r=port[2]
  const [a,b]=port.map(i=>sites[i])
  const dx=b[1]-a[1],dy=a[0]-b[0],sign=Math.sign(dx*x+dy*y)
  const dock=docks[index]??=dockModel.clone()
  dock.position.set(x,-y,0)
  dock.rotation.z=Math.atan2(-sign*dy,sign*dx)-Math.PI/2
  group.add(dock)
  const pos=[x+sign*dx*.72,y+sign*dy*.72]
  const tag=label(pos,'port',r<0?'3:1':resources[r]+' 2:1',4)
  tag.shore=new T.Vector3(x,-y,4)
  project(tag)
 }
 drawPieces(group,state,seats,colors,!lobby&&state.winner<0,!flat,docks)
 renderer.shadowMap.needsUpdate=true
 const placing=active&&(building>=0||state.setup||state.freeRoads||state.moves.some(([k])=>k===9))
 if(!lobby&&!placing)for(const site of sitesFor(state,log)){
  const e=label(sites[site.i],'inspect','',site.level===2?14:9)
  e.title='View P'+(site.owner+1)+' site luck'
  e.setAttribute('aria-label',e.title)
  e.onclick=()=>{
   if(busy)return
   clearTimeout(timer)
   $('siteStats').innerHTML=detail(site,log,resources,player)
   $('siteDialog').showModal()
  }
 }
 if(active)state.moves.forEach(([k,i],index)=>{
  if(![0,1,2,9].includes(k))return
  if(state.moves.some(([kind])=>kind===4)&&k!==building)return
  const pos=k===1?mid(edges[i]):k===9?tiles[i]:sites[i]
  const e=label(pos,'hit','',k===2?19:6)
  if(k===2||k===9)e.classList.add('ring')
  e.title=paths[k]+' '+(i+1)
  e.onclick=()=>request({index})
 })
 renderer.render(scene,camera)
}
new ResizeObserver(()=>{
 const width=$('board').clientWidth
 const pixels=Math.max(1,width*board.clientHeight)
 renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio,1.8),2.5,Math.sqrt(6500000/pixels)))
 renderer.setSize(width,board.clientHeight,false)
 camera.aspect=width/board.clientHeight
 camera.updateProjectionMatrix()
 update()
 renderer.render(scene,camera)
}).observe($('board'))

let state, seats=[0,1,1], lobby=true, paused=false, busy=false, timer
const panel=$('panel')
const player=i=>`<i style="background:${colors[i]}"></i> P${i+1}`
const btn=(text,cmd,primary=false)=>`<button data-cmd="${cmd}" class="${primary?'primary':''}">${text}</button>`
function screenPoint(pos){
 if(!pos)return
 const v=new T.Vector3(pos[0],-pos[1],10).project(camera)
 if(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))>1)return
 const rect=board.getBoundingClientRect()
 return [rect.left+(1+v.x)*rect.width/2,rect.top+(1-v.y)*rect.height/2]
}
async function animateRoll(label,numbers,opening=false){
 const status=$('diceResult')
 $('rollArea').classList.add('rolling')
 status.textContent=label
 try{
  cue("dice")
  const quick=fast&&(opening||seats[state.actor])
  await diceTable.roll(numbers,opening,quick)
  status.textContent=opening?label+' · '+(numbers[0]+numbers[1]):''
  await new Promise(resolve=>setTimeout(resolve,quick?110:opening?550:850))
 }catch(error){
  console.error(error)
 }
 $('rollArea').classList.remove('rolling')
}
async function startGame(){
 busy=true
 updateTray()
 panel.inert=true
 let previous=-1,round=0
 for(const [seat,a,b] of state.opening||[]){
  if(seat<=previous)round++
  previous=seat
  await animateRoll((round?'Tie-break':'Opening roll')+' · P'+(seat+1),[a,b],true)
 }
 busy=false
 panel.inert=false
 lobby=false
 render()
 if(settings.open)refreshSave()
}
const rollTray=$('rollTray')
function rollIndex(){
 if(!state||lobby||paused||busy||state.winner>=0||seats[state.actor])return -1
 return state.moves.findIndex(([kind])=>kind===5)
}
function updateTray(){
 $('mobilePause').disabled=busy
 rollTray.disabled=rollIndex()<0
 $('rollArea').hidden=lobby&&!busy
 $('diceResult').textContent=''
}
rollTray.onclick=()=>{
 const index=rollIndex()
 if(index>=0)request({index})
}
// A trade must actually spend the discounted rate. AI commands can be opaque,
// so match the bank delta to a legal exchange, including the received good.
function usedPort(before,after){
 const delta=after.bank.map((n,i)=>n-before.bank[i])
 const give=delta.findIndex(n=>n===2||n===3),get=delta.indexOf(-1)
 if(give<0||get<0||delta.filter(Boolean).length!==2||before.rates[give]!==delta[give]||
    !before.moves.some(([kind,a,b])=>kind===3&&a===give&&b===get))return -1
 return before.ports.findIndex(([a,b,type])=>type===(delta[give]===2?give:-1)&&
  [a,b].some(i=>before.sites[i][2]===before.actor))
}
async function boardShot(before,after){
 const site=after.sites.findIndex((v,i)=>v[3]!==before.sites[i][3])
 const edge=after.edges.findIndex((v,i)=>v[2]!==before.edges[i][2])
 const port=site<0&&edge<0?usedPort(before,after):-1
 if(site<0&&edge<0&&port<0)return
 highlight=null
 const labels=$('labels')
 const visibility=labels.style.visibility
 const duration=port>=0?3300:edge>=0?2100:after.sites[site][3]===2?3900:3300
 const ship=port>=0?drawPieces.ship(colors[before.actor]):null
 const start=camera.position.clone()
 const startAim=camera.getWorldDirection(new T.Vector3()).multiplyScalar(start.distanceTo(focus)).add(start)
 const wake=ship?new T.Points(new T.BufferGeometry(),new T.PointsMaterial({
  size:.48,color:0xe3ffff,transparent:true,opacity:.77,depthWrite:false
 })):null
 const soundtrack=new AbortController()
 let build
 try{
  labels.style.visibility='hidden'
  draw(false,after)
  const target=ship?docks[port]:drawPieces.structures.get(site>=0?'site'+site:'edge'+edge)
  if(!target)return
  if(ship){
   target.add(ship,wake)
   wake.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(3*240),3))
   wake.frustumCulled=false
  }
  else build=assembly(target,edge>=0)
  const center=target.position.clone()
  center.z+=site>=0?5:ship?6:0
  world.detail(6,center)
  const sound=ship?'departure':edge>=0?'paving':after.sites[site][3]===2?'masonry':'timber'
  cue(sound,ship?0:duration*.00019,soundtrack.signal)
  const now=performance.now()
  const smooth=T.MathUtils.smoothstep
  while(!flat&&!paused&&!document.hidden){
   const t=Math.min(1,(performance.now()-now)/duration)
   const k=smooth(t,0,.26)*(1-smooth(t,.78,1))
   const progress=smooth(t,.15,.83)
   const aim=center.clone()
   const angle=target.rotation.z
   const offset=new T.Vector3()
   if(ship){
    ship.position.set(36*progress,39+15*progress*progress,-2+.55*Math.sin(t*9))
    ship.rotation.set(.045*Math.sin(t*10),.045*Math.cos(t*8),.72*progress)
    const foam=wake.geometry.attributes.position
    for(let i=0;i<foam.count;i++){
     const u=(i*.618034+t*.54)%1
     const distance=progress*u
     const x=36*(progress-distance)-8+Math.sin(i*7.77)
     const y=39+15*(progress-distance)**2+(i%2?1:-1)*(2+distance*6+Math.sin(i*43))
     foam.setXYZ(i,x,y,-1.45+.45*Math.sin(i+t*17))
    }
    foam.needsUpdate=true
    wake.material.opacity=.8*smooth(progress,0,.23)
    aim.add(new T.Vector3(ship.position.x*.94,ship.position.y-2,0).applyAxisAngle(camera.up,angle))
    offset.set(29-18*t,50,24)
   }else{
    build.step(progress)
    if(edge>=0||site>=0)drawPieces.buildProgress(site,progress,site>=0&&before.sites[site][3]===0)
    if(edge>=0){
     aim.add(new T.Vector3(28*(progress-.5),0,0).applyAxisAngle(camera.up,angle))
     offset.set(21,-32,41)
    }else offset.set(18-28*t,-36,35)
   }
   offset.multiplyScalar(Math.max(1,.95/camera.aspect)).applyAxisAngle(camera.up,angle)
   if(!ship){
    // Lift the shot over trees between the lens and the work site.
    const horizon=world.canopy(aim,offset)
    offset.z=Math.max(offset.z,Math.min(68,horizon))
   }
   const end=offset.add(aim)
   end.z=Math.max(end.z,world.elevation(end.x,end.y)+7)
   camera.position.lerpVectors(start,end,k)
   // Keep the subject framed even on the opposite side of the island.
   camera.position.z+=Math.sin(k*Math.PI)*Math.min(65,start.distanceTo(end)*.26)
   camera.lookAt(aim.lerp(startAim,1-k))
   updateProjection()
   camera.updateMatrixWorld()
   renderer.shadowMap.needsUpdate=true
   if(t>=1)break
   await new Promise(requestAnimationFrame)
  }
 }finally{
  soundtrack.abort()
  build?.finish()
  if(site>=0||edge>=0)drawPieces.buildProgress(site,1)
  ship?.removeFromParent()
  if(wake){
   wake.removeFromParent()
   wake.geometry.dispose()
   wake.material.dispose()
  }
  labels.style.visibility=visibility
  renderer.shadowMap.needsUpdate=true
  update()
 }
}
async function request(payload){
 if(busy)return
 busy=true
 updateTray()
 panel.inert=true
 clearTimeout(timer)
 $('notice').textContent=''
 try{
  const response=offline?null:await fetch('/play',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,version:state?.version})})
  const data=offline?await offline(payload,msg=>{($('aiStatus')||$('notice')).textContent=msg}):await response.json()
  if(data.error)throw Error(data.error)
  if(!payload.seats&&!state.roll&&data.roll&&data.die1){
   $('notice').textContent=''
   await animateRoll('Player '+(state.actor+1),[data.die1,data.die2])
   frequencies[data.roll-2]++
   log.rolls.push(data.roll)
  }
  if(payload.seats||state.current!==data.current)declines.clear()
  if(payload.seats){
   frequencies.fill(0)
   log={starts:{},rolls:[]}
   homes(data,colors,true)
   diceTable.reset()
   $('diceResult').textContent='Ready to roll'
  }
  if(!payload.seats){
   if(flat)followMove(state,data)
   try{
    const quick=fast&&seats[state.actor]
    const cinematic=!flat&&!paused&&!quick&&!matchMedia('(prefers-reduced-motion: reduce)').matches
    await feedback(state,data,screenPoint,drawPieces.bases,quick,cinematic)
    if(cinematic)
     await boardShot(state,data)
   }
   catch(error){console.error(error)}
  }
  resetTurn()
  confirmEnd=false
  $('controls').scrollTop=0
  if(!payload.seats&&state.choose<0&&data.choose===0){
   const result=$('monopolyResult')
   result.textContent='Monopoly · '+data.event
   result.getAnimations().forEach(animation=>animation.cancel())
   result.animate([{opacity:1},{opacity:1,offset:.85},{opacity:0}],3600)
  }
  if(payload.seats)actions=[]
  else actions.push(data.command)
  state=data
  record(log,state)
  if(settings.open)showDistribution()
  $('notice').textContent=''
  if(payload.replay)await startGame()
  else render()
 }catch(error){
  $('notice').textContent=error.message
  if(!lobby&&seats[state.actor]){
   if($('aiStatus'))$('aiStatus').textContent='AI unavailable'
   $('notice').textContent=types[seats[state.actor]]+' could not move. '+error.message
   const retry=document.createElement('button')
   retry.textContent='Retry AI'
   retry.onclick=()=>request({})
   $('notice').append(' ',retry)
   $('controls').prepend($('notice'))
  }
 }finally{busy=false;panel.inert=false;updateTray();if(settings.open)refreshSave()}
}
function openingResults(){
 if(!state.opening)return ''
 const rounds=[]
 let previous=-1
 for(const [seat,a,b] of state.opening){
  if(seat<=previous||!rounds.length)rounds.push([])
  rounds.at(-1).push(`<span>${player(seat)} &nbsp;${a} + ${b} = <strong>${a+b}</strong></span>`)
  previous=seat
 }
 const rows=rounds.map((rolls,i)=>`<small>${i?'Tie-break '+i:'Opening rolls'}</small><div class="row">${rolls.join('')}</div>`).join('')
 return `<details id="opening" ${state.setup?'open':''}><summary>Player ${state.firstSeat+1} won the opening roll</summary>${rows}</details>`
}
// Keep a manual collapse through redraws, but reopen for the next decision.
const mobile=matchMedia('(max-width:720px) and (orientation:portrait),(max-height:540px) and (orientation:landscape)')
const drawer=$('drawerToggle')
let lastDecision
function expandDrawer(open){
 drawer.setAttribute('aria-expanded',String(open))
 document.body.classList.toggle('expanded',open)
}
drawer.onclick=()=>expandDrawer(drawer.getAttribute('aria-expanded')!=='true')
$('mobilePause').onclick=()=>panel.querySelector('[data-cmd=pause]')?.click()
function placeScores(){
 const scores=$('scores')
 if(scores)(mobile.matches?$('matchInfo'):panel).append(scores)
}
mobile.onchange=placeScores
function turnLayout(mode,label=''){
 document.body.dataset.mode=mode
 $('matchInfo').replaceChildren()
 const decision=mode+':'+state.actor+':'+(state.poll?'trade':state.moves.some(([k])=>k===4)?'regular':state.moves[0]?.[0])
 if(decision!==lastDecision)expandDrawer(mode==='actions')
 lastDecision=decision
 drawer.textContent=label
 $('mobileStatus').textContent=label
 $('mobilePause').hidden=lobby||paused||state.winner>=0
 rollTray.dataset.label='P'+(state.actor+1)+' · Roll dice'
}
function render(){
 updateTray()
 clearTimeout(timer)
 const {actor,players,moves,winner,roll}=state
 const human=!seats[actor]
 const live=!lobby&&!paused&&winner<0
 const pass=live&&human?autoPass(state):-1
 if(pass>=0){
  panel.replaceChildren()
  $('mobileStatus').textContent=drawer.textContent='Continuing turn'
  if(!settings.open)timer=setTimeout(()=>request({index:pass}),0)
  return
 }
 const local=seats.indexOf(0)
 const viewer=human?actor:local===seats.lastIndexOf(0)?local:-1
 hand(state,live?viewer:-1,request)
 update()
 draw(live&&human)
 homes(state,colors,lobby,screenPoint,drawPieces.bases)
 if(lobby){
  turnLayout('setup')
  panel.innerHTML=`<small>Local game</small><h1>Set the table</h1><p class="touchHelp">Drag to rotate · Pinch to zoom</p><p class="mouseHelp">Right-drag to orbit. Scroll over a tile to zoom. Double-click open water or terrain to reset.</p>
  <div class="row">${[2,3,4].map(n=>btn(n+' seats','n'+n,n===seats.length)).join('')}</div><hr>
  ${seats.map((id,i)=>`<div class="row seatChoice">${player(i)} <select aria-label="Player ${i+1}" data-seat="${i}">${Object.entries(types).map(([j,name])=>`<option value="${j}" ${id===Number(j)?'selected':''}>${name}</option>`).join('')}</select>${swatches(i)}</div>`).join('')}
  <p class="balance" title="Best junction production per 36 rolls and the difference between the strongest and weakest simulated two-site drafts">${balance(state)}</p>
  ${speedToggle()}
  <div class="row">${btn('Shuffle map','shuffle')}${btn('Start game','start',true)}</div>
  ${offline&&seats.includes(5)?'<p>Meridian downloads on its first turn (102 MB).</p>':''}
  ${offline&&seats.includes(4)?'<p>Harbor v2 downloads on its first turn (36 MB).</p>':''}
  <p>Highest opening roll goes first. Place a settlement and a road, then repeat in reverse order.</p>`
  return
 }
 const seat='P'+(actor+1)
 const mode=!live?'summary':!human?'waiting':moves.some(([k])=>k===5)?'roll':'actions'
 let label=seat+' · '+(state.poll?'Trade':'Actions'+(roll?' · Rolled '+roll:''))
 if(!human)label=seat+' · Thinking…'
 const scores=players.map((q,i)=>`<div data-seat-marker="${i}" class="score ${i===state.current?'owner':''}" title="${i===state.current?'Turn owner · ':''}${types[seats[i]]}">${player(i)} <span>${q.road} road ${state.longest===i?'★':''} · ${q.army} knights ${state.army===i?'★':''}</span><strong>${q.points-(winner>=0||live&&i===viewer?q.dev[4]:0)} VP</strong></div>`).join('')
 const active=winner>=0?'Player '+(winner+1)+' wins':paused?'Paused':player(actor)+' · '+types[seats[actor]]
 let html=`<div class="turnTitle"><h2>${active}</h2>${live?btn('Pause','pause'):''}</div>`
 if(live&&human){
  const regular=moves.some(([k])=>k===4||k===5)
  const forced=moves[0]?.[0]
  if(state.poll){
   html+=offers(state)
   if(actor!==state.current&&seats[state.current]&&moves.some(([k])=>k===14)){
    html+=btn('Pass on all offers this turn','passAll')
    if(!settings.open&&declines.has(actor))timer=setTimeout(()=>request({index:moves.findIndex(([k])=>k===14)}),50)
   }
  }
  else if(!regular){
   const prompt=['Place a settlement','Place a road','','','','','','','Discard '+state.owed+' more','Move the robber','Choose a victim',state.choose<0?'Monopoly · choose a resource':'Year of Plenty · choose a resource'][forced]
   label=seat+' · '+prompt
   html+=`<h2 class="prompt">${prompt}</h2>`
   if([0,1,9].includes(forced))html+='<p class="prompt">Choose a highlighted spot on the island.</p>'
   if([8,10,11].includes(forced))html+='<div class="row">'+moves.map(([k,x],i)=>btn(k===10?'Player '+(x+1):resources[x],i)).join('')+'</div>'
  }
  if(regular){
   html+=menu(state)
   const end=moves.findIndex(([k])=>k===4||k===5)
   if(moves[end][0]===4)html+=`<div class="row">${btn("End turn",end,true)}</div>`
  }
 }else if(live){
  html+='<p id="aiStatus">Choosing a move…</p>'
  const firstPlacement=state.setup&&players.every(q=>q.points===0)
  if(!settings.open)timer=setTimeout(()=>request({}),fast?240:firstPlacement?2200:1650)
 }
 if(paused){
  html+=confirmEnd?`<p>End this match and lose its progress?</p><div class="row">${btn('Cancel','cancelEnd')}${btn('End match','new',true)}</div>`:
   speedToggle()+`<div class="row">${btn('Resume','pause',true)}${btn('End match','confirmEnd')}</div>`
 }else if(winner>=0)html+=`<div class="row">${btn('Play again','again',true)}${btn('New game','new')}</div>`
 turnLayout(mode,label)
 panel.innerHTML=html+'<section id="scores"><hr>'+scores+(state.setup?openingResults():'')+'</section>'
 placeScores()
}
panel.onchange=e=>{
 if(e.target.matches('select')){
  seats[+e.target.dataset.seat]=+e.target.value
  request({seats,keepMap:true})
 }
}
panel.onclick=e=>{
 const cmd=e.target.closest('button')?.dataset.cmd
 if(cmd===undefined||busy)return
 if(/^n\d$/.test(cmd)){
  seats=Array.from({length:+cmd[1]},(_,i)=>seats[i]??1)
  request({seats,keepMap:true})
 }else if(cmd.startsWith('color:')){
  const [,seat,index]=cmd.split(':').map(Number)
  const other=colors.indexOf(palette[index])
  ;[colors[seat],colors[other]]=[colors[other],colors[seat]]
  render()
 }else if(cmd==='speed'){
  fast=!fast;render()
 }else if(cmd==='passAll'){
  declines.add(state.actor)
  request({index:state.moves.findIndex(([k])=>k===14)})
 }else if(cmd==='confirmEnd'||cmd==='cancelEnd'){
  confirmEnd=cmd==='confirmEnd';render()
 }else if(cmd==='again'){
  request({seats,replay:true})
 }else if(cmd==='shuffle'||cmd==='new'){
  paused=false;lobby=true;request({seats})
 }else if(cmd==='start'){
  startGame()
 }else if(cmd==='pause'){
  confirmEnd=false;paused=!paused;render()
 }else if(menuAction(cmd,request)){
  if(!busy){
   render()
   const focusButton=Array.from(panel.querySelectorAll('button')).find(b=>b.dataset.cmd===cmd)
   focusButton?.focus({preventScroll:true})
  }
 }else request({index:+cmd})
}
const settings=$('settings')
const frequencies=Array(11).fill(0)
$('siteDialog').onclose=()=>{if(!busy)render()}
$('siteDialog').onclick=e=>{if(e.target===$('siteDialog'))e.target.close()}
function showDistribution(){
 $('favorability').innerHTML=state&&!lobby?dashboard(state,log,colors,player):''
 const total=frequencies.reduce((sum,n)=>sum+n,0)
 $('rollTotal').textContent=total+' turn roll'+(total===1?'':'s')
 const actual=frequencies.map(n=>100*n/(total||1))
 const expected=frequencies.map((_,i)=>100*(6-Math.abs(i-5))/36)
 const max=Math.ceil(Math.max(20,...actual)/10)*10
 const x=i=>25+50*i,y=p=>188-168*p/max
 const line=values=>values.map((v,i)=>x(i)+','+y(v)).join(' ')
 $('distribution').innerHTML=`
  <svg viewBox="0 0 550 200" preserveAspectRatio="none" aria-hidden="true">
   ${[0,.25,.5,.75,1].map(k=>`<path d="M0 ${y(k*max)}h550" stroke="#416068"/>`).join('')}
   <polyline points="${line(expected)}" fill="none" stroke="#a2dcd9" stroke-width="2.5" stroke-dasharray="7 5"/>
   ${total?`<polygon points="25,188 ${line(actual)} 525,188" fill="#ffbd561f"/>
    <polyline points="${line(actual)}" fill="none" stroke="#ffc570" stroke-linejoin="round" stroke-width="3"/>
    ${actual.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="#ffc570" stroke="#102c34" stroke-width="2"/>`).join('')}`:''}
  </svg>
  <table aria-label="Roll totals and counts"><thead><tr>${frequencies.map((_,i)=>`<th scope="col">${i+2}</th>`).join('')}</tr></thead>
  <tbody><tr>${frequencies.map((n,i)=>`<td title="${actual[i].toFixed(1)}% of rolls">${n}</td>`).join('')}</tr></tbody></table>`
 $('rollNote').textContent=total?'Counts appear below each total. Opening rolls are excluded.':'The match curve appears after the first turn roll.'
}
const saveKey='tide.match.v1'
let actions=[],loading=false
function validSave(s){
 const list=(a,n,test)=>Array.isArray(a)&&a.length===n&&a.every(test)
 const count=n=>Number.isSafeInteger(n)&&n>=0
 const seat=n=>count(n)&&n<s.players.length
 return s?.format===1&&s.engine===(offline?'wasm':'native')&&count(s.seed)&&s.seed<=4294967295&&
  Array.isArray(s.players)&&s.players.length>=2&&s.players.length<=4&&s.players.every(n=>count(n)&&n<6)&&
  list(s.colors,4,c=>palette.includes(c))&&new Set(s.colors).size===4&&
  (s.log===undefined||(Array.isArray(s.log?.rolls)&&s.log.rolls.length<=s.actions.length&&
   s.log.rolls.every(n=>count(n)&&n>=2&&n<=12)&&s.log.starts&&typeof s.log.starts==='object'&&
   Object.values(s.log.starts).every(n=>count(n)&&n<=s.log.rolls.length)))&&
  list(s.frequencies,11,count)&&list(s.history,s.players.length,a=>Array.isArray(a)&&a.length<=25&&a.every(i=>count(i)&&i>=5&&i<=8))&&
  Array.isArray(s.declines)&&s.declines.every(seat)&&Array.isArray(s.actions)&&s.actions.length<=50000&&
  typeof s.expected==='string'&&count(s.savedAt)
}
function refreshSave(message){
 const save=$('saveMatch'),load=$('loadMatch'),info=$('saveInfo')
 save.disabled=busy||loading||lobby||!state||state.winner>=0
 load.disabled=true
 try{
  const raw=localStorage.getItem(saveKey)
  let slot
  try{slot=JSON.parse(raw)}catch{}
  const valid=validSave(slot)
  load.disabled=busy||loading||!valid
  info.textContent=message||(busy?'Finishing the current move…':valid?
   slot.players.length+' players · Saved '+new Date(slot.savedAt).toLocaleString():
   raw?'This save is damaged or incompatible.':'One save slot in this browser on this device.')
 }catch{
  save.disabled=true
  info.textContent='Browser storage is unavailable.'
 }
}
$('saveMatch').onclick=()=>{
 try{
  if(localStorage.getItem(saveKey)&&!confirm('Replace your saved game with this match?'))return
  const {version,seats:players,seed,command,...position}=state
  const slot={format:1,engine:offline?'wasm':'native',savedAt:Date.now(),seed,players,actions,
   expected:JSON.stringify(position),colors,fast,frequencies,log,history:playedCards(),declines:[...declines]}
  if(!validSave(slot))throw Error('This match cannot be saved. Reload the latest game version.')
  localStorage.setItem(saveKey,JSON.stringify(slot))
  refreshSave('Game saved in this browser · '+new Date(slot.savedAt).toLocaleTimeString())
 }catch(e){refreshSave('Save failed. '+e.message)}
}
$('loadMatch').onclick=async()=>{
 if(loading||busy)return
 if(!lobby&&state.winner<0&&!confirm('Load the saved match? Any unsaved progress in this match will be lost.'))return
 loading=true
 refreshSave('Restoring match…')
 try{
  const slot=JSON.parse(localStorage.getItem(saveKey))
  if(!validSave(slot))throw Error('Invalid or incompatible save.')
  if(slot.players.some(id=>!(id in types))){
   if(!confirm('This save uses a retired AI. Continue with Harbor v2 for those seats?'))return
   slot.players=slot.players.map(id=>id in types?id:4)
  }
  const data=offline?await offline({restore:slot}):await (await fetch('/play',{method:'POST',
   headers:{'Content-Type':'application/json'},body:JSON.stringify({restore:slot,version:state.version})})).json()
  if(data.error)throw Error(data.error)
  state=data
  seats=slot.players
  actions=slot.actions
  log=slot.log??{starts:{},rolls:[],partial:true}
  record(log,state)
  colors.splice(0,4,...slot.colors)
  fast=Boolean(slot.fast)
  frequencies.splice(0,11,...slot.frequencies)
  declines.clear()
  slot.declines.forEach(i=>declines.add(i))
  restoreCards(slot.history)
  resetTurn()
  lobby=paused=confirmEnd=false
  highlight=null
  zoom=1
  yaw=0
  tilt=.52
  focus.set(0,0,0)
  diceTable.reset(state.roll?[state.die1,state.die2]:null)
  $('monopolyResult').getAnimations().forEach(a=>a.cancel())
  $('notice').textContent=''
  $('controls').scrollTop=0
  settings.close()
 }catch(e){refreshSave('Load failed. '+e.message)}
 finally{
  loading=false
  if(settings.open)refreshSave($('saveInfo').textContent==='Restoring match…'?'':$('saveInfo').textContent)
 }
}
settings.oncancel=e=>{if(loading)e.preventDefault()}
settings.onclose=()=>{if(state&&!busy)render()}
$('gear').onclick=()=>{
 clearTimeout(timer)
 refreshSave()
 showDistribution()
 settings.showModal()
}
$('closeSettings').onclick=()=>{if(!loading)settings.close()}
settings.onclick=e=>{
 if(!loading&&e.target===settings)settings.close()
}

document.onkeydown=e=>{
 if(settings.open||$('siteDialog').open)return
 if(e.key==='Escape'&&!lobby&&!busy&&state.winner<0){if(confirmEnd)confirmEnd=false;else paused=!paused;render()}
}
request({seats})


async function landscape(scene,renderer,sun){
 const time={value:0}, centers={value:Array.from({length:19},()=>new T.Vector2())}
 renderer.shadowMap.enabled=true
 renderer.shadowMap.autoUpdate=false
 sun.castShadow=true
 sun.shadow.mapSize.set(4096,4096)
 Object.assign(sun.shadow.camera,{left:-260,right:260,top:260,bottom:-260,far:1100})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.normalBias=.105
 sun.shadow.bias=-.000055
 const textures=new T.TextureLoader()
 const pending=[]
 let loaded=0
 function loadMap(url){
  let map
  pending.push(new Promise((resolve,reject)=>{
   map=textures.load(url,()=>{
    $('panel').textContent='Loading board artwork… '+(++loaded)+' / '+pending.length
    resolve()
   },undefined,()=>reject(new Error('Could not load '+url)))
  }))
  return map
 }
 function texture(name,linear=false,repeat=false){
  const map=loadMap('./nature/'+name+'.webp')
  if(!linear)map.colorSpace=T.SRGBColorSpace
  map.flipY=repeat
  map.anisotropy=name==='waves'?4:Math.min(16,renderer.capabilities.getMaxAnisotropy())
  if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping
  return map
 }
 // Use the same moving water level for the surface, wet sand and breakers.
 const swellShader=`
 float waterLevel(vec2 q,float t){
  return -2.+.78*sin(dot(q,vec2(.09,.22))-t*1.5)+.36*sin(dot(q,vec2(-.25,.17))-t*1.7);
 }
 `
 const haze=new T.Color(.64,.77,.83)
 const sea=new T.Mesh(new T.PlaneGeometry(2,2,224,224),new T.ShaderMaterial({
 uniforms:{time,centers,waves:{value:texture('waves',true,true)}},
 vertexShader:swellShader+`
 varying vec3 p;
 uniform float time;
 void main(){
  vec2 q=position.xy*(580.+4200.*pow(abs(position.xy),vec2(12.)));
  p=vec3(q,waterLevel(q,time));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
 fragmentShader:`
 varying vec3 p;
 uniform float time;
 uniform sampler2D waves;
 uniform vec2 centers[19];
 float hash(vec2 q){vec3 a=fract(q.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float noise(vec2 q){
 vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){
 vec2 q=p.xy;
 float d=1000.;
 for(int i=0;i<19;i++){
 vec2 a=abs(q-centers[i]);
 // Fold into the sector facing the right edge, then measure to its segment.
 float sector=max(0.,dot(a,vec2(-.5,.8660254)));
 a.x+=sector;
 a.y=abs(a.y-1.7320508*sector);
 d=min(d,length(max(a-vec2(43.30127,25.),0.)));}
 float t=time*.65;
 float h=0.,amp=1.;
 vec2 u=q*vec2(.057,.12);
 for(int i=0;i<5;i++){
 h+=amp*noise(u+vec2(t,-.55*t));
 u=mat2(1.78,1.03,-1.03,1.78)*u;
 amp*=.51;t*=-1.24;}
 vec3 v=normalize(cameraPosition-p);
 vec2 drift=vec2(.017,.031)*time;
 vec2 ripple=texture2D(waves,q/124.-drift).rg-.5;
 ripple+=.72*(texture2D(waves,q.yx/49.+drift*.83).gr-.5);
 ripple+=.42*(texture2D(waves,q/15.-drift*1.33).rg-.5);
 vec2 swell=vec2(.09,.22)*.78*cos(dot(q,vec2(.09,.22))-time*1.5)
           +vec2(-.25,.17)*.36*cos(dot(q,vec2(-.25,.17))-time*1.7);
 vec3 n=normalize(vec3(ripple-swell,1.));
 vec3 refl=reflect(-v,n);
 float f=.025+.975*pow(1.-clamp(dot(v,n),0.,1.),5.);
 float glint=max(0.,dot(refl,normalize(vec3(-.5,.6,.84))));
 float beach=max(0.,d+6.*(h-1.)+p.z+2.);
 vec3 water=mix(vec3(.034,.46,.39),vec3(.001,.048,.102),1.-exp(-beach*.054));
 water*=.46+.45*h+.21*n.y;
 vec3 sky=mix(vec3(.46,.62,.75),vec3(.14,.35,.61),smoothstep(.0,.86,refl.z));
 vec3 c=mix(water,sky,f*.76);
 c+=vec3(1.,.9,.71)*(pow(glint,410.)*1.85+pow(glint,38.)*.11);
 float lace=noise(q*1.15+ripple*3.+time*.39);
 float shore=d-7.6+1.45*(p.z+2.)+1.9*(h-1.);
 float breaker=.5+.5*cos(shore*.86+time*1.7+2.*h);
 float froth=exp(-abs(shore)*.35)*(.52+.46*breaker)+.49*lace;
 froth+=.17*noise(q*3.7+time*.45);
 froth+=.38*pow(breaker,5.)*exp(-abs(shore)*.095);
 c=mix(c,vec3(.82,.97,1.),smoothstep(.72,1.49,froth));
 // A long, faint veil before the main bank softens the horizon at low angles.
 float fog=.32*smoothstep(90.,460.,d)+.68*smoothstep(155.,760.,d);
 c=mix(c,vec3(.64,.77,.83),fog);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`
 }))
 sea.frustumCulled=false
 sea.material.onBeforeCompile=shader=>muteLandscape(shader,.68,.97)
 scene.add(sea)
 const land=new T.Group()
 // Shared land-use mask deforms ground, thins wheat and clears scenery at foundations.
 const mask=document.createElement('canvas')
 mask.width=mask.height=1024
 const ctx=mask.getContext('2d',{willReadFrequently:true})
 const cut=new T.CanvasTexture(mask)
 cut.flipY=false
 let grading='',surface,originalHeight,originalColor,pixels
 function clearance(x,y){
  return pixels?pixels[4*(Math.floor(512+y*2)*1024+Math.floor(512+x*2))]/255:0
 }
 function grade(sites,edges,yards){
  const signature=JSON.stringify([sites,edges])
  if(signature===grading)return
  grading=signature
  // Opaque black gives the CPU and the vertex shader the same blurred coverage.
  ctx.fillStyle='black'
  ctx.fillRect(0,0,1024,1024)
  ctx.lineCap='round'
  ctx.strokeStyle=ctx.fillStyle='white'
  ctx.filter='blur(3px)'
  for(const [a,b,p] of edges)if(p>=0){
   ctx.beginPath()
   ctx.lineWidth=15
   ctx.moveTo(512+2*sites[a][0],512-2*sites[a][1])
   ctx.lineTo(512+2*sites[b][0],512-2*sites[b][1])
   ctx.stroke()
  }
  for(const [x,y,p,l] of sites)if(p>=0){
   ctx.beginPath()
   ctx.arc(512+2*x,512-2*y,l===2?25:21,0,2*Math.PI)
   ctx.fill()
  }
  for(const yard of yards){
   ctx.beginPath()
   ctx.lineWidth=8.5
   ctx.moveTo(512+2*yard.sx,512+2*yard.sy)
   ctx.lineTo(512+2*yard.x,512+2*yard.y)
   ctx.stroke()
   ctx.save()
   ctx.translate(512+2*yard.x,512+2*yard.y)
   ctx.rotate(yard.angle)
   ctx.beginPath()
   ctx.roundRect(-16,-15,32,32,7)
   ctx.fill()
   ctx.restore()
  }
  ctx.filter='none'
  // Preserve red as the grading mask. Multiply green to encode broad contact
  // shadows under structural footprints, including small props between texels.
  ctx.save()
  ctx.globalCompositeOperation='multiply'
  function shade(x,y,w,h,strength){
   ctx.save()
   ctx.translate(x,y)
   ctx.scale(w,h)
   const ink=ctx.createRadialGradient(0,0,.04,0,0,1)
   ink.addColorStop(0,'rgba(255,0,0,'+strength+')')
   ink.addColorStop(.59,'rgba(255,0,0,'+strength*.72+')')
   ink.addColorStop(1,'rgba(255,0,0,0)')
   ctx.fillStyle=ink
   ctx.fillRect(-1,-1,2,2)
   ctx.restore()
  }
  ctx.translate(512,512)
  ctx.scale(2,2)
  for(const [x,y,p,level] of sites)if(p>=0)shade(x,-y,level===2?11.4:8.2,level===2?11.4:8.2,.87)
  const footprints=[
   [[0,3,8,3.9],[-3.51,-2,2.31,2.42],[3.8,-.52,2.69,1.81]],
   [[-2.62,-1.3,4.42,2.79],[1.41,3.1,4.4,2.84],[2,-2,1.21,1.12]],
   [[0,3,7.7,3.79],[0,-2,2.31,6.4],[4,-1,2.14,2.58],[-3.68,0,2.11,1.75]],
   [[.69,3.18,4.41,2.88],[-3,-2.44,2.56,1.65],[3.49,-2,1.76,2.34]],
   [[-.91,-2,2.71,1.19],[2,2.21,3.16,2.23]]
  ]
  for(const yard of yards){
   ctx.save()
   ctx.translate(yard.x,yard.y)
   ctx.rotate(yard.angle)
   for(const shape of footprints[yard.r])shade(...shape,.91)
   ctx.restore()
  }
  ctx.restore()
  cut.needsUpdate=true
  pixels=ctx.getImageData(0,0,1024,1024).data
  // Borrow a grazing sheep from the same hex for each active loom.
  for(const s of flock)if(s.fold){
   s.fold=null
   s.pos.copy(s.home)
   s.end=0
  }
  for(const yard of yards)if(yard.r===4){
   let closest,dist=Infinity
   for(const s of flock){
    if(s.fold||Math.hypot(s.cluster.x-yard.tx,s.cluster.y-yard.ty)>1)continue
    const d=Math.hypot(s.home.x-yard.x,s.home.y-yard.y)
    if(d<dist){dist=d;closest=s}
   }
   if(closest){
    closest.fold=yard
    closest.walk=false
    closest.pos.set(2.64,-1.39,0).applyQuaternion(yard.group.quaternion).add(yard.group.position)
   }
  }
  const {position,color}=surface.attributes
  for(let i=0;i<position.count;i++){
   const k=clearance(position.getX(i),position.getY(i))
   position.setZ(i,T.MathUtils.lerp(originalHeight[i*3+2],2.5,T.MathUtils.smoothstep(k,0,.68)))
   for(let j=0;j<3;j++)color.array[3*i+j]=T.MathUtils.lerp(originalColor[3*i+j],[.68,.42,.22][j],k*.68)
  }
  position.needsUpdate=color.needsUpdate=true
  surface.computeVertexNormals()
  for(const obj of land.children)if(obj.isInstancedMesh&&!obj.userData.field&&!obj.geometry.hasAttribute('gait')){
   const m=obj.instanceMatrix
   const base=obj.userData.rest??=m.array.slice()
   m.array.set(base)
   for(let i=0;i<m.count;i++){
    const j=i*16
    const x=base[j+12],y=base[j+13],k=clearance(x,y)
    if(k>.06)m.array[j+14]=-80
    else if(obj.userData.tuft){
     // Trim whole patches at the boundary before the blades reach the track.
     const fringe=Math.max(clearance(x-2,y),clearance(x+2,y),clearance(x,y-2),clearance(x,y+2))
     const scale=1-.78*T.MathUtils.smoothstep(fringe,0,.51)
     for(const l of [0,1,4,5,10])m.array[j+l]*=scale
    }
   }
   m.needsUpdate=true
  }
 }
 function canopy(aim,offset){
  const length=offset.x**2+offset.y**2
  let height=0
  for(const tree of trees){
   const x=tree.x-aim.x,y=tree.y-aim.y
   const t=(x*offset.x+y*offset.y)/length
   if(t>.14&&t<1.1&&(x-t*offset.x)**2+(y-t*offset.y)**2<55)
    height=Math.max(height,(tree.top-aim.z+2)/t)
  }
  return height
 }
 const terrain=[],clusters=[],trees=[]
 function elevation(x,y){
  let z=0
  for(const tile of terrain){
   const dx=x-tile.x,dy=y-tile.y
   const u=dx*tile.cos+dy*tile.sin,v=dy*tile.cos-dx*tile.sin
   if(Math.abs(u)>48||Math.abs(v)>53)continue
   for(const [dx,dy] of [[0,0],[2,0],[-2,0],[0,2],[0,-2]]){
    const e=tile.edge(u+dx,v+dy)
    if(e>0){
     const weight=T.MathUtils.smoothstep(clearance(x+dx*tile.cos-dy*tile.sin,y+dx*tile.sin+dy*tile.cos),0,.68)
     z=Math.max(z,T.MathUtils.lerp(tile.height(u+dx,v+dy,true),2.5,weight)*T.MathUtils.smoothstep(e,0,2))
    }
   }
  }
  return z
 }
 // Changing yaw alone must never swap a mesh under the camera.
 function detail(zoom,focus){
  for(const c of clusters){
   const near=zoom>(c.high?3.4:4)&&Math.hypot(c.x-focus.x,c.y-focus.y)<(c.high?165:145)
   if(near===c.high)continue
   c.high=near
   for(const [base,high] of c.pairs){
    base.visible=!near
    high.visible=near
   }
   renderer.shadowMap.needsUpdate=true
  }
 }
 scene.add(land)
 // The original 4x4 illustration atlas shares the same hex grid and pieces.
 const print=new T.Group()
 scene.add(print)
 print.visible=false
 const atlas=loadMap('./atlas.png')
 atlas.colorSpace=T.SRGBColorSpace
 atlas.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy())
 const ink=new T.MeshBasicMaterial({map:atlas})
 const faces=Array.from({length:6},(_,r)=>{
  const face=new T.CircleGeometry(50,6,Math.PI/2)
  const uv=face.attributes.uv
  for(let i=0;i<uv.count;i++){
   uv.setXY(i,(r%4+.005+.99*uv.getX(i))/4,1-(Math.floor(r/4)+.995-.99*uv.getY(i))/4)
  }
  return face
 })
 function setFlat(enabled){
  scene.background=enabled?null:haze
  millGroup.visible=!enabled
  print.visible=enabled
  land.visible=sea.visible=!enabled
  renderer.shadowMap.needsUpdate=true
 }
 // Compress chroma around perceived brightness in display space. Leave player
 // materials and UI outside this pass so all four seat colors stay distinct.
 function muteLandscape(shader,cap=.50,gain=.76){
  shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',`
   #include <colorspace_fragment>
   vec3 displayRGB=clamp(gl_FragColor.rgb,0.,1.);
   float hi=max(displayRGB.r,max(displayRGB.g,displayRGB.b));
   float lo=min(displayRGB.r,min(displayRGB.g,displayRGB.b));
   float gray=dot(displayRGB,vec3(.2126,.7152,.0722));
   float limit=${cap.toFixed(3)};
   float strength=min(${gain.toFixed(3)},limit*gray/max(.0001,hi-lo-limit*(hi-gray)));
   gl_FragColor.rgb=mix(vec3(gray),displayRGB,mix(strength,1.,.5));
  `)
 }
 const ground=Array.from({length:6},(_,i)=>{
  const mat=new T.MeshStandardMaterial({vertexColors:true,map:texture(i,false,true),
   normalMap:texture(i+'N',true,true),roughness:.91})
  mat.normalScale.setScalar(.88)
  mat.onBeforeCompile=shader=>{
   muteLandscape(shader)
   if(i===2){
    // Blend three projections on cliffs instead of deriving a tangent frame
    // from UVs that reverse direction on steep faces.
    shader.vertexShader='varying vec3 rockPos,rockNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     rockPos=position/19.;
     rockNormal=normal;
    `)
    shader.fragmentShader='varying vec3 rockPos,rockNormal;\n'+shader.fragmentShader
     .replace('#include <map_fragment>',`
      vec3 rn=normalize(rockNormal);
      vec3 weights=pow(abs(rn),vec3(4.));
      weights/=max(dot(weights,vec3(1.)),.0001);
      vec3 stone=texture2D(map,rockPos.yz).rgb*weights.x
                +texture2D(map,rockPos.xz).rgb*weights.y
                +texture2D(map,rockPos.xy).rgb*weights.z;
      diffuseColor.rgb*=stone;
     `)
     .replace('#include <normal_fragment_maps>',`
      vec2 nx=texture2D(normalMap,rockPos.yz).xy*2.-1.;
      vec2 ny=texture2D(normalMap,rockPos.xz).xy*2.-1.;
      vec2 nz=texture2D(normalMap,rockPos.xy).xy*2.-1.;
      vec3 slope=vec3(0.,nx)*weights.x+vec3(ny.x,0.,ny.y)*weights.y+vec3(nz,0.)*weights.z;
      normal=normalize(mat3(viewMatrix)*(rn+.48*(slope-rn*dot(rn,slope))));
     `)
    return
   }
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec3 fine=texture2D(map,mat2(2.9,2.1,-2.1,2.9)*vMapUv).rgb;
    diffuseColor.rgb*=clamp((fine+.09)/(sampledDiffuseColor.rgb+.09),.45,1.7)*.32+.68;
   `)
  }
  mat.customProgramCacheKey=()=>i===2?'cliff':i===0?'quarry':'soil'
  return mat
 })
 // Use elevation rather than UVs so the sediment runs across vertical faces.
 const soilShader=ground[0].onBeforeCompile
 ground[0].onBeforeCompile=s=>{
  soilShader(s)
  s.vertexShader='varying vec3 quarry;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   quarry=position;
  `)
  s.fragmentShader='varying vec3 quarry;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float bed=quarry.z+.16*sin(quarry.x*.20)+.12*sin(quarry.y*.32);
   float clay=smoothstep(-.75,.7,sin(bed*1.51+.25*sin(bed*3.4)));
   float sandstone=smoothstep(.56,.96,sin(bed*3.68+.54*cos(bed*1.3)));
   vec3 strata=mix(vec3(.73,.55,.65),vec3(1.19,1.28,.98),clay);
   diffuseColor.rgb*=mix(strata,vec3(1.43,1.94,1.58),sandstone*.82);
  `)
 }
 // Shared world-space dust and gravel span all terrain UV seams.
 for(const mat of ground){
  const prepare=mat.onBeforeCompile
  mat.onBeforeCompile=shader=>{
   prepare(shader)
   shader.uniforms.bedMask={value:cut}
   shader.uniforms.gravel={value:ground[5].map}
   shader.vertexShader='varying vec2 siteXY;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    siteXY=position.xy;
   `)
   shader.fragmentShader='varying vec2 siteXY; uniform sampler2D bedMask,gravel;\n'+
    shader.fragmentShader.replace('#include <alphamap_fragment>',`
     #include <alphamap_fragment>
     vec3 dirt=texture2D(gravel,siteXY/8.).rgb;
     float speck=texture2D(gravel,siteXY/2.75).r;
     vec2 grading=texture2D(bedMask,.5+siteXY/512.).rg;
     float cover=grading.x;
     float grit=smoothstep(.015,.91,cover*(.9+speck)+(.39-dirt.r)*min(cover*4.,1.));
     vec3 shoulder=dirt*vec3(.81,.63,.46)*(.72+.63*speck);
     diffuseColor.rgb=mix(diffuseColor.rgb,shoulder,grit)*(1.-.71*(cover-grading.y));
    `)
  }
 }
 // Evaluate the same rolling ground under each stalk, not just at patch centers.
 function fieldHeight(x,y,margin){
  return 2.5+T.MathUtils.clamp((margin-2)/10,0,1)*(1.6+1.2*Math.sin(x*.13)*Math.sin(y*.12))
 }
 // Clip patches and their shadows to the same hex in tile coordinates.
 // World-space wave fronts cross tile boundaries regardless of local rotation.
 const wind=`
 uniform float clockTime;
 float gustAt(float t){
  return smoothstep(-.98,1.23,sin(.74*t)+.41*sin(1.19*t+.6)+.33*cos(.37*t));
 }
 vec2 breeze(vec2 p){
  float t=clockTime-dot(p,vec2(.031,.013));
  float gust=gustAt(t);
  float eddy=sin(3.7*t+p.y*.29)+.55*sin(6.21*t-p.x*.43);
  return vec2(.32+.78*gust+.12*eddy,.13+.23*gust+.075*sin(t*.62)+.055*eddy);
 }
 `
 function fieldShader(s){
  s.uniforms.clockTime=time
  s.uniforms.landUse={value:cut}
  s.vertexShader="uniform sampler2D landUse;\n"+wind+s.vertexShader
  s.vertexShader='varying vec2 fieldXY;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec2 p=(instanceMatrix*vec4(position,1.)).xy;
   vec2 drift=.34*vec2(sin(.43*p.y+.17*p.x),cos(.37*p.x-.14*p.y));
   fieldXY=p+drift;
   vec2 a=abs(fieldXY);
   float margin=43.30127-max(a.x,dot(a,vec2(.5,.8660254)));
   float wave=sin(.38*p.x+.24*p.y)+.55*cos(.73*p.y-.29*p.x);
   float rise=clamp((margin-2.)/10.,0.,1.)*(1.6+1.2*sin(fieldXY.x*.13)*sin(fieldXY.y*.12));
   float stature=(.96+.14*wave)*mix(.65,1.,smoothstep(.2,3.4,margin));
   float yard=length(mat2(modelMatrix)*fieldXY-vec2(${millSite.x.toFixed(2)},${millSite.y.toFixed(2)}));
   float occupied=texture2D(landUse,.5+(modelMatrix*vec4(fieldXY,0.,1.)).xy/512.).r;
   stature*=smoothstep(8.,11.,yard)*(1.-smoothstep(.01,.45,occupied));
   rise*=1.-smoothstep(0.,.8,occupied);
   vec2 flow=breeze((modelMatrix*vec4(p,0.,1.)).xy);
   drift+=position.z*(vec2(.16*wave,.13*cos(.48*p.x))+1.45*transpose(mat2(modelMatrix))*flow);
   transformed.xy+=transpose(mat2(instanceMatrix))*drift/dot(instanceMatrix[0].xy,instanceMatrix[0].xy);
   transformed.z=position.z*stature+(2.5+rise-.18-instanceMatrix[3].z)/instanceMatrix[2].z;
  `)
  s.fragmentShader='varying vec2 fieldXY;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`
   #include <clipping_planes_fragment>
   vec2 fieldAbs=abs(fieldXY);
   if(max(fieldAbs.x,dot(fieldAbs,vec2(.5,.8660254)))>43.30127)discard;
  `).replace('#include <color_fragment>',`
   #include <color_fragment>
   float ripe=.5+.25*sin(dot(fieldXY,vec2(.19,.32)))+.25*cos(dot(fieldXY,vec2(.43,-.17)));
   diffuseColor.rgb*=mix(vec3(.75,.94,.62),vec3(1.17,1.05,1.25),ripe);
  `)
 }
 const models=await (await fetch('./nature/models.json')).json()
 const detailResponse=await fetch('./nature/detail.json')
 if(detailResponse.ok)Object.assign(models,await detailResponse.json())
 await Promise.all(Object.entries(models).map(async ([asset,model])=>{
  const name=asset.replace(/^hd-/,'')
  const data=await (await fetch('./nature/'+asset+'.bin')).arrayBuffer()
  const geo=model.geo=new T.BufferGeometry()
  const vertices=new T.InterleavedBuffer(new Float32Array(data,0,model.count*11),11)
  for(const [attr,size,offset] of [['position',3,0],['normal',3,3],['uv',2,6],['color',3,8]])
   geo.setAttribute(attr,new T.InterleavedBufferAttribute(vertices,size,offset))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(data,model.count*44),1))
  if(name==='grain'){
   // Both wheat assets start with the same 216 clusters. Keep matching
   // clusters at both distances and preserve the HD individual stalks.
   const stride=asset==='grain'?6:24
   const src=geo.index.array,kept=[]
   let seed=761
   for(let i=0;i<216;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    if(seed/4294967296>.81)kept.push(...src.subarray(i*stride,(i+1)*stride))
   }
   geo.setIndex(new T.BufferAttribute(new Uint16Array([...kept,...src.subarray(216*stride)]),1))
  }
  const leaf=['grass','grain','spruce'].includes(name)
  const mat=model.mat=new T.MeshStandardMaterial({map:texture(asset),normalMap:texture(asset+'N',true),
    vertexColors:true,roughness:.87,side:leaf?T.DoubleSide:T.FrontSide,alphaTest:leaf?.38:0})
  if(leaf){
   mat.alphaToCoverage=true
   mat.alphaTest=.29
   mat.color.multiplyScalar(name==='spruce'?3.8:name==='grass'?1.85:1.4)
   mat.emissiveMap=mat.map
   mat.emissive.setScalar(name==='spruce'?.32:.12)
  }
  mat.onBeforeCompile=s=>{
   muteLandscape(s)
   if(name==='grain')fieldShader(s)
   if(name==='sheep'){
    s.vertexShader='attribute vec2 gait;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     float head=smoothstep(.25,.54,-position.y)*smoothstep(.28,.5,position.z);
     float pitch=head*gait.x*1.36;
     vec2 neck=vec2(-.31,.43);
     transformed.yz=neck+mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch))*(position.yz-neck);
     transformed.y+=sign(position.x*position.y)*gait.y*.105*(1.-smoothstep(.02,.32,position.z));
    `)
   }
   if(!leaf&&name!=='trunk')return
   if(leaf)s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',`
    #ifdef ALPHA_TO_COVERAGE
     float spread=clamp(fwidth(diffuseColor.a)*.65,.13,.34);
     diffuseColor.a=smoothstep(.31-spread,.31+spread,diffuseColor.a);
     if(diffuseColor.a<=0.)discard;
    #else
     if(diffuseColor.a<.31)discard;
    #endif
   `)
   if(name==='grain')return
   s.uniforms.clockTime=time
   s.vertexShader=wind+s.vertexShader.replace('#include <project_vertex>',`
    // Trunk and crown share a root and a bend per unit of height at both LODs.
    ${name==='grass'?`
     vec2 sampleXY=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xy;
     vec2 bend=.42*breeze(sampleXY);
    `:`
     vec2 root=(modelMatrix*instanceMatrix[3]).xy;
     vec2 bend=.105*breeze(root);
    `}
    transformed.xy+=position.z*transpose(mat2(instanceMatrix))*bend/length(instanceMatrix[0].xyz);
    #include <project_vertex>
   `)
  }
  // Grass and spruce both use alpha-tested leaves but compile different wind code.
  mat.customProgramCacheKey=()=>name
 }))
 // Batch the tower and rotor separately. All wheat tiles share these two meshes.
 function millGeometry(rotor){
  const positions=[],normals=[],colors=[]
  const timber=0x59321e,oak=0x966239,iron=0x342722
  function part(shape,color,x,y,z,angle=0){
   const g=shape.toNonIndexed().translate(x,y,z).rotateZ(angle)
   positions.push(...g.attributes.position.array)
   normals.push(...g.attributes.normal.array)
   const c=new T.Color(color)
   for(let i=0;i<g.attributes.position.count;i++)colors.push(c.r,c.g,c.b)
   g.dispose()
   shape.dispose()
  }
  const box=(color,x,y,z,w,d,h,a)=>part(new T.BoxGeometry(w,d,h),color,x,y,z,a)
  const ring=(color,z,base,top,h)=>part(new T.CylinderGeometry(top,base,h,32).rotateX(Math.PI/2),color,0,0,z)
  if(rotor){
   // Build flat in XY, then tilt the whole wheel upright on its axle.
   for(let i=0;i<4;i++){
    const a=i*Math.PI/2
    box(timber,0,6.2,0,.34,12.4,.42,a)
    box(0xffedc1,1.21,7.95,0,2.15,8.46,.09,a)
    box(oak,2.34,7.95,0,.16,8.65,.21,a)
    box(oak,1.2,7.95,.045,.09,8.6,.13,a)
    for(let k=0;k<=8;k++)box(k%4?oak:timber,1.17,3.7+1.06*k,.04,2.58,.115,.19,a)
   }
   ring(timber,0,1.04,1.04,.85)
   ring(iron,.46,.76,.76,.19)
   ring(0xe6a95a,.65,.4,.34,.28)
  }else{
   ring(0x90705a,0,6.65,6.35,3)
   ring(0xe8cca0,9.6,6.18,4.05,17.6)
   // Scattered blocks break up the limewash along the taper.
   for(let i=0;i<128;i++){
    const z=1.8+(i%18)*.86,course=Math.floor(i/18)
    box([0xd5af81,0xf2dcb6,0xc8a37c][(i+course)%3],0,-(6.26-.121*z),z,1.06,.13,.47,course*.898+Math.sin(i%18*43)*2.3)
   }
   ring(timber,17.9,4.48,4.48,.68)
   for(let i=0;i<7;i++){
    const r=5.15-i*.72
    ring([0x85401e,0x9c502a,0x914326][i%3],18.65+i*.75,r,r-.91,.89)
   }
   ring(timber,23.75,.36,.13,.95)
   for(let i=0;i<4;i++){
    const a=i*Math.PI/2
    box(timber,0,-4.99,11.1,1.85,.42,2.65,a)
    box(0x25242a,0,-5.23,11.1,1.37,.08,2.18,a)
    box(oak,0,-5.32,11.1,.12,.12,2.18,a)
    box(oak,0,-5.32,11.1,1.37,.12,.13,a)
    box(timber,0,-5.2,9.7,2.18,.7,.23,a)
   }
   box(timber,0,-5.84,3.5,3.12,.65,5.1)
   for(let i=0;i<6;i++)box(i%2?oak:0x845338,(i-2.5)*.43,-6.2,3.38,.4,.14,4.76)
   for(const z of [2.2,4.65])box(iron,0,-6.32,z,2.6,.14,.18)
   box(0xb99472,0,-6.54,1.02,3.72,1.6,.62)
   part(new T.CylinderGeometry(.59,.59,3.6,16),iron,0,-5.33,17)
  }
  const g=new T.BufferGeometry()
  for(const [name,data] of [['position',positions],['normal',normals],['color',colors]])
   g.setAttribute(name,new T.Float32BufferAttribute(data,3))
  return g
 }
 const millSite=new T.Vector2(22,-10)
 const millGroup=new T.Group(),mills=[]
 scene.add(millGroup)
 const towerGeo=millGeometry(false),wheelGeo=millGeometry(true)
 const millMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.88})
 function addMill(cx,cy,z,id){
  const tower=new T.Mesh(towerGeo,millMat)
  tower.position.set(cx+millSite.x,cy+millSite.y,z-1.1)
  tower.rotation.z=-.34
  tower.castShadow=tower.receiveShadow=true
  const wheel=new T.Mesh(wheelGeo,millMat)
  wheel.position.set(0,-7.1,17)
  wheel.rotation.set(Math.PI/2,0,id*1.73)
  tower.add(wheel)
  millGroup.add(tower)
  mills.push({wheel,delay:tower.position.x*.031+tower.position.y*.013,speed:.36,last:time.value})
 }
 function spinMills(now){
  for(const mill of mills){
   const t=now-mill.delay,dt=Math.min(.15,Math.max(0,now-mill.last))
   // Match gustAt in the vegetation shader, with a short mechanical lag.
   const gust=T.MathUtils.smoothstep(Math.sin(.74*t)+.41*Math.sin(1.19*t+.6)+.33*Math.cos(.37*t),-.98,1.23)
   mill.speed=T.MathUtils.damp(mill.speed,.32+1.24*gust,1.55,dt)
   mill.wheel.rotation.z-=mill.speed*dt
   mill.last=now
  }
 }

 const flock=[],birds=[]
 const sandMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
 const grainNoise=`
 float speck(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec4 a=fract(sin(dot(i,vec2(41.,289.))+vec4(0.,41.,289.,330.))*43758.5);
  return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
 }
 `
 sandMat.onBeforeCompile=s=>{
  s.uniforms.clockTime=time
  s.vertexShader='varying vec3 coastPos;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   coastPos=position;
  `)
  s.fragmentShader=swellShader+grainNoise+'uniform float clockTime; varying vec3 coastPos;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 q=coastPos.xy;
   float grain=speck(q*8.);
   float churn=speck(q*1.4+clockTime*.58)+.45*speck(q*4.-clockTime*.73);
   float wet=coastPos.z-waterLevel(q,clockTime);
   float runup=wet-.52*churn-.18*grain;
   diffuseColor.rgb*=mix(.54,1.,smoothstep(-.85,1.1,coastPos.z))*(.87+.26*grain);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.55,.49),.7*(1.-smoothstep(.04,.85,runup)));
   float froth=1.-smoothstep(.06,.48,abs(runup-.36));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,1.,1.),froth*smoothstep(.17,.95,churn+grain*.3));
  `)
 }
 const gullMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 const spray=new T.ShaderMaterial({
  uniforms:{clockTime:time},transparent:true,depthWrite:false,
  vertexShader:wind+swellShader+`
   attribute vec2 kind;
   varying vec4 tint;
   varying float phase;
   void main(){
    float seed=kind.x;
    phase=seed*103.;
    vec3 p=position;
    float diameter;
    if(kind.y<0.){
     // Droplets break off the rising crest and fall back into the wash.
     float wave=dot(p.xy,vec2(.09,.22))-clockTime*1.5;
     float life=fract((2.47-wave+seed*1.4)*.159155);
     float arc=clamp(life*4.,0.,1.);
     p.z=waterLevel(p.xy,clockTime)+4.*arc*(1.-arc)*(.6+seed*1.45);
     p.xy+=vec2(cos(phase),sin(phase))*arc*1.6;
     diameter=110.+seed*170.;
     tint=vec4(.9,1.,1.,.88*sin(arc*3.14159));
    }else{
     bool dust=kind.y>4.;
     float t=clockTime-dot(p.xy,vec2(.031,.013));
     float duration=(dust?6.8:4.8)+2.7*fract(seed*73.);
     float life=fract(seed+clockTime/duration);
     // Integrate positive forward speed, so a fading gust cannot pull a plume backwards.
     float drift=life+(.18*sin(t*.74)+.08*sin(t*1.19))*sin(life*3.14159)/duration;
     float gust=gustAt(t);
     float lane=fract(seed*431.)-.5;
     float along=dust?mix(-39.,45.,drift):mix(-1.,20.,drift*drift);
     float curl=sin(phase+t*.81+lane*5.);
     p.xy+=vec2(along,along*.32+lane*(dust?63.:6.)+curl*(dust?2.3:1.25));
     float envelope=sin(life*3.14159);
     p.z+=envelope*((dust?4.:2.)+2.*curl+2.4*gust)+sin(phase)*(dust?2.6:1.4);
     if(!dust)p.z-=life*life*10.;
     diameter=(dust?11900.:6700.)*(.62+fract(seed*163.))*(.6+life);
     tint=vec4(dust?vec3(.95,.55,.21):vec3(.93,.97,1.),
       envelope*(.28+.72*gust)*(dust?.24:.145*(1.-smoothstep(.65,1.,life))));
    }
    vec4 eye=viewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*eye;
    gl_PointSize=clamp(diameter/max(1.,-eye.z),1.,152.);
   }`,
  fragmentShader:grainNoise+`
   varying vec4 tint;
   varying float phase;
   void main(){
    vec2 uv=gl_PointCoord-.5;
    float r=length(uv);
    if(r>.5)discard;
    float billow=.32+.68*speck(uv*4.+phase)+.29*speck(uv*11.-phase);
    gl_FragColor=vec4(tint.rgb,tint.a*billow*(1.-smoothstep(.01,.5,r)));
    #include <colorspace_fragment>
   }`
 })
 function shoreline(tiles,x,y,id,sand,tints,flakes){
  for(let side=0;side<6;side++){
   const a=side*Math.PI/3,u=Math.cos(a),v=Math.sin(a)
   if(tiles.some(([tx,ty])=>Math.hypot(tx-x-86.603*u,-ty-y-86.603*v)<2))continue
   const cx=x+43.30127*u,cy=y+43.30127*v
   if((id*7+side)%5===1){
    for(let i=0;i<2;i++)birds.push({cx:cx+u*20,cy:cy+v*20,phase:id+i*1.45})
   }
   // At an inward corner the adjacent beach runs back towards this edge.
   const corner=sign=>{
    const angle=a+sign*Math.PI/3
    return tiles.some(([tx,ty])=>Math.hypot(tx-x-86.603*Math.cos(angle),-ty-y-86.603*Math.sin(angle))<2)?-1:1
   }
   const left=corner(-1),right=corner(1)
   let prev
   for(let i=0;i<=36;i++){
    const t=i*50/36-25
    const width=7+(1.3*Math.sin(t*.31+id)+.6*Math.cos(t*.74))*Math.min(1,(25-Math.abs(t))/6)
    const row=[[-.17,2.54],[width*.56,.85],[width,-1.6],[width+3,-3.5]].map(([d,z],k)=>{
     const lateral=t*(1+(t<0?left:right)*Math.max(d,0)/43.30127)
     return [cx+u*d-v*lateral,cy+v*d+u*lateral,z,k]
    })
    for(let j=0;j<3;j++){
     const d=Math.random()*2.8-1.2
     flakes.push(row[2][0]+u*d,row[2][1]+v*d,-2,Math.random(),-1)
    }
    if(prev)for(let k=0;k<3;k++){
     for(const [px,py,z,j] of [prev[k],row[k],row[k+1],prev[k],row[k+1],prev[k+1]]){
      const light=(1-.16*j)*(.95+.05*Math.sin(px*7+py))
      sand.push(px,py,z)
      tints.push(.92*light,.68*light,.36*light)
     }
    }
    prev=row
   }
  }
 }
 let wings
 function addEffects(sand,tints,flakes){
  const beach=new T.BufferGeometry()
  beach.setAttribute('position',new T.Float32BufferAttribute(sand,3))
  beach.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  beach.computeVertexNormals()
  land.add(new T.Mesh(beach,sandMat))
  const particles=new T.BufferGeometry()
  const data=new T.InterleavedBuffer(new Float32Array(flakes),5)
  particles.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0))
  particles.setAttribute('kind',new T.InterleavedBufferAttribute(data,2,3))
  const cloud=new T.Points(particles,spray)
  cloud.frustumCulled=false
  land.add(cloud)
  const geo=new T.BufferGeometry(),colors=[]
  wings=new T.BufferAttribute(new Float32Array(birds.length*15*3),3)
  for(const bird of birds)for(let i=0;i<15;i++){
   const c=i===5||i===11?.055:1
   colors.push(c,c,c)
  }
  geo.setAttribute('position',wings)
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const gulls=new T.Mesh(geo,gullMat)
  gulls.frustumCulled=false
  land.add(gulls)
 }
 function animate(t){
  spinMills(t)
  let index=0
  for(const {cx,cy,phase} of birds){
   const a=t*.48+phase,u=Math.cos(a),v=Math.sin(a)
   const flap=Math.sin(t*6+phase)*Math.max(0,Math.sin(t*1.35+phase))
   function vertex(x,y,z){
    wings.setXYZ(index++,cx+(25+x)*u-y*v,cy+(25+x)*v+y*u,19+Math.sin(a*3)*4+z)
   }
   for(const side of [-1,1]){
    vertex(0,.8,0);vertex(0,-.65,0);vertex(side*2.2,.3,.8+flap)
    vertex(0,-.65,0);vertex(side*2.2,.3,.8+flap);vertex(side*5,-1,.25+2*flap)
   }
   vertex(0,1.6,.15);vertex(-.5,-1.3,0);vertex(.5,-1.3,0)
  }
  if(wings)wings.needsUpdate=true
  for(const s of flock){
   const {home,pos,size,cluster,i,gait,meshes}=s
   if(!s.fold&&t>=s.end){
    s.walk=!s.walk
    s.start=t
    if(s.walk){
     const a=Math.random()*6.28,r=2+Math.random()*5
     s.from=pos.clone()
     s.target=home.clone().add(new T.Vector3(r*Math.cos(a),r*Math.sin(a),0))
     if(clearance(s.target.x,s.target.y)>.02||clearance((s.target.x+pos.x)/2,(s.target.y+pos.y)/2)>.02){
      s.walk=false
      s.end=t+1
      continue
     }
     s.heading=Math.atan2(s.target.y-pos.y,s.target.x-pos.x)+Math.PI/2
     s.oldAngle=s.angle
     s.end=t+1+s.target.distanceTo(pos)/2.6
    }else s.end=t+3+Math.random()*8
   }
   const step=s.walk?Math.sin(t*10+s.phase):0
   if(s.walk){
    const delta=s.heading-s.oldAngle
    s.angle=s.oldAngle+Math.atan2(Math.sin(delta),Math.cos(delta))*T.MathUtils.smoothstep(t-s.start,0,.75)
    pos.lerpVectors(s.from,s.target,T.MathUtils.smoothstep(t,s.start+.45,s.end))
   }
   const x=pos.x-cluster.x,y=pos.y-cluster.y,c=Math.cos(cluster.turn),b=Math.sin(cluster.turn)
   pos.z=cluster.height(x*c+y*b,y*c-x*b)-.12+.12*Math.abs(step)
   dummy.position.copy(pos)
   if(s.fold){
    dummy.position.z=s.fold.group.scale.z>.92?2.42:-80
    dummy.rotation.set(0,0,s.fold.angle+.51+.12*Math.sin(t*.68+s.phase))
   }else{
    if(clearance(pos.x,pos.y)>.02)dummy.position.z=-80
    dummy.rotation.set(0,0,s.angle)
   }
   dummy.scale.setScalar(size)
   dummy.updateMatrix()
   gait.setXY(i,s.walk?0:T.MathUtils.smoothstep(Math.sin(t*1.6+s.phase),-.94,.14),step)
   gait.needsUpdate=true
   for(const mesh of meshes){
    mesh.setMatrixAt(i,dummy.matrix)
    mesh.instanceMatrix.needsUpdate=true
   }
  }
 }

 const dummy=new T.Object3D()
 let key
 function build(tiles){
  renderer.shadowMap.needsUpdate=true
  const next=JSON.stringify(tiles.map(a=>a.slice(0,3)))
  if(key===next)return
  key=next
  grading=""
  pixels=null
  for(const o of land.children)if(o.isInstancedMesh){if(o.userData.privateGeo)o.geometry.dispose();o.customDepthMaterial?.dispose();o.dispose()}else o.geometry.dispose()
  millGroup.clear()
  mills.length=0
  land.clear()
  flock.length=birds.length=0
  const sand=[],tints=[],flakes=[]
  print.clear()
  trees.length=terrain.length=clusters.length=0
  let seed=42
  const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const ranges=[],pos=[],uv=[],rgb=[],indices=[]
  tiles.forEach(([cx,cy,r],id)=>{
   const batches={}
   const startIndex=indices.length
   cy=-cy
   // Only roll an orientation when building a new layout. Board coordinates
   // and legal move targets stay fixed throughout the match.
   const turn=Math.floor(Math.random()*6)*Math.PI/3
   const cos=Math.cos(turn),sin=Math.sin(turn)
   const unit=25*Math.sqrt(3)
   cx=Math.round(cx/unit)*unit
   cy=Math.round(cy/75)*75
   const illustration=new T.Mesh(faces[r],ink)
   illustration.position.set(cx,cy,2.5)
   print.add(illustration)
   centers.value[id].set(cx,cy)
   const edge=(x,y)=>43.3-Math.max(Math.abs(x),.5*Math.abs(x)+.8660254*Math.abs(y))
   const clamp=a=>Math.max(0,Math.min(1,a))
   function height(x,y,clearance=false){
    const e=edge(x,y),a=x+Math.sin(y*.24+id)*1.4,b=y+Math.cos(x*.35)*1.2
    if(r===3)return fieldHeight(x,y,e)
    const rough=Math.sin(x*.79+y*.42)*Math.cos(y*.81)+.45*Math.sin(x*2.1-y)
    let h=1.6+Math.sin(x*.13+id)*Math.sin(y*.12)*1.4+.24*rough
    if(r===2){
     h=Math.max(0,34-1.21*Math.hypot(a+7,b-6),25-1.08*Math.hypot(a-15,b+6),19-Math.hypot(a+17,b+14))
     const ridge=Math.abs(Math.sin(a*.31+b*.22+Math.sin(b*.27)))
     h+=Math.min(1,h*.2)*(rough*1.25+2.8-4.5*ridge)
    }
    if(r===0){
     // Broad clay benches with weathered lips and shallow, uneven caps.
     const fold=Math.sin(.105*x+id)*Math.cos(.142*y)+.38*Math.sin(.23*y+.08*x)
     const level=clamp((Math.hypot(a,b)+1.65*fold-6)/25)*4
     const bench=Math.floor(level)+T.MathUtils.smoothstep(level%1,.68,1)
     const cut=3*Math.sin(a*.21+id)+2.1*Math.cos(b*.34)+fold
     const slope=T.MathUtils.smoothstep(e,1,11+cut)
     const top=.45+3.23*(clearance?level:bench)*clamp((b+24)/13)
     return 2.5+slope*Math.max(0,top+.66*fold+.09*rough)
    }
    if(r===5)h=3+2.7*Math.sin(x*.21+Math.sin(y*.13)+y*.1)
    return 2.5+clamp((e-2)/10)*Math.max(0,h)
   }
   shoreline(tiles,cx,cy,id,sand,tints,flakes)
   if(r===2||r===5){
    for(let i=0;i<(r===5?580:240);i++){
     const [x,y]=r===5?[0,0]:i%3?[-7,6]:[15,-6]
     flakes.push(cx+x*cos-y*sin,cy+x*sin+y*cos,r===5?5:height(x,y),Math.random(),r)
    }
   }
   const palette=[0xffb295,0xb8f19b,0xc8d3ef,0xffdf8c,0xcaff97,0xffdeab]
   terrain.push({x:cx,y:cy,height,edge,cos,sin})
   // Match the subdivision count on both sides of each shared edge.
   const N=72
   // Share the six radial seams so lighting is continuous across a summit.
   const spokes=Array.from({length:6},()=>[])
   const shared=new Map()
   const center=pos.length/3
   for(let side=0;side<6;side++){
    const theta=side*Math.PI/3
    let last
    for(let i=0;i<=N;i++){
     const start=pos.length/3
     for(let j=0;j<=i;j++){
      const x=50*((i-j)*Math.sin(theta)+j*Math.sin(theta+Math.PI/3))/N
      const y=50*((i-j)*Math.cos(theta)+j*Math.cos(theta+Math.PI/3))/N
      const z=height(x,y)
      const index=pos.length/3
      if(!i)shared.set(index,center)
      else if(!j||j===i){
       const spoke=spokes[(side+(j===i?1:0))%6]
       spoke[i]??=index
       shared.set(index,spoke[i])
      }
      pos.push(cx+x*cos-y*sin,cy+x*sin+y*cos,z)
      const scale=[16,18,25,15,14,20][r]
      uv.push((x+z*.37)/scale,(y+z*.49)/scale)
      const c=new T.Color(palette[r]).multiplyScalar(r===4?2.1:r===1?.92:1.48)
      if(r===3)c.multiplyScalar(.58)
      if(r===2){
       c.multiply(new T.Color(.67,.85,1.23))
       const snow=T.MathUtils.smoothstep(z+1.8*Math.sin(x*.9)+1.4*Math.cos(y),20,29)
       c.lerp(new T.Color(5.2,7.1,9),snow)
      }
      rgb.push(...c.multiplyScalar(.92+rand()*.16).toArray())
      if(j){
       indices.push(last+j-1,start+j,start+j-1)
       if(j<i)indices.push(last+j-1,last+j,start+j)
      }
     }
     last=start
    }
   }
   for(let i=startIndex;i<indices.length;i++)indices[i]=shared.get(indices[i])??indices[i]
   clusters.push({x:cx,y:cy,turn,height,batches,pairs:[],high:false})
   ranges.push([startIndex,indices.length-startIndex,r])
   function put(type,color,x,y,z,w,d,h,angle=0){
    dummy.position.set(cx+x*cos-y*sin,cy+x*sin+y*cos,z)
    dummy.rotation.set(0,0,angle+turn)
    dummy.scale.set(w,d,h)
    dummy.updateMatrix()
    ;(batches[type]??=[]).push([dummy.matrix.clone(),new T.Color(color).multiplyScalar(.84+.28*rand())])
   }
   if(r===3){
    addMill(cx,cy,height(millSite.x*cos+millSite.y*sin,millSite.y*cos-millSite.x*sin),id)
    const spacing=10.8
    batches.grain=[]
    for(let row=-6;row<=6;row++)for(let col=-6;col<=6;col++){
     const x=(col+(row&1)*.5)*spacing
     const y=row*spacing
     if(edge(x,y)<-8)continue
     dummy.position.set(x,y,height(x,y))
     dummy.rotation.set(0,0,Math.floor(rand()*2)*Math.PI)
     dummy.scale.set(2.77,2.77,6.25)
     dummy.updateMatrix()
     batches.grain.push([dummy.matrix.clone(),new T.Color(0xffda89)])
    }
   }
   for(let i=0;i<[115,110,100,0,620,28][r];i++){
    const x=rand()*86-43,y=rand()*100-50
    if(edge(x,y)<5||Math.hypot(x-21*cos,y+21*sin)<6)continue
    const z=height(x,y),s=rand(),a=rand()*6.28
    if(r===1){
     if(i%3===0)put('grass',0xbdce9b,x+2,y,z-.35,4,4,2.6,a)
     const h=.45+s*.72
     for(const k of ['spruce','trunk'])put(k,0xffffff,x,y,z-.55,h,h,h,a)
    }else if(r===4){
     const w=3.1+s*1.8
     put('grass',0xf6ffcf,x,y,z-.25,w,w,1.5+s,a)
    }else{
     const w=2+s**3*10
     const slope=Math.hypot(height(x+1,y)-height(x-1,y),height(x,y+1)-height(x,y-1))*.5
     if(slope>1.15||z>19)continue
     put('rock',r===2?0xccccdc:r===0?0xe08552:0xe5b577,x,y,z-w*(.09+.08*slope),w,w,w,a)
    }
   }
   if(r===4)for(let i=0;i<9;i++){
    const a=i*.698+id,radius=16+rand()*13,x=Math.cos(a)*radius,y=Math.sin(a)*radius
    const size=2.35+.57*rand()
    put('sheep',0xffffff,x,y,height(x,y)-.12,size,size,size,rand()*6.28)
   }
  })
  const geo=new T.BufferGeometry()
  for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])geo.setAttribute(name,new T.Float32BufferAttribute(data,size))
  surface=geo
  originalHeight=geo.attributes.position.array.slice()
  originalColor=geo.attributes.color.array.slice()
  geo.setIndex(indices)
  geo.computeVertexNormals()
  for(const range of ranges)geo.addGroup(...range)
  land.add(new T.Mesh(geo,ground))
  addEffects(sand,tints,flakes)
  function instances({geo,mat},list,field){
   const obj=new T.InstancedMesh(geo,mat,list.length)
   if(mat.alphaTest)obj.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:mat.map,alphaTest:mat.alphaTest,side:T.DoubleSide})
   if(field){
    obj.userData.field=true
    obj.position.set(field.x,field.y,0)
    obj.rotation.z=field.turn
    obj.customDepthMaterial.onBeforeCompile=fieldShader
   }
   list.forEach(([m,c],i)=>{obj.setMatrixAt(i,m);obj.setColorAt(i,c)})
   obj.computeBoundingSphere()
   obj.boundingSphere.radius+=6
   land.add(obj)
   return obj
  }
  for(const cluster of clusters){
   for(const [type,list] of Object.entries(cluster.batches)){
    if(type==='spruce')for(const [m] of list){
     const a=m.elements
     trees.push({x:a[12],y:a[13],top:a[14]+a[10]})
    }
    const field=type==='grain'?cluster:null
    const gait=type==='sheep'?new T.InstancedBufferAttribute(new Float32Array(list.length*2),2):null
    function make(model){
     if(!gait){
      const mesh=instances(model,list,field)
      mesh.userData.tuft=type==='grass'
      return mesh
     }
     const geo=model.geo.clone()
     geo.setAttribute('gait',gait)
     const obj=instances({geo,mat:model.mat},list,field)
     obj.userData.privateGeo=true
     obj.frustumCulled=false
     return obj
    }
    const base=make(models[type])
    const meshes=[base]
    if(models['hd-'+type]){
     const high=make(models['hd-'+type])
     meshes.push(high)
     high.visible=false
     cluster.pairs.push([base,high])
    }
    if(gait)list.forEach(([m],i)=>{
     const home=new T.Vector3().setFromMatrixPosition(m)
     flock.push({home,pos:home.clone(),size:m.elements[10],angle:Math.random()*6.28,
      phase:Math.random()*9,end:time.value+Math.random()*6,cluster,i,gait,meshes})
    })
   }
   delete cluster.batches
  }
  detail(zoom,focus)
  // Animated geometry would leave silhouettes behind in the cached shadow map.
  for(const o of land.children){
   o.receiveShadow=true
   o.castShadow=!o.geometry.hasAttribute('gait')&&o.material!==spray&&o.material!==gullMat
  }
 }
 // Avoid rendering empty black texture slots during a cold Pages load.
 try{
  await Promise.all(pending)
 }catch(error){
  $('panel').textContent=error.message+'. Reload to retry.'
  throw error
 }
 return {build,animate,time,elevation,detail,setFlat,grade,canopy}
}
