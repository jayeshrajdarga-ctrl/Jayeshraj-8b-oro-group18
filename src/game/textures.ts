import * as THREE from 'three';
import type { TimeOfDay } from './types';

function configureColorTexture(canvas: HTMLCanvasElement, maxAniso: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createOutfieldTexture(maxAniso: number): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Rich manicured cricket outfield emerald base
  ctx.fillStyle = '#1b5e2c';
  ctx.fillRect(0, 0, size, size);

  // Alternating mowing stripes
  const stripeCount = 18;
  const stripeW = size / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 132, 58, 0.55)' : 'rgba(18, 76, 36, 0.45)';
    ctx.fillRect(i * stripeW, 0, stripeW, size);
  }

  // Subtle concentric mowing bands for stadium broadcast realism
  const cx = size / 2;
  const cy = size / 2;
  for (let r = 80; r < size * 0.55; r += 48) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 96 === 0 ? 'rgba(84, 185, 92, 0.14)' : 'rgba(10, 48, 20, 0.14)';
    ctx.lineWidth = 22;
    ctx.stroke();
  }

  // Micro grass blade grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(130, 210, 110, 0.08)' : 'rgba(8, 36, 15, 0.12)';
    ctx.fillRect(x, y, 2, 4);
  }

  // 30-yard fielding circle dashed white line
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 248, 250, 0.72)';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 18]);
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.215, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Outer boundary chalk ring inside rope
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.455, 0, Math.PI * 2);
  ctx.stroke();

  // Linear roughness canvas (brighter = rougher matte grass)
  const rc = document.createElement('canvas');
  rc.width = 512;
  rc.height = 512;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#cfcfcf';
  rctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < stripeCount; i++) {
    rctx.fillStyle = i % 2 === 0 ? '#bfbfbf' : '#dfdfdf';
    rctx.fillRect((i * 512) / stripeCount, 0, 512 / stripeCount, 512);
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.anisotropy = Math.min(4, maxAniso);

  return {
    map: configureColorTexture(c, maxAniso),
    roughnessMap,
  };
}

export function createPitchTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Rolled dry clay pitch surface
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#9d8357');
  grad.addColorStop(0.18, '#cbb180');
  grad.addColorStop(0.5, '#d8be8d');
  grad.addColorStop(0.82, '#c8ad7a');
  grad.addColorStop(1, '#9b8155');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soil speckles and dry patches
  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(92, 68, 38, 0.14)' : 'rgba(245, 232, 198, 0.16)';
    ctx.fillRect(x, y, 2 + Math.random() * 2, 2 + Math.random() * 4);
  }

  // Worn batting & bowler footmark scuff zones
  const scuffs = [
    { x: w * 0.5, y: h * 0.13, rx: 28, ry: 55 },
    { x: w * 0.5, y: h * 0.87, rx: 28, ry: 55 },
    { x: w * 0.5, y: h * 0.24, rx: 22, ry: 34 },
    { x: w * 0.5, y: h * 0.76, rx: 22, ry: 34 },
  ];
  scuffs.forEach((s) => {
    const sg = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, s.ry);
    sg.addColorStop(0, 'rgba(95, 72, 42, 0.35)');
    sg.addColorStop(1, 'rgba(95, 72, 42, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Crisp white chalk creases at both ends
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.lineCap = 'square';

  const drawCreaseEnd = (yBase: number, dir: 1 | -1) => {
    const popY = yBase + dir * 72;
    const retLeft = w * 0.18;
    const retRight = w * 0.82;
    // Bowling crease
    ctx.beginPath();
    ctx.moveTo(retLeft, yBase);
    ctx.lineTo(retRight, yBase);
    ctx.stroke();
    // Popping crease
    ctx.beginPath();
    ctx.moveTo(w * 0.06, popY);
    ctx.lineTo(w * 0.94, popY);
    ctx.stroke();
    // Return creases
    ctx.beginPath();
    ctx.moveTo(retLeft, yBase - dir * 32);
    ctx.lineTo(retLeft, popY);
    ctx.moveTo(retRight, yBase - dir * 32);
    ctx.lineTo(retRight, popY);
    ctx.stroke();
  };

  drawCreaseEnd(78, 1);
  drawCreaseEnd(h - 78, -1);

  return configureColorTexture(c, maxAniso);
}

export function createBallTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Rich glossy match ball crimson leather
  ctx.fillStyle = '#c81422';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle leather sheen variation
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255, 80, 90, 0.06)' : 'rgba(60, 0, 6, 0.08)';
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 256, 3 + Math.random() * 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Prominent white stitched equator seam
  ctx.fillStyle = '#5c0810';
  ctx.fillRect(0, 114, 512, 28);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 6]);
  [120, 128, 136].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  });

  return configureColorTexture(c, maxAniso);
}

