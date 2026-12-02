import assert from 'node:assert/strict';
import {destinations,waypointReading} from '../web/drift/navigation.js';

assert.equal(destinations.length,8);
assert.equal(new Set(destinations.map(point=>point.id)).size,destinations.length);
assert.equal(destinations.find(point=>point.id==='restaurant').x,-46.5);

const position={x:0,z:0};
const north={x:0,z:-20};
assert.deepEqual(waypointReading(position,north,0),{direction:'前方',distance:20,arrived:false});
assert.equal(waypointReading(position,north,Math.PI/2).direction,'左侧');
assert.equal(waypointReading(position,north,-Math.PI/2).direction,'右侧');
assert.equal(waypointReading(position,north,7*Math.PI/4).direction,'右前方');
assert.equal(waypointReading(position,{x:0,z:-6},0).arrived,true);
assert.equal(waypointReading(position,{x:0,z:-6.1},0).arrived,false);
assert.deepEqual(waypointReading({x:0,y:13,z:0},{x:0,z:-5},0,1),{direction:'下方',distance:13,arrived:false});
assert.equal(waypointReading({x:0,y:5,z:0},{x:0,z:-5},0,1).arrived,true);
console.log('Navigation: unique landmarks, camera-relative direction, distance and underwater arrival verified.');
