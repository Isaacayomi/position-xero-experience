"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

/**
 * v5 pinned morph stage (original code/shaders, generated canvas textures only).
 *
 * Contract with the page:
 *   window.__stageP        0..1 pinned-sequence progress (CSS var --px mirrors it)
 *   window.__lenisVelocity Lenis scroll velocity, clamped to ±30 here
 *
 * Segments over __stageP:
 *   0.00–0.12  hero     distressed XERO wordmark in front of the glass X
 *   0.12–0.24  demand   wordmark noise-dissolves, glass X rotates/scales up,
 *                       halftone-dot X fades in
 *   0.26–0.50  proof    7 curved screenshot planes + dome fade in .26–.30,
 *                       out .48–.50 (no bleed into demand); active plane large
 *                       centre-right, neighbours cropped by the frame
 *   0.48–0.82  light    clear colour + fog lerp to pale #eef1f3 (done by .52),
 *                       pale halftone X, glass X large but faint
 *   0.82–1.00  services dark return complete by .88, ghost HAND-BUILT outline,
 *                       tilted rotating
 *                       screenshot plane, glass X small in the corner
 *
 * Velocity (±30 clamp) feeds chromatic aberration, bloom strength and rotation.
 * Pointer parallax, DPR cap, resize/mobile fit, reduced-motion = frozen time,
 * no velocity/parallax (scroll progress still morphs the stage).
 */

declare global {
  interface Window {
    __stageP?: number;
    __lenisVelocity?: number;
  }
}

