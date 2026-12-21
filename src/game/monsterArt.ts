import { Enemy } from './types';

function drawRoundedShadow(
  ctx: CanvasRenderingContext2D,
  r: number,
  color = 'rgba(10, 6, 4, 0.42)',
): void {
  const grad = ctx.createRadialGradient(0, r * 0.62, r * 0.1, 0, r * 0.62, r * 1.15);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.62, r * 1.15, r * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawSlime(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  time: number,
  cfg: {
    core: string;
    mid: string;
    edge: string;
    rim: string;
    eye: string;
    eyeSclera: string;
    bubble: string;
    vein: string;
    pustule: string;
    sludge: string;
    bone: string;
    internalGlow: string;
    isKing?: boolean;
  },
): void {
  const telegraph = e.state === 'TELEGRAPH';
  const r = e.isBoss ? 56 : 26;
  const seed = e.id * 1.73;
  const wobble = Math.sin(e.animTime * (e.isBoss ? 3.2 : 6.0) + seed) * 0.085;
  const squish = Math.cos(e.animTime * (e.isBoss ? 2.4 : 4.6) + seed) * 0.04;
  const sx = telegraph ? 1.28 : 1 - wobble * 0.65 + squish;
  const sy = telegraph ? 0.68 : 1 + wobble - squish;

  // Spreading wet ooze puddle anchored to the ground (doesn't squash away as much)
  ctx.save();
  ctx.scale(telegraph ? 1.18 : 1 - wobble * 0.2, 1);

  const gGlow = ctx.createRadialGradient(0, r * 0.56, r * 0.15, 0, r * 0.56, r * 1.55);
  gGlow.addColorStop(0, cfg.internalGlow);
  gGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gGlow;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.56, r * 1.55, r * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();

  // Irregular glossy ooze puddle beneath the slime
  ctx.fillStyle = cfg.edge;
  ctx.strokeStyle = cfg.rim;
  ctx.lineWidth = e.isBoss ? 2.5 : 1.6;
  ctx.beginPath();
  const puddlePts = 14;
  for (let i = 0; i <= puddlePts; i++) {
    const a = (i / puddlePts) * Math.PI * 2;
    const lump =
      1 +
      Math.sin(a * 3 + seed + time * 1.2) * 0.14 +
      Math.cos(a * 5 - seed * 0.7) * 0.09;
    const px = Math.cos(a) * r * 1.26 * lump;
    const py = r * 0.56 + Math.sin(a) * r * 0.42 * lump;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.globalAlpha = 0.72;
  ctx.fill();
  ctx.globalAlpha = 0.85;
  ctx.stroke();

  // Wet highlight sheen on the puddle
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.48, r * 0.68, r * 0.28, r * 0.07, -0.18, 0, Math.PI * 2);
  ctx.ellipse(r * 0.56, r * 0.62, r * 0.16, r * 0.05, 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Detached tiny gross splat droplets around puddle
  for (let i = 0; i < (e.isBoss ? 7 : 4); i++) {
    const da = seed * 2 + i * 1.45;
    const dist = r * (1.28 + (i % 3) * 0.16);
    const dx = Math.cos(da) * dist;
    const dy = r * 0.58 + Math.sin(da) * r * 0.44;
    const dr = (e.isBoss ? 5.5 : 2.8) + (i % 2) * (e.isBoss ? 3 : 1.4);
    ctx.fillStyle = i % 2 === 0 ? cfg.mid : cfg.edge;
    ctx.beginPath();
    ctx.ellipse(dx, dy, dr * 1.25, dr * 0.72, da, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(dx - dr * 0.3, dy - dr * 0.18, dr * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.scale(sx, sy);

  // Stretchy viscous ooze tendrils pulling body down to the puddle
  const tendrilCount = e.isBoss ? 6 : 4;
  ctx.fillStyle = cfg.mid;
  ctx.strokeStyle = cfg.rim;
  ctx.lineWidth = e.isBoss ? 2.2 : 1.5;
  for (let i = 0; i < tendrilCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const spread = 0.48 + Math.floor(i / 2) * 0.26;
    const sway = Math.sin(time * 3.1 + i * 2 + seed) * r * 0.06;
    const topX = side * r * spread;
    const botX = side * r * (spread + 0.22) + sway;
    const topY = r * 0.12;
    const botY = r * 0.68 + (i % 3) * r * 0.08;
    ctx.beginPath();
    ctx.moveTo(topX - r * 0.11, topY);
    ctx.quadraticCurveTo(topX + side * r * 0.04, (topY + botY) * 0.5, botX - r * 0.07, botY);
    ctx.quadraticCurveTo(botX, botY + r * 0.07, botX + r * 0.08, botY);
    ctx.quadraticCurveTo(topX + side * r * 0.16, (topY + botY) * 0.5, topX + r * 0.11, topY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Build lumpy, sagging, asymmetrical drooping gelatin silhouette
  const jiggleA = Math.sin(time * 4.2 + seed) * r * 0.04;
  const jiggleB = Math.cos(time * 3.6 + seed * 1.3) * r * 0.045;
  const buildBodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(-r * 1.06, r * 0.34);
    // Sagging left flank bulge
    ctx.bezierCurveTo(
      -r * 1.18 + jiggleA,
      -r * 0.18,
      -r * 0.94,
      -r * 0.72 + jiggleB,
      -r * 0.46,
      -r * 0.86,
    );
    // Lumpy asymmetrical crown ridge
    ctx.bezierCurveTo(
      -r * 0.22,
      -r * 1.06 - jiggleA,
      r * 0.18,
      -r * 0.92 + jiggleB,
      r * 0.48,
      -r * 0.88,
    );
    // Heavy bulging right shoulder
    ctx.bezierCurveTo(
      r * 0.92,
      -r * 0.8 + jiggleA,
      r * 1.2 - jiggleB,
      -r * 0.22,
      r * 1.08,
      r * 0.34,
    );
    // Wavy sagging base overhang melting into puddle
    ctx.bezierCurveTo(
      r * 1.02,
      r * 0.62,
      r * 0.62,
      r * 0.74,
      r * 0.28,
      r * 0.64,
    );
    ctx.bezierCurveTo(
      r * 0.02,
      r * 0.56,
      -r * 0.24,
      r * 0.76,
      -r * 0.56,
      r * 0.66,
    );
    ctx.bezierCurveTo(
      -r * 0.88,
      r * 0.64,
      -r * 1.04,
      r * 0.58,
      -r * 1.06,
      r * 0.34,
    );
    ctx.closePath();
  };

  buildBodyPath();

  // Translucent bilious radial gradient
  const bodyGrad = ctx.createRadialGradient(-r * 0.22, -r * 0.34, r * 0.08, 0, r * 0.06, r * 1.22);
  bodyGrad.addColorStop(0, cfg.core);
  bodyGrad.addColorStop(0.42, cfg.mid);
  bodyGrad.addColorStop(0.84, cfg.edge);
  bodyGrad.addColorStop(1, cfg.sludge);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Clipped disgusting internals (marbled bile veins, floating skull/bones, rising gas bubbles, bottom sludge)
  ctx.save();
  buildBodyPath();
  ctx.clip();

  // Settled murky sediment layer at the bottom
  const sludgeGrad = ctx.createLinearGradient(0, r * 0.12, 0, r * 0.75);
  sludgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
  sludgeGrad.addColorStop(1, cfg.sludge);
  ctx.fillStyle = sludgeGrad;
  ctx.fillRect(-r * 1.3, r * 0.12, r * 2.6, r * 0.7);

  // Swirling marbled slime / bile veins suspended inside
  ctx.strokeStyle = cfg.vein;
  ctx.lineCap = 'round';
  for (let i = 0; i < (e.isBoss ? 6 : 4); i++) {
    const vy = -r * 0.5 + i * (r * 0.22);
    const wave = Math.sin(time * 2.2 + i * 1.6 + seed) * r * 0.1;
    ctx.lineWidth = (e.isBoss ? 5.5 : 2.8) + (i % 2) * 1.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, vy + wave);
    ctx.bezierCurveTo(-r * 0.3, vy - wave * 1.8, r * 0.28, vy + wave * 1.5, r * 0.95, vy - wave);
    ctx.stroke();
  }

  // Half-digested floating bones & skull suspended deep inside the jelly
  const bobBone = Math.sin(time * 2.1 + seed) * (e.isBoss ? 4.5 : 2.2);
  ctx.save();
  ctx.translate(e.isBoss ? -r * 0.38 : -r * 0.32, r * 0.24 + bobBone);
  ctx.rotate(-0.42 + Math.sin(time * 1.4 + seed) * 0.12);
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = cfg.bone;
  ctx.strokeStyle = 'rgba(20,16,12,0.45)';
  ctx.lineWidth = 1.2;
  const bl = e.isBoss ? 15 : 8;
  const bt = e.isBoss ? 4.2 : 2.4;
  ctx.fillRect(-bl, -bt * 0.5, bl * 2, bt);
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(dir * bl, -bt * 0.45, bt * 0.72, 0, Math.PI * 2);
    ctx.arc(dir * bl, bt * 0.45, bt * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Floating trapped skull inside right belly (extra prominent on boss)
  ctx.save();
  ctx.translate(e.isBoss ? r * 0.42 : r * 0.36, (e.isBoss ? r * 0.18 : r * 0.26) - bobBone * 0.85);
  ctx.rotate(0.28 + Math.cos(time * 1.2 + seed) * 0.1);
  ctx.globalAlpha = e.isBoss ? 0.8 : 0.6;
  const skR = e.isBoss ? 13 : 6.2;
  ctx.fillStyle = cfg.bone;
  ctx.beginPath();
  ctx.arc(0, 0, skR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-skR * 0.56, skR * 0.45, skR * 1.12, skR * 0.58);
  ctx.fillStyle = cfg.sludge;
  ctx.beginPath();
  ctx.arc(-skR * 0.36, -skR * 0.05, skR * 0.26, 0, Math.PI * 2);
  ctx.arc(skR * 0.36, -skR * 0.05, skR * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, skR * 0.16);
  ctx.lineTo(-skR * 0.14, skR * 0.42);
  ctx.lineTo(skR * 0.14, skR * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Boss extra: trapped half-dissolved sword shard sticking inside its belly
  if (e.isBoss) {
    ctx.save();
    ctx.translate(r * 0.02, r * 0.38 - bobBone * 0.5);
    ctx.rotate(-0.62);
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = '#9aa8b2';
    ctx.beginPath();
    ctx.moveTo(-4, -18);
    ctx.lineTo(4, -18);
    ctx.lineTo(0, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6e4e2e';
    ctx.fillRect(-10, -21, 20, 5);
    ctx.restore();
  }

  // Rising murky gas & bile bubbles (dark rim + bright wet speck)
  for (let i = 0; i < (e.isBoss ? 14 : 7); i++) {
    const cycle = (time * (0.45 + (i % 3) * 0.18) + i * 0.37 + seed) % 1;
    const bx = Math.sin(seed + i * 2.4 + time * 1.1) * r * 0.68;
    const by = r * 0.56 - cycle * r * 1.18;
    const br = (e.isBoss ? 4.8 : 2.3) + (i % 4) * (e.isBoss ? 2.4 : 1.1);
    ctx.fillStyle = cfg.bubble;
    ctx.strokeStyle = cfg.rim;
    ctx.lineWidth = e.isBoss ? 1.5 : 0.9;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath();
    ctx.arc(bx - br * 0.32, by - br * 0.32, br * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pulsing sickly glowing nucleus behind face
  const nucY = Math.sin(e.animTime * 3.8 + seed) * 3;
  const nucGrad = ctx.createRadialGradient(0, nucY - r * 0.18, 2, 0, nucY - r * 0.18, r * 0.48);
  nucGrad.addColorStop(0, 'rgba(255,255,235,0.42)');
  nucGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = nucGrad;
  ctx.beginPath();
  ctx.arc(0, nucY - r * 0.18, r * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // Bottom rim wet bounce light
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.52, r * 0.72, r * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Heavy shaded membrane outline
  buildBodyPath();
  ctx.lineWidth = e.isBoss ? 3.8 : 2.3;
  ctx.strokeStyle = cfg.rim;
  ctx.stroke();

  // Animated dangling heavy goo drips hanging off outer cheeks & flanks
  const drips = e.isBoss
    ? [
        { ox: -0.92, oy: 0.18, len: 0.34, w: 0.085 },
        { ox: -0.68, oy: 0.46, len: 0.28, w: 0.075 },
        { ox: 0.76, oy: 0.42, len: 0.32, w: 0.08 },
        { ox: 0.96, oy: 0.08, len: 0.38, w: 0.09 },
        { ox: -0.42, oy: -0.78, len: 0.22, w: 0.065 },
      ]
    : [
        { ox: -0.88, oy: 0.14, len: 0.34, w: 0.095 },
        { ox: 0.86, oy: 0.22, len: 0.28, w: 0.09 },
        { ox: 0.52, oy: 0.5, len: 0.22, w: 0.075 },
      ];
  for (let i = 0; i < drips.length; i++) {
    const d = drips[i];
    const stretch = 0.78 + Math.sin(time * 3.8 + i * 2.3 + seed) * 0.32;
    const dx = d.ox * r;
    const dy = d.oy * r;
    const dl = d.len * r * stretch;
    const dw = d.w * r;
    ctx.fillStyle = i % 2 === 0 ? cfg.mid : cfg.edge;
    ctx.strokeStyle = cfg.rim;
    ctx.lineWidth = e.isBoss ? 2 : 1.3;
    ctx.beginPath();
    ctx.moveTo(dx - dw, dy);
    ctx.quadraticCurveTo(dx - dw * 0.45, dy + dl * 0.65, dx, dy + dl);
    ctx.quadraticCurveTo(dx + dw * 0.45, dy + dl * 0.65, dx + dw, dy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bulbous teardrop bead at tip
    ctx.beginPath();
    ctx.arc(dx, dy + dl, dw * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.beginPath();
    ctx.arc(dx - dw * 0.3, dy + dl - dw * 0.3, dw * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gross pulsing blisters / pustules protruding on the slime's dome
  const pustules = e.isBoss
    ? [
        { ox: -0.66, oy: -0.44, pr: 0.14 },
        { ox: -0.84, oy: -0.08, pr: 0.11 },
        { ox: 0.64, oy: -0.5, pr: 0.16 },
        { ox: 0.86, oy: -0.18, pr: 0.1 },
        { ox: 0.28, oy: -0.76, pr: 0.12 },
        { ox: -0.16, oy: 0.56, pr: 0.1 },
      ]
    : [
        { ox: -0.68, oy: -0.36, pr: 0.16 },
        { ox: 0.62, oy: -0.46, pr: 0.14 },
        { ox: 0.8, oy: -0.06, pr: 0.11 },
      ];
  for (let i = 0; i < pustules.length; i++) {
    const p = pustules[i];
    const pulse = 1 + Math.sin(time * 5.2 + i * 2.1 + seed) * 0.16;
    const px = p.ox * r;
    const py = p.oy * r;
    const pr = p.pr * r * pulse;
    // Bruised dark ring base
    ctx.fillStyle = cfg.sludge;
    ctx.beginPath();
    ctx.arc(px, py + pr * 0.12, pr * 1.18, 0, Math.PI * 2);
    ctx.fill();
    // Swollen pustule cap
    const pGrad = ctx.createRadialGradient(px - pr * 0.25, py - pr * 0.25, pr * 0.1, px, py, pr);
    pGrad.addColorStop(0, '#fffce0');
    pGrad.addColorStop(0.45, cfg.pustule);
    pGrad.addColorStop(1, cfg.edge);
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = cfg.rim;
    ctx.lineWidth = e.isBoss ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glossy blister highlight
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(px - pr * 0.34, py - pr * 0.32, pr * 0.26, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glossy wet oil-slick specular crescents across the lumpy surface
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.56, r * 0.22, r * 0.09, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.beginPath();
  ctx.ellipse(r * 0.16, -r * 0.64, r * 0.14, r * 0.055, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  ctx.beginPath();
  ctx.arc(-r * 0.56, -r * 0.32, r * 0.075, 0, Math.PI * 2);
  ctx.arc(r * 0.44, -r * 0.34, r * 0.045, 0, Math.PI * 2);
  ctx.fill();

  // Uneven, sickly floating mismatched eyes suspended inside the goo
  const eyeConfigs = [
    { x: -r * 0.31, y: -r * 0.14, rad: e.isBoss ? 10.5 : 5.4, tilt: -0.18 },
    { x: r * 0.33, y: -r * 0.06, rad: e.isBoss ? 8.2 : 4.3, tilt: 0.24 },
  ];
  for (let i = 0; i < eyeConfigs.length; i++) {
    const ec = eyeConfigs[i];
    const twitchX = Math.sin(time * 7 + i * 3 + seed) * (telegraph ? 1.4 : 0.45);
    const twitchY = Math.cos(time * 5.5 + i * 2 + seed) * (telegraph ? 1.2 : 0.35);

    ctx.save();
    ctx.translate(ec.x, ec.y);
    ctx.rotate(ec.tilt);
    // Dark sunken bruised eye socket shadow
    ctx.fillStyle = 'rgba(18, 10, 12, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 1.5, ec.rad * 1.28, ec.rad * 1.18, 0, 0, Math.PI * 2);
    ctx.fill();
    // Sickly jaundiced sclera
    ctx.fillStyle = telegraph ? '#ffe2d6' : cfg.eyeSclera;
    ctx.strokeStyle = cfg.rim;
    ctx.lineWidth = e.isBoss ? 2 : 1.3;
    ctx.beginPath();
    ctx.ellipse(0, 0, ec.rad, ec.rad * (telegraph ? 0.72 : 1.05), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Thin red bloodshot vein ticks
    ctx.strokeStyle = 'rgba(170, 32, 32, 0.55)';
    ctx.lineWidth = e.isBoss ? 1.1 : 0.7;
    ctx.beginPath();
    ctx.moveTo(-ec.rad * 0.82, -ec.rad * 0.2);
    ctx.lineTo(-ec.rad * 0.45, -ec.rad * 0.08);
    ctx.moveTo(ec.rad * 0.78, ec.rad * 0.28);
    ctx.lineTo(ec.rad * 0.48, ec.rad * 0.14);
    ctx.stroke();
    // Uneven manic pinpoint pupil
    ctx.fillStyle = telegraph ? '#ff2a1f' : '#1a0f12';
    ctx.beginPath();
    ctx.arc(twitchX, twitchY, ec.rad * (i === 0 ? 0.34 : 0.46), 0, Math.PI * 2);
    ctx.fill();
    // Wet eye ring highlight
    ctx.fillStyle = cfg.eye;
    ctx.beginPath();
    ctx.arc(twitchX - ec.rad * 0.14, twitchY - ec.rad * 0.14, ec.rad * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-ec.rad * 0.32, -ec.rad * 0.32, ec.rad * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Gaping asymmetrical drooling mouth with stretched mucus webs
  const mw = r * (telegraph ? 0.48 : 0.36);
  const mh = r * (telegraph ? 0.28 : 0.18);
  const my = r * 0.22;
  ctx.save();
  ctx.fillStyle = cfg.sludge;
  ctx.strokeStyle = cfg.rim;
  ctx.lineWidth = e.isBoss ? 2.4 : 1.5;
  ctx.beginPath();
  ctx.moveTo(-mw, my - mh * 0.15);
  ctx.quadraticCurveTo(-mw * 0.3, my - mh * 0.65, mw * 0.25, my - mh * 0.28);
  ctx.quadraticCurveTo(mw * 0.75, my - mh * 0.55, mw, my);
  ctx.quadraticCurveTo(mw * 0.48, my + mh * 1.15, -mw * 0.08, my + mh * 0.92);
  ctx.quadraticCurveTo(-mw * 0.7, my + mh * 1.1, -mw, my - mh * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Stretched glossy mucus strands bridging inside the open maw
  ctx.strokeStyle = cfg.core;
  ctx.lineWidth = e.isBoss ? 3 : 1.7;
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    const sxOff = i * mw * 0.44;
    const bend = Math.sin(time * 5 + i * 2 + seed) * 2;
    ctx.beginPath();
    ctx.moveTo(sxOff, my - mh * 0.32);
    ctx.quadraticCurveTo(sxOff + bend, my + mh * 0.28, sxOff * 0.92, my + mh * 0.85);
    ctx.stroke();
  }

  // Thick swinging drool string hanging off lower lip
  const droolLen = r * (0.28 + Math.sin(time * 3.6 + seed) * 0.09);
  const droolX = -mw * 0.22;
  ctx.fillStyle = cfg.mid;
  ctx.strokeStyle = cfg.rim;
  ctx.lineWidth = e.isBoss ? 1.6 : 1;
  ctx.beginPath();
  ctx.moveTo(droolX - (e.isBoss ? 5 : 2.5), my + mh * 0.8);
  ctx.quadraticCurveTo(droolX, my + mh * 0.8 + droolLen * 0.8, droolX, my + mh * 0.8 + droolLen);
  ctx.quadraticCurveTo(droolX + (e.isBoss ? 4 : 2), my + mh * 0.8 + droolLen * 0.6, droolX + (e.isBoss ? 5 : 2.5), my + mh * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(droolX, my + mh * 0.8 + droolLen, e.isBoss ? 5.2 : 2.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.beginPath();
  ctx.arc(droolX - 1.2, my + mh * 0.8 + droolLen - 1.2, e.isBoss ? 1.8 : 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // King Bramble Slime: rotting thorny vines, tarnished jeweled crown & oozing sludge dripping over its brow
  if (cfg.isKing) {
    // Thorny rotting bramble vines wrapped around body
    ctx.strokeStyle = '#1b3314';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.98, r * 0.22);
    ctx.bezierCurveTo(-r * 0.4, r * 0.56, r * 0.25, r * 0.14, r * 0.96, r * 0.34);
    ctx.stroke();
    // Sharp thorns
    ctx.fillStyle = '#1b3314';
    for (const tx of [-0.62, -0.18, 0.34, 0.72]) {
      ctx.beginPath();
      ctx.moveTo(tx * r - 4, r * 0.32);
      ctx.lineTo(tx * r, r * 0.14);
      ctx.lineTo(tx * r + 4, r * 0.34);
      ctx.closePath();
      ctx.fill();
    }

    // Tarnished ornate gold crown sunk slightly into the gelatin
    const cy = -r * 0.86;
    const crownGrad = ctx.createLinearGradient(0, cy - 30, 0, cy + 12);
    crownGrad.addColorStop(0, '#ffe88a');
    crownGrad.addColorStop(0.5, '#c9932c');
    crownGrad.addColorStop(1, '#5e4214');
    ctx.fillStyle = crownGrad;
    ctx.strokeStyle = '#2e1d08';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-29, cy + 11);
    ctx.lineTo(-33, cy - 17);
    ctx.lineTo(-14, cy - 2);
    ctx.lineTo(0, cy - 28);
    ctx.lineTo(15, cy - 2);
    ctx.lineTo(33, cy - 17);
    ctx.lineTo(29, cy + 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Creeping moss/mold patches corroding the crown
    ctx.fillStyle = 'rgba(42, 92, 28, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-20, cy + 4, 8, 5, 0.2, 0, Math.PI * 2);
    ctx.ellipse(22, cy - 2, 6, 4, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Faceted crown jewels
    ctx.fillStyle = '#e84141';
    ctx.beginPath();
    ctx.arc(0, cy - 4, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7dff8e';
    ctx.beginPath();
    ctx.arc(-17, cy + 2, 3.8, 0, Math.PI * 2);
    ctx.arc(17, cy + 2, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Thick slime pouring right over the crown rim onto its forehead
    ctx.fillStyle = cfg.mid;
    ctx.strokeStyle = cfg.rim;
    ctx.lineWidth = 2;
    const crownDrips = [-20, -4, 15];
    for (let i = 0; i < crownDrips.length; i++) {
      const cdx = crownDrips[i];
      const cLen = 14 + (i % 2) * 14 + Math.sin(time * 3 + i) * 5;
      ctx.beginPath();
      ctx.moveTo(cdx - 5, cy + 6);
      ctx.quadraticCurveTo(cdx - 2, cy + 6 + cLen * 0.7, cdx, cy + 6 + cLen);
      ctx.quadraticCurveTo(cdx + 3, cy + 6 + cLen * 0.7, cdx + 5, cy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cdx, cy + 6 + cLen, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawBat(ctx: CanvasRenderingContext2D, e: Enemy): void {
  const flap = Math.sin(e.animTime * 15) * 14;
  const hover = Math.sin(e.animTime * 7) * 5;
  const telegraph = e.state === 'TELEGRAPH';

  ctx.save();
  ctx.translate(0, hover - 8);

  // Articulated leathery wings with stretched membranes
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.scale(dir, 1);
    const wingGrad = ctx.createLinearGradient(6, -12, 38, 8);
    wingGrad.addColorStop(0, '#5a3a70');
    wingGrad.addColorStop(0.6, '#392347');
    wingGrad.addColorStop(1, '#21132b');

    ctx.fillStyle = wingGrad;
    ctx.strokeStyle = '#180d21';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, -4);
    ctx.quadraticCurveTo(22, -26 + flap, 38, -10 + flap * 1.15);
    ctx.quadraticCurveTo(28, 2 + flap * 0.65, 24, 10 + flap * 0.5);
    ctx.quadraticCurveTo(18, 2 + flap * 0.3, 14, 12 + flap * 0.25);
    ctx.quadraticCurveTo(9, 4, 6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wing bone veins
    ctx.strokeStyle = 'rgba(155, 114, 184, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(8, -2);
    ctx.lineTo(28, -10 + flap * 0.9);
    ctx.moveTo(18, -6 + flap * 0.5);
    ctx.lineTo(22, 6 + flap * 0.45);
    ctx.stroke();
    ctx.restore();
  }

  // Velvety furred body
  const bodyGrad = ctx.createRadialGradient(-3, -6, 2, 0, 0, 18);
  bodyGrad.addColorStop(0, '#6e4e82');
  bodyGrad.addColorStop(0.65, '#3b264a');
  bodyGrad.addColorStop(1, '#1d1226');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#140b1c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pointed ears with pink inner membrane
  for (const dir of [-1, 1]) {
    ctx.fillStyle = '#382447';
    ctx.beginPath();
    ctx.moveTo(dir * 5, -12);
    ctx.lineTo(dir * 12, -26);
    ctx.lineTo(dir * 13, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8c5a78';
    ctx.beginPath();
    ctx.moveTo(dir * 7, -12);
    ctx.lineTo(dir * 10.5, -21);
    ctx.lineTo(dir * 11, -10);
    ctx.closePath();
    ctx.fill();
  }

  // Fierce glowing eyes & tiny white fangs
  ctx.fillStyle = telegraph ? '#ffe066' : '#ff4d4d';
  ctx.beginPath();
  ctx.arc(-5, -3, 3.2, 0, Math.PI * 2);
  ctx.arc(5, -3, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff5d6';
  ctx.beginPath();
  ctx.moveTo(-4, 4);
  ctx.lineTo(-2.5, 8);
  ctx.lineTo(-1, 4);
  ctx.moveTo(1, 4);
  ctx.lineTo(2.5, 8);
  ctx.lineTo(4, 4);
  ctx.fill();

  ctx.restore();
}

function drawRockCrab(ctx: CanvasRenderingContext2D, e: Enemy): void {
  const scurry = Math.sin(e.animTime * 11) * 3;
  const snap = Math.abs(Math.sin(e.animTime * 5)) * 0.25;
  const telegraph = e.state === 'TELEGRAPH';

  // Articulated segmented crustacean legs
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.scale(dir, 1);
    const legCol = '#cf5638';
    ctx.strokeStyle = '#471a12';
    ctx.lineWidth = 2;

    // Back & mid legs
    for (let i = 0; i < 3; i++) {
      const yOff = 2 + i * 7 + (i % 2 === 0 ? scurry : -scurry) * 0.4;
      ctx.fillStyle = legCol;
      ctx.beginPath();
      ctx.moveTo(14, yOff);
      ctx.lineTo(26 + i * 2, yOff + 5);
      ctx.lineTo(23 + i * 2, yOff + 11);
      ctx.lineTo(13, yOff + 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Oversized serrated front pincer
    ctx.save();
    ctx.translate(18, 12);
    ctx.rotate(telegraph ? -0.45 : -0.15 + snap);
    const clawGrad = ctx.createLinearGradient(0, -6, 16, 6);
    clawGrad.addColorStop(0, '#f27850');
    clawGrad.addColorStop(1, '#9e331f');
    ctx.fillStyle = clawGrad;
    ctx.beginPath();
    ctx.ellipse(9, 0, 10, 7, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  // Faceted granite boulder carapace
  const rockGrad = ctx.createRadialGradient(-8, -12, 4, 0, -2, 28);
  rockGrad.addColorStop(0, '#a89c91');
  rockGrad.addColorStop(0.55, '#6e6258');
  rockGrad.addColorStop(1, '#3b332d');
  ctx.fillStyle = rockGrad;
  ctx.strokeStyle = '#241d18';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-25, 4);
  ctx.lineTo(-22, -14);
  ctx.lineTo(-8, -22);
  ctx.lineTo(12, -20);
  ctx.lineTo(24, -10);
  ctx.lineTo(25, 5);
  ctx.quadraticCurveTo(0, 12, -25, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Stone plate cracks & highlight bevels
  ctx.strokeStyle = 'rgba(30,22,16,0.65)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-10, -20);
  ctx.lineTo(-4, -6);
  ctx.lineTo(10, -10);
  ctx.moveTo(-4, -6);
  ctx.lineTo(-14, 2);
  ctx.stroke();

  // Velvety moss patches clinging to stone
  ctx.fillStyle = '#5c913b';
  ctx.beginPath();
  ctx.ellipse(-10, -15, 8, 4.5, -0.3, 0, Math.PI * 2);
  ctx.ellipse(12, -12, 6, 4, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Stalk eyes peeking ominously below the boulder rim
  ctx.fillStyle = '#1c110d';
  ctx.fillRect(-16, 4, 32, 7);
  ctx.fillStyle = telegraph ? '#ffaa33' : '#ff5e4d';
  ctx.beginPath();
  ctx.arc(-8, 7.5, 3, 0, Math.PI * 2);
  ctx.arc(8, 7.5, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawArcher(ctx: CanvasRenderingContext2D, e: Enemy): void {
  const bob = Math.sin(e.animTime * 5) * 2.5;
  const telegraph = e.state === 'TELEGRAPH';

  ctx.save();
  ctx.translate(0, bob - 4);

  // Layered tattered ranger cloak
  const cloakGrad = ctx.createLinearGradient(0, -18, 0, 26);
  cloakGrad.addColorStop(0, '#5a4673');
  cloakGrad.addColorStop(0.6, '#362947');
  cloakGrad.addColorStop(1, '#1d1529');
  ctx.fillStyle = cloakGrad;
  ctx.strokeStyle = '#140e1c';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-14, -4);
  ctx.lineTo(-19, 24);
  ctx.lineTo(-7, 20);
  ctx.lineTo(0, 25);
  ctx.lineTo(8, 20);
  ctx.lineTo(19, 24);
  ctx.lineTo(14, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Leather quiver strapped across back
  ctx.fillStyle = '#6e4526';
  ctx.strokeStyle = '#29170a';
  ctx.lineWidth = 1.6;
  ctx.save();
  ctx.translate(-12, -8);
  ctx.rotate(-0.45);
  ctx.fillRect(-4, -12, 8, 20);
  ctx.strokeRect(-4, -12, 8, 20);
  ctx.restore();

  // Deep hood silhouette
  ctx.fillStyle = '#3b2b52';
  ctx.beginPath();
  ctx.arc(0, -13, 15, Math.PI * 0.9, Math.PI * 0.1);
  ctx.lineTo(15, 0);
  ctx.lineTo(-15, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sculpted weathered skull inside hood
  const boneGrad = ctx.createRadialGradient(-2, -14, 2, 0, -10, 12);
  boneGrad.addColorStop(0, '#fff7e6');
  boneGrad.addColorStop(1, '#b8ab96');
  ctx.fillStyle = boneGrad;
  ctx.beginPath();
  ctx.ellipse(0, -10, 10, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-6, -2, 12, 5);

  // Dark hollow sockets with eerie glowing pinpoint eyes
  ctx.fillStyle = '#120d17';
  ctx.beginPath();
  ctx.ellipse(-4, -10, 3, 3.6, 0, 0, Math.PI * 2);
  ctx.ellipse(4, -10, 3, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = telegraph ? '#ff5947' : '#ffaa66';
  ctx.beginPath();
  ctx.arc(-4, -10, 1.5, 0, Math.PI * 2);
  ctx.arc(4, -10, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Aimed curved recurve bow
  ctx.save();
  ctx.rotate(e.attackAngle);
  ctx.strokeStyle = '#9c6334';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(2, 0, 19, -0.95, 0.95);
  ctx.stroke();
  ctx.strokeStyle = '#e8dcc4';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(13, -15);
  ctx.lineTo(telegraph ? 4 : 11, 0);
  ctx.lineTo(13, 15);
  ctx.stroke();
  if (telegraph) {
    ctx.fillStyle = '#fff5d6';
    ctx.fillRect(4, -1.5, 22, 3);
  }
  ctx.restore();

  ctx.restore();
}

function drawShaman(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
  const bob = Math.sin(time * 3.5 + e.id) * 3.5;
  const telegraph = e.state === 'TELEGRAPH';

  ctx.save();
  ctx.translate(0, bob - 4);

  // Flowing plum robe with golden embroidery
  const robeGrad = ctx.createLinearGradient(0, -10, 0, 26);
  robeGrad.addColorStop(0, '#803865');
  robeGrad.addColorStop(1, '#36162c');
  ctx.fillStyle = robeGrad;
  ctx.strokeStyle = '#1f0c18';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-14, -4);
  ctx.lineTo(-20, 24);
  ctx.quadraticCurveTo(0, 28, 20, 24);
  ctx.lineTo(14, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-15, 19);
  ctx.quadraticCurveTo(0, 22, 15, 19);
  ctx.stroke();

  // Carved glowing wooden mask
  ctx.fillStyle = '#d4e8b5';
  ctx.strokeStyle = '#2d3b1e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -10, 11, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = telegraph ? '#ff8b42' : '#5ef275';
  ctx.beginPath();
  ctx.arc(-4.5, -10, 2.8, 0, Math.PI * 2);
  ctx.arc(4.5, -10, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Wide spotted mushroom-cap hood
  const capGrad = ctx.createRadialGradient(-6, -24, 3, 0, -20, 26);
  capGrad.addColorStop(0, '#d96ba2');
  capGrad.addColorStop(0.65, '#8f3161');
  capGrad.addColorStop(1, '#4a1732');
  ctx.fillStyle = capGrad;
  ctx.strokeStyle = '#260b19';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, -18, 24, 13, 0, Math.PI, Math.PI * 2);
  ctx.quadraticCurveTo(0, -12, -24, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f7e9d2';
  ctx.beginPath();
  ctx.ellipse(-10, -23, 4.5, 2.8, -0.3, 0, Math.PI * 2);
  ctx.ellipse(8, -25, 4, 2.5, 0.2, 0, Math.PI * 2);
  ctx.ellipse(0, -19, 3, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gnarled staff with levitating glowing spore crystal
  ctx.strokeStyle = '#6b4322';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(20, 22);
  ctx.lineTo(18, -22);
  ctx.stroke();
  const orbGlow = ctx.createRadialGradient(18, -26, 2, 18, -26, telegraph ? 18 : 13);
  orbGlow.addColorStop(0, '#ffffff');
  orbGlow.addColorStop(0.35, telegraph ? '#ff8b42' : '#8ef772');
  orbGlow.addColorStop(1, 'rgba(142,247,114,0)');
  ctx.fillStyle = orbGlow;
  ctx.beginPath();
  ctx.arc(18, -26, telegraph ? 18 : 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawFrostWarden(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
  const bob = Math.sin(time * 2.5) * 5;
  const telegraph = e.state === 'TELEGRAPH';

  ctx.save();
  ctx.translate(0, bob - 14);

  // Flowing tattered glacial cloak
  const capeGrad = ctx.createLinearGradient(0, -30, 0, 58);
  capeGrad.addColorStop(0, '#2a5a85');
  capeGrad.addColorStop(1, '#102438');
  ctx.fillStyle = capeGrad;
  ctx.strokeStyle = '#0a1826';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-34, -22);
  ctx.lineTo(-46, 56);
  ctx.lineTo(-18, 46);
  ctx.lineTo(0, 60);
  ctx.lineTo(22, 46);
  ctx.lineTo(44, 56);
  ctx.lineTo(34, -22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Faceted glacial plate chest & pauldrons
  const armorGrad = ctx.createLinearGradient(-32, -32, 32, 26);
  armorGrad.addColorStop(0, '#d9f8ff');
  armorGrad.addColorStop(0.45, '#72c5e8');
  armorGrad.addColorStop(1, '#2a5d82');
  ctx.fillStyle = armorGrad;
  ctx.strokeStyle = '#143045';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-34, -20);
  ctx.lineTo(-22, 24);
  ctx.lineTo(0, 32);
  ctx.lineTo(22, 24);
  ctx.lineTo(34, -20);
  ctx.lineTo(14, -30);
  ctx.lineTo(-14, -30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing ice heart core
  const coreGlow = ctx.createRadialGradient(0, -4, 3, 0, -4, 18);
  coreGlow.addColorStop(0, '#ffffff');
  coreGlow.addColorStop(0.4, '#8ce8ff');
  coreGlow.addColorStop(1, 'rgba(140,232,255,0)');
  ctx.fillStyle = coreGlow;
  ctx.beginPath();
  ctx.arc(0, -4, 18, 0, Math.PI * 2);
  ctx.fill();

  // Horned frost knight helm
  ctx.fillStyle = armorGrad;
  ctx.beginPath();
  ctx.ellipse(0, -46, 20, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (const dir of [-1, 1]) {
    ctx.fillStyle = '#e0f9ff';
    ctx.beginPath();
    ctx.moveTo(dir * 14, -56);
    ctx.lineTo(dir * 38, -82);
    ctx.lineTo(dir * 22, -46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#0d1b29';
  ctx.fillRect(-14, -50, 28, 11);
  ctx.fillStyle = telegraph ? '#ff5544' : '#7cf0ff';
  ctx.fillRect(-11, -47, 8, 5);
  ctx.fillRect(3, -47, 8, 5);

  // Towering curved glacial scythe
  ctx.save();
  ctx.translate(38, 12);
  ctx.rotate(telegraph ? -0.5 : 0.1 + Math.sin(time * 2) * 0.06);
  ctx.strokeStyle = '#4e6f8a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, 48);
  ctx.lineTo(0, -68);
  ctx.stroke();
  const bladeGrad = ctx.createLinearGradient(0, -70, 56, -34);
  bladeGrad.addColorStop(0, '#f0fcff');
  bladeGrad.addColorStop(0.5, '#7de0ff');
  bladeGrad.addColorStop(1, '#2f7299');
  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(0, -70);
  ctx.quadraticCurveTo(44, -68, 58, -32);
  ctx.quadraticCurveTo(32, -48, 0, -46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawCinderColossus(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
  const bob = Math.sin(time * 2.2) * 4;
  const telegraph = e.state === 'TELEGRAPH';

  ctx.save();
  ctx.translate(0, bob - 14);

  // Fiery magma ambient aura
  const aura = ctx.createRadialGradient(0, 0, 20, 0, 0, 86);
  aura.addColorStop(0, 'rgba(255, 112, 36, 0.35)');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 86, 0, Math.PI * 2);
  ctx.fill();

  // Hulking cracked volcanic torso
  const rockGrad = ctx.createLinearGradient(-44, -40, 44, 48);
  rockGrad.addColorStop(0, '#5c3c34');
  rockGrad.addColorStop(0.5, '#3b2420');
  rockGrad.addColorStop(1, '#1f1210');
  ctx.fillStyle = rockGrad;
  ctx.strokeStyle = '#140a08';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-48, -24);
  ctx.lineTo(-34, 34);
  ctx.lineTo(0, 46);
  ctx.lineTo(34, 34);
  ctx.lineTo(48, -24);
  ctx.lineTo(24, -44);
  ctx.lineTo(-24, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing molten furnace chest core
  const magmaGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 24);
  magmaGrad.addColorStop(0, '#fff6a6');
  magmaGrad.addColorStop(0.45, '#ff8524');
  magmaGrad.addColorStop(1, '#8c220c');
  ctx.fillStyle = magmaGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 18, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  // Obsidian iron grate ribs across chest
  ctx.strokeStyle = '#291714';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-18, -8);
  ctx.lineTo(18, -8);
  ctx.moveTo(-18, 4);
  ctx.lineTo(18, 4);
  ctx.stroke();

  // Crowned basalt head with burning magma eyes
  ctx.fillStyle = rockGrad;
  ctx.beginPath();
  ctx.moveTo(-24, -42);
  ctx.lineTo(-20, -68);
  ctx.lineTo(0, -76);
  ctx.lineTo(20, -68);
  ctx.lineTo(24, -42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = telegraph ? '#ffffff' : '#ffea75';
  ctx.fillRect(-13, -58, 9, 6);
  ctx.fillRect(4, -58, 9, 6);

  // Floating giant molten-veined stone gauntlets
  for (const dir of [-1, 1]) {
    const fistY = telegraph ? -30 : Math.sin(time * 3.8 + dir) * 7 + 8;
    ctx.save();
    ctx.translate(dir * 62, fistY);
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.roundRect(-16, -18, 32, 36, 7);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ff7b24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, -8);
    ctx.lineTo(0, 0);
    ctx.lineTo(10, -4);
    ctx.moveTo(0, 0);
    ctx.lineTo(-4, 12);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

export function drawHighResEnemy(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  time: number,
): void {
  const flash = e.flashTimer > 0;
  const x = e.x;
  const y = e.y;
  const telegraph = e.state === 'TELEGRAPH';

  ctx.save();
  ctx.translate(x, y);
  ctx.imageSmoothingEnabled = true;

  // Soft realistic contact shadow
  drawRoundedShadow(ctx, e.isBoss ? 50 : 22);

  // Telegraph attack ring
  if (telegraph && !e.isBoss) {
    ctx.strokeStyle = 'rgba(255, 92, 66, 0.88)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, e.radius * 0.58, e.radius + 9, e.radius * 0.52 + 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Archer laser aim telegraph
  if (e.kind === 'ARCHER' && telegraph) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 110, 90, 0.72)';
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(e.attackAngle) * 260, Math.sin(e.attackAngle) * 260);
    ctx.stroke();
    ctx.restore();
  }

  // Crisp silhouette hit-flash or full painted rendering
  if (flash) {
    ctx.filter = 'brightness(3.2) saturate(0.2)';
  }

  switch (e.kind) {
    case 'SLIME_GREEN':
      drawSlime(ctx, e, time, {
        core: '#d8f57a',
        mid: '#4d9632',
        edge: '#24471a',
        rim: '#12240c',
        eye: '#d6ff66',
        eyeSclera: '#eef2c9',
        bubble: 'rgba(218, 245, 130, 0.42)',
        vein: 'rgba(26, 56, 16, 0.42)',
        pustule: '#d9d457',
        sludge: 'rgba(18, 30, 12, 0.72)',
        bone: '#dfd6be',
        internalGlow: 'rgba(110, 198, 62, 0.28)',
      });
      break;
    case 'SLIME_FROST':
      drawSlime(ctx, e, time, {
        core: '#d9f2f7',
        mid: '#3b80a6',
        edge: '#1c374d',
        rim: '#0d1b26',
        eye: '#a6f4ff',
        eyeSclera: '#e1ecef',
        bubble: 'rgba(205, 240, 248, 0.46)',
        vein: 'rgba(18, 42, 64, 0.46)',
        pustule: '#9bd8e6',
        sludge: 'rgba(16, 26, 38, 0.74)',
        bone: '#d8dfe3',
        internalGlow: 'rgba(90, 196, 232, 0.30)',
      });
      break;
    case 'SLIME_MAGMA':
      drawSlime(ctx, e, time, {
        core: '#ffe96e',
        mid: '#c9451c',
        edge: '#4d140c',
        rim: '#240804',
        eye: '#ffdf4d',
        eyeSclera: '#f7d8b5',
        bubble: 'rgba(255, 214, 92, 0.46)',
        vein: 'rgba(42, 12, 8, 0.52)',
        pustule: '#ff9a2e',
        sludge: 'rgba(30, 8, 6, 0.80)',
        bone: '#b8a89a',
        internalGlow: 'rgba(255, 108, 32, 0.38)',
      });
      break;
    case 'BOSS_SLIME_KING':
      drawSlime(ctx, e, time, {
        core: '#d6f768',
        mid: '#3e8c28',
        edge: '#193b12',
        rim: '#0b1f08',
        eye: '#ffe852',
        eyeSclera: '#f0f0c2',
        bubble: 'rgba(210, 245, 110, 0.38)',
        vein: 'rgba(20, 48, 12, 0.48)',
        pustule: '#e0d646',
        sludge: 'rgba(14, 24, 10, 0.78)',
        bone: '#e6dcc2',
        internalGlow: 'rgba(116, 212, 66, 0.36)',
        isKing: true,
      });
      break;
    case 'BAT':
      drawBat(ctx, e);
      break;
    case 'ROCK_CRAB':
      drawRockCrab(ctx, e);
      break;
    case 'ARCHER':
      drawArcher(ctx, e);
      break;
    case 'SHAMAN':
      drawShaman(ctx, e, time);
      break;
    case 'BOSS_FROST_WARDEN':
      drawFrostWarden(ctx, e, time);
      break;
    case 'BOSS_CINDER_COLOSSUS':
      drawCinderColossus(ctx, e, time);
      break;
  }

  ctx.filter = 'none';
  ctx.restore();

  // Enemy health bar
  if (!e.isBoss && e.hp < e.maxHp) {
    const bw = 42;
    const bh = 6;
    const bx = Math.round(x - bw / 2);
    const by = Math.round(y - e.radius - 22);
    ctx.fillStyle = 'rgba(18, 10, 6, 0.88)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = '#e04c3e';
    ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), bh);
  }
}
