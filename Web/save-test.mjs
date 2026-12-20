// Run with node Web/save-test.mjs <published URL> in an isolated Chrome profile.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({reducedMotion:'reduce'})
 const press=name=>page.getByRole('button',{name,exact:true}).click()
 await page.goto(process.argv[2])
 await page.click('[data-cmd=n2]')
 await page.locator('select').nth(1).selectOption('0')
 await page.click('[data-cmd=start]')
 for(let i=0;i<8;i++){
  await page.waitForSelector('#panel:not([inert])')
  await page.locator('.hit').first().click()
 }
 await page.click('#rollTray')
 await page.waitForSelector('#panel:not([inert])')
 await press('Settings')
 await press('Save game')
 const slot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tide.match.v1')))
 const saved=await slot()
 assert.equal(saved.actions.length,9)
 assert.equal(saved.frequencies.reduce((n,v)=>n+v),1)
 await page.reload()
 await page.waitForSelector('[data-cmd=start]')
 await press('Settings')
 await press('Load game')
 await page.waitForSelector('#settings',{state:'hidden'})
 await page.waitForSelector('.score')
 await press('Settings')
 assert.equal(await page.locator('#rollTotal').innerText(),'1 turn roll')
 page.on('dialog',d=>d.accept())
 await press('Save game')
 assert.equal((await slot()).expected,saved.expected)
 const count=await page.evaluate(async()=>{
  const url=performance.getEntriesByType('resource').find(e=>e.name.includes('/offline.js')).name
  const {play}=await import(url)
  const players=[2,1],actions=[]
  let s=await play({seats:players})
  for(let i=0;i<35&&s.winner<0;i++){
   s=await play({})
   actions.push(s.command)
  }
  const {command,seed,seats,...position}=s
  const restore={players,actions,seed,expected:JSON.stringify(position)}
  await play({seats:[0,0]})
  await play({restore})
  let rejected=false
  try{await play({restore:{...restore,expected:'invalid'}})}catch{rejected=true}
  if(!rejected)throw Error('Unexpectedly loaded incompatible position')
  await play({})
  return actions.filter(Array.isArray).length
 })
 assert(count>0)
 console.log('Reload, resave, mixed AI playback and failed load recovery passed.')
}finally{await browser.close()}
