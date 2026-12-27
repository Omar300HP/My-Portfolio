import * as THREE from "three";

/** Uniforms every workshop material shares. */
export function createShared() {
  return {
    uTime: { value: 0 },
    uNight: { value: 0 },
  };
}

// A light that adds nothing to a pixel still costs its full share of the shading. By day that is every lamp, and
// for the sun it is the whole room outside the window's patch. So each light is looked at before it is used, and
// again after its shadow. If three.js words these chunks differently one day, nothing is replaced and all still works.
const onlyLit = (code) => `if ( toyLit( directLight.color ) ) {\n${code}\n}`;
const lightsBegin = THREE.ShaderChunk.lights_fragment_begin
  .replace(/RE_Direct\s*\([^;]*\)\s*;/g, onlyLit)
  .replace(/#if defined\( USE_SHADOWMAP \) && \( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS \)[\s\S]*?#endif/, onlyLit);
// A lookup that picks its own mip level cannot be skipped: the compiler runs both sides of the branch instead.
// Shadow maps have only the one level, so naming it changes nothing else.
const shadowPars = THREE.ShaderChunk.shadowmap_pars_fragment
  .replace(/texture\( shadowMap, (vec3\( shadowCoord\.xy \+ .*?, shadowCoord\.z \)) \)/g, "textureLod( shadowMap, $1, 0.0 )");

/**
 * Painted toy finish. One standard material that reads roughness, metalness and glow per vertex,
 * adds cheap occlusion against the floor and the two walls, and can clip at a height (3D printer).
 * lite leaves out the mottled paint, which is two rounds of 3D noise for every pixel.
 */
export function createToyMaterial(shared, { clip = false, lite = false } = {}) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    side: clip ? THREE.DoubleSide : THREE.FrontSide,
  });
  const own = { uHi: { value: 0 }, uClip: { value: 100 } };
  material.userData.own = own;
  material.defines = { ...material.defines, ...(clip ? { TOY_CLIP: "" } : {}), ...(lite ? { TOY_LITE: "" } : {}) };

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, own);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec2 aMat;
        flat varying vec4 vMat;
        varying vec3 vWp;
        varying vec3 vWn;`
      )
      .replace(
        "#include <color_vertex>",
        // Colours arrive as they are written, and light adds up only once they are linear
        `vColor = vec4(mix(color.rgb * 0.0773993808, pow(color.rgb * 0.9478672986 + 0.0521327014, vec3(2.4)), step(0.04045, color.rgb)), 1.0);
        #ifdef USE_INSTANCING_COLOR
          if (aMat.y < -1.5) vColor.rgb *= instanceColor.rgb;
        #endif`
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vMat = vec4(color.a, mod(aMat.x, 256.0) / 255.0, floor(aMat.x / 256.0) / 1000.0, aMat.y);
        mat4 toWorld = modelMatrix;
        #ifdef USE_INSTANCING
          toWorld = modelMatrix * instanceMatrix;
        #endif
        vWp = (toWorld * vec4(transformed, 1.0)).xyz;
        vWn = mat3(toWorld) * objectNormal;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        flat varying vec4 vMat;
        varying vec3 vWp;
        varying vec3 vWn;
        uniform float uTime;
        uniform float uNight;
        uniform float uHi;
        uniform float uClip;
        bool toyLit(const in vec3 c) { return max(c.r, max(c.g, c.b)) > 1e-5; }
        float toyHash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float toyNoise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(toyHash(i), toyHash(i + vec3(1,0,0)), f.x), mix(toyHash(i + vec3(0,1,0)), toyHash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(toyHash(i + vec3(0,0,1)), toyHash(i + vec3(1,0,1)), f.x), mix(toyHash(i + vec3(0,1,1)), toyHash(i + vec3(1,1,1)), f.x), f.y),
            f.z);
        }`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        #ifdef TOY_CLIP
          if (vWp.y > uClip) discard;
        #endif
        #ifdef TOY_LITE
          float mottle = 0.5;
        #else
          float mottle = toyNoise(vWp * 3.5) * 0.6 + toyNoise(vWp * 11.0) * 0.4;
        #endif
        diffuseColor.rgb *= 0.95 + 0.1 * mottle;
        if (abs(vMat.w + 1.0) < 0.5) {
          float layer = vWp.y * 21.0;
          float seen = 1.0 - smoothstep(0.25, 0.7, fwidth(layer));
          diffuseColor.rgb *= 1.0 - 0.2 * seen * smoothstep(0.55, 1.0, abs(fract(layer) * 2.0 - 1.0));
        }`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(vMat.x + (mottle - 0.5) * 0.16, 0.05, 1.0);`
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
        metalnessFactor = vMat.y;`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float glow = vMat.z >= 10.0 ? (vMat.z - 10.0) : vMat.z * (0.12 + 0.88 * uNight);
        if (vMat.w > 0.001) {
          float rate = 1.2 + fract(vMat.w * 7.13) * 5.0;
          float tick = floor(uTime * rate + vMat.w * 13.0);
          glow *= 0.08 + 0.92 * step(0.38, fract(sin(tick * 12.9898 + vMat.w * 78.233) * 43758.5453));
        }
        totalEmissiveRadiance += vColor.rgb * glow;
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2);
        totalEmissiveRadiance += uHi * (diffuseColor.rgb * 0.16 + vec3(1.0, 0.82, 0.5) * rim * 0.55);
        #ifdef TOY_CLIP
          float hot = smoothstep(0.05, 0.0, uClip - vWp.y);
          totalEmissiveRadiance += vec3(1.0, 0.22, 0.03) * hot * 0.9;
          if (!gl_FrontFacing) totalEmissiveRadiance += vec3(0.5, 0.36, 0.22) * 0.35;
        #endif`
      )
      .replace(
        "#include <aomap_fragment>",
        `#include <aomap_fragment>
        vec3 wn = normalize(vWn);
        float ao = 1.0;
        ao *= 1.0 - 0.75 * exp(-max(vWp.y, 0.0) * 1.7) * (0.5 - 0.5 * wn.y);
        ao *= 1.0 - 0.7 * exp(-max(vWp.x + 6.0, 0.0) * 1.5) * (0.5 - 0.5 * wn.x);
        ao *= 1.0 - 0.7 * exp(-max(vWp.z + 5.0, 0.0) * 1.5) * (0.5 - 0.5 * wn.z);
        reflectedLight.indirectDiffuse *= ao;
        reflectedLight.indirectSpecular *= ao;
        reflectedLight.directDiffuse *= mix(1.0, ao, 0.35);`
      )
      .replace("#include <shadowmap_pars_fragment>", shadowPars)
      .replace("#include <lights_fragment_begin>", lightsBegin);
  };
  material.customProgramCacheKey = () => `toy${clip ? "-clip" : ""}${lite ? "-lite" : ""}`;
  return material;
}

