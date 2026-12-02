// The same height sampler drives the ray-traced waterline and swimmer buoyancy.
const waves=[[.13,.24,.43,.94],[.08,-.53,.34,1.07],[.038,.49,.91,1.32],[.024,.94,-1.17,-1.57],[.014,.61,2.63,1.98]];
export function swell(x,z,t){return waves.reduce((v,[a,k,l,w])=>v+a*Math.sin(x*k+z*l-t*w),0);}
export const surfaceShader=String.raw`
uniform float u_surfaceY;
float oceanHeight(vec2 p){
  return 0.13*sin(dot(p,vec2(.24,.43))-u_time*.94)+.08*sin(dot(p,vec2(-.53,.34))-u_time*1.07)
    +.038*sin(dot(p,vec2(.49,.91))-u_time*1.32)+.024*sin(dot(p,vec2(.94,-1.17))+u_time*1.57)
    +.014*sin(dot(p,vec2(.61,2.63))-u_time*1.98);
}
float skyNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec4 v=fract(sin(vec4(dot(i,vec2(127.1,311.7)))+vec4(0.,127.1,311.7,438.8))*43758.5453);
  return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
}
const vec3 solarDirection=vec3(-.44,.39,-.808);
vec3 airSky(vec3 d){
  float h=max(d.y,0.); vec3 sky=mix(vec3(.76,.89,.89),vec3(.19,.48,.73),pow(smoothstep(0.,.9,h),.47));
  vec2 q=d.xz/(.16+h)*2.4+vec2(u_time*.013,0.);
  float n=skyNoise(q)*.58+skyNoise(2.23*q)*.27+skyNoise(4.7*q)*.11+skyNoise(9.2*q)*.04;
  float cloud=smoothstep(.49,.80,n)*smoothstep(.01,.22,h);
  sky=mix(sky,mix(vec3(.74,.80,.84),vec3(.99,.96,.88),smoothstep(.53,.84,n)),cloud);
  float sun=max(0.,dot(d,solarDirection));
  return sky+vec3(1.,.71,.39)*(.22*pow(sun,18.)+.82*smoothstep(.9988,.9997,sun));
}
vec3 airView(vec3 ray){
  if(ray.y>-.003) return airSky(ray);
  float delta=max(.04,u_eye.y-u_surfaceY-oceanHeight(u_eye.xz));
  float t=delta/max(.004,-ray.y);
  for(int i=0;i<3;i++){
    vec2 p=u_eye.xz+t*ray.xz;
    float estimate=(u_eye.y-u_surfaceY-oceanHeight(p))/max(.007,-ray.y);
    t=mix(t,clamp(estimate,.08,220.),.63);
  }
  vec2 p=u_eye.xz+t*ray.xz;
  float h=oceanHeight(p),hx=oceanHeight(p+vec2(.055,0.)),hz=oceanHeight(p+vec2(0.,.055));
  vec2 detail=vec2(sin(dot(p,vec2(4.8,8.5))-u_time*2.7),sin(dot(p,vec2(-7.2,6.1))+u_time*3.6))
    *(1.-smoothstep(1.2,9.,max(length(dFdx(p)),length(dFdy(p)))));
  vec3 normal=normalize(vec3((h-hx)/.055+.045*detail.x,1.,(h-hz)/.055+.043*detail.y));
  vec3 reflection=reflect(ray,normal);
  float fresnel=.033+.967*pow(1.-clamp(dot(-ray,normal),0.,1.),4.7);
  vec3 sea=mix(vec3(.028,.22,.30),vec3(.046,.44,.49),.5+.4*skyNoise(p*.22));
  vec3 color=mix(sea,airSky(reflection),fresnel);
  float spec=pow(max(0.,dot(reflection,solarDirection)),105.);
  color+=vec3(1.,.79,.49)*spec*.92;
  float foam=smoothstep(.17,.26,h)*smoothstep(.53,.81,skyNoise(p*2.1+u_time*.11));
  color=mix(color,vec3(.86,.97,.95),foam*.73*exp(-t*.02));
  return mix(color,airSky(vec3(ray.x,0.,ray.z)),smoothstep(14.,100.,t)*.91);
}
`;
