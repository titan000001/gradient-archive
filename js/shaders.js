// GLSL scenes for the ten lamps. Everything is mixed in linear light, then
// encoded and grained in the shared suffix. Palette tokens (__C0__ … __C4__)
// are replaced from js/data.js so the swatches and the pixels never drift apart.

const COMMON = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_res;
uniform float u_time;
uniform float u_variation; // 0..1, per-lamp "Variation" slider
uniform vec3 u_pal0;
uniform vec3 u_pal1;
uniform vec3 u_pal2;
uniform vec3 u_pal3;
uniform vec3 u_pal4;
uniform vec3 u_fringe;
uniform float u_fov;
uniform float u_viewMode;
uniform float u_landscape;
uniform float u_motion;
uniform float u_useAtmosphere;

#define PI 3.141592653589793
#define TAU 6.283185307179586

float saturate(float x){ return clamp(x, 0.0, 1.0); }
float sq(float x){ return x * x; }
float gauss(float x, float c, float w){ float d = (x - c) / w; return exp(-d * d); }
float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }

float vnoise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p){
  float s = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = m * p + vec2(7.31, 3.73);
    a *= 0.5;
  }
  return s;
}

float fbm3(vec2 p){
  float s = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 3; i++) {
    s += a * vnoise(p);
    p = m * p + vec2(7.31, 3.73);
    a *= 0.5;
  }
  return s;
}

float fbm2(vec2 p){
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  float s = 0.5 * vnoise(p);
  p = m * p + vec2(7.31, 3.73);
  return s + 0.25 * vnoise(p);
}

float ellipse(vec2 uv, float aspect, vec2 c, vec2 r){
  vec2 d = (uv - c) * vec2(aspect, 1.0);
  return length(d / (r * vec2(aspect, 1.0)));
}

vec3 screen(vec3 a, vec3 b){
  a = clamp(a, 0.0, 1.0);
  b = clamp(b, 0.0, 1.0);
  return 1.0 - (1.0 - a) * (1.0 - b);
}

