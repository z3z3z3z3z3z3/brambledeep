const ARMOR_PALETTES = [
  // 0: Farm Tunic (Cozy teal-blue linen + leather vest)
  { main: '#3d78a6', hi: '#73b0de', lo: '#224766', trim: '#8c572e', accent: '#f0c45d' },
  // 1: Leather Vest (Warm ranger hide + bronze studs)
  { main: '#8a5834', hi: '#c28656', lo: '#4d2d17', trim: '#382212', accent: '#e6b25c' },
  // 2: Iron Mail (Brushed steel pauldrons + slate surcoat)
  { main: '#7a8a99', hi: '#dce6f0', lo: '#414c57', trim: '#4f3a2a', accent: '#f2c96b' },
  // 3: Glacial Plate (Faceted frost armor)
  { main: '#4ba3c7', hi: '#d4f7ff', lo: '#235975', trim: '#203c52', accent: '#a8f0ff' },
  // 4: Basalt Aegis (Volcanic ember armor)
  { main: '#4a2b25', hi: '#9e533e', lo: '#24120f', trim: '#ff7b29', accent: '#ffe066' },
];

const SWORD_PALETTES = [
  { blade: '#b09b84', hi: '#e3d3c0', edge: '#695848', guard: '#73543a' },
  { blade: '#db7e40', hi: '#ffd1a3', edge: '#8a4419', guard: '#a66b38' },
  { blade: '#c2d1de', hi: '#f7fbff', edge: '#607282', guard: '#d4a24e' },
  { blade: '#5cd0f5', hi: '#e6fbff', edge: '#246d91', guard: '#8ec7de' },
  { blade: '#ff7236', hi: '#fff0a6', edge: '#8a2310', guard: '#522921' },
  { blade: '#f5ce5b', hi: '#fffce0', edge: '#9e6214', guard: '#a66ef2' },
];

