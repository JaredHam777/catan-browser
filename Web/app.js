import * as T from './three.module.js'
const $ = id=>document.getElementById(id)
import {createDiceTable} from './dice.js'
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),alpha:true,antialias:true})
const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,.5,5000)
camera.up.set(0,0,1)
const sun=new T.DirectionalLight(0xffeed4,2)
sun.position.set(-300,300,500)
scene.add(sun,new T.AmbientLight(0xffffff,1.6))
const group=new T.Group()
scene.add(group)
const diceTable=createDiceTable(scene)
let rollView=0
const atlas=await new T.TextureLoader().loadAsync('./atlas.png')
atlas.colorSpace=T.SRGBColorSpace
const colors=['#f65d43','#53afff','#ffca3e','#e9e8dc']
const resources=['Brick','Lumber','Ore','Grain','Wool']
const cards=['Knight','Road Building','Year of Plenty','Monopoly','Victory Point']
const offline=document.documentElement.hasAttribute('data-wasm') ? (await import('./offline.js')).play : null
const types= ['Human','Heuristic','Neural · 1M','Neural · 10M','Harbor']
if(offline)types.length=2
const paths=['Settlement','Road','City','Bank','End turn','Roll dice','Buy development','Play','Discard','Move robber','Steal','Take','Offer','Accept','Pass','Deal','Cancel']
const hex=new T.CylinderGeometry(49.6,50,5,6).rotateX(Math.PI/2)
const block=new T.BoxGeometry()
const roofs=new T.ConeGeometry(10,9,4).rotateY(Math.PI/4).rotateX(Math.PI/2)
const pawn=new T.SphereGeometry(1,20,12)
const world=landscape(scene,renderer,sun,atlas)
const board=$('board'), focus=new T.Vector3(),ray=new T.Raycaster()
let yaw=0,tilt=.52,zoom=1,drag
function project(e){
 const v=e.anchor.clone().project(camera)
 e.hidden=Math.abs(v.z)>1
 e.style.left=(1+v.x)*50+'%'
 e.style.top=(1-v.y)*50+'%'
}
function update(){
 const distance=795/Math.min(1,camera.aspect)/zoom
 camera.position.set(Math.sin(yaw)*Math.sin(tilt),-Math.cos(yaw)*Math.sin(tilt),Math.cos(tilt)).multiplyScalar(distance).add(focus)
 camera.lookAt(focus)
 // Fit the board and rolling area together at the home zoom.
 const home=1-T.MathUtils.smoothstep(zoom,1,2)
 camera.position.x-=32*home
 camera.position.y-=22*home
 if(rollView){
  const distance=420/Math.min(1,camera.aspect)
  const close=camera.clone()
  close.position.set(0,-.38,.925).multiplyScalar(distance).add(diceTable.center)
  close.lookAt(diceTable.center)
  camera.position.lerp(close.position,rollView)
  camera.quaternion.slerp(close.quaternion,rollView)
 }
 camera.updateMatrixWorld()
 for(const e of $('labels').children)project(e)
}
function groundPoint(e){
 const b=board.getBoundingClientRect()
 ray.setFromCamera(new T.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),camera)
 return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,1),0),new T.Vector3())
}
board.oncontextmenu=e=>e.preventDefault()
board.onpointerdown=e=>{
 if(e.button!==2)return
 board.setPointerCapture(e.pointerId)
 drag=[e.clientX,e.clientY,yaw,tilt]
}
board.onlostpointercapture=()=>drag=null
board.onpointermove=e=>{
 if(!drag)return
 yaw=drag[2]-(e.clientX-drag[0])*.007
 tilt=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.006,.01,1.28)
 update()
}
board.addEventListener('wheel',e=>{
 e.preventDefault()
 const before=groundPoint(e),old=zoom
 zoom=T.MathUtils.clamp(old*Math.exp(-e.deltaY*(e.deltaMode?.04:.0014)),1,14)
 update()
 const after=groundPoint(e)
 if(zoom>old&&before&&after)focus.add(before.sub(after)).clampLength(0,235)
 if(zoom<old)focus.multiplyScalar((1-1/zoom)/(1-1/old))
 update()
},{passive:false})
board.ondblclick=e=>{
 if(e.target.closest('button'))return
 zoom=1;yaw=0;tilt=.52;focus.set(0,0,0);update()
}
renderer.setAnimationLoop(t=>{
 world.time.value=t*.001
 renderer.render(scene,camera)
})
const materials=new Map()
function mesh(shape,color,x,y,z,w=1,d=1,h=1){
 if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color}))
 const obj=new T.Mesh(shape,materials.get(color))
 obj.position.set(x,-y,z)
 obj.scale.set(w,d,h)
 obj.castShadow=obj.receiveShadow=true
 group.add(obj)
 return obj
}
function label([x,y],css,text,z=6){

 const e=document.createElement(css==='hit'?'button':'span')
 e.className=css
 e.anchor=new T.Vector3(x,-y,z)
 project(e)
 e.textContent=text
 $('labels').append(e)
 return e
}
function draw(active){
 group.clear()
 $('labels').replaceChildren()
 const {sites,edges,tiles,ports,robber}=state
 const mid=([a,b])=>[0,1].map(i=>(sites[a][i]+sites[b][i])/2)
 world.build(tiles)
 tiles.forEach(([x,y,r,n],i)=>{
  mesh(hex,0xeab970,x,y,0)

  if(n){
   const token=label([x,y],'token',n)
   token.dataset.pips='•'.repeat(6-Math.abs(7-n))
   if(n===6||n===8)token.style.color='#c12d19'
   token.title=resources[r]
  }
  if(i===robber){
   const px=x+(n?21:0)
   mesh(pawn,0x251f25,px,y,12,8,8,13)
   mesh(pawn,0x352e36,px,y,26,6,6,6)
  }
 })
 for(const port of ports){
  const [x,y]=mid(port),r=port[2]
  const [a,b]=port.map(i=>sites[i])
  const dx=b[1]-a[1],dy=a[0]-b[0],sign=Math.sign(dx*x+dy*y)
  const pos=[x+sign*dx*.52,y+sign*dy*.52]
  label(pos,'port',r<0?'3:1':resources[r]+' 2:1')
  for(const site of [a,b]){
   const u=pos[0]-site[0],v=pos[1]-site[1]
   mesh(block,0xc4a461,site[0]+u/2,site[1]+v/2,0,Math.hypot(u,v),2,1).rotation.z=Math.atan2(-v,u)
  }
 }
 for(const edge of edges){
  const [a,b,p]=edge
  if(p<0)continue
  mesh(block,colors[p],...mid(edge),6,39,7,6).rotation.z=Math.atan2(sites[a][1]-sites[b][1],sites[b][0]-sites[a][0])
 }
 for(const [x,y,p,l] of sites)if(p>=0){
  mesh(block,colors[p],x,y,9,l===2?22:14,14,12)
  mesh(roofs,colors[p],x,y,19)
  if(l===2)mesh(block,colors[p],x+7,y,18,9,13,13)
 }
 if(active)state.moves.forEach(([k,i],index)=>{
  if(![0,1,2,9].includes(k))return
  const pos=k===1?mid(edges[i]):k===9?tiles[i]:sites[i]
  const e=label(pos,'hit','')
  e.title=paths[k]+' '+(i+1)
  e.onclick=()=>request({index})
 })
 renderer.render(scene,camera)
}
new ResizeObserver(()=>{
 const width=$('board').clientWidth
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
const goods=(a,names=resources)=>a.map((n,i)=>n?n+' '+names[i]:'').filter(Boolean).join(' · ')||'None'
function hand(p){
 const faces=[...p.stock,...p.dev].map((n,i)=>{
  if(!n)return ''
  const name=[...resources,...cards][i]
  const playable=state.moves.findIndex(([k,x])=>k===7&&x===i-5)
  const command=playable<0?'disabled':`data-cmd="${playable}"`
  return `<button class="card" ${command} title="${name} × ${n}" style="background-position:${i%5*25}% ${i<5?0:100}%"><span>×${n}</span></button>`
 }).join('')
 return faces?`<div class="row">${faces}</div>${goods(p.stock)}<br>${goods(p.dev,cards)}`:'<p>No cards yet</p>'
}
async function frameDice(target){
 if(rollView===target)return
 const from=rollView,start=performance.now()
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 await new Promise(resolve=>{
  function tick(now){
   const t=reduced?1:T.MathUtils.smoothstep(now-start,0,400)
   rollView=T.MathUtils.lerp(from,target,t)
   update()
   if(t<1)requestAnimationFrame(tick)
   else resolve()
  }
  requestAnimationFrame(tick)
 })
}
async function animateRoll(label,numbers,opening=false){
 const status=$('round')
 status.textContent=label
 try{
  // Only reframe when the tray would be clipped or seen edge-on.
  const outside=[-72,72].some(x=>[-39,39].some(y=>{
   const v=diceTable.center.clone().add(new T.Vector3(x,y,0)).project(camera)
   return Math.abs(v.x)>.97||Math.abs(v.y)>.92||Math.abs(v.z)>1
  }))
  if(outside||tilt>1)await frameDice(1)
  await diceTable.roll(numbers,opening)
  status.textContent=label+' · '+numbers.join(' + ')+' = '+(numbers[0]+numbers[1])
  await new Promise(resolve=>setTimeout(resolve,opening?550:850))
 }catch(error){
  console.error(error)
 }finally{
  if(!opening)await frameDice(0)
 }
}
async function startGame(){
 busy=true
 panel.inert=true
 let previous=-1,round=0
 for(const [seat,a,b] of state.opening||[]){
  if(seat<=previous)round++
  previous=seat
  await animateRoll((round?'Tie-break':'Opening roll')+' · P'+(seat+1),[a,b],true)
 }
 await frameDice(0)
 busy=false
 panel.inert=false
 lobby=false
 render()
}
async function request(payload){
 if(busy)return
 busy=true
 panel.inert=true
 clearTimeout(timer)
 $('notice').textContent='Thinking…'
 try{
  const response=offline?null:await fetch('/play',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,version:state?.version})})
  const data=offline?offline(payload):await response.json()
  if(data.error)throw Error(data.error)
  if(!payload.seats&&!state.roll&&data.roll&&data.die1){
   $('notice').textContent=''
   await animateRoll('Player '+(state.actor+1),[data.die1,data.die2])
  }
  if(payload.seats)diceTable.reset()
  state=data
  $('notice').textContent=''
  render()
 }catch(error){
  $('notice').textContent=error.message
 }finally{busy=false;panel.inert=false}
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
function render(){
 clearTimeout(timer)
 const {actor,players,moves,winner,roll}=state
 const human=!seats[actor]
 const live=!lobby&&!paused&&winner<0
 draw(live&&human)
 $('round').textContent=lobby?'Local table':`Round ${state.round}  ·  Dice ${roll&&state.die1?state.die1+' + '+state.die2+' = '+roll:roll||'–'}`
 $('hint').textContent=lobby?'Choose your seats':paused?'Paused':winner>=0?'Match complete':`Player ${actor+1} · ${human?'Your move':types[seats[actor]]}`
 if(lobby){
  panel.innerHTML=`<small>Local game</small><h1>Set the table</h1><p>Right-drag to orbit. Scroll over a tile to zoom. Double-click open water or terrain to reset.</p>
  <div class="row">${[2,3,4].map(n=>btn(n+' seats','n'+n,n===seats.length)).join('')}</div><hr>
  ${seats.map((id,i)=>`<div class="row">${player(i)} <select aria-label="Player ${i+1}" data-seat="${i}">${types.map((name,j)=>`<option value="${j}" ${id===j?'selected':''}>${name}</option>`).join('')}</select></div>`).join('')}
  <hr><div class="row">${btn('Shuffle map','shuffle')}${btn('Start game','start',true)}</div>
  <p>Highest opening roll goes first. Place a settlement and a road, then repeat in reverse order.</p>`
  return
 }
 const p=players[actor]
 let html=`<small>${winner>=0?'Final score':paused?'Paused':'At the table'}</small>
 <h2>${winner>=0?'Player '+(winner+1)+' wins':player(actor)+' · '+types[seats[actor]]}</h2>
 ${players.map((q,i)=>`<div class="row">${player(i)} <span style="flex:1">${q.road} road ${state.longest===i?'★':''} · ${q.army} knights ${state.army===i?'★':''}</span><strong>${q.points-(winner>=0||i===actor?q.dev[4]:0)} VP</strong></div>`).join('')}
 <hr>${openingResults()}<p>${state.event}</p>`
 if(live&&human){
  html+=`<small>Your hand</small><div>${hand(p)}</div>`
  if(state.poll)html+=`<p>P${state.current+1} offers ${goods(state.give)} for ${goods(state.take)}.</p>`
  if(state.owed)html+=`Discard ${state.owed}`
  const mapKinds=[...new Set(moves.map(m=>m[0]).filter(k=>[0,1,2,9].includes(k)))]
  if(mapKinds.length)html+='<h2>'+mapKinds.map(k=>paths[k]).join(' / ')+'</h2>Select a highlighted spot on the island.'
  let actions='',bank=''
  moves.forEach(([k,x,y],index)=>{
   if(mapKinds.includes(k))return
   if(k===3){
    bank+=btn(state.rates[x]+' '+resources[x]+' → '+resources[y],index)
    return
   }
   const target=x<0?'':k===7?cards[x]:[10,15].includes(k)?'P'+(x+1):resources[x]
   actions+=btn(paths[k]+' '+target,index,[4,5].includes(k))
  })
  html+=`<div class="row">${actions}</div>`
  if(bank)html+=`<details><summary>Bank exchange</summary><div class="row">${bank}</div></details>`
  if(state.canAsk)html+=`<details><summary>Trade with players</summary><p>Enter negative numbers to give and positive numbers to receive.</p>
  ${resources.map((r,i)=>`<label class="row"><input type="number" value="0" min="-${p.stock[i]}" max="19">${r}</label>`).join('')}
  ${btn('Ask table','offer')}</details>`
  html+=`<details><summary>Costs and supply</summary><p>Road · brick, lumber<br>Settlement · brick, lumber, grain, wool<br>City · 3 ore, 2 grain<br>Development · ore, grain, wool</p>Bank · ${goods(state.bank)}<p>${state.deck} cards left</p></details>`
 }else if(live){
  html+='<p>Choosing a move…</p>'
  const firstPlacement=state.setup&&players.every(q=>q.points===0)
  timer=setTimeout(()=>request({}),firstPlacement?3000:400)
 }
 panel.innerHTML=html+'<hr><div class="row">'+(winner<0?btn(paused?'Resume':'Pause','pause'):'')+(!live?btn('New game','new'):'')+'</div>'
}
panel.onchange=e=>{
 if(e.target.matches('select')){
  seats[+e.target.dataset.seat]=+e.target.value
  request({seats})
 }
}
panel.onclick=e=>{
 const cmd=e.target.dataset.cmd
 if(cmd===undefined||busy)return
 if(/^n\d$/.test(cmd)){
  seats=Array.from({length:+cmd[1]},(_,i)=>seats[i]??1)
  request({seats})
 }else if(cmd==='shuffle'||cmd==='new'){
  paused=false;lobby=true;request({seats})
 }else if(cmd==='start'){
  startGame()
 }else if(cmd==='pause'){
  paused=!paused;render()
 }else if(cmd==='offer'){
  request({offer:Array.from(panel.querySelectorAll('input'),e=>Number(e.value))})
 }else request({index:+cmd})
}
document.onkeydown=e=>{
 if(e.key==='Escape'&&!lobby&&!busy&&state.winner<0){paused=!paused;render()}
}
request({seats})


