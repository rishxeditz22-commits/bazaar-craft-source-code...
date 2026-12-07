import * as THREE from 'three';
import type { CustomizationItemDef, ProductDef } from '../game/types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

// Deterministic pseudo-random helper for crisp repeatable procedural textures
function hash2d(x: number, y: number, seed = 17): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function configureColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function configureDataTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function createFloorTexture(
  def: CustomizationItemDef,
  anisotropy: number,
  repeatX = 6,
  repeatY = 6,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const RES = 1024;
  const S = 512;
  const [canvas, ctx] = makeCanvas(RES, RES);
  const [bump, bCtx] = makeCanvas(RES, RES);
  const [rough, rCtx] = makeCanvas(RES, RES);
  ctx.scale(2, 2);
  bCtx.scale(2, 2);
  rCtx.scale(2, 2);

  ctx.fillStyle = def.colorHex;
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#9a9a9a';
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = def.pattern === 'wood' ? '#8c8c8c' : '#585858';
  rCtx.fillRect(0, 0, S, S);

  if (def.pattern === 'wood') {
    const plankH = 64;
    const rows = S / plankH;
    for (let r = 0; r < rows; r++) {
      const y = r * plankH;
      const offset = (r % 2) * 180 + Math.floor(hash2d(r, 3) * 90);
      const splits = [0, (offset % 256) + 128, S];
      for (let p = 0; p < splits.length - 1; p++) {
        const px = splits[p];
        const pw = splits[p + 1] - px;
        const shade = (hash2d(r, p, 9) - 0.5) * 0.22;
        ctx.fillStyle = def.colorHex;
        ctx.fillRect(px, y, pw, plankH);
        ctx.fillStyle = shade > 0 ? `rgba(255,240,215,${shade})` : `rgba(35,18,5,${-shade})`;
        ctx.fillRect(px, y, pw, plankH);

        for (let g = 0; g < 18; g++) {
          const gy = y + 3 + g * 3.4;
          ctx.strokeStyle = g % 3 === 0 ? 'rgba(55,30,12,0.16)' : 'rgba(255,232,200,0.08)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(px, gy);
          ctx.bezierCurveTo(
            px + pw * 0.33,
            gy + (hash2d(r, g, 11) - 0.5) * 5,
            px + pw * 0.66,
            gy + (hash2d(r, g, 19) - 0.5) * 5,
            px + pw,
            gy,
          );
          ctx.stroke();

          bCtx.strokeStyle = g % 2 === 0 ? '#a8a8a8' : '#858585';
          bCtx.lineWidth = 1;
          bCtx.beginPath();
          bCtx.moveTo(px, gy);
          bCtx.lineTo(px + pw, gy);
          bCtx.stroke();

          rCtx.strokeStyle = g % 2 === 0 ? '#787878' : '#9c9c9c';
          rCtx.lineWidth = 1;
          rCtx.beginPath();
          rCtx.moveTo(px, gy);
          rCtx.lineTo(px + pw, gy);
          rCtx.stroke();
        }

        if (hash2d(r, p, 41) > 0.55 && pw > 80) {
          const kx = px + pw * 0.5;
          const ky = y + plankH * 0.5;
          ctx.strokeStyle = 'rgba(50,25,10,0.28)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(kx, ky, 14, 6, 0.05, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = 'rgba(30,18,8,0.45)';
        ctx.fillRect(px, y, 2, plankH);
        bCtx.fillStyle = '#383838';
        bCtx.fillRect(px, y, 2, plankH);
        rCtx.fillStyle = '#dcdcdc';
        rCtx.fillRect(px, y, 2, plankH);
      }

      ctx.fillStyle = 'rgba(30,18,8,0.45)';
      ctx.fillRect(0, y, S, 3);
      ctx.fillStyle = 'rgba(255,245,230,0.14)';
      ctx.fillRect(0, y + 3, S, 1.5);
      bCtx.fillStyle = '#323232';
      bCtx.fillRect(0, y, S, 3);
      rCtx.fillStyle = '#e0e0e0';
      rCtx.fillRect(0, y, S, 3);
    }
  } else if (def.pattern === 'terrazzo') {
    for (let i = 0; i < 650; i++) {
      const x = hash2d(i, 1, 5) * S;
      const y = hash2d(i, 2, 5) * S;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(60,55,48,0.05)';
      ctx.fillRect(x, y, 6, 6);
    }
    const chips = ['#78716c', '#a8a29e', '#d6d3d1', '#b45309', '#475569', '#57534e', '#cbd5e1'];
    for (let i = 0; i < 520; i++) {
      ctx.fillStyle = chips[i % chips.length];
      const cx = hash2d(i, 3, 21) * S;
      const cy = hash2d(i, 7, 21) * S;
      const r = 2.5 + hash2d(i, 9, 21) * 7.5;
      ctx.beginPath();
      for (let v = 0; v < 5; v++) {
        const ang = (v / 5) * Math.PI * 2 + hash2d(i, v, 31);
        const rad = r * (0.65 + hash2d(i, v, 43) * 0.55);
        const vx = cx + Math.cos(ang) * rad;
        const vy = cy + Math.sin(ang) * rad;
        if (v === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();

      bCtx.fillStyle = '#b4b4b4';
      bCtx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
      rCtx.fillStyle = i % 2 === 0 ? '#404040' : '#707070';
      rCtx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
    }
    ctx.strokeStyle = 'rgba(161,130,68,0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, S - 3, S - 3);
    ctx.strokeRect(S / 2, 0, 1.5, S);
    ctx.strokeRect(0, S / 2, S, 1.5);
    bCtx.strokeStyle = '#505050';
    bCtx.lineWidth = 3;
    bCtx.strokeRect(1.5, 1.5, S - 3, S - 3);
    rCtx.strokeStyle = '#454545';
    rCtx.lineWidth = 3;
    rCtx.strokeRect(1.5, 1.5, S - 3, S - 3);
  } else {
    const tile = S / 4;
    for (let ty = 0; ty < 4; ty++) {
      for (let tx = 0; tx < 4; tx++) {
        const px = tx * tile;
        const py = ty * tile;
        const tint = (hash2d(tx, ty, 7) - 0.5) * 0.11;
        ctx.fillStyle = def.colorHex;
        ctx.fillRect(px, py, tile, tile);
        ctx.fillStyle = tint > 0 ? `rgba(255,255,255,${tint})` : `rgba(0,0,0,${-tint})`;
        ctx.fillRect(px, py, tile, tile);

        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 3, py + 3, tile - 6, tile - 6);

        ctx.strokeStyle = def.secondaryHex ?? '#9a9186';
        ctx.lineWidth = 4;
        ctx.strokeRect(px, py, tile, tile);

        bCtx.fillStyle = '#a4a4a4';
        bCtx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
        bCtx.strokeStyle = '#282828';
        bCtx.lineWidth = 5;
        bCtx.strokeRect(px, py, tile, tile);

        // Satin vitrified ceramic tile face vs matte grout roughness (prevents harsh sun mirror glare)
        rCtx.fillStyle = tint > 0 ? '#a2a2a2' : '#b2b2b2';
        rCtx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
        rCtx.strokeStyle = '#ececec';
        rCtx.lineWidth = 6;
        rCtx.strokeRect(px, py, tile, tile);
      }
    }
    // Subtle porcelain marble veining across vitrified tiles
    for (let v = 0; v < 26; v++) {
      const vx = hash2d(v, 3, 71) * S;
      const vy = hash2d(v, 5, 71) * S;
      ctx.strokeStyle = v % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(100,116,139,0.06)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      ctx.quadraticCurveTo(vx + 22, vy + (v % 2 === 0 ? 12 : -14), vx + 46, vy + 6);
      ctx.stroke();
    }
    for (let i = 0; i < 900; i++) {
      const sx = hash2d(i, 1, 91) * S;
      const sy = hash2d(i, 2, 91) * S;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(60,55,48,0.045)';
      ctx.fillRect(sx, sy, 2.5, 2.5);
    }
  }

  return {
    map: configureColorTexture(canvas, anisotropy, repeatX, repeatY),
    bumpMap: configureDataTexture(bump, repeatX, repeatY),
    roughnessMap: configureDataTexture(rough, repeatX, repeatY),
  };
}

export function createWallTexture(
  def: CustomizationItemDef,
  anisotropy: number,
  repeatX = 3,
  repeatY = 1,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const RES = 1024;
  const S = 512;
  const [canvas, ctx] = makeCanvas(RES, RES);
  const [bump, bCtx] = makeCanvas(RES, RES);
  ctx.scale(2, 2);
  bCtx.scale(2, 2);

  ctx.fillStyle = def.colorHex;
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, S, S);

  if (def.pattern === 'stripe') {
    ctx.fillStyle = def.secondaryHex ?? '#cbbba0';
    for (let x = 0; x < S; x += 48) {
      ctx.fillRect(x, 0, 16, S);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + 16, 0, 2, S);
      ctx.fillStyle = def.secondaryHex ?? '#cbbba0';

      bCtx.fillStyle = '#9a9a9a';
      bCtx.fillRect(x, 0, 16, S);
    }
    // Fine linen weave
    for (let y = 0; y < S; y += 4) {
      ctx.fillStyle = 'rgba(0,0,0,0.02)';
      ctx.fillRect(0, y, S, 1);
    }
  } else {
    // Realistic commercial plaster troweling & micro-grain
    for (let i = 0; i < 2400; i++) {
      const x = hash2d(i, 1, 13) * S;
      const y = hash2d(i, 2, 13) * S;
      const sz = 2 + (i % 5);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(20,20,20,0.03)';
      ctx.fillRect(x, y, sz, sz);
      bCtx.fillStyle = i % 2 === 0 ? '#9c9c9c' : '#747474';
      bCtx.fillRect(x, y, sz, sz);
    }
  }

  // Architectural protective lower wainscot band & crisp dado molding rail (bottom 24% of wall)
  const dadoY = Math.floor(S * 0.74);
  ctx.fillStyle = 'rgba(24,28,36,0.11)';
  ctx.fillRect(0, dadoY, S, S - dadoY);
  // Wainscot vertical paneling grooves
  for (let x = 0; x < S; x += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, dadoY + 14, 2, S - dadoY - 14);
    bCtx.fillStyle = '#505050';
    bCtx.fillRect(x, dadoY + 14, 2, S - dadoY - 14);
  }
  // Dado rail highlight & shadow
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, dadoY - 6, S, 6);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(0, dadoY, S, 5);
  bCtx.fillStyle = '#cfcfcf';
  bCtx.fillRect(0, dadoY - 6, S, 8);
  bCtx.fillStyle = '#3c3c3c';
  bCtx.fillRect(0, dadoY + 2, S, 4);

  return {
    map: configureColorTexture(canvas, anisotropy, repeatX, repeatY),
    bumpMap: configureDataTexture(bump, repeatX, repeatY),
  };
}

