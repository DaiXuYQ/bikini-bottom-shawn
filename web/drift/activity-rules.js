import {clamp} from './driving.js';
export const spots={pass:{x:-4,z:-3.6},table1:{x:-4.3,z:2.1},table2:{x:.3,z:2.6},table3:{x:4.3,z:2.15},sink:{x:4.4,z:-2.55},safe:{x:4.8,z:-3.92},exit:{x:-5.7,z:3.9},cook:{x:-2.25,z:-3.55},serve:{x:1.0,z:-3.55}};
export const covers=[{x:-.6,z:-.9,w:2.9,d:1.35},{x:3,z:.35,w:1.9,d:1.40},{x:-3.3,z:-.15,w:1.20,d:1.65}];
export const tables=['table1','table2','table3'];
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function clearPath(a,b,clearance=0){
  return covers.every(r=>{
    let min=0,max=1;
    for(const [key,size] of [['x','w'],['z','d']]){
      const h=r[size]/2+clearance, d=b[key]-a[key];
      if(Math.abs(d)<1e-7){if(a[key]<r[key]-h||a[key]>r[key]+h)return true;}
      else{const i=(r[key]-h-a[key])/d,j=(r[key]+h-a[key])/d;min=Math.max(min,Math.min(i,j));max=Math.min(max,Math.max(i,j));if(min>max)return true;}
    }
    return false;
  });
}
const routes={
  guard:[[-4,-2.4],[3.2,-2.9],[5.2,-1.2],[5.3,3.2],[-1,3.6],[-4.8,2],[-5,-1.7]],
  spy:[[4.1,-3.8],[5,-2.5],[4.7,1.3],[3.15,1.75],[1.2,1.65],[1.25,-2.35]],
  waiter:[[-4,-2.8],[-4.7,1.6],[-2.4,2.2],[.1,2.5],[4.3,2.2],[5,-1.7],[3,-2.7]],
  chef:[[-2.3,-3.55],[-2.95,-3.55],[-3,-2.85],[-2.2,-2.75]],
};
export function patrol(kind,time){
  const a=routes[kind], speeds={guard:.32,spy:.34,waiter:.42,chef:.35},f=time*speeds[kind],i=Math.floor(f)%a.length;
  const [x,z]=a[i],[nx,nz]=a[(i+1)%a.length],u=clamp((f%1-.16)/.84,0,1);
  const dx=nx-x,dz=nz-z, l=Math.hypot(dx,dz)||1;
  return {x:x+dx*u,z:z+dz*u,fx:dx/l,fz:dz/l,moving:u>0};
}
export function visible(guard,target){
  const d=distance(guard,target);if(d<.001)return true;if(d>4.35)return false;
  const dot=((target.x-guard.x)*guard.fx+(target.z-guard.z)*guard.fz)/d;
  return (d<.70||dot>.67)&&clearPath(guard,target);
}
export function makeService(){return {orders:['table2','table1','table3'],index:0,stage:'pickup',done:false};}
export function serviceInteract(s,p){
  if(s.done)return '';
  const item=s.stage==='pickup'?'pass':s.stage==='deliver'?s.orders[s.index]:'sink';
  if(distance(spots[item],p)>1.30)return '还没到指定位置。';
  if(s.stage==='pickup'){s.stage='deliver';return '取餐成功，端稳托盘。';}
  if(s.stage==='deliver'){s.stage='cleanup';return '客人收到餐了，回收空盘到洗碗台。';}
  if(++s.index>=s.orders.length){s.done=true;return '三桌全部服务完毕。';}
  s.stage='pickup';return '已回收，去取下一份。';
}
export function makeGrill(n=6){return Array.from({length:n},()=>({stage:'empty',a:0,b:0,elapsed:0}));}
export function grillTick(w,dt){for(const c of w)if(c.stage==='raw'||c.stage==='turned'){c.elapsed+=dt;const k=c.stage==='raw'?'a':'b';c[k]+=dt;if(c[k]>13)c.stage='burnt';}}
export function grillClick(w,i,recipe){const c=w[i];if(!c)return '';
  if(c.stage==='empty'){c.stage='raw';return recipe==='camp'?'生烤串放上烤架。':'已倒入面糊和章鱼。';}
  if(c.stage==='raw'&&c.a>=1.7){c.stage='turned';return '翻面了。';}
  if(c.stage==='turned'&&c.b>=1.7){c.stage='done';return recipe==='camp'?'烤串熟了，可以一起吃。':'装入纸盒。';}
  if(c.stage==='burnt'){Object.assign(c,{stage:'empty',a:0,b:0,elapsed:0});return '焦掉的这份已清掉。';}
  return c.stage==='done'?'这份已经做好了。':'火候未到。';
}
export const beatInterval=60/108;
const pattern=[0,2,1,3,0,1,2,3,2,0,3,1,0,2,3,1,0,3,2,1,3,0,1,2,0,1,3,2,1,0,2,3];
export const createChart=()=>pattern.map((lane,i)=>({lane,t:2+i*beatInterval,status:''}));
export function rhythmHit(chart,lane,t){
  const n=chart.filter(q=>q.lane===lane&&!q.status&&Math.abs(q.t-t)<=.22).sort((a,b)=>Math.abs(a.t-t)-Math.abs(b.t-t))[0];
  if(!n)return '';
  n.status=Math.abs(n.t-t)<.09?'PERFECT':'GOOD';return n.status;
}
