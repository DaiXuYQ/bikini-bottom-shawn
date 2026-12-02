import {circuit,gates} from './driving.js';
import {venues} from './district.js';
import {railPose,carSpacing} from './rail.js';
export function createRenderer(gl,{createProgram,createGeometry,depthScale,depthOffset},floor) {
  const pass=createProgram(gl,'#version 300 es\n'+[
    'precision highp float;',
    'layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c;',
    'uniform vec3 u_eye,u_right,u_up,u_forward,u_origin; uniform vec2 u_lens; uniform mat3 u_rot; uniform float u_scale;',
    'out vec3 N,C;out float Z;',
    'void main(){vec3 q=u_origin+u_rot*p*u_scale-u_eye; Z=dot(q,u_forward); N=u_rot*n; C=c;',
    'gl_Position=vec4(dot(q,u_right)*u_lens.x,dot(q,u_up)*u_lens.y,Z*'+depthScale+'-'+depthOffset+',Z);}'
  ].join('\n'),'#version 300 es\n'+[
    'precision highp float;in vec3 N,C;in float Z;uniform float u_glow,u_time,u_paint;out vec4 color;',
    'void main(){float sun=.61+.39*max(0.,dot(normalize(N),normalize(vec3(-.4,.8,-.55))));',
    'vec3 finish=mix(C,vec3(.08,.36,.86),u_paint*smoothstep(.28,.81,C.r-C.g));color=vec4(mix(finish*mix(sun*(1.+.025*sin(gl_FragCoord.x*.19+gl_FragCoord.y*.23+2.*u_time)),1.18,u_glow),vec3(.09,.43,.52),1.-exp(-max(0.,Z)*.018)),1.);}'
  ].join('\n'));
  const cream=[.98,.94,.76], coral=[1,.23,.16], teal=[.12,.85,.80], ink=[.06,.13,.17], metal=[.55,.68,.69], lime=[.91,1,.25];
  const geom=fn=>{const d=[];fn(d);return createGeometry(gl,new Float32Array(d),[3,3,3]);};
  function tri(d,a,b,c,col){
    const x=b.map((v,i)=>v-a[i]),y=c.map((v,i)=>v-a[i]);
    const n=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]],l=Math.hypot(...n)||1;
    for(const p of [a,b,c])d.push(...p,...n.map(v=>v/l),...col);
  }
  const quad=(d,a,b,c,e,col)=>{tri(d,a,b,c,col);tri(d,a,c,e,col);};
  function box(d,x,y,z,w,h,l,col){
    const a=[x-w,y-h,z-l],b=[x+w,y-h,z-l],c=[x+w,y-h,z+l],e=[x-w,y-h,z+l];
    const A=[x-w,y+h,z-l],B=[x+w,y+h,z-l],C=[x+w,y+h,z+l],E=[x-w,y+h,z+l];
    quad(d,A,E,C,B,col);quad(d,a,b,c,e,col);quad(d,b,a,A,B,col);quad(d,e,c,C,E,col);quad(d,a,e,E,A,col);quad(d,c,b,B,C,col);
  }
  function tube(d,r,w,col,x=0,y=0,z=0){
    for(let i=0;i<18;i++){
      const point=(j,h)=>[x+h,y+r*Math.cos(j*Math.PI/9),z+r*Math.sin(j*Math.PI/9)];
      const a=point(i,-w),b=point(i+1,-w),c=point(i+1,w),e=point(i,w);
      quad(d,a,b,c,e,col);tri(d,[x-w,y,z],b,a,col);tri(d,[x+w,y,z],e,c,col);
    }
  }
  const hull=geom(d=>{
    const P=[[0,-1.58],[.41,-1.22],[.63,-.69],[.65,.70],[.54,1.22],[-.54,1.22],[-.65,.70],[-.63,-.69],[-.41,-1.22]];
    const at=(i,y,k)=>[P[i][0]*k,y+(i===0?.15:0),P[i][1]*k];
    for(let i=0;i<P.length;i++) {
      const j=(i+1)%P.length;
      for(const [a,b,k,l,col] of [[.24,.48,.77,.98,teal],[.48,.66,.98,1,coral],[.66,.77,1,1,cream]])
        quad(d,at(j,a,k),at(i,a,k),at(i,b,l),at(j,b,l),col);
      tri(d,[0,.77,0],at(j,.77,1),at(i,.77,1),cream);
    }
    box(d,0,.83,.21,.49,.07,.56,ink);box(d,0,1.00,.74,.43,.22,.10,coral);
    box(d,0,.87,-.59,.52,.09,.18,teal);box(d,0,1.025,-.63,.23,.04,.11,ink);
    for(const x of [-.46,.46]){
      box(d,x,1.03,-.72,.024,.19,.025,metal);
      box(d,x,.61,1.244,.103,.077,.033,coral);
      box(d,x*.79,.69,-1.07,.105,.071,.047,cream);
    }
    box(d,0,1.22,-.72,.48,.024,.028,metal);box(d,0,.54,1.27,.54,.048,.058,metal);box(d,0,.51,1.34,.18,.072,.014,lime);
  });
  const tire=geom(d=>{
    tube(d,.31,.12,ink);
    for(const x of [-.137,.137]){tube(d,.196,.023,metal,x);tube(d,.084,.025,coral,x*1.15);}
    for(let i=0;i<6;i++)for(const x of [-.161,.161])box(d,x,Math.sin(i*Math.PI/3)*.13,Math.cos(i*Math.PI/3)*.13,.009,.022,.022,teal);
  });
  const orb=geom(d=>tube(d,.7,.12,[.49,.93,.95]));
  const boostOrb=geom(d=>tube(d,.7,.12,[.16,.69,1.]));
  const gateModels=gates.map(g=>geom(d=>{
    for(const side of [-1,1]){
      const x=g.x+g.dz*g.width*side,z=g.z-g.dx*g.width*side,y=floor(x,z);
      box(d,x,y+.09,z,.26,.09,.26,ink);box(d,x,y+.91,z,.077,.88,.077,teal);
      for(let i=0;i<3;i++)box(d,x,y+.34+i*.32,z,.104,.068,.104,cream);
      box(d,x,y+1.81,z,.19,.12,.19,lime);
    }
    for(let i=-6;i<=6;i++){
      const x=g.x+g.dz*i*.39,z=g.z-g.dx*i*.39; box(d,x,floor(x,z)+.035,z,.12,.02,.12,lime);
    }
  }));
  const paint=geom(d=>{
    for(let i=1;i<circuit.length;i++){
      const [a,b]=[circuit[i-1],circuit[i]],L=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const x=(b[0]-a[0])/L,z=(b[1]-a[1])/L;
      for(let p=1;p<L-.7;p+=1.8)for(const side of [-1,1]){
        const v=a[0]+x*p+z*1.98*side,w=a[1]+z*p-x*1.98*side;
        const pt=(s,t)=>[v+x*s+z*t,floor(v+x*s+z*t,w+z*s-x*t)+.027,w+z*s-x*t];
        quad(d,pt(-.30,-.08),pt(.30,-.08),pt(.30,.08),pt(-.30,.08),p%3.6<1.5?lime:cream);
      }
    }
  });
  const yellow=[1,.68,.16], bronze=[.64,.41,.14],glass=[.08,.55,.68], white=[.83,.97,1.];
  function egg(d,x,y,z,rx,ry,rz,color){
    for(let i=0;i<12;i++)for(let j=0;j<26;j++){
      const at=(v,u)=>{const a=(v/12-.5)*Math.PI,b=u/26*6.283185;
        return [x+rx*Math.cos(a)*Math.cos(b),y+ry*Math.sin(a),z+rz*Math.cos(a)*Math.sin(b)];};
      quad(d,at(i,j+1),at(i,j),at(i+1,j),at(i+1,j+1),color);
    }
  }
  const cherry=[.86,.16,.15], brass=[.94,.65,.23], deepTeal=[.06,.48,.47];
  const locomotive=geom(d=>{
    box(d,0,.51,.01,.75,.18,1.45,cherry);
    egg(d,0,1,-.42,.53,.53,1.11,deepTeal);
    egg(d,0,1,-1.36,.36,.36,.18,brass);
    box(d,0,1.12,.78,.70,.56,.48,cherry);
    box(d,0,1.81,.78,.81,.10,.59,ink);
    box(d,0,1.42,-.84,.15,.37,.15,ink);box(d,0,1.8,-.84,.23,.09,.23,brass);
    for(const x of [-.71,.71]){
      box(d,x,1.35,.79,.023,.21,.28,glass);
      box(d,x,.70,-.02,.023,.045,1.20,brass);
    }
    box(d,0,.39,1.48,.20,.09,.19,metal);
    box(d,0,.44,-1.48,.71,.12,.14,brass);
  });
  const lens=geom(d=>egg(d,0,1.16,-1.55,.13,.13,.063,white));
  const carriage=geom(d=>{
    box(d,0,.57,0,.73,.15,1.38,deepTeal);
    box(d,0,1.03,1.29,.72,.31,.095,deepTeal);box(d,0,1.03,-1.29,.72,.31,.095,deepTeal);
    for(const x of [-.70,.70]){
      box(d,x,.90,0,.075,.18,1.36,deepTeal);
      box(d,x,1.10,0,.075,.046,1.34,brass);
      for(const z of [-1.05,.99])box(d,x,1.18,z,.035,.11,.035,brass);
    }
    box(d,0,.83,.68,.56,.12,.16,cream);box(d,0,1.03,.83,.56,.31,.055,cream);
    box(d,0,.39,1.48,.20,.09,.19,metal);box(d,0,.39,-1.48,.20,.09,.19,metal);
  });
  let rails, baked;
  function bakeRails(route){return geom(d=>{
    const cross=(pose,x,z,h)=>{
      const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw),px=pose.x+x*c-z*s,pz=pose.z+x*s+z*c;
      return [px,floor(px,pz)+h,pz];
    };
    let prev=railPose(route,0);
    const n=Math.ceil(route.length/.39);
    for(let i=1;i<=n;i++){
      const pose=railPose(route,i*route.length/n);
      for(const side of [-.63,.63])quad(d,cross(prev,side-.034,0,.105),cross(prev,side+.034,0,.105),cross(pose,side+.034,0,.105),cross(pose,side-.034,0,.105),metal);
      if(i%2===0)quad(d,cross(pose,-.83,-.095,.07),cross(pose,-.83,.095,.07),cross(pose,.83,.095,.07),cross(pose,.83,-.095,.07),bronze);
      prev=pose;
    }
  });}
  const subHull=geom(d=>{
    egg(d,0,0,0,.96,.89,2.52,yellow);egg(d,0,.11,-1.91,.72,.60,.84,bronze);
    egg(d,0,.12,-2.27,.56,.42,.54,glass);
    egg(d,0,.66,.38,.50,.68,.73,yellow);box(d,0,1.31,.39,.24,.059,.32,bronze);
    box(d,-.05,1.70,.54,.05,.36,.05,metal);box(d,-.05,2.05,.44,.05,.05,.15,metal);
    for(const s of [-1,1]){
      egg(d,s*.76,.09,.40,.22,.28,.33,bronze);egg(d,s*.92,.09,.40,.076,.208,.25,glass);
      egg(d,s*.47,-.18,-2.17,.18,.18,.18,white);
      box(d,s*.91,-.15,1.30,.48,.10,.31,bronze);
    }
    box(d,0,.42,1.93,.065,.49,.31,bronze);
    egg(d,0,-.02,2.3,.4,.4,.33,metal);
  });
  const prop=geom(d=>{
    box(d,0,0,0,.49,.063,.051,bronze);box(d,0,0,0,.061,.49,.051,bronze);
    egg(d,0,0,.052,.115,.115,.13,metal);
  });
  const docks=geom(d=>{
    for(const v of venues){
      const y=floor(v.x,v.z),c=v.id==='festival'?[.76,.50,1.]:v.id==='sub'?teal:yellow;
      box(d,v.x,y+.13,v.z,.24,.13,.24,ink);box(d,v.x,y+.77,v.z,.052,.65,.052,metal);
      if(v.id==='camp'){
        for(const side of [-1,1]){
          const x=v.x+side*2.1,z=v.z-2.7,base=floor(x,z),col=side<0?[.76,.34,.18]:[.23,.57,.64];
          const a=[x-1.12,base,z-.86],b=[x+1.12,base,z-.86],c=[x+1.12,base,z+.86],e=[x-1.12,base,z+.86];
          const p=[x,base+1.40,z-.82],q=[x,base+1.40,z+.84];
          quad(d,a,p,q,e,col);quad(d,q,p,b,c,col);tri(d,e,q,c,ink);tri(d,b,p,a,col);
        }
        box(d,v.x+1.1,y+.18,v.z-1.12,.48,.18,.28,bronze);
      } else if(v.id==='festival'){
        const z=v.z-3, by=floor(v.x,z);
        box(d,v.x,by+.33,z,2.55,.33,1.14,[.35,.25,.57]);
        for(const i of [-1,1]){box(d,v.x+i*2.42,by+1.65,z-.89,.10,1.65,.10,metal);box(d,v.x+i*2.04,by+.94,z+.60,.24,.39,.24,ink);}
        box(d,v.x,by+3.11,z-.89,2.48,.10,.10,[.68,.35,1.]);
      } else if(v.id==='takoyaki'){
        const x=v.x-1.15,z=v.z-1.3,by=floor(x,z);
        box(d,x,by+.42,z,1.0,.42,.40,bronze);box(d,x,by+.91,z,1.09,.07,.49,metal);
        for(const i of [-1,1])box(d,x+.87*i,by+1.5,z-.28,.04,.62,.04,bronze);
        for(let i=-3;i<=3;i++)box(d,x+.29*i,by+2.12,z,.14,.063,.52,i%2?[.92,.30,.18]:cream);
      } else if(v.id==='sub'){
        const z=v.z-1,by=floor(v.x,z);
        box(d,v.x,by+.18,z,1.42,.17,.90,bronze);for(const i of [-1,1])box(d,v.x+i*1.14,by+.56,z-.60,.07,.39,.07,metal);
      }
      const a=[v.x,y+1.65,v.z],b=[v.x+.26,y+1.40,v.z],e=[v.x,y+1.15,v.z],f=[v.x-.26,y+1.40,v.z];quad(d,a,b,e,f,c);quad(d,f,e,b,a,c);
    }
  });
  const u=pass.uniforms;
  function draw(model,x,y,z,yaw=0,bank=0,spin=0,scale=1,glow=0,painted=0){
    const c=Math.cos(yaw),s=Math.sin(yaw),b=Math.cos(bank),l=Math.sin(bank),r=Math.cos(spin),t=Math.sin(spin);
    gl.uniformMatrix3fv(u.u_rot,false,[c*b,l,s*b,-c*l*r-s*t,b*r,-s*l*r+c*t,c*l*t-s*r,-b*t,s*l*t+c*r]);
    gl.uniform3f(u.u_origin,x,y,z);gl.uniform1f(u.u_scale,scale);gl.uniform1f(u.u_glow,glow);gl.uniform1f(u.u_paint,painted);
    gl.bindVertexArray(model.vao);gl.drawArrays(gl.TRIANGLES,0,model.count);
  }
  return (useCamera,camera,time,fx,fy,{boat,run,particles,sub,rail,railPosition})=>{
    useCamera(pass,camera,time,fx,fy);
    const y=floor(boat.x,boat.z),c=Math.cos(boat.yaw),s=Math.sin(boat.yaw);
    draw(paint,0,0,0);draw(docks,0,0,0,0,0,0,1,.18);
    if(rail&&railPosition){
      if(baked!==rail){rails=bakeRails(rail);baked=rail;}
      draw(rails,0,0,0);
      for(let i=0;i<3;i++){
        const {x,z,yaw}=railPose(rail,railPosition.s-i*carSpacing),y=floor(x,z),c=Math.cos(yaw),s=Math.sin(yaw);
        draw(i===0?locomotive:carriage,x,y,z,yaw);
        if(i===0)draw(lens,x,y,z,yaw,0,0,1,.9);
        for(const a of [-.63,.63])for(const b of [-.86,.86]){
          const gx=x+a*c-b*s,gz=z+a*s+b*c;
          draw(tire,gx,floor(gx,gz)+.40,gz,yaw,0,-railPosition.wheel);
        }
      }
    }
    if(sub){
      draw(subHull,sub.x,sub.y,sub.z,sub.yaw,sub.bank,sub.pitch);
      const z=2.60, x=sub.x-Math.sin(sub.yaw)*z;
      draw(prop,x,sub.y+.035,sub.z+Math.cos(sub.yaw)*z,sub.yaw,sub.spin);
    }
    draw(hull,boat.x,y,boat.z,boat.yaw,boat.bank,0,1,0,boat.paint?1:0);
    for(const a of [-1,1])for(const b of [-1,1]){
      const z=b*.9,x=a*.65,gx=boat.x+c*x-s*z,gz=boat.z+s*x+c*z;
      draw(tire,gx,Math.max(floor(gx,gz)+.305,y+.30),gz,boat.yaw+(b<0?boat.steer*.32:0),0,boat.spin);
    }
    if(run&&!run.done)draw(gateModels[run.index],0,0,0,0,0,0,1,.76);
    for(const p of particles)draw(p.boost?boostOrb:orb,p.x,p.y,p.z,p.age*3,p.age*2,0,p.size*Math.max(.12,1-p.age/p.life),p.boost?.77:.38);
  };
}