export function createGrassTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const RES = 1024;
  const S = 512;
  const [canvas, ctx] = makeCanvas(RES, RES);
  const [bump, bCtx] = makeCanvas(RES, RES);
  ctx.scale(2, 2);
  bCtx.scale(2, 2);

  ctx.fillStyle = '#4f763d';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#757575';
  bCtx.fillRect(0, 0, S, S);

  // Subtle organic soil & clover patches
  for (let i = 0; i < 600; i++) {
    const x = hash2d(i, 1, 7) * S;
    const y = hash2d(i, 2, 7) * S;
    const r = 5 + hash2d(i, 3, 7) * 16;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(65,105,45,0.22)' : i % 3 === 1 ? 'rgba(110,148,72,0.18)' : 'rgba(72,58,34,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dense fine 1024x1024 grass blades
  const tones = ['#5a8744', '#6d9b50', '#3f622f', '#79a858', '#487035'];
  for (let i = 0; i < 8200; i++) {
    const x = hash2d(i, 1, 29) * S;
    const y = hash2d(i, 2, 29) * S;
    const len = 3 + hash2d(i, 3, 29) * 7.5;
    const lean = (hash2d(i, 4, 29) - 0.5) * 3.5;
    ctx.strokeStyle = tones[i % tones.length];
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lean, y - len);
    ctx.stroke();

    bCtx.strokeStyle = i % 2 === 0 ? '#b2b2b2' : '#5e5e5e';
    bCtx.lineWidth = 0.9;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + lean, y - len);
    bCtx.stroke();
  }

  return {
    map: configureColorTexture(canvas, anisotropy, 28, 28),
    bumpMap: configureDataTexture(bump, 28, 28),
  };
}