/* ---------------------------------- utils --------------------------------- */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const clamp01 = (v: number) => clamp(v, 0, 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Smoothstepped segment progress: 0 before a, 1 after b. */
const seg = (p: number, a: number, b: number) => {
  const t = clamp01((p - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Deterministic RNG so generated textures are stable between loads. */
function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function hexA(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

type Key = {
  p: number; x: number; y: number; z: number; s: number;
  rx: number; ry: number; rz: number; fade: number;
};
/** Piecewise keyframe sampling with smootherstep easing inside each span. */
function sampleKeys(keys: Key[], p: number): Key {
  if (p <= keys[0].p) return keys[0];
  for (let i = 1; i < keys.length; i++) {
    if (p <= keys[i].p) {
      const a = keys[i - 1], b = keys[i];
      const t0 = clamp01((p - a.p) / (b.p - a.p));
      const t = t0 * t0 * t0 * (t0 * (t0 * 6 - 15) + 10);
      return {
        p, x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t),
        s: lerp(a.s, b.s, t), rx: lerp(a.rx, b.rx, t), ry: lerp(a.ry, b.ry, t),
        rz: lerp(a.rz, b.rz, t), fade: lerp(a.fade, b.fade, t),
      };
    }
  }
  return keys[keys.length - 1];
}

/* --------------------------- generated textures --------------------------- */

/** Distressed XERO letterforms drawn as vector paths, then eroded. */
function xeroPath(): Path2D {
  const p = new Path2D();
  const poly = (pts: [number, number][]) => {
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
  };
  poly([[70,105],[275,105],[350,245],[425,105],[630,105],[465,320],[630,535],[425,535],[350,395],[275,535],[70,535],[235,320]]); // X
  poly([[700,105],[1090,105],[1090,200],[830,200],[830,272],[1045,272],[1045,368],[830,368],[830,440],[1090,440],[1090,535],[700,535]]); // E
  poly([[1150,105],[1435,105],[1535,195],[1535,335],[1455,395],[1545,535],[1355,535],[1282,402],[1278,535],[1150,535]]); // R
  poly([[1278,200],[1405,200],[1412,302],[1278,302]]); // R counter
  p.roundRect(1600, 105, 385, 430, 95);
  p.roundRect(1722, 218, 142, 204, 58); // O ring
  return p;
}
function xeroTexture() {
  const c = document.createElement("canvas");
  c.width = 2048; c.height = 640;
  const x = c.getContext("2d")!;
  const path = xeroPath();
  x.globalCompositeOperation = "lighter";
  x.save(); x.translate(-7, 0); x.fillStyle = "rgba(46,230,255,.5)"; x.fill(path, "evenodd"); x.restore();
  x.save(); x.translate(7, 0); x.fillStyle = "rgba(255,106,31,.32)"; x.fill(path, "evenodd"); x.restore();
  x.globalCompositeOperation = "source-over";
  x.shadowColor = "rgba(242,245,247,.95)"; x.shadowBlur = 16;
  x.fillStyle = "#F2F5F7"; x.fill(path, "evenodd");
  x.shadowBlur = 0; x.fill(path, "evenodd");
  // erosion: speckle + scratches punched out of the fill
  x.globalCompositeOperation = "destination-out";
  const rnd = rng(1234);
  for (let i = 0; i < 850; i++) {
    x.globalAlpha = 0.2 + rnd() * 0.7;
    x.beginPath(); x.arc(rnd() * 2048, 60 + rnd() * 520, rnd() * rnd() * 3.6 + 0.4, 0, 7); x.fill();
  }
  for (let i = 0; i < 70; i++) {
    x.globalAlpha = 0.15 + rnd() * 0.45;
    x.fillRect(rnd() * 2048, 80 + rnd() * 480, 10 + rnd() * 80, 1 + rnd() * 2.5);
  }
  x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft white radial glow; tinted per segment via material colour. */
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(255,255,255,.9)");
  g.addColorStop(0.4, "rgba(255,255,255,.38)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

type Project = {
  name: string; kicker: string; headline: string; sub: string;
  bg: string; fg: string; ac: string;
};
const PROJECTS: Project[] = [
  { name: "Cognexa",       kicker: "AUTOMATION + CUSTOM BUILDS", headline: "AI systems that answer first.",          sub: "Automation + custom AI builds",        bg: "#07131f", fg: "#F2F5F7", ac: "#2EE6FF" },
  { name: "Tiny Homes SA", kicker: "CONFIGURATOR + PAID SEARCH", headline: "Your tiny home, priced online.",         sub: "Configure · price · enquire",          bg: "#f4ede1", fg: "#221a12", ac: "#c96f2e" },
  { name: "Otaku Kulture", kicker: "STORE + SOCIAL DEMAND",      headline: "Merch for the fandom.",                  sub: "Anime + car culture, shipped fast",    bg: "#160a24", fg: "#ffffff", ac: "#ff4fa3" },
  { name: "Cajee Botes",   kicker: "LOCAL SEO + BOOKING",        headline: "Care that keeps you moving.",            sub: "Book an assessment on WhatsApp",       bg: "#eef6f7", fg: "#0d2b33", ac: "#0e7c8c" },
  { name: "Vital Socks",   kicker: "CUSTOM SHOPIFY + SEO",       headline: "Compression that fits your shift.",      sub: "Fit finder · sized in seconds",        bg: "#0d2b1f", fg: "#f2fbf5", ac: "#3ddc84" },
  { name: "Austek",        kicker: "INDUSTRIAL SITE + LOCAL SEO", headline: "Coded welding. Stainless fabrication.", sub: "Request a quote",                      bg: "#14181d", fg: "#eef2f5", ac: "#f59e0b" },
  { name: "Peak Leads",    kicker: "3D SITE + SEO",              headline: "Booked calls for SA trades.",            sub: "3D site + search",                     bg: "#0a1428", fg: "#ffffff", ac: "#2EE6FF" },
];

function rr(x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number, r: number) {
  x.beginPath(); x.roundRect(a, b, w, h, r);
}
function wrap(x: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const trial = line ? `${line} ${w}` : w;
    if (x.measureText(trial).width > maxW && line) { lines.push(line); line = w; }
    else line = trial;
  }
  if (line) lines.push(line);
  return lines;
}

/** Fake-but-plausible website screenshot, drawn per project in brand colours. */
function screenshotTexture(pr: Project, seed: number) {
  const W = 1024, H = 640;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  const rnd = rng(seed);
  const dark = pr.bg !== "#f4ede1" && pr.bg !== "#eef6f7";

  x.fillStyle = pr.bg; x.fillRect(0, 0, W, H);
  // faint blueprint grid
  x.strokeStyle = hexA(pr.ac, 0.09); x.lineWidth = 1;
  for (let gx = 0; gx <= W; gx += 64) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke(); }
  for (let gy = 0; gy <= H; gy += 64) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); }
  // accent wash top-left
  const wash = x.createRadialGradient(120, 40, 0, 120, 40, 620);
  wash.addColorStop(0, hexA(pr.ac, dark ? 0.34 : 0.2)); wash.addColorStop(1, hexA(pr.ac, 0));
  x.fillStyle = wash; x.fillRect(0, 0, W, H);

  // browser chrome
  x.fillStyle = "rgba(9,14,19,.94)"; x.fillRect(0, 0, W, 54);
  ["#2EE6FF", "#8b7cf6", "#FF6A1F"].forEach((col, i) => {
    x.fillStyle = col; x.beginPath(); x.arc(34 + i * 30, 27, 7, 0, 7); x.fill();
  });
  x.fillStyle = "rgba(255,255,255,.1)"; rr(x, 140, 13, 380, 28, 14); x.fill();
  x.fillStyle = "rgba(214,221,227,.85)";
  x.font = "500 17px ui-monospace, Menlo, monospace"; x.textBaseline = "middle";
  x.fillText(`${pr.name.toLowerCase().replace(/[^a-z]+/g, "")}.co.za`, 160, 28);

  // site nav
  x.fillStyle = pr.fg; x.font = "900 30px Archivo, Arial, sans-serif";
  x.fillText(pr.name, 48, 102);
  x.font = "500 16px ui-monospace, Menlo, monospace";
  x.fillStyle = hexA(pr.fg, 0.62);
  x.fillText("HOME   WORK   ABOUT   CONTACT", 470, 102);
  x.fillStyle = pr.ac; rr(x, 884, 82, 104, 40, 20); x.fill();
  x.fillStyle = "#0b1116"; x.font = "700 17px Inter, Arial, sans-serif";
  x.fillText("Enquire", 904, 103);

  // hero copy
  x.fillStyle = pr.ac; x.font = "600 16px ui-monospace, Menlo, monospace";
  x.fillText(pr.kicker.split("").join(" "), 48, 176);
  x.fillStyle = pr.fg; x.font = "900 62px Archivo, Arial, sans-serif";
  const lines = wrap(x, pr.headline, 480).slice(0, 3);
  lines.forEach((ln, i) => x.fillText(ln, 48, 232 + i * 66));
  const afterHead = 232 + lines.length * 66;
  x.fillStyle = hexA(pr.fg, 0.72); x.font = "400 25px Inter, Arial, sans-serif";
  wrap(x, pr.sub, 460).slice(0, 2).forEach((ln, i) => x.fillText(ln, 48, afterHead + 6 + i * 34));
  // CTA row
  const ctaY = Math.min(afterHead + 92, 478);
  x.fillStyle = pr.ac; rr(x, 48, ctaY, 176, 52, 26); x.fill();
  x.fillStyle = "#0b1116"; x.font = "700 20px Inter, Arial, sans-serif";
  x.fillText("Get a quote", 78, ctaY + 27);
  x.strokeStyle = hexA(pr.fg, 0.45); x.lineWidth = 2; rr(x, 244, ctaY, 176, 52, 26); x.stroke();
  x.fillStyle = hexA(pr.fg, 0.85); x.fillText("See the work", 272, ctaY + 27);

  // visual panel
  const px = 596, py = 150, pw = 380, ph = 348;
  const grad = x.createLinearGradient(px, py, px + pw, py + ph);
  grad.addColorStop(0, hexA(pr.ac, 0.95));
  grad.addColorStop(0.55, hexA(pr.ac, 0.4));
  grad.addColorStop(1, "rgba(4,8,12,.92)");
  x.save(); rr(x, px, py, pw, ph, 18); x.clip();
  x.fillStyle = grad; x.fillRect(px, py, pw, ph);
  for (let i = 0; i < 26; i++) { // sparkle dust in panel
    x.fillStyle = `rgba(255,255,255,${0.12 + rnd() * 0.4})`;
    x.beginPath(); x.arc(px + rnd() * pw, py + rnd() * ph, 1 + rnd() * 2.4, 0, 7); x.fill();
  }
  x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 1.5;
  x.beginPath(); x.arc(px + pw - 70, py + 86, 92, 0, 7); x.stroke();
  x.beginPath(); x.arc(px + pw - 70, py + 86, 58, 0, 7); x.stroke();
  const initials = pr.name.split(" ").map((w) => w[0]).join("");
  x.fillStyle = "rgba(255,255,255,.94)"; x.font = "900 96px Archivo, Arial, sans-serif";
  x.fillText(initials, px + 34, py + 104);
  x.fillStyle = "#FFD166"; x.font = "400 24px Arial, sans-serif";
  x.fillText("★★★★★", px + pw - 158, py + 46);
  [0.62, 0.46, 0.32].forEach((f, i) => {
    x.fillStyle = `rgba(255,255,255,${0.82 - i * 0.2})`;
    rr(x, px + 34, py + ph - 118 + i * 36, pw * f, 15, 8); x.fill();
  });
  x.restore();
  x.strokeStyle = hexA(pr.ac, 0.55); x.lineWidth = 2; rr(x, px, py, pw, ph, 18); x.stroke();

  // footer chips
  ["Enquiries tracked", "Found on Google + AI", "Live in 7 days"].forEach((label, i) => {
    const cx = 48 + i * 312;
    x.strokeStyle = hexA(pr.fg, 0.3); x.lineWidth = 1.5; rr(x, cx, 552, 296, 56, 10); x.stroke();
    x.fillStyle = pr.ac; x.beginPath(); x.arc(cx + 28, 580, 6, 0, 7); x.fill();
    x.fillStyle = hexA(pr.fg, 0.88); x.font = "600 15px ui-monospace, Menlo, monospace";
    x.fillText(label.toUpperCase(), cx + 48, 581);
  });

  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Ghost outline word for the services segment; redrawn once webfonts land. */
function ghostTexture() {
  const c = document.createElement("canvas");
  c.width = 2048; c.height = 360;
  const x = c.getContext("2d")!;
  const draw = () => {
    x.clearRect(0, 0, c.width, c.height);
    x.font = "900 262px Archivo, Arial, sans-serif";
    x.textAlign = "center"; x.textBaseline = "middle";
    const w = x.measureText("HAND-BUILT").width;
    x.save();
    x.translate(1024, 186);
    x.scale(Math.min(1, 1960 / w), 1);
    x.lineWidth = 2.4; x.strokeStyle = "rgba(46,230,255,.4)";
    x.strokeText("HAND-BUILT", 5, 4);
    x.lineWidth = 2; x.strokeStyle = "rgba(242,245,247,.85)";
    x.strokeText("HAND-BUILT", 0, 0);
    x.restore();
  };
  draw();
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return { tex: t, redraw: () => { draw(); t.needsUpdate = true; } };
}

/* --------------------------------- shaders -------------------------------- */

const GLASS_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){
  vP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const GLASS_FRAG = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vP;
uniform float uTime; uniform float uFade; uniform float uLight;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
void main(){
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
  float mottle = noise(vP.xy * 2.6 + uTime * 0.03) * 0.6 + noise(vP.xy * 7.0) * 0.4;
  vec3 deep = mix(vec3(0.008, 0.055, 0.075), vec3(0.72, 0.80, 0.84), uLight);
  vec3 teal = mix(vec3(0.02, 0.17, 0.23),    vec3(0.55, 0.70, 0.76), uLight);
  vec3 col = mix(deep, teal, mottle * 0.75);
  vec2 g = abs(fract(vP.xy * 2.2) - 0.5);
  float grid = smoothstep(0.48, 0.5, max(g.x, g.y));
  col += mix(vec3(0.18, 0.9, 1.0), vec3(0.2, 0.45, 0.55), uLight) * grid * 0.10;
  vec3 iri = 0.5 + 0.5 * cos(6.2831 * (fres * 0.9 + vec3(0.52, 0.38, 0.18) + mottle * 0.22));
  col += iri * fres * mix(0.5, 0.14, uLight);
  col += vec3(0.18, 0.9, 1.0) * pow(fres, 3.0) * mix(0.8, 0.1, uLight);
  col *= 0.42 + 0.58 * uFade; // dimmer glass is darker glass, not just thinner
  float a = (0.62 + fres * 0.38) * uFade * (1.0 - uLight * 0.3);
  gl_FragColor = vec4(col, a);
}`;

const WORD_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const WORD_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uTex; uniform float uMorph; uniform float uVel;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
void main(){
  float ca = 0.0016 + abs(uVel) * 0.00016;
  vec4 c;
  c.r = texture2D(uTex, vUv + vec2(ca, 0.0)).r;
  c.g = texture2D(uTex, vUv).g;
  c.b = texture2D(uTex, vUv - vec2(ca, 0.0)).b;
  c.a = texture2D(uTex, vUv).a;
  float n = noise(vUv * vec2(90.0, 28.0)) * 0.65 + noise(vUv * vec2(22.0, 8.0)) * 0.35;
  float dissolve = smoothstep(uMorph - 0.08, uMorph + 0.12, n + (1.0 - vUv.y) * 0.18);
  gl_FragColor = vec4(c.rgb * 0.92, c.a * dissolve);
}`;

const DOT_VERT = /* glsl */ `
attribute float aSize; attribute float aRand;
uniform float uTime; uniform float uPixelRatio; uniform float uVel;
varying float vRand;
void main(){
  vRand = aRand;
  vec3 pos = position;
  pos.z += sin(uTime * 0.7 + aRand * 6.2831) * 0.035;
  pos.x += uVel * 0.0016 * aRand;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = aSize * uPixelRatio * (13.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const DOT_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity;
varying float vRand;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.3, d) * uOpacity * (0.78 + 0.22 * vRand);
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor, a);
}`;

const CHROMATIC = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uAmount: { value: 0.0006 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tDiffuse; uniform float uAmount;
    void main(){
      vec2 dir = vUv - 0.5;
      vec4 c;
      c.r = texture2D(tDiffuse, vUv + dir * uAmount * 2.0).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv - dir * uAmount * 2.0).b;
      c.a = texture2D(tDiffuse, vUv).a;
      gl_FragColor = c;
    }`,
};

/* ------------------------------- geometry --------------------------------- */

/** Plane bent backwards at the edges so gallery cards read as curved. */
function curvedPlane(w: number, h: number, bend: number) {
  const geo = new THREE.PlaneGeometry(w, h, 28, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i);
    pos.setZ(i, -bend * px * px - bend * 0.35 * py * py);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Latitude/longitude line sphere — the violet proof dome. */
function domeGeometry(radius: number) {
  const pts: number[] = [];
  const push = (a: THREE.Vector3, b: THREE.Vector3) => pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
  for (let lat = -75; lat <= 75; lat += 15) {
    const phi = (lat * Math.PI) / 180;
    const ringR = radius * Math.cos(phi), y = radius * Math.sin(phi);
    for (let i = 0; i < 96; i++) {
      const t0 = (i / 96) * Math.PI * 2, t1 = ((i + 1) / 96) * Math.PI * 2;
      push(new THREE.Vector3(Math.cos(t0) * ringR, y, Math.sin(t0) * ringR),
           new THREE.Vector3(Math.cos(t1) * ringR, y, Math.sin(t1) * ringR));
    }
  }
  for (let lon = 0; lon < 180; lon += 15) {
    const th = (lon * Math.PI) / 180;
    for (let i = 0; i < 72; i++) {
      const p0 = -Math.PI / 2 + (i / 72) * Math.PI;
      const p1 = -Math.PI / 2 + ((i + 1) / 72) * Math.PI;
      const v = (phi: number) => new THREE.Vector3(
        radius * Math.cos(phi) * Math.cos(th), radius * Math.sin(phi),
        radius * Math.cos(phi) * Math.sin(th));
      push(v(p0), v(p1));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

/* --------------------------------- scene ---------------------------------- */

// Glass X choreography across the pinned sequence.
const GLASS_KEYS: Key[] = [
  { p: 0.00, x: 0.85, y: 0.30, z: -0.70, s: 1.22, rx: 0.00, ry: -0.28, rz: 0.00, fade: 1.00 },
  { p: 0.12, x: 0.85, y: 0.32, z: -0.70, s: 1.24, rx: 0.02, ry: -0.02, rz: 0.00, fade: 1.00 },
  { p: 0.17, x: 2.05, y: 0.48, z: -1.05, s: 1.08, rx: 0.08, ry: 0.45,  rz: -0.03, fade: 0.58 },
  { p: 0.24, x: 2.70, y: 0.58, z: -1.30, s: 0.98, rx: 0.12, ry: 0.95,  rz: -0.06, fade: 0.46 },
  { p: 0.36, x: 3.25, y: 0.95, z: -2.30, s: 0.85, rx: 0.08, ry: 1.70,  rz: 0.00, fade: 0.36 },
  { p: 0.48, x: 2.60, y: 0.45, z: -1.70, s: 1.05, rx: 0.05, ry: 2.20,  rz: 0.00, fade: 0.22 },
  { p: 0.65, x: 1.90, y: 0.20, z: -1.45, s: 1.55, rx: 0.00, ry: 2.70,  rz: 0.00, fade: 0.2 },
  { p: 0.82, x: 2.45, y: 0.85, z: -1.20, s: 1.00, rx: 0.06, ry: 3.20,  rz: 0.00, fade: 0.28 },
  { p: 1.00, x: 4.15, y: 2.35, z: -0.40, s: 0.42, rx: 0.12, ry: 3.5,   rz: 0.06, fade: 0.95 },
];
// Halftone-dot X choreography (fade = opacity factor).
const DOT_KEYS: Key[] = [
  { p: 0.00, x: 2.00, y: 0.00, z: -1.10, s: 1.00, rx: 0, ry: 0, rz: 0, fade: 0.00 },
  { p: 0.12, x: 2.00, y: 0.05, z: -1.10, s: 1.05, rx: 0, ry: 0, rz: 0, fade: 0.00 },
  { p: 0.17, x: 2.25, y: 0.12, z: -1.05, s: 1.14, rx: 0, ry: 0, rz: 0, fade: 0.95 },
  { p: 0.24, x: 2.35, y: 0.15, z: -1.05, s: 1.18, rx: 0, ry: 0, rz: 0, fade: 1.00 },
  { p: 0.36, x: 2.85, y: 0.35, z: -1.90, s: 1.35, rx: 0, ry: 0, rz: 0, fade: 0.26 },
  { p: 0.48, x: 2.40, y: 0.25, z: -1.60, s: 1.45, rx: 0, ry: 0, rz: 0, fade: 0.34 },
  { p: 0.65, x: 1.70, y: 0.00, z: -1.30, s: 1.75, rx: 0, ry: 0, rz: 0, fade: 0.95 },
  { p: 0.82, x: 1.90, y: 0.20, z: -1.40, s: 1.55, rx: 0, ry: 0, rz: 0, fade: 0.50 },
  { p: 0.93, x: 2.20, y: 0.40, z: -1.60, s: 1.30, rx: 0, ry: 0, rz: 0, fade: 0.00 },
  { p: 1.00, x: 2.20, y: 0.40, z: -1.60, s: 1.30, rx: 0, ry: 0, rz: 0, fade: 0.00 },
];

export default function Scene() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    const bg = new THREE.Color(0x05070a);
    const DARK = new THREE.Color(0x05070a);
    const PALE = new THREE.Color(0xeef1f3);
    scene.background = bg;
    scene.fog = new THREE.Fog(0x05070a, 11, 24);
    const fog = scene.fog as THREE.Fog;
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    camera.position.set(0, 0, 11);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight), 0.34, 0.5, 0.82);
    composer.addPass(bloom);
    const chromatic = new ShaderPass(CHROMATIC);
    composer.addPass(chromatic);
    composer.addPass(new OutputPass());

    /* glow backdrop */
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTexture(), transparent: true, opacity: 0.2,
      depthWrite: false, blending: THREE.AdditiveBlending, color: 0x2ee6ff,
    });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(16, 10.5), glowMat);
    glow.position.z = -3.4;
    glow.renderOrder = -3;
    scene.add(glow);

    /* warped blueprint cylinder */
    const cylGeo = new THREE.CylinderGeometry(6.4, 6.4, 9, 36, 10, true);
    const cp = cylGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const y = cp.getY(i);
      const w = 1 + Math.sin(y * 0.75) * 0.06 + Math.cos(y * 1.7) * 0.02;
      cp.setX(i, cp.getX(i) * w); cp.setZ(i, cp.getZ(i) * w);
    }
    const cylMat = new THREE.LineBasicMaterial({ color: 0x2e7d8c, transparent: true, opacity: 0.07, depthWrite: false, depthTest: false });
    const cyl = new THREE.LineSegments(new THREE.WireframeGeometry(cylGeo), cylMat);
    cyl.position.z = -2.4;
    cyl.renderOrder = -2;
    scene.add(cyl);

    /* glass X slab */
    const shape = new THREE.Shape();
    const pts: [number, number][] = [
      [-1.85, 2.15], [-0.82, 2.15], [0, 0.8], [0.82, 2.15], [1.85, 2.15], [0.68, 0],
      [1.85, -2.15], [0.82, -2.15], [0, -0.8], [-0.82, -2.15], [-1.85, -2.15], [-0.68, 0],
    ];
    pts.forEach(([px, py], i) => (i ? shape.lineTo(px, py) : shape.moveTo(px, py)));
    shape.closePath();
    const glassGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.5, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.11, bevelSegments: 4,
    });
    glassGeo.center();
    const glassMat = new THREE.ShaderMaterial({
      vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG,
      uniforms: { uTime: { value: 0 }, uFade: { value: 1 }, uLight: { value: 0 } },
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
    });
    const glass = new THREE.Group();
    glass.add(new THREE.Mesh(glassGeo, glassMat));
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x9be9ff, transparent: true, opacity: 0.6 });
    const outline = pts.map(([px, py]) => new THREE.Vector3(px, py, 0.4));
    const edgeGeo = new THREE.BufferGeometry().setFromPoints(outline);
    const edgeF = new THREE.LineLoop(edgeGeo, edgeMat);
    const edgeB = new THREE.LineLoop(edgeGeo, edgeMat);
    edgeB.position.z = -0.8;
    glass.add(edgeF, edgeB);
    scene.add(glass);

    /* distressed XERO wordmark */
    const wordMat = new THREE.ShaderMaterial({
      vertexShader: WORD_VERT, fragmentShader: WORD_FRAG,
      uniforms: {
        uTex: { value: xeroTexture() }, uMorph: { value: 0 }, uVel: { value: 0 },
      },
      transparent: true, depthWrite: false,
    });
    const word = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 3), wordMat);
    word.position.set(0, 0.28, 1.15);
    scene.add(word);

    /* halftone-dot X */
    const dotPos: number[] = [], dotSize: number[] = [], dotRand: number[] = [];
    const dotRng = rng(777);
    for (let gx = -3.3; gx <= 3.3; gx += 0.16) {
      for (let gy = -2.55; gy <= 2.55; gy += 0.16) {
        const d = Math.min(Math.abs(gy - gx * 0.78), Math.abs(gy + gx * 0.78));
        if (d < 0.6 && Math.abs(gx) < 3.25) {
          dotPos.push(gx, gy, -0.2 + dotRng() * 0.4);
          dotSize.push(2.2 + (1 - d / 0.6) * 4.6 + dotRng() * 1.2);
          dotRand.push(dotRng());
        }
      }
    }
    const dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute("position", new THREE.Float32BufferAttribute(dotPos, 3));
    dotGeo.setAttribute("aSize", new THREE.Float32BufferAttribute(dotSize, 1));
    dotGeo.setAttribute("aRand", new THREE.Float32BufferAttribute(dotRand, 1));
    const dotMat = new THREE.ShaderMaterial({
      vertexShader: DOT_VERT, fragmentShader: DOT_FRAG,
      uniforms: {
        uTime: { value: 0 }, uPixelRatio: { value: 1 }, uVel: { value: 0 },
        uColor: { value: new THREE.Color(0x3fd2e8) }, uOpacity: { value: 0 },
      },
      transparent: true, depthWrite: false,
    });
    const halftone = new THREE.Points(dotGeo, dotMat);
    scene.add(halftone);

    /* proof gallery: dome + 7 curved screenshot planes on an arc */
    const gallery = new THREE.Group();
    scene.add(gallery);
    const domeMat = new THREE.LineBasicMaterial({
      color: 0x8b7cf6, transparent: true, opacity: 0, depthWrite: false,
    });
    const dome = new THREE.LineSegments(domeGeometry(6.9), domeMat);
    dome.scale.set(1, 0.76, 0.55);
    dome.position.z = -3.3;
    gallery.add(dome);

    const cardGeo = curvedPlane(5.7, 3.56, 0.045);
    const cards = PROJECTS.map((pr, i) => {
      const group = new THREE.Group();
      const backMat = new THREE.MeshBasicMaterial({
        color: 0x171233, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
      });
      const back = new THREE.Mesh(cardGeo, backMat);
      back.scale.setScalar(1.018); back.position.z = -0.035;
      const frontMat = new THREE.MeshBasicMaterial({
        map: screenshotTexture(pr, 4000 + i * 131),
        transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
      });
      const front = new THREE.Mesh(cardGeo, frontMat);
      group.add(back, front);
      gallery.add(group);
      return { group, front, back, frontMat, backMat };
    });

    /* services: ghost word + tilted rotating screenshot plane */
    const ghost = ghostTexture();
    let disposed = false;
    document.fonts?.ready.then(() => { if (!disposed) ghost.redraw(); }).catch(() => {});
    const ghostMat = new THREE.MeshBasicMaterial({
      map: ghost.tex, transparent: true, opacity: 0, depthWrite: false,
    });
    const ghostMesh = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 2.39), ghostMat);
    ghostMesh.position.set(0, 2.55, -2.3);
    scene.add(ghostMesh);

    const servicesTex = screenshotTexture({
      name: "Your Business", kicker: "HAND-BUILT IN CODE",
      headline: "Built in code. Built to convert.",
      sub: "Quick to load, clear in the first screen, every enquiry tracked.",
      bg: "#07131f", fg: "#F2F5F7", ac: "#2EE6FF",
    }, 9001);
    const tiltMat = new THREE.MeshBasicMaterial({
      map: servicesTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
    });
    const tiltBackMat = new THREE.MeshBasicMaterial({
      color: 0x0a2e3a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
    });
    const tiltGeo = curvedPlane(5.2, 3.25, 0.05);
    const tilt = new THREE.Group();
    const tiltBack = new THREE.Mesh(tiltGeo, tiltBackMat);
    tiltBack.scale.setScalar(1.02); tiltBack.position.z = -0.035;
    tilt.add(tiltBack, new THREE.Mesh(tiltGeo, tiltMat));
    scene.add(tilt);

    /* dust */
    const N = 700, dustPos = new Float32Array(N * 3);
    const dustRng = rng(4242);
    for (let i = 0; i < N; i++) {
      dustPos.set([(dustRng() - 0.5) * 16, (dustRng() - 0.5) * 9, -3 + dustRng() * 3], i * 3);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0x2ee6ff, size: 0.035, transparent: true, opacity: 0.38, depthWrite: false,
    });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    /* layout / resize / mobile fit */
    const layout = {
      fit: 1, mobile: false, camZ: 11, activeX: 1.95, galleryY: 0.38,
      wordScale: 1, glassMul: 1, galleryScale: 1, dotMul: 1, ghostScale: 1, tiltX: 2.85,
    };
    const resize = () => {
      const w = canvas.clientWidth || innerWidth;
      const h = canvas.clientHeight || innerHeight;
      const aspect = w / h;
      const dpr = Math.min(devicePixelRatio || 1, w < 700 ? 1.5 : 1.75);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      camera.aspect = aspect;
      layout.mobile = aspect < 0.85;
      layout.fit = aspect < 0.7 ? 0.52 : aspect < 0.85 ? 0.66 : aspect < 1.15 ? 0.8 : 1;
      layout.camZ = layout.mobile ? 13.5 : 11;
      layout.activeX = layout.mobile ? 0 : 1.95;
      layout.galleryY = layout.mobile ? 0.85 : 0.38;
      layout.wordScale = layout.mobile ? 0.42 : layout.fit;
      layout.glassMul = layout.mobile ? 0.78 : 1;
      layout.galleryScale = layout.mobile ? 0.72 : layout.fit;
      layout.dotMul = layout.mobile ? 0.8 : 1;
      layout.ghostScale = layout.mobile ? 0.55 : layout.fit;
      layout.tiltX = layout.mobile ? 0 : 2.85;
      dotMat.uniforms.uPixelRatio.value = dpr;
      camera.updateProjectionMatrix();
    };
    resize();
    addEventListener("resize", resize);

    /* pointer parallax */
    let mx = 0, my = 0, tx = 0, ty = 0;
    const onMove = (e: PointerEvent) => {
      if (reduced) return;
      tx = (e.clientX / innerWidth - 0.5) * 2;
      ty = (e.clientY / innerHeight - 0.5) * 2;
    };
    addEventListener("pointermove", onMove, { passive: true });

    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.02 });
    io.observe(canvas);

    const CYAN = new THREE.Color(0x2ee6ff);
    const VIOLET = new THREE.Color(0x8b7cf6);
    const DOT_DARK = new THREE.Color(0x3fd2e8);
    const DOT_PALE = new THREE.Color(0x4d7e8f);
    const EDGE_DARK = new THREE.Color(0x9be9ff);
    const EDGE_PALE = new THREE.Color(0x5f7f8c);
    const CYL_DARK = new THREE.Color(0x2e7d8c);
    const CYL_PALE = new THREE.Color(0x8fa9b3);
    const BACK_IDLE = new THREE.Color(0x171233);
    const BACK_ACTIVE = new THREE.Color(0x0e5c77);
    const clock = new THREE.Clock();
    let raf = 0, vel = 0, lastY = scrollY;

    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      const t = reduced ? 0.6 : clock.getElapsedTime();

      /* pinned progress: __stageP wins, CSS var --px is the mirror/fallback */
      let p: number;
      if (typeof window.__stageP === "number" && Number.isFinite(window.__stageP)) {
        p = window.__stageP;
      } else {
        p = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--px")) || 0;
      }
      p = clamp01(p);

      /* Lenis velocity, clamped ±30, smoothed; scroll-delta fallback */
      let vTarget = 0;
      if (!reduced) {
        vTarget = typeof window.__lenisVelocity === "number" && Number.isFinite(window.__lenisVelocity)
          ? window.__lenisVelocity
          : scrollY - lastY;
      }
      lastY = scrollY;
      vel += (clamp(vTarget, -30, 30) - vel) * 0.12;
      vel = clamp(vel, -30, 30);
      const vAbs = Math.abs(vel);

      mx += (tx - mx) * 0.045;
      my += (ty - my) * 0.045;

      /* segment envelopes */
      const dissolve = seg(p, 0.12, 0.24);                       // demand
      const galleryEnv = seg(p, 0.26, 0.30) * (1 - seg(p, 0.48, 0.50)); // proof: no demand bleed
      const light = seg(p, 0.46, 0.52) * (1 - seg(p, 0.82, 0.88));       // inversion, dark back by .88
      const services = seg(p, 0.85, 0.93);                       // ghost/tilt as bg darkens

      /* background / fog inversion */
      bg.copy(DARK).lerp(PALE, light);
      fog.color.copy(bg);
      fog.near = lerp(11, 16, light);
      fog.far = lerp(24, 34, light);
      renderer.setClearColor(bg, 1);

      /* glow + blueprint cylinder + dust */
      glowMat.color.copy(CYAN).lerp(VIOLET, galleryEnv * 0.85);
      glowMat.opacity = (0.15 + galleryEnv * 0.08) * (1 - light * 0.88);
      glow.position.x = mx * 0.4;
      cyl.rotation.y = (reduced ? 0 : -t * 0.018) - p * 1.6 + vel * 0.002;
      cylMat.color.copy(CYL_DARK).lerp(CYL_PALE, light);
      cylMat.opacity = (0.07 - galleryEnv * 0.045) * (1 - light * 0.35) + services * 0.02;
      dust.rotation.y = (reduced ? 0 : t * 0.012) + p * 0.9;
      dustMat.opacity = 0.38 * (1 - light * 0.72);
      dustMat.color.copy(CYAN).lerp(CYL_PALE, light);

      /* hero wordmark: holds 0–.12, dissolves .12–.24 */
      wordMat.uniforms.uMorph.value = dissolve * 1.18;
      wordMat.uniforms.uVel.value = vel;
      word.visible = dissolve < 0.995;
      word.position.y = 0.28 + dissolve * 0.95;
      word.position.x = -dissolve * 0.6 + mx * 0.12;
      word.rotation.x = dissolve * 0.38;
      word.rotation.z = vel * 0.0006;
      const breathe = reduced ? 1 : 1 + Math.sin(t * 0.7) * 0.004;
      word.scale.setScalar(layout.wordScale * (1 + dissolve * 0.07) * breathe);

      /* glass X */
      const gk = sampleKeys(GLASS_KEYS, p);
      glass.position.set(
        gk.x * (layout.mobile ? 0.42 : 1) + mx * 0.18,
        gk.y + (reduced ? 0 : Math.sin(t * 0.8) * 0.06),
        gk.z,
      );
      glass.rotation.set(
        gk.rx + (reduced ? 0 : Math.cos(t * 0.26) * 0.05) - my * 0.14,
        gk.ry + (reduced ? 0 : Math.sin(t * 0.32) * 0.14) + mx * 0.22 + vel * 0.005,
        gk.rz + vel * 0.0012,
      );
      glass.scale.setScalar(gk.s * layout.glassMul * layout.fit ** 0.4);
      glassMat.uniforms.uTime.value = t;
      glassMat.uniforms.uFade.value = gk.fade;
      glassMat.uniforms.uLight.value = light;
      edgeMat.opacity = 0.6 * gk.fade * (1 - light * 0.65);
      edgeMat.color.copy(EDGE_DARK).lerp(EDGE_PALE, light);

      /* halftone-dot X */
      const dk = sampleKeys(DOT_KEYS, p);
      halftone.visible = dk.fade > 0.004;
      halftone.position.set(dk.x * (layout.mobile ? 0.35 : 1), dk.y, dk.z);
      halftone.scale.setScalar(dk.s * layout.dotMul * layout.fit ** 0.35);
      halftone.rotation.y = (reduced ? 0 : Math.sin(t * 0.3) * 0.1) + mx * 0.14 + vel * 0.003;
      dotMat.uniforms.uTime.value = t;
      dotMat.uniforms.uVel.value = vel;
      dotMat.uniforms.uOpacity.value = dk.fade;
      (dotMat.uniforms.uColor.value as THREE.Color).copy(DOT_DARK).lerp(DOT_PALE, light);

      /* proof gallery arc */
      gallery.visible = galleryEnv > 0.003;
      if (gallery.visible) {
        const gp = clamp01((p - 0.24) / 0.24);       // .24–.48 scrolls the arc
        const active = gp * (PROJECTS.length - 1);
        gallery.position.y = (1 - galleryEnv) * -1.5;
        gallery.rotation.x = (1 - galleryEnv) * 0.16;
        gallery.rotation.z = vel * 0.0011;
        dome.position.x = layout.activeX;
        dome.rotation.y = -0.3 + gp * 0.85 + (reduced ? 0 : t * 0.02) + vel * 0.004;
        dome.rotation.x = 0.08 + my * 0.04;
        domeMat.opacity = galleryEnv * 0.27;
        cards.forEach((card, i) => {
          const off = i - active;
          const aOff = Math.abs(off);
          const fade = galleryEnv * clamp01(1.9 - aOff * 0.62);
          card.group.visible = fade > 0.004;
          if (!card.group.visible) return;
          card.group.position.set(
            layout.activeX + off * 4.65 * layout.galleryScale + vel * 0.012 + mx * 0.14,
            layout.galleryY - aOff * 0.42 + (reduced ? 0 : Math.sin(t * 0.6 + i * 1.3) * 0.035),
            -aOff * 1.15,
          );
          card.group.rotation.set(
            aOff * 0.045 - my * 0.05,
            -off * 0.44 + mx * 0.06 + vel * 0.004,
            off * 0.038,
          );
          const s = (1.0 - Math.min(aOff, 2.2) * 0.15) * layout.galleryScale;
          card.group.scale.setScalar(s);
          card.frontMat.opacity = fade;
          card.backMat.opacity = fade * 0.92;
          card.backMat.color.copy(BACK_IDLE).lerp(BACK_ACTIVE, clamp01(1 - aOff));
          const order = 20 - Math.round(aOff * 2);
          card.back.renderOrder = order;
          card.front.renderOrder = order + 1;
        });
      }

      /* services: ghost word + tilted rotating plane */
      ghostMesh.visible = services > 0.004;
      ghostMat.opacity = services * 0.55;
      ghostMesh.position.x = -(p - 0.82) * 2.2 + mx * 0.25;
      ghostMesh.position.y = 2.55 + (1 - services) * 0.5;
      ghostMesh.scale.setScalar(layout.ghostScale);
      tilt.visible = services > 0.004;
      tilt.position.set(
        layout.tiltX + (1 - services) * 1.6,
        (layout.mobile ? -0.9 : -0.35) + (reduced ? 0 : Math.sin(t * 0.55) * 0.09),
        -0.2,
      );
      tilt.rotation.set(
        0.1 - my * 0.08,
        -0.52 + (reduced ? 0 : Math.sin(t * 0.35) * 0.17) + mx * 0.1 + vel * 0.006,
        -0.05 + vel * 0.001,
      );
      tilt.scale.setScalar(services * (layout.mobile ? 0.74 : layout.fit));
      tiltMat.opacity = services;
      tiltBackMat.opacity = services * 0.95;

      /* camera parallax + velocity roll */
      camera.position.set(mx * 0.38, -my * 0.26 + light * 0.08, layout.camZ);
      camera.lookAt(0, 0, 0);
      camera.rotation.z += vel * 0.00055;

      /* post: bloom + chromatic from velocity, calmed in the light segment */
      bloom.strength = clamp(
        lerp(0.34, 0.06, light) + galleryEnv * 0.07 + vAbs * 0.009, 0, 0.78);
      bloom.threshold = lerp(0.82, 0.96, light);
      (chromatic.uniforms.uAmount as { value: number }).value =
        (0.00055 + vAbs * 0.00016) * (1 - light * 0.5);

      composer.render();
    };
    frame();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      removeEventListener("pointermove", onMove);
      removeEventListener("resize", resize);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mat = (mesh as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
        mats.forEach((m) => {
          (m as THREE.MeshBasicMaterial).map?.dispose?.();
          const uniforms = (m as THREE.ShaderMaterial).uniforms;
          if (uniforms?.uTex) (uniforms.uTex.value as THREE.Texture)?.dispose?.();
          m.dispose();
        });
      });
      cylGeo.dispose();
      composer.dispose();
      renderer.dispose();
    };
  }, []);

  return <canvas ref={ref} className="scene" aria-hidden="true" />;
}
