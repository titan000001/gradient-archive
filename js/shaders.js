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

#define PI 3.141592653589793
#define TAU 6.283185307179586

float saturate(float x){ return clamp(x, 0.0, 1.0); }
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
  riot: `
vec3 render(vec2 uv, float aspect, float t){
  float tt = t;
  vec2 c = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec2 w1 = vec2(fbm(c * 1.5 + vec2(tt * 0.050, 1.3) + 2.0), fbm(c * 1.5 + vec2(5.2, -tt * 0.044) + 2.0));
  vec2 w2 = vec2(fbm(c * 2.6 + w1 * 1.5 + vec2(-tt * 0.055, 4.0) + 5.0), fbm(c * 2.6 + w1 * 1.5 + vec2(1.7, tt * 0.048) + 5.0));
  float n = fbm(c * 2.1 + w1 * 1.4 + vec2(tt * 0.032, -tt * 0.034) + 3.0);
  float n2 = fbm(c * 4.4 + w2 * 1.2 + vec2(-tt * 0.034, tt * 0.020) + 8.0);

  // ink base with a little deep blue rising through it
  vec3 col = mix(C4, C3 * 0.55, smoothstep(0.0, 0.8, uv.y + 0.14 * (n - 0.5)));

  // electric blue field rolling along the top
  vec2 cBlue = vec2(0.60 + 0.075 * sin(tt * 0.050), 0.93 + 0.020 * sin(tt * 0.074));
  float dB = ellipse(uv, aspect, cBlue, vec2(0.92, 0.60)) + 0.32 * (w2.y - 0.5) + 0.14 * sin(uv.x * 3.5 + uv.y * 2.0 + tt * 0.15);
  col = mix(col, C3 * 0.85, smoothstep(1.22, 0.25, dB) * 0.80);
  col += C2 * 0.95 * smoothstep(1.05, 0.05, dB) * (0.70 + 0.42 * n);
  // slow electric swells sliding across the blue
  float storm = 0.5 + 0.5 * sin(uv.y * 9.0 + uv.x * 3.2 - tt * 0.20 + 2.2 * n + 0.7 * sin(uv.x * 4.0 + tt * 0.09));
  col += (C3 * 0.20 + C2 * 0.14) * pow(storm, 3.0) * smoothstep(1.15, 0.42, dB);

  // a band of magenta where the blue and the heat meet
  float px = uv.x + 0.09 * (w2.x - 0.5);
  float py = uv.y + 0.07 * (w1.y - 0.5);
  float pinkY = 0.62 + 0.055 * sin(tt * 0.060 + 1.0) + 0.014 * sin(uv.x * 4.0 + tt * 0.10);
  float pinkBand = gauss(py, pinkY, 0.18) * smoothstep(0.95, 0.25, px + 0.14 * (w2.y - 0.5));
  col += (C1 * 0.36 + C2 * 0.28) * pinkBand * (0.72 + 0.38 * n);

  // the hot body, roaming and breathing
  vec2 cRed = vec2(0.36 + 0.055 * sin(tt * 0.056) + 0.015 * sin(tt * 0.031 + 0.4), 0.33 + 0.034 * sin(tt * 0.080 + 0.7));
  float dR = ellipse(uv, aspect, cRed, vec2(0.52 * (1.0 + 0.05 * sin(tt * 0.062)), 0.42 * (1.0 + 0.07 * sin(tt * 0.075 + 0.6))))
           + 0.34 * (n - 0.48) + 0.08 * sin(uv.x * 4.0 + uv.y * 2.2 - tt * 0.14);
  float heatPulse = 0.5 + 0.5 * sin(tt * 0.075 + 0.9);
  col = screen(col, C1 * (0.56 + 0.10 * heatPulse) * smoothstep(1.55, 0.72, dR));

  float redM = smoothstep(1.06, 0.58, dR + 0.12 * (n2 - 0.5));
  vec3 redCol = mix(C1 * 0.92, C1 * 1.12 + C0 * 0.035, smoothstep(0.90, 0.15, dR));
  col = mix(col, redCol, redM);
  col += C0 * (0.36 + 0.12 * heatPulse) * smoothstep(0.72, 0.05, dR) * smoothstep(0.62, 0.12, uv.y); // orange heart
  col += C1 * 0.30 * smoothstep(0.70, 0.10, dR);

  // the dark cavity drifting through the warm body
  vec2 cVoid = vec2(0.57 + 0.050 * sin(tt * 0.048 + 1.0), 0.655 + 0.030 * sin(tt * 0.071));
  float dV = ellipse(uv, aspect, cVoid, vec2(0.255 * (1.0 + 0.08 * sin(tt * 0.057 + 0.5)), 0.155 * (1.0 + 0.11 * sin(tt * 0.068 + 2.0))))
           + 0.36 * (n - 0.48) + 0.10 * (w2.x - 0.5);
  float voidM = smoothstep(1.04, 0.60, dV);
  col += (C1 * 0.20 + C2 * 0.22) * exp(-pow((dV - 1.06) / 0.16, 2.0)) * (1.0 - voidM * 0.8);
  col = mix(col, C4 * 0.50, voidM * 0.965);

  // acid-yellow core orbiting the left
  vec2 cY = vec2(0.105 + 0.032 * sin(tt * 0.070 + 0.4), 0.455 + 0.032 * sin(tt * 0.055));
  float dY = ellipse(uv, aspect, cY, vec2(0.17, 0.185)) + 0.38 * (w2.x - 0.48) + 0.10 * (n2 - 0.5);
  col += (C1 * 0.25 + C0 * 0.34) * smoothstep(1.90, 0.60, dY);
  col = mix(col, mix(C0, C1, 0.06) * 1.04, smoothstep(1.02, 0.42, dY) * 0.96);
  col += C0 * 0.48 * smoothstep(0.55, 0.0, dY);

  // a cooler violet breath in the lower-right corner
  float cool = smoothstep(0.70, 0.05, ellipse(uv, aspect, vec2(0.94 + 0.035 * sin(tt * 0.052), 0.04 + 0.020 * sin(tt * 0.066 + 1.0)), vec2(0.32, 0.22))) * 0.30;
  col = mix(col, C3 * 0.55, cool);

  // embers drifting up through the hot half
  float embers = pow(vnoise(vec2(c.x * 7.5 - tt * 0.10, c.y * 5.2 - tt * 0.15) + 3.0), 10.0);
  embers += 0.6 * pow(vnoise(vec2(c.x * 12.0 + 2.0, c.y * 9.0 - tt * 0.22) + 7.0), 11.0);
  col += C0 * 0.30 * embers * smoothstep(0.16, 0.62, uv.y) * smoothstep(0.90, 0.25, uv.x);

  // living surface
  col *= 0.88 + 0.22 * n;
  col += C1 * 0.09 * (n2 - 0.45);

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
  float x = uv.x * aspect;
  float d = (uv.y - yc) / width;
  float body = exp(-d * d * 1.55);
  float drift = t * 0.060 + seed * 2.3 + v * 9.0 * flow;
  float r1 = fbm(vec2(x * 2.3 + seed * 3.1 + v * 13.0 * flow, drift));
  float r2 = fbm(vec2(x * 7.0 + seed * 5.7 + v * 21.0 * flow + d * 0.28 + 0.30 * sin(drift * 0.7 + x), drift * 1.5 + 4.0));
  float rays = smoothstep(0.31, 0.73, r1 * 0.72 + r2 * 0.40);
  rays = 0.08 + 0.92 * rays;
  float tails = 0.55 + 0.45 * smoothstep(1.25, -0.55, d);
  return body * rays * tails;
}

vec3 render(vec2 uvIn, float aspect, float t){
  float tt = t;
  float var = clamp(u_variation, 0.0, 1.0);
  float vp = var * TAU;
  // Wider field of view: the crest of the top curtain, the whole ribbon and
  // more of the field fit in frame, with dark sky above the light.
  const float FOV = 0.78;
  vec2 uv = (uvIn - 0.5) / FOV + vec2(0.5, 0.49);
  float x = uv.x * aspect;
  vec2 c = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float n = fbm(c * vec2(2.0, 2.6) + vec2(tt * 0.032, -tt * 0.026) + 3.0 + var * 2.0);
  float n2 = fbm(c * vec2(4.5, 5.5) + vec2(-tt * 0.038, tt * 0.020) + 5.0 + var * 3.0);

  // variation shapes: each one swings the curtains and the colour balance
  float topLift = 0.030 * sin(vp + 0.6);
  float topWave = 0.048 + 0.020 * sin(vp * 1.3 + 0.2);
  float topPhase = 1.9 * sin(vp * 0.5 + 1.0);
  float ribbonY = 0.482 + 0.022 * sin(vp * 0.9 + 2.2);
  float ribbonSlope = 0.120 + 0.032 * sin(vp * 1.1 + 0.4);
  float ribbonPhase = 2.4 * sin(vp * 0.7 + 0.3);
  float groundY = 0.060 + 0.026 * sin(vp * 1.4 + 1.0);
  float groundPhase = 2.0 * sin(vp * 0.6 + 2.0);
  float tone = 0.5 + 0.5 * sin(vp * 0.8 + 0.5);

  // deep green night
  vec3 col = mix(C4 * 0.72, C4, smoothstep(0.15, 0.85, uv.y));
  col = mix(col, C3 * 0.30, smoothstep(0.08, 0.56, uv.y + 0.10 * (n - 0.5)) * 0.55);
  col *= 0.82 + 0.30 * n;

  // top curtain: lime light pouring down from above, its crest now in frame
  float c1 = 0.958 + topLift + 0.030 * sin(tt * 0.055 + 0.4)
           + topWave * sin(uv.x * 2.7 + tt * 0.10 + topPhase)
           + 0.020 * sin(uv.x * 6.4 - tt * 0.12 + 1.0 + topPhase * 0.6);
  float a1 = aurora(uv, aspect, c1, 0.160, tt, 1.7, var, 1.0);
  float run1 = 0.68 + 0.32 * sin(uv.x * 5.2 - tt * 0.20 + 0.8 * sin(uv.x * 2.4 + tt * 0.06 + topPhase * 0.5));
  col += C3 * 0.22 * exp(-pow((uv.y - c1 + 0.02) / 0.30, 2.0)) * (0.55 + 0.45 * n);
  col += mix(C1, C0, 0.10 + 0.20 * tone) * (0.68 + 0.05 * tone) * a1;
  col += C0 * (0.08 * a1 + (0.60 + 0.08 * tone) * a1 * a1 * run1);
  col += C2 * 0.22 * exp(-pow((uv.y - c1 + 0.17) / 0.10, 2.0)) * (0.5 + 0.5 * n2) * run1;
  // a dim second veil behind the main curtain, its own glow travelling the other way
  float c1b = c1 - 0.15 + 0.032 * sin(uv.x * 4.0 - tt * 0.10 + topPhase * 0.8);
  float a1b = aurora(uv, aspect, c1b, 0.075, tt * 0.95, 3.3, var, 1.4);
  float run1b = 0.70 + 0.30 * sin(uv.x * 3.9 + tt * 0.15 + 2.0 + topPhase * 0.7);
  col += (C2 * 0.34 * a1b + C1 * 0.22 * a1b) * run1b;

  // breath between curtains (laid down before the foreground ribbon)
  col *= 1.0 - 0.40 * gauss(uv.y, 0.640 + topLift * 0.6 + 0.036 * sin(uv.x * 2.0 + tt * 0.075 + topPhase), 0.080);

  // bottom field: lime ground mist with its own low aurora
  float c3 = groundY + 0.052 * sin(uv.x * 3.3 + tt * 0.09 + 0.5 + groundPhase) + 0.024 * sin(uv.x * 7.8 - tt * 0.12 + groundPhase * 0.7);
  float a3 = aurora(uv, aspect, c3, 0.160, tt * 0.95, 9.2, var, 1.1);
  float fill = smoothstep(c3 + 0.03, c3 - 0.15, uv.y + 0.05 * (n2 - 0.48));
  float run3 = 0.76 + 0.24 * sin(uv.x * 4.4 - tt * 0.17 + 0.7 + groundPhase);
  col += C2 * 0.22 * fill;
  col += C1 * (0.40 * a3 + 0.52 * fill) * run3;
  col += C0 * (0.10 * a3 * a3 + 0.32 * fill * fill * run3);

  // dark fold above the bright ground
  col *= 1.0 - 0.34 * gauss(uv.y, c3 + 0.235, 0.055);

  // the green ribbon crossing the field in front; its path tilts and bows with the variation
  float c2 = ribbonY - ribbonSlope * uv.x
           + (0.042 + 0.012 * sin(vp * 1.7 + 0.3)) * sin(uv.x * 4.8 + tt * 0.10 + ribbonPhase)
           + 0.020 * sin(uv.x * 9.7 - tt * 0.13 + 1.0 + ribbonPhase * 1.2)
           + 0.012 * sin(tt * 0.06 + 0.8 * vp);
  float a2 = aurora(uv, aspect, c2, 0.062 + 0.010 * sin(vp * 1.2 + 1.0), tt * 1.35, 5.1, var, 0.8);
  float run2 = 0.72 + 0.28 * sin(uv.x * 5.4 - tt * 0.22 + 0.9 * sin(uv.x * 2.5 + tt * 0.07 + ribbonPhase));
  float halo2 = exp(-pow((uv.y - c2) / 0.13, 2.0)) * (0.86 + 0.14 * sin(uv.x * 3.1 - tt * 0.11 + 1.0 + ribbonPhase));
  col += C3 * 0.42 * halo2;
  float tealAmt = 0.075 + 0.032 * sin(vp * 1.1 + 2.4);
  col += vec3(0.012, tealAmt, tealAmt * 1.27) * gauss(uv.y, c2 + 0.03, 0.085) * (0.5 + 0.5 * n);
  col += (C2 * 0.84 + C1 * 0.74) * a2 * run2 + C0 * (0.70 + 0.08 * tone) * a2 * a2 * run2;
  col += C1 * 0.26 * aurora(uv, aspect, c2 + 0.078, 0.035, tt * 1.45, 7.3, var, 1.2) * (0.75 + 0.25 * run2);

  // tiny cold sparks, turning very slowly; their field slides with the variation
  vec2 sp = vec2(uv.x * aspect + tt * 0.003 + var * 7.0, uv.y + var * 3.0);
  float stars = starField(sp, 34.0, 2.0 + var * 11.0, tt, 0.90, 0.042) + 0.7 * starField(sp, 64.0, 6.0 + var * 17.0, tt, 0.88, 0.038);
  vec3 sc = mix(C0, vec3(0.70, 0.88, 1.0), 0.55);
  col += sc * stars * 0.85 * (0.35 + 0.65 * smoothstep(0.15, 0.75, uv.y));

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