export function createSkyMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime; uniform float uNight;
      float puff(vec2 p, vec2 c, float r){ return smoothstep(r, r*.93, length((p-c)*vec2(1.,1.35))); }
      float cloud(vec2 p, vec2 c, float s){
        return max(max(puff(p,c,.16*s),puff(p,c+vec2(.17,-.03)*s,.12*s)),max(puff(p,c-vec2(.17,.03)*s,.11*s),puff(p,c+vec2(.05,.07)*s,.12*s)));
      }
      void main(){
        vec2 p = vec2(vUv.x*.8, vUv.y);
        vec3 day = mix(vec3(1.,.80,.46), vec3(.33,.66,.98), smoothstep(.12,.72,vUv.y));
        vec3 night = mix(vec3(.16,.20,.56), vec3(.018,.03,.16), smoothstep(.1,.8,vUv.y));
        vec3 col = mix(day, night, uNight);
        float drift = uTime*.008;
        float cl = max(cloud(p, vec2(mod(.15+drift,1.3)-.25,.62),1.), cloud(p, vec2(mod(.85+drift*.7,1.3)-.25,.46),.75));
        col = mix(col, mix(vec3(1.,.97,.9), vec3(.10,.13,.36), uNight), cl*.95);
        vec2 sun = vec2(.52, mix(.74,-.2,uNight));
        col = mix(col, vec3(1.,.93,.6), smoothstep(.088,.08,length(p-sun)));
        vec2 moon = vec2(.44, mix(1.3,.72,uNight));
        float m = smoothstep(.1,.094,length(p-moon))*(1.-smoothstep(.088,.082,length(p-moon-vec2(.045,.03))));
        col = mix(col, vec3(1.,.93,.72), m);
        vec2 g = floor(vUv*vec2(16.,22.)); vec2 f = fract(vUv*vec2(16.,22.))-.5;
        float h = fract(sin(dot(g,vec2(12.98,78.2)))*43758.5);
        float star = step(.86,h)*smoothstep(.16,.05,length(f))*(.6+.4*sin(uTime*2.+h*60.));
        col += star*uNight*(1.-cl)*step(.35,vUv.y)*vec3(1.,.93,.75);
        float hill = .2+.05*sin(vUv.x*7.)+.03*sin(vUv.x*13.+1.);
        col = mix(col, mix(vec3(.16,.60,.40), vec3(.03,.09,.22), uNight), smoothstep(hill+.006,hill-.006,vUv.y));
        float hill2 = .1+.05*sin(vUv.x*6.+2.);
        col = mix(col, mix(vec3(.07,.42,.29), vec3(.015,.05,.14), uNight), smoothstep(hill2+.006,hill2-.006,vUv.y));
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
}

