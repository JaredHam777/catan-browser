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
 if(audit){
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
