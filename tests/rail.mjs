import assert from 'node:assert/strict';
import {buildRail, boardRail, stepRail, railPose, carSpacing} from '../web/drift/rail.js';

const wall=({x,z})=>x>=23&&x<=25&&z>-21&&z<20;
const route=buildRail(()=>0,wall);
assert.equal(route.stations.length,10);
assert.ok(route.length>200);
const start=railPose(route,0),end=railPose(route,route.length);
assert.ok(Math.hypot(start.x-end.x,start.z-end.z,start.yaw-end.yaw)<1e-9);
for(let s=0;s<route.length;s+=.13){
  const p=railPose(route,s),c=Math.cos(p.yaw),n=Math.sin(p.yaw);
  assert.ok(Number.isFinite(p.yaw));
  for(const side of [-1,0,1])assert.ok(!wall({x:p.x+c*side,z:p.z+n*side}),'train clears the wall');
}

const ride=boardRail(route,{x:34,z:-18});
assert.equal(ride.station,0);
const parked=ride.s;
stepRail(route,ride,.5);
assert.equal(ride.s,parked);
const stops=[];
for(let i=0;i<18000&&stops.length<11;i++){
  const waiting=ride.wait;
  stepRail(route,ride,1/60);
  assert.ok(ride.speed>=0&&ride.speed<=6.501);
  if(!waiting&&ride.wait){
    assert.equal(ride.speed,0);
    assert.equal(ride.s,route.stations[ride.station].s);
    stops.push(ride.station);
  }
}
assert.deepEqual(stops,[1,2,3,4,5,6,7,8,9,0,1]);
assert.notDeepEqual(railPose(route,ride.s),railPose(route,ride.s-carSpacing));
console.log('Rail: obstacle clearance, boarding, all ten station stops, and loop verified.');
