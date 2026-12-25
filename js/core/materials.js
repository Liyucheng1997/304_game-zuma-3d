import * as THREE from 'three';
import { NOISE } from './glsl.js';

export const windTime = { value: 0 };

/**
 * 给标准材质加上程序化细节：三维噪声的颜色变化、凹凸、粗糙度变化，朝上的面长青苔，叶片随风摆动。
 */
export function detail(mat, o = {}) {
  const { scale = 1.6, bump = 0.05, vary = 0.45, rough = 0.25, moss = 0, mossColor = 0x2f4a14, wind = 0, glow = 0, rim = 0, rimColor = 0xffffff } = o;
  const u = {
    uDS: { value: scale }, uDB: { value: bump }, uDV: { value: vary }, uDR: { value: rough }, uMoss: { value: moss },
    uMossC: { value: new THREE.Color(mossColor) }, uWT: windTime, uWA: { value: wind }, uGlowA: { value: glow },
    uRim: { value: rim }, uRimC: { value: new THREE.Color(rimColor) },
  };
  mat.userData.u = u;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vDP; ${wind ? 'uniform float uWT,uWA;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 dpp=position;
        #ifdef USE_INSTANCING
          dpp=(instanceMatrix*vec4(position,1.)).xyz;
        #endif
        vDP=dpp;
        ${wind ? `float wph=dot(dpp.xz,vec2(.35,.27)); float ww=uWA*uv.y*uv.y;
          transformed.x+=sin(uWT*1.3+wph)*ww+sin(uWT*3.1+wph*3.)*ww*.25; transformed.z+=cos(uWT*1.1+wph*1.3)*ww*.7;` : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vDP; uniform float uDS,uDB,uDV,uDR,uMoss,uGlowA,uRim; uniform vec3 uMossC,uRimC;\n${NOISE}
        float dH=0.,dMoss=0.;
        vec3 dBump(vec3 N,vec3 P,float h){ vec3 sx=dFdx(P),sy=dFdy(P); vec3 r1=cross(sy,N),r2=cross(N,sx); float det=dot(sx,r1);
          vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*N-g); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dN=fbm3(vDP*uDS), dN2=fbm3(vDP*uDS*4.7+3.1); dH=dN*.65+dN2*.35;
        diffuseColor.rgb*=1.+(dH-.47)*2.*uDV;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+(dN2-.47)*2.*uDR,.05,1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if(uMoss>0.){ float up=inverseTransformDirection(normal,viewMatrix).y;
          dMoss=smoothstep(.62-uMoss*.4,.8-uMoss*.3,dN*.7+up*.42); diffuseColor.rgb=mix(diffuseColor.rgb,uMossC*(.5+dN2*1.3),dMoss); roughnessFactor=mix(roughnessFactor,.95,dMoss); }
        if(uDB>0.) normal=dBump(normal,-vViewPosition,dH*uDB*(1.+dMoss*1.5)/uDS*2.);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*uGlowA; if(uRim>0.) totalEmissiveRadiance+=uRimC*uRim*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);`);
  };
  mat.customProgramCacheKey = () => `detail${wind ? 1 : 0}`;
  return mat;
}

export const M = {
  stone: (color = 0x8d8676, o = {}) => detail(new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0, vertexColors: o.vc ?? false }), { bump: 0.07, ...o }),
  gold: (o = {}) => detail(new THREE.MeshStandardMaterial({ color: o.color ?? 0xffb636, roughness: 0.28, metalness: 1, vertexColors: o.vc ?? false }), { scale: 3, bump: 0.03, vary: 0.25, rough: 0.3, ...o }),
  leaf: (o = {}) => detail(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 }), { wind: 0.12, bump: 0, vary: 0.4, glow: 0.03, scale: 0.8, ...o }),
  gem: (color, e = 0.35) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.08, metalness: 0.1, clearcoat: 1, emissive: color, emissiveIntensity: e }),
};
