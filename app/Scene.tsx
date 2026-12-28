"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

/** Original WebGL stage recreating the /experience look from REA evidence:
 *  distressed XERO canvas texture, mottled iridescent glass X (custom shader),
 *  warped blueprint cylinder, halftone-dot X morph, fake bloom glow.
 *  Scroll progress via CSS var --px; no per-frame React renders. */
function xeroPath(): Path2D {
  const p = new Path2D();
  const poly = (pts: [number, number][]) => { pts.forEach(([x,y],i)=> i?p.lineTo(x,y):p.moveTo(x,y)); p.closePath(); };
  // X — chevron with pointed inner notches
  poly([[70,105],[275,105],[350,245],[425,105],[630,105],[465,320],[630,535],[425,535],[350,395],[275,535],[70,535],[235,320]]);
  // E — squarish stencil arms
  poly([[700,105],[1090,105],[1090,200],[830,200],[830,272],[1045,272],[1045,368],[830,368],[830,440],[1090,440],[1090,535],[700,535]]);
  // R — squarish bowl + diagonal leg, counter as hole
  poly([[1150,105],[1435,105],[1535,195],[1535,335],[1455,395],[1545,535],[1355,535],[1282,402],[1278,535],[1150,535]]);
  poly([[1278,200],[1405,200],[1412,302],[1278,302]]);
  // O — squarish ring
  p.roundRect(1600,105,385,430,95); p.roundRect(1722,218,142,204,58);
  return p;
}
function xeroTexture() {
  const c = document.createElement("canvas"); c.width = 2048; c.height = 640;
  const x = c.getContext("2d")!;
  const path = xeroPath();
  x.globalCompositeOperation = "lighter";
  x.save(); x.translate(-7,0); x.fillStyle="rgba(46,230,255,.5)"; x.fill(path,"evenodd"); x.restore();
  x.save(); x.translate(7,0); x.fillStyle="rgba(255,106,31,.32)"; x.fill(path,"evenodd"); x.restore();
  x.globalCompositeOperation = "source-over";
  x.shadowColor="rgba(242,245,247,.95)"; x.shadowBlur=16; x.fillStyle="#F2F5F7"; x.fill(path,"evenodd");
  x.shadowBlur=0; x.fill(path,"evenodd");
  // erosion: fine speckle + scratches, sparser than v3
  x.globalCompositeOperation="destination-out";
  let seed=1234; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let i=0;i<850;i++){ x.globalAlpha=.2+rnd()*.7; x.beginPath();
    x.arc(rnd()*2048,60+rnd()*520,rnd()*rnd()*3.6+.4,0,7); x.fill(); }
  for(let i=0;i<70;i++){ x.globalAlpha=.15+rnd()*.45;
    x.fillRect(rnd()*2048,80+rnd()*480,10+rnd()*80,1+rnd()*2.5); }
  x.globalAlpha=1; x.globalCompositeOperation="source-over";
  const t=new THREE.CanvasTexture(c); t.anisotropy=8; t.colorSpace=THREE.SRGBColorSpace; return t;
}
function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(46,230,255,.85)"); g.addColorStop(.4, "rgba(14,92,119,.38)"); g.addColorStop(1, "rgba(14,92,119,0)");
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

const GLASS_VERT = `
varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vP;
void main(){ vUv=uv; vP=position;
  vec4 mv=modelViewMatrix*vec4(position,1.0);
  vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz);
  gl_Position=projectionMatrix*mv; }`;
const GLASS_FRAG = `
varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vP;
uniform float uTime; uniform float uFade;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
void main(){
  float fres=pow(1.0-abs(dot(normalize(vN),normalize(vV))),2.4);
  float mottle=noise(vP.xy*2.6+uTime*.03)*.6+noise(vP.xy*7.0)*.4;
  vec3 deep=vec3(.008,.055,.075);            // smoked teal
  vec3 teal=vec3(.02,.17,.23);            // #0E5C77-ish
  vec3 col=mix(deep,teal,mottle*.75);
  // faint internal blueprint grid
  vec2 g=abs(fract(vP.xy*2.2)-.5);
  float grid=smoothstep(.48,.5,max(g.x,g.y));
  col+=vec3(.18,.9,1.0)*grid*.10;
  // iridescent chromatic rim
  vec3 iri=.5+.5*cos(6.2831*(fres*.9+vec3(.52,.38,.18)+mottle*.22));
  col+=iri*fres*.5;
  col+=vec3(.18,.9,1.0)*pow(fres,3.0)*.8;
  float a=(.62+fres*.38)*uFade;
  gl_FragColor=vec4(col,a); }`;

