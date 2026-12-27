const SCAN = /* glsl */ `
uniform vec4 uPlane; // world normal towards the raw side, offset
uniform float uBand; // width of the wire zone
uniform vec3 uAccent;
`;

/* ---------- points ---------- */

export const pointsVertex = /* glsl */ `
attribute vec4 aPosA; // same buffer as position; w is the marching direction
attribute vec4 aNorA;
attribute vec4 aPosB;
attribute vec4 aNorB;
attribute vec4 aSeed;

uniform mat4 uMatA, uMatB;
uniform vec4 uPlaneA, uPlaneB;
uniform vec2 uSpanA; // scan axis start and length, world units
uniform float uFromA; // how far A was scanned before it started to leave
uniform vec2 uMarch;
uniform float uMix, uTime, uSize, uDist, uAspect, uDrift;
uniform vec2 uLoose; // raw side dispersion for A and B
uniform vec3 uDotA, uDotB; // point colour on each ground
uniform vec2 uLight; // 1 where that ground is light
uniform float uSplit; // ndc height where the second ground starts
uniform vec3 uPointer; // ndc xy, strength
uniform vec4 uShield[3]; // text areas in ndc: x0 y0 x1 y1
uniform vec3 uLineA, uLineB;

varying vec3 vColor;
varying float vAlpha;

vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
// Gradient of simplex noise; crossing two of these gives a curl field with no sinks.
vec3 snoiseGrad(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - 0.5;
  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  vec4 j = p - 49.0 * floor(p / 49.0);
  vec4 x_ = floor(j / 7.0);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = (x_ * 2.0 + 0.5) / 7.0 - 1.0;
  vec4 y = (y_ * 2.0 + 0.5) / 7.0 - 1.0;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 g0 = normalize(vec3(a0.xy, h.x));
  vec3 g1 = normalize(vec3(a0.zw, h.y));
  vec3 g2 = normalize(vec3(a1.xy, h.z));
  vec3 g3 = normalize(vec3(a1.zw, h.w));
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  vec4 m2 = m * m, m4 = m2 * m2;
  vec4 px = vec4(dot(x0, g0), dot(x1, g1), dot(x2, g2), dot(x3, g3));
  vec4 t = m2 * m * px;
  return 42.0 * (-8.0 * (t.x * x0 + t.y * x1 + t.z * x2 + t.w * x3) + m4.x * g0 + m4.y * g1 + m4.z * g2 + m4.w * g3);
}
vec3 curl(vec3 p) {
  vec3 a = snoiseGrad(p);
  vec3 b = snoiseGrad(p + vec3(31.4, -17.2, 9.7));
  return cross(a, b) * 0.32;
}

void main() {
  // Points marked as travellers run along the path held in their normal slot.
  float runA = step(2.0, aNorA.w), runB = step(2.0, aNorB.w);
  float go = fract(uTime * 0.13 + aSeed.y);
  vec3 a = (uMatA * vec4(position + aNorA.xyz * go * runA + vec3(aPosA.w * uMarch.x, 0.0, 0.0), 1.0)).xyz;
  vec3 b = (uMatB * vec4(aPosB.xyz + aNorB.xyz * go * runB + vec3(aPosB.w * uMarch.y, 0.0, 0.0), 1.0)).xyz;

  // On the way out the plane runs back over A and frees each point as it passes.
  float u = (dot(uPlaneA.xyz, a) - uSpanA.x) / uSpanA.y;
  float freed = uFromA > 0.001 ? clamp(1.0 - u / uFromA, 0.0, 1.0) : 0.0;
  float start = freed * 0.45 + aSeed.x * 0.17;
  float t = clamp((uMix - start) / 0.38, 0.0, 1.0);
  t = t * t * (3.0 - 2.0 * t);

  float sdA = dot(uPlaneA.xyz, a) - uPlaneA.w;
  float sdB = dot(uPlaneB.xyz, b) - uPlaneB.w;

  // Hidden once the plane has turned them into mesh.
  // Travellers stay visible, so data keeps moving through the finished object.
  float seenA = max(max(step(0.0005, t), runA), smoothstep(-0.004, 0.012, sdA));
  float seenB = mix(1.0, max(runB, smoothstep(-0.004, 0.012, sdB)), step(0.999, t));
  float seen = seenA * seenB;
  if (seen < 0.01) {
    // Out of the picture, before the costly part.
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vColor = vec3(0.0);
    vAlpha = 0.0;
    return;
  }

  vec3 p = mix(a, b, t);
  float flight = sin(t * 3.14159);
  float loose = mix(uLoose.x * smoothstep(0.02, 1.7, sdA), uLoose.y * smoothstep(0.02, 1.7, sdB), t);
  loose *= 0.25 + 1.5 * aSeed.z * aSeed.z;
  vec3 c = curl(p * 0.75 + vec3(0.0, uTime * 0.045, aSeed.x * 0.25));
  p += c * (flight * (0.45 + aSeed.y * 0.75) + loose + uDrift);


  vec4 mv = viewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mv;
  vec2 ndc = clip.xy / clip.w;
  vec2 away = (ndc - uPointer.xy) * vec2(uAspect, 1.0);
  float near = exp(-dot(away, away) * 26.0) * uPointer.z;
  mv.xy += normalize(away + 1e-4) * near * (0.18 + 0.22 * aSeed.z);
  clip = projectionMatrix * mv;
  gl_Position = clip;

  vec3 nA = mat3(uMatA) * aNorA.xyz * (1.0 - runA);
  vec3 nB = mat3(uMatB) * aNorB.xyz * (1.0 - runB);
  vec3 n = mix(nA, nB, t);
  float hasN = smoothstep(0.02, 0.2, dot(n, n)) * (1.0 - flight);
  n = normalize(n + 1e-5);
  float facing = dot(n, normalize(cameraPosition - p));
  float lit = 0.36 + 0.72 * max(0.0, dot(n, normalize(vec3(0.5, 0.75, 0.62))));
  float shade = mix(0.72, lit, hasN);
  float back = mix(1.0, smoothstep(-0.15, 0.3, facing) * 0.94 + 0.06, hasN);

  float toneA = mix(aNorA.w, 1.25, runA), toneB = mix(aNorB.w, 1.25, runB);
  float tone = mix(toneA, toneB, t);

  float edge = mix(exp(-abs(sdA) * 26.0), exp(-abs(sdB) * 26.0), step(0.5, t)) * (1.0 - flight);

  float shield = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 r = uShield[i];
    vec2 f = vec2(0.26 / uAspect, 0.26);
    vec2 k = smoothstep(r.xy - f, r.xy, clip.xy / clip.w) * (1.0 - smoothstep(r.zw, r.zw + f, clip.xy / clip.w));
    shield = max(shield, k.x * k.y);
  }

  float depth = -mv.z;
  float far = smoothstep(uDist + 5.0, uDist - 1.2, depth);
  float below = 1.0 - smoothstep(uSplit - 0.004, uSplit + 0.004, clip.y / clip.w);
  float light = mix(uLight.x, uLight.y, below);
  float k = clamp(shade * tone * (0.35 + 0.65 * far), 0.0, 1.0);
  vColor = mix(mix(uDotA, uDotB, below), mix(uLineA, uLineB, step(0.5, t)), clamp(edge * 1.2, 0.0, 1.0));
  // On a dark ground lit points shine; on a light one the shaded side carries the ink.
  vAlpha = seen * back * mix(mix(mix(0.22, 1.0, k), mix(1.0, 0.42, k), light), 1.0, mix(runA, runB, t)) * (1.0 - 0.9 * shield);

  float s = (0.72 + 0.62 * aSeed.z * aSeed.z) * mix(0.82, 1.08, min(tone, 1.5) * 0.7) * (1.0 + edge * 0.7) * (1.0 + 2.2 * mix(runA, runB, t));
  gl_PointSize = max(1.0, uSize * s * uDist / depth);
}`;

