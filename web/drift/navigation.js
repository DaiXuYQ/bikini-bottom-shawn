import {heading,landmarks,wrap} from './driving.js';
import {venues} from './district.js';

export const destinations=[...landmarks.filter(point=>!venues.some(venue=>venue.id===point.id)),...venues];
const directions=['前方','右前方','右侧','右后方','后方','左后方','左侧','左前方'];

export function waypointReading(position,target,yaw,targetY){
  const dx=target.x-position.x,dz=target.z-position.z;
  const horizontal=Math.hypot(dx,dz),dy=Number.isFinite(position.y)&&Number.isFinite(targetY)?targetY-position.y:0;
  const angle=wrap(heading(dx,dz)-yaw);
  const direction=horizontal<=6&&Math.abs(dy)>4?(dy<0?'下方':'上方'):directions[(Math.round(angle/(Math.PI/4))+8)%8];
  return {direction,distance:Math.round(Math.hypot(horizontal,dy)),arrived:horizontal<=6&&Math.abs(dy)<=4};
}
