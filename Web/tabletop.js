import * as T from './three.module.js'

// Source meshes store one colored triangle per line. Magenta denotes the player's paint.
async function read(name){
 const response=await fetch('./pieces/'+name+'.mesh')
 if(!response.ok)throw Error('Missing '+name+' model')
 return (await response.text()).trim().split(/\r?\n/).map(row=>row.trim().split(/\s+/).map(Number))
}
export async function tabletop(){
 const names=['hut','road','tower','tray','robber']
 const files=Object.fromEntries(await Promise.all(names.map(async n=>[n,await read(n)])))
 const cache=new Map()
 const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.58,side:T.DoubleSide})
 function piece(parent,name,tint,x,y,z,angle=0){
  const key=name+tint
  if(!cache.has(key)){
   const g=new T.BufferGeometry(),vertices=[],rgb=[]
   for(const [r,b,c,...coords] of files[name]){
    const color=new T.Color(r===255&&b===0&&c===255?tint:(r<<16)|(b<<8)|c)
    vertices.push(...coords)
    for(let i=0;i<3;i++)rgb.push(color.r,color.g,color.b)
   }
   g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
   g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
   g.computeVertexNormals()
   cache.set(key,g)
  }
  const obj=new T.Mesh(cache.get(key),paint)
  obj.position.set(x,y,z)
  obj.rotation.z=angle
  obj.castShadow=obj.receiveShadow=true
  parent.add(obj)
  return obj
 }
 const ring=new T.RingGeometry(86,93,64)
 const bronze=new T.MeshBasicMaterial({color:0xffce69})
 function draw(parent,state,seats,colors,live){
  const {sites,edges,players}=state
  for(const [x,y,p,l] of sites)if(p>=0)piece(parent,l===1?'hut':'tower',colors[p],x,-y,3.7)
  for(const [a,b,p] of edges)if(p>=0){
   const [x,y]=sites[a],[u,v]=sites[b]
   piece(parent,'road',colors[p],(x+u)/2,-(y+v)/2,3.7,Math.atan2(y-v,u-x))
  }
  const robber=state.tiles[state.robber]
  if(robber)piece(parent,'robber',null,robber[0]+(robber[3]?21:0),-robber[1],4)
  if(!players)return
  draw.bases=[]
  const first=Math.max(0,seats.indexOf(0))
  for(let i=0;i<players.length;i++){
   const corner=(i-first+players.length)%players.length*(players.length===2?2:1)
   const base=new T.Group(),color=colors[i]
   const upper=corner===1||corner===2
   base.position.set((corner<2?-1:1)*(upper?251:204),upper?202:-188,0)
   base.scale.setScalar(upper?.72:.49)
   draw.bases.push([base.position.x,-base.position.y])
   parent.add(base)
   piece(base,'tray',color,0,0,0)
   const counts=remaining(state,i)
   for(let j=0;j<counts[0];j++)piece(base,'hut',color,-48+j*24,37,3)
   for(let j=0;j<counts[1];j++)piece(base,'road',color,-56+j*8,-26,3,Math.PI/2)
   for(let j=0;j<counts[2];j++)piece(base,'tower',color,-42+j*28,11,3)
   if(live&&state.current===i)base.add(new T.Mesh(ring,bronze))
  }
 }
 return draw
}
export function remaining(s,i){
 return [5-s.sites.filter(v=>v[2]===i&&v[3]===1).length,15-s.edges.filter(e=>e[2]===i).length,4-s.sites.filter(v=>v[2]===i&&v[3]===2).length]
}
// Same greedy snake draft and index tie-break as BoardBalance.h.
export function balance(s){
 const values=s.sites.map(([x,y])=>s.tiles.reduce((sum,[u,v,,n])=>sum+(n&&Math.hypot(x-u,y-v)<51?6-Math.abs(7-n):0),0))
 const n=s.players.length,picks=[]
 for(let k=0;k<2*n;k++){
  const best=Math.max(...values),i=values.indexOf(best)
  picks.push(best)
  values[i]=-1
  for(const [a,b] of s.edges){
   if(i===a)values[b]=-1
   if(i===b)values[a]=-1
  }
 }
 const pairs=picks.slice(0,n).map((v,i)=>v+picks[2*n-i-1])
 return `Peak ${picks[0]} pips · Draft gap ${Math.max(...pairs)-Math.min(...pairs)} ${Math.max(...pairs)-Math.min(...pairs)===1?'pip':'pips'}`
}
