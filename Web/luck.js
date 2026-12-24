export function autoPass(s){
 if(!s.poll||s.actor===s.current||s.moves.some(([k])=>k===13))return -1
 return s.moves.findIndex(([k])=>k===14)
}

export function record(log,s){
 s.sites.forEach(([, ,owner,level],i)=>{
  if(level&&owner>=0)log.starts[i]??=log.rolls.length
 })
}

const chance=n=>(6-Math.abs(7-n))/36
const score=({hits,mean,variance})=>variance?(hits-mean)/Math.sqrt(variance):0
const signed=x=>(x>0?'+':'')+x.toFixed(2)
const pct=x=>(100*x).toFixed(1)+'%'
const luck=a=>a.variance?signed(score(a))+'σ':'—'

export function sitesFor(s,log){
 return s.sites.flatMap(([x,y,owner,level],i)=>{
  if(!level||owner<0)return []
  const tiles=s.tiles.filter(([a,b,,n])=>n&&Math.hypot(x-a,y-b)<51)
  return [{i,owner,level,tiles,start:log.starts[i]??0}]
 })
}

// Each roll selects one total. Its payoff is the number of matching site-tile pairs.
export function summarize(sites,rolls){
 const a={hits:0,mean:0,variance:0,curve:[0]}
 const counts=Array(13).fill(0)
 let mean=0,variance=0
 rolls.forEach((roll,t)=>{
  for(const site of sites)if(site.start===t){
   for(const [,,,n] of site.tiles)counts[n]++
   mean=counts.reduce((sum,c,n)=>sum+c*chance(n),0)
   variance=counts.reduce((sum,c,n)=>sum+c*c*chance(n),0)-mean*mean
  }
  a.hits+=counts[roll]
  a.mean+=mean
  a.variance+=variance
  a.curve.push(score(a))
 })
 return a
}

const note='<p>Each matching tile counts once per site, even under the robber or at a city. Luck is (hits − expected hits) ÷ standard deviation. Positive is lucky, negative is unlucky. Larger distances from zero are more unusual.</p>'
export function detail(site,log,resources,player){
 const rolls=log.rolls.slice(site.start),n=rolls.length
 const rows=site.tiles.map(([,,r,num])=>{
  const hits=rolls.filter(v=>v===num).length,p=chance(num),mean=n*p
  return `<tr><th>${resources[r]} · ${num}</th><td>${hits}<small>${n?pct(hits/n):'—'}</small></td><td>${mean.toFixed(1)}<small>${pct(p)}</small></td><td>${luck({hits,mean,variance:mean*(1-p)})}</td></tr>`
 })
 const total=summarize([site],log.rolls)
 return `<h2>${player(site.owner)} · ${site.level===2?'City':'Settlement'}</h2>
 <p>${n} turn roll${n===1?'':'s'} ${log.partial?'tracked':'since placement'} · ${total.hits} hits · ${total.mean.toFixed(1)} expected · ${luck(total)}</p>
 <table><thead><tr><th>Tile</th><th>Hits / rate</th><th>Expected</th><th>Luck</th></tr></thead><tbody>${rows.join('')}</tbody></table>${note}`
}

export function dashboard(s,log,colors,player){
 const sites=sitesFor(s,log)
 const stats=s.players.map((_,i)=>summarize(sites.filter(v=>v.owner===i),log.rolls))
 const n=log.rolls.length
 const limit=stats.reduce((m,a)=>a.curve.reduce((v,y)=>Math.max(v,Math.ceil(Math.abs(y))),m),2)
 const lines=stats.map(({curve},i)=>{
  const points=curve.map((y,t)=>`${36+444*t/n},${84-72*y/limit}`).join(' ')
  return `<polyline points="${points}" stroke="${colors[i]}" fill="none" stroke-width="2.6" stroke-linejoin="round"/>`
 })
 return `<hr><h2>Dice favorability</h2>
 ${log.partial?'<p>Only rolls since the older save was loaded are tracked.</p>':''}
 <table><thead><tr><th>Player</th><th>Hits</th><th>Expected</th><th>Luck</th></tr></thead><tbody>
 ${stats.map((a,i)=>`<tr><th>${player(i)}</th><td>${a.hits}</td><td>${a.mean.toFixed(1)}</td><td>${luck(a)}</td></tr>`).join('')}</tbody></table>
 ${n?`<svg viewBox="0 0 490 194" role="img" aria-label="Cumulative luck by turn roll">
 <path d="M36 12H480M36 156H480" stroke="#315059"/><path d="M36 84H480" stroke="#90b4b4" stroke-dasharray="5 4"/>
 <g fill="#bbd7d7" font-size="14"><text y="17">+${limit}σ</text><text y="89">0</text><text y="161">−${limit}σ</text><text x="36" y="184">0</text><text x="258" y="184" text-anchor="middle">Turn roll</text><text x="480" y="184" text-anchor="end">${n}</text></g>${lines.join('')}</svg>`:'<p>History starts with the first turn roll.</p>'}
 ${note}<p>Shared numbers count as a single dice outcome when calculating variance. Select a settlement or city on the board for its tile rates.</p>`
}