/** Light falling through the window, as a soft visible shaft. */
export function createBeamMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true,
    vertexShader: `varying float vT; attribute float aT; void main(){ vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying float vT; uniform float uNight;
      void main(){ vec3 c = mix(vec3(1.,.66,.26)*.12, vec3(.25,.4,1.)*.16, uNight);
        gl_FragColor = vec4(c*pow(1.-vT,1.4), 0.); }`,
  });
}

/** Halos around lamps, one draw call. */
export function createHaloMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uScale: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true,
    vertexShader: `attribute float aSize; attribute vec3 color; varying vec3 vC; uniform float uScale;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = aSize*uScale/-mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; uniform float uNight;
      void main(){ float d = length(gl_PointCoord-.5)*2.; float a = pow(max(1.-d,0.),2.4);
        gl_FragColor = vec4(vC*a*uNight, 0.); }`,
  });
}

/**
 * The molar in the middle of the room. Below the scan height it is glazed ceramic,
 * above it a navy shell that carries the cage and the points.
 */
export function createToothMaterials(shared) {
  const scan = { uScan: { value: 0.4 }, uHi: { value: 0 } };
  const body = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.24, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  body.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, scan);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRaw;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRaw = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRaw;\nuniform float uScan;\nuniform float uHi;\nuniform float uNight;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float neck = 0.1 * (abs(vRaw.x) - abs(vRaw.z));
        float enamel = smoothstep(neck - 0.05, neck + 0.03, vRaw.y);
        vec3 fired = mix(vec3(0.93, 0.70, 0.42), vec3(1.0, 0.955, 0.87), enamel);
        float raw = smoothstep(uScan - 0.004, uScan + 0.004, vRaw.y);
        diffuseColor.rgb = mix(fired, vec3(0.006, 0.016, 0.135), raw);`
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.7, raw);")
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - raw;\nmaterial.specularColor *= 1.0 - 0.8 * raw;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float line = 1.0 - smoothstep(0.012, 0.022, abs(vRaw.y - uScan));
        float bleed = exp(-abs(vRaw.y - uScan) * 13.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.05, 0.0), line);
        totalEmissiveRadiance += vec3(1.0, 0.10, 0.015) * (line * 1.5 + bleed * mix(0.26, 0.10, raw));
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.4);
        totalEmissiveRadiance += uHi * (1.0 - raw) * vec3(1.0, 0.75, 0.4) * rim * 0.5 + (1.0 - raw) * fired * 0.13;`
      );
  };
  const cage = (point) =>
    new THREE.ShaderMaterial({
      uniforms: { ...scan, uPx: { value: 1 } },
      vertexShader: `varying float vY; uniform float uPx;
        void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.);
          ${point ? "gl_PointSize = clamp(uPx * 0.075 / -mv.z, 1.6, 9.);" : ""}
          gl_Position = projectionMatrix * mv; gl_Position.z -= 0.0004 * gl_Position.w; }`,
      fragmentShader: `varying float vY; uniform float uScan;
        void main(){ if (vY < uScan) discard;
          ${point ? "if (length(gl_PointCoord - .5) > .5) discard;" : ""}
          float near = exp(-(vY - uScan) * 9.);
          gl_FragColor = vec4(mix(${point ? "vec3(1.,.70,.22)" : "vec3(.52,.62,1.)"}, vec3(1.,.36,.16), near), 1.);
          #include <colorspace_fragment>
        }`,
    });
  return { scan, body, wire: cage(false), dots: cage(true) };
}

export function createGlassMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: "#eaf1ff", roughness: 0.05, transparent: true, opacity: 0.34, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.04,
  });
}
