import assert from 'node:assert/strict';
import {roles,makeSub,stepSub,residents} from '../web/drift/district.js';
import {createWallet} from '../web/drift/economy.js';
import {spots,clearPath,patrol,visible,makeService,serviceInteract,makeGrill,grillTick,grillClick,createChart,rhythmHit} from '../web/drift/activity-rules.js';
const storage=new Map(), kv={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
for(const [i,id] of Object.keys(roles).entries())createWallet(kv,id).earn(10+i,roles[id].job);
for(const [i,id] of Object.keys(roles).entries())assert.equal(createWallet(kv,id).read().balance,10+i);
const dt=1/60, sub=makeSub(150,10,0,Math.PI/2);
const terrain=()=>0, move=(_,goal)=>goal;
for(let i=0;i<520;i++)stepSub(sub,{forward:1,turn:0,vertical:1,boost:true},dt,i*dt,100,terrain,move);
assert.ok(sub.x>260,'sub leaves the town boundary');assert.ok(sub.y>90&&sub.y<100,'sub stays below the waterline');
for(let i=0;i<900;i++)stepSub(sub,{forward:0,turn:0,vertical:-1},dt,i*dt,100,terrain,move);
assert.ok(sub.y>=.98&&sub.y<2,'sub cannot clip into the seabed');
const a=residents(10,'c03');assert.equal(a.length,4);assert.ok(!a.some(n=>n.id==='c03'));assert.notDeepEqual(a,residents(12,'c03'));
const service=makeService();assert.equal(serviceInteract(service,{x:90,z:0}),'还没到指定位置。');
for(const ordered of service.orders){serviceInteract(service,spots.pass);serviceInteract(service,spots[ordered]);serviceInteract(service,spots.sink);}
assert.equal(service.done,true);
const observer={x:-2.35,z:-.9,fx:1,fz:0};
assert.equal(clearPath(observer,{x:1.2,z:-.9}),false);
assert.equal(visible(observer,{x:1.2,z:-.9}),false);
assert.equal(visible(observer,{x:-2.20,z:-.9}),true);
assert.notDeepEqual(patrol('spy',1),patrol('spy',4));
for(const count of [4,6]){
  const wells=makeGrill(count);
  for(let i=0;i<count;i++)grillClick(wells,i,count===4?'camp':'takoyaki');
  grillTick(wells,2);
  for(let i=0;i<count;i++)grillClick(wells,i,count===4?'camp':'takoyaki');
  grillTick(wells,2);
  for(let i=0;i<count;i++)grillClick(wells,i,count===4?'camp':'takoyaki');
  assert.equal(wells.filter(w=>w.stage==='done').length,count);
}
const track=createChart();assert.equal(rhythmHit(track,track[0].lane,1.1),'');
assert.equal(rhythmHit(track,track[0].lane,track[0].t+.03),'PERFECT');
assert.equal(rhythmHit(track,track[1].lane,track[1].t+.17),'GOOD');
console.log('District checks passed: independent wallets, open-sea navigation, NPCs, work and rhythm.');