export const pointsFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.26, d) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}`;

/* ---------- mesh zone: dark body, wire, contour ---------- */

const worldVertex = /* glsl */ `
varying vec3 vW;
varying vec3 vN;
varying vec2 vMapUv;
attribute vec2 uv2x;
void main() {
  vec4 w = vec4(position, 1.0);
  vN = normal;
  #ifdef USE_INSTANCING
    w = instanceMatrix * w;
    vN = mat3(instanceMatrix) * vN;
  #endif
  w = modelMatrix * w;
  vW = w.xyz;
  vN = mat3(modelMatrix) * vN;
  vMapUv = uv2x;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const bodyVertex = worldVertex;

export const bodyFragment = /* glsl */ `
${SCAN}
uniform float uFade;
uniform float uHasMap;
uniform sampler2D uMap;
uniform vec3 uBody, uWireColor;
varying vec3 vW;
varying vec3 vN;
varying vec2 vMapUv;
void main() {
  float sd = dot(uPlane.xyz, vW) - uPlane.w;
  if (sd > 0.0 || sd < -uBand) discard;
  vec3 v = normalize(cameraPosition - vW);
  vec3 n = normalize(vN);
  float f = dot(n, v);
  float rim = pow(1.0 - abs(f), 2.6);
  float top = max(0.0, dot(n, normalize(vec3(0.5, 0.75, 0.62))));
  vec3 c = uBody * (0.86 + 0.26 * top) + (uWireColor - uBody) * rim * 0.45;
  if (!gl_FrontFacing) c = uBody * 0.72;
  if (uHasMap > 0.5) c = mix(c, uWireColor, 1.0 - texture2D(uMap, vMapUv).r);
  c = mix(c, uAccent, 0.5 * exp(sd * 9.0));
  gl_FragColor = vec4(c, uFade);
}`;

export const wireVertex = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  gl_Position.z -= 0.0006 * gl_Position.w;
}`;

export const wireFragment = /* glsl */ `
${SCAN}
uniform float uFade;
uniform float uWire;
uniform vec3 uWireColor;
varying vec3 vW;
void main() {
  float sd = dot(uPlane.xyz, vW) - uPlane.w;
  float over = uBand * 0.35;
  if (sd > 0.0 || sd < -uBand - over) discard;
  float a = smoothstep(-uBand - over, -uBand * 0.9, sd);
  vec3 c = mix(uWireColor, uAccent, exp(sd * 11.0));
  gl_FragColor = vec4(c, a * uWire * uFade);
}`;

export const contourFragment = /* glsl */ `
${SCAN}
uniform float uFade;
varying vec3 vW;
void main() {
  float sd = dot(uPlane.xyz, vW) - uPlane.w;
  float w = max(fwidth(sd), 0.0006);
  float core = 1.0 - smoothstep(w * 1.4, w * 2.5, abs(sd));
  float glow = exp(-abs(sd) * 34.0) * 0.4;
  float a = min(1.0, core + glow) * uFade;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uAccent, a);
}`;

export const sheetVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const sheetFragment = /* glsl */ `
varying vec2 vUv;
uniform vec3 uAccent;
uniform float uFade;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float fall = smoothstep(1.0, 0.1, length(p));
  gl_FragColor = vec4(uAccent, fall * fall * 0.09 * uFade);
}`;

// The soft blot of shade a toy leaves on the ground colour.
export const floorFragment = /* glsl */ `
varying vec2 vUv;
uniform float uFade;
uniform vec2 uFoot;
uniform vec3 uShade;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p / uFoot);
  float a = 0.8 * (1.0 - smoothstep(0.35, 1.7, d));
  gl_FragColor = vec4(uShade, a * uFade);
}`;

/* ---------- finished solid: a physical material that knows about the plane ---------- */

// `gloss` scales the roughness: a material without a clear coat needs a smoother paint to shine the same.
export function patchSolid(material, u, { cap = true, gloss = 1 } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aAo;\nattribute vec2 aMat;\nvarying float vAo;\nvarying vec2 vMat;\nvarying vec3 vW;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvAo = aAo;\nvMat = aMat;\n#ifdef USE_INSTANCING\nvW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        ${SCAN}
        varying float vAo;
        varying vec2 vMat;
        varying vec3 vW;
        uniform mat4 uInverse;
        uniform vec3 uVolMin, uVolSpan;
        uniform float uHasVol;
        uniform highp sampler3D uVol;`
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `float sd = dot(uPlane.xyz, vW) - uPlane.w;
        if (sd > -uBand) discard;
        bool cut = ${cap ? "!gl_FrontFacing" : "false"};
        float open = vAo;`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if (cut) {
          // The back of the shell stands in for the cut face: find where the ray met the plane.
          open = 0.8;
          diffuseColor.rgb *= 0.55;
          if (uHasVol > 0.5) {
            vec3 ray = vW - cameraPosition;
            float k = (uPlane.w - uBand - dot(uPlane.xyz, cameraPosition)) / dot(uPlane.xyz, ray);
            vec3 q = (uInverse * vec4(cameraPosition + ray * k, 1.0)).xyz;
            float d = texture(uVol, (q - uVolMin) / uVolSpan).r * 0.6 - 0.5;
            float crown = smoothstep(-0.08, 0.14, q.y);
            float shell = smoothstep(-0.105 * crown - 0.012, -0.09 * crown, d);
            float core = smoothstep(-0.2, -0.235, d + 0.10 * (1.0 - crown));
            vec3 inner = mix(vec3(0.93, 0.50, 0.12), vec3(0.72, 0.09, 0.05), core);
            diffuseColor.rgb = mix(inner, vec3(1.0, 0.88, 0.68), shell);
          }
        }`
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = cut ? 0.5 : vMat.x" + (gloss === 1 ? ";" : ` * ${gloss.toFixed(2)};`))
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = cut ? 0.0 : vMat.y;")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        if (cut) normal = normalize((viewMatrix * vec4(uPlane.xyz, 0.0)).xyz);`
      )
      .replace("#include <clearcoat_normal_fragment_begin>", "vec3 clearcoatNormal = normal;")
      .replace(
        "#include <aomap_fragment>",
        `reflectedLight.indirectDiffuse *= open;
        reflectedLight.directDiffuse *= mix(1.0, open, 0.45);
        reflectedLight.indirectSpecular *= open * open;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= open * open;
          clearcoatSpecularDirect *= mix(1.0, open, 0.6);
        #endif`
      )
      .replace(
        "#include <opaque_fragment>",
        `float edgeOn = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        outgoingLight += diffuseColor.rgb * vec3(0.22, 0.13, 0.09) * edgeOn * open;
        outgoingLight += uAccent * 0.18 * exp((sd + uBand) * 7.0) * step(0.001, uBand) * (0.4 + 0.6 * open);
        #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => `scan-solid-${cap}-${gloss}`;
  return material;
}

export function patchDepth(material, u) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW;")
      .replace("#include <project_vertex>", "#include <project_vertex>\n#ifdef USE_INSTANCING\nvW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${SCAN}\nvarying vec3 vW;`)
      .replace("#include <clipping_planes_fragment>", "if (dot(uPlane.xyz, vW) - uPlane.w > -uBand) discard;");
  };
  material.customProgramCacheKey = () => "scan-depth";
  return material;
}