export default function Scene() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setClearColor(0x05070a, 1); renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x05070a, 11, 24);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    camera.position.set(0, 0, 11);
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .17, .45, .88);
    composer.addPass(bloom); composer.addPass(new OutputPass());

    // glow (fake bloom) behind everything
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(15, 10),
      new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.z = -3.2; scene.add(glow);

    // warped blueprint cylinder
    const cylGeo = new THREE.CylinderGeometry(6.4, 6.4, 9, 36, 10, true);
    const cp = cylGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const y = cp.getY(i), w = 1 + Math.sin(y * .75) * .06 + Math.cos(y * 1.7) * .02;
      cp.setX(i, cp.getX(i) * w); cp.setZ(i, cp.getZ(i) * w);
    }
    const cyl = new THREE.LineSegments(new THREE.WireframeGeometry(cylGeo),
      new THREE.LineBasicMaterial({ color: 0x2e7d8c, transparent: true, opacity: .07 }));
    cyl.position.z = -2.4; scene.add(cyl);

    // dark teal side panels
    const panelMat = new THREE.MeshBasicMaterial({ color: 0x0a2e3a, transparent: true, opacity: .22 });
    [-4.6, 4.6].forEach(px => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.6), panelMat);
      p.position.set(px, .2, -2); p.rotation.y = px < 0 ? .5 : -.5; scene.add(p);
    });

    // glass X slab
    const s = new THREE.Shape();
    const pts: [number, number][] = [[-1.85,2.15],[-.82,2.15],[0,.8],[.82,2.15],[1.85,2.15],[.68,0],[1.85,-2.15],[.82,-2.15],[0,-.8],[-.82,-2.15],[-1.85,-2.15],[-.68,0]];
    pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: .5, bevelEnabled: true, bevelThickness: .14, bevelSize: .11, bevelSegments: 4 });
    geo.center();
    const glassMat = new THREE.ShaderMaterial({ vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG,
      uniforms: { uTime: { value: 0 }, uFade: { value: 1 } }, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geo, glassMat));
    const outlinePts = pts.map(([x,y]) => new THREE.Vector3(x, y, .39));
    const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(outlinePts),
      new THREE.LineBasicMaterial({ color: 0x9be9ff, transparent: true, opacity: .65 }));
    group.add(edge);
    const edge2 = edge.clone(); edge2.position.z = -.78; group.add(edge2); group.position.y = .35; scene.add(group);

    // distressed XERO wordmark plane
    const wordMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      uniforms: { uTex: { value: xeroTexture() }, uMorph: { value: 0 }, uTime: { value: 0 }, uVel: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform sampler2D uTex; uniform float uMorph,uTime,uVel;
        float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float ca = .0016 + abs(uVel)*.00012;
          vec4 c; c.r = texture2D(uTex, vUv+vec2(ca,0.)).r;
          c.g = texture2D(uTex, vUv).g; c.b = texture2D(uTex, vUv-vec2(ca,0.)).b;
          c.a = texture2D(uTex, vUv).a;
          float n = noise(vUv*vec2(90.,28.))*.65 + noise(vUv*vec2(22.,8.))*.35;
          float dissolve = smoothstep(uMorph-.08, uMorph+.12, n + (1.-vUv.y)*.18);
          gl_FragColor = vec4(c.rgb*.92, c.a*dissolve); }` });
    const word = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 3), wordMat);
    word.position.set(0, .28, 1.15); scene.add(word);
    // redraw once Archivo arrives so letterforms are right
    

    // halftone dot X (demand morph)
    const dots: number[] = [];
    for (let gx = -3.4; gx <= 3.4; gx += .17) for (let gy = -2.6; gy <= 2.6; gy += .17) {
      const d = Math.min(Math.abs(gy - gx * .76), Math.abs(gy + gx * .76));
      if (d < .62 && Math.abs(gx) < 3.3) dots.push(gx, gy, -1);
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute("position", new THREE.Float32BufferAttribute(dots, 3));
    const dotMat = new THREE.PointsMaterial({ color: 0x3d8b99, size: .055, transparent: true, opacity: 0, depthWrite: false });
    const halftone = new THREE.Points(dg, dotMat); halftone.position.x = 1.6; scene.add(halftone);

    // sparse dust points
    const N = 700, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) pos.set([(Math.random() - .5) * 16, (Math.random() - .5) * 9, -3 + Math.random() * 3], i * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x2ee6ff, size: .035, transparent: true, opacity: .4, depthWrite: false }));
    scene.add(dust);

    let mx = 0, my = 0, tx = 0, ty = 0, visible = true, raf = 0, lastY = scrollY, vel = 0;
    const onMove = (e: PointerEvent) => { tx = (e.clientX / innerWidth - .5) * 2; ty = (e.clientY / innerHeight - .5) * 2; };
    addEventListener("pointermove", onMove, { passive: true });
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: .02 });
    io.observe(canvas);
    const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight;
      renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h;
      const fit = w < 700 ? .37 : 1; word.scale.setScalar(fit); group.scale.setScalar(w < 700 ? .92 : 1.28);
      camera.updateProjectionMatrix(); };
    resize(); addEventListener("resize", resize);

    const clock = new THREE.Clock();
    const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      const t = reduced ? .6 : clock.getElapsedTime();
      const px = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--px")) || 0;
      const lv = (window as any).__lenisVelocity; vel += (((typeof lv === "number" ? lv : scrollY - lastY)) - vel) * .12; lastY = scrollY;
      const vClamp = Math.max(-30, Math.min(30, vel)); // Lenis-style velocity into scene
      mx += (tx - mx) * .045; my += (ty - my) * .045;
      const heroOut = clamp01(px / .16);                 // wordmark dissolves first
      wordMat.uniforms.uMorph.value = heroOut * 1.15; wordMat.uniforms.uVel.value = vClamp;
      word.position.y = .28 + heroOut * .8; word.rotation.x = heroOut * .35;
      const demand = clamp01((px - .1) / .14) * (1 - clamp01((px - .34) / .14));
      dotMat.opacity = demand * .85;
      halftone.rotation.y = Math.sin(t * .3) * .12 + mx * .15;
      glassMat.uniforms.uTime.value = t;
      glassMat.uniforms.uFade.value = 1 - clamp01((px - .3) / .25) * .82;
      group.rotation.y = Math.sin(t * .32) * .22 + px * 2.4 + mx * .3 + vClamp * .004;
      group.rotation.x = Math.cos(t * .26) * .08 - my * .18 + px * .5;
      group.position.x = px * 3.4; group.position.y = .35 + Math.sin(t * .8) * .07 - px * 1.1;
      cyl.rotation.y = -t * .018 - px * .9;
      dust.rotation.y = t * .012 + px * .6;
      (glow.material as THREE.MeshBasicMaterial).opacity = .22 - px * .12;
      camera.position.x = mx * .35; camera.position.y = -my * .25;
      camera.lookAt(0, 0, 0);
      bloom.strength = .17 + Math.abs(vClamp) * .008 + demand * .12; composer.render();
      if (reduced) cancelAnimationFrame(raf);
    };
    frame();
    return () => { cancelAnimationFrame(raf); io.disconnect();
      removeEventListener("pointermove", onMove); removeEventListener("resize", resize);
      geo.dispose(); glassMat.dispose(); dg.dispose(); pg.dispose(); renderer.dispose(); };
  }, []);
  return <canvas ref={ref} className="scene" aria-hidden="true" />;
}
