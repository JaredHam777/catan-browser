import * as T from './three.module.js'

// Source meshes store one colored triangle per line. Magenta denotes the player's paint.
async function read(name){
 const response=await fetch('./pieces/'+name+'.mesh')
 if(!response.ok)throw Error('Missing '+name+' model')
 return (await response.text()).trim().split(/\r?\n/).map(row=>row.trim().split(/\s+/).map(Number))
}
export async function tabletop(){
 const clock={value:0}
 const model=await architecture(clock)
 const residents=villageLife()
 const village=new T.Group()
 let lastVillage
 draw.animate=(time,camera)=>{
  clock.value=time
  residents.animate(time,camera)
 }
 draw.buildProgress=(index,k,revealYards=true)=>{
  residents.building=k<.97
  const home=draw.structures.get('site'+index)
  if(home)home.userData.progress=k
  if(!revealYards)return
  for(const yard of draw.yards)if(yard.i===index){
   const reveal=T.MathUtils.smoothstep(k,.56,.91)
   yard.group.visible=reveal>0
   yard.group.scale.z=Math.max(.001,reveal)
  }
 }
 draw.plan=(state,colors)=>{
  const key=JSON.stringify([state.tiles,state.sites,state.edges,colors])
  if(lastVillage!==key){
   lastVillage=key
   village.clear()
   residents.reset()
   residents.routes=tradeRoutes(state,colors)
   draw.yards=workLayout(state)
   for(const yard of draw.yards){
    const {x,y,angle,r,owner}=yard
    const site=yard.group=new T.Group()
    site.position.set(x,y,2.51)
    site.rotation.z=angle
    site.add(model(workModels[r],colors[owner]))
    if(r===0){
     yard.skip=model('skip',null)
     yard.skip.castShadow=false
     yard.cable=model('skip-moving',null)
     yard.cable.castShadow=false
     site.add(yard.skip,yard.cable)
    }
    if(r===2){
     yard.wagon=model('orewagon',null)
     yard.wagon.castShadow=false
     yard.cargo=model('orewagon-moving',null)
     yard.cargo.castShadow=false
     yard.wagon.add(yard.cargo)
     site.add(yard.wagon)
    }
    village.add(site)
    residents.add(yard,colors[owner])
   }
   village.add(residents.people,residents.particles,residents.shadows)
  }
  return draw.yards
 }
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
 // Cut both road ends along the angle bisector. A three-way junction
 // uses two bisectors per arm, retaining each owner's original brickwork.
 const cuts=new WeakMap()
 function miter(road,left,right){
  if(!left&&!right)return
  const source=road.geometry
  if(!cuts.has(source))cuts.set(source,new Map())
  const variants=cuts.get(source)
  const key=[left,right,road.scale.x.toFixed(3)].join(',')
  if(!variants.has(key)){
   const geo=new T.BufferGeometry()
   for(const [name,attr] of Object.entries(source.attributes))
    geo.setAttribute(name,name==='position'?attr.clone():attr)
   geo.userData=source.userData
   const pos=geo.attributes.position
   for(let j=0;j<pos.count;j++){
    const x=pos.getX(j),y=pos.getY(j),sign=x<0?1:-1
    const cut=x<0?left:right
    if(!cut)continue
    const shift=cut===2?Math.abs(y):cut*y
    const weight=T.MathUtils.smoothstep(Math.abs(x),18,25)
    pos.setX(j,x+sign*weight*shift/(Math.sqrt(3)*road.scale.x))
   }
   variants.set(key,geo)
  }
  road.geometry=variants.get(key)
 }
 const ring=new T.RingGeometry(86,93,64)
 const bronze=new T.MeshBasicMaterial({color:0xffce69})
 function draw(parent,state,seats,colors,live,relief=false,docks=[]){
  const {sites,edges,players}=state
  draw.structures=new Map()
  residents.homes.length=residents.docks.length=0
  if(relief){
   parent.add(village)
   for(const [i,[x,y,p,l]] of sites.entries())if(p>=0){
    const home=new T.Group()
    const coast=state.tiles.filter(([u,v])=>Math.hypot(x-u,y-v)<51).length<3
    home.position.set(x,-y,coast?2.94:2.48)
    if(coast)home.add(model(l===1?'quay':'city-quay',null))
    const local=draw.yards.filter(yard=>yard.i===i).map(yard=>yard.r)
    const region=local.length?local[(i+p)%local.length]:4
    home.add(model(l===1?'cottage':'borough',colors[p],0,region))
    const port=state.ports.find(([a,b])=>a===i||b===i)
    if(port){
     home.add(model('wharf',colors[p]))
     const dock=docks[state.ports.indexOf(port)]
     if(dock){
      const relative=new T.Vector3().subVectors(home.position,dock.position)
      relative.applyQuaternion(dock.quaternion.clone().invert())
      residents.docks.push({dock,i,home,side:Math.sign(relative.x),tint:colors[p],r:port[2]<0?3:port[2]})
     }
     const [u,v]=sites[port[0]===i?port[1]:port[0]]
     const dx=u-x,dy=y-v,sign=Math.sign(dx*y+dy*x)
     home.rotation.z=Math.atan2(-sign*dx,sign*dy)+Math.PI/2
    }
    if(!port&&l===1&&local.length)home.add(model(region===4?'arbor-moving':frontages[region],colors[p]))
    if(!coast){
     // Favor a south-facing approach when several roads meet at one door.
     let best=-Infinity
     for(const [a,b,owner] of edges){
      if(owner!==p||(i!==a&&i!==b))continue
      const [u,v]=sites[i===a?b:a]
      if(v-y>best){
       best=v-y
       home.rotation.z=Math.atan2(u-x,v-y)
      }
     }
    }
    residents.homes.push({home,city:l===2,i})
    parent.add(home)
    draw.structures.set('site'+i,home)
   }
   function cutAt(i,j,side){
    if(sites[i][2]>=0)return 0
    const [x,y]=sites[i],[u,v]=sites[j]
    let cut=0
    for(const [a,b,p] of edges){
     if(p<0||(a!==i&&b!==i))continue
     const other=a===i?b:a
     if(other===j)continue
     if(cut)return 2
     const [m,n]=sites[other]
     cut=side*Math.sign((u-x)*(y-n)-(y-v)*(m-x))
    }
    return cut
   }
   for(const [i,[a,b,p]] of edges.entries())if(p>=0){
    const [x,y]=sites[a],[u,v]=sites[b]
    // Sign of the adjacent tile relative to the directed edge.
    const shores=state.tiles.filter(([cx,cy])=>Math.hypot(cx-(x+u)/2,cy-(y+v)/2)<45)
    const shore=shores.length===1?Math.sign((u-x)*(y-shores[0][1])-(y-v)*(shores[0][0]-x)):0
    const road=model('causeway',colors[p],shore)
    // End the paving at the yard instead of passing through the doorstep.
    const length=Math.hypot(u-x,v-y)
    const setback=i=>{
     if(sites[i][2]<0)return 0
     const city=sites[i][3]===2
     const home=draw.structures.get('site'+i)
     if(home.position.z>2.5)return city?9.72:7.58
     const direction=Math.atan2((i===a?1:-1)*(u-x),(i===a?1:-1)*(v-y))
     return Math.cos(home.rotation.z-direction)>.99?(city?7.33:6.72):(city?9.67:7.61)
    }
    const left=setback(a),right=setback(b)
    const mid=.5+(left-right)/(2*length)
    road.position.set(x+(u-x)*mid,-y+(y-v)*mid,2.495)
    road.rotation.z=Math.atan2(y-v,u-x)
    road.scale.x=(length-left-right)/50
    miter(road,cutAt(a,b,1),cutAt(b,a,-1))
    parent.add(road)
    draw.structures.set('edge'+i,road)
   }
  }else{
   for(const [x,y,p,l] of sites)if(p>=0)piece(parent,l===1?'hut':'tower',colors[p],x,-y,3.7)
   for(const [a,b,p] of edges)if(p>=0){
    const [x,y]=sites[a],[u,v]=sites[b]
    piece(parent,'road',colors[p],(x+u)/2,-(y+v)/2,3.7,Math.atan2(y-v,u-x))
   }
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
 draw.ship=color=>model("coaster",color)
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
// Blender export: RGB, construction phase, nine signed 1/512-unit coordinates and three occlusion bytes per triangle.
async function architecture(clock){
 const assets={}
 await Promise.all(['cottage','borough','causeway','wharf','coaster','orewagon','skip',...new Set(frontages),...workModels].map(async name=>{
  const response=await fetch('./nature/'+name+'.bin')
  if(!response.ok)throw Error('Missing model: '+name)
  const data=new DataView(await response.arrayBuffer())
  if(data.byteLength%25)throw Error('Invalid Blender export: '+name)
  // The first section of each house is its detachable quay.
  let start=0
  const tag=data.getUint8(3)
  if(tag===254||tag===255){
   while(start<data.byteLength&&data.getUint8(start+3)===tag)start+=25
   const prefix=tag===254?name+'-moving':name==='borough'?'city-quay':'quay'
   assets[prefix]=new DataView(data.buffer,0,start)
  }
  assets[name]=new DataView(data.buffer,start)
 }))
 const cache=new Map()
 // Project the island limestone onto each face. Separate frequencies keep
 // chipped mortar, pigment mottling and small pores visible at different zooms.
 const stone=await new T.TextureLoader().loadAsync('./nature/2.webp')
 stone.wrapS=stone.wrapT=T.RepeatWrapping
 stone.anisotropy=8
 const material=new T.MeshStandardMaterial({bumpMap:stone,bumpScale:.095,vertexColors:true,side:T.DoubleSide})
 material.onBeforeCompile=s=>{
  s.uniforms.villageTime=clock
  s.vertexShader='attribute vec3 finish; uniform float villageTime; varying vec3 surfaceType; varying float altitude;\n'+
   s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    surfaceType=finish;
    if(finish.z<0.){
     float edge=finish.z< -1.5?clamp(position.x/4.,0.,1.):clamp((position.x+5.)/2.46,0.,1.);
     float wave=villageTime*5.-position.x*2.85+modelMatrix[3].x*.67;
     transformed.y+=edge*(.26*sin(wave)+.075*sin(wave*2.3));
     transformed.z+=edge*.11*sin(wave*.84);
    }
    altitude=position.z;
   `)
  s.fragmentShader='varying vec3 surfaceType; varying float altitude;\n'+s.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 q=vBumpMapUv;
    float crag=texture2D(bumpMap,q).r-.515;
    float pore=texture2D(bumpMap,q*3.9).r-.515;
    float stain=texture2D(bumpMap,q*.37).r-.515;
    float relief=clamp(1.+crag*1.13+pore*.62+stain*.74,.46,1.48);
    float timber=surfaceType.x;
    if(timber<-.5){
     diffuseColor.rgb+=vec3(.025,.047,.064)*smoothstep(2.5,4.7,altitude);
    }
    if(timber>.5){
     float grain=sin(q.x*285.+7.*stain+2.*sin(q.y*8.));
     relief*=.93+.12*grain+.17*sin(q.x*126.+stain*9.);
    }
    float soot=(1.-smoothstep(-.2,1.38,altitude+crag*.6))*surfaceType.y;
    diffuseColor.rgb*=relief*mix(vec3(1.),vec3(.58,.49,.39),soot);
   `).replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    totalEmissiveRadiance+=vec3(1.,.42,.09)*max(0.,surfaceType.z);
   `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=surfaceType.x<-.5?.19:clamp(.82+crag*.35-.24*(1.-surfaceType.y),.39,.96);
   `)
 }
 return (name,tint,shore=0,regional=-1)=>{
  const key=name+tint+shore+regional
  if(!cache.has(key)){
   const data=assets[name],xyz=[],rgb=[],uv=[],phase=[],finish=[],support=[]
   const geo=new T.BufferGeometry()
   for(let i=0;i<data.byteLength;i+=25){
    const code=data.getUint8(i)*65536+data.getUint8(i+1)*256+data.getUint8(i+2)
    const painted=code===0xff00ff
    const color=new T.Color(painted?tint:code)
    if(regional>=0&&code===0xffe7c1)color.setHex([0xf1b58c,0xf0d7b0,0xc4c0b7,0xffe7b8,0xfff7e7][regional])
    const wood=[0x744127,0x39251d,0x945a31,0x794626].includes(code)
    const road=name==='causeway'
    if(painted){
     color.lerp(new T.Color(road?0x937656:0x975638),road ? .31 : .115)
     if(road)color.multiplyScalar(.78)
    }
    const stage=data.getUint8(i+3)
    if(shore&&stage===247&&data.getInt16(i+6,true)*shore<0)continue
    let x=0,z=0
    for(let j=i+4;j<i+22;j+=6){
     const a=data.getInt16(j,true)/512,b=data.getInt16(j+2,true)/512,c=data.getInt16(j+4,true)/512
     xyz.push(a,b,c)
     const lamp=code===0xffbd3e||code===0xffbf49
     const flag=painted&&workModels.includes(name)&&a<-2.4&&b>(name==="adit"?.65:1.65)&&c>4.12
     const banner=name==='borough'&&c>18&&a>.064&&(painted||code===0xffe7c1)
     finish.push(wood?1:code===0x243640?-1:0,painted||road||name==="coaster"?0:1,lamp?1:banner?-2:flag?-1:0)
     x+=a/3;z+=c/3
    }
    const i0=xyz.length-9
    const u=new T.Vector3().fromArray(xyz,i0)
    const normal=new T.Vector3().fromArray(xyz,i0+3).sub(u)
     .cross(new T.Vector3().fromArray(xyz,i0+6).sub(u))
    const top=Math.abs(normal.z)>Math.max(Math.abs(normal.x),Math.abs(normal.y))
    const side=Math.abs(normal.x)>Math.abs(normal.y)
    const shade=.99+(painted ? .153 : .08)*Math.sin(Math.floor(x*1.36)*32+Math.floor(z*1.6)*4+stage)
    for(let k=0;k<3;k++){
     const j=i0+3*k
     uv.push((!top&&side?xyz[j+1]:xyz[j])/5.4,xyz[j+(top?1:2)]/5.4)
     const light=shade*data.getUint8(i+22+k)/255
     rgb.push(color.r*light,color.g*light,color.b*light)
    }
    // Roof decking rises with the walls before tiles drop onto it.
    const decking=!road&&code===0x39251d&&stage>=115
    support.push(road&&code===0x92694a)
    phase.push(decking ? .35 : stage===255 ? 0 : stage===254 ? .48 : stage===247 ? .76 : stage/255)
   }
   geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   geo.setAttribute('finish',new T.Float32BufferAttribute(finish,3))
   geo.computeVertexNormals()
   geo.userData.phase=phase
   geo.userData.support=support
   cache.set(key,geo)
  }
  const mesh=new T.Mesh(cache.get(key),material)
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
 }
}

// Only the active construction uses mutable geometry. Stationary pieces share buffers.
export function assembly(root,road){
 const jobs=[]
 root.traverse(mesh=>{
  if(!mesh.isMesh)return
  const source=mesh.geometry
  // Bound the full assembled mesh even when the first frame has no visible faces.
  if(!source.boundingSphere)source.computeBoundingSphere()
  mesh.geometry=source.clone()
  mesh.geometry.boundingSphere.radius+=4
  const pos=mesh.geometry.attributes.position
  const original=source.attributes.position.array
  jobs.push({mesh,source,pos,original})
 })
 return {
  step(t){
   for(const {source,pos,original} of jobs){
    const a=pos.array
    source.userData.phase.forEach((delay,i)=>{
     const k=T.MathUtils.smoothstep(t,delay,delay+.21)
     const dropping=road||delay>=.45
     // Keep the buried roadbed below the moving pavers.
     const lift=source.userData.support[i]?-.4*(1-k):dropping?(road?1.6:4)*(1-k):0
     for(let j=9*i;j<9*i+9;j+=3){
      // Collapse unstarted triangles to a point so they cannot show through water.
      a[j]=k===0?0:original[j]
      a[j+1]=k===0?0:original[j+1]
      a[j+2]=k===0?0:original[j+2]*(dropping?1:k)+lift
     }
    })
    pos.needsUpdate=true
   }
  },
  finish(){
   for(const {mesh,source} of jobs){
    mesh.geometry.dispose()
    mesh.geometry=source
   }
  }
 }
}

const frontages=['kilntrim','woodtrim','stoneporch','arbor','arbor']
const workModels=['clayyard','logcamp','adit','granary','woolfold']
// A corner owns the corridor on its inward radius. Legal occupied corners
// are separated by at least 120 degrees, so their yards never share space.
function workLayout({sites,tiles}){
 const result=[]
 for(const [i,[sx,v,owner,level]] of sites.entries()){
  if(owner<0||!level)continue
  const sy=-v
  for(const [tx,ty,r] of tiles){
   const d=Math.hypot(tx-sx,ty+sy)
   if(r>=5||r<0||Math.abs(d-50)>1)continue
   let angle=Math.atan2(sx-tx,-ty-sy)
   // Keep a yard anchored through a city upgrade, including its cut into the hillside.
   const depth=21
   if(r===3){
    const mx=tx+22-sx,my=-ty-10-sy
    if(Math.hypot(mx+depth*Math.sin(angle),my-depth*Math.cos(angle))<18)
     angle+=Math.cos(angle)*mx+Math.sin(angle)*my>0?.43:-.43
   }
   result.push({i,r,owner,sx,sy,tx,ty:-ty,angle,depth,city:level===2,x:sx-depth*Math.sin(angle),y:sy+depth*Math.cos(angle)})
  }
 }
 return result
}

// Find one short delivery path for each connected pair of friendly homes.
// Stop at occupied junctions: no villager can pass through a building.
function tradeRoutes({sites,edges},colors){
 const links=sites.map(()=>[])
 for(const [a,b,p] of edges)if(p>=0){
  links[a].push([b,p])
  links[b].push([a,p])
 }
 const paths=[]
 for(const [start,[,,owner]] of sites.entries()){
  if(!(owner>=0))continue
  const seen=new Set([start]),queue=[[start]]
  for(const path of queue){
   for(const [next,p] of links[path.at(-1)]){
    if(p!==owner||seen.has(next))continue
    seen.add(next)
    const route=[...path,next]
    if(sites[next][2]<0){queue.push(route);continue}
    if(next<start||sites[next][2]!==p)continue
    const waypoints=route.map(i=>new T.Vector2(sites[i][0],-sites[i][1]))
    for(const list of [waypoints,waypoints.slice().reverse()]){
     const i=list[0]===waypoints[0]?start:next
     list[0].lerp(list[1],sites[i][3]===2?.23:.18)
    }
    const curve=new T.CurvePath()
    let last=waypoints[0]
    for(let j=1;j<waypoints.length-1;j++){
     const corner=waypoints[j]
     const enter=corner.clone().lerp(last,.084),leave=corner.clone().lerp(waypoints[j+1],.084)
     curve.add(new T.LineCurve(last,enter))
     curve.add(new T.QuadraticBezierCurve(enter,corner,leave))
     last=leave
    }
    curve.add(new T.LineCurve(last,waypoints.at(-1)))
    paths.push({curve,length:curve.getLength(),tint:colors[p],offset:start*3.3+next*.62,i:start,r:(start+next)%5})
   }
  }
 }
 return paths
}

// All villagers share one draw call. Joint positions are in the local frame
// of each worksite, so the walking route stays on its graded path.
function villageLife(){
 const yards=[],homes=[]
 const atmosphere=villageAtmosphere()
 const rounded=new T.CylinderGeometry(.47,.5,1,9).rotateX(Math.PI/2)
 const people=new T.InstancedMesh(rounded,new T.MeshStandardMaterial({roughness:.82}),4096)
 people.count=0
 people.frustumCulled=false
 people.receiveShadow=true
 // Contact shadows move with the walkers without invalidating the whole island shadow map.
 const shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v;void main(){gl_FragColor=vec4(.06,.034,.015,.52*(1.-smoothstep(.05,.5,length(v-.5))));}`
 }),256)
 shadows.count=0
 shadows.frustumCulled=false
 const up=new T.Vector3(0,0,1),piece=new T.Object3D(),dir=new T.Vector3(),col=new T.Color()
 let count=0,origin,heading
 function point(x,y,z){
  const c=Math.cos(heading),s=Math.sin(heading)
  return new T.Vector3(origin.x+x*c-y*s,origin.y+x*s+y*c,origin.z+z)
 }
 function part(a,b,w,d,color){
  dir.subVectors(b,a)
  piece.position.lerpVectors(a,b,.5)
  piece.scale.set(w,d,dir.length())
  piece.quaternion.setFromUnitVectors(up,dir.normalize())
  piece.rotateZ(heading)
  piece.updateMatrix()
  people.setMatrixAt(count,piece.matrix)
  people.setColorAt(count++,col.set(color))
 }
 function person(t,site,x,y,facing,walking,tint,role,load=0){
  const {angle,r}=site
  origin={x:site.x+x*Math.cos(angle)-y*Math.sin(angle),y:site.y+x*Math.sin(angle)+y*Math.cos(angle),z:site.z??2.52}
  heading=angle+facing
  piece.position.set(origin.x+.28,origin.y-.24,origin.z+.034)
  piece.rotation.set(0,0,-.72)
  piece.scale.set(2.37,1.14,1)
  piece.updateMatrix()
  shadows.setMatrixAt(shadows.count++,piece.matrix)
  const skin=site.i%2?0xb5784d:0xd89d72,boot=0x39251e,pants=0x454044
  const swing=Math.sin(t),strike=Math.pow((1-Math.cos(t))*.5,1.68)
  const loom=r===4&&!walking
  const harvest=r===3&&!walking
  const lean=walking ? .055 : loom ? .08 : .11+.32*strike
  const hip=1.22+(walking ? .052*Math.cos(2*t) : -.092*strike)
  for(const side of [-1,1]){
   // Triangular foot travel holds the planted boot still through its stance.
   const step=walking?side*Math.asin(swing)*.284:side*.19
   const lift=walking?Math.max(0,side*Math.cos(t))*.24:0
   const foot=point(side*.18,step,.13+lift)
   const knee=point(side*.18,.14+step*.52+lift,.62+lift*.6)
   part(foot,point(side*.18,step+.31,.12+lift),.21,.22,boot)
   part(foot,knee,.19,.21,pants)
   part(knee,point(side*.17,0,hip),.24,.24,pants)
  }
  part(point(0,0,hip-.14),point(0,lean,hip+.79),.67,.45,tint)
  part(point(0,0,hip),point(0,lean*.18,hip+.11),.69,.49,boot)
  const z=hip+.8-lean*.26
  part(point(0,lean,z),point(0,lean,z+.52),.43,.43,skin)
  part(point(0,lean-.11,z+.21),point(0,lean-.1,z+.47),.48,.34,boot)
  part(point(0,lean+.19,z+.24),point(0,lean+.29,z+.235),.105,.095,skin)
  if(walking){
   const goods=[0xbe7147,0x995736,0x70685d,0xecc786,0xece2ce][r]
   part(point(0,-.29,hip+.12),point(0,-.35,hip+.62),.61,.44,0x8b633e)
   if(load>.01){
    for(let k=-1;k<=1;k++){
     const offset=.16*k
     part(point(offset,-.35,hip+.55),point(offset,-.4,hip+.58+load*(.41-.08*k*k)),.23,.23,goods)
    }
   }
   for(const side of [-1,1])part(point(side*.19,-.34,hip+.2),point(side*.19,.19,hip+.84),.068,.079,boot)
  }
  part(point(0,lean-.04,z+.41),point(0,lean-.04,z+.58),.66,.65,role?0xab7236:0x83522e)
  part(point(0,lean,z+.52),point(0,lean,z+.74),.46,.48,role?0xd1a359:0x674128)
  for(const side of [-1,1]){
   let hand=walking?point(side*.43,.11-side*swing*.37,hip+.03):point(side*.14,.61+strike*.39,z+.54-strike*1.04)
   if(loom)hand=point(side*.29+swing*.42,.82,z+.13+side*.29*Math.cos(t))
   if(harvest)hand=point(side*.15+.28*swing,.66,z-.53)
   const elbow=point(side*.49,walking ? .04-side*swing*.21 : .35,hip+(walking ? .32 : .69-strike*.3))
   part(point(side*.34,lean,z-.11),elbow,.22,.23,creamColor)
   part(elbow,hand,.16,.18,skin)
  }
  if(loom)part(point(swing*.46-.4,.91,z+.12),point(swing*.46+.4,.91,z+.12),.094,.12,0xd5ab62)
  else if(harvest){
   const end=point(.68*swing,1.54,.22)
   part(point(.28*swing,.66,z-.53),end,.077,.08,0x754421)
   part(point(.68*swing-.53,1.54,.22),point(.68*swing+.53,1.54,.22),.16,.13,0xaa7843)
  }else if(!walking){
   const head=point(0,.54+strike*1.16,z+1.36-strike*(r===1?1.56:2.18))
   part(point(0,.6+strike*.35,z+.32-strike*1.07),head,.09,.09,0x7e4c29)
   part(head.clone().add(point(-.36,0,0).sub(point(0,0,0))),head.clone().add(point(.36,0,0).sub(point(0,0,0))),.18,r===1?.38:.17,0x545359)
  }
 }
 const creamColor=0xf4dfb7
 return {people,homes,shadows,docks:[],routes:[],particles:atmosphere.mesh,reset(){yards.length=people.count=shadows.count=0},add(site,tint){yards.push({site,tint})},
  animate(t,camera){
   count=shadows.count=0
   atmosphere.begin()
   for(const {home,city,i} of homes){
    if(home.position.distanceTo(camera.position)>216||(home.userData.progress??1)<.94)continue
    const p=new T.Vector3(city?7.568:3.08,1.6,10.92).applyQuaternion(home.quaternion).add(home.position)
    atmosphere.smoke(p,t+i*2.73)
    const lamp=new T.Vector3(-1.48,city?-4.62:-4.02,2.67).applyQuaternion(home.quaternion).add(home.position)
    atmosphere.glow(lamp,t+i)
   }
   for(const {site,tint} of yards){
    const {x,y,r,i,wagon}=site
    const phase=t+i*2.36+r*.97+((site.tx*.035+site.ty*.041)%8+8)%8
    if(site.group.scale.z<.98)continue
    const q=phase%8/8
    const ease=T.MathUtils.smoothstep
    if(wagon){
     // Pause at both stops. Only the ore descends into the hopper at unloading.
     const track=ease(q,.08,.41)-ease(q,.56,.91)
     wagon.position.y=2.29-7.17*track
     wagon.rotation.x=.018*Math.sin(34*track)*Math.sin(Math.PI*track)
     site.cargo.position.z=-.98*(ease(q,.43,.52)-ease(q,.92,.99))
    }
    if(site.skip){
     const rise=.86+.84*Math.cos(phase*1.53)
     site.skip.position.z=rise
     site.cable.scale.z=1-rise/4.08
     site.cable.position.z=5.9*(1-site.cable.scale.z)
    }
    if(Math.hypot(camera.position.x-x,camera.position.y-y,camera.position.z)>185)continue
    if(r===2)for(const s of [-1,1]){
     const p=new T.Vector3(2.29*s,1.09,3.39).applyQuaternion(site.group.quaternion).add(site.group.position)
     atmosphere.glow(p,phase+s)
    }
    if(r<4)atmosphere.debris(site,phase)
    const outward=T.MathUtils.clamp((q-.04)/.38,0,1)
    const back=T.MathUtils.clamp((q-.54)/.38,0,1)
    const travel=outward-back
    const end=r===2?-5.16:-4.68
    const start=(site.city?11:8.6)-site.depth
    const facing=Math.PI*(ease(q,.42,.54)+ease(q,.92,1))
    const load=ease(q,.44,.52)-ease(q,.94,.99)
    const steps=Math.round((end-start)/1.78)
    person((outward+back)*steps*2*Math.PI,site,r===2?-1.94:0,start+(end-start)*travel,facing,true,tint,false,load)
    const [a,b,f]=[[-1,.21,0],[2,-3.59,0],[1.92,-1.45,-1.57],[1.33,-1.56,-1.57],[-1,-3.14,0]][r]
    person(phase*3.4,site,a,b,f,false,tint,true)
   }
   for(const {dock,i,home,side,tint,r} of this.docks){
    if((home.userData.progress??1)<.94||dock.position.distanceTo(camera.position)>170)continue
    // Walk the center of the sloped pier arm and turn short of the cargo stacks.
    const f=(t+i*.79)%16/16
    const u=T.MathUtils.clamp(f/.44,0,1),v=T.MathUtils.clamp((f-.5)/.44,0,1)
    const along=8.7+16.2*(u-v)
    const angle=side*Math.atan2(11,22)
    const local=new T.Vector3(side*22-along*Math.sin(angle),along*Math.cos(angle),2.9)
    local.applyQuaternion(dock.quaternion).add(dock.position)
    const turn=T.MathUtils.smoothstep(f,.44,.5)+T.MathUtils.smoothstep(f,.94,1)
    person((u+v)*18*Math.PI,{x:local.x,y:local.y,z:local.z,r,i,angle:dock.rotation.z+angle},
      0,0,Math.PI*turn,true,tint,false,1-T.MathUtils.smoothstep(f,.44,.49)+T.MathUtils.smoothstep(f,.95,1))
   }
   if(camera.position.z<185&&!this.building)for(const route of this.routes){
    const {curve,length,tint,offset}=route
    const trip=length/2.15,elapsed=(t+offset)%(2*trip+2)
    const forward=elapsed<trip+1
    const local=forward?elapsed:elapsed-trip-1
    const distance=Math.min(local/trip,1)
    const u=forward?distance:1-distance
    const p=curve.getPoint(u)
    if(Math.hypot(camera.position.x-p.x,camera.position.y-p.y,camera.position.z)>185)continue
    const tangent=curve.getTangent(u)
    const turn=T.MathUtils.smoothstep(local,trip,trip+1)
    const heading=Math.atan2(-tangent.x,tangent.y)+Math.PI*(turn+(forward?0:1))
    const site={x:p.x,y:p.y,z:2.796,angle:0,r:route.r,i:route.i}
    person(distance*Math.round(length/1.78)*2*Math.PI,site,0,0,heading,true,tint,false,1)
   }
   atmosphere.end()
   shadows.instanceMatrix.needsUpdate=true
   people.count=count
   if(count){
    people.instanceMatrix.needsUpdate=true
    people.instanceColor.needsUpdate=true
   }
  }}
}

// A single translucent point pass for chimney plumes, lantern halos and chips.
function villageAtmosphere(){
 const geometry=new T.BufferGeometry()
 const positions=new T.BufferAttribute(new Float32Array(2048*3),3)
 const particle=new T.BufferAttribute(new Float32Array(2048*3),3)
 geometry.setAttribute('position',positions)
 geometry.setAttribute('particle',particle)
 geometry.setDrawRange(0,0)
 const mesh=new T.Points(geometry,new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:`
   attribute vec3 particle;
   varying vec2 data;
   void main(){
    data=particle.yz;
    vec4 eye=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*eye;
    gl_PointSize=clamp(particle.x*1350./max(1.,-eye.z),1.,160.);
   }`,
  fragmentShader:`
   varying vec2 data;
   void main(){
    vec2 p=gl_PointCoord-.5;
    float d=length(p);
    if(d>.5)discard;
    vec3 tint=vec3(.83,.81,.77);
    float fade=1.-smoothstep(.04,.5,d);
    if(data.y>0.5){tint=vec3(1.,.57,.13);fade=pow(1.-2.*d,2.);}
    if(data.y>1.5){
     tint=data.y<2.5?vec3(.99,.74,.4):vec3(.72,.63,.55);
     fade=1.-smoothstep(.35,.5,d);
    }
    gl_FragColor=vec4(tint,data.x*fade);
   }`
 }))
 mesh.frustumCulled=false
 let index=0
 function emit(x,y,z,size,opacity,mode){
  if(index>=positions.count)return
  positions.setXYZ(index,x,y,z)
  particle.setXYZ(index++,size,opacity,mode)
 }
 return {mesh,begin(){index=0},end(){
  geometry.setDrawRange(0,index)
  positions.needsUpdate=particle.needsUpdate=true
 },smoke(p,t){
  for(let j=0;j<15;j++){
   const f=(t*.236+j/15)%1
   const drift=f*f*(4.5+1.6*Math.sin(t*.61-f))
   emit(p.x+drift+.46*f*Math.sin(9*f-t),p.y+.66*f*Math.sin(t*.81+6*f),p.z+7.6*f,
    .67+3.9*f,.264*(1-f)**1.65,0)
  }
 },glow(p,t){
  emit(p.x,p.y,p.z,2.55+.19*Math.sin(t*8),.47+.067*Math.cos(t*11),1)
 },debris(site,t){
  const f=(t*3.4/(2*Math.PI)+.52)%1
  if(f>.29)return
  const age=f/.29
  const [x,y,z]=[[-1,1.98,.82],[2,-1.96,1.1],[3.6,-1.45,.85],[2.75,-1.6,.14]][site.r]
  const p=new T.Vector3(x,y,z).applyQuaternion(site.group.quaternion).add(site.group.position)
  for(let j=0;j<7;j++){
   const angle=2.39*j+t-f*1.848
   const d=age*(.5+.23*j)
   emit(p.x+d*Math.cos(angle),p.y+d*Math.sin(angle),p.z+age*(1-age)*(2+j*.49)-age*.4,
    .082+.017*j,.93*(1-age),site.r%2?2:3)
  }
 }}
}