function landscape(scene,renderer,sun,atlas){
 const time={value:0}, centers={value:Array.from({length:19},()=>new T.Vector2())}
 renderer.shadowMap.enabled=true
 renderer.shadowMap.autoUpdate=false
 sun.castShadow=true
 sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-260,right:260,top:260,bottom:-260,far:1100})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.normalBias=.22
 const sea=new T.Mesh(new T.PlaneGeometry(12000,12000),new T.ShaderMaterial({
 uniforms:{time,centers},
 vertexShader:`
 varying vec3 p;
 void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
 fragmentShader:`
 varying vec3 p;
 uniform float time;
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
 d=min(d,max(a.x,dot(a,vec2(.5,.8660254)))-43.3);}
 float t=time*.65;
 float h=0.,amp=1.;
 vec2 u=q*vec2(.057,.12);
 for(int i=0;i<5;i++){
 h+=amp*noise(u+vec2(t,-.55*t));
 u=mat2(1.78,1.03,-1.03,1.78)*u;
 amp*=.51;t*=-1.24;}
 vec3 v=normalize(cameraPosition-p);
 vec2 slope=vec2(dFdx(h),dFdy(h));
 vec3 dx=dFdx(p),dy=dFdy(p);
 vec3 n=normalize(cross(dx+vec3(0,0,slope.x*1.65),dy+vec3(0,0,slope.y*1.65)));
 float f=pow(1.-max(0.,dot(n,v)),4.);
 float glint=max(0.,dot(reflect(-v,n),normalize(vec3(-.5,.6,.75))));
 float beach=d+5.*(h-1.);
 vec3 c=mix(vec3(.038,.52,.46),vec3(.003,.083,.16),smoothstep(0.,58.,beach));
 c*=.56+.48*h;
 c=mix(c,vec3(.58,.81,.97),.055+f*.85);
 c+=vec3(1.,.94,.78)*(pow(glint,120.)*2.+pow(glint,12.)*.15);
 float foam=1.-smoothstep(.2,2.7,abs(beach-1.5-sin(time+q.x*.14)));
 c=mix(c,vec3(.85,1.,.96),foam*smoothstep(.45,1.22,h));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`
 }))
 sea.position.z=-2
 scene.add(sea)
 const land=new T.Group()
 scene.add(land)
 const ground=new T.MeshStandardMaterial({vertexColors:true,map:atlas})
 ground.onBeforeCompile=s=>s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
 'diffuseColor.rgb *= .73 + texture2D(map,vMapUv).rgb * 1.35;')
 const solid=new T.MeshStandardMaterial(),wind=solid.clone()
 wind.onBeforeCompile=s=>{
  s.uniforms.clockTime=time
  s.vertexShader='uniform float clockTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  vec3 w=(instanceMatrix*vec4(position,1.)).xyz;
  float t=clockTime-w.x*.031-w.y*.013;
  float gust=smoothstep(.25,.97,sin(t*.84));
  float bend=(.025+gust*(.19+.064*sin(t*5.+w.y)))*(position.z+.5);
  vec2 axis=normalize(instanceMatrix[0].xy);
  transformed.xy+=bend*vec2(axis.x/length(instanceMatrix[0].xy),-axis.y/length(instanceMatrix[1].xy))*instanceMatrix[2].z;
  `)
 }
 const shapes={
  rock:new T.DodecahedronGeometry(.5),ball:new T.IcosahedronGeometry(.5,1),
  box:new T.BoxGeometry(),pine:new T.ConeGeometry(.5,1,11,1,true).rotateX(Math.PI/2),
  blade:new T.ConeGeometry(.5,1,3,1,true).rotateX(Math.PI/2)
 }
 const dummy=new T.Object3D()
 let key
 function build(tiles){
  renderer.shadowMap.needsUpdate=true
  const next=JSON.stringify(tiles.map(a=>a.slice(0,3)))
  if(key===next)return
  key=next
  for(const o of land.children)if(o.isInstancedMesh)o.dispose();else o.geometry.dispose()
  land.clear()
  let seed=42
  const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const batches={},pos=[],uv=[],rgb=[],indices=[]
  tiles.forEach(([cx,cy,r],id)=>{
   cy=-cy
   centers.value[id].set(cx,cy)
   const edge=(x,y)=>43.3-Math.max(Math.abs(x),.5*Math.abs(x)+.8660254*Math.abs(y))
   const clamp=a=>Math.max(0,Math.min(1,a))
   function height(x,y){
    const e=edge(x,y),a=x+Math.sin(y*.24+id)*1.4,b=y+Math.cos(x*.35)*1.2
    const rough=Math.sin(x*.79+y*.42)*Math.cos(y*.81)+.45*Math.sin(x*2.1-y)
    let h=1.6+Math.sin(x*.13+id)*Math.sin(y*.12)*1.4+.24*rough
    if(r===2){
     h=Math.max(0,34-1.21*Math.hypot(a+7,b-6),25-1.08*Math.hypot(a-15,b+6),19-Math.hypot(a+17,b+14))
     h+=Math.min(1,h*.2)*(rough*2.4+2*Math.sin(a*.43+b*.26))
    }
    if(r===0)h=.3+3.25*Math.floor(Math.min(4,Math.max(0,(Math.hypot(a,b)-6)/6)))*clamp((b+24)/13)+rough*.42
    if(r===5)h=3+2.7*Math.sin(x*.21+Math.sin(y*.13)+y*.1)
    return 2.5+clamp((e-2)/10)*h
   }
   const palette=[0xb45530,0x668038,0x737785,0xe3a539,0x84b63c,0xefba69]
   const N=48
   for(let side=0;side<6;side++){
    const theta=side*Math.PI/3
    let last
    for(let i=0;i<=N;i++){
     const start=pos.length/3
     for(let j=0;j<=i;j++){
      const x=50*((i-j)*Math.sin(theta)+j*Math.sin(theta+Math.PI/3))/N
      const y=50*((i-j)*Math.cos(theta)+j*Math.cos(theta+Math.PI/3))/N
      const z=height(x,y),e=edge(x,y)
      pos.push(cx+x,cy+y,z)
      uv.push((r%4+.5+x/100)/4,1-(Math.floor(r/4)+.5-y/100)/4)
      const c=new T.Color(e<1?0xcfad74:r===2&&z>23+Math.sin(x)*3?0xf5faff:r===0&&z<4?0xd58f57:palette[r])
      rgb.push(...c.multiplyScalar(.83+rand()*.32).toArray())
      if(j){
       indices.push(last+j-1,start+j,start+j-1)
       if(j<i)indices.push(last+j-1,last+j,start+j)
      }
     }
     last=start
    }
   }
   function put(type,color,x,y,z,w,d,h,angle=0){
    dummy.position.set(cx+x,cy+y,z)
    dummy.rotation.set(0,0,angle)
    dummy.scale.set(w,d,h)
    dummy.updateMatrix()
    ;(batches[type]??=[]).push([dummy.matrix.clone(),new T.Color(color).multiplyScalar(.84+.28*rand())])
   }
   for(let i=0;i<[180,160,180,4600,3300,32][r];i++){
    const x=rand()*86-43,y=rand()*100-50
    if(edge(x,y)<5||Math.hypot(x-21,y)<6)continue
    const z=height(x,y),s=rand(),a=rand()*6.28
    if(r===1){
     const h=8+s*14
     put('box',0x634227,x,y,z+h*.2,.82,.82,h*.55)
     for(let k=0;k<4;k++){
      const w=h*(.46-k*.075)
      put('pine',[0x17472c,0x245c32,0x397839,0x639137][k],x,y,z+h*(.42+k*.135),w,w,h*.39,a+k)
     }
    }else if(r===3||r===4){
     if(r===3&&Math.cos(x*.91+y*.27)<-.68)continue
     const h=r===3?3+s*2:.7+s*1.8
     put('blade',r===3?s>.5?0xffd35b:0xd09220:s>.5?0xa4c836:0x578c22,x,y,z+h*.39,.72,.72,h,a)
    }else{
     const w=1+s**3*5
     put('rock',r===2?0x646575:r===0?0x984322:0xc68442,x,y,z,w,w*.86,w*.73,a)
    }
   }
   if(r===4)for(let i=0;i<9;i++){
    const a=i*2.4,x=Math.cos(a)*(14+rand()*16),y=Math.sin(a)*(14+rand()*16),z=height(x,y),dir=rand()*6.28
    const part=(type,c,u,v,l,w,d,h)=>put(type,c,x+u*Math.cos(dir)-v*Math.sin(dir),y+v*Math.cos(dir)+u*Math.sin(dir),z+l,w,d,h,dir)
    for(const u of [-1,1])for(const v of [-.64,.64])part('box',0x372924,u,v,.74,.39,.39,1.94)
    part('ball',0xfff5de,0,0,2,4.3,2.9,2.9)
    part('ball',0x392e28,1.94,0,2.07,1.8,1.56,1.84)
    part('ball',0xffefd7,1.74,0,2.86,1.5,1.7,.74)
    for(const v of [-1,1])part('rock',0x463630,1.82,v,2.43,.63,1,.44)
   }
  })
  const geo=new T.BufferGeometry()
  for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])geo.setAttribute(name,new T.Float32BufferAttribute(data,size))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  land.add(new T.Mesh(geo,ground))
  for(const [type,list] of Object.entries(batches)){
   const obj=new T.InstancedMesh(shapes[type],['pine','blade'].includes(type)?wind:solid,list.length)
   list.forEach(([m,c],i)=>{obj.setMatrixAt(i,m);obj.setColorAt(i,c)})
   land.add(obj)
  }
  for(const o of land.children)o.castShadow=o.receiveShadow=true
 }
 return {build,time}
}