export function drawHighResPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: number, // 0 down, 1 left, 2 right, 3 up
  walkPhase: number,
  moving: boolean,
  attackTimer: number,
  invulnTimer: number,
  armorTier: number,
  flash: boolean,
  alpha = 1,
  swordTier = 0,
): void {
  if (invulnTimer > 0 && Math.floor(invulnTimer * 18) % 2 === 0 && !flash) {
    alpha *= 0.55;
  }

  const pal = ARMOR_PALETTES[Math.min(armorTier, ARMOR_PALETTES.length - 1)];
  const swPal = SWORD_PALETTES[Math.min(swordTier, SWORD_PALETTES.length - 1)];

  const stride = moving ? Math.sin(walkPhase * 10) : 0;
  const bob = moving ? Math.abs(Math.sin(walkPhase * 10)) * -3.5 : Math.sin(walkPhase * 2.4) * -1.2;
  const facingLeft = dir === 1;
  const facingUp = dir === 3;
  const facingSide = dir === 1 || dir === 2;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.imageSmoothingEnabled = true;

  // Soft realistic ground contact shadow
  const shadowGrad = ctx.createRadialGradient(0, 17, 3, 0, 17, 22);
  shadowGrad.addColorStop(0, 'rgba(14, 9, 5, 0.44)');
  shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(0, 17, 22, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (flash) {
    ctx.filter = 'brightness(3.2) saturate(0.18)';
  }

  // Flowing scarf tail billowing behind character
  ctx.save();
  const scarfWave = Math.sin(walkPhase * 8 + (moving ? 0 : performance.now() * 0.004)) * (moving ? 6 : 3);
  const scarfDir = facingLeft ? 1 : -1;
  const scarfGrad = ctx.createLinearGradient(0, -10, scarfDir * 24, 10);
  scarfGrad.addColorStop(0, '#c43e33');
  scarfGrad.addColorStop(1, '#751f18');
  ctx.fillStyle = scarfGrad;
  ctx.strokeStyle = '#38110e';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(facingSide ? scarfDir * 4 : -4, -9 + bob);
  ctx.quadraticCurveTo(
    scarfDir * (14 + (moving ? 6 : 2)),
    -2 + bob + scarfWave * 0.6,
    scarfDir * (20 + (moving ? 8 : 2)),
    9 + bob + scarfWave,
  );
  ctx.lineTo(scarfDir * (12 + (moving ? 5 : 1)), 12 + bob + scarfWave * 0.8);
  ctx.quadraticCurveTo(scarfDir * 8, 1 + bob, facingSide ? scarfDir * 1 : 4, -8 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Horizontal mirror when facing left
  ctx.save();
  if (facingLeft) ctx.scale(-1, 1);

  ctx.translate(0, bob);

  // Backpack & bedroll (behind body when facing down/side, prominent when facing up)
  const drawBackpack = () => {
    const bx = facingUp ? -12 : -14;
    const by = -9;
    const bw = facingUp ? 24 : 11;
    const bh = 21;
    const bpGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    bpGrad.addColorStop(0, '#9c6334');
    bpGrad.addColorStop(1, '#543218');
    ctx.fillStyle = bpGrad;
    ctx.strokeStyle = '#29170a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 5);
    ctx.fill();
    ctx.stroke();
    // Bedroll cylinder strapped on top
    ctx.fillStyle = '#c4a878';
    ctx.beginPath();
    ctx.roundRect(bx - 1, by - 4, bw + 2, 7, 3.5);
    ctx.fill();
    ctx.stroke();
    // Straps & brass buckle
    ctx.fillStyle = '#402410';
    ctx.fillRect(bx + 3, by - 3, 2.5, bh + 3);
    if (facingUp) {
      ctx.fillRect(bx + bw - 5.5, by - 3, 2.5, bh + 3);
      ctx.fillStyle = '#f2c96b';
      ctx.fillRect(bx + bw / 2 - 3, by + 11, 6, 4);
    }
  };

  if (!facingUp) drawBackpack();

  // Legs & shaded leather boots
  const leftLegY = stride * 4.5;
  const rightLegY = -stride * 4.5;
  const legSpread = facingSide ? 3 : 5.5;

  for (const [lx, ly] of [
    [-legSpread, leftLegY],
    [legSpread, rightLegY],
  ]) {
    // Trouser leg
    const pantGrad = ctx.createLinearGradient(lx - 4, 4, lx + 4, 16);
    pantGrad.addColorStop(0, '#445973');
    pantGrad.addColorStop(1, '#263445');
    ctx.fillStyle = pantGrad;
    ctx.strokeStyle = '#18212b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(lx - 4.2, 5, 8.4, 10 + ly * 0.35, 3);
    ctx.fill();
    ctx.stroke();

    // Sculpted leather boot with highlight
    const bootGrad = ctx.createLinearGradient(lx - 5, 11 + ly * 0.35, lx + 5, 19 + ly * 0.35);
    bootGrad.addColorStop(0, '#784c2c');
    bootGrad.addColorStop(0.55, '#4f2f19');
    bootGrad.addColorStop(1, '#2b180b');
    ctx.fillStyle = bootGrad;
    ctx.beginPath();
    ctx.roundRect(lx - 4.8, 12 + ly * 0.38, 10, 7, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,228,196,0.22)';
    ctx.fillRect(lx - 2.5, 13.5 + ly * 0.38, 4, 1.5);
  }

  // Torso tunic / armor cuirass
  const torsoGrad = ctx.createLinearGradient(-12, -12, 12, 10);
  torsoGrad.addColorStop(0, pal.hi);
  torsoGrad.addColorStop(0.45, pal.main);
  torsoGrad.addColorStop(1, pal.lo);
  ctx.fillStyle = torsoGrad;
  ctx.strokeStyle = '#24140d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, -10);
  ctx.quadraticCurveTo(0, -13, 10, -10);
  ctx.lineTo(12, 7);
  ctx.quadraticCurveTo(0, 10, -12, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Shoulder pauldrons for higher armor tiers
  if (armorTier >= 2) {
    for (const side of [-1, 1]) {
      ctx.fillStyle = pal.hi;
      ctx.beginPath();
      ctx.ellipse(side * 10.5, -7, 5.5, 4.5, side * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Leather belt, pouch & glowing brass buckle
  ctx.fillStyle = pal.trim;
  ctx.fillRect(-11.5, 2, 23, 4.2);
  ctx.strokeRect(-11.5, 2, 23, 4.2);
  if (!facingUp) {
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-3.2, 1.5, 6.4, 5.2);
    ctx.strokeRect(-3.2, 1.5, 6.4, 5.2);
  }

  // Cozy crimson scarf wrap around collar
  ctx.fillStyle = '#b8392e';
  ctx.strokeStyle = '#38110e';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, -10.5, 11.5, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Arms swinging naturally with walk cycle
  const skinGrad = ctx.createRadialGradient(-2, -2, 1, 0, 0, 6);
  skinGrad.addColorStop(0, '#fae0c3');
  skinGrad.addColorStop(1, '#d1986e');

  const drawArm = (ax: number, swingY: number) => {
    ctx.save();
    ctx.translate(ax, -5 + swingY);
    ctx.fillStyle = pal.main;
    ctx.strokeStyle = '#24140d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-3.6, -2, 7.2, 8.5, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = skinGrad;
    ctx.beginPath();
    ctx.arc(0, 8, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  drawArm(facingSide ? -4 : -12.5, -stride * 2.5);
  drawArm(facingSide ? 6 : 12.5, stride * 2.5 - (attackTimer > 0 ? 4 : 0));

  // If facing up, draw backpack after torso
  if (facingUp) drawBackpack();

  // Sculpted head with soft skin shading
  const headY = -22;
  const headGrad = ctx.createRadialGradient(-3, headY - 4, 2, 0, headY, 13);
  headGrad.addColorStop(0, '#fce4c8');
  headGrad.addColorStop(0.68, '#f0be93');
  headGrad.addColorStop(1, '#c98e62');
  ctx.fillStyle = headGrad;
  ctx.strokeStyle = '#331d12';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.ellipse(0, headY, 11.5, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Soft chestnut hair framing head
  const hairGrad = ctx.createLinearGradient(0, headY - 12, 0, headY + 8);
  hairGrad.addColorStop(0, '#784829');
  hairGrad.addColorStop(1, '#3d2211');
  ctx.fillStyle = hairGrad;
  if (facingUp) {
    ctx.beginPath();
    ctx.ellipse(0, headY, 12, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Side locks framing face
    ctx.beginPath();
    ctx.arc(-8.5, headY - 1, 4.5, 0, Math.PI * 2);
    if (!facingSide) ctx.arc(8.5, headY - 1, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Expressive eyes with warm catchlights & rosy cheeks
    const exOff = facingSide ? 3.5 : 0;
    const eyes = facingSide ? [exOff + 2] : [-4.2, 4.2];
    for (const ex of eyes) {
      // Soft cheek blush
      ctx.fillStyle = 'rgba(232, 122, 110, 0.42)';
      ctx.beginPath();
      ctx.ellipse(ex + (facingSide ? -1 : 0), headY + 3.8, 2.8, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Eye
      ctx.fillStyle = '#241610';
      ctx.beginPath();
      ctx.ellipse(ex, headY + 0.6, 2.1, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 0.6, headY - 0.5, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle smile
    ctx.strokeStyle = '#8a5237';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(facingSide ? 4.5 : 0, headY + 4.5, 2.4, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }

  // Woven Straw Adventurer Hat with curved brim & shadow
  ctx.save();
  ctx.translate(0, headY - 6);
  // Brim shadow cast softly onto forehead
  ctx.fillStyle = 'rgba(38, 20, 10, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 12, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const brimGrad = ctx.createRadialGradient(-4, -2, 2, 0, 0, 21);
  brimGrad.addColorStop(0, '#fae08a');
  brimGrad.addColorStop(0.65, '#d9a441');
  brimGrad.addColorStop(1, '#9c6821');
  ctx.fillStyle = brimGrad;
  ctx.strokeStyle = '#3b220d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 6.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Domed hat crown
  const crownGrad = ctx.createRadialGradient(-4, -10, 2, 0, -6, 13);
  crownGrad.addColorStop(0, '#fff0a8');
  crownGrad.addColorStop(0.55, '#e0ac48');
  crownGrad.addColorStop(1, '#9c6821');
  ctx.fillStyle = crownGrad;
  ctx.beginPath();
  ctx.arc(0, -1, 11.8, Math.PI, 0);
  ctx.lineTo(11.8, -1);
  ctx.quadraticCurveTo(0, 2.5, -11.8, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Woven crimson ribbon band with brass pin
  ctx.fillStyle = '#a8342a';
  ctx.beginPath();
  ctx.ellipse(0, -1.2, 11.8, 3.2, 0, 0, Math.PI);
  ctx.lineTo(-11.8, -3.5);
  ctx.quadraticCurveTo(0, -0.8, 11.8, -3.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!facingUp) {
    ctx.fillStyle = '#ffe078';
    ctx.beginPath();
    ctx.arc(6.5, -2.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // High-resolution held Sword (resting at side, swinging crisply on attack)
  ctx.save();
  const isSwinging = attackTimer > 0;
  ctx.translate(13, isSwinging ? -4 : 0);
  ctx.rotate(isSwinging ? 1.55 - (attackTimer / 0.2) * 2.2 : -0.42 + Math.sin(walkPhase * 4) * 0.04);

  // Subtle magical glow for high-tier blades
  if (swordTier >= 3) {
    const bladeGlow = ctx.createRadialGradient(0, -18, 2, 0, -18, 18);
    bladeGlow.addColorStop(0, swordTier === 3 ? 'rgba(130,235,255,0.45)' : swordTier === 4 ? 'rgba(255,140,60,0.45)' : 'rgba(255,235,120,0.55)');
    bladeGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bladeGlow;
    ctx.beginPath();
    ctx.arc(0, -18, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hilt & pommel
  ctx.fillStyle = '#5e3518';
  ctx.strokeStyle = '#24140a';
  ctx.lineWidth = 1.4;
  ctx.fillRect(-2, 0, 4, 8);
  ctx.strokeRect(-2, 0, 4, 8);
  ctx.fillStyle = '#f2c96b';
  ctx.beginPath();
  ctx.arc(0, 9.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sculpted crossguard
  ctx.fillStyle = swPal.guard;
  ctx.beginPath();
  ctx.roundRect(-7, -2.5, 14, 4, 2);
  ctx.fill();
  ctx.stroke();

  // Tapered metallic blade with center fuller highlight
  const bGrad = ctx.createLinearGradient(-4, -28, 4, -2);
  bGrad.addColorStop(0, swPal.hi);
  bGrad.addColorStop(0.5, swPal.blade);
  bGrad.addColorStop(1, swPal.edge);
  ctx.fillStyle = bGrad;
  ctx.beginPath();
  ctx.moveTo(-3.6, -2.5);
  ctx.lineTo(-2.6, -24);
  ctx.lineTo(0, -32);
  ctx.lineTo(2.6, -24);
  ctx.lineTo(3.6, -2.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.moveTo(-1, -4);
  ctx.lineTo(0, -29);
  ctx.lineTo(1, -24);
  ctx.lineTo(0.2, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();
  ctx.filter = 'none';
  ctx.restore();
}
