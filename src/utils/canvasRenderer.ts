import {
  ASPECT_RATIO_CONFIG,
  CameraMotion,
  STYLE_PRESETS,
  VideoProject,
  VideoScene,
  VisualMotif,
} from '../types/video';

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(232,155,60,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.55;
}

// Deterministic pseudo-random helper per scene seed
function seeded(seed: number, i: number): number {
  const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// Cached grain pattern canvas for tactile film texture
let cachedGrainCanvas: HTMLCanvasElement | null = null;
function getGrainPatternCanvas(): HTMLCanvasElement {
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(c.width, c.height);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 28;
    }
    ctx.putImageData(img, 0, 0);
  }
  cachedGrainCanvas = c;
  return c;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Put remaining words on the last line with safe truncation if needed
        const remaining = [current, ...words.slice(i + 1)].join(' ');
        let last = remaining;
        while (ctx.measureText(last).width > maxWidth && last.length > 4) {
          last = last.slice(0, -1).trimEnd();
        }
        if (last.length < remaining.length) last += '…';
        lines.push(last);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function applyCameraTransform(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  motion: CameraMotion,
  progress: number
) {
  const p = easeInOutCubic(progress);
  let scale = 1.03;
  let tx = 0;
  let ty = 0;

  switch (motion) {
    case 'zoom_in':
      scale = 1.0 + p * 0.085;
      break;
    case 'zoom_out':
      scale = 1.09 - p * 0.08;
      break;
    case 'pan_left':
      scale = 1.08;
      tx = (0.5 - p) * w * 0.045;
      break;
    case 'pan_right':
      scale = 1.08;
      tx = (p - 0.5) * w * 0.045;
      break;
    case 'float':
      scale = 1.05 + Math.sin(p * Math.PI) * 0.03;
      ty = Math.sin(p * Math.PI * 2) * h * 0.015;
      break;
  }

  ctx.translate(w / 2 + tx, h / 2 + ty);
  ctx.scale(scale, scale);
  ctx.translate(-w / 2, -h / 2);
}

