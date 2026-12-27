import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from './motion-utils';

const TOTAL_MS = 5200;
// Plays once per fresh page load (so F5 / reload always shows it),
// while SPA navigation (Home -> Cities -> Home) won't replay it unprompted.
let introPlayedThisPageLoad = false;

interface ResilioIntroProps {
  replayToken?: number;
}

type Droplet = { x: number; y: number; vx: number; vy: number; r: number; a: number; life: number };
type Debris = { x: number; y: number; vx: number; vy: number; s: number; rot: number; vr: number; shade: string };
type GlassShard = {
  poly: Array<[number, number]>;
  cx: number;
  cy: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  scaleV: number;
  glintPhase: number;
  depth: number;
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeInQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c;
}

/** Generate a realistic jagged fractal fault polyline between two normalized points. */
function buildFractalPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  roughness: number,
  depth: number,
  seed: number,
): Array<[number, number]> {
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296 - 0.5;
  };
  let pts: Array<[number, number]> = [[x1, y1], [x2, y2]];
  let amp = roughness;
  for (let d = 0; d < depth; d++) {
    const next: Array<[number, number]> = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const mx = (ax + bx) * 0.5 + rand() * amp * (1 - Math.abs(i / pts.length - 0.5) * 0.4);
      const my = (ay + by) * 0.5 + rand() * amp * 0.35;
      next.push([mx, my], [bx, by]);
    }
    pts = next;
    amp *= 0.54;
  }
  return pts;
}

/** Build deterministic Voronoi-like radial shards centered around impact (0.5, 0.48). */
function buildWindshieldShards(): GlassShard[] {
  const cx = 0.5;
  const cy = 0.48;
  const innerN = 8;
  const outerN = 12;
  const innerRing: Array<[number, number]> = [];
  const outerRing: Array<[number, number]> = [];

  for (let i = 0; i < innerN; i++) {
    const a = (i / innerN) * Math.PI * 2 + Math.sin(i * 2.17) * 0.14;
    const r = 0.16 + Math.abs(Math.cos(i * 1.73)) * 0.11;
    innerRing.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.15]);
  }
  for (let i = 0; i < outerN; i++) {
    const a = (i / outerN) * Math.PI * 2 + Math.cos(i * 1.31) * 0.11;
    const r = 0.78 + Math.abs(Math.sin(i * 2.41)) * 0.25;
    outerRing.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.1]);
  }

  const shards: GlassShard[] = [];
  // Inner high-velocity splinters
  for (let i = 0; i < innerN; i++) {
    const p1 = innerRing[i];
    const p2 = innerRing[(i + 1) % innerN];
    const sx = (cx + p1[0] + p2[0]) / 3;
    const sy = (cy + p1[1] + p2[1]) / 3;
    const dx = sx - cx;
    const dy = sy - cy;
    const dist = Math.hypot(dx, dy) || 0.01;
    shards.push({
      poly: [[cx, cy], p1, p2],
      cx: sx,
      cy: sy,
      vx: (dx / dist) * (0.48 + (i % 3) * 0.14),
      vy: (dy / dist) * (0.42 + ((i + 1) % 3) * 0.12) - 0.08,
      rot: 0,
      vr: (i % 2 ? 1 : -1) * (1.8 + (i % 4) * 0.65),
      scaleV: 0.45 + (i % 3) * 0.18,
      glintPhase: i * 0.7,
      depth: 1.0,
    });
  }
  // Outer sweeping glass sheets
  for (let i = 0; i < outerN; i++) {
    const o1 = outerRing[i];
    const o2 = outerRing[(i + 1) % outerN];
    const i1 = innerRing[Math.floor((i / outerN) * innerN) % innerN];
    const i2 = innerRing[Math.floor(((i + 1) / outerN) * innerN) % innerN];
    const poly: Array<[number, number]> = i1 === i2 ? [i1, o1, o2] : [i1, o1, o2, i2];
    const sx = poly.reduce((a, p) => a + p[0], 0) / poly.length;
    const sy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
    const dx = sx - cx;
    const dy = sy - cy;
    const dist = Math.hypot(dx, dy) || 0.01;
    shards.push({
      poly,
      cx: sx,
      cy: sy,
      vx: (dx / dist) * (0.68 + (i % 4) * 0.16),
      vy: (dy / dist) * (0.58 + (i % 3) * 0.14) + 0.14,
      rot: 0,
      vr: (i % 2 ? -1 : 1) * (1.2 + (i % 5) * 0.38),
      scaleV: 0.25 + (i % 3) * 0.12,
      glintPhase: i * 1.1,
      depth: 0.75,
    });
  }
  return shards;
}

