// 公用 GLSL 噪声片段
export const NOISE = /* glsl */ `
float zh11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float zh21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2  zh22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float zh31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(zh21(i),zh21(i+vec2(1,0)),f.x),mix(zh21(i+vec2(0,1)),zh21(i+vec2(1,1)),f.x),f.y); }
float vnoise3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(zh31(i),zh31(i+vec3(1,0,0)),f.x),mix(zh31(i+vec3(0,1,0)),zh31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(zh31(i+vec3(0,0,1)),zh31(i+vec3(1,0,1)),f.x),mix(zh31(i+vec3(0,1,1)),zh31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise3(p); p=p*2.03+5.1; a*=.5; } return s; }
// 返回 (到最近点距离, 到边界距离, 单元随机数)
vec3 voro(vec2 p){ vec2 n=floor(p),f=fract(p); vec2 mg,mr; float md=8.; float id=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j); vec2 r=g+zh22(n+g)-f; float d=dot(r,r); if(d<md){md=d;mr=r;mg=g;id=zh21(n+g+3.7);} }
  float me=8.; for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(i,j); vec2 r=g+zh22(n+g)-f; if(dot(mr-r,mr-r)>1e-5) me=min(me,dot(.5*(mr+r),normalize(r-mr))); }
  return vec3(sqrt(md),me,id); }
`;