function drawMotif(
  ctx: CanvasRenderingContext2D,
  motif: VisualMotif,
  w: number,
  h: number,
  t: number,
  seed: number,
  accent: string,
  secondary: string,
  isLight: boolean
) {
  const minDim = Math.min(w, h);
  const cx = w * 0.5;
  const cy = h * 0.48;
  const baseAlpha = isLight ? 0.22 : 0.28;

  ctx.save();

  switch (motif) {
    case 'orbital': {
      for (let i = 0; i < 4; i++) {
        const rx = minDim * (0.18 + i * 0.11);
        const ry = rx * (0.52 + (i % 2) * 0.18);
        const rot = t * (0.12 + i * 0.04) * (i % 2 === 0 ? 1 : -1) + seed;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle = i % 2 === 0 ? hexToRgba(accent, baseAlpha * (1 - i * 0.16)) : hexToRgba(secondary, baseAlpha * 0.75);
        ctx.lineWidth = Math.max(1.2, minDim * 0.0022);
        ctx.stroke();

        // Orbiting light node
        const angle = t * (0.65 - i * 0.1) + i * 1.9 + seed;
        const px = Math.cos(angle) * rx;
        const py = Math.sin(angle) * ry;
        const nodeR = Math.max(4, minDim * (0.011 - i * 0.001));
        const glow = ctx.createRadialGradient(px, py, 0, px, py, nodeR * 4.5);
        glow.addColorStop(0, hexToRgba(accent, isLight ? 0.5 : 0.75));
        glow.addColorStop(1, hexToRgba(accent, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(px, py, nodeR * 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = hexToRgba(accent, 0.9);
        ctx.beginPath();
        ctx.arc(px, py, nodeR * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'waves': {
      const waveCount = 5;
      for (let j = 0; j < waveCount; j++) {
        ctx.beginPath();
        const amp = minDim * (0.035 + j * 0.012);
        const freq = 0.0038 + j * 0.0009;
        const yBase = h * (0.56 + (j - 2) * 0.07);
        const speed = t * (0.9 + j * 0.18) + j * 1.2 + seed;

        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 20; x += 20) {
          const y =
            yBase +
            Math.sin(x * freq + speed) * amp +
            Math.cos(x * freq * 1.7 - speed * 0.6) * (amp * 0.35);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle =
          j % 2 === 0
            ? hexToRgba(accent, isLight ? 0.08 : 0.09)
            : hexToRgba(secondary, isLight ? 0.07 : 0.075);
        ctx.fill();

        ctx.strokeStyle =
          j % 2 === 0
            ? hexToRgba(accent, baseAlpha * 0.9)
            : hexToRgba(secondary, baseAlpha * 0.55);
        ctx.lineWidth = Math.max(1.2, minDim * 0.002);
        ctx.stroke();
      }
      break;
    }

    case 'particles': {
      const count = 42;
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < count; i++) {
        const bx = seeded(seed, i) * w;
        const by = seeded(seed + 13, i) * h;
        const sp = 0.25 + seeded(seed + 29, i) * 0.65;
        const rad = minDim * (0.015 + seeded(seed + 41, i) * 0.045);
        const x = bx + Math.sin(t * sp + i) * rad;
        const y = ((by - t * (12 + sp * 18)) % h + h) % h;
        pts.push({ x, y });

        const r = Math.max(1.5, seeded(seed + 7, i) * minDim * 0.0065);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle =
          i % 3 === 0
            ? hexToRgba(accent, isLight ? 0.48 : 0.65)
            : hexToRgba(secondary, isLight ? 0.26 : 0.35);
        ctx.fill();
      }
      // Delicate constellation links
      ctx.lineWidth = 1;
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const dx = pts[i].x - pts[j].x;
          const dy = pts[i].y - pts[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < minDim * 0.22) {
            const a = (1 - dist / (minDim * 0.22)) * (isLight ? 0.14 : 0.16);
            ctx.strokeStyle = hexToRgba(accent, a);
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[j].x, pts[j].y);
            ctx.stroke();
          }
        }
      }
      break;
    }

    case 'horizon': {
      // Glowing sun / horizon disk rising smoothly
      const horizonY = h * 0.66;
      const diskR = minDim * 0.26;
      const riseOffset = Math.sin(t * 0.28 + seed) * minDim * 0.025;
      const grad = ctx.createRadialGradient(
        cx,
        horizonY + riseOffset,
        diskR * 0.1,
        cx,
        horizonY + riseOffset,
        diskR * 1.9
      );
      grad.addColorStop(0, hexToRgba(accent, isLight ? 0.35 : 0.55));
      grad.addColorStop(0.45, hexToRgba(accent, isLight ? 0.14 : 0.18));
      grad.addColorStop(1, hexToRgba(accent, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, horizonY + riseOffset, diskR * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Sun slices
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, horizonY);
      ctx.clip();
      ctx.fillStyle = hexToRgba(accent, isLight ? 0.3 : 0.42);
      ctx.beginPath();
      ctx.arc(cx, horizonY + riseOffset, diskR * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Perspective horizon lines
      ctx.strokeStyle = hexToRgba(secondary, isLight ? 0.2 : 0.22);
      ctx.lineWidth = Math.max(1, minDim * 0.0018);
      for (let i = 0; i < 8; i++) {
        const y = horizonY + Math.pow(i / 7, 1.8) * (h - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      break;
    }

    case 'prism': {
      const shapes = 7;
      for (let i = 0; i < shapes; i++) {
        const angle = t * (0.14 + (i % 3) * 0.06) * (i % 2 === 0 ? 1 : -1) + i * 0.9 + seed;
        const dist = minDim * (0.12 + (i % 4) * 0.095);
        const sx = cx + Math.cos(angle * 0.6 + i) * dist * 1.15;
        const sy = cy + Math.sin(angle * 0.5 + i * 1.7) * dist * 0.72;
        const size = minDim * (0.065 + seeded(seed, i) * 0.08);
        const sides = i % 2 === 0 ? 3 : 6;

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(angle);
        ctx.beginPath();
        for (let k = 0; k < sides; k++) {
          const a = (k / sides) * Math.PI * 2;
          const px = Math.cos(a) * size;
          const py = Math.sin(a) * size;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = hexToRgba(i % 2 === 0 ? accent : secondary, isLight ? 0.06 : 0.075);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(i % 2 === 0 ? accent : secondary, baseAlpha * 0.85);
        ctx.lineWidth = Math.max(1.2, minDim * 0.0022);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'rings': {
      const ringCount = 6;
      for (let i = 0; i < ringCount; i++) {
        const phase = ((t * 0.24 + i / ringCount) % 1);
        const r = minDim * (0.08 + phase * 0.62);
        const alpha = Math.sin(phase * Math.PI) * baseAlpha * 1.15;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle =
          i % 2 === 0 ? hexToRgba(accent, alpha) : hexToRgba(secondary, alpha * 0.8);
        ctx.lineWidth = Math.max(1.5, minDim * (0.0038 - phase * 0.002));
        ctx.stroke();
      }
      break;
    }

    case 'aurora': {
      for (let i = 0; i < 3; i++) {
        const ax = w * (0.28 + i * 0.22) + Math.sin(t * 0.35 + i * 2.1 + seed) * w * 0.11;
        const ay = h * (0.36 + (i % 2) * 0.2) + Math.cos(t * 0.28 + i * 1.4) * h * 0.09;
        const rad = minDim * (0.48 + i * 0.09);
        const grad = ctx.createRadialGradient(ax, ay, 0, ax, ay, rad);
        const col = i === 1 ? secondary : accent;
        grad.addColorStop(0, hexToRgba(col, isLight ? 0.18 : 0.24));
        grad.addColorStop(0.55, hexToRgba(col, isLight ? 0.07 : 0.08));
        grad.addColorStop(1, hexToRgba(col, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ax, ay, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'grid': {
      const cols = 12;
      const rows = 8;
      const stepX = w / cols;
      const stepY = h / rows;
      const offsetY = (t * 28) % stepY;
      ctx.strokeStyle = hexToRgba(secondary, isLight ? 0.14 : 0.13);
      ctx.lineWidth = 1;

      for (let c = 0; c <= cols; c++) {
        const x = c * stepX;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let r = -1; r <= rows + 1; r++) {
        const y = r * stepY + offsetY;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Pulsing highlight intersections
      for (let i = 0; i < 8; i++) {
        const gx = Math.floor(seeded(seed, i) * cols) * stepX;
        const gy = (Math.floor(seeded(seed + 19, i) * rows) * stepY + offsetY) % h;
        const alpha = (0.35 + 0.35 * Math.sin(t * 1.4 + i * 1.3)) * (isLight ? 0.6 : 0.9);
        ctx.fillStyle = hexToRgba(accent, alpha);
        ctx.beginPath();
        ctx.arc(gx, gy, Math.max(3, minDim * 0.006), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'pillars': {
      const bars = 18;
      const gap = w * 0.012;
      const barW = (w * 0.72 - gap * (bars - 1)) / bars;
      const startX = w * 0.14;
      for (let i = 0; i < bars; i++) {
        const norm = i / (bars - 1);
        const wave = Math.sin(norm * Math.PI);
        const dynamic = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.6 + i * 0.52 + seed));
        const barH = h * 0.36 * wave * dynamic + h * 0.04;
        const x = startX + i * (barW + gap);
        const y = h * 0.76 - barH;
        const grad = ctx.createLinearGradient(x, y, x, h * 0.76);
        grad.addColorStop(0, hexToRgba(i % 2 === 0 ? accent : secondary, isLight ? 0.35 : 0.42));
        grad.addColorStop(1, hexToRgba(i % 2 === 0 ? accent : secondary, 0.03));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, barW / 2);
        ctx.fill();
      }
      break;
    }
  }

  ctx.restore();
}

export interface RenderOptions {
  project: VideoProject;
  timeSec: number;
  imageCache: Map<string, HTMLImageElement>;
}

function drawSingleScene(
  ctx: CanvasRenderingContext2D,
  project: VideoProject,
  scene: VideoScene,
  localTime: number,
  w: number,
  h: number,
  imageCache: Map<string, HTMLImageElement>
) {
  const duration = Math.max(1, scene.durationSec);
  const progress = Math.max(0, Math.min(1, localTime / duration));
  const palette = project.palette;
  const accent = scene.accentColor || palette.accent;
  const secondary = palette.secondary;
  const isLight = isLightColor(palette.bgStart);
  const minDim = Math.min(w, h);
  const isVertical = h > w;

  ctx.save();

  // 1. Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, palette.bgStart);
  bgGrad.addColorStop(1, palette.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft ambient corner light
  const spotGrad = ctx.createRadialGradient(w * 0.22, h * 0.2, 0, w * 0.22, h * 0.2, minDim * 0.95);
  spotGrad.addColorStop(0, hexToRgba(accent, isLight ? 0.1 : 0.15));
  spotGrad.addColorStop(1, hexToRgba(accent, 0));
  ctx.fillStyle = spotGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. Camera motion wrapper for image or procedural motif
  ctx.save();
  applyCameraTransform(ctx, w, h, scene.cameraMotion, progress);

  const img = scene.imageUrl ? imageCache.get(scene.imageUrl) : undefined;
  if (img && img.complete && img.naturalWidth > 0) {
    // Cover fit with Ken Burns
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = w / h;
    let drawW = w;
    let drawH = h;
    if (imgRatio > canvasRatio) {
      drawH = h;
      drawW = h * imgRatio;
    } else {
      drawW = w;
      drawH = w / imgRatio;
    }
    ctx.drawImage(img, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);

    // Subtle procedural overlay shimmer + contrast scrim for readable Arabic copy
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    if (isLight) {
      scrim.addColorStop(0, 'rgba(242, 239, 234, 0.55)');
      scrim.addColorStop(0.5, 'rgba(242, 239, 234, 0.68)');
      scrim.addColorStop(1, 'rgba(242, 239, 234, 0.85)');
    } else {
      scrim.addColorStop(0, 'rgba(11, 13, 16, 0.42)');
      scrim.addColorStop(0.5, 'rgba(11, 13, 16, 0.58)');
      scrim.addColorStop(1, 'rgba(11, 13, 16, 0.84)');
    }
    ctx.fillStyle = scrim;
    ctx.fillRect(-w * 0.1, -h * 0.1, w * 1.2, h * 1.2);
  } else {
    drawMotif(
      ctx,
      scene.visualMotif,
      w,
      h,
      localTime,
      scene.index * 3.7 + 1.1,
      accent,
      secondary,
      isLight
    );
  }
  ctx.restore();

  // 3. Subtle cinematic vignette
  const vig = ctx.createRadialGradient(w / 2, h / 2, minDim * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, isLight ? 'rgba(60, 50, 40, 0.16)' : 'rgba(0, 0, 0, 0.45)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // 4. Delicate architectural hairline frame
  const pad = Math.round(minDim * 0.055);
  ctx.strokeStyle = isLight ? 'rgba(26,24,22,0.08)' : 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  // 5. Kinetic Typography (RTL-aware)
  const isRtl = project.language !== 'en';
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const enterKicker = easeOutCubic(Math.min(1, localTime / 0.55));
  const enterHead = easeOutCubic(Math.max(0, Math.min(1, (localTime - 0.14) / 0.65)));
  const enterCap = easeOutCubic(Math.max(0, Math.min(1, (localTime - 0.34) / 0.65)));
  const exitFade = localTime > duration - 0.35 ? Math.max(0, (duration - localTime) / 0.35) : 1;

  const contentMaxW = isVertical ? w * 0.8 : w * 0.72;
  const centerY = isVertical ? h * 0.46 : h * 0.47;

  // Headline sizing
  const headSize = isVertical ? Math.round(w * 0.082) : Math.round(minDim * 0.084);
  ctx.font = `700 ${headSize}px "Cairo", "IBM Plex Sans Arabic", system-ui, sans-serif`;
  const headLines = wrapTextLines(ctx, scene.headline, contentMaxW, 3);
  const headLineH = headSize * 1.3;
  const headBlockH = headLines.length * headLineH;

  // Caption sizing
  const capSize = isVertical ? Math.round(w * 0.04) : Math.round(minDim * 0.036);
  ctx.font = `400 ${capSize}px "IBM Plex Sans Arabic", system-ui, sans-serif`;
  const capLines = scene.caption ? wrapTextLines(ctx, scene.caption, contentMaxW * 0.9, 3) : [];
  const capLineH = capSize * 1.55;

  // Total block centering
  const kickerOffset = scene.kicker ? headSize * 0.75 : 0;
  const capGap = capLines.length > 0 ? minDim * 0.035 : 0;
  const totalH = kickerOffset + headBlockH + capGap + capLines.length * capLineH;
  let cursorY = centerY - totalH / 2;

  // Kicker (clean unboxed typographic text — no pills)
  if (scene.kicker) {
    const kSize = isVertical ? Math.round(w * 0.03) : Math.round(minDim * 0.025);
    ctx.save();
    ctx.globalAlpha = enterKicker * exitFade;
    ctx.font = `600 ${kSize}px "IBM Plex Sans Arabic", system-ui, sans-serif`;
    ctx.fillStyle = accent;
    const kY = cursorY + (1 - enterKicker) * 16;
    ctx.fillText(scene.kicker, w / 2, kY);

    // Subtle hairline accent rule below kicker
    const ruleW = Math.round(minDim * 0.06 * enterKicker);
    ctx.fillRect(w / 2 - ruleW / 2, kY + kSize * 0.95, ruleW, Math.max(2, minDim * 0.003));
    ctx.restore();
    cursorY += kickerOffset;
  }

  // Headline
  ctx.save();
  ctx.globalAlpha = enterHead * exitFade;
  ctx.font = `700 ${headSize}px "Cairo", "IBM Plex Sans Arabic", system-ui, sans-serif`;
  ctx.fillStyle = palette.textPrimary;
  if (!isLight) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 6;
  }
  const hSlide = (1 - enterHead) * 26;
  headLines.forEach((line, i) => {
    ctx.fillText(line, w / 2, cursorY + i * headLineH + headLineH / 2 + hSlide);
  });
  ctx.restore();
  cursorY += headBlockH + capGap;

  // Caption
  if (capLines.length > 0 && project.showSubtitles) {
    ctx.save();
    ctx.globalAlpha = enterCap * exitFade;
    ctx.font = `400 ${capSize}px "IBM Plex Sans Arabic", system-ui, sans-serif`;
    ctx.fillStyle = palette.textMuted;
    const cSlide = (1 - enterCap) * 18;
    capLines.forEach((line, i) => {
      ctx.fillText(line, w / 2, cursorY + i * capLineH + capLineH / 2 + cSlide);
    });
    ctx.restore();
  }

  // 6. Quiet scene numbering at top corner & project title
  const metaSize = Math.max(12, Math.round(minDim * 0.02));
  ctx.save();
  ctx.font = `500 ${metaSize}px "IBM Plex Mono", monospace`;
  ctx.fillStyle = isLight ? 'rgba(26,24,22,0.45)' : 'rgba(255,255,255,0.42)';
  ctx.textAlign = 'left';
  ctx.direction = 'ltr';
  const num = String(scene.index + 1).padStart(2, '0');
  const tot = String(project.scenes.length).padStart(2, '0');
  ctx.fillText(`${num} / ${tot}`, pad + 18, pad + 26);

  ctx.font = `500 ${metaSize}px "IBM Plex Sans Arabic", system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.fillText(project.title.slice(0, 34), w - pad - 18, pad + 26);
  ctx.restore();

  // 7. Subtle film grain
  const grainAmount = STYLE_PRESETS[project.styleId]?.grain ?? 0.04;
  if (grainAmount > 0) {
    ctx.save();
    ctx.globalAlpha = grainAmount * 2.2;
    const pat = ctx.createPattern(getGrainPatternCanvas(), 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  ctx.restore();
}

export function getTotalDuration(project: VideoProject): number {
  return project.scenes.reduce((acc, s) => acc + Math.max(1, s.durationSec), 0);
}

export function findSceneAtTime(
  project: VideoProject,
  timeSec: number
): { scene: VideoScene; index: number; localTime: number; startTime: number } {
  const scenes = project.scenes;
  if (scenes.length === 0) {
    throw new Error('Project has no scenes');
  }
  let acc = 0;
  for (let i = 0; i < scenes.length; i++) {
    const dur = Math.max(1, scenes[i].durationSec);
    if (timeSec < acc + dur || i === scenes.length - 1) {
      return {
        scene: scenes[i],
        index: i,
        localTime: Math.max(0, Math.min(dur, timeSec - acc)),
        startTime: acc,
      };
    }
    acc += dur;
  }
  const last = scenes[scenes.length - 1];
  return {
    scene: last,
    index: scenes.length - 1,
    localTime: last.durationSec,
    startTime: acc - last.durationSec,
  };
}

export function renderProjectFrame(
  ctx: CanvasRenderingContext2D,
  options: RenderOptions
): void {
  const { project, timeSec, imageCache } = options;
  const dims = ASPECT_RATIO_CONFIG[project.aspectRatio];
  const w = dims.width;
  const h = dims.height;

  if (project.scenes.length === 0) {
    ctx.fillStyle = '#0B0D10';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  const totalDur = getTotalDuration(project);
  const safeTime = Math.max(0, Math.min(totalDur, timeSec));
  const { scene, index, localTime } = findSceneAtTime(project, safeTime);

  const transitionDur = 0.55;
  const prevScene = index > 0 ? project.scenes[index - 1] : null;

  if (prevScene && localTime < transitionDur) {
    const p = easeInOutCubic(localTime / transitionDur);
    const trans = scene.transition;

    // Draw outgoing scene base
    drawSingleScene(ctx, project, prevScene, prevScene.durationSec, w, h, imageCache);

    ctx.save();
    if (trans === 'fade') {
      ctx.globalAlpha = p;
      drawSingleScene(ctx, project, scene, localTime, w, h, imageCache);
    } else if (trans === 'slide') {
      const offset = (1 - p) * w * (project.language === 'en' ? 1 : -1);
      ctx.translate(offset, 0);
      drawSingleScene(ctx, project, scene, localTime, w, h, imageCache);
    } else if (trans === 'zoom') {
      const s = 1.12 - p * 0.12;
      ctx.globalAlpha = p;
      ctx.translate(w / 2, h / 2);
      ctx.scale(s, s);
      ctx.translate(-w / 2, -h / 2);
      drawSingleScene(ctx, project, scene, localTime, w, h, imageCache);
    } else if (trans === 'wipe') {
      ctx.beginPath();
      if (project.language === 'en') {
        ctx.rect(0, 0, w * p, h);
      } else {
        ctx.rect(w * (1 - p), 0, w * p, h);
      }
      ctx.clip();
      drawSingleScene(ctx, project, scene, localTime, w, h, imageCache);
    }
    ctx.restore();
  } else {
    drawSingleScene(ctx, project, scene, localTime, w, h, imageCache);
  }

  // Persistent watermark burned into every rendered/exported frame (top-left so bottom subtitles stay clear)
  {
    const wmText = 'mohamed younes 2010';
    const fontSize = Math.max(14, Math.round(Math.min(w, h) * 0.024));
    ctx.save();
    ctx.font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const padX = Math.round(fontSize * 0.72);
    const boxH = Math.round(fontSize * 1.85);
    const textW = ctx.measureText(wmText).width;
    const boxW = textW + padX * 2;
    const marginX = Math.round(w * 0.04);
    const marginTop = Math.round(h * 0.04);
    const bx = marginX;
    const by = marginTop;
    const r = boxH / 2;

    ctx.beginPath();
    ctx.moveTo(bx + r, by);
    ctx.lineTo(bx + boxW - r, by);
    ctx.quadraticCurveTo(bx + boxW, by, bx + boxW, by + r);
    ctx.quadraticCurveTo(bx + boxW, by + boxH, bx + boxW - r, by + boxH);
    ctx.lineTo(bx + r, by + boxH);
    ctx.quadraticCurveTo(bx, by + boxH, bx, by + r);
    ctx.quadraticCurveTo(bx, by, bx + r, by);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fillText(wmText, bx + padX, by + boxH / 2 + 0.5);
    ctx.restore();
  }

  // Global bottom progress bar inside the exported video frame
  if (project.showProgressBar && totalDur > 0) {
    const barH = Math.max(4, Math.round(Math.min(w, h) * 0.006));
    const ratio = safeTime / totalDur;
    ctx.save();
    ctx.fillStyle = isLightColor(project.palette.bgStart)
      ? 'rgba(0,0,0,0.08)'
      : 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, h - barH, w, barH);
    ctx.fillStyle = project.palette.accent;
    if (project.language === 'en') {
      ctx.fillRect(0, h - barH, w * ratio, barH);
    } else {
      ctx.fillRect(w - w * ratio, h - barH, w * ratio, barH);
    }
    ctx.restore();
  }
}