export function createSidewalkTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const RES = 1024;
  const S = 512;
  const [canvas, ctx] = makeCanvas(RES, RES);
  const [bump, bCtx] = makeCanvas(RES, RES);
  const [rough, rCtx] = makeCanvas(RES, RES);
  ctx.scale(2, 2);
  bCtx.scale(2, 2);
  rCtx.scale(2, 2);

  ctx.fillStyle = '#9d9991';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#d0d0d0';
  rCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < 6400; i++) {
    const x = hash2d(i, 1, 51) * S;
    const y = hash2d(i, 2, 51) * S;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(235,232,224,0.12)' : i % 3 === 1 ? 'rgba(55,53,48,0.16)' : 'rgba(110,106,98,0.14)';
    ctx.fillRect(x, y, 1.2, 1.2);
    bCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#707070';
    bCtx.fillRect(x, y, 1.2, 1.2);
    rCtx.fillStyle = i % 2 === 0 ? '#bcbcbc' : '#dedede';
    rCtx.fillRect(x, y, 1.2, 1.2);
  }

  const slab = S / 2;
  for (let sy = 0; sy < 2; sy++) {
    for (let sx = 0; sx < 2; sx++) {
      const px = sx * slab;
      const py = sy * slab;
      const tone = (hash2d(sx, sy, 67) - 0.5) * 0.1;
      ctx.fillStyle = tone > 0 ? `rgba(255,252,245,${tone})` : `rgba(20,18,15,${-tone})`;
      ctx.fillRect(px, py, slab, slab);

      ctx.strokeStyle = 'rgba(52,50,45,0.68)';
      ctx.lineWidth = 4;
      ctx.strokeRect(px, py, slab, slab);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 3, py + 3, slab - 6, slab - 6);

      bCtx.strokeStyle = '#323232';
      bCtx.lineWidth = 5;
      bCtx.strokeRect(px, py, slab, slab);
      rCtx.strokeStyle = '#efefef';
      rCtx.lineWidth = 5;
      rCtx.strokeRect(px, py, slab, slab);
    }
  }

  return {
    map: configureColorTexture(canvas, anisotropy, 12, 2.5),
    bumpMap: configureDataTexture(bump, 12, 2.5),
    roughnessMap: configureDataTexture(rough, 12, 2.5),
  };
}