export function createWoodBatTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#e6c88a';
  ctx.fillRect(0, 0, 256, 512);

  // Fine straight English willow grain lines
  for (let x = 0; x < 256; x += 12) {
    ctx.strokeStyle = x % 24 === 0 ? 'rgba(138, 96, 40, 0.25)' : 'rgba(168, 124, 62, 0.14)';
    ctx.lineWidth = 2 + (x % 3);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (Math.random() - 0.5) * 6, 512);
    ctx.stroke();
  }

  // Bold pro league branding band on blade
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(16, 150, 224, 96);
  ctx.fillStyle = '#ffd700';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PRO', 128, 184);
  ctx.fillStyle = '#00e676';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('WILLOW', 128, 222);

  return configureColorTexture(c, maxAniso);
}

export function createSponsorBoardTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const panels = [
    { bg: '#0b1930', fg: '#ffd700', text: 'PRO LEAGUE' },
    { bg: '#103b26', fg: '#00ff88', text: 'BOUNDARY 6' },
    { bg: '#22143d', fg: '#38bdf8', text: 'STADIUM LIVE' },
    { bg: '#3b1518', fg: '#facc15', text: 'SUPER OVER' },
  ];

  panels.forEach((p, idx) => {
    const x = idx * 256;
    ctx.fillStyle = p.bg;
    ctx.fillRect(x, 0, 256, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 2, 2, 252, 124);
    ctx.fillStyle = p.fg;
    ctx.font = '900 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.text, x + 128, 66);
  });

  return configureColorTexture(c, maxAniso, 8, 1);
}

export function createSkyDomeTexture(timeOfDay: TimeOfDay, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (timeOfDay === 'night') {
    grad.addColorStop(0.0, '#040814');
    grad.addColorStop(0.38, '#0b1933');
    grad.addColorStop(0.55, '#193155');
    grad.addColorStop(0.68, '#102138');
    grad.addColorStop(1.0, '#050b14');
  } else if (timeOfDay === 'sunset') {
    grad.addColorStop(0.0, '#1e2c59');
    grad.addColorStop(0.34, '#563c66');
    grad.addColorStop(0.5, '#c86446');
    grad.addColorStop(0.58, '#f0a356');
    grad.addColorStop(0.7, '#34263d');
    grad.addColorStop(1.0, '#0c101b');
  } else {
    grad.addColorStop(0.0, '#1f6bd6');
    grad.addColorStop(0.38, '#5ea4f2');
    grad.addColorStop(0.56, '#b8dcf8');
    grad.addColorStop(0.72, '#8ec2ec');
    grad.addColorStop(1.0, '#1c4223');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle stars for night sky
  if (timeOfDay === 'night') {
    for (let i = 0; i < 180; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 115;
      const alpha = 0.25 + Math.random() * 0.65;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.fillRect(x, y, Math.random() > 0.8 ? 2 : 1, Math.random() > 0.8 ? 2 : 1);
    }
  }

  return configureColorTexture(c, maxAniso);
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  grad.addColorStop(0, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}
