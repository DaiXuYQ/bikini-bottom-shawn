import assert from 'node:assert/strict';
import {circuit,gates,heading,startBoat,stepBoat,createRun,updateRun,demoInput} from '../web/drift/driving.js';
const dt=1/120;
const canMove=()=>true;
const forward={throttle:1,turn:0,handbrake:false};
const road=startBoat(),sand=startBoat();
for(let t=0;t<480;t++){
  stepBoat(road,forward,dt,true,canMove);
  stepBoat(sand,forward,dt,false,canMove);
}
assert.ok(road.speed>sand.speed+2,'sand reduces top speed');
const initial={...road};
let drifted=false;
for(let t=0;t<84;t++){
  const result=stepBoat(road,{...forward,turn:1,handbrake:true},dt,true,canMove);
  drifted||=result.sliding;
}
assert.ok(drifted,'handbrake and steering produce measurable slip');
const impact=stepBoat(initial,forward,dt,true,()=>false);
assert.equal(impact.hit,true);
assert.ok(initial.speed<3,'impact reduces momentum');

const [[x,z],[nx,nz]]=circuit;
const boat=Object.assign(startBoat(),{x,z,yaw:heading(nx-x,nz-z)});
const run=createRun();
for(let t=0;t<65/dt&&!run.done;t++){
  const old={x:boat.x,z:boat.z};
  const result=stepBoat(boat,demoInput(boat,gates[run.index]),dt,true,canMove);
  updateRun(run,boat,old,result,dt);
}
assert.equal(run.index,gates.length,'demonstration passes all gates in order');
assert.ok(run.score>250&&run.peak>.5,'a completed drift run scores points');
const frozen={...run};
updateRun(run,boat,{x:29,z:-14},{hit:true,sliding:true},1);
assert.deepEqual(run,frozen,'results cannot change after finish');
const idle=createRun();
for(let t=0;t<66;t++)updateRun(idle,boat,boat,{hit:false,sliding:false},1);
assert.ok(idle.done&&idle.index===0,'time limit does not award gates');
console.log('Drift regression checks passed; demo:',run.index,'gates,',Math.round(run.score),'points.');
