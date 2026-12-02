import {clamp,heading} from './driving.js';

const destinations=[
  ['菠萝屋',34,-18],['泡芙驾校',50,-26],['音乐节',50,-3],['烧烤营地',16,17],
  ['潜艇码头',0,10],['西城珊瑚坡',-34,1],['蟹堡王',-49,-24],
  ['花塔街区',-25,-41],['海湾老街',11,-48],['小丸子摊',9,-14],
];
const ring=Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6),Math.sin(i*Math.PI/6)]);
const dirs=[...[-1,0,1].flatMap(x=>[-1,0,1].map(z=>[x,z])).filter(([x,z])=>x||z)];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
const stopSeconds=3.3, topSpeed=6.5, acceleration=1.9;
export const carSpacing=3.1;

export function buildRail(floor,overlaps){
  const clear=(p,r=1.45)=>{
    const ground=floor(p.x,p.z);
    for(const [dx,dz] of [[0,0],...ring]){
      const x=p.x+dx*r,z=p.z+dz*r,y=floor(x,z);
      if(Math.abs(y-ground)>.54||[.32,1.15,2.05].some(h=>overlaps({x,y:y+h,z})))return false;
    }
    return true;
  };
  const edge=(a,b)=>{
    const n=Math.max(1,Math.ceil(dist(a,b)/.38));
    for(let i=0;i<=n;i++)if(!clear(lerp(a,b,i/n)))return false;
    return true;
  };
  const grid=new Map(),key=(x,z)=>(x+78)*100+z+64;
  const cell=(x,z)=>{
    if(x< -77||x>75||z< -63||z>33)return null;
    const k=key(x,z);
    if(!grid.has(k)){
      const p={x,z,key:k};grid.set(k,clear(p,1.68)?p:null);
    }
    return grid.get(k);
  };
  const links=new Map();
  function neighbors({x,z,key:k}){
    if(links.has(k))return links.get(k);
    const adjacent=[];
    for(const [dx,dz] of dirs){
      const p=cell(x+dx,z+dz);
      if(!p||(dx&&dz&&(!cell(x+dx,z)||!cell(x,z+dz))))continue;
      // Grid endpoints have already passed the wider clearance test.
      if([.25,.5,.75].every(t=>clear({x:x+dx*t,z:z+dz*t})))adjacent.push(p);
    }
    links.set(k,adjacent);return adjacent;
  }
  function connect(a,b){
    if(edge(a,b))return [a,b];
    const open=[{p:a,g:0,f:dist(a,b),prev:null}], best=new Map([[a.key,0]]);
    while(open.length){
      let k=0;for(let i=1;i<open.length;i++)if(open[i].f<open[k].f)k=i;
      const node=open[k];open[k]=open[open.length-1];open.pop();
      if(node.g!==best.get(node.p.key))continue;
      if(node.p===b){
        const path=[];for(let next=node;next;next=next.prev)path.push(next.p);
        path.reverse();
        const reduced=[path[0]];
        for(let i=0;i<path.length-1;){
          let j=path.length-1;while(j>i+1&&!edge(path[i],path[j]))j--;
          reduced.push(path[j]);i=j;
        }
        return reduced;
      }
      for(const p of neighbors(node.p)){
        const g=node.g+dist(p,node.p);
        if(g>=(best.get(p.key)??Infinity))continue;
        best.set(p.key,g);open.push({p,g,f:g+dist(p,b),prev:node});
      }
    }
    throw Error('Disconnected rail route: '+a.x+','+a.z+' to '+b.x+','+b.z+' ('+best.size+' reachable cells)');
  }
  const [,startX,startZ]=destinations[0];
  const seed=cell(startX,startZ)??cell(startX+4,startZ+2)??cell(startX-4,startZ+2);
  if(!seed)throw Error('No clear railhead');
  // A clear station can still sit in an isolated pocket between buildings.
  const network=[seed],reachable=new Set([seed.key]);
  for(let i=0;i<network.length;i++)for(const p of neighbors(network[i])){
    if(!reachable.has(p.key)){reachable.add(p.key);network.push(p);}
  }
  const stops=destinations.map(([name,x,z])=>{
    const limit=9;
    let best=null;for(let i=-limit;i<=limit;i++)for(let j=-limit;j<=limit;j++){
      if(best&&Math.hypot(i,j)>=dist(best,{x,z}))continue;
      const p=cell(x+i,z+j);if(p&&reachable.has(p.key))best=p;
    }
    if(!best)throw Error('No platform near '+name);
    return {...best,name};
  });
  const points=[];
  for(let i=0;i<stops.length;i++){
    const a=stops[i], b=stops[(i+1)%stops.length];
    points.push(...connect(cell(a.x,a.z),cell(b.x,b.z)).slice(0,-1).map((p,j)=>({...p,station:j===0?i:null})));
  }
  const samples=[],stations=[];let length=0;
  function add(p,station=null){
    if(samples.length)length+=dist(p,samples[samples.length-1]);
    samples.push({...p,s:length});
    if(station!==null)stations[station]={...p,name:stops[station].name,s:length};
  }
  // Smooth each corner only if the rounded centerline still clears the terrain.
  for(let i=0;i<points.length;i++){
    const p=points[i],a=points[(i-1+points.length)%points.length], b=points[(i+1)%points.length];
    const rounded=r=>{
      const start=lerp(p,a,Math.min(.36,r/dist(p,a))),end=lerp(p,b,Math.min(.36,r/dist(p,b)));
      return Array.from({length:13},(_,j)=>{const t=j/12;return lerp(lerp(start,p,t),lerp(p,end,t),t);});
    };
    const curve=[4.2,2.4,1.2,.52].map(rounded).find(c=>c.every(q=>clear(q)));
    if(curve)curve.forEach((q,j)=>add(q,j===6?p.station:null));else add(p,p.station);
  }
  add(samples[0]);
  return {samples,stations,length};
}

const loop=(s,length)=>((s%length)+length)%length;
function at(route,s){
  s=loop(s,route.length);
  const p=route.samples;let a=0,b=p.length-1;
  while(b-a>1){const m=(a+b)>>1;if(p[m].s<=s)a=m;else b=m;}
  return lerp(p[a],p[b],(s-p[a].s)/(p[b].s-p[a].s));
}
export function railPose(route,s){
  const p=at(route,s),a=at(route,s-.32),b=at(route,s+.32);
  return {...p,yaw:heading(b.x-a.x,b.z-a.z)};
}
export function boardRail(route,player){
  const here=route.stations.reduce((a,b)=>dist(a,player)<=dist(b,player)?a:b);
  return {s:here.s,station:route.stations.indexOf(here),wait:1.6,speed:0,wheel:0};
}
export function stepRail(route,ride,dt){
  if(ride.wait>0){
    ride.wait=Math.max(0,ride.wait-dt);
    if(!ride.wait)ride.station=(ride.station+1)%route.stations.length;
    return;
  }
  const target=route.stations[ride.station].s, remaining=loop(target-ride.s,route.length);
  const limit=Math.min(topSpeed,Math.sqrt(2*acceleration*remaining));
  ride.speed+=clamp(limit-ride.speed,-acceleration*dt,acceleration*dt);
  const advance=ride.speed*dt;
  ride.wheel+=Math.min(advance,remaining)/.32;
  if(advance>=remaining-.002){ride.s=target;ride.speed=0;ride.wait=stopSeconds;}
  else ride.s=loop(ride.s+advance,route.length);
}