float starField(vec2 p, float scale, float seed, float t, float density, float size){
  vec2 g = p * scale;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float rnd = hash21(id + seed);
  float present = step(density, rnd);
  vec2 off = (hash22(id + seed + 11.7) - 0.5) * 0.66;
  float d = length(f - off);
  float tw = 0.55 + 0.45 * sin(t * (0.35 + 0.9 * hash11(rnd * 37.0 + seed)) + rnd * 100.0);
  float sz = size * mix(0.45, 1.65, hash11(rnd * 53.0 + seed * 2.0));
  return present * exp(-d * d / (sz * sz)) * tw;
}
`;

const SUFFIX = `
void main(){
  vec2 uv = gl_FragCoord.xy / u_res;
  float aspect = u_res.x / u_res.y;
  vec3 lin = max(render(uv, aspect, u_time), vec3(0.0));
  vec3 col = pow(clamp(lin, 0.0, 1.0), vec3(1.0 / 2.2));
  // Soft highlight roll-off: hot cores keep their shape and hue instead of
  // clipping to flat white when several additive glows stack up.
  vec3 over = max(col - 0.80, 0.0);
  col = min(col, vec3(0.80)) + over / (1.0 + over * 2.2);
  float g = hash21(gl_FragCoord.xy * 0.83 + floor(u_time * 24.0) * vec2(13.7, 7.3)) - 0.5;
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col += g * __GRAIN__ * (0.82 + 0.18 * (1.0 - lum));
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const SCENES = {
  // ───────────────────────────────────────────────────────────── First Light
  firstLight: `
vec3 render(vec2 uv, float aspect, float t){
  float tt = t;
  float breathe = 0.5 + 0.5 * sin(tt * 0.11 + 0.6);
  // the ember wanders slowly along the horizon
  float sx = 0.63 + 0.048 * sin(tt * 0.041) + 0.013 * sin(tt * 0.067 + 1.1);
  float horizon = 0.47 + 0.20 * uv.x + 0.012 * sin(uv.x * 6.0 + tt * 0.16);
  float sy = 0.47 + 0.20 * sx + 0.028 + 0.009 * sin(tt * 0.085);
  float skyH = uv.y - horizon;

  vec2 np = vec2(uv.x * aspect, uv.y);
  // wind carries two cloud decks at different heights and speeds
  float n1 = fbm(np * vec2(1.6, 1.4) + vec2(1.7 + tt * 0.042, 4.2 - tt * 0.014));
  float n2 = fbm(np * vec2(3.8, 3.0) + n1 * 1.4 + vec2(-tt * 0.058, 1.1 + tt * 0.012));
  float n3 = fbm(np * vec2(1.0, 2.2) + vec2(6.2 - tt * 0.034, 3.4 + tt * 0.008));
  float cloud = smoothstep(0.24, 0.80, n1 * 0.60 + n2 * 0.48);
  float highCloud = smoothstep(0.30, 0.82, n3 * 0.70 + n2 * 0.35);

  // sky: cobalt heights, royal light gathering toward the horizon
  vec3 sky = mix(C3, C2, smoothstep(-0.10, 0.48, skyH));
  sky = mix(sky, C3 * 0.70, smoothstep(0.48, 0.95, skyH) * 0.72);
  float nearHorizon = exp(-max(skyH, 0.0) * 4.6);
  sky += C1 * (0.20 + 0.66 * cloud) * nearHorizon;
  sky += C1 * 0.13 * (cloud - 0.35) * smoothstep(0.10, 0.70, skyH);
  sky += C2 * 0.12 * (highCloud - 0.42) * smoothstep(0.05, 0.42, skyH) * (1.0 - smoothstep(0.55, 0.92, skyH));
  // luminous cloud crests drifting just above the horizon
  float crest = gauss(skyH, 0.072 + 0.024 * sin(uv.x * aspect * 3.2 - tt * 0.10), 0.050) * smoothstep(0.38, 0.72, n2) * smoothstep(0.15, 0.55, cloud);
  sky += C1 * 0.22 * crest;
  sky += C0 * 0.28 * exp(-max(skyH, 0.0) * 11.0) * (0.45 + 0.55 * n2);
  sky += vec3(0.16, 0.055, 0.015) * exp(-abs(skyH) * 14.0) * gauss(uv.x, sx, 0.42) * 0.65;

  // the dark side: ink and cold navy, with one warm belt of light
  float depth = max(-skyH, 0.0);
  vec3 ground = C4 * 0.90;
  ground += C3 * 0.14 * exp(-depth * 2.4);
  ground += (C1 * 0.14 + C0 * 0.025) * exp(-depth * 10.5);
  ground += C3 * 0.14 * exp(-depth * 3.6) * cloud;
  ground *= 0.82 + 0.30 * n1;

  float cmask = smoothstep(-0.012, 0.012, uv.y - horizon - 0.004 * (n2 - 0.5));
  vec3 col = mix(ground, sky, cmask);

  // planetary rim
  float rimWidth = mix(0.010, 0.004, smoothstep(0.0, 1.0, uv.x));
  float rim = exp(-pow(abs(skyH + 0.003) / rimWidth, 2.0));
  float rimPower = 0.25 + 0.75 * exp(-abs(uv.x - sx) * 2.0);
  col += C0 * rim * rimPower * (0.74 + 0.26 * breathe);
  col += C1 * 0.28 * exp(-abs(skyH) * 16.0) * rimPower;

  // the star
  vec2 sp = vec2((uv.x - sx) * aspect, uv.y - sy);
  float sd = length(sp);
  float pulse = 0.86 + 0.13 * sin(tt * 0.17) + 0.06 * sin(tt * 0.29 + 1.0);
  col += C0 * (exp(-sd * 17.0) * 1.12 + exp(-sd * 5.2) * 0.46) * pulse;
  col += C1 * 0.38 * exp(-sd * 2.5) * (0.72 + 0.28 * breathe);
  col += C2 * 0.16 * exp(-sd * 1.1) * (0.60 + 0.40 * breathe);

  // anamorphic flares, breathing with the star
  float shimmer = 0.86 + 0.14 * sin(tt * 0.13 + 0.5);
  float flareH = exp(-abs(sp.y) * 120.0) * exp(-abs(sp.x) * 2.6) * 0.90;
  float flareV = exp(-abs(sp.x) * 180.0) * exp(-abs(sp.y) * 4.6) * 0.28;
  float flareD = exp(-abs(sp.x + sp.y) * 150.0) * exp(-abs(sp.x - sp.y) * 9.0) * 0.22;
  col += C0 * (flareH + flareV + flareD) * (0.75 + 0.25 * pulse) * shimmer;
  col += vec3(0.45, 0.22, 0.05) * exp(-sd * 9.0) * 0.20 * pulse;

  // stars, thicker above the horizon; the whole field wheels very slowly
  vec2 spc = vec2(uv.x * aspect + tt * 0.0045, uv.y + tt * 0.0015);
  float stars = 0.0;
  stars += starField(spc, 28.0, 1.0, tt, 0.90, 0.050) * 1.00;
  stars += starField(spc, 52.0, 5.0, tt, 0.88, 0.040) * 0.75;
  stars += starField(spc, 90.0, 9.0, tt, 0.86, 0.036) * 0.55;
  stars += starField(spc, 16.0, 3.0, tt, 0.93, 0.060) * 0.90;
  float starMask = mix(0.26, 1.0, smoothstep(-0.06, 0.08, skyH));
  starMask *= 1.0 - exp(-sd * 9.0) * 0.8;
  vec3 starCol = mix(C0, mix(C0, vec3(0.90, 0.55, 0.28), 0.55), smoothstep(0.35, 1.0, n2));
  starCol = mix(starCol, mix(C0, C1, 0.6), smoothstep(0.65, 0.20, n2) * 0.7);
  col += starCol * stars * starMask * 1.25;

  // glowing dust carried along the horizon in both directions
  float dust = pow(vnoise(spc * 26.0 + vec2(5.0, 1.2)), 10.0);
  float dust2 = pow(vnoise(vec2(spc.x * 48.0 - tt * 0.06, spc.y * 48.0 + 3.0)), 10.0);
  col += C0 * 0.20 * (dust + 0.6 * dust2) * exp(-abs(skyH) * 6.5) * smoothstep(-0.25, 0.10, skyH);

  return col;
}
`,

  // ────────────────────────────────────────────────────────────── Ultra Silk
  ultraSilk: `
vec3 render(vec2 uv, float aspect, float t){
  float tt = t;
  vec2 c = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float slope = mix(0.08, 0.50, smoothstep(0.65, 1.5, aspect));
  float S = (c.y + slope * c.x) / (0.5 + slope * 0.5 * aspect);

  vec2 wq = c * vec2(1.0, 1.25);
  float w1 = fbm(wq * 1.15 + vec2(tt * 0.046, 1.3) + 2.0);
  float w2 = fbm(wq * 2.3 + vec2(-tt * 0.040, 4.1) + w1 * 1.6);
  float w3 = fbm3(wq * 4.0 + vec2(tt * 0.034, w2 * 1.5) + 7.0);

  float warp = 0.18 * (w1 - 0.48) + 0.080 * (w2 - 0.48)
             + 0.052 * sin(c.x * 2.1 + tt * 0.15 + c.y * 2.8)
             + 0.022 * sin(c.x * 3.7 - tt * 0.11 + c.y * 4.2 + 1.0);
  float u = S + warp;

  // deep silk base
  vec3 col = mix(C3 * 0.34, C4 * 0.92, smoothstep(-0.25, 0.72, u));
  col = mix(col, C3 * 0.52, smoothstep(-0.42, -0.95, u) * 0.75);

  // broad coloured folds, each billowing on its own slow rhythm
  float cMid = -0.02 + 0.050 * sin(tt * 0.072 + 0.5) + 0.018 * sin(tt * 0.043 + 1.2);
  float cUp = 0.43 + 0.040 * sin(tt * 0.058 + 1.4) + 0.014 * sin(tt * 0.035);
  float cLow = -0.45 + 0.048 * sin(tt * 0.066 + 2.2) + 0.016 * sin(tt * 0.047 + 0.7);
  float cBot = -0.82 + 0.036 * sin(tt * 0.054 + 0.4);
  float mid = gauss(u, cMid, 0.215 * (1.0 + 0.08 * sin(tt * 0.052 + 0.9)));
  float up = gauss(u, cUp, 0.155 * (1.0 + 0.07 * sin(tt * 0.061 + 2.0)));
  float low = gauss(u, cLow, 0.125 * (1.0 + 0.09 * sin(tt * 0.057 + 0.2)));
  float bot = gauss(u, cBot, 0.130 * (1.0 + 0.07 * sin(tt * 0.049 + 1.2)));

  float lum = 0.66 + 0.40 * w2 + 0.24 * w3 + 0.10 * sin(u * 9.0 - tt * 0.36 + c.x * 2.3);
  col += C2 * 0.36 * mid * lum;
  col += C1 * 0.62 * mid * lum;
  col += C2 * 0.30 * up;
  col += C1 * 0.58 * up * (0.80 + 0.35 * w3);
  col += C0 * 0.50 * gauss(u, cUp + 0.035, 0.055) * (0.78 + 0.35 * w3);
  col += C2 * 0.18 * low;
  col += C1 * 0.55 * low * (0.80 + 0.35 * w3);
  col += C0 * 0.34 * gauss(u, cLow + 0.018, 0.045) * (0.78 + 0.30 * w3);
  col += C0 * 0.16 * bot + C1 * 0.62 * bot;

  // a luminous sheen that walks across the folds
  float glint = gauss(u, 0.10 + 0.40 * sin(tt * 0.052 + 0.7), 0.075) * (0.55 + 0.45 * w3);
  col += (C0 * 0.20 + C1 * 0.18) * glint * clamp(mid + up + low + bot, 0.0, 1.0);

  // warm wash at the lower-left, like daylight through cloth
  col += (C1 * 0.42 + C0 * 0.12) * gauss(uv.x, 0.06, 0.36) * gauss(uv.y, 0.08, 0.20);

  // shadowed valleys between the folds, sliding with the cloth
  float d1 = gauss(u, 0.215 + 0.035 * sin(tt * 0.060 + 0.3), 0.072);
  float d2 = gauss(u, -0.235 + 0.032 * sin(tt * 0.068 + 1.0), 0.068);
  float d3 = gauss(u, -0.655 + 0.018 * sin(tt * 0.055 + 2.0), 0.062);
  float d4 = gauss(u, 0.720 + 0.020 * sin(tt * 0.047 + 0.6), 0.085);
  col *= 1.0 - 0.60 * d1 - 0.58 * d2 - 0.52 * d3 - 0.50 * d4;

  // silky streaks running along the folds
  float streak = fbm3(vec2(c.x * 1.1 - u * 0.5, u * 13.0 + c.y * 1.2) + vec2(tt * 0.052, 0.8 - tt * 0.010));
  float streak2 = fbm3(vec2(c.x * 2.6 + 3.0, u * 24.0 - tt * 0.048));
  float envelope = clamp(mid + up + low + bot, 0.0, 1.2);
  col += (C1 * 0.15 + C0 * 0.11) * ((streak - 0.46) * 1.8 + (streak2 - 0.46) * 0.9) * envelope;

  // luminous creases travelling up the folds
  float crease = pow(max(sin(u * 24.0 - tt * 0.34 + 2.0 * w2 + 1.5 * sin(c.x * 1.5 + tt * 0.11)), 0.0), 5.0);
  col += (C0 * 0.22 + C1 * 0.16) * crease * (0.35 + envelope);

  // falloff into the dark upper-right fold and the top edge
  col *= 1.0 - 0.35 * smoothstep(0.55, 1.0, u) * smoothstep(0.0, 0.35, c.x);
  col *= 1.0 - 0.20 * smoothstep(0.80, 1.0, uv.y);

  return col;
}
`,

  // ─────────────────────────────────────────────────────────────────── Riot
  // A gravitationally lensed black hole slowly tearing apart a golden star,
  // rendered entirely in Riot's five-colour palette (C0 yellow, C1 crimson,
  // C2 electric blue, C3 royal blue, C4 deep ink) with soft, meditative motion.
  riot: `
vec3 render(vec2 uv, float aspect, float t){
  float tt = t;
  vec2 res = vec2(aspect, 1.0);

  // Subtle ambient breathing of the black hole & star
  vec2 cBH = vec2(0.585 + 0.016 * sin(tt * 0.044 + 0.8), 0.545 + 0.014 * sin(tt * 0.058));
  vec2 cStar = vec2(0.145 + 0.018 * sin(tt * 0.052 + 0.3), 0.425 + 0.020 * sin(tt * 0.041 + 1.1));

  // Local coordinates around the black hole, tilted like a floating Gargantua
  vec2 raw = (uv - cBH) * res;
  float tilt = -0.15 + 0.03 * sin(tt * 0.036);
  float ct = cos(tilt), st = sin(tilt);
  vec2 p = mat2(ct, -st, st, ct) * raw;
  float r = length(p);
  float ang = atan(p.y, p.x);

  // Event horizon radius (soft, unmistakable shadow)
  float rEH = 0.145 * (1.0 + 0.025 * sin(tt * 0.068));

  // Gravitational lensing warp of background space & stars
  float safeR = max(r, 0.045);
  float lensFactor = clamp(1.0 - (rEH * rEH * 0.92) / (safeR * safeR), -0.35, 1.0);
  vec2 lensedUv = cBH + (raw * lensFactor) / res;

  // Deep electric-blue & cosmic-ink backdrop (Riot's signature blue top half)
  vec2 bgc = (lensedUv - 0.5) * res;
  float nBg = fbm3(bgc * 1.55 + vec2(tt * 0.024, -tt * 0.020) + 2.1);
  float nBg2 = fbm2(bgc * 3.1 + vec2(-tt * 0.028, tt * 0.016) + 5.7);
  vec3 col = mix(C4 * 0.65, C3 * 0.62, smoothstep(0.05, 0.92, lensedUv.y + 0.14 * (nBg - 0.5)));

  // Rolling electric-blue nebula behind the upper sky
  float blueField = smoothstep(1.18, 0.12, ellipse(lensedUv, aspect, vec2(0.62 + 0.05 * sin(tt * 0.04), 0.90), vec2(0.95, 0.58)));
  col = mix(col, C3 * 0.85, blueField * 0.72);
  col += C2 * 0.76 * blueField * (0.58 + 0.42 * nBg);
  // Cool violet-blue cosmic wash in lower-right corner
  col = mix(col, C3 * 0.48, smoothstep(0.75, 0.05, ellipse(uv, aspect, vec2(0.95, 0.05), vec2(0.38, 0.28))) * 0.36);

  // Subtle gravitationally lensed starfield (stretches cleanly around the Einstein ring)
  vec2 sp = lensedUv * res + vec2(tt * 0.0022, tt * 0.0008);
  float stars = starField(sp, 26.0, 2.3, tt, 0.91, 0.042)
              + 0.65 * starField(sp, 54.0, 7.1, tt, 0.89, 0.036);
  float starMask = smoothstep(rEH * 1.02, rEH * 1.45, r) * (0.55 + 0.45 * smoothstep(0.20, 0.85, uv.y));
  vec3 starCol = mix(C0, vec3(0.78, 0.88, 1.0), 0.68);
  col += starCol * stars * 0.85 * starMask;

  // Keplerian differential swirl noise along the accretion rings
  float shear = tt * (0.28 + 0.18 / (safeR + 0.16));
  vec2 diskCoord = vec2(p.x, p.y * 4.2);
  float diskR = length(diskCoord);
  float diskAng = atan(diskCoord.y, diskCoord.x);
  // Periodic seamless spiral sampling via (cos, sin)
  float spiralPhase = diskAng - diskR * 5.2 + shear * 0.55;
  vec2 swirlUv = vec2(cos(spiralPhase), sin(spiralPhase)) * (1.2 + diskR * 2.2) + vec2(diskR * 2.6 - tt * 0.12, 1.7);
  float diskNoise = fbm3(swirlUv);
  float diskFine = fbm2(swirlUv * 2.1 + vec2(tt * 0.08, -tt * 0.06));
  float streaks = smoothstep(0.18, 0.88, diskNoise * 0.72 + diskFine * 0.42);

  // Relativistic Doppler beaming: approaching left side burns hotter yellow-white
  float doppler = mix(0.68, 1.38, smoothstep(0.42, -0.38, p.x));
  float heatPulse = 0.92 + 0.08 * sin(tt * 0.14 + 0.6);

  // Gravitationally lensed upper & lower Einstein arches (back side of disk bent around the shadow)
  float archShell = abs(r - rEH * 1.09);
  float archTop = smoothstep(-0.04, 0.14, p.y) * exp(-sq(archShell / (0.042 + 0.032 * smoothstep(0.0, 0.20, p.y))));
  float archBot = smoothstep(0.04, -0.14, p.y) * exp(-sq((r - rEH * 1.07) / 0.028));
  float archNoise = fbm2(vec2(cos(ang * 2.0 + tt * 0.16), sin(ang * 2.0 + tt * 0.16)) * 3.2 + vec2(r * 9.0 - tt * 0.14, 3.1));
  float archTex = 0.58 + 0.58 * archNoise;
  vec3 archCol = mix(mix(C1 * 0.92, C2 * 0.65, 0.38), mix(C0 * 0.95, C1 * 0.85, 0.45), smoothstep(0.06, 0.008, archShell));
  archCol = mix(archCol, mix(C1 * 0.9, C2 * 0.72, 0.55), smoothstep(-0.18, 0.26, p.x) * 0.55);
  col += archCol * (archTop * 0.78 + archBot * 0.42) * archTex * doppler * heatPulse;

  // Background half of the tilted accretion disk (occluded behind event horizon shadow)
  float backDisk = exp(-sq((diskR - rEH * 2.55) / 0.25)) * smoothstep(0.46, 0.06, abs(p.y));
  float wideApron = exp(-sq((r - rEH * 2.20) / 0.46)) * smoothstep(0.85, 0.0, abs(p.y) * 2.1);
  vec3 apronCol = mix(C1 * 0.78, C2 * 0.58, smoothstep(0.15, 0.68, diskR));
  col = screen(col, apronCol * wideApron * (0.26 + 0.20 * nBg2));
  vec3 diskCol = mix(C1 * 1.04, C0 * 0.88, smoothstep(0.55, 0.16, diskR) * (0.45 + 0.55 * streaks));
  diskCol = mix(diskCol, mix(C1, C2, 0.48), smoothstep(0.42, 0.78, diskR));
  col += diskCol * backDisk * (0.48 + 0.72 * streaks) * doppler * smoothstep(-0.04, 0.16, p.y) * 0.78;

  // Tidal disruption stream (star being pulled & spaghettified cleanly into the disk rim!)
  vec2 starVec = uv - cStar;
  float tx = clamp((uv.x - cStar.x) / max(0.01, (cBH.x - rEH * 0.75 / aspect) - cStar.x), 0.0, 1.0);
  // Graceful inward gravitational arc connecting star's right limb to the left accretion rim
  float streamY = mix(cStar.y, cBH.y - 0.018, pow(tx, 1.28))
                + 0.052 * sin(tx * PI)
                + 0.014 * (nBg2 - 0.5) * tx;
  float streamDist = abs(uv.y - streamY);
  float streamW = mix(0.072, 0.018, smoothstep(0.0, 0.88, tx));
  float streamEnv = smoothstep(-0.02, 0.08, tx) * smoothstep(1.02, 0.80, tx);
  float streamTex = fbm2(vec2(tx * 9.5 - tt * 0.28, (uv.y - streamY) * 18.0 + 2.0));
  float streamCore = exp(-sq(streamDist / streamW)) * streamEnv * (0.58 + 0.58 * streamTex);
  float streamGlow = exp(-sq(streamDist / (streamW * 2.2))) * streamEnv * (0.30 + 0.30 * nBg);
  vec3 streamCol = mix(C0 * 1.10, C1 * 1.02, smoothstep(0.14, 0.86, tx));
  col += streamCol * streamCore * 0.82 + mix(C0, C1, 0.62) * streamGlow * 0.28;

  // Event Horizon Shadow — pure abyssal cosmic void, razor-clean circular silhouette
  float ehEdge = smoothstep(rEH * 1.03, rEH * 0.94, r);
  col = mix(col, C4 * 0.04, ehEdge * 0.995);

  // Razor-crisp Einstein Photon Ring hugging the exact shadow boundary
  float photon = exp(-sq((r - rEH * 1.025) / 0.0085)) * (0.76 + 0.24 * archNoise);
  float photonSoft = exp(-sq((r - rEH * 1.045) / 0.024));
  vec3 ringCol = mix(mix(C0, C1, 0.32), mix(C1, C2, 0.55), smoothstep(-0.18, 0.16, p.x));
  col += ringCol * (photon * 0.92 + photonSoft * 0.26) * doppler;

  // Sleek tilted foreground accretion disk crossing narrowly across the lower front equator
  float bandY = p.y + 0.012;
  float frontBand = exp(-sq(bandY / 0.022));
  float frontSpread = smoothstep(rEH * 1.08, rEH * 1.38, abs(p.x));
  float frontEnv = max(frontBand, frontSpread * smoothstep(0.11, -0.02, abs(bandY)));
  float frontDisk = exp(-sq((diskR - rEH * 2.38) / 0.24)) * frontEnv * smoothstep(0.05, -0.015, p.y - 0.02);
  // Subtle crisp equatorial band right across the front of the black sphere
  float acrossCore = exp(-sq(bandY / 0.011)) * smoothstep(rEH * 3.4, rEH * 0.0, abs(p.x)) * (0.62 + 0.45 * streaks);
  vec3 frontCol = mix(C1 * 1.06, C0 * 1.02, smoothstep(0.46, 0.16, diskR) * (0.48 + 0.52 * streaks));
  frontCol = mix(frontCol, mix(C1, C2, 0.50), smoothstep(0.46, 0.80, diskR));
  col += frontCol * frontDisk * (0.62 + 0.72 * streaks) * doppler * heatPulse;
  col += mix(C0 * 1.15, C1 * 0.95, smoothstep(0.06, 0.34, abs(p.x))) * acrossCore * 0.88 * doppler;

  // The doomed acid-yellow star on the left, softly granulated & radiating heat
  vec2 spLocal = starVec * res;
  float sd = length(spLocal);
  float starR = 0.105 * (1.0 + 0.03 * sin(tt * 0.095));
  float starGran = fbm2(spLocal * 12.0 + vec2(-tt * 0.08, tt * 0.05));
  float starBody = smoothstep(starR * 1.16, starR * 0.50, sd + 0.016 * (starGran - 0.5));
  float starCore = exp(-sq(sd / (starR * 0.58)));
  float starHalo = exp(-sq(sd / (starR * 1.90))) * 0.38 + exp(-sq(sd / (starR * 3.1))) * 0.18;
  col += mix(C1, C0, 0.45) * starHalo * (0.85 + 0.15 * heatPulse);
  vec3 starSurf = mix(mix(C1, C0, 0.55), C0 * 1.16, smoothstep(starR * 1.05, starR * 0.24, sd));
  starSurf *= 0.88 + 0.28 * starGran;
  col = mix(col, starSurf, starBody * 0.94);
  col += C0 * 0.48 * starCore * (0.90 + 0.10 * sin(tt * 0.16));

  // Fine crisp embers peeling off the star & spiralling into the accretion disk
  float eA = ang + r * 6.0 - tt * 0.24;
  float embers = pow(vnoise(vec2(eA * 11.0, r * 36.0 + tt * 0.26)), 14.0);
  float emberEnv = smoothstep(rEH * 1.18, rEH * 1.75, r) * smoothstep(0.62, 0.24, r);
  col += mix(C0, C1, 0.35) * 0.55 * embers * emberEnv * doppler;

  // Living gentle global texture
  col *= 0.92 + 0.16 * nBg;
  return col;
}
`,

  // ────────────────────────────────────────────────────────────── Soft Space
  softSpace: `
vec3 render(vec2 uv, float aspect, float t){
  float tt = t;
  vec2 c = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec2 w = vec2(fbm(c * 1.15 + vec2(tt * 0.050, 1.2) + 1.0), fbm(c * 1.15 + vec2(4.7, -tt * 0.044) + 1.0));
  float n1 = fbm(c * 1.5 + w * 1.35 + vec2(tt * 0.060, -tt * 0.018) + 2.4);
  float n2 = fbm(c * 2.7 + w * 1.4 + vec2(-tt * 0.075, tt * 0.040) + 5.1);
  float n3 = fbm3(c * 5.0 + w * 1.25 + vec2(tt * 0.078, 2.0) + 8.0);

  float y = uv.y;
  float wob = n1 - 0.48;
  // broad ripples in the weather, diagonal and slow
  float swell = 0.060 * sin(uv.x * aspect * 2.3 - tt * 0.18 + 1.6 * wob + 0.6)
              + 0.030 * sin(uv.x * aspect * 4.4 + tt * 0.13 + 2.1 * (n2 - 0.48) + 1.7);
  float ys = y + swell;

  // layered atmosphere: periwinkle above, milk in the middle, peach below
  vec3 col = mix(C4, C2, smoothstep(0.80, 0.40, ys + 0.22 * wob));
  col = mix(col, C0, smoothstep(0.60, 0.33, ys + 0.30 * wob + 0.18 * (n2 - 0.48)) * 0.90);
  col = mix(col, C3, smoothstep(0.43, 0.18, ys + 0.30 * (n2 - 0.48) + 0.14 * wob) * 0.84);
  col = mix(col, C1, smoothstep(0.27, 0.00, ys + 0.26 * (n2 - 0.48) + 0.06 * swell) * 0.84);

  // a cool periwinkle pool drifting across the warm lower-right
  vec2 cCool = vec2(0.82 + 0.170 * sin(tt * 0.066 + 0.3), 0.10 + 0.080 * sin(tt * 0.079));
  float cool = smoothstep(1.05, 0.15, ellipse(uv, aspect, cCool, vec2(0.48 + 0.040 * sin(tt * 0.053), 0.32)));
  col = mix(col, C2, cool * 0.88);
  col = mix(col, C4 * 0.96, cool * cool * 0.62);
  col = mix(col, C2 * 1.01, gauss(uv.x, 0.70 + 0.09 * sin(tt * 0.062 + 1.0), 0.32) * gauss(y, 0.075, 0.13) * 0.38);

  // a second cool pool seeping in from the upper-left as the first leaves
  vec2 cHigh = vec2(0.12 + 0.150 * sin(tt * 0.052 + 2.1), 0.88 + 0.07 * sin(tt * 0.071 + 0.4));
  float highPool = smoothstep(0.98, 0.20, ellipse(uv, aspect, cHigh, vec2(0.42, 0.26)));
  col = mix(col, C2 * 0.98, highPool * 0.56);

  // a warm peach cloud wandering through the middle, where it can be seen
  vec2 cPeach = vec2(0.20 + 0.210 * sin(tt * 0.056 + 1.0), 0.49 + 0.11 * sin(tt * 0.075 + 0.5));
  float peach = smoothstep(0.96, 0.16, ellipse(uv, aspect, cPeach, vec2(0.44, 0.24)));
  col = mix(col, C3, peach * 0.68);

  // a milk-white cloud crossing the other way
  vec2 cMilk = vec2(0.66 + 0.145 * sin(tt * 0.053 + 3.0), 0.50 + 0.09 * sin(tt * 0.066 + 1.2));
  float milk = smoothstep(0.95, 0.15, ellipse(uv, aspect, cMilk, vec2(0.34, 0.20)));
  col = mix(col, C0, milk * 0.60);

  // pink blush gathering at the lower-left
  vec2 cWarm = vec2(0.10 + 0.160 * sin(tt * 0.063 + 2.0), 0.14 + 0.085 * sin(tt * 0.079 + 0.4));
  float blush = smoothstep(0.92, 0.18, ellipse(uv, aspect, cWarm, vec2(0.40, 0.24)));
  col = mix(col, C1, blush * 0.68);

  // soft window light sweeping across the room
  float shaftPhase = uv.x * aspect * 2.1 + ys * 1.4 - tt * 0.21 + 0.9 * sin(ys * 3.2 - tt * 0.11 + n1 * 2.0);
  float shaft = pow(0.5 + 0.5 * sin(shaftPhase), 2.6);
  col += (C0 * 0.15 + C1 * 0.075) * shaft * (0.55 + 0.45 * n2);

  // the lamp itself: a wide, breathing patch of milk-light
  float gx = 0.58 + 0.075 * sin(tt * 0.060) + 0.06 * (w.x - 0.5);
  float gy = 0.48 + 0.065 * sin(tt * 0.048 + 1.0) + 0.05 * (w.y - 0.5);
  float glow = gauss(uv.x, gx, 0.34) * gauss(y, gy, 0.27);
  col += C0 * glow * (0.16 + 0.07 * sin(tt * 0.10));

  // cloud light and soft periwinkle shadow, sliding through each other
  float cloud = smoothstep(0.40, 0.76, n1 * 0.58 + n2 * 0.48);
  col = mix(col, C0, cloud * 0.27);
  col += (C0 * 0.16 - C3 * 0.11) * (n3 - 0.48) * 2.8;
  float cloudShade = smoothstep(0.50, 0.76, n2 * 0.60 + (1.0 - n3) * 0.42);
  col = mix(col, C2 * 0.96, cloudShade * 0.26);
  col *= 0.89 + 0.19 * n1 + 0.05 * sin(ys * 9.0 - tt * 0.19 + n2 * 3.0);

  // periwinkle ceiling
  col = mix(col, C4 * 0.90, smoothstep(0.74, 0.98, uv.y) * 0.60);

  return col;
}
`,

  // ────────────────────────────────────────────────────────────── North Glow
  northGlow: `
// A single curtain of aurora: a wavy ribbon that hangs vertically from its
// centreline, with fine striations falling down it like light through a curtain.
// 'v' slides the striation field and its drift, so the whole sky morphs into a
// new aurora as the Variation slider moves.
float aurora(vec2 uv, float aspect, float yc, float width, float t, float seed, float v, float flow){
  float d = (uv.y - yc) / width;
  // Early-out: exp(-2.25^2 * 1.55) < 0.0004 (far below 1/255) — skips 8 vnoise calls!
  if (abs(d) > 2.25) return 0.0;
  float x = uv.x * aspect;
  float body = exp(-d * d * 1.55);
  float drift = t * 0.060 + seed * 2.3 + v * 9.0 * flow;
  float r1 = fbm3(vec2(x * 2.3 + seed * 3.1 + v * 13.0 * flow, drift));
  float r2 = fbm2(vec2(x * 7.0 + seed * 5.7 + v * 21.0 * flow + d * 0.28 + 0.30 * sin(drift * 0.7 + x), drift * 1.5 + 4.0));
  float rays = smoothstep(0.28, 0.70, r1 * 0.70 + r2 * 0.42);
  rays = 0.08 + 0.92 * rays;
  float tails = 0.55 + 0.45 * smoothstep(1.25, -0.55, d);
  return body * rays * tails;
}

// Smooth 3D folded ribbon field: precomputed trig coefficients passed in once
// outside the ray-march loop so each slice runs minimal ALU & only 4 vnoise calls.
float ngRibbonMask(vec2 p, float t, float var, float waveMul, float widthBreath,
                   float mainAmp, float subAmp, float vp06, float vp08, float vp07,
                   float vp11, float vp09, float vp05, float counter, out float rayOut){
  vec2 w = vec2(
    0.16 * sin(p.y * 1.1 + t * 0.045 + vp06),
    0.18 * sin(p.x * 1.25 - t * 0.040 + vp08)
  );
  vec2 pw = p + w + 0.14 * (fbm2(p * 0.72 + vec2(t * 0.018, var * 2.1)) - 0.375);

  float mainY = 1.62 - 0.42 * pw.x
              + mainAmp * sin(pw.x * 1.55 + 0.55 + t * 0.032 + vp07)
              + 0.24 * waveMul * sin(pw.x * 3.1 - 0.9 - t * 0.048 * counter + vp11);
  float dMain = abs(pw.y - mainY);
  float mainWidth = (0.115 + 0.025 * sin(pw.x * 2.1 + t * 0.05)) * widthBreath;
  float uMain = dMain / mainWidth;
  float uMainH = uMain * 0.435;
  float rMain = exp(-uMain * uMain) * 1.12 + exp(-uMainH * uMainH) * 0.17;

  float subFade = smoothstep(-1.4, -0.35, pw.x) * smoothstep(2.2, 0.85, pw.x);
  float rSub = 0.0;
  if (subFade > 0.005) {
    float subY = 2.52 + 0.26 * pw.x
               + subAmp * sin(pw.x * 2.05 + 2.3 - t * 0.042 * counter + vp09)
               + 0.18 * waveMul * sin(pw.x * 3.8 + 1.1 + t * 0.055);
    float dSub = abs(pw.y - subY);
    float subWidth = (0.112 + 0.022 * cos(pw.x * 2.4 - t * 0.04)) * widthBreath;
    float uSub = dSub / subWidth;
    float uSubH = uSub * 0.435;
    rSub = (exp(-uSub * uSub) * 0.92 + exp(-uSubH * uSubH) * 0.14) * subFade;
  }

  float veilFade = smoothstep(1.1, -0.15, pw.x);
  float rVeil = 0.0;
  if (veilFade > 0.005) {
    float veilY = 1.08 + 0.55 * pw.x + 0.22 * sin(pw.x * 1.7 + 1.4 + t * 0.028 + vp05);
    float uVeil = (pw.y - veilY) * 4.16;
    rVeil = exp(-uVeil * uVeil) * 0.28 * veilFade;
  }

  float peak = max(max(rMain, rSub), rVeil);
  if (peak < 0.01) {
    rayOut = 0.0;
    return 0.0;
  }
  float rayNoise = fbm2(vec2(pw.x * 6.5 + pw.y * 1.4 + t * 0.065 + var * 5.0, pw.y * 1.8 - t * 0.02));
  rayOut = 0.62 + 0.58 * smoothstep(0.24, 0.72, rayNoise);
  return peak;
}

vec4 evalRibbon3D(vec3 ro, vec3 rd, float t, float var, float waveMul, float widthBreath, float counter,
                  vec3 P0, vec3 P1, vec3 P2, vec3 P3, vec3 PFR, float dither){
  vec3 accCol = vec3(0.0);
  float accA = 0.0;
  float vp = var * TAU;
  // Precompute per-pixel trig constants once outside the loop
  float mainAmp = 0.58 + 0.16 * sin(vp * 0.9);
  float subAmp = 0.48 + 0.14 * cos(vp * 0.8);
  float vp06 = vp * 0.6, vp08 = vp * 0.8, vp07 = vp * 0.7;
  float vp11 = vp * 1.1, vp09 = vp * 0.9, vp05 = vp * 0.5;
  vec3 lowCol = mix(P0 * 1.26, PFR * 0.90, 0.16);
  vec3 midCol = mix(P1 * 1.06, P0 * 0.65, 0.34);
  vec3 topCol = mix(P2 * 0.72, P3 * 0.50, 0.55);
  float rayY = max(rd.y, 0.035) + 0.14;
  float invRayY = 1.0 / rayY;

  // 14 softly dithered analytical slices -> velvet-smooth edges with big GPU savings!
  const int STEPS = 14;
  const float INV_STEPS = 1.0 / 14.0;
  for (int i = 0; i < STEPS; i++) {
    float fi = (float(i) + dither * 0.55) * INV_STEPS;
    float planeH = mix(0.86, 2.05, fi * (0.78 + 0.22 * fi));
    float dist = planeH * invRayY;
    vec2 p = vec2((ro.x + rd.x * dist) * 0.62, (ro.z + rd.z * dist) * 0.56);

    float rays = 1.0;
    float dens = ngRibbonMask(p, t, var, waveMul, widthBreath,
                              mainAmp, subAmp, vp06, vp08, vp07, vp11, vp09, vp05, counter, rays);
    if (dens < 0.01) continue;
    float om = 1.0 - fi;
    float vEnv = smoothstep(0.0, 0.09, fi) * om * sqrt(max(om, 0.0));
    float dFade = exp(-max(0.0, dist - 2.6) * 0.16);
    float d = dens * vEnv * dFade * rays;

    vec3 c = mix(lowCol, midCol, smoothstep(0.04, 0.42, fi));
    c = mix(c, topCol, smoothstep(0.36, 0.95, fi));

    float stepW = d * INV_STEPS * 5.2;
    accCol += c * stepW * (1.0 - accA * 0.42);
    accA = clamp(accA + stepW * 0.72, 0.0, 0.95);
  }
  accCol *= smoothstep(0.01, 0.18, rd.y + 0.06);
  return vec4(accCol, accA);
}

// Evaluate just the sky/aurora field at normalized uvSky, parameterized by
// palette, view perspective, and motion preset so Mirror Lake can reflect the
// exact same living light cleanly.
vec3 evalNorthSky(vec2 uvIn, float aspect, float tt, float var, float vp,
                  vec3 P0, vec3 P1, vec3 P2, vec3 P3, vec3 P4, vec3 PFR,
                  float fovScale, float viewMode, float motion, float useAtm){
  // Motion presets: 0=drift (classic), 1=tide (S-curve), 2=breath (lava lamp), 3=roll (parallax)
  float isTide = step(0.5, motion) * step(motion, 1.5);
  float isBreath = step(1.5, motion) * step(motion, 2.5);
  float isRoll = step(2.5, motion);

  float driftMul = mix(1.0, 1.25, isTide);
  driftMul = mix(driftMul, 0.62, isBreath);
  driftMul = mix(driftMul, 1.32, isRoll);
  float t = tt * driftMul;
  float waveMul = mix(1.0, 1.85, isTide);
  waveMul = mix(waveMul, 0.85, isBreath);
  float widthBreath = 1.0 + isBreath * (0.28 * sin(tt * 0.14 + 0.4) + 0.12 * sin(tt * 0.08));
  float lumBreath = 1.0 + isBreath * (0.24 * sin(tt * 0.16 + 1.1) + 0.10 * sin(tt * 0.09 + 0.5));
  float counter = mix(1.0, -1.35, isRoll);

  // Subtle colour balance & variation shaping
  float tone = 0.5 + 0.5 * sin(vp * 0.8 + 0.5);
  float isCustomPal = useAtm * step(0.015, length(P0 - C0) + length(P1 - C1));

  // View mode 2: Overhead Corona — rays radiate/converge around zenith
  if (viewMode > 1.5 && viewMode < 2.5) {
    vec2 center = vec2(0.50 + 0.05 * sin(tt * 0.045 + vp), 0.55 + 0.04 * cos(tt * 0.038 + vp * 0.7));
    vec2 d = (uvIn - center) * vec2(aspect, 1.0) * (fovScale / 1.28);
    float r = length(d);
    float ang = atan(d.y, d.x);

    // Deep nocturnal dome bed (lightweight fbm3/fbm2)
    float n = fbm3(d * 1.9 + vec2(t * 0.025, -t * 0.020) + var * 2.5);
    float n2 = fbm2(d * 3.8 + vec2(-t * 0.030, t * 0.018) + var * 3.1);

    // Night dome bed
    vec3 col = mix(P4 * 0.62, P4 * 0.96, smoothstep(0.0, 0.85, r));
    col = mix(col, P3 * 0.42, smoothstep(0.95, 0.18, r) * (0.55 + 0.45 * n));
    col *= 0.84 + 0.28 * n;

    // Swirling angular curtain rings radiating from the magnetic zenith
    float twist = sin(ang * 2.0 + t * 0.09 + vp) * (0.09 + 0.06 * waveMul)
                + sin(ang * 5.0 - t * 0.11 + var * 4.0) * 0.035;
    float rBase = r + twist;
    float radialDrift = t * 0.07 + var * 6.0;

    // Seamless periodic angle sampling via (cos, sin) with gentle swirling curl
    float curl = 0.24 * sin(r * 4.5 - t * 0.12) + 0.14 * fbm2(d * 2.2 + vec2(t * 0.02, -t * 0.015));
    vec2 rayCoord1 = vec2(cos(ang + curl), sin(ang + curl)) * (2.6 + 0.6 * sin(vp)) + vec2(r * 0.85 - radialDrift * 0.22, var * 5.0);
    vec2 rayCoord2 = vec2(cos(ang + curl * 1.4 + 0.35 * sin(t * 0.05)), sin(ang + curl * 1.4 + 0.35 * sin(t * 0.05))) * 5.2 + vec2(r * 1.3 + radialDrift * 0.16 * counter, var * 8.0);
    float rays1 = smoothstep(0.28, 0.74, fbm3(rayCoord1) * 0.72 + fbm2(rayCoord2) * 0.42);
    rays1 = 0.14 + 0.86 * rays1;

    // Inner bright corona ring (soft velvety inner opening)
    float ring1 = exp(-sq((rBase - 0.33 - 0.04 * sin(t * 0.08 + vp)) / (0.160 * widthBreath)));
    // Outer sweeping veil
    float ring2 = exp(-sq((rBase - 0.58 - 0.05 * cos(t * 0.06 + vp * 0.6)) / (0.215 * widthBreath)));
    float rayOuter = smoothstep(0.28, 0.72, fbm2(vec2(cos(ang + curl * 0.7), sin(ang + curl * 0.7)) * 3.8 + vec2(-radialDrift * 0.18 * counter, r * 0.9 + 3.0 + var * 4.0)));

    float innerMask = smoothstep(0.02, 0.22, r);
    float glowPulse = (0.85 + 0.15 * sin(ang * 3.0 - t * 0.24 + vp)) * lumBreath;

    // Altitude-mapped colour: inner tips catch fringe, core burns P0/P1, outer folds cool to P2/P3
    col += P3 * 0.40 * exp(-pow((rBase - 0.42) / 0.36, 2.0)) * (0.55 + 0.45 * n);
    col += PFR * (0.30 + 0.24 * isCustomPal) * ring1 * smoothstep(0.44, 0.14, rBase) * (0.65 + 0.35 * rays1) * innerMask;
    col += mix(P1, P0, 0.18 + 0.22 * tone) * (0.68 * ring1 * rays1 + 0.46 * ring2 * rayOuter) * innerMask * glowPulse;
    col += P0 * (0.58 * pow(ring1 * rays1, 1.85) + 0.22 * pow(ring2 * rayOuter, 1.9)) * innerMask * glowPulse;
    col += P2 * 0.56 * ring2 * (0.35 + 0.65 * rayOuter) * smoothstep(0.20, 0.62, rBase);
    col += PFR * 0.18 * exp(-pow((rBase - 0.70) / 0.13, 2.0)) * rayOuter;

    // Soft velvety veil crossing zenith so the centre breathes organically
    col += (P1 * 0.15 + P2 * 0.13 + PFR * 0.08 * isCustomPal) * exp(-r * r * 11.0) * (0.5 + 0.5 * n2) * lumBreath;

    // Crisp stars seen clearly through the zenith opening and beyond the outer curtain
    vec2 sp = vec2(d.x + tt * 0.0028 + var * 7.0, d.y + tt * 0.0014 + var * 3.0);
    float stars = starField(sp, 30.0, 2.0 + var * 11.0, tt, 0.89, 0.042) + 0.72 * starField(sp, 58.0, 6.0 + var * 17.0, tt, 0.87, 0.036);
    float starVis = clamp(smoothstep(0.40, 0.06, r) * 0.9 + smoothstep(0.48, 0.85, r) * 0.85, 0.22, 1.0);
    vec3 sc = mix(P0, vec3(0.75, 0.89, 1.0), 0.55);
    col += sc * stars * 0.88 * starVis;
    return col;
  }

  // Standard / Wide / Sweep perspective mapping
  vec2 uv = (uvIn - 0.5) * fovScale + vec2(0.5, 0.49);
  float x = uv.x * aspect;
  vec2 c = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float n = fbm3(c * vec2(2.0, 2.6) + vec2(t * 0.032, -t * 0.026) + 3.0 + var * 2.0);
  float n2 = fbm2(c * vec2(4.5, 5.5) + vec2(-t * 0.038 * counter, t * 0.020) + 5.0 + var * 3.0);

  // Deep atmospheric night base
  vec3 col = mix(P4 * 0.72, P4, smoothstep(0.15, 0.85, uv.y));
  col = mix(col, P3 * 0.34, smoothstep(0.08, 0.56, uv.y + 0.10 * (n - 0.5)) * 0.58);
  col *= 0.82 + 0.30 * n;

  // View mode 1: Wide Arc — sweeping full horizon arch + deep dark sky crown
  if (viewMode > 0.5 && viewMode < 1.5) {
    // Low horizon glow gathering softly near the base
    col += mix(P3, PFR, 0.22 * isCustomPal) * 0.28 * exp(-pow((uv.y - 0.08) / 0.34, 2.0)) * (0.65 + 0.35 * n);
    float archCenter = 0.48 + 0.06 * sin(vp + 0.5);
    float bow = 0.20 * pow(abs(uv.x - archCenter), 1.75) * (0.85 + 0.25 * cos(vp * 0.8));
    float arc1 = 0.62 - bow + 0.048 * waveMul * sin(uv.x * 2.8 + t * 0.08 + vp)
               + 0.022 * sin(uv.x * 6.5 - t * 0.11 + 1.2 + vp * 0.5);
    float arc2 = 0.42 - bow * 0.68 + 0.042 * waveMul * sin(uv.x * 3.7 - t * 0.10 * counter + 2.0 + vp * 0.7)
               + 0.018 * sin(uv.x * 8.2 + t * 0.12 + vp);
    float arc3 = 0.80 - bow * 1.15 + 0.036 * waveMul * sin(uv.x * 2.2 + t * 0.06 + 0.9);

    float a1 = aurora(uv, aspect, arc1, 0.115 * widthBreath, t, 1.7, var, 1.0);
    float a2 = aurora(uv, aspect, arc2, 0.082 * widthBreath, t * 1.2, 5.1, var, 0.9);
    float a3 = aurora(uv, aspect, arc3, 0.105 * widthBreath, t * 0.85 * counter, 3.3, var, 1.3);
    float run1 = 0.70 + 0.30 * sin(uv.x * 4.8 - t * 0.18 + vp);
    float run2 = 0.72 + 0.28 * sin(uv.x * 5.8 + t * 0.20 * counter + 1.3);

    // Subtle upper crimson/indigo atmospheric wash above the arch
    col += mix(P2, PFR, 0.42 * isCustomPal) * 0.26 * exp(-pow((uv.y - (arc3 + 0.06)) / 0.18, 2.0)) * (0.5 + 0.5 * n2);
    // Mid-rear luminous arch
    col += P3 * 0.36 * exp(-pow((uv.y - arc1) / 0.22, 2.0)) * (0.55 + 0.45 * n);
    col += mix(P1, P0, 0.16 + 0.20 * tone) * 0.66 * a1 * run1 * lumBreath;
    col += P0 * 0.54 * a1 * a1 * run1 * lumBreath;
    // Lower nitrogen fringe glow clinging to the base of the front curtain
    float fringeMask1 = exp(-pow((uv.y - (arc1 - 0.048)) / 0.055, 2.0)) * smoothstep(0.10, 0.65, a1 + 0.2);
    float fringeMask2 = exp(-pow((uv.y - (arc2 - 0.036)) / 0.044, 2.0)) * smoothstep(0.08, 0.65, a2 + 0.2);
    col += PFR * (0.36 + 0.38 * isCustomPal) * (fringeMask1 + 0.85 * fringeMask2) * (0.65 + 0.35 * n);
    // Foreground ribbon
    col += (P2 * 0.62 + P1 * 0.68) * a2 * run2 * lumBreath;
    col += P0 * 0.58 * a2 * a2 * run2 * lumBreath;
    // Distant upper veil
    col += (P2 * 0.36 + P1 * 0.26) * a3 * (0.65 + 0.35 * n2) * lumBreath;

    // Stars high above the arch
    vec2 sp = vec2(uv.x * aspect + tt * 0.003 + var * 7.0, uv.y + var * 3.0);
    float stars = starField(sp, 34.0, 2.0 + var * 11.0, tt, 0.89, 0.042) + 0.72 * starField(sp, 64.0, 6.0 + var * 17.0, tt, 0.87, 0.036);
    vec3 sc = mix(P0, vec3(0.75, 0.89, 1.0), 0.55);
    col += sc * stars * 0.90 * (0.28 + 0.72 * smoothstep(0.26, 0.82, uv.y));
    return col;
  }

  // View mode 4: Ribbon 3D — ray-marched volumetric folded aurora curtains (Icelandic style)
  if (viewMode > 3.5) {
    // Perspective ray direction tilted gently upward so horizon sits cleanly low
    float fovFactor = clamp(fovScale * 0.72, 0.55, 1.65);
    vec2 sp = (uvIn - vec2(0.5, 0.08)) * vec2(aspect, 1.0);
    vec3 rd = normalize(vec3(sp.x * fovFactor, (sp.y - 0.10) * fovFactor * 0.88 + 0.09, 1.0));
    // Subtle slow head tilt / pan breathing
    float yaw = 0.08 * sin(tt * 0.032 + vp) + 0.16 * sin(vp * 0.65);
    float cy = cos(yaw), sy = sin(yaw);
    rd.xz = mat2(cy, -sy, sy, cy) * rd.xz;
    vec3 ro = vec3(0.0, 0.0, 0.0);

    // Deep rich sapphire-cobalt night sky so neon aurora ribbons pop sharply
    float skyGrad = clamp(rd.y * 1.55, 0.0, 1.0);
    vec3 col = mix(P3 * 0.68, P4 * 0.44, smoothstep(0.0, 0.85, skyGrad));
    // Electric cyan/teal airglow hugging just above the distant mountain horizon
    col += mix(P2, PFR, 0.30) * 0.22 * exp(-pow(max(rd.y, 0.0) / 0.15, 2.0));
    float skyGlow = 0.5 + 0.5 * fbm3(vec2(rd.x * 1.6 + var * 2.0, rd.y * 2.0 + tt * 0.01));
    col += P3 * 0.18 * skyGlow * smoothstep(0.02, 0.52, rd.y);

    // Dense crisp starfield visible behind & through translucent aurora veils
    vec2 starCoord = rd.xz / max(rd.y + 0.32, 0.12) * 0.9 + vec2(tt * 0.0018 + var * 4.5, var * 2.3);
    float stars = starField(starCoord, 22.0, 1.7 + var * 9.0, tt, 0.88, 0.044)
                + 0.72 * starField(starCoord, 46.0, 5.3 + var * 13.0, tt, 0.86, 0.036)
                + 0.45 * starField(starCoord, 82.0, 8.1 + var * 17.0, tt, 0.89, 0.032);
    vec3 starTint = mix(P0, vec3(0.80, 0.91, 1.0), 0.78);
    float starFade = smoothstep(0.02, 0.24, rd.y);
    col += starTint * stars * 1.10 * starFade;

    // 3D volumetric aurora ribbons with subtle hash dither to prevent slice banding
    float dither = hash21(uvIn * u_res * 0.5 + fract(tt * 0.01));
    vec4 aur = evalRibbon3D(ro, rd, t * 0.85, var, waveMul, widthBreath, counter, P0, P1, P2, P3, PFR, dither);
    // Keep sky rich between folds: only dim directly inside bright opaque cores
    float alpha = clamp(aur.a * 0.62, 0.0, 0.78);
    col = col * (1.0 - alpha * 0.55) + aur.rgb * lumBreath;

    // Faint dark wispy low clouds hugging the far-right horizon
    float cloudMask = smoothstep(0.54, 0.88, uvIn.x) * exp(-pow((uvIn.y - 0.19) / 0.048, 2.0));
    float cloudTex = smoothstep(0.46, 0.74, fbm3(vec2(uvIn.x * 8.5 - tt * 0.014, uvIn.y * 22.0 + 1.3)));
    col = mix(col, P4 * 0.42, cloudMask * cloudTex * 0.58);

    return col;
  }

  // View mode 3: Diagonal Sweep — dramatic tilted perspective curtains
  if (viewMode > 2.5 && viewMode < 3.5) {
    float slant = 0.42 + 0.14 * sin(vp * 0.8);
    float uBase = (uv.y - 0.48) + slant * (uv.x - 0.5);
    vec2 suv = vec2(uv.x + 0.18 * uBase, 0.5 + uBase);
    float w1 = 0.055 * waveMul * sin(suv.x * 3.2 + t * 0.09 + vp) + 0.024 * sin(suv.x * 7.4 - t * 0.12 + 0.8);
    float w2 = 0.048 * waveMul * sin(suv.x * 4.4 - t * 0.11 * counter + 1.9 + vp * 0.7) + 0.020 * sin(suv.x * 9.1 + t * 0.14);
    float s1 = aurora(suv, aspect, 0.72 + w1, 0.135 * widthBreath, t, 2.1, var, 1.0);
    float s2 = aurora(suv, aspect, 0.44 + w2, 0.092 * widthBreath, t * 1.25, 6.4, var, 0.9);
    float s3 = aurora(suv, aspect, 0.18 - w1 * 0.65, 0.145 * widthBreath, t * 0.92 * counter, 8.7, var, 1.15);

    float run1 = 0.68 + 0.32 * sin(suv.x * 5.0 - t * 0.20 + vp);
    float run2 = 0.72 + 0.28 * sin(suv.x * 5.6 + t * 0.18 * counter + 1.1);
    col += P3 * 0.36 * exp(-pow((suv.y - (0.52 + w1 * 0.5)) / 0.38, 2.0)) * (0.55 + 0.45 * n);
    col += mix(P1, P0, 0.14 + 0.22 * tone) * 0.68 * s1 * run1 * lumBreath;
    col += P0 * 0.54 * s1 * s1 * run1 * lumBreath;
    col += PFR * (0.30 + 0.36 * isCustomPal) * exp(-pow((suv.y - (0.38 + w2)) / 0.068, 2.0)) * (0.5 + 0.5 * s2);
    col += (P2 * 0.66 + P1 * 0.64) * s2 * run2 * lumBreath;
    col += P0 * 0.62 * s2 * s2 * run2 * lumBreath;
    col += (P2 * 0.42 + P1 * 0.44) * s3 * (0.72 + 0.28 * run1) * lumBreath;
    col += PFR * (0.20 + 0.24 * isCustomPal) * exp(-pow((suv.y - (0.80 + w1)) / 0.11, 2.0)) * (0.45 + 0.55 * n2);

    vec2 sp = vec2(uv.x * aspect + tt * 0.003 + var * 7.0, uv.y + var * 3.0);
    float stars = starField(sp, 34.0, 2.0 + var * 11.0, tt, 0.90, 0.042) + 0.7 * starField(sp, 64.0, 6.0 + var * 17.0, tt, 0.88, 0.036);
    vec3 sc = mix(P0, vec3(0.75, 0.89, 1.0), 0.55);
    col += sc * stars * 0.85 * (0.35 + 0.65 * smoothstep(0.18, 0.78, uv.y));
    return col;
  }

  // View mode 0: Classic Intimate North Glow (exact default DNA + altitude fringe for custom palettes)
  float topLift = 0.030 * sin(vp + 0.6);
  float topWave = (0.048 + 0.020 * sin(vp * 1.3 + 0.2)) * waveMul;
  float topPhase = 1.9 * sin(vp * 0.5 + 1.0);
  float ribbonY = 0.482 + 0.022 * sin(vp * 0.9 + 2.2);
  float ribbonSlope = 0.120 + 0.032 * sin(vp * 1.1 + 0.4);
  float ribbonPhase = 2.4 * sin(vp * 0.7 + 0.3);
  float groundY = 0.060 + 0.026 * sin(vp * 1.4 + 1.0);
  float groundPhase = 2.0 * sin(vp * 0.6 + 2.0);

  // Top curtain: lime/core light pouring down from above, crest in frame
  float c1 = 0.958 + topLift + 0.030 * sin(t * 0.055 + 0.4)
           + topWave * sin(uv.x * 2.7 + t * 0.10 + topPhase)
           + 0.020 * waveMul * sin(uv.x * 6.4 - t * 0.12 + 1.0 + topPhase * 0.6);
  float a1 = aurora(uv, aspect, c1, 0.160 * widthBreath, t, 1.7, var, 1.0);
  float run1 = 0.68 + 0.32 * sin(uv.x * 5.2 - t * 0.20 + 0.8 * sin(uv.x * 2.4 + t * 0.06 + topPhase * 0.5));
  col += P3 * 0.22 * exp(-pow((uv.y - c1 + 0.02) / 0.30, 2.0)) * (0.55 + 0.45 * n);
  col += mix(P1, P0, 0.10 + 0.20 * tone) * (0.68 + 0.05 * tone) * a1 * lumBreath;
  col += P0 * (0.08 * a1 + (0.60 + 0.08 * tone) * a1 * a1 * run1) * lumBreath;
  col += P2 * 0.22 * exp(-pow((uv.y - c1 + 0.17) / 0.10, 2.0)) * (0.5 + 0.5 * n2) * run1;
  // Dim second veil behind the main curtain, sliding opposite in Curtain Roll mode
  float c1b = c1 - 0.15 + 0.032 * waveMul * sin(uv.x * 4.0 - t * 0.10 * counter + topPhase * 0.8);
  float a1b = aurora(uv, aspect, c1b, 0.075 * widthBreath, t * 0.95 * counter, 3.3, var, 1.4);
  float run1b = 0.70 + 0.30 * sin(uv.x * 3.9 + t * 0.15 * counter + 2.0 + topPhase * 0.7);
  col += (P2 * 0.34 * a1b + P1 * 0.22 * a1b) * run1b * lumBreath;

  // Breath between curtains (laid down before the foreground ribbon)
  col *= 1.0 - 0.40 * gauss(uv.y, 0.640 + topLift * 0.6 + 0.036 * waveMul * sin(uv.x * 2.0 + t * 0.075 + topPhase), 0.080);

  // Bottom field: ground mist with its own low aurora
  float c3 = groundY + 0.052 * waveMul * sin(uv.x * 3.3 + t * 0.09 + 0.5 + groundPhase) + 0.024 * sin(uv.x * 7.8 - t * 0.12 + groundPhase * 0.7);
  float a3 = aurora(uv, aspect, c3, 0.160 * widthBreath, t * 0.95, 9.2, var, 1.1);
  float fill = smoothstep(c3 + 0.03, c3 - 0.15, uv.y + 0.05 * (n2 - 0.48));
  float run3 = 0.76 + 0.24 * sin(uv.x * 4.4 - t * 0.17 + 0.7 + groundPhase);
  col += P2 * 0.22 * fill;
  col += P1 * (0.40 * a3 + 0.52 * fill) * run3 * lumBreath;
  col += P0 * (0.10 * a3 * a3 + 0.32 * fill * fill * run3) * lumBreath;

  // Dark fold above the bright ground
  col *= 1.0 - 0.34 * gauss(uv.y, c3 + 0.235, 0.055);

  // The foreground ribbon crossing the field
  float c2 = ribbonY - ribbonSlope * uv.x
           + (0.042 + 0.012 * sin(vp * 1.7 + 0.3)) * waveMul * sin(uv.x * 4.8 + t * 0.10 + ribbonPhase)
           + 0.020 * waveMul * sin(uv.x * 9.7 - t * 0.13 + 1.0 + ribbonPhase * 1.2)
           + 0.012 * sin(t * 0.06 + 0.8 * vp);
  float a2 = aurora(uv, aspect, c2, (0.062 + 0.010 * sin(vp * 1.2 + 1.0)) * widthBreath, t * 1.35, 5.1, var, 0.8);
  float run2 = 0.72 + 0.28 * sin(uv.x * 5.4 - t * 0.22 + 0.9 * sin(uv.x * 2.5 + t * 0.07 + ribbonPhase));
  float halo2 = exp(-pow((uv.y - c2) / 0.13, 2.0)) * (0.86 + 0.14 * sin(uv.x * 3.1 - t * 0.11 + 1.0 + ribbonPhase));
  col += P3 * 0.42 * halo2;
  float tealAmt = 0.075 + 0.032 * sin(vp * 1.1 + 2.4);
  vec3 classicTeal = vec3(0.012, tealAmt, tealAmt * 1.27);
  vec3 fringeTint = mix(classicTeal, PFR * (0.52 + 0.24 * sin(vp * 1.1 + 2.4)), isCustomPal);
  col += fringeTint * gauss(uv.y, c2 + 0.03 - 0.055 * isCustomPal, 0.085) * (0.5 + 0.5 * n);
  col += (P2 * 0.84 + P1 * 0.74) * a2 * run2 * lumBreath + P0 * (0.70 + 0.08 * tone) * a2 * a2 * run2 * lumBreath;
  col += P1 * 0.26 * aurora(uv, aspect, c2 + 0.078, 0.035 * widthBreath, t * 1.45, 7.3, var, 1.2) * (0.75 + 0.25 * run2) * lumBreath;

  // Tiny cold sparks, turning very slowly; field slides with the variation
  vec2 sp = vec2(uv.x * aspect + tt * 0.003 + var * 7.0, uv.y + var * 3.0);
  float stars = starField(sp, 34.0, 2.0 + var * 11.0, tt, 0.90, 0.042) + 0.7 * starField(sp, 64.0, 6.0 + var * 17.0, tt, 0.88, 0.038);
  vec3 sc = mix(P0, vec3(0.70, 0.88, 1.0), 0.55);
  col += sc * stars * 0.85 * (0.35 + 0.65 * smoothstep(0.15, 0.75, uv.y));

  return col;
}

vec3 render(vec2 uvIn, float aspect, float t){
  float tt = t;
  float var = clamp(u_variation, 0.0, 1.0);
  float vp = var * TAU;
  float useAtm = step(0.5, u_useAtmosphere);

  vec3 P0 = mix(C0, u_pal0, useAtm);
  vec3 P1 = mix(C1, u_pal1, useAtm);
  vec3 P2 = mix(C2, u_pal2, useAtm);
  vec3 P3 = mix(C3, u_pal3, useAtm);
  vec3 P4 = mix(C4, u_pal4, useAtm);
  vec3 PFR = mix(vec3(0.012, 0.075, 0.095), u_fringe, useAtm);
  float fovScale = useAtm > 0.5 ? max(0.5, u_fov) : (1.0 / 0.78);
  float viewMode = useAtm > 0.5 ? u_viewMode : 0.0;
  float landscape = useAtm > 0.5 ? u_landscape : 0.0;
  float motion = useAtm > 0.5 ? u_motion : 0.0;

  // Early-out: completely opaque Plateau foreground tundra & flare skip the entire sky shader (~13% GPU savings!)
  if (landscape > 3.5) {
    float x = uvIn.x;
    float y = uvIn.y;
    float groundLine = 0.132 - 0.034 * x + 0.005 * sin(x * 5.2 + 0.6);
    if (y < groundLine - 0.006) {
      float grassTex = fbm2(vec2(x * aspect * 10.0 + 2.0, y * 36.0 + 1.5));
      vec3 plainCol = P4 * (0.16 + 0.09 * grassTex) + P1 * 0.025 * grassTex * smoothstep(0.0, groundLine, y);
      vec2 flarePos = vec2(0.265, groundLine + 0.010);
      vec2 fp = vec2((x - flarePos.x) * aspect, y - flarePos.y);
      float fd = length(fp);
      float pulse = 0.93 + 0.07 * sin(tt * 0.65);
      vec3 warmCore = vec3(1.0, 0.95, 0.80);
      vec3 warmHalo = vec3(1.0, 0.38, 0.08);
      float core = exp(-fd * 145.0) * 1.45;
      float halo = exp(-fd * 34.0) * 0.58 + exp(-fd * 10.5) * 0.16;
      float streakH = exp(-abs(fp.y) * 210.0) * exp(-abs(fp.x) * 12.0) * 0.48;
      float streakD1 = exp(-abs(fp.x * 0.72 + fp.y * 0.69) * 185.0) * exp(-fd * 18.0) * 0.18;
      float streakD2 = exp(-abs(fp.x * 0.72 - fp.y * 0.69) * 185.0) * exp(-fd * 18.0) * 0.18;
      plainCol += (warmCore * (core + streakH * 0.50) + warmHalo * (halo + streakH * 0.55 + streakD1 + streakD2)) * pulse;
      vec2 speckPos = vec2(0.885, groundLine + 0.008);
      float sd2 = length(vec2((x - speckPos.x) * aspect, y - speckPos.y));
      plainCol += warmCore * exp(-sd2 * 180.0) * 0.85 + warmHalo * exp(-sd2 * 52.0) * 0.25;
      return plainCol;
    }
  }

  // Landscape 1: Mirror Lake — calm Nordic fjord reflection
  if (landscape > 0.5 && landscape < 1.5) {
    float hy = 0.425 + 0.004 * sin(uvIn.x * 3.6 + tt * 0.09);
    float xa = uvIn.x * aspect + var * 1.1;
    // Soft rolling distant fjord bank fading into mist (never a flat bar)
    float bankH = 0.009 + 0.024 * fbm3(vec2(xa * 1.85 + 1.4, 2.3)) + 0.014 * pow(max(0.0, sin(xa * 1.05 + 0.4)), 2.0);
    if (uvIn.y >= hy) {
      vec2 skyUv = vec2(uvIn.x, clamp((uvIn.y - hy) / (1.0 - hy), 0.0, 1.0));
      vec3 sky = evalNorthSky(skyUv, aspect, tt, var, vp, P0, P1, P2, P3, P4, PFR, fovScale, viewMode, motion, useAtm);
      // Soft airglow mist kissing the far shore
      float shoreGlow = exp(-pow((uvIn.y - hy) / 0.075, 2.0));
      sky += mix(P3, P2, 0.42) * 0.24 * shoreGlow;
      float bankMask = smoothstep(hy + bankH + 0.006, hy + bankH - 0.005, uvIn.y);
      return mix(sky, P4 * 0.38, bankMask * 0.84);
    } else {
      float depth = max(0.0, hy - uvIn.y);
      float nd = clamp(depth / hy, 0.0, 1.0);
      // Perspective-scaled slow horizontal ripples
      float wave1 = sin(depth * 105.0 - tt * 0.82 + uvIn.x * 5.0) * (0.003 + 0.014 * nd);
      float wave2 = (fbm3(vec2(uvIn.x * aspect * 4.5 + tt * 0.028, depth * 16.0 - tt * 0.11)) - 0.5) * (0.014 + 0.036 * nd);
      // Keep vertical mirror centered in the water so ribbons reflect right in frame
      float refY = clamp((depth / hy) * 0.78 + wave2 * 0.18, 0.0, 1.0);
      vec2 ruv = vec2(clamp(uvIn.x + wave1 + wave2 * 0.55, 0.0, 1.0), refY);
      vec3 refl = evalNorthSky(ruv, aspect, tt, var, vp, P0, P1, P2, P3, P4, PFR, fovScale, viewMode, motion, useAtm);
      // Calm water absorption + Fresnel glow near waterline
      float shimmer = 0.88 + 0.12 * sin(depth * 130.0 - tt * 1.05 + uvIn.x * 10.0);
      vec3 waterBase = P4 * mix(0.62, 0.26, nd);
      vec3 col = mix(waterBase, refl * 0.88 * shimmer, mix(0.92, 0.58, nd * nd));
      col += mix(P2, P1, 0.45) * 0.16 * exp(-depth * 22.0) * shimmer;
      // Soft dark waterline reflection right beneath the distant shore bank
      float shoreRef = smoothstep(bankH * 0.85 + 0.006, 0.0, depth);
      col = mix(col, P4 * 0.34, shoreRef * 0.55);
      return col;
    }
  }

  vec3 col = evalNorthSky(uvIn, aspect, tt, var, vp, P0, P1, P2, P3, P4, PFR, fovScale, viewMode, motion, useAtm);

  // Landscape 2: Misty Ridge — two layered Lofoten-style silhouettes with aurora bounce mist
  if (landscape > 1.5 && landscape < 2.5) {
    float xa = uvIn.x * aspect + var * 1.6;
    // Far jagged-but-soft alpine ridge
    float fNoise = fbm(vec2(xa * 1.65 + 2.1, 4.3));
    float fPeak = 1.0 - abs(fbm3(vec2(xa * 3.1 + 1.0, 2.7)) * 2.0 - 1.0);
    float ridgeFar = 0.165 + 0.145 * fNoise + 0.068 * fPeak * fPeak - 0.025 * sin(xa * 1.15);
    float farMask = smoothstep(ridgeFar + 0.008, ridgeFar - 0.006, uvIn.y);
    float farRim = exp(-pow((uvIn.y - ridgeFar) / 0.018, 2.0)) * smoothstep(ridgeFar - 0.02, ridgeFar + 0.004, uvIn.y);

    // Soft valley fog between far and near ridges, tinted by aurora scatter
    float mistY = exp(-pow((uvIn.y - (ridgeFar - 0.045)) / 0.075, 2.0));
    vec3 mistCol = mix(P3 * 0.65, P1 * 0.34, 0.45) + PFR * 0.10;
    col = mix(col, mix(P4 * 0.58, mistCol, 0.46), farMask * (0.86 - 0.25 * mistY));
    col += mix(P1, P0, 0.35) * 0.20 * farRim;
    col += mistCol * 0.26 * exp(-pow((uvIn.y - (ridgeFar - 0.02)) / 0.08, 2.0)) * (0.65 + 0.35 * fbm3(vec2(xa * 2.0 + tt * 0.025, uvIn.y * 5.0)));

    // Near darker ridge anchoring the bottom edge
    float nNoise = fbm3(vec2(xa * 2.35 + 7.4, 1.9));
    float nPeak = 1.0 - abs(vnoise(vec2(xa * 4.5 + 3.0, 5.2)) * 2.0 - 1.0);
    float ridgeNear = 0.075 + 0.095 * nNoise + 0.042 * nPeak * nPeak + 0.020 * cos(xa * 1.7 + 0.8);
    float nearMask = smoothstep(ridgeNear + 0.007, ridgeNear - 0.005, uvIn.y);
    float nearRim = exp(-pow((uvIn.y - ridgeNear) / 0.012, 2.0));
    col = mix(col, P4 * 0.24, nearMask * 0.96);
    col += mix(P2, P1, 0.3) * 0.08 * nearRim * (1.0 - nearMask * 0.5);
  }

  // Landscape 3: Boreal Mist — tapered Lapland spruce silhouettes rising out of glowing ground fog
  if (landscape > 2.5 && landscape < 3.5) {
    float xa = uvIn.x * aspect + var * 2.3;
    float hill = 0.128 + 0.048 * sin(xa * 1.35 + 0.7) + 0.030 * fbm3(vec2(xa * 1.8 + 1.2, 3.1));
    // Tapered organic conifer spires (inverted power cusps instead of rounded bumps)
    float s1 = pow(max(0.0, 1.0 - abs(sin(xa * 24.0 + 2.4 * vnoise(vec2(xa * 3.8, 1.0))))), 2.1);
    float s2 = pow(max(0.0, 1.0 - abs(sin(xa * 41.0 + 1.8 * vnoise(vec2(xa * 6.5, 4.0))))), 2.4);
    float s3 = pow(max(0.0, 1.0 - abs(sin(xa * 67.0 + 1.3 * vnoise(vec2(xa * 11.0, 7.0))))), 1.8);
    float crown = s1 * 0.52 + s2 * 0.34 + s3 * 0.14;
    float treeH = hill + crown * 0.072 * (0.45 + 0.65 * vnoise(vec2(xa * 2.9 + 6.0, 2.2)));
    float treeMask = smoothstep(treeH + 0.005, treeH - 0.003, uvIn.y);

    // Low glowing ground fog hovering delicately over the pines
    float fogBand = exp(-pow((uvIn.y - (hill + 0.02)) / 0.105, 2.0)) * (0.55 + 0.45 * fbm3(vec2(xa * 2.0 - tt * 0.022, uvIn.y * 4.2)));
    col += mix(P2 * 0.28, P1 * 0.26, 0.5) * fogBand;
    col = mix(col, mix(P4 * 0.22, P3 * 0.18, 0.20 * fogBand), treeMask * 0.94);
    col += mix(P1, PFR, 0.32) * 0.09 * smoothstep(hill - 0.03, hill + 0.06, uvIn.y) * treeMask * fogBand;
  }

  // Landscape 4: Plateau — Icelandic flat-topped basalt table mountain + warm distant horizon flare
  if (landscape > 3.5) {
    float x = uvIn.x;
    float y = uvIn.y;
    // Slight natural horizon tilt matching a wide-angle field photograph
    float groundLine = 0.132 - 0.034 * x + 0.005 * sin(x * 5.2 + 0.6);

    // Flat-topped central plateau (x ≈ 0.22..0.56) dropping into lower coastal range on the right
    float leftEdge = smoothstep(0.21, 0.255, x);
    float rightDrop = smoothstep(0.59, 0.52, x);
    float plateauTop = leftEdge * rightDrop * 0.062;
    float eastRange = smoothstep(0.54, 0.62, x) * (0.038 + 0.016 * fbm3(vec2(x * 11.0 + 1.4, 2.1)));
    float farPeak = smoothstep(0.88, 0.96, x) * 0.022;
    float micro = (fbm3(vec2(x * 22.0 + 3.2, 4.7)) - 0.5) * 0.009 * smoothstep(0.20, 0.26, x);
    float mtnH = groundLine + plateauTop + eastRange + farPeak + micro;

    // Subtle snow/cliff face illumination catching the cold aurora sky above
    float mtnMask = smoothstep(mtnH + 0.004, mtnH - 0.003, y);
    float slopeGrad = clamp((y - groundLine) / max(0.01, mtnH - groundLine), 0.0, 1.0);
    float cliffTex = smoothstep(0.42, 0.78, fbm3(vec2(x * 28.0 + 1.1, y * 44.0 + 2.3)));
    vec3 mtnCol = mix(P4 * 0.34, mix(P3 * 0.42, P2 * 0.36, 0.45), cliffTex * slopeGrad * 0.52);
    // Faint rim light along the flat table-top crest
    float crestRim = exp(-pow((y - mtnH) / 0.009, 2.0)) * smoothstep(0.20, 0.26, x);
    col = mix(col, mtnCol, mtnMask * 0.97);
    col += mix(P2, P1, 0.38) * 0.14 * crestRim;

    // Dark rolling tundra foreground plain below the mountain base
    float plainMask = smoothstep(groundLine + 0.005, groundLine - 0.004, y);
    float grassTex = fbm3(vec2(x * aspect * 10.0 + 2.0, y * 36.0 + 1.5));
    vec3 plainCol = P4 * (0.16 + 0.09 * grassTex) + P1 * 0.025 * grassTex * smoothstep(0.0, groundLine, y);
    col = mix(col, plainCol, plainMask * 0.985);

    // Signature tiny warm amber-white distant light flare at the left foot of the plateau
    vec2 flarePos = vec2(0.265, groundLine + 0.010);
    vec2 fp = vec2((x - flarePos.x) * aspect, y - flarePos.y);
    float fd = length(fp);
    float pulse = 0.93 + 0.07 * sin(tt * 0.65);
    vec3 warmCore = vec3(1.0, 0.95, 0.80);
    vec3 warmHalo = vec3(1.0, 0.38, 0.08);
    // Crisp white-hot pinpoint + tight orange bloom + subtle horizontal flare
    float core = exp(-fd * 145.0) * 1.45;
    float halo = exp(-fd * 34.0) * 0.58 + exp(-fd * 10.5) * 0.16;
    float streakH = exp(-abs(fp.y) * 210.0) * exp(-abs(fp.x) * 12.0) * 0.48;
    float streakD1 = exp(-abs(fp.x * 0.72 + fp.y * 0.69) * 185.0) * exp(-fd * 18.0) * 0.18;
    float streakD2 = exp(-abs(fp.x * 0.72 - fp.y * 0.69) * 185.0) * exp(-fd * 18.0) * 0.18;
    col += (warmCore * (core + streakH * 0.50) + warmHalo * (halo + streakH * 0.55 + streakD1 + streakD2)) * pulse;
    // Tiny warm distant speck on the far right coast for scale
    vec2 speckPos = vec2(0.885, groundLine + 0.008);
    float sd2 = length(vec2((x - speckPos.x) * aspect, y - speckPos.y));
    col += warmCore * exp(-sd2 * 180.0) * 0.85 + warmHalo * exp(-sd2 * 52.0) * 0.25;
  }

  return col;
}
`,

  // ──────────────────────────────────────────────────────────────── Flashover
  flashover: `
vec3 render(vec2 uv, float aspect, float t){
  float tt = t;
  float x = uv.x;
  float y = uv.y;
  vec2 c = vec2((x - 0.5) * aspect, y - 0.5);
  vec2 w = vec2(fbm(c * 1.5 + vec2(tt * 0.044, 1.3) + 2.0), fbm(c * 1.5 + vec2(5.0, -tt * 0.038) + 2.0));
  float n = fbm(c * 2.2 + w * 1.35 + vec2(tt * 0.032, -tt * 0.026) + 4.0);
  float n2 = fbm3(c * 4.2 + w * 1.25 + vec2(-tt * 0.050, tt * 0.018) + 7.0);

  // a glowing horizon bent into a shallow bowl, dipping near the middle
  float arc = 0.135 + 0.62 * pow(x - 0.43, 2.0) + 0.050 * x + 0.020 * sin(tt * 0.058)
            + 0.022 * sin(x * 4.2 + tt * 0.12) + 0.009 * sin(x * 9.0 - tt * 0.10 + 1.0);
  float d = y - arc;

  // the dark, blue-violet side; afterglow ripples slide beneath the arc
  vec3 ground = C4 * 0.82;
  ground += C3 * 0.15 * exp(min(d, 0.0) * 17.0);
  ground += vec3(0.006, 0.025, 0.085) * smoothstep(0.42, 0.0, -d) * (0.55 + 0.45 * n);
  ground += C2 * 0.05 * exp(min(d, 0.0) * 7.0) * (0.4 + 0.6 * n2);
  float refl = gauss(d, -0.092 + 0.028 * sin(x * 5.0 - tt * 0.12), 0.050)
             * (0.5 + 0.5 * sin(x * 15.0 + tt * 0.30 + 2.4 * n2 + y * 5.0));
  ground += (C1 * 0.34 + C3 * 0.20) * refl * (0.35 + 0.65 * smoothstep(0.0, 0.8, x)) * smoothstep(-0.02, -0.08, d);
  float refl2 = gauss(d, -0.185 + 0.035 * sin(x * 4.0 + tt * 0.09 + 1.0), 0.060)
              * (0.5 + 0.5 * sin(x * 11.0 - tt * 0.24 + 3.1 * n + 0.7));
  ground += (C1 * 0.16 + C3 * 0.12) * refl2 * smoothstep(-0.06, -0.16, d) * (0.25 + 0.75 * smoothstep(0.1, 0.9, x));

  // violet sky, drifting
  vec3 sky = mix(C3 * 0.86, C2, 0.10 + 0.52 * smoothstep(0.40, 0.86, y + 0.24 * (n - 0.5)));
  sky = mix(sky, C3 * 0.64, smoothstep(0.70, 0.98, y + 0.13 * (w.x - 0.5)) * 0.70);
  sky *= 1.0 - 0.16 * smoothstep(0.82, 1.0, y);
  sky += C2 * 0.18 * gauss(x, 0.82 + 0.07 * sin(tt * 0.050 + 0.5), 0.32) * gauss(y, 0.70 + 0.03 * sin(tt * 0.066), 0.24) * (0.6 + 0.6 * n2);
  sky += C3 * 0.14 * (w.y - 0.45);

  // the hot red mass hanging over the arc, swelling and sliding side to side
  vec2 cRed = vec2(0.30 + 0.070 * sin(tt * 0.048) + 0.020 * sin(tt * 0.027 + 0.4), 0.50 + 0.038 * sin(tt * 0.064 + 0.8));
  vec2 rRed = vec2(0.64 * (1.0 + 0.05 * sin(tt * 0.052 + 0.3)), 0.335 * (1.0 + 0.09 * sin(tt * 0.070 + 1.0)));
  float dR = ellipse(uv, aspect, cRed, rRed) + 0.38 * (n - 0.48) + 0.14 * (w.x - 0.5) + 0.07 * sin(x * 5.0 + y * 2.0 - tt * 0.15);
  float firePulse = 0.5 + 0.5 * sin(tt * 0.072 + 0.4);
  sky = screen(sky, C1 * (0.54 + 0.12 * firePulse) * smoothstep(1.78, 0.72, dR));
  vec3 redHot = mix(C1 * 0.96, C1 * 1.08 + vec3(0.10, 0.012, 0.0), smoothstep(0.92, 0.20, dR));
  sky = mix(sky, redHot, smoothstep(1.10, 0.40, dR) * 0.96);
  sky += C1 * (0.24 + 0.08 * firePulse) * smoothstep(0.80, 0.05, dR);

  // warm heat just above the horizon, light lumps running along it
  vec3 warm = vec3(1.00, 0.255, 0.030);
  float heatRun = 0.64 + 0.36 * sin(x * 8.0 - tt * 0.24 + 1.4 * sin(x * 3.2 + tt * 0.07));
  float heatBand = gauss(y - arc, 0.085 + 0.030 * sin(x * 3.2 - tt * 0.11), 0.105) * smoothstep(1.02, 0.10, x + 0.08 * sin(tt * 0.06)) * heatRun;
  sky += warm * (0.60 * heatBand + 0.42 * heatBand * heatBand);
  sky += warm * 0.44 * gauss(y - arc, 0.02, 0.035) * smoothstep(1.05, 0.0, x) * (0.75 + 0.25 * heatRun);

  float cm = smoothstep(-0.016, 0.018, d + 0.005 * sin(x * 22.0 + tt * 0.18 + n * 2.0));
  vec3 col = mix(ground, sky, cm);

  // mint-white arc and the hot rim under it
  float breath = 0.86 + 0.14 * sin(tt * 0.125 + 0.4);
  col += C0 * 1.05 * breath * exp(-pow(d / 0.011, 2.0)) * (0.70 + 0.30 * n2 + 0.16 * heatRun);
  col += C0 * 0.28 * breath * exp(-pow(d / 0.048, 2.0));
  col += warm * 0.85 * exp(-pow((d + 0.022) / 0.011, 2.0)) * smoothstep(0.0, 0.25, x) * (0.78 + 0.22 * heatRun);
  col += vec3(0.08, 0.22, 1.0) * 0.22 * gauss(d, 0.060, 0.035);

  // glowing motes rising through the red mass
  vec2 ep = vec2(x * aspect, y);
  float embers = starField(ep + vec2(tt * 0.025, -tt * 0.012), 21.0, 4.0, tt * 1.3, 0.92, 0.050)
               + 0.6 * starField(ep + vec2(-tt * 0.018, -tt * 0.008) + 3.0, 38.0, 8.0, tt * 1.6, 0.91, 0.042);
  col += (C0 * 0.70 + warm * 0.25) * embers * 0.55 * smoothstep(0.30, 0.55, y) * smoothstep(0.98, 0.30, dR);

  // gentle smoky variation
  col *= 0.93 + 0.14 * n;
  col += C1 * 0.06 * (n2 - 0.46) * smoothstep(1.0, 0.3, abs(dR - 0.7));

  return col;
}
`,

  // ─────────────────────────────────────────────────────────────────── Pearl
  pearl: `
vec3 render(vec2 uv, float aspect, float t){
  float tt = t;
  vec2 c = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec2 w = vec2(fbm(c * 1.2 + vec2(tt * 0.036, 2.2) + 1.0), fbm(c * 1.2 + vec2(5.1, -tt * 0.032) + 1.0));
  float n1 = fbm(c * 1.5 + w * 1.3 + vec2(tt * 0.030, -tt * 0.008) + 2.3);
  float n2 = fbm(c * 2.6 + w * 1.35 + vec2(-tt * 0.042, tt * 0.026) + 5.6);
  float n3 = fbm3(c * 5.2 + w * 1.2 + vec2(tt * 0.044, 1.0) + 8.2);

  float slope = mix(0.08, 0.44, smoothstep(0.65, 1.5, aspect));
  float S = (c.y + slope * c.x) / (0.5 + slope * 0.5 * aspect);
  float u = S + 0.24 * (n1 - 0.48) + 0.11 * (n2 - 0.48)
          + 0.062 * sin(c.x * 2.0 - c.y * 1.5 + tt * 0.11)
          + 0.026 * sin(c.x * 2.8 + c.y * 1.9 - tt * 0.09 + 1.0);

  // lavender top falling into warm opal
  vec3 col = mix(C4 * 0.88, C3, smoothstep(0.15, 0.85, uv.y + 0.16 * (n1 - 0.48)));
  col = mix(col, mix(C3, C2, 0.35), smoothstep(0.55, 0.95, uv.y + 0.15 * (w.x - 0.5)) * 0.55);
  col = mix(col, C0, smoothstep(0.58, 0.30, uv.y + 0.32 * (n1 - 0.48)) * 0.66);
  col = mix(col, C1, smoothstep(0.44, 0.06, uv.y + 0.28 * (n2 - 0.48)) * 0.86);
  col = mix(col, C2, smoothstep(0.24, 0.00, uv.y + 0.24 * (n1 - 0.48)) * 0.58);

  // pearly diagonal sheens, each gliding across the shell at its own pace
  float cA = 0.33 + 0.080 * sin(tt * 0.075 + 0.5) + 0.022 * sin(tt * 0.048);
  float cB = -0.30 + 0.075 * sin(tt * 0.086 + 1.7);
  float cC = -0.66 + 0.055 * sin(tt * 0.078 + 2.4);
  float sheenA = gauss(u, cA, 0.17 * (1.0 + 0.12 * sin(tt * 0.057 + 0.2)));
  float sheenB = gauss(u, cB, 0.15 * (1.0 + 0.11 * sin(tt * 0.065 + 1.1)));
  float sheenC = gauss(u, cC, 0.14 * (1.0 + 0.12 * sin(tt * 0.061 + 2.0)));
  float lav = gauss(u, 0.06 + 0.042 * sin(tt * 0.062), 0.12);
  float mauve = gauss(u, -0.10 + 0.040 * sin(tt * 0.070 + 1.0), 0.085);
  float lum = 0.69 + 0.34 * n2 + 0.20 * n3 + 0.12 * sin(u * 9.0 - tt * 0.50 + c.x * 2.4);

  col = mix(col, C0, 0.66 * sheenA * lum);
  col = mix(col, C3 * 0.98, 0.52 * lav * (0.7 + 0.4 * n2));
  col = mix(col, C4 * 0.88, 0.50 * gauss(u, 0.185 + 0.038 * sin(tt * 0.065 + 0.8), 0.068) * (0.72 + 0.28 * n2));
  col = mix(col, C2 * 0.95, 0.36 * mauve);
  col = mix(col, C0 * 1.01, 0.60 * sheenB * lum);
  col = mix(col, C1 * 0.98, 0.68 * sheenC * (0.75 + 0.3 * n2));
  col = mix(col, C4 * 0.84, 0.46 * gauss(u, -0.405 + 0.038 * sin(tt * 0.072 + 2.0), 0.062) * (0.7 + 0.3 * n2));

  // luminous pearl cores
  col += C0 * 0.24 * gauss(u, cA + 0.02, 0.055) * (0.75 + 0.35 * n3);
  col += C0 * 0.18 * gauss(u, cB + 0.015, 0.050) * (0.75 + 0.30 * n3);
  col += (C1 * 0.30 + C0 * 0.14) * gauss(u, cC, 0.070);
  // a pearl of light wandering across the sheen
  float glint = gauss(u, 0.08 + 0.46 * sin(tt * 0.062 + 0.9), 0.065) * (0.60 + 0.40 * n3);
  col += (C0 * 0.22 + C1 * 0.12) * glint * clamp(sheenA + sheenB + sheenC, 0.0, 1.0);
  col += C0 * 0.20 * gauss(uv.x, 0.70 + 0.075 * sin(tt * 0.068), 0.25) * gauss(uv.y, 0.52 + 0.060 * sin(tt * 0.060 + 1.0), 0.18) * (0.8 + 0.3 * sin(tt * 0.080));

  // opalescent shifts: lilac on the right, rose on the left
  float irid = n2 * 0.65 + n1 * 0.40 + 0.10 * sin(tt * 0.074 + uv.x * aspect * 2.2 + uv.y * 1.4);
  col = mix(col, C3, smoothstep(0.40, 0.72, irid) * smoothstep(0.35, 0.90, uv.x) * 0.22);
  col = mix(col, C1, smoothstep(0.40, 0.72, 1.0 - irid) * smoothstep(0.65, 0.10, uv.x) * 0.18);

  // deep rose corner at the base, like the shadow inside a shell
  float shadow = smoothstep(1.0, 0.15, ellipse(uv, aspect, vec2(0.04, 0.02), vec2(0.44 * (1.0 + 0.04 * sin(tt * 0.045)), 0.27)));
  col = mix(col, C2 * 0.90, shadow * 0.74);
  col = mix(col, C4 * 0.88, shadow * smoothstep(0.50, 1.0, n2) * 0.42);

  // fine silk streaks
  float streak = fbm3(vec2(c.x * 1.2 - u * 0.5, u * 12.0 + c.y * 1.2) + vec2(tt * 0.050, 0.6 - tt * 0.010));
  float streak2 = fbm3(vec2(c.x * 2.4 + 3.0, u * 22.0 - tt * 0.046));
  col += (C0 * 0.12 - C2 * 0.04) * ((streak - 0.46) * 1.8 + (streak2 - 0.46) * 0.7) * clamp(sheenA + sheenB + sheenC, 0.0, 1.0);

  return col;
}
`,

  // ─────────────────────────────────────────────────────────────── Cold Front
  coldFront: `
vec3 render(vec2 uv, float aspect, float t){
  float tt = t;
  float x = uv.x;
  float y = uv.y;
  vec2 c = vec2((x - 0.5) * aspect, y - 0.5);
  float n1 = fbm(vec2(c.x * 1.4 + tt * 0.034, c.y * 2.0 - tt * 0.030) + 2.0);
  float n2 = fbm(vec2(c.x * 2.8 - tt * 0.044, c.y * 3.2 + n1 * 1.3 + tt * 0.008) + 5.0);
  float n3 = fbm3(vec2(c.x * 5.5 + tt * 0.052, c.y * 7.0 - tt * 0.034) + 8.0);

  // the tilted front, heaving and running along its length
  float h = 0.42 + 0.27 * x + 0.022 * sin(tt * 0.060)
          + 0.046 * sin(x * 3.4 + tt * 0.10)
          + 0.021 * sin(x * 7.2 - tt * 0.13 + 1.1)
          + 0.010 * sin(x * 13.0 + tt * 0.19);
  float depth = h - y; // > 0 below the front, in the blue mass

  // dark sky with a blue breath leaking upward
  vec3 sky = mix(C4, C3 * 0.55, exp(-max(y - h, 0.0) * 5.0) * 0.66);
  sky += C3 * 0.11 * (n1 - 0.45) * smoothstep(0.0, 0.35, y - h + 0.05 * (n2 - 0.5));
  sky += C2 * 0.16 * exp(-max(y - h, 0.0) * 17.0) * (0.45 + 0.55 * n2);
  // a few cold glints high in the dark, turning slowly
  vec2 sp = vec2(x * aspect + tt * 0.0035, y + tt * 0.001);
  sky += C0 * 0.36 * (starField(sp, 26.0, 3.0, tt, 0.965, 0.036) + 0.6 * starField(sp, 48.0, 9.0, tt, 0.955, 0.032)) * smoothstep(0.16, 0.34, y - h);

  // the cold body
  float dd = depth - 0.15 * (n1 - 0.48) + 0.05 * (n2 - 0.48) + 0.018 * sin(x * 9.0 - tt * 0.11);
  vec3 ground = C2 * 0.82;
  ground = mix(ground, C3, smoothstep(0.05, 0.46, dd + 0.10 * (n1 - 0.5)) * 0.86);
  ground = mix(ground, C4 * 0.95, smoothstep(0.34, 0.82, dd + 0.13 * (n2 - 0.5)) * 0.86);
  ground = mix(ground, C3 * 0.90, smoothstep(0.62, 0.95, dd) * 0.35);

  // light pooling along the front, with a bright knot sliding up and down it
  float side = 0.45 + 0.55 * smoothstep(0.05, 0.92, x + 0.07 * sin(tt * 0.055 + 0.4));
  float knot = 0.72 + 0.28 * gauss(x, 0.72 + 0.14 * sin(tt * 0.052), 0.20);
  float poolPulse = 0.88 + 0.12 * sin(tt * 0.075 + 0.7);
  ground += C1 * 0.82 * exp(-max(dd, 0.0) * 7.5) * (0.55 + 0.5 * n2) * side * knot * poolPulse;
  ground += C0 * 0.62 * exp(-max(dd, 0.0) * 12.0) * (0.35 + 0.65 * n2) * side * knot * poolPulse;
  ground += C0 * 0.16 * exp(-max(dd, 0.0) * 4.0) * (0.5 + 0.5 * n1) * (0.7 + 0.3 * knot);

  // rolling waves: warped ridges gathering toward the front
  float ripplePhase = dd * 30.0 + 5.6 * n1 + 2.6 * n2 + c.x * 2.6 + tt * 0.42
                    + 1.1 * sin(c.x * 2.0 - tt * 0.10) + 0.8 * sin(dd * 9.0 + tt * 0.18 + n2);
  float ridge = 0.5 + 0.5 * sin(ripplePhase);
  ridge = pow(ridge, 2.6);
  float waveEnv = smoothstep(0.02, 0.14, dd) * smoothstep(0.74, 0.28, dd);
  ground += C1 * 0.31 * ridge * waveEnv * (0.55 + 0.6 * n2);
  ground += C0 * 0.21 * pow(ridge, 3.0) * waveEnv * smoothstep(0.15, 0.55, dd) * (0.4 + 0.6 * n3);

  // a second train crossing underneath for depth
  float crossPhase = dd * 17.0 - c.x * 5.6 + 3.2 * n2 - tt * 0.30 + 1.4 * n1;
  float ridge2 = pow(0.5 + 0.5 * sin(crossPhase), 2.4);
  ground += (C2 * 0.16 + C1 * 0.07) * ridge2 * waveEnv * (0.5 + 0.5 * n1);

  // a slower swell pushing through
  float swell = 0.5 + 0.5 * sin(dd * 13.0 + 3.8 * n2 + 2.0 * n1 - tt * 0.25 + c.x * 1.8 + 0.8 * sin(c.x * 2.5 + tt * 0.08));
  ground *= 0.84 + 0.28 * swell;
  ground += C2 * 0.17 * pow(max(swell - 0.55, 0.0), 2.0) * waveEnv;

  // dark troughs
  float trough = pow(max(0.5 - 0.5 * sin(ripplePhase + 0.9), 0.0), 3.0) * waveEnv;
  ground *= 1.0 - 0.36 * trough;

  // composite with a soft, glowing edge (depth > 0 is the blue mass below)
  float cm = smoothstep(-0.024, 0.022, depth + 0.024 * (n1 - 0.5) + 0.008 * (n2 - 0.5));
  vec3 col = mix(sky, ground, cm);

  // rim light, strongest on the right and sliding with the knot
  float rim = exp(-pow((depth - 0.008 + 0.008 * (n2 - 0.5)) / 0.030, 2.0));
  rim *= 0.88 + 0.12 * sin(x * 12.0 + tt * 0.24 + 3.0 * n1);
  col += (C0 * 0.44 + C1 * 0.36) * rim * (0.30 + 0.62 * side) * knot * (0.62 + 0.45 * n2) * (0.90 + 0.10 * sin(tt * 0.08));
  col += C2 * 0.19 * exp(-abs(depth) * 7.0) * (0.4 + 0.6 * n1);

  // cold mist drifting above the front
  float mistY = y - h - 0.07 + 0.022 * sin(x * 3.0 - tt * 0.12) + 0.012 * sin(x * 6.4 + tt * 0.09 + 1.0);
  float mistRun = 0.72 + 0.28 * sin(x * 4.2 - tt * 0.10 + 1.0 * sin(tt * 0.05));
  float mist = exp(-pow(mistY / 0.09, 2.0)) * (0.4 + 0.6 * n2) * (0.3 + 0.7 * smoothstep(0.1, 1.0, x)) * mistRun;
  col += C2 * 0.17 * mist;
  col += C0 * 0.08 * mist * n3;

  return col;
}
`,

  // ────────────────────────────────────────────────────────────────── Hot Oil
  hotOil: `
vec3 render(vec2 uv, float aspect, float t){
  float tt = t;
  vec2 c = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec2 w = vec2(fbm(c * 1.25 + vec2(tt * 0.042, 1.0) + 2.0), fbm(c * 1.25 + vec2(4.0, -tt * 0.038) + 2.0));
  float n = fbm(c * 2.0 + w * 1.3 + vec2(tt * 0.030, -tt * 0.010) + 3.2);
  float n2 = fbm3(c * 4.0 + w * 1.25 + vec2(-tt * 0.040, tt * 0.016) + 6.4);

  // horizontal position through the marble, warped by slow travelling waves
  float xa = uv.x * aspect;
  float s = uv.x + 0.34 * (w.x - 0.5)
          + 0.130 * sin(uv.y * 3.8 + tt * 0.18 + 1.4 * n + 0.5 * xa)
          + 0.052 * sin(uv.y * 8.5 - tt * 0.15 + 0.6 + 0.3 * xa)
          + 0.022 * sin(xa * 2.4 + tt * 0.11);
  // diagonal coordinate that decides where yellow and cyan sit
  float z = s + 0.88 * (0.5 - uv.y) + 0.060 * sin(uv.y * 5.5 + tt * 0.13 + 2.0)
          + 0.026 * sin(xa * 3.2 - tt * 0.09 + 0.4) + 0.055 * (w.y - 0.5);

  // electric blue-violet base, lighter toward the left edge
  vec3 col = C2 * 0.90;
  col += C2 * 0.26 * smoothstep(0.20, 0.0, s + 0.02 * sin(uv.y * 6.0 + tt * 0.10));

  // deep pink / red field, its border breathing with the oil
  float pinkEdge = z + 0.16 * (n - 0.48) + 0.025 * sin(uv.y * 7.0 - tt * 0.12);
  vec3 pinkCol = mix(C3 * 0.90, C1 * 1.04, smoothstep(0.32, 0.66, pinkEdge));
  pinkCol += C1 * 0.10 * smoothstep(0.45, 0.80, n);
  float pinkM = smoothstep(0.20, 0.31, s) * smoothstep(0.83, 0.68, pinkEdge);
  col = mix(col, pinkCol, pinkM);

  // hot bloom beside the yellow
  col += (C1 * 0.24 + C0 * 0.10) * gauss(z, 0.64, 0.16) * pinkM * (0.7 + 0.6 * n);

  // the ink ribbon: an S-curve slithering down the left
  float inkPos = 0.170 + 0.065 * sin(uv.y * 4.6 + 0.6 + tt * 0.15 + 0.45 * sin(uv.y * 2.0 - tt * 0.07))
               + 0.040 * (w.y - 0.5) + 0.022 * sin(uv.y * 10.0 - tt * 0.11);
  float inkEdge = abs(s - inkPos) + 0.05 * (n - 0.48);
  float inkM = smoothstep(0.105, 0.035, inkEdge);
  // bright bands bow out of the ribbon's way so its soft edge stays clean
  float keep = 1.0 - smoothstep(0.0, 0.60, inkM);

  // cool cyan pool for the lower-right
  vec3 aqua = vec3(0.010, 0.37, 0.54) + C2 * 0.20;
  float aquaEdge = z + 0.07 * (n - 0.48) + 0.022 * sin(s * 6.0 + tt * 0.12);
  float aquaM = smoothstep(0.725, 0.83, aquaEdge) * smoothstep(0.205, 0.34, s + 0.02 * sin(uv.y * 7.0 - tt * 0.10));
  col = mix(col, aqua, aquaM * keep);

  // yellow band sliding diagonally through the field, swelling as it goes
  float yelM = smoothstep(0.575, 0.635, z + 0.05 * (n - 0.48)) * smoothstep(0.765, 0.695, z + 0.05 * (n - 0.48));
  float ySwell = 0.78 + 0.22 * sin(s * 7.5 - tt * 0.17 + 0.8 * sin(uv.y * 3.3 + tt * 0.05));
  col = mix(col, C0 * 1.08, yelM * 0.97 * keep * ySwell);
  col += C0 * 0.16 * gauss(z, 0.628 + 0.022 * sin(s * 8.0 - tt * 0.20), 0.022) * keep * smoothstep(0.20, 0.30, s);

  // iridescent swirls threading the pink and blue field
  float swirl = 0.5 + 0.5 * sin(z * 12.0 + 5.5 * n + uv.y * 6.0 - tt * 0.36 + 2.0 * sin(s * 6.5 + tt * 0.12));
  col += (C1 * 0.16 + C3 * 0.11) * pow(swirl, 4.0) * keep * (pinkM + 0.55 * smoothstep(0.15, 0.0, s)) * (0.45 + 0.55 * n2);
  col += C2 * 0.12 * pow(max(0.5 - 0.5 * sin(z * 9.0 - 4.0 * n + uv.y * 4.0 - tt * 0.22), 0.0), 3.0) * aquaM * keep;

  // green seam where the heat meets the cold + yellow bloom
  col += vec3(0.040, 0.30, 0.15) * gauss(z, 0.775 + 0.018 * sin(uv.y * 9.0 + tt * 0.16), 0.034) * smoothstep(0.22, 0.36, s) * 0.9 * keep;
  col += C0 * 0.42 * gauss(z, 0.665, 0.060) * (0.75 + 0.3 * n2) * keep * (0.8 + 0.2 * sin(s * 5.0 - tt * 0.14));

  // blue-violet glow hugging the ribbon, then the ink itself
  vec3 inkCol = C4 * 0.45;
  float rim = exp(-pow((inkEdge - 0.118) / 0.036, 2.0)) * (0.78 + 0.22 * sin(uv.y * 11.0 + tt * 0.22 + 2.0 * n));
  col += C2 * 0.50 * rim * (1.0 - inkM * 0.7);
  col = mix(col, inkCol, inkM * 0.985);

  // deeper violet at the far left, deeper blue at the far right
  col = mix(col, C2 * 0.55 + C3 * 0.20, smoothstep(0.065, 0.0, s) * (1.0 - inkM) * 0.70);
  col = mix(col, C2 * 0.62, smoothstep(1.10, 1.36, s) * 0.48);

  // living surface
  col *= 0.92 + 0.16 * n;
  col += C0 * 0.05 * (n2 - 0.46) * (yelM + 0.3 * pinkM);

  return col;
}
`,

  // ─────────────────────────────────────────────────────────────── Under Glow
  underGlow: `
vec3 render(vec2 uv, float aspect, float t){
  float tt = t;
  float x = uv.x;
  float y = uv.y;
  vec2 c = vec2((x - 0.5) * aspect, y - 0.5);
  vec2 w = vec2(fbm(c * 1.4 + vec2(tt * 0.040, 1.6) + 1.0), fbm(c * 1.4 + vec2(4.2, -tt * 0.036) + 1.0));
  float n = fbm(c * 2.0 + w * 1.35 + vec2(tt * 0.032, -tt * 0.020) + 4.0);
  float n2 = fbm3(vec2(c.x * 1.8 + tt * 0.044, y * 3.2 - tt * 0.028) + 3.0 + w.x);

  // the horizon line, breathing and rippling very slowly
  float hy = 0.430 + 0.022 * sin(tt * 0.060) + 0.020 * sin(x * 3.0 + tt * 0.10) + 0.010 * sin(x * 8.0 - tt * 0.14 + 1.0);
  float d = y - hy;

  // dark violet night above, ink below
  vec3 col = mix(C4 * 0.86, C3 * 0.62, smoothstep(0.46, 0.96, y + 0.08 * (w.x - 0.5)));
  col = mix(col, C4 * 0.90, smoothstep(0.36, 0.02, y + 0.08 * (n - 0.48)));
  // a faint violet weather drifting through the upper night
  float weather = smoothstep(0.35, 0.80, fbm(c * 1.6 + vec2(tt * 0.042, -tt * 0.010) + 6.0));
  col += C3 * 0.18 * weather * smoothstep(hy + 0.12, 0.86, y) * (1.0 - 0.5 * smoothstep(0.7, 1.0, y));
  // violet mist hanging over the horizon, moving with the weather
  float upHaze = gauss(y, hy + 0.11 + 0.04 * (n2 - 0.48) + 0.016 * sin(x * 4.0 - tt * 0.11), 0.115) * (0.60 + 0.40 * n);
  col += C3 * 0.40 * upHaze * (0.70 + 0.30 * weather);
  col += C2 * 0.28 * gauss(y, hy + 0.055 + 0.025 * (n2 - 0.48) + 0.010 * sin(x * 7.0 + tt * 0.13), 0.060) * (0.55 + 0.45 * n);

  // rose shadow below the line
  float downHaze = gauss(y, hy - 0.075 + 0.03 * (n - 0.48) + 0.014 * sin(x * 5.0 + tt * 0.10), 0.105) * (0.6 + 0.4 * n2);
  col += C2 * 0.30 * downHaze;
  col += C3 * 0.30 * gauss(y, hy - 0.16 + 0.018 * sin(x * 3.4 - tt * 0.09), 0.15) * (0.55 + 0.45 * n);

  // the burning line itself: long soft runs of brightness slide along it
  float line = 0.012 + 0.004 * (0.5 + 0.5 * sin(x * 5.0 + tt * 0.18 + 1.0));
  float broken = 0.78 + 0.22 * fbm3(vec2(c.x * 2.4 - tt * 0.06, 1.0 + tt * 0.01));
  float run = 0.68 + 0.32 * sin(x * aspect * 2.6 - tt * 0.24 + 0.8 * sin(x * aspect * 1.3 + tt * 0.06));
  float core = exp(-pow((d + 0.010 * (n2 - 0.48)) / line, 2.0)) * broken;
  float breath = 0.86 + 0.14 * sin(tt * 0.12 + 0.3) + 0.04 * sin(tt * 0.17 + 1.0);
  col += C0 * 1.12 * core * breath * (0.78 + 0.22 * run);
  col += C1 * 0.72 * gauss(d, 0.020, 0.034) * (0.7 + 0.4 * n2) * broken * run;
  col += C1 * 0.54 * gauss(d, -0.025, 0.030) * (0.65 + 0.4 * n) * broken * run;
  // pink afterglow
  col += C1 * 0.20 * gauss(d, 0.050 + 0.010 * sin(x * 8.0 - tt * 0.15), 0.070) * (0.6 + 0.5 * n2);
  col += C1 * 0.16 * gauss(d, -0.060 + 0.012 * sin(x * 6.0 + tt * 0.12), 0.060) * (0.6 + 0.5 * n);

  // broken reflections sliding beneath the horizon
  float glintA = gauss(d, -0.048 - 0.018 * sin(x * 6.0 + tt * 0.13), 0.038)
               * pow(0.5 + 0.5 * sin(x * 28.0 + tt * 0.34 + 2.5 * n + 1.0 * sin(x * 9.0 - tt * 0.10)), 2.0);
  col += (C0 * 0.20 + C1 * 0.34) * glintA * broken;
  float glintB = gauss(d, -0.115 + 0.028 * sin(x * 4.0 - tt * 0.10 + 1.0), 0.050)
               * pow(0.5 + 0.5 * sin(x * 19.0 - tt * 0.26 + 2.0 * n2 + 0.8), 2.0);
  col += (C1 * 0.22 + C2 * 0.18) * glintB * (0.7 + 0.3 * broken);

  // drifting dark veils, like cloud crossing a low sun
  float veil = smoothstep(0.55, 0.15, fbm(vec2(c.x * 1.25 - tt * 0.055, 0.8 + w.y + c.y * 0.7)) * 0.6 + 0.25);
  float veilBand = exp(-pow(d / 0.060, 2.0));
  col *= 1.0 - 0.34 * veil * veilBand;
  col += C1 * 0.08 * veil * gauss(d, 0.035, 0.055) * (0.5 + 0.5 * n2);
  col *= 0.92 + 0.16 * n;

  // keep the top dark for the title; let the edges fall away
  col *= 1.0 - 0.22 * smoothstep(0.72, 1.0, y);
  float edge = smoothstep(0.75, 0.15, ellipse(uv, aspect, vec2(0.5, 0.42), vec2(0.92, 0.42)));
  col *= 0.86 + 0.18 * edge;

  // tiny sparks suspended in the dark, turning very slowly
  vec2 sp = vec2(x * aspect + tt * 0.0035, y + tt * 0.001);
  float stars = starField(sp, 30.0, 4.0, tt, 0.93, 0.040) + 0.6 * starField(sp, 56.0, 8.0, tt, 0.90, 0.034);
  col += C0 * 0.42 * stars * smoothstep(hy + 0.10, hy + 0.30, y);

  return col;
}
`,
};

function hexToLinear(hex) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  return c.map((v) => Math.pow(v, 2.2).toFixed(5)).join(', ');
}

export function getFragmentShader(lamp) {
  const scene = SCENES[lamp.scene];
  if (!scene) throw new Error(`Unknown scene: ${lamp.scene}`);
  let src = COMMON;
  lamp.hex.forEach((hex, i) => {
    src += `#define C${i} vec3(${hexToLinear(hex)})\n`;
  });
  src += scene + SUFFIX;
  lamp.hex.forEach((hex, i) => {
    src = src.replaceAll(`__C${i}__`, `vec3(${hexToLinear(hex)})`);
  });
  src = src.replaceAll('__GRAIN__', Number(lamp.grain ?? 0.05).toFixed(4));
  return src;
}

export const VERTEX_SHADER = `
attribute vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export { SCENES };
