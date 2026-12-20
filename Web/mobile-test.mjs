// Run with node Web/mobile-test.mjs <published URL> in an isolated Chrome profile.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce'})
 const tap=cmd=>page.locator('[data-cmd="'+cmd+'"]').first().tap()
 const ready=()=>page.waitForSelector('[data-mode=actions] #panel:not([inert])')
 await page.goto(process.argv[2])
 await tap('n2')
 await page.locator('select').nth(1).selectOption('0')
 await tap('speed')
 await tap('start')
 for(let i=0;i<8;i++){
  await ready()
  await page.locator('.hit').first().tap()
 }
 await page.waitForSelector('#rollTray:enabled')
 assert.ok(await page.locator('#controls').isHidden())
 await page.locator('#rollTray').tap()
 await ready()
 // A seven requires moving the robber and can also require choosing a victim.
 if(await page.locator('.hit').count()){
  await page.locator('.hit').first().tap()
  await ready()
  if(!await page.locator('.tabs').count())await page.locator('#panel .row button').first().tap()
 }
 await page.waitForSelector('.tabs')
 const drawer=page.locator('#drawerToggle')
 await drawer.tap()
 assert.ok(await page.locator('#panel').isHidden())
 await drawer.tap()
 for(const [width,height] of [[390,844],[844,390],[667,375],[320,568]]){
  await page.setViewportSize({width,height})
  for(const tab of [0,1,2]){
   await tap('tab:'+tab)
   assert.ok(await page.locator('#controls').evaluate(el=>el.scrollHeight<=el.clientHeight&&el.scrollWidth<=el.clientWidth),
    'Overflow at '+width+'x'+height+' tab '+tab)
  }
 }
 await page.getByText('End turn',{exact:true}).tap()
 await page.waitForSelector('#rollTray:enabled')
 await page.setViewportSize({width:390,height:844})
 await page.locator('#mobilePause').tap()
 await tap('confirmEnd')
 await tap('new')
 await page.waitForSelector('.seatChoice')
 await page.locator('select').first().selectOption('1')
 await tap('start')
 // Either player can win the opening roll. Finish the human placement if first.
 await page.waitForSelector('[data-mode=waiting] #mobileStatus,[data-mode=actions] .hit')
 if(await page.locator('body[data-mode=actions]').count()){
  for(let i=0;i<2;i++){
   await ready()
   await page.locator('.hit').first().tap()
  }
 }
 await page.waitForSelector('[data-mode=waiting] #mobileStatus')
 assert.ok(await page.locator('#panel').isHidden())
 await page.waitForSelector('[data-mode=actions] #drawerToggle[aria-expanded=true]')
 console.log('Mobile turn controls passed:',await page.evaluate(()=>document.baseURI))
}finally{await browser.close()}
