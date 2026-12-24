import assert from 'node:assert/strict'
import {record,sitesFor,summarize,autoPass,detail} from './luck.js'
const s={sites:[[0,0,0,1],[0,50,-1,0]],tiles:[[43,25,0,6],[0,-50,5,0]],robber:0}
const log={starts:{},rolls:[]}
record(log,s)
log.rolls.push(6)
s.sites[1]=[0,50,0,1]
s.sites[0][3]=2
record(log,s)
log.rolls.push(7,6)
const sites=sitesFor(s,log)
assert.deepEqual(log.starts,{0:0,1:1})
assert.equal(sites[0].tiles.length,1)
const a=summarize(sites,log.rolls),p=5/36
assert.equal(a.hits,3)
assert.equal(a.mean,5*p)
assert.ok(Math.abs(a.variance-9*p*(1-p))<1e-10)
assert.match(detail(sites[1],log,['Brick'],String),/50.0%/)
const offer={poll:true,current:1,actor:0,moves:[[14]]}
assert.equal(autoPass(offer),0)
assert.equal(autoPass({...offer,moves:[[13],[14]]}),-1)
assert.equal(autoPass({...offer,current:0}),-1)
