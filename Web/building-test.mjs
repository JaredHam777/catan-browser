// Run with node Web/building-test.mjs. No match server or network needed.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({hasTouch:true,viewport:{width:985,height:640}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 const source=await readFile(new URL('app.js',import.meta.url),'utf8')
 const audit=process.env.SHOT_AUDIT
 const capture=audit?source.replace('const now=performance.now()',`
  const times=[.18,.30,.41,.51,.59,.68,.79,.91,1]
  const sheet=document.createElement('canvas')
  sheet.width=1200;sheet.height=3*374
  const context=sheet.getContext('2d')
  let frame=0
  `).replace('Math.min(1,(performance.now()-now)/duration)','times[frame]').replace('if(t>=1)break',`
   renderer.render(scene,camera)
   if(camera.near>=camera.position.z)throw Error('Near plane clips the board')
   if(t>.26&&t<.78&&camera.near>3)throw Error('Stale overview clipping distance')
   const x=frame%3*400,y=Math.floor(frame/3)*374
   context.drawImage(renderer.domElement,x,y,400,374)
   context.fillStyle='black';context.fillRect(x,y,51,24)
   context.fillStyle='white';context.font='16px sans-serif';context.fillText(Math.round(100*t)+'%',x+5,y+18)
   frame++
   if(t>=1){window.sheet=sheet.toDataURL();break}`):source
 const fixture=capture.replace('if(t>=1)break',`
   if(!ship&&site===3&&t>.43&&t<.64&&!window.buildImage){
    renderer.render(scene,camera)
    window.buildImage=renderer.domElement.toDataURL()
   }
   if(ship&&t>.45&&t<.83&&!window.shipImage){
    renderer.render(scene,camera)
    window.shipImage=renderer.domElement.toDataURL()
   }
   if(t>=1)break`).replace(/\nrequest\(\{seats\}\)/,'').replace('Math.floor(Math.random()*6)','0')+`
  state={tiles:[[0,0,4,6],[86.60254,0,3,8],[43.30127,75,1,4]],
   sites:[[-43.30127,-25,0,1],[-43.30127,25,-1,0],[0,50,-1,0],[43.30127,25,1,2],[43.30127,-25,-1,0]],
   edges:[[0,1,0],[1,2,0],[2,3,1],[3,4,1]],ports:[[0,1,3]],robber:-1,
   bank:[10,10,10,10,10],rates:[4,4,4,2,4],moves:[[3,3,1]],actor:0}
  flat=false
  world.setFlat(false)
  window.preview=(x,y,a)=>{
   focus.set(x,y,0);zoom=15;tilt=.94;yaw=a;update();draw(false)
  }
  window.shot=async kind=>{
   const previous=structuredClone(state)
   const next=structuredClone(state)
   if(kind==='trade'){
    next.bank[3]+=2;next.bank[1]--
    if(usedPort(previous,next)!==0)throw Error('Missed port trade')
    previous.ports[0][2]=-1
    previous.rates[3]=3
    next.bank[3]++
    if(usedPort(previous,next)!==0)throw Error('Missed generic port')
    previous.ports[0][2]=3
    next.bank[3]--
    previous.rates[3]=4
    if(usedPort(previous,next)!==-1)throw Error('Invalid port rate')
    previous.rates[3]=2
   }else if(kind==='road')previous.edges[3][2]=-1
   else if(kind==='city')previous.sites[3][3]=1
   else previous.sites[0]=[-43.30127,-25,-1,0]
   await boardShot(previous,next)
   if(docks[0].children.length||$('labels').style.visibility==='hidden')throw Error('Shot cleanup failed')
  }
  window.workFrames=r=>{
   renderer.setAnimationLoop(null)
   window.worksite(r)
   zoom=22;tilt=1.16;yaw=-.55
   update()
   const out=document.createElement('canvas')
   out.width=1350;out.height=840
   const ctx=out.getContext('2d')
   const times=[.2,2.15,3.36,4.24,5.8,7.44]
   times.forEach((t,j)=>{
    drawPieces.animate(t+8-r*.97,camera)
    renderer.render(scene,camera)
    const c=renderer.domElement
    ctx.drawImage(c,0,c.height*.09,c.width,c.height*.81,j%3*450,Math.floor(j/3)*420,450,420)
   })
   return out.toDataURL()
  }
  const harborSnapshot=structuredClone(state)
  let lastReel=-1
  window.reel=(shot,t)=>{
   renderer.setAnimationLoop(null)
   const scenes=[
    // resource or special view, focus x/y, zoom, elevation angle, yaw and arc
    ['crossroads',43.3,-25,9.1,.82,-1.33,.66],
    [0,0,-30,22,1.07,-.71,.54],
    [1,0,-30,22,.97,-.86,.52],
    [2,0,-30,22,1.04,-.59,.59],
    [3,0,-30,21,.99,-.54,.62],
    [4,0,-30,22,.91,-.15,-.54],
    ['city',43.3,-25,12.4,.94,-1.52,.86],
    ['port',-54,23,13,1.04,-1.85,.63]]
   const [r,x,y,mag,angle,az,arc]=scenes[shot]
   if(lastReel!==shot){
    if(typeof r==='number')window.worksite(r,0,[1,2,0,3,1][r])
    else if(r==='crossroads')window.district(0,false)
    else state=structuredClone(harborSnapshot)
    draw(false)
    lastReel=shot
    renderer.setPixelRatio(1)
    renderer.setSize(1152,648,false)
    camera.aspect=16/9
   }
   const time=8+t*(r===2?8:4)-(typeof r==='number'?r*.97:0)
   const aim=new T.Vector3(x,y,r==='city'?10.1:r==='port'?6:typeof r==='number'?4.36:5.5)
   const a=az+arc*t
   camera.clearViewOffset()
   camera.position.set(Math.sin(a)*Math.sin(angle),-Math.cos(a)*Math.sin(angle),Math.cos(angle))
    .multiplyScalar(570/mag*(1.06-.12*t)).add(aim)
   camera.lookAt(aim)
   updateProjection()
   world.detail(mag,aim)
   world.time.value=time
   world.animate(time)
   drawPieces.animate(time,camera)
   renderer.render(scene,camera)
   return renderer.domElement.toDataURL('image/jpeg',.95)
  }
  window.roadTrip=()=>{
   renderer.setAnimationLoop(null)
   state={tiles:[[0,0,4,6],[86.60254,0,3,8],[43.30127,75,1,4],[43.30127,-75,2,9],[0,-150,0,5]],
    sites:[[43.30127,25,0,1],[43.30127,-25,-1,0],[0,-50,0,2]],edges:[[0,1,0],[1,2,0]],ports:[],robber:-1}
   focus.set(43.30127,25,0);zoom=14;tilt=.94;yaw=.54
   update();draw(false)
   const out=document.createElement('canvas')
   out.width=1400;out.height=872
   const ctx=out.getContext('2d')
   ;[9,14,18,20,24,27].forEach((t,i)=>{
    drawPieces.animate(t,camera)
    renderer.render(scene,camera)
    ctx.drawImage(renderer.domElement,i%3*466,Math.floor(i/3)*436,466,436)
   })
   return out.toDataURL()
  }
  window.fullVillage=()=>{
   const tiles=[],sites=[],edges=[]
   for(let row=-2;row<=2;row++){
    for(let col=0;col<5-Math.abs(row);col++){
     const x=(col-2+Math.abs(row)/2)*86.60254,y=row*75
     const i=tiles.length
     tiles.push([x,y,i===9?5:[3,4,1,2,0,3,4,0,1,5,3,0,2,1,4,0,4,3,1][i],i===9?0:2+i%11])
     if(i%3===1)continue
     const a=sites.length
     sites.push([x,y+50,i%4,i%5===0?2:1],[x+43.30127,y+25,-1,0])
     edges.push([a,a+1,i%4])
    }
   }
   state={tiles,sites,edges,ports:[],robber:9}
   focus.set(0,0,0);zoom=1;tilt=.54;yaw=0
   update();draw(false)
   return drawPieces.yards.length
  }
  window.checkYards=()=>{
   const saved=state
   const board={tiles:[[0,0,2,6],[86.60254,0,1,8],[43.30127,75,5,0]],
    sites:[[43.30127,25,0,1],[0,50,-1,0]],edges:[],ports:[],robber:-1}
   const layout=()=>drawPieces.plan(board,colors).map(y=>[y.r,y.x,y.y])
   const cottage=layout()
   board.sites[0][3]=2
   const city=layout()
   board.sites[0]=[43.30127,25,-1,0]
   const empty=layout()
   drawPieces.plan(saved,colors)
   return {cottage,city,empty}
  }
  window.worksite=(r,view=0,owner=0)=>{
   state={tiles:[[0,0,r,6]],sites:[[0,50,owner,1]],edges:[],ports:[],robber:-1}
   if(view===1)state.sites.push([43.30127,-25,1,1],[-43.30127,-25,2,2])
   focus.set(0,view===1?0:-30,0);zoom=view===1?4.9:19;tilt=view===1?.35:1;yaw=.31
   update();draw(false)
   return drawPieces.yards.length
  }
  window.district=(r,zoomed)=>{
   state={tiles:[[0,0,r,6],[86.60254,0,(r+1)%5,8],[43.30127,75,(r+2)%5,4]],
     sites:[[43.30127,25,0,1],[0,50,-1,0]],edges:[[0,1,0]],ports:[],robber:-1}
   focus.set(43.30127,-25,0);zoom=zoomed?17:8;tilt=zoomed?.93:.48;yaw=-.71
   update();draw(false)
   return drawPieces.yards.length
  }
  window.junction=branch=>{
   const saved=state
   state=structuredClone(state)
   state.tiles=[[0,0,0,6],[86.60254,0,3,8],[43.30127,75,4,4]]
   state.sites[3]=[43.30127,25,-1,0]
   state.sites.push([86.60254,50,-1,0])
   if(branch)state.edges.push([3,5,1])
   focus.set(43.30127,-25,0);zoom=24;tilt=.35;yaw=.17;update();draw(false)
   state=saved
  }
  window.restoreCity=()=>{
   state.sites[3]=[43.30127,25,1,2]
   state.edges[2][2]=state.edges[3][2]=1
   preview(43,-25,-.73)
  }
  window.inland=()=>{
   state.sites[3]=[43.30127,25,2,1]
   state.edges[2][2]=state.edges[3][2]=2
   preview(43,-25,-.55)
  }
  preview(43,-25,.42)
  `
 const files={'/luck.js':'luck.js','/':'index.html','/three.module.js':'node_modules/three/build/three.module.js',
  '/three.core.js':'node_modules/three/build/three.core.js','/cannon-es.js':'node_modules/cannon-es/dist/cannon-es.js',
  '/atlas.png':'../Content/Atlas.png','/hand.png':'../Content/Hand.png','/dice.js':'dice.js','/turn.js':'turn.js','/tabletop.js':'tabletop.js'}
 for(const name of ['hut','road','tower','tray','robber'])files['/pieces/'+name+'.mesh']='../Content/Models/'+name+'.mesh'
 for(const name of ['build','click','deal','dice','harvest','turn','warning','win','timber','paving','masonry','departure'])
  files['/audio/'+name+'.wav']='../Content/Audio/'+name+'.wav'
 await page.route('**/*',route=>{
  const path=new URL(route.request().url()).pathname
  if(path==='/app.js')return route.fulfill({body:fixture,contentType:'text/javascript'})
  const file=files[path]??(path.startsWith('/nature/')?path.slice(1):null)
  if(!file)return route.abort()
  return route.fulfill({path:fileURLToPath(new URL(file,import.meta.url))})
 })
 await page.goto('http://localhost/')
 await page.waitForFunction(()=>window.shot!==undefined)
 const {cottage,city,empty}=await page.evaluate(()=>window.checkYards())
 assert.deepEqual(cottage.map(y=>y[0]),[2,1],'Only adjacent productive tiles get yards')
 assert.deepEqual(city,cottage,'Upgrading a home must not move its work sites')
 assert.deepEqual(empty,[],'Unoccupied corners must not retain work sites')
 if(process.env.REEL){
  const {writeFile,mkdir}=await import('node:fs/promises')
  await mkdir('Saved/reel',{recursive:true})
  const count=Number(process.env.REEL)
  let frame=0
  for(let i=0;i<8;i++){
   const frames=i===3&&count!==3?2*count:count
   for(let j=0;j<frames;j++){
    const data=await page.evaluate(([shot,t])=>window.reel(shot,t),[i,j/(frames-1)])
    const file=count===3?'preview'+i+j:String(frame++).padStart(4,'0')
    await writeFile('Saved/reel/'+file+'.jpg',Buffer.from(data.split(',')[1],'base64'))
   }
  }
  assert.deepEqual(errors,[])
 }else if(process.env.ROUTE){
  const {writeFile}=await import('node:fs/promises')
  const data=await page.evaluate(()=>window.roadTrip())
  await writeFile('Saved/travel.png',Buffer.from(data.split(',')[1],'base64'))
  assert.deepEqual(errors,[])
 }else if(process.env.WORK_FRAMES){
  const {writeFile}=await import('node:fs/promises')
  for(let r=0;r<5;r++){
   const frames=await page.evaluate(r=>window.workFrames(r),r)
   await writeFile('Saved/work-frames'+r+'.png',Buffer.from(frames.split(',')[1],'base64'))
  }
  assert.deepEqual(errors,[])
 }else if(process.env.FULL_VILLAGE){
  console.log('Occupied resource corners:',await page.evaluate(()=>window.fullVillage()))
  await page.waitForTimeout(640)
  await page.locator('#board').screenshot({path:'Saved/full-village.png'})
  await page.evaluate(()=>preview(0,-50,-.33))
  await page.waitForTimeout(650)
  await page.locator('#board canvas').first().screenshot({path:'Saved/center-village.png'})
  assert.deepEqual(errors,[])
 }else if(process.env.YARDS){
  for(const r of [2,1,0,3,4,5]){
   const n=await page.evaluate(r=>window.worksite(r===5?2:r,r===5?1:0),r)
   assert.equal(n,r===5?3:1)
   await page.waitForTimeout(330)
   await page.locator('#board canvas').first().screenshot({path:'Saved/yard'+r+'.png'})
  }
  for(const r of [0,1,2,3,4]){
   const n=await page.evaluate(r=>window.district(r,r!==4),r)
   assert.equal(n,3)
   await page.waitForTimeout(300)
   await page.locator('#board canvas').first().screenshot({path:'Saved/district'+r+'.png'})
  }
  assert.deepEqual(errors,[])
 }else if(audit){
  const {writeFile,mkdir}=await import('node:fs/promises')
  await mkdir(audit,{recursive:true})
  await page.locator('#resetView').click()
  for(const kind of ['city','road','settlement','trade']){
   const data=await page.evaluate(async k=>{await window.shot(k);return window.sheet},kind)
   await writeFile(audit+'/'+kind+'.png',Buffer.from(data.split(',')[1],'base64'))
  }
  assert.deepEqual(errors,[])
 }else{
 await page.locator('#resetView').click()
 for(const branch of [false,true]){
  await page.evaluate(b=>window.junction(b),branch)
  await page.waitForTimeout(300)
  await page.locator('#board canvas').first().screenshot({path:'Saved/'+(branch?'fork':'bend')+'.png'})
 }
 for(const [name,x,y,a] of [['city',43,-25,-.73],['port',-43,25,-1.25]]){
  await page.evaluate(args=>window.preview(...args),[x,y,a])
  await page.waitForTimeout(350)
  await page.locator('#board canvas').first().screenshot({path:'Saved/build-'+name+'.png'})
 }
 await page.evaluate(()=>window.inland())
 await page.waitForTimeout(350)
 await page.locator('#board canvas').first().screenshot({path:'Saved/build-inland.png'})
 await page.evaluate(()=>window.restoreCity())
 for(const kind of ['settlement','road','city','trade'])await page.evaluate(k=>window.shot(k),kind)
 const ship=await page.evaluate(()=>window.shipImage)
 assert.ok(ship)
 const {writeFile}=await import('node:fs/promises')
 const frame=await page.evaluate(()=>window.buildImage)
 if(frame)await writeFile('Saved/build-frame.png',Buffer.from(frame.split(',')[1],'base64'))
 await writeFile('Saved/build-trade.png',Buffer.from(ship.split(',')[1],'base64'))
 assert.deepEqual(errors,[])
 console.log('Construction and harbor shots passed')
 }
}finally{await browser.close()}