/**
 * Cinema-grade 60fps Canvas 2D VFX Opening Title Sequence:
 *   Act 1 (0.0s–1.75s): Storm ocean swells rise & crash with specular crests, rain & lens spray
 *   Act 2 (1.65s–3.15s): Impact hits coastal asphalt road — fractal fault fractures, seismic shake, debris
 *   Act 3 (3.05s–5.20s): Driver POV car windshield spiderweb-cracks & shatters into 20 refractive shards revealing the live site
 */
export function ResilioIntro({ replayToken = 0 }: ResilioIntroProps) {
  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(() => {
    if (replayToken > 0) return true;
    return !introPlayedThisPageLoad;
  });
  const [phaseLabel, setPhaseLabel] = useState('01 / Storm Surge');

  useEffect(() => {
    if (replayToken > 0) {
      setPhaseLabel('01 / Storm Surge');
      setVisible(true);
    }
  }, [replayToken]);

  useEffect(() => {
    if (!visible) return;
    if (reducedMotion && replayToken === 0) {
      setVisible(false);
      return;
    }
    introPlayedThisPageLoad = true;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Load our real aerial city photo for photorealistic ground/road depth & reflections
    const aerialImg = new Image();
    aerialImg.src = '/interchange.png';

    // Offscreen procedural grain + asphalt texture canvas (created once)
    const grainCanvas = document.createElement('canvas');
    grainCanvas.width = 256;
    grainCanvas.height = 256;
    const gctx = grainCanvas.getContext('2d');
    if (gctx) {
      const imgData = gctx.createImageData(256, 256);
      for (let i = 0; i < imgData.data.length; i += 4) {
        const v = Math.floor(Math.random() * 255);
        imgData.data[i] = v;
        imgData.data[i + 1] = v;
        imgData.data[i + 2] = v;
        imgData.data[i + 3] = 16;
      }
      gctx.putImageData(imgData, 0, 0);
    }

    // Offscreen windshield frame buffer so shards carry REAL image slices
    const shardBuf = document.createElement('canvas');
    const sctx = shardBuf.getContext('2d');

    const mainFault = buildFractalPath(0.5, 0.24, 0.49, 1.04, 0.085, 5, 9137);
    const branchFaults = [
      buildFractalPath(0.495, 0.46, 0.22, 0.58, 0.05, 4, 2211),
      buildFractalPath(0.505, 0.54, 0.80, 0.64, 0.05, 4, 3319),
      buildFractalPath(0.49, 0.72, 0.16, 0.86, 0.06, 4, 4423),
      buildFractalPath(0.51, 0.78, 0.86, 0.90, 0.06, 4, 5507),
    ];
    const shards = buildWindshieldShards();

    const spray: Droplet[] = Array.from({ length: 140 }, (_, i) => ({
      x: Math.random(),
      y: 0.4 + Math.random() * 0.5,
      vx: (Math.random() - 0.5) * 0.28,
      vy: -(0.15 + Math.random() * 0.55),
      r: 0.8 + (i % 5) * 0.65,
      a: 0.25 + Math.random() * 0.55,
      life: Math.random(),
    }));

    const debris: Debris[] = Array.from({ length: 65 }, (_, i) => ({
      x: 0.48 + (Math.random() - 0.5) * 0.12,
      y: 0.42 + Math.random() * 0.52,
      vx: (Math.random() - 0.5) * 0.55,
      vy: -(0.18 + Math.random() * 0.55),
      s: 2 + Math.random() * 8,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 8,
      shade: i % 3 === 0 ? '#3a3632' : i % 3 === 1 ? '#262321' : '#574f48',
    }));

    const rain = Array.from({ length: 95 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 0.025 + Math.random() * 0.04,
      spd: 0.9 + Math.random() * 1.1,
      a: 0.12 + Math.random() * 0.22,
    }));

    let W = Math.max(1, window.innerWidth);
    let H = Math.max(1, window.innerHeight);
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      W = Math.max(1, window.innerWidth);
      H = Math.max(1, window.innerHeight);
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      shardBuf.width = W;
      shardBuf.height = H;
    };
    resize();
    window.addEventListener('resize', resize);

    const drawRealRoadPlate = (target: CanvasRenderingContext2D, tw: number, th: number, zoom: number, ox: number, oy: number, darken: number) => {
      target.save();
      target.fillStyle = '#0e0d0c';
      target.fillRect(0, 0, tw, th);
      if (aerialImg.complete && aerialImg.naturalWidth > 0) {
        const iw = aerialImg.naturalWidth;
        const ih = aerialImg.naturalHeight;
        const cover = Math.max(tw / iw, th / ih) * zoom;
        const dw = iw * cover;
        const dh = ih * cover;
        target.filter = `grayscale(0.55) contrast(1.16) brightness(${darken})`;
        target.drawImage(aerialImg, (tw - dw) * 0.5 + ox, (th - dh) * 0.5 + oy, dw, dh);
        target.filter = 'none';
      } else {
        // Immediate procedural perspective highway fallback if image is still decoding
        const roadG = target.createLinearGradient(0, th * 0.2, 0, th);
        roadG.addColorStop(0, '#181615');
        roadG.addColorStop(1, '#262321');
        target.fillStyle = roadG;
        target.fillRect(0, 0, tw, th);
        target.strokeStyle = 'rgba(220, 200, 175, 0.22)';
        target.lineWidth = 3;
        target.setLineDash([28, 24]);
        target.beginPath();
        target.moveTo(tw * 0.5, th * 0.16);
        target.lineTo(tw * 0.5, th);
        target.stroke();
        target.setLineDash([]);
      }
      // Cool-charcoal moody cinema grade
      const vig = target.createRadialGradient(tw * 0.5, th * 0.45, tw * 0.12, tw * 0.5, th * 0.5, tw * 0.72);
      vig.addColorStop(0, 'rgba(20,18,17,0.08)');
      vig.addColorStop(1, 'rgba(8,7,7,0.82)');
      target.fillStyle = vig;
      target.fillRect(0, 0, tw, th);
      target.restore();
    };

    const drawActSea = (t: number) => {
      // Storm overcast dusk sky — restrained slate-charcoal with subtle warm break on horizon
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0a0b0d');
      sky.addColorStop(0.38, '#17191c');
      sky.addColorStop(0.56, '#2a2623');
      sky.addColorStop(0.68, '#171514');
      sky.addColorStop(1, '#0b0a09');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Subtle atmospheric storm break glow behind wave crest
      const breakGlow = ctx.createRadialGradient(W * 0.52, H * 0.48, 0, W * 0.52, H * 0.48, W * 0.48);
      const swell = Math.sin(t * Math.PI);
      breakGlow.addColorStop(0, `rgba(218, 198, 174, ${0.18 + swell * 0.12})`);
      breakGlow.addColorStop(0.45, 'rgba(130, 118, 108, 0.09)');
      breakGlow.addColorStop(1, 'rgba(10, 11, 13, 0)');
      ctx.fillStyle = breakGlow;
      ctx.fillRect(0, 0, W, H);

      // Distant atmospheric cloud banks
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 0.22 + t * 0.03) % 1.3 - 0.15) * W;
        const cy = H * (0.14 + (i % 3) * 0.09);
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.24);
        cg.addColorStop(0, 'rgba(205,200,194,0.06)');
        cg.addColorStop(1, 'rgba(10,11,13,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(cx - W * 0.24, cy - H * 0.18, W * 0.48, H * 0.36);
      }

      // 5 layered Gerstner-inspired ocean swells rising & crashing dramatically
      const riseFall = Math.sin(Math.pow(t, 0.85) * Math.PI * 1.18);
      for (let layer = 0; layer < 5; layer++) {
        const lf = layer / 4;
        const baseY = H * (0.50 + lf * 0.22 - riseFall * (0.14 + lf * 0.22));
        const amp = H * (0.025 + lf * 0.055) * (0.7 + riseFall * 0.75);
        const grad = ctx.createLinearGradient(0, baseY - amp * 1.6, 0, H);
        const shadeTop = Math.round(58 - lf * 30);
        const shadeBot = Math.round(16 - lf * 8);
        grad.addColorStop(0, `rgb(${shadeTop + 14}, ${shadeTop + 11}, ${shadeTop + 8})`);
        grad.addColorStop(0.28, `rgb(${shadeTop}, ${shadeTop - 3}, ${shadeTop - 5})`);
        grad.addColorStop(1, `rgb(${shadeBot}, ${shadeBot}, ${shadeBot})`);

        ctx.beginPath();
        ctx.moveTo(-20, H + 20);
        for (let x = -20; x <= W + 40; x += 22) {
          const u = x / W;
          const w1 = Math.sin(u * 5.2 + t * (4.2 + layer) + layer * 1.4) * amp;
          const w2 = Math.cos(u * 11.4 - t * (3.1 + layer * 0.6) + layer) * amp * 0.38;
          const w3 = Math.sin(u * 23.0 + t * 6.5) * amp * 0.12;
          const crestPeak = Math.exp(-Math.pow((u - (0.48 + (layer - 2) * 0.08)) * 3.1, 2)) * riseFall * H * 0.12 * lf;
          const y = baseY + w1 + w2 + w3 - crestPeak;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W + 40, H + 20);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        // Crisp translucent foam/specular Fresnel ridge on wave crest
        ctx.beginPath();
        for (let x = -20; x <= W + 40; x += 18) {
          const u = x / W;
          const w1 = Math.sin(u * 5.2 + t * (4.2 + layer) + layer * 1.4) * amp;
          const w2 = Math.cos(u * 11.4 - t * (3.1 + layer * 0.6) + layer) * amp * 0.38;
          const w3 = Math.sin(u * 23.0 + t * 6.5) * amp * 0.12;
          const crestPeak = Math.exp(-Math.pow((u - (0.48 + (layer - 2) * 0.08)) * 3.1, 2)) * riseFall * H * 0.12 * lf;
          const y = baseY + w1 + w2 + w3 - crestPeak;
          if (x === -20) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(242, 238, 232, ${0.14 + lf * 0.34 * Math.max(0.2, riseFall)})`;
        ctx.lineWidth = 1.2 + lf * 2.8;
        ctx.stroke();
      }

      // Airborne spray mist particles as the wave crests & crashes
      const crashIntensity = smoothstep(0.32, 0.72, t);
      if (crashIntensity > 0.01) {
        for (let i = 0; i < spray.length; i++) {
          const d = spray[i];
          const age = (d.life + t * 1.45) % 1;
          const px = (d.x + d.vx * age) * W;
          const py = (d.y + d.vy * age + 0.35 * age * age) * H;
          ctx.beginPath();
          ctx.arc(px, py, d.r * (1 + crashIntensity * 0.9), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(235, 230, 224, ${d.a * crashIntensity * (1 - age) * 0.65})`;
          ctx.fill();
        }
      }

      // Subtle wind-driven rain streaks
      ctx.strokeStyle = 'rgba(225,222,218,0.18)';
      ctx.lineWidth = 1;
      for (const r of rain) {
        const ry = (r.y + t * r.spd * 1.6) % 1.1;
        const rx = (r.x - t * r.spd * 0.25 + 2) % 1;
        ctx.beginPath();
        ctx.moveTo(rx * W, ry * H);
        ctx.lineTo((rx - 0.014) * W, (ry + r.len) * H);
        ctx.stroke();
      }

      // Water surge rush into the lens right before impact
      const impactWash = smoothstep(0.76, 1.0, t);
      if (impactWash > 0) {
        ctx.fillStyle = `rgba(205, 200, 194, ${impactWash * 0.24})`;
        ctx.fillRect(0, 0, W, H);
      }
    };

    const drawActQuake = (t: number) => {
      // Physical damped camera shake on wave/earth impact
      const shakeDecay = Math.exp(-t * 4.5);
      const sx = Math.sin(t * 78) * 18 * shakeDecay;
      const sy = Math.cos(t * 63) * 12 * shakeDecay;
      const splitAmt = easeOutCubic(smoothstep(0.06, 0.88, t));
      const zoom = 1.06 + t * 0.16;

      ctx.save();
      ctx.translate(sx, sy);

      // Base abyss chasm underneath split plates
      ctx.fillStyle = '#090807';
      ctx.fillRect(-30, -30, W + 60, H + 60);

      // Subtle deep chasm dust & warm distant tungsten haze
      const chasmGlow = ctx.createRadialGradient(W * 0.5, H * 0.62, 0, W * 0.5, H * 0.62, W * 0.36);
      chasmGlow.addColorStop(0, `rgba(182, 134, 96, ${0.22 * splitAmt})`);
      chasmGlow.addColorStop(1, 'rgba(9, 8, 7, 0)');
      ctx.fillStyle = chasmGlow;
      ctx.fillRect(0, 0, W, H);

      // LEFT split half of the REAL aerial highway photo
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-40, -40);
      for (const [fx, fy] of mainFault) ctx.lineTo(fx * W, fy * H);
      ctx.lineTo(-40, H + 40);
      ctx.closePath();
      ctx.clip();
      ctx.translate(-splitAmt * W * 0.085, splitAmt * H * 0.022);
      ctx.rotate(-splitAmt * 0.042);
      drawRealRoadPlate(ctx, W, H, zoom, 0, 0, 0.72);
      ctx.restore();

      // RIGHT split half of the REAL aerial highway photo
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(W + 40, -40);
      for (const [fx, fy] of mainFault) ctx.lineTo(fx * W, fy * H);
      ctx.lineTo(W + 40, H + 40);
      ctx.closePath();
      ctx.clip();
      ctx.translate(splitAmt * W * 0.095, splitAmt * H * 0.03);
      ctx.rotate(splitAmt * 0.048);
      drawRealRoadPlate(ctx, W, H, zoom, 0, 0, 0.70);
      ctx.restore();

      // Crisp fractured asphalt edges along both sides of the chasm
      const drawCracks = (pts: Array<[number, number]>, width: number, alpha: number, ox = 0, oy = 0) => {
        ctx.save();
        ctx.beginPath();
        const limit = Math.max(2, Math.floor(pts.length * smoothstep(0.0, 0.45, t)));
        for (let i = 0; i < limit; i++) {
          const px = pts[i][0] * W + ox;
          const py = pts[i][1] * H + oy;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = `rgba(218, 206, 194, ${alpha})`;
        ctx.lineWidth = width;
        ctx.lineJoin = 'bevel';
        ctx.stroke();
        ctx.restore();
      };
      drawCracks(mainFault, 2.2, 0.62, -splitAmt * W * 0.085, splitAmt * H * 0.022);
      drawCracks(mainFault, 2.2, 0.56, splitAmt * W * 0.095, splitAmt * H * 0.03);
      for (const bf of branchFaults) {
        drawCracks(bf, 1.4, 0.48);
      }

      // Billowing dust haze & flying asphalt chunks along the fault
      for (const d of debris) {
        const dt = Math.max(0, t - 0.08);
        const px = (d.x + d.vx * dt) * W;
        const py = (d.y + d.vy * dt + 0.65 * dt * dt) * H;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(d.rot + d.vr * dt);
        ctx.fillStyle = d.shade;
        ctx.globalAlpha = Math.max(0, 1 - dt * 0.85);
        ctx.fillRect(-d.s * 0.5, -d.s * 0.4, d.s, d.s * 0.72);
        ctx.restore();
      }

      const dustG = ctx.createRadialGradient(W * 0.5, H * 0.72, 10, W * 0.5, H * 0.72, W * 0.5);
      dustG.addColorStop(0, `rgba(176, 166, 154, ${0.28 * Math.sin(t * Math.PI)})`);
      dustG.addColorStop(1, 'rgba(18, 17, 16, 0)');
      ctx.fillStyle = dustG;
      ctx.fillRect(0, 0, W, H);

      // Subtle brief optical impact flash
      const flash = Math.exp(-t * 14) * 0.35;
      if (flash > 0.01) {
        ctx.fillStyle = `rgba(245, 238, 228, ${flash})`;
        ctx.fillRect(-30, -30, W + 60, H + 60);
      }

      ctx.restore();
    };

    const drawWindshieldSurface = (target: CanvasRenderingContext2D, crackP: number) => {
      // Softly out-of-focus dark highway seen through the car windshield
      drawRealRoadPlate(target, W, H, 1.24, 0, -H * 0.04, 0.62);

      // Realistic glass tint sheen
      const sheen = target.createLinearGradient(0, 0, W, H);
      sheen.addColorStop(0, 'rgba(205, 210, 216, 0.09)');
      sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.02)');
      sheen.addColorStop(1, 'rgba(18, 16, 15, 0.25)');
      target.fillStyle = sheen;
      target.fillRect(0, 0, W, H);

      // Subtle car cabin interior silhouettes (A-pillars & dashboard cowl)
      target.fillStyle = 'rgba(10, 9, 9, 0.88)';
      target.beginPath();
      target.moveTo(0, 0);
      target.lineTo(W * 0.085, 0);
      target.lineTo(W * 0.042, H * 0.88);
      target.lineTo(W * 0.958, H * 0.88);
      target.lineTo(W * 0.915, 0);
      target.lineTo(W, 0);
      target.lineTo(W, H);
      target.lineTo(0, H);
      target.closePath();
      target.fill();

      // Dashboard edge specular reflection
      target.strokeStyle = 'rgba(220, 208, 196, 0.14)';
      target.lineWidth = 2;
      target.beginPath();
      target.moveTo(0, H * 0.89);
      target.quadraticCurveTo(W * 0.5, H * 0.83, W, H * 0.89);
      target.stroke();

      // Spiderweb fracture lines etched across tempered glass
      const ix = W * 0.5;
      const iy = H * 0.48;
      if (crackP > 0.01) {
        target.save();
        target.strokeStyle = 'rgba(248, 245, 240, 0.78)';
        target.shadowColor = 'rgba(255,255,255,0.45)';
        target.shadowBlur = 4;
        for (let i = 0; i < shards.length; i++) {
          const sh = shards[i];
          if (i > Math.floor(shards.length * crackP)) continue;
          target.lineWidth = i < 8 ? 1.8 : 1.1;
          target.beginPath();
          sh.poly.forEach(([px, py], k) => {
            if (k === 0) target.moveTo(px * W, py * H);
            else target.lineTo(px * W, py * H);
          });
          target.closePath();
          target.stroke();
        }
        // Central crushed impact star
        const impR = (10 + crackP * 28);
        const ig = target.createRadialGradient(ix, iy, 1, ix, iy, impR);
        ig.addColorStop(0, 'rgba(255,255,255,0.88)');
        ig.addColorStop(0.35, 'rgba(235,230,224,0.34)');
        ig.addColorStop(1, 'rgba(255,255,255,0)');
        target.fillStyle = ig;
        target.beginPath();
        target.arc(ix, iy, impR, 0, Math.PI * 2);
        target.fill();
        target.restore();
      }
    };

    const drawActGlass = (t: number) => {
      // Phase 3a: crack spreads across intact glass (0.0 -> 0.30)
      // Phase 3b: shards explode outward revealing live transparent website underneath (0.30 -> 1.0)
      const crackP = smoothstep(0.04, 0.28, t);
      const burstT = smoothstep(0.28, 1.0, t);

      if (sctx) {
        sctx.clearRect(0, 0, W, H);
        drawWindshieldSurface(sctx, crackP);
      }

      if (burstT <= 0.001) {
        // Draw intact cracked glass full screen with subtle impact tremor
        const shake = crackP > 0.05 ? Math.exp(-(t - 0.05) * 18) * 10 : 0;
        ctx.save();
        ctx.translate(Math.sin(t * 95) * shake, Math.cos(t * 80) * shake);
        ctx.drawImage(shardBuf, 0, 0, W, H);
        ctx.restore();
        return;
      }

      // Shards burst away over TRANSPARENT canvas → live Resilio City website shows through!
      const b = easeInQuad(burstT);
      for (const sh of shards) {
        const cx = sh.cx * W;
        const cy = sh.cy * H;
        const dx = sh.vx * b * W * 0.92;
        const dy = sh.vy * b * H * 0.92 + b * b * H * 0.38;
        const rot = sh.vr * b * 0.65;
        const sc = 1 + sh.scaleV * b;
        const alpha = Math.max(0, 1 - smoothstep(0.55, 1.0, burstT));

        if (alpha <= 0.01) continue;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(cx + dx, cy + dy);
        ctx.rotate(rot);
        ctx.scale(sc, sc);
        ctx.translate(-cx, -cy);

        ctx.beginPath();
        sh.poly.forEach(([px, py], k) => {
          if (k === 0) ctx.moveTo(px * W, py * H);
          else ctx.lineTo(px * W, py * H);
        });
        ctx.closePath();
        ctx.clip();

        // Draw the actual textured windshield slice inside this shard
        ctx.drawImage(shardBuf, 0, 0, W, H);

        // Fresnel specular flash sweeping across tumbling glass face
        const glint = Math.max(0, Math.sin(burstT * Math.PI * 2 + sh.glintPhase));
        if (glint > 0.25) {
          ctx.fillStyle = `rgba(255, 250, 244, ${(glint - 0.25) * 0.42})`;
          ctx.fillRect(0, 0, W, H);
        }

        // Crisp refractive rim bevel
        ctx.strokeStyle = 'rgba(255, 252, 248, 0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    };

    const start = performance.now();
    let rafId = 0;
    let lastLabel = '01 / Storm Surge';

    const render = (now: number) => {
      try {
        const elapsed = now - start;
        const ms = Math.min(elapsed, TOTAL_MS);

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, W, H);

        // Act cross-dissolve windows for silky cinema continuity
        if (ms < 1900) {
          drawActSea(Math.min(1, ms / 1900));
        }
        if (ms >= 1520 && ms < 3420) {
          const quakeAlpha = ms < 1900 ? smoothstep(1520, 1900, ms) : 1;
          ctx.save();
          ctx.globalAlpha = quakeAlpha;
          drawActQuake(Math.max(0, Math.min(1, (ms - 1520) / 1900)));
          ctx.restore();
        }
        if (ms >= 3020) {
          const glassT = Math.max(0, Math.min(1, (ms - 3020) / (TOTAL_MS - 3020)));
          const fadeIn = ms < 3320 ? smoothstep(3020, 3320, ms) : 1;
          ctx.save();
          ctx.globalAlpha = fadeIn;
          drawActGlass(glassT);
          ctx.restore();
        }

        // Subtle 35mm organic film grain & vignette fading cleanly as glass opens
        const overlayAlpha = 1 - smoothstep(3850, TOTAL_MS, ms);
        if (overlayAlpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = overlayAlpha * 0.42;
          const pat = ctx.createPattern(grainCanvas, 'repeat');
          if (pat) {
            ctx.translate(Math.floor(Math.random() * 120), Math.floor(Math.random() * 120));
            ctx.fillStyle = pat;
            ctx.fillRect(-120, -120, W + 240, H + 240);
          }
          ctx.restore();

          // Anamorphic cinema letterbox bars retract smoothly at reveal
          const barH = Math.max(0, H * 0.068 * overlayAlpha);
          ctx.fillStyle = '#090807';
          ctx.fillRect(0, 0, W, barH);
          ctx.fillRect(0, H - barH, W, barH);
        }

        ctx.restore();

        const nextLabel = ms < 1650 ? '01 / Storm Surge' : ms < 3120 ? '02 / Fault Rupture' : '03 / Windshield Breach';
        if (nextLabel !== lastLabel) {
          lastLabel = nextLabel;
          setPhaseLabel(nextLabel);
        }

        if (elapsed < TOTAL_MS) {
          rafId = requestAnimationFrame(render);
        } else {
          setVisible(false);
        }
      } catch {
        setVisible(false);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [visible, reducedMotion, replayToken]);

  if (!visible || (reducedMotion && replayToken === 0)) return null;

  return (
    <div
      key={replayToken}
      role="status"
      aria-label="Resilio City cinematic intro"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200000,
        pointerEvents: 'auto',
        overflow: 'hidden',
        background: 'transparent',
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          display: 'block',
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 'calc(7vh + 10px)',
          left: 28,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          font: '650 11px/1 Consolas, monospace',
          textTransform: 'uppercase',
          letterSpacing: '0.24em',
          color: 'rgba(245, 238, 228, 0.85)',
          textShadow: '0 2px 12px rgba(0,0,0,0.65)',
          pointerEvents: 'none',
        }}
      >
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#dc6b38' }} />
        Resilio City
      </div>
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: 'calc(7vh + 12px)',
          left: 28,
          font: '600 11px/1 Consolas, monospace',
          textTransform: 'uppercase',
          letterSpacing: '0.2em',
          color: 'rgba(218, 206, 194, 0.78)',
          textShadow: '0 2px 12px rgba(0,0,0,0.65)',
          pointerEvents: 'none',
        }}
      >
        {phaseLabel}
      </div>
      <button
        type="button"
        onClick={() => setVisible(false)}
        style={{
          position: 'absolute',
          bottom: 'calc(7vh + 6px)',
          right: 28,
          zIndex: 10,
          border: '1px solid rgba(245,238,228,0.34)',
          background: 'rgba(18,17,16,0.66)',
          backdropFilter: 'blur(10px)',
          color: '#f5f2ed',
          padding: '7px 16px',
          borderRadius: 999,
          font: '600 12px Manrope, Segoe UI, sans-serif',
          cursor: 'pointer',
        }}
      >
        Skip intro
      </button>
    </div>
  );
}