export function createFacadeTexture(
  baseColorHex: string,
  style: 'stucco' | 'brick' | 'cladding',
  anisotropy: number,
  repeatX = 3,
  repeatY = 1.5,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const RES = 1024;
  const S = 512;
  const [canvas, ctx] = makeCanvas(RES, RES);
  const [bump, bCtx] = makeCanvas(RES, RES);
  const [rough, rCtx] = makeCanvas(RES, RES);
  ctx.scale(2, 2);
  bCtx.scale(2, 2);
  rCtx.scale(2, 2);

  ctx.fillStyle = baseColorHex;
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#8e8e8e';
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = style === 'cladding' ? '#707070' : '#c4c4c4';
  rCtx.fillRect(0, 0, S, S);

  if (style === 'brick') {
    const brickH = 32;
    const brickW = 64;
    const rows = S / brickH;
    ctx.fillStyle = '#cdc5b8';
    ctx.fillRect(0, 0, S, S);
    bCtx.fillStyle = '#383838';
    bCtx.fillRect(0, 0, S, S);
    rCtx.fillStyle = '#e8e8e8';
    rCtx.fillRect(0, 0, S, S);

    for (let r = 0; r < rows; r++) {
      const y = r * brickH;
      const off = (r % 2) * (brickW / 2);
      for (let c = -1; c <= S / brickW; c++) {
        const x = c * brickW + off;
        const delta = (hash2d(r, c, 83) - 0.5) * 0.24;
        ctx.fillStyle = baseColorHex;
        ctx.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);
        ctx.fillStyle = delta > 0 ? `rgba(255,235,210,${delta})` : `rgba(30,10,5,${-delta})`;
        ctx.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);
        bCtx.fillStyle = '#b4b4b4';
        bCtx.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);
        rCtx.fillStyle = '#b8b8b8';
        rCtx.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);
      }
    }
    for (let i = 0; i < 1800; i++) {
      const gx = hash2d(i, 1, 99) * S;
      const gy = hash2d(i, 2, 99) * S;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(gx, gy, 2, 2);
    }
  } else if (style === 'cladding') {
    const pw = 128;
    const ph = 128;
    for (let py = 0; py < S; py += ph) {
      for (let px = 0; px < S; px += pw) {
        const shade = (hash2d(px, py, 14) - 0.5) * 0.08;
        ctx.fillStyle = baseColorHex;
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${shade})` : `rgba(0,0,0,${-shade})`;
        ctx.fillRect(px, py, pw, ph);

        for (let l = 0; l < ph; l += 4) {
          ctx.fillStyle = 'rgba(255,255,255,0.025)';
          ctx.fillRect(px, py + l, pw, 1);
        }

        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 3;
        ctx.strokeRect(px, py, pw, ph);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);

        bCtx.strokeStyle = '#323232';
        bCtx.lineWidth = 4;
        bCtx.strokeRect(px, py, pw, ph);
        rCtx.strokeStyle = '#a8a8a8';
        rCtx.lineWidth = 4;
        rCtx.strokeRect(px, py, pw, ph);
      }
    }
  } else {
    for (let i = 0; i < 3600; i++) {
      const x = hash2d(i, 1, 37) * S;
      const y = hash2d(i, 2, 37) * S;
      const sz = 2 + (i % 4);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(40,32,20,0.05)';
      ctx.fillRect(x, y, sz, sz);
      bCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#6c6c6c';
      bCtx.fillRect(x, y, sz, sz);
      rCtx.fillStyle = i % 2 === 0 ? '#b8b8b8' : '#d6d6d6';
      rCtx.fillRect(x, y, sz, sz);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.1)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, S, S / 2);
    ctx.strokeRect(0, S / 2, S, S / 2);
  }

  return {
    map: configureColorTexture(canvas, anisotropy, repeatX, repeatY),
    bumpMap: configureDataTexture(bump, repeatX, repeatY),
    roughnessMap: configureDataTexture(rough, repeatX, repeatY),
  };
}

export function createBarkTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const S = 256;
  const [canvas, ctx] = makeCanvas(S, S);
  const [bump, bCtx] = makeCanvas(S, S);

  ctx.fillStyle = '#5c4332';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < 240; i++) {
    const x = hash2d(i, 1, 61) * S;
    const y = hash2d(i, 2, 61) * S;
    const h = 24 + hash2d(i, 3, 61) * 56;
    const w = 2 + hash2d(i, 4, 61) * 4;
    ctx.fillStyle = i % 3 === 0 ? '#3e2b1d' : i % 3 === 1 ? '#72553f' : '#4a3525';
    ctx.fillRect(x, y, w, h);
    bCtx.fillStyle = i % 2 === 0 ? '#404040' : '#b8b8b8';
    bCtx.fillRect(x, y, w, h);
  }

  return {
    map: configureColorTexture(canvas, anisotropy, 2, 2),
    bumpMap: configureDataTexture(bump, 2, 2),
  };
}

export function createFoliageTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const S = 256;
  const [canvas, ctx] = makeCanvas(S, S);
  const [bump, bCtx] = makeCanvas(S, S);

  ctx.fillStyle = '#4e7c3e';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);

  const leafColors = ['#3b662d', '#5c9148', '#6da452', '#2f5424', '#7ab55a', '#487938'];
  for (let i = 0; i < 650; i++) {
    const cx = hash2d(i, 1, 77) * S;
    const cy = hash2d(i, 2, 77) * S;
    const rx = 5 + hash2d(i, 3, 77) * 9;
    const ry = 3 + hash2d(i, 4, 77) * 5;
    const ang = hash2d(i, 5, 77) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = leafColors[i % leafColors.length];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    bCtx.fillStyle = i % 2 === 0 ? '#bdbdbd' : '#4a4a4a';
    bCtx.beginPath();
    bCtx.arc(cx, cy, ry, 0, Math.PI * 2);
    bCtx.fill();
  }

  return {
    map: configureColorTexture(canvas, anisotropy, 2, 2),
    bumpMap: configureDataTexture(bump, 2, 2),
  };
}

export function createCeilingTexture(anisotropy: number, repeatX = 6, repeatY = 6): THREE.CanvasTexture {
  const RES = 1024;
  const S = 256;
  const [canvas, ctx] = makeCanvas(RES, RES);
  ctx.scale(4, 4);
  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, S, S);

  // Micro-acoustic ceiling speckles
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(100,116,139,0.12)' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(hash2d(i, 1, 55) * S, hash2d(i, 2, 55) * S, 1, 1);
  }
  // T-bar acoustic grid (2x2 tiles)
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4.5;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);

  return configureColorTexture(canvas, anisotropy, repeatX, repeatY);
}

export function createAsphaltTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const RES = 1024;
  const S = 512;
  const [canvas, ctx] = makeCanvas(RES, RES);
  const [bump, bCtx] = makeCanvas(RES, RES);
  const [rough, rCtx] = makeCanvas(RES, RES);
  ctx.scale(2, 2);
  bCtx.scale(2, 2);
  rCtx.scale(2, 2);
  ctx.fillStyle = '#2b3037';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < 8200; i++) {
    const x = hash2d(i, 1, 101) * S;
    const y = hash2d(i, 2, 101) * S;
    ctx.fillStyle = i % 4 === 0 ? '#3e444e' : i % 4 === 1 ? '#1f2329' : '#31363f';
    ctx.fillRect(x, y, 1.2, 1.2);
    bCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
    bCtx.fillRect(x, y, 1.2, 1.2);
    rCtx.fillStyle = i % 2 === 0 ? '#bababa' : '#e8e8e8';
    rCtx.fillRect(x, y, 1.2, 1.2);
  }

  for (let i = 0; i < 34; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.05)';
    ctx.beginPath();
    ctx.arc(hash2d(i, 3, 12) * S, hash2d(i, 4, 12) * S, 18 + (i % 16), 0, Math.PI * 2);
    ctx.fill();
  }

  // Twin longitudinal tire-wear polish tracks along driving lanes
  [116, 178, 334, 396].forEach((ty) => {
    const trackGrad = ctx.createLinearGradient(0, ty - 20, 0, ty + 20);
    trackGrad.addColorStop(0, 'rgba(18,22,28,0)');
    trackGrad.addColorStop(0.5, 'rgba(18,22,28,0.22)');
    trackGrad.addColorStop(1, 'rgba(18,22,28,0)');
    ctx.fillStyle = trackGrad;
    ctx.fillRect(0, ty - 20, S, 40);

    rCtx.fillStyle = 'rgba(180,180,180,0.35)';
    rCtx.fillRect(0, ty - 12, S, 24);
  });

  return {
    map: configureColorTexture(canvas, anisotropy, 16, 4),
    bumpMap: configureDataTexture(bump, 16, 4),
    roughnessMap: configureDataTexture(rough, 16, 4),
  };
}

export function createCardboardTexture(anisotropy: number): THREE.CanvasTexture {
  const RES = 1024;
  const S = 512;
  const [canvas, ctx] = makeCanvas(RES, RES);
  ctx.scale(2, 2);
  ctx.fillStyle = '#bc8e5c';
  ctx.fillRect(0, 0, S, S);

  // Corrugated kraft paper grain, fiber flecks & subtle crease lines
  for (let y = 0; y < S; y += 5) {
    ctx.fillStyle = y % 10 === 0 ? 'rgba(85,50,18,0.09)' : 'rgba(255,235,205,0.06)';
    ctx.fillRect(0, y, S, 2.5);
  }
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(65,38,12,0.09)' : 'rgba(245,220,185,0.08)';
    ctx.fillRect(hash2d(i, 1, 22) * S, hash2d(i, 2, 22) * S, 3, 2);
  }

  // Edge fold shadows
  ctx.strokeStyle = 'rgba(72,42,14,0.28)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, S - 6, S - 6);

  // Translucent reinforced packing tape stripe with specular edge
  ctx.fillStyle = '#d8ba90';
  ctx.fillRect(0, 226, S, 60);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, 228, S, 4);
  ctx.fillStyle = 'rgba(92,60,26,0.18)';
  ctx.fillRect(0, 282, S, 4);

  // Crisp shipping & SKU barcode label
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(46, 56, 192, 128);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.strokeRect(46, 56, 192, 128);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(62, 72, 152, 14);
  ctx.fillStyle = '#475569';
  ctx.fillRect(62, 94, 112, 8);
  ctx.fillStyle = '#0f172a';
  for (let b = 0; b < 24; b++) {
    ctx.fillRect(62 + b * 6.4, 114, b % 3 === 0 ? 4 : 2, 42);
  }
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('WHOLESALE · SKU-4092', 142, 174);

  // Handling icons (keep dry / arrows up)
  ctx.strokeStyle = '#5c3c1e';
  ctx.lineWidth = 4;
  ctx.strokeRect(310, 74, 134, 86);
  ctx.fillStyle = '#5c3c1e';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('THIS WAY UP', 377, 110);
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('HANDLE CARE', 377, 138);

  return configureColorTexture(canvas, anisotropy, 1, 1);
}

export function createProductTexture(product: ProductDef, anisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S, S);
  const grad = ctx.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, product.primaryColor);
  grad.addColorStop(1, product.primaryColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Subtle vertical cylinder/box specular highlight for believable packaging depth
  const sheen = ctx.createLinearGradient(0, 0, S, 0);
  sheen.addColorStop(0, 'rgba(0,0,0,0.1)');
  sheen.addColorStop(0.28, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.68, 'rgba(0,0,0,0.02)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, S, S);

  // Top & bottom metallic/foil trim + central brand band
  ctx.fillStyle = product.accentColor;
  ctx.fillRect(0, 144, S, 192);
  ctx.fillRect(0, 0, S, 44);
  ctx.fillRect(0, S - 30, S, 30);

  // Fine accent pinstripes
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(0, 144, S, 4);
  ctx.fillRect(0, 332, S, 4);

  // Soft shadow under front brand card
  ctx.fillStyle = 'rgba(15,23,42,0.18)';
  ctx.fillRect(42, 174, S - 76, 138);

  // Crisp framed label badge
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(36, 168, S - 72, 138);
  ctx.strokeStyle = product.accentColor;
  ctx.lineWidth = 7;
  ctx.strokeRect(44, 176, S - 88, 122);

  ctx.fillStyle = '#0f172a';
  ctx.font = '800 64px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(product.labelText, S / 2, 230);

  ctx.fillStyle = '#475569';
  ctx.font = '700 20px Plus Jakarta Sans, sans-serif';
  ctx.fillText('QUALITY SELECT', S / 2, 276);

  // Category header & net quantity pill
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(156, 68, 200, 44);
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 22px sans-serif';
  ctx.fillText(product.category.toUpperCase(), S / 2, 91);

  // Nutrition & barcode footer panel
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(46, 368, 180, 92);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.strokeRect(46, 368, 180, 92);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NUTRITION', 60, 392);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(60, 408, 146, 4);
  ctx.fillRect(60, 422, 118, 4);
  ctx.fillRect(60, 436, 132, 4);

  // Retail barcode box
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(256, 368, 210, 92);
  ctx.fillStyle = '#0f172a';
  for (let i = 0; i < 22; i++) {
    ctx.fillRect(274 + i * 8, 380, i % 3 === 0 ? 5 : 2.5, 56);
  }
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('8 90124 88120', 361, 450);

  return configureColorTexture(canvas, anisotropy, 1, 1);
}

export function createSignboardTexture(
  shopName: string,
  bgHex: string,
  textHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 256);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 1024, 256);

  // Architectural trim frame & corner rivets
  ctx.strokeStyle = textHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 988, 220);
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, 968, 200);

  ctx.fillStyle = textHex;
  ctx.font = '800 94px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const safeName = (shopName || 'VEXARO').trim().slice(0, 22);
  ctx.fillText(safeName.toUpperCase(), 512, 116);

  ctx.font = '600 28px Plus Jakarta Sans, sans-serif';
  ctx.globalAlpha = 0.88;
  ctx.fillText('FRESH GROCERIES  ·  DAILY ESSENTIALS', 512, 192);
  ctx.globalAlpha = 1;

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createOpenSignTexture(isOpen: boolean, anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = isOpen ? '#173e28' : '#5c1d1d';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = isOpen ? '#7bb88c' : '#c98888';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 108);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 52px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isOpen ? 'OPEN' : 'CLOSED', 128, 66);

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createClockFaceTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(a);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-3, -108, 6, i % 3 === 0 ? 18 : 10);
    ctx.restore();
  }
  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createWelcomeMatTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#292524';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#78716c';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 112);

  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.18)';
    ctx.fillRect(hash2d(i, 1, 5) * 256, hash2d(i, 2, 5) * 128, 2, 2);
  }

  ctx.fillStyle = '#e7e5e4';
  ctx.font = 'bold 30px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WELCOME', 128, 64);

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createPegboardMetalTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S, S);
  const [bump, bCtx] = makeCanvas(S, S);

  ctx.fillStyle = '#dde3ea';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#b8b8b8';
  bCtx.fillRect(0, 0, S, S);

  // Subtle horizontal brushed powder-coat streaks
  for (let y = 0; y < S; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.04)';
    ctx.fillRect(0, y, S, 1);
  }

  // Vertical slat seams
  for (let x = 0; x < S; x += 128) {
    ctx.fillStyle = 'rgba(30,41,59,0.22)';
    ctx.fillRect(x, 0, 3, S);
    bCtx.fillStyle = '#404040';
    bCtx.fillRect(x, 0, 3, S);
  }

  // Commercial perforated pegboard hole grid
  for (let y = 16; y < S; y += 24) {
    for (let x = 16; x < S; x += 24) {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.arc(x + 0.8, y + 0.8, 1.5, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = '#181818';
      bCtx.beginPath();
      bCtx.arc(x, y, 3.6, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  return {
    map: configureColorTexture(canvas, anisotropy, 2, 2),
    bumpMap: configureDataTexture(bump, 2, 2),
  };
}

export function createBrushedSteelTexture(anisotropy: number, baseHex = '#cbd5e1'): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const S = 256;
  const [canvas, ctx] = makeCanvas(S, S);
  const [bump, bCtx] = makeCanvas(S, S);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < 900; i++) {
    const y = hash2d(i, 1, 31) * S;
    const x = hash2d(i, 2, 31) * S;
    const len = 30 + hash2d(i, 3, 31) * 110;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.06)';
    ctx.fillRect(x, y, len, 1.2);
    bCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#686868';
    bCtx.fillRect(x, y, len, 1);
  }

  return {
    map: configureColorTexture(canvas, anisotropy, 2, 2),
    bumpMap: configureDataTexture(bump, 2, 2),
  };
}

export function createButcherBlockTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const S = 256;
  const [canvas, ctx] = makeCanvas(S, S);
  const [bump, bCtx] = makeCanvas(S, S);

  const strips = 12;
  const sh = S / strips;
  const tones = ['#b57d4a', '#a86f3e', '#c18956', '#9b6436'];
  for (let i = 0; i < strips; i++) {
    ctx.fillStyle = tones[i % tones.length];
    ctx.fillRect(0, i * sh, S, sh);
    ctx.fillStyle = 'rgba(40,20,6,0.22)';
    ctx.fillRect(0, i * sh, S, 1.5);
    bCtx.fillStyle = i % 2 === 0 ? '#969696' : '#808080';
    bCtx.fillRect(0, i * sh, S, sh);
    bCtx.fillStyle = '#404040';
    bCtx.fillRect(0, i * sh, S, 1.5);

    for (let g = 0; g < 6; g++) {
      ctx.fillStyle = 'rgba(55,25,8,0.1)';
      ctx.fillRect(0, i * sh + 3 + g * 3, S, 1);
    }
  }

  return {
    map: configureColorTexture(canvas, anisotropy, 2, 1),
    bumpMap: configureDataTexture(bump, 2, 1),
  };
}

export function createFridgeHeaderTexture(
  title: string,
  bgHex: string,
  accentHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 86, 512, 10);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 34px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 48);

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createChalkboardSignTexture(shopName: string, anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 320);
  ctx.fillStyle = '#181c20';
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 232, 296);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 26px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FRESH DAILY', 128, 72);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px Plus Jakarta Sans, sans-serif';
  ctx.fillText((shopName || 'MARKET').slice(0, 16).toUpperCase(), 128, 124);

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(42, 152);
  ctx.lineTo(214, 152);
  ctx.stroke();

  ctx.fillStyle = '#86efac';
  ctx.font = '600 18px Plus Jakarta Sans, sans-serif';
  ctx.fillText('COLD DRINKS', 128, 195);
  ctx.fillText('FRESH BAKERY', 128, 228);
  ctx.fillText('GREAT PRICES', 128, 261);

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createConveyorBeltTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const S = 256;
  const [canvas, ctx] = makeCanvas(S, S);
  const [bump, bCtx] = makeCanvas(S, S);

  ctx.fillStyle = '#1d2128';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, S, S);

  // Fine matte rubber grain
  for (let i = 0; i < 1200; i++) {
    const x = hash2d(i, 1, 51) * S;
    const y = hash2d(i, 2, 51) * S;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Ribbed traction cleats across the belt (belt moves along -X toward scanner)
  for (let x = 0; x < S; x += 32) {
    ctx.fillStyle = '#2b313c';
    ctx.fillRect(x, 12, 6, S - 24);
    ctx.fillStyle = '#12151a';
    ctx.fillRect(x + 6, 12, 3, S - 24);

    bCtx.fillStyle = '#cfcfcf';
    bCtx.fillRect(x, 12, 6, S - 24);
    bCtx.fillStyle = '#383838';
    bCtx.fillRect(x + 6, 12, 3, S - 24);
  }

  // Subtle center belt wear sheen & side track guides
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fillRect(0, 56, S, S - 112);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, S, 12);
  ctx.fillRect(0, S - 12, S, 12);

  // Subtle directional chevron arrows pointing toward scanner (-X)
  ctx.strokeStyle = 'rgba(148,163,184,0.22)';
  ctx.lineWidth = 4;
  for (let cx = 48; cx < S; cx += 128) {
    ctx.beginPath();
    ctx.moveTo(cx + 16, S / 2 - 22);
    ctx.lineTo(cx, S / 2);
    ctx.lineTo(cx + 16, S / 2 + 22);
    ctx.stroke();
  }

  return {
    map: configureColorTexture(canvas, anisotropy, 5, 1),
    bumpMap: configureDataTexture(bump, 5, 1),
  };
}

export function createCheckoutLaneSignTexture(
  laneNum: number,
  variant: 'classic' | 'express' | 'self_checkout',
  anisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 192);
  const bg = variant === 'self_checkout' ? '#1e3a4c' : variant === 'express' ? '#6e4519' : '#1b4740';
  const accent = variant === 'self_checkout' ? '#7ba7c4' : variant === 'express' ? '#cfa14e' : '#6ea896';
  ctx.fillStyle = '#11161d';
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = bg;
  ctx.fillRect(10, 10, 236, 172);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(14, 14, 228, 164);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '800 32px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const title = variant === 'self_checkout' ? 'SELF PAY' : variant === 'express' ? 'EXPRESS' : `LANE 0${laneNum}`;
  ctx.fillText(title, 128, 70);

  ctx.fillStyle = accent;
  ctx.fillRect(48, 108, 160, 44);
  ctx.fillStyle = '#11161d';
  ctx.font = '800 24px Plus Jakarta Sans, sans-serif';
  ctx.fillText('OPEN', 128, 131);

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Procedural transparent botanical leaf cluster card texture for multi-branch wind-swaying trees & shrubs.
 * Uses alphaTest cutout instead of opaque spheres.
 */
export function createLeafCardTexture(
  anisotropy: number,
  palette: 'tree' | 'shrub' | 'tropical' = 'tree',
): THREE.CanvasTexture {
  const S = 256;
  const [canvas, ctx] = makeCanvas(S, S);
  ctx.clearRect(0, 0, S, S);

  const colors =
    palette === 'tropical'
      ? ['#1e4d2b', '#275e34', '#34733f', '#1a3f24', '#46824d']
      : palette === 'shrub'
        ? ['#2d4d29', '#385e32', '#47703c', '#233f20', '#587e49']
        : ['#2b4724', '#36592d', '#446b36', '#547a42', '#233b1d'];

  // Natural branching woody twigs inside cluster
  ctx.strokeStyle = '#5c432e';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 232);
  ctx.lineTo(128, 76);
  ctx.moveTo(128, 178);
  ctx.lineTo(62, 114);
  ctx.moveTo(128, 158);
  ctx.lineTo(194, 98);
  ctx.moveTo(128, 126);
  ctx.lineTo(84, 68);
  ctx.moveTo(128, 118);
  ctx.lineTo(176, 66);
  ctx.stroke();

  // 56 serrated multi-tone leaves arranged in a dense organic botanical cluster
  for (let i = 0; i < 56; i++) {
    const angle = (i / 56) * Math.PI * 2 + hash2d(i, 1, 7) * 0.45;
    const dist = 10 + hash2d(i, 2, 7) * 84;
    const lx = 128 + Math.cos(angle) * dist * 0.96;
    const ly = 124 + Math.sin(angle) * dist * 0.88;
    const rx = 19 + hash2d(i, 3, 7) * 15;
    const ry = 9 + hash2d(i, 4, 7) * 6.5;
    const rot = angle + (hash2d(i, 5, 7) - 0.5) * 0.8;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(-rx, 0);
    const teeth = 4;
    for (let t = 1; t <= teeth; t++) {
      const tx = -rx + ((t - 0.5) / teeth) * (rx * 2);
      const nx = -rx + (t / teeth) * (rx * 2);
      const env = Math.sin((t / (teeth + 0.3)) * Math.PI);
      ctx.lineTo(tx, -ry * (0.95 * env + 0.25));
      ctx.lineTo(nx, -ry * (0.68 * env));
    }
    ctx.lineTo(rx, 0);
    for (let t = teeth; t >= 1; t--) {
      const tx = -rx + ((t - 0.5) / teeth) * (rx * 2);
      const nx = -rx + ((t - 1) / teeth) * (rx * 2);
      const env = Math.sin((t / (teeth + 0.3)) * Math.PI);
      ctx.lineTo(tx, ry * (0.95 * env + 0.25));
      ctx.lineTo(nx, ry * (0.68 * env));
    }
    ctx.closePath();
    ctx.fill();

    // Leaf midrib + lateral veins
    ctx.strokeStyle = 'rgba(220, 252, 231, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.8, 0);
    ctx.lineTo(rx * 0.82, 0);
    ctx.moveTo(-rx * 0.2, 0);
    ctx.lineTo(rx * 0.05, -ry * 0.55);
    ctx.moveTo(-rx * 0.2, 0);
    ctx.lineTo(rx * 0.05, ry * 0.55);
    ctx.stroke();
    ctx.restore();
  }

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createTactilePaverTexture(anisotropy: number): THREE.CanvasTexture {
  const S = 128;
  const [canvas, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#a8842e';
  ctx.fillRect(0, 0, S, S);
  for (let y = 16; y < S; y += 32) {
    for (let x = 16; x < S; x += 32) {
      ctx.fillStyle = '#ba963a';
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7d6220';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  return configureColorTexture(canvas, anisotropy, 8, 1);
}

export function createEmoteTexture(
  kind: 'thought' | 'happy' | 'angry' | 'expensive' | 'full_queue',
): THREE.CanvasTexture {
  const S = 160;
  const [canvas, ctx] = makeCanvas(S, S);
  ctx.clearRect(0, 0, S, S);

  // Dark glass rounded speech bubble
  ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
  ctx.strokeStyle =
    kind === 'happy'
      ? '#34d399'
      : kind === 'full_queue'
        ? '#f59e0b'
        : kind === 'angry' || kind === 'expensive'
          ? '#f87171'
          : '#38bdf8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(14, 16, 132, 108, 26);
  ctx.fill();
  ctx.stroke();

  // Pointer triangle
  ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
  ctx.beginPath();
  ctx.moveTo(64, 122);
  ctx.lineTo(80, 148);
  ctx.lineTo(96, 122);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (kind === 'happy') {
    ctx.fillStyle = '#34d399';
    ctx.font = '800 54px sans-serif';
    ctx.fillText('♥', 80, 62);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 18px sans-serif';
    ctx.fillText('GREAT!', 80, 102);
  } else if (kind === 'expensive') {
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 44px sans-serif';
    ctx.fillText('₹₹!', 80, 60);
    ctx.fillStyle = '#fca5a5';
    ctx.font = '700 17px sans-serif';
    ctx.fillText('PRICEY', 80, 100);
  } else if (kind === 'full_queue') {
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 22px sans-serif';
    ctx.fillText('CHECKOUTS', 80, 54);
    ctx.fillStyle = '#f87171';
    ctx.font = '800 22px sans-serif';
    ctx.fillText('ARE FULL!', 80, 86);
  } else if (kind === 'angry') {
    ctx.fillStyle = '#f87171';
    ctx.font = '800 46px sans-serif';
    ctx.fillText('✕', 80, 60);
    ctx.fillStyle = '#fecaca';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('NO STOCK', 80, 100);
  } else {
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 42px sans-serif';
    ctx.fillText('•••', 80, 62);
    ctx.fillStyle = '#bae6fd';
    ctx.font = '700 17px sans-serif';
    ctx.fillText('SHOPPING', 80, 100);
  }

  const tex = configureColorTexture(canvas, 2, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// Shared cached PBR texture helpers to avoid regenerating identical textures across fixtures/vehicles
let cachedShelfTexSet: {
  peg: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  steel: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  wood: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  barcodeStrip: THREE.CanvasTexture;
} | null = null;

export function createShelfBarcodeStripTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 48);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 48);
  for (let i = 0; i < 4; i++) {
    const bx = 8 + i * 126;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(bx, 6, 114, 36);
    ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#e2e8f0';
    ctx.fillRect(bx + 68, 6, 46, 36);
    ctx.fillStyle = '#0f172a';
    for (let b = 0; b < 9; b++) {
      ctx.fillRect(bx + 6 + b * 6, 14, b % 2 === 0 ? 3 : 1.5, 20);
    }
    ctx.font = '800 16px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`₹${40 + i * 25}`, bx + 91, 25);
  }
  return configureColorTexture(canvas, anisotropy, 2, 1);
}

export function getCachedShelfTextures(anisotropy: number) {
  if (!cachedShelfTexSet) {
    cachedShelfTexSet = {
      peg: createPegboardMetalTexture(anisotropy),
      steel: createBrushedSteelTexture(anisotropy, '#cbd5e1'),
      wood: createButcherBlockTexture(anisotropy),
      barcodeStrip: createShelfBarcodeStripTexture(anisotropy),
    };
  }
  return cachedShelfTexSet;
}

export function createCityWindowTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = makeCanvas(128, 160);
  const [emCanvas, eCtx] = makeCanvas(128, 160);

  // Dark recessed window glass with Venetian blind slats
  ctx.fillStyle = '#142033';
  ctx.fillRect(0, 0, 128, 160);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 128, 160);

  // Warm interior room backdrop behind blinds (top 65% lit at dusk/night)
  ctx.fillStyle = '#334155';
  ctx.fillRect(10, 12, 108, 136);
  eCtx.fillStyle = '#d97706';
  eCtx.fillRect(12, 14, 104, 88);
  eCtx.fillStyle = '#92400e';
  eCtx.fillRect(12, 102, 104, 44);

  // Horizontal blind slats
  for (let y = 14; y < 100; y += 8) {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(10, y, 108, 4);
    eCtx.fillStyle = '#292524';
    eCtx.fillRect(10, y, 108, 3);
  }
  // Center window mullion crossbars
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(61, 0, 6, 160);
  ctx.fillRect(0, 78, 128, 6);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(61, 0, 6, 160);
  eCtx.fillRect(0, 78, 128, 6);

  return {
    map: configureColorTexture(canvas, anisotropy, 1, 1),
    emissiveMap: configureColorTexture(emCanvas, anisotropy, 1, 1),
  };
}

export function createLicensePlateTexture(plateText: string, anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 28, 64);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 28px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plateText, 142, 34);
  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createDeliveryVanLiveryTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(0, 152, 512, 48);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 144, 512, 8);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 46px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VEXARO SUPPLY', 256, 86);
  ctx.fillStyle = '#475569';
  ctx.font = '700 20px Plus Jakarta Sans, sans-serif';
  ctx.fillText('WHOLESALE FRESH LOGISTICS', 256, 126);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px JetBrains Mono, monospace';
  ctx.fillText('COLD CHAIN · EXPRESS DISPATCH', 256, 176);
  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createWetFloorSignTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 384);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 232, 360);

  // Caution triangle
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.moveTo(128, 46);
  ctx.lineTo(206, 180);
  ctx.lineTo(50, 180);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(128, 66);
  ctx.lineTo(188, 168);
  ctx.lineTo(68, 168);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#18181b';
  ctx.font = '900 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 128, 130);

  ctx.font = '900 32px Outfit, sans-serif';
  ctx.fillText('CAUTION', 128, 240);
  ctx.font = '800 26px Plus Jakarta Sans, sans-serif';
  ctx.fillText('WET FLOOR', 128, 286);

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createShopPosterTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(320, 440);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 320, 440);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(14, 14, 292, 412);

  ctx.fillStyle = accentHex;
  ctx.fillRect(26, 26, 268, 148);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.arc(248, 72, 42, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 160, 100, 246);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 20px Plus Jakarta Sans, sans-serif';
  ctx.fillText(subtitle, 160, 234, 256);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 14px Plus Jakarta Sans, sans-serif';
  ctx.fillText('QUALITY GUARANTEED · DAILY FRESH', 160, 278, 256);

  ctx.fillStyle = accentHex;
  ctx.fillRect(58, 336, 204, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px Outfit, sans-serif';
  ctx.fillText('VEXARO MARKET', 160, 357, 186);

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createNeighborStorefrontTexture(
  brandName: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 44px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(brandName, 256, 66);
  ctx.fillStyle = accentHex;
  ctx.font = '700 20px Plus Jakarta Sans, sans-serif';
  ctx.fillText(subtitle, 256, 114);
  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createStreetSignTexture(
  label: string,
  bgHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 64);
  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;
export function getContactShadowDiscTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.36)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedContactShadowTex = tex;
  return tex;
}

export function createBoxProductLabelTexture(
  product: ProductDef,
  anisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);

  // Colored top accent band matching SKU color
  ctx.fillStyle = product.accentColor;
  ctx.fillRect(0, 0, 256, 36);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 124);

  // Storage tag pill on right of header
  const storageTag =
    product.storageType === 'freezer' ? 'FROZEN' : product.storageType === 'fridge' ? 'CHILLED' : 'SHELF';
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(166, 6, 82, 24);
  ctx.fillStyle = product.storageType === 'freezer' ? '#67e8f9' : product.storageType === 'fridge' ? '#7dd3fc' : '#fde68a';
  ctx.font = '800 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(storageTag, 207, 18);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(product.labelText.slice(0, 10), 12, 19);

  // Product name
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 22px sans-serif';
  ctx.fillText(product.name, 12, 62, 232);

  // Barcode + qty footer
  ctx.fillStyle = '#334155';
  ctx.font = '700 14px monospace';
  ctx.fillText(`${product.boxQuantity}/BOX`, 12, 104);
  for (let bx = 94; bx < 242; bx += 6) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bx, 88, bx % 12 === 0 ? 3 : 2, 26);
  }

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createBusLaneTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#8b3128';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle asphalt aggregate noise so red lane feels painted over real tarmac
  for (let i = 0; i < 1800; i++) {
    const x = hash2d(i, 1, 88) * 512;
    const y = hash2d(i, 2, 88) * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(25,10,8,0.09)';
    ctx.fillRect(x, y, 3, 2);
  }

  // Crisp white boundary dashes & BUS ONLY stencil
  ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.fillRect(0, 4, 512, 10);
  ctx.fillRect(0, 242, 512, 10);

  ctx.font = '900 54px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BUS LANE', 220, 128);

  // Directional arrow
  ctx.beginPath();
  ctx.moveTo(410, 128);
  ctx.lineTo(360, 92);
  ctx.lineTo(360, 114);
  ctx.lineTo(324, 114);
  ctx.lineTo(324, 142);
  ctx.lineTo(360, 142);
  ctx.lineTo(360, 164);
  ctx.closePath();
  ctx.fill();

  return configureColorTexture(canvas, anisotropy, 6, 1);
}

export function createLoadingZoneTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#333842';
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 1400; i++) {
    const x = hash2d(i, 1, 93) * 512;
    const y = hash2d(i, 2, 93) * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(10,12,16,0.08)';
    ctx.fillRect(x, y, 3, 2);
  }

  ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.lineWidth = 10;
  ctx.setLineDash([28, 18]);
  ctx.strokeRect(14, 14, 484, 228);
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(248, 250, 252, 0.86)';
  ctx.font = '900 44px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LOADING AREA', 256, 128);

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createDesktopOsScreenTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 320);

  // Dark teal geometric VEXARO OS wallpaper
  const grad = ctx.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#09151d');
  grad.addColorStop(0.55, '#0f2532');
  grad.addColorStop(1, '#091923');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  // Subtle teal & sky ambient radial accents
  ctx.fillStyle = 'rgba(20, 184, 166, 0.16)';
  ctx.beginPath();
  ctx.arc(380, 95, 110, 0, Math.PI * 2);
  ctx.fill();

  // Right watermark
  ctx.fillStyle = 'rgba(153, 246, 228, 0.25)';
  ctx.font = '900 28px Outfit, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('VEXARO OS', 488, 256);
  ctx.font = '700 11px JetBrains Mono, monospace';
  ctx.fillStyle = 'rgba(203, 213, 225, 0.35)';
  ctx.fillText('RETAIL WORKSTATION', 488, 274);

  // Left-side vertical desktop icon column
  const apps: Array<[string, string, string]> = [
    ['MARKET', '#0ea5e9', 'MKT'],
    ['VENDING', '#f59e0b', 'VND'],
    ['MANAGE', '#10b981', 'MGT'],
    ['BANK', '#6366f1', 'BNK'],
    ['PRICING', '#14b8a6', '₹'],
    ['MUSIC', '#8b5cf6', '♪'],
  ];

  apps.forEach(([label, col, badge], i) => {
    const ix = 16;
    const iy = 14 + i * 44;

    ctx.fillStyle = 'rgba(2, 6, 23, 0.6)';
    ctx.fillRect(ix, iy, 68, 38);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ix, iy, 68, 38);

    ctx.fillStyle = col;
    ctx.fillRect(ix + 21, iy + 4, 26, 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 11px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(badge, ix + 34, iy + 17);

    ctx.font = '800 8px Plus Jakarta Sans, sans-serif';
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText(label, ix + 34, iy + 32);
  });

  // Bottom Taskbar
  ctx.fillStyle = '#060f16';
  ctx.fillRect(0, 286, 512, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, 286, 512, 1);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(10, 292, 54, 22);
  ctx.fillStyle = '#5eead4';
  ctx.font = '800 11px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Start', 37, 307);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 11px Plus Jakarta Sans, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press [E] to Open VEXARO OS', 280, 307);

  const tex = configureColorTexture(canvas, anisotropy, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createBrickFacadeTexture(
  brickHex: string,
  anisotropy: number,
  repeatX = 4,
  repeatY = 4,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S, S);
  const [bump, bCtx] = makeCanvas(S, S);

  // Mortar bed
  ctx.fillStyle = '#b9b4ab';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#3f3f3f';
  bCtx.fillRect(0, 0, S, S);

  const rows = 16;
  const cols = 8;
  const bh = S / rows;
  const bw = S / cols;
  const gap = 4;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + offset;
      const by = r * bh;
      const shade = (hash2d(c + 10, r, 61) - 0.5) * 0.18;

      ctx.fillStyle = brickHex;
      ctx.fillRect(bx + gap * 0.5, by + gap * 0.5, bw - gap, bh - gap);
      ctx.fillStyle = shade > 0 ? `rgba(255,244,230,${shade})` : `rgba(20,12,8,${-shade})`;
      ctx.fillRect(bx + gap * 0.5, by + gap * 0.5, bw - gap, bh - gap);

      bCtx.fillStyle = shade > 0 ? '#bdbdbd' : '#969696';
      bCtx.fillRect(bx + gap * 0.5, by + gap * 0.5, bw - gap, bh - gap);
    }
  }

  // Subtle weathering specks
  for (let i = 0; i < 1600; i++) {
    const x = hash2d(i, 1, 77) * S;
    const y = hash2d(i, 2, 77) * S;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(x, y, 2.5, 2.5);
  }

  return {
    map: configureColorTexture(canvas, anisotropy, repeatX, repeatY),
    bumpMap: configureDataTexture(bump, repeatX, repeatY),
  };
}

