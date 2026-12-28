/**
 * Apple-grade procedural Canvas2D Studio Renderer for Nebula Gel (星云捏捏).
 *
 * Upgraded Visual Spectacle & Tactile Clarity:
 * - Seamless viscous elastic filament bridge (拉丝粘液颈部) & glossy fingertip pearl while stretching
 * - Continuous silk ribbon trail (一笔画星云丝带) behind sweeping drags
 * - Frosted glass Pull Beacon (引力拉丝环) with directional magnetic guide arc
 * - 3-orb orbiting Star Core Crystal Cluster with shimmering constellation tether lines
 * - 4-stage visual evolution (Calm -> Charged -> Fever Gold -> Overdrive Prismatic Corona)
 * - Pre-rendered bokeh sprites & zero-GC pooled particles for locked 60fps on older phones
 */

import type { GelPalette } from '../game/catalog';
import type { EvolutionStage } from '../game/rules';
import type { NebulaGelPhysics } from './gelPhysics';

const MAX_PARTICLES = 136;
const MAX_FLOATERS = 24;
const MAX_RINGS = 12;
const AMBIENT_COUNT = 26;

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  glossy: boolean;
  depth: number;
}

interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

interface ShockRing {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface AmbientMote {
  xRatio: number;
  yRatio: number;
  size: number;
  speedY: number;
  driftPhase: number;
  alpha: number;
}

export class NebulaGelRenderer {
  private particles: Particle[] = [];
  private floaters: FloatingText[] = [];
  private rings: ShockRing[] = [];
  private ambientMotes: AmbientMote[] = [];
  private particleCursor = 0;
  private floaterCursor = 0;
  private ringCursor = 0;
  private grainCanvas: HTMLCanvasElement | null = null;
  private grainPattern: CanvasPattern | null = null;
  private moteSpriteNormal: HTMLCanvasElement | null = null;
  private moteSpriteFever: HTMLCanvasElement | null = null;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        life: 0,
        maxLife: 0.7,
        color: '#ffffff',
        glossy: true,
        depth: 1,
      });
    }
    for (let i = 0; i < MAX_FLOATERS; i++) {
      this.floaters.push({
        active: false,
        x: 0,
        y: 0,
        vy: -55,
        text: '',
        subtext: '',
        color: '#1D1D1F',
        scale: 1,
        life: 0,
        maxLife: 0.9,
      });
    }
    for (let i = 0; i < MAX_RINGS; i++) {
      this.rings.push({
        active: false,
        x: 0,
        y: 0,
        radius: 10,
        maxRadius: 240,
        life: 0,
        maxLife: 0.55,
        color: '#4F75FF',
        lineWidth: 2,
      });
    }
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      this.ambientMotes.push({
        xRatio: (i * 0.37) % 1,
        yRatio: (i * 0.61) % 1,
        size: 2.5 + (i % 6) * 2.2,
        speedY: 0.008 + (i % 4) * 0.004,
        driftPhase: i * 1.3,
        alpha: 0.08 + (i % 5) * 0.04,
      });
    }
  }

  private ensureSprites(ctx: CanvasRenderingContext2D): void {
    if (this.grainPattern || typeof document === 'undefined') return;
    const size = 96;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    if (octx) {
      const img = octx.createImageData(size, size);
      const data = img.data;
      for (let i = 0; i < data.length; i += 4) {
        const v = Math.random() > 0.5 ? 255 : 18;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = Math.floor(Math.random() * 14);
      }
      octx.putImageData(img, 0, 0);
      this.grainCanvas = off;
      this.grainPattern = ctx.createPattern(off, 'repeat');
    }

    const makeBokeh = (rgb: string): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      c.width = 48;
      c.height = 48;
      const cctx = c.getContext('2d');
      if (cctx) {
        const g = cctx.createRadialGradient(24, 24, 0, 24, 24, 24);
        g.addColorStop(0, `rgba(${rgb}, 0.85)`);
        g.addColorStop(0.5, `rgba(${rgb}, 0.28)`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        cctx.fillStyle = g;
        cctx.fillRect(0, 0, 48, 48);
      }
      return c;
    };
    this.moteSpriteNormal = makeBokeh('112, 136, 188');
    this.moteSpriteFever = makeBokeh('217, 168, 72');
  }

  public clearTransient(): void {
    for (const p of this.particles) p.active = false;
    for (const f of this.floaters) f.active = false;
    for (const r of this.rings) r.active = false;
  }

  public spawnDroplets(
    x: number,
    y: number,
    count: number,
    color: string,
    accent: string,
    speedMul = 1
  ): void {
    const clamped = Math.min(count, 30);
    for (let i = 0; i < clamped; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = Math.random() * Math.PI * 2;
      const speed = (75 + Math.random() * 220) * speedMul;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 16;
      p.y = y + (Math.random() - 0.5) * 16;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 40;
      p.size = 3.2 + Math.random() * 6.8;
      p.maxLife = 0.5 + Math.random() * 0.42;
      p.life = p.maxLife;
      p.color = i % 3 === 0 ? accent : color;
      p.glossy = i % 2 === 0;
      p.depth = 0.65 + Math.random() * 0.7;
    }
  }

  public spawnFloater(
    x: number,
    y: number,
    text: string,
    subtext: string,
    color: string,
    scale = 1
  ): void {
    // Keep at most 4 simultaneous floaters so high-speed sweeps stay crisp and legible
    let activeCount = 0;
    let oldest: (typeof this.floaters)[number] | null = null;
    for (const existing of this.floaters) {
      if (!existing.active) continue;
      activeCount++;
      if (!oldest || existing.life < oldest.life) {
        oldest = existing;
      }
    }
    if (activeCount >= 4 && oldest) {
      oldest.active = false;
    }

    let spawnX = x + (Math.random() - 0.5) * 28;
    let spawnY = y - 16;
    // Push away from any nearby active floater so numbers never overlap
    for (const existing of this.floaters) {
      if (!existing.active) continue;
      if (Math.abs(existing.x - spawnX) < 76 && Math.abs(existing.y - spawnY) < 38) {
        spawnY -= 36;
        spawnX += spawnX >= existing.x ? 26 : -26;
      }
    }

    const f = this.floaters[this.floaterCursor];
    this.floaterCursor = (this.floaterCursor + 1) % MAX_FLOATERS;
    f.active = true;
    f.x = spawnX;
    f.y = spawnY;
    f.vy = -78 - Math.random() * 20;
    f.text = text;
    f.subtext = subtext;
    f.color = color;
    f.scale = scale;
    f.maxLife = subtext ? 0.98 : 0.72;
    f.life = f.maxLife;
  }

  public spawnShockRing(x: number, y: number, maxRadius: number, color: string, lineWidth = 2.5): void {
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % MAX_RINGS;
    r.active = true;
    r.x = x;
    r.y = y;
    r.radius = 20;
    r.maxRadius = maxRadius;
    r.maxLife = 0.56;
    r.life = r.maxLife;
    r.color = color;
    r.lineWidth = lineWidth;
  }

  public stepEffects(dt: number): void {
    const safeDt = Math.min(dt, 0.05);

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vx *= Math.pow(0.16, safeDt);
      p.vy *= Math.pow(0.2, safeDt);
      p.vy += 125 * safeDt;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
    }

    for (const f of this.floaters) {
      if (!f.active) continue;
      f.life -= safeDt;
      if (f.life <= 0) {
        f.active = false;
        continue;
      }
      f.y += f.vy * safeDt;
      f.vy *= Math.pow(0.26, safeDt);
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      r.life -= safeDt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - progress, 3);
      r.radius = 20 + (r.maxRadius - 20) * eased;
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    physics: NebulaGelPhysics,
    palette: GelPalette,
    opts: {
      fever: boolean;
      evolutionStage: EvolutionStage;
      lastFiveSec: boolean;
      gambleRiskActive: boolean;
      hasStartedDrag: boolean;
    }
  ): void {
    this.ensureSprites(ctx);
    ctx.save();

    // Decaying trauma shake
    if (physics.trauma > 0.01) {
      const mag = physics.trauma * physics.trauma * 11;
      const sx = Math.sin(physics.time * 59) * mag;
      const sy = Math.cos(physics.time * 67) * mag;
      ctx.translate(sx, sy);
    }

    // 1. Studio Daylight Titanium Backdrop
    this.drawStudioBackground(ctx, width, height, physics, palette, opts);

    // 2. Depth-of-field drifting bokeh motes
    this.drawAmbientMotes(ctx, width, height, physics.time, opts.fever);

    // 3. Grounded shadow & refractive caustic reflection
    this.drawGroundedShadowAndCaustic(ctx, physics, palette, opts.fever);

    // 4. Evolution Stage 2-4 outer orbital resonance & crystal shards
    if (opts.evolutionStage >= 2) {
      this.drawEvolutionCorona(ctx, physics, palette, opts.evolutionStage);
    }

    // 5. Pull Beacon (引力拉丝环) & directional magnetic guide path
    if (physics.beacon.active) {
      this.drawPullBeacon(ctx, physics, palette, opts.fever, opts.hasStartedDrag);
    }

    // 6. Continuous sweeping silk ribbon trail
    this.drawSilkTrail(ctx, physics, palette, opts.fever);

    // 7. Viscous elastic stretched gel filament neck connecting gel to fingertip
    if (physics.pointerDown) {
      this.drawViscousFilament(ctx, physics, palette, opts.fever);
    }

    // 8. Hero Sculpted Translucent Nebula Gel
    this.drawNebulaGel(ctx, physics, palette, opts.fever, opts.evolutionStage);

    // 9. 3-Orb Star Core Crystal Cluster
    this.drawStarCluster(ctx, physics);

    // 10. Shock rings, glossy droplets & floating score callouts
    this.drawShockRings(ctx);
    this.drawParticles(ctx);
    this.drawFloaters(ctx);

    // 11. Screen edge atmospheric cue
    this.drawAtmosphericEdges(ctx, width, height, physics, opts);

    ctx.restore();
  }

  private drawStudioBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    physics: NebulaGelPhysics,
    palette: GelPalette,
    opts: { fever: boolean; evolutionStage: EvolutionStage }
  ): void {
    const bg = ctx.createRadialGradient(
      w * 0.24,
      h * 0.18,
      20,
      w * 0.5,
      h * 0.54,
      Math.max(w, h) * 0.95
    );
    if (opts.evolutionStage >= 4) {
      bg.addColorStop(0, '#FDF8EC');
      bg.addColorStop(0.45, '#F1ECF6');
      bg.addColorStop(1, '#DFE4F2');
    } else if (opts.fever) {
      bg.addColorStop(0, '#FCF8EE');
      bg.addColorStop(0.48, '#F0ECE3');
      bg.addColorStop(1, '#E2DFD8');
    } else {
      bg.addColorStop(0, '#F7F8FB');
      bg.addColorStop(0.5, '#ECEFF5');
      bg.addColorStop(1, '#DFE4EE');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(-16, -16, w + 32, h + 32);

    const glowX = physics.cx + physics.offsetX * 0.65;
    const glowY = physics.cy + physics.offsetY * 0.65;
    const aura = ctx.createRadialGradient(
      glowX,
      glowY,
      physics.baseRadius * 0.15,
      glowX,
      glowY,
      physics.baseRadius * 2.35
    );
    aura.addColorStop(0, opts.fever ? 'rgba(225, 179, 82, 0.24)' : palette.caustic);
    aura.addColorStop(0.55, opts.fever ? 'rgba(218, 172, 78, 0.08)' : 'rgba(130, 155, 210, 0.05)');
    aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    const floorGrad = ctx.createLinearGradient(0, h * 0.68, 0, h);
    floorGrad.addColorStop(0, 'rgba(255,255,255,0)');
    floorGrad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    floorGrad.addColorStop(1, 'rgba(195,204,220,0.28)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
  }

  private drawAmbientMotes(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    fever: boolean
  ): void {
    const sprite = fever ? this.moteSpriteFever : this.moteSpriteNormal;
    if (!sprite) return;
    ctx.save();
    for (let i = 0; i < this.ambientMotes.length; i++) {
      const m = this.ambientMotes[i];
      const y = (((m.yRatio - time * m.speedY) % 1) + 1) % 1;
      const x = m.xRatio + Math.sin(time * 0.55 + m.driftPhase) * 0.025;
      const rad = m.size * 2.4;
      ctx.globalAlpha = m.alpha * (fever ? 1.35 : 1);
      ctx.drawImage(sprite, x * w - rad, y * h - rad, rad * 2, rad * 2);
    }
    ctx.restore();
  }

  private drawGroundedShadowAndCaustic(
    ctx: CanvasRenderingContext2D,
    physics: NebulaGelPhysics,
    palette: GelPalette,
    fever: boolean
  ): void {
    const curCx = physics.cx + physics.offsetX * 0.85;
    const shadowY = physics.cy + physics.baseRadius * 1.24;
    const liftRatio = Math.max(0.68, 1 - (physics.cy - (physics.cy + physics.offsetY)) / 420);
    const rx = physics.baseRadius * 0.94 * liftRatio;
    const ry = physics.baseRadius * 0.22 * liftRatio;

    ctx.save();
    ctx.translate(curCx + 10, shadowY);
    ctx.scale(1, ry / rx);

    const ao = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx * 1.15);
    ao.addColorStop(0, 'rgba(28, 36, 56, 0.21)');
    ao.addColorStop(0.5, 'rgba(35, 44, 68, 0.09)');
    ao.addColorStop(1, 'rgba(35, 44, 68, 0)');
    ctx.fillStyle = ao;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 1.15, 0, Math.PI * 2);
    ctx.fill();

    const caustic = ctx.createRadialGradient(-rx * 0.14, -rx * 0.08, 0, 0, 0, rx * 0.72);
    caustic.addColorStop(0, fever ? 'rgba(232, 184, 78, 0.44)' : palette.caustic);
    caustic.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = caustic;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.72, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawEvolutionCorona(
    ctx: CanvasRenderingContext2D,
    physics: NebulaGelPhysics,
    palette: GelPalette,
    stage: EvolutionStage
  ): void {
    const curCx = physics.cx + physics.offsetX;
    const curCy = physics.cy + physics.offsetY;
    const R = physics.baseRadius;

    ctx.save();
    // Delicate translucent orbital resonance ring
    const ringR = R * (stage >= 4 ? 1.28 : stage === 3 ? 1.22 : 1.16);
    ctx.beginPath();
    ctx.arc(curCx, curCy, ringR, 0, Math.PI * 2);
    ctx.strokeStyle =
      stage >= 3 ? 'rgba(217, 164, 65, 0.28)' : 'rgba(79, 117, 255, 0.2)';
    ctx.lineWidth = stage >= 4 ? 2.2 : 1.5;
    ctx.setLineDash(stage >= 4 ? [10, 8] : [6, 10]);
    ctx.lineDashOffset = -physics.time * 28;
    ctx.stroke();
    ctx.setLineDash([]);

    // Stage 4 Overdrive: 6 orbiting prismatic crystal diamonds
    if (stage >= 4) {
      for (let i = 0; i < 6; i++) {
        const ang = physics.time * 1.15 + (i * Math.PI * 2) / 6;
        const sx = curCx + Math.cos(ang) * (ringR + 6);
        const sy = curCy + Math.sin(ang) * (ringR + 6);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang + physics.time * 2);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 244, 200, 0.92)' : palette.subsurface;
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(4.2, 0);
        ctx.lineTo(0, 6.5);
        ctx.lineTo(-4.2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawPullBeacon(
    ctx: CanvasRenderingContext2D,
    physics: NebulaGelPhysics,
    palette: GelPalette,
    fever: boolean,
    hasStartedDrag: boolean
  ): void {
    const b = physics.beacon;
    const curCx = physics.cx + physics.offsetX;
    const curCy = physics.cy + physics.offsetY;
    const scale = b.spawnAnim * (1 + Math.sin(physics.time * 3.6) * 0.05 + b.proximity * 0.22);
    const r = b.radius * scale;
    const isGold = b.isGolden || fever;

    ctx.save();

    // Directional magnetic guide dots from gel surface toward the Pull Beacon
    const dx = b.x - curCx;
    const dy = b.y - curCy;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const startDist = physics.baseRadius * 0.95;
    const endDist = Math.max(startDist + 16, dist - r - 10);
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const frac = (i + ((physics.time * 1.4) % 1)) / steps;
      const d = startDist + (endDist - startDist) * frac;
      const px = curCx + ux * d;
      const py = curCy + uy * d;
      const alpha = Math.sin(frac * Math.PI) * (0.28 + b.proximity * 0.55);
      ctx.beginPath();
      ctx.arc(px, py, 2.5 + b.proximity * 1.6, 0, Math.PI * 2);
      ctx.fillStyle = isGold
        ? `rgba(205, 148, 36, ${alpha})`
        : `rgba(59, 110, 246, ${alpha})`;
      ctx.fill();
    }

    // Outer ambient beacon bloom
    const glow = ctx.createRadialGradient(b.x, b.y, r * 0.15, b.x, b.y, r * 1.9);
    glow.addColorStop(
      0,
      isGold
        ? `rgba(244, 206, 110, ${0.38 + b.proximity * 0.36})`
        : `rgba(110, 154, 255, ${0.26 + b.proximity * 0.36})`
    );
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Frosted glass target ring
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.fillStyle = isGold ? 'rgba(255, 249, 232, 0.58)' : 'rgba(255, 255, 255, 0.52)';
    ctx.fill();
    ctx.lineWidth = 2.2 + b.proximity * 1.4;
    ctx.strokeStyle = isGold ? '#D49A2A' : palette.mid;
    ctx.stroke();

    // Precision rotating outer arc
    ctx.beginPath();
    ctx.arc(b.x, b.y, r + 6, physics.time * 2.1, physics.time * 2.1 + Math.PI * 1.15);
    ctx.strokeStyle = isGold
      ? `rgba(212, 154, 42, ${0.55 + b.proximity * 0.4})`
      : `rgba(59, 110, 246, ${0.42 + b.proximity * 0.45})`;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Crisp jewel diamond in center
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(physics.time * 1.2);
    const dSize = (b.isGolden ? 10 : 7.5) * (1 + b.proximity * 0.3);
    ctx.fillStyle = isGold ? '#C98A1A' : palette.mid;
    ctx.beginPath();
    ctx.moveTo(0, -dSize);
    ctx.lineTo(dSize * 0.65, 0);
    ctx.lineTo(0, dSize);
    ctx.lineTo(-dSize * 0.65, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // First-time intuitive 3-word cue directly under the initial beacon (vanishes after first drag)
    if (!hasStartedDrag) {
      ctx.font =
        '600 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(29, 29, 31, 0.72)';
      ctx.fillText('拉到这里', b.x, b.y + r + 18);
    } else if (b.isGolden) {
      ctx.font =
        '700 10px -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#A86E10';
      ctx.fillText('金环 ×2', b.x, b.y + r + 16);
    }

    ctx.restore();
  }

  private drawSilkTrail(
    ctx: CanvasRenderingContext2D,
    physics: NebulaGelPhysics,
    palette: GelPalette,
    fever: boolean
  ): void {
    const activePts = physics.trail
      .filter((t) => t.active)
      .sort((a, b) => a.life - b.life);
    if (activePts.length < 2) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < activePts.length; i++) {
      const p0 = activePts[i - 1];
      const p1 = activePts[i];
      const alpha = Math.max(0, p1.life / p1.maxLife);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = fever ? '#F3CE74' : palette.core;
      ctx.globalAlpha = alpha * 0.34;
      ctx.lineWidth = p1.width * alpha;
      ctx.stroke();

      // Specular inner silk core
      ctx.strokeStyle = '#FFFFFF';
      ctx.globalAlpha = alpha * 0.55;
      ctx.lineWidth = Math.max(1.5, p1.width * alpha * 0.28);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Seamless viscous translucent liquid filament stretching from the Nebula Gel toward the fingertip!
   * Thins realistically at the waist as tension rises, giving authentic slime/mozzarella stretch satisfaction.
   */
  private drawViscousFilament(
    ctx: CanvasRenderingContext2D,
    physics: NebulaGelPhysics,
    palette: GelPalette,
    fever: boolean
  ): void {
    const curCx = physics.cx + physics.offsetX;
    const curCy = physics.cy + physics.offsetY;
    const px = physics.pointerX;
    const py = physics.pointerY;
    const dx = px - curCx;
    const dy = py - curCy;
    const dist = Math.hypot(dx, dy);

    if (dist < physics.baseRadius * 0.62) return;

    const ang = Math.atan2(dy, dx);
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);

    const anchorDist = physics.baseRadius * 0.64;
    const ax = curCx + Math.cos(ang) * anchorDist;
    const ay = curCy + Math.sin(ang) * anchorDist;

    const stretchRatio = Math.min(1, (dist - physics.baseRadius * 0.62) / (physics.baseRadius * 1.45));
    const baseHalfW = physics.baseRadius * (0.44 - stretchRatio * 0.14);
    const tipRadius = Math.max(11, 22 - stretchRatio * 7);
    const waistHalfW = Math.max(4.5, baseHalfW * (0.46 - stretchRatio * 0.3));

    const midX = (ax + px) * 0.5;
    const midY = (ay + py) * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax + nx * baseHalfW, ay + ny * baseHalfW);
    ctx.quadraticCurveTo(
      midX + nx * waistHalfW,
      midY + ny * waistHalfW,
      px + nx * tipRadius * 0.88,
      py + ny * tipRadius * 0.88
    );
    ctx.arc(px, py, tipRadius, ang + Math.PI * 0.48, ang - Math.PI * 0.48, true);
    ctx.quadraticCurveTo(
      midX - nx * waistHalfW,
      midY - ny * waistHalfW,
      ax - nx * baseHalfW,
      ay - ny * baseHalfW
    );
    ctx.closePath();

    const filGrad = ctx.createLinearGradient(ax, ay, px, py);
    if (fever) {
      filGrad.addColorStop(0, 'rgba(223, 177, 75, 0.92)');
      filGrad.addColorStop(0.55, 'rgba(252, 230, 164, 0.84)');
      filGrad.addColorStop(1, 'rgba(255, 251, 235, 0.95)');
    } else {
      filGrad.addColorStop(0, palette.mid);
      filGrad.addColorStop(0.58, palette.core);
      filGrad.addColorStop(1, palette.subsurface);
    }
    ctx.fillStyle = filGrad;
    ctx.fill();

    // Crisp wet-gel specular highlight streak running right along the stretched filament
    ctx.beginPath();
    ctx.moveTo(ax + nx * baseHalfW * 0.28, ay + ny * baseHalfW * 0.28);
    ctx.quadraticCurveTo(midX + nx * waistHalfW * 0.28, midY + ny * waistHalfW * 0.28, px - Math.cos(ang) * 4, py - Math.sin(ang) * 4);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = Math.max(2, 5.5 - stretchRatio * 2.5);
    ctx.lineCap = 'round';
    ctx.stroke();

    // Glossy fingertip liquid pearl cap
    const pearl = ctx.createRadialGradient(
      px - tipRadius * 0.3,
      py - tipRadius * 0.3,
      1,
      px,
      py,
      tipRadius * 1.15
    );
    pearl.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    pearl.addColorStop(0.5, fever ? 'rgba(252, 224, 140, 0.75)' : palette.core);
    pearl.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = pearl;
    ctx.beginPath();
    ctx.arc(px, py, tipRadius * 1.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private traceSmoothGelPath(ctx: CanvasRenderingContext2D, physics: NebulaGelPhysics): void {
    const nodes = physics.nodes;
    const len = nodes.length;
    ctx.beginPath();
    const firstMidX = (nodes[len - 1].x + nodes[0].x) * 0.5;
    const firstMidY = (nodes[len - 1].y + nodes[0].y) * 0.5;
    ctx.moveTo(firstMidX, firstMidY);
    for (let i = 0; i < len; i++) {
      const curr = nodes[i];
      const next = nodes[(i + 1) % len];
      const midX = (curr.x + next.x) * 0.5;
      const midY = (curr.y + next.y) * 0.5;
      ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
    }
    ctx.closePath();
  }

  private drawNebulaGel(
    ctx: CanvasRenderingContext2D,
    physics: NebulaGelPhysics,
    palette: GelPalette,
    fever: boolean,
    stage: EvolutionStage
  ): void {
    const curCx = physics.cx + physics.offsetX;
    const curCy = physics.cy + physics.offsetY;
    const R = physics.baseRadius;

    const lightShiftX = physics.pointerDown
      ? Math.max(-22, Math.min(22, (physics.pointerX - curCx) * 0.1))
      : Math.sin(physics.time * 0.9) * 6;
    const lightShiftY = physics.pointerDown
      ? Math.max(-22, Math.min(22, (physics.pointerY - curCy) * 0.1))
      : Math.cos(physics.time * 0.7) * 5;

    ctx.save();
    this.traceSmoothGelPath(ctx, physics);

    const bodyGrad = ctx.createRadialGradient(
      curCx - R * 0.34 + lightShiftX,
      curCy - R * 0.36 + lightShiftY,
      R * 0.08,
      curCx + R * 0.1,
      curCy + R * 0.14,
      R * 1.48
    );
    if (stage >= 4) {
      // Stage 4 Overdrive: Luminous prismatic diamond-gold
      bodyGrad.addColorStop(0, '#FFFFFF');
      bodyGrad.addColorStop(0.24, '#FFF2C6');
      bodyGrad.addColorStop(0.55, '#E4B85A');
      bodyGrad.addColorStop(0.84, '#9E74D8');
      bodyGrad.addColorStop(1, '#4C5DA6');
    } else if (fever) {
      bodyGrad.addColorStop(0, '#FFFDF2');
      bodyGrad.addColorStop(0.28, '#FCE6A4');
      bodyGrad.addColorStop(0.62, '#DFB14B');
      bodyGrad.addColorStop(0.88, '#B88424');
      bodyGrad.addColorStop(1, '#8C5F14');
    } else {
      bodyGrad.addColorStop(0, palette.subsurface);
      bodyGrad.addColorStop(0.28, palette.core);
      bodyGrad.addColorStop(0.68, palette.mid);
      bodyGrad.addColorStop(0.92, palette.edge);
      bodyGrad.addColorStop(1, palette.edge);
    }
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    ctx.save();
    ctx.clip();

    // Subsurface scattering luminous heart (brighter at Stage 2+)
    const sss = ctx.createRadialGradient(
      curCx + R * 0.18 - lightShiftX * 0.6,
      curCy + R * 0.24 - lightShiftY * 0.6,
      R * 0.05,
      curCx + R * 0.12,
      curCy + R * 0.18,
      R * 0.98
    );
    sss.addColorStop(
      0,
      fever ? 'rgba(255, 245, 200, 0.78)' : stage >= 2 ? 'rgba(255, 255, 255, 0.56)' : 'rgba(255, 255, 255, 0.42)'
    );
    sss.addColorStop(0.45, fever ? 'rgba(247, 212, 120, 0.3)' : 'rgba(255, 255, 255, 0.15)');
    sss.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sss;
    ctx.fillRect(curCx - R * 2.2, curCy - R * 2.2, R * 4.4, R * 4.4);

    // Swirling nebula filaments
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 3; i++) {
      const ang = physics.time * (0.4 + i * 0.14) + i * 2.1;
      const fx = curCx + Math.cos(ang) * R * 0.26;
      const fy = curCy + Math.sin(ang * 1.1) * R * 0.24;
      const fil = ctx.createRadialGradient(fx, fy, 4, fx, fy, R * 0.72);
      fil.addColorStop(
        0,
        fever
          ? 'rgba(255, 242, 195, 0.36)'
          : i === 0
            ? 'rgba(255, 255, 255, 0.3)'
            : 'rgba(186, 214, 255, 0.24)'
      );
      fil.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = fil;
      ctx.beginPath();
      ctx.arc(fx, fy, R * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Parallax micro-bubbles
    for (const b of physics.bubbles) {
      const orbit = b.angle + physics.time * b.speed * 0.24;
      const dist = b.distRatio * R;
      const bx = curCx + Math.cos(orbit) * dist + physics.offsetX * (b.depth - 0.5) * 0.4;
      const by = curCy + Math.sin(orbit) * dist + physics.offsetY * (b.depth - 0.5) * 0.4;
      const r = b.size * (0.85 + Math.sin(physics.time * 2 + b.phase) * 0.15);

      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.15 + b.depth * 0.24})`;
      ctx.fill();

      if (r > 3.6) {
        ctx.beginPath();
        ctx.arc(bx - r * 0.32, by - r * 0.32, r * 0.32, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.fill();
      }
    }

    // Cached micro-grain texture
    if (this.grainPattern) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(curCx - R * 2.2, curCy - R * 2.2, R * 4.4, R * 4.4);
      ctx.restore();
    }

    // Primary curved softbox specular highlight
    ctx.save();
    ctx.translate(curCx - R * 0.32 + lightShiftX * 0.7, curCy - R * 0.38 + lightShiftY * 0.7);
    ctx.rotate(-0.62);
    const specGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, R * 0.44);
    specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    specGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.36)');
    specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = specGrad;
    ctx.scale(1.25, 0.56);
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Secondary crisp pinpoint glint
    ctx.beginPath();
    ctx.arc(
      curCx - R * 0.45 + lightShiftX * 0.5,
      curCy - R * 0.26 + lightShiftY * 0.5,
      R * 0.055,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fill();

    // Lower-right bounced floor caustic crescent
    ctx.save();
    ctx.translate(curCx + R * 0.28, curCy + R * 0.42);
    ctx.rotate(-0.52);
    const bounce = ctx.createRadialGradient(0, 0, 2, 0, 0, R * 0.44);
    bounce.addColorStop(0, 'rgba(255, 255, 255, 0.44)');
    bounce.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = bounce;
    ctx.scale(1.4, 0.38);
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (physics.hitFlash > 0.02) {
      ctx.fillStyle = `rgba(255, 255, 255, ${physics.hitFlash * 0.3})`;
      ctx.fillRect(curCx - R * 2.2, curCy - R * 2.2, R * 4.4, R * 4.4);
    }

    ctx.restore();

    // Fresnel glass rim outline
    this.traceSmoothGelPath(ctx, physics);
    const rimGrad = ctx.createLinearGradient(curCx - R, curCy - R, curCx + R, curCy + R);
    rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    rimGrad.addColorStop(0.5, fever ? 'rgba(255, 232, 160, 0.48)' : 'rgba(255, 255, 255, 0.28)');
    rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0.62)');
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.restore();
  }

  private drawStarCluster(ctx: CanvasRenderingContext2D, physics: NebulaGelPhysics): void {
    const active = physics.starCores.filter((c) => c.active);
    if (active.length === 0) return;

    ctx.save();
    // Delicate shimmering gold constellation link between active orbs
    if (active.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(active[0].x, active[0].y);
      for (let i = 1; i < active.length; i++) {
        ctx.lineTo(active[i].x, active[i].y);
      }
      ctx.strokeStyle = 'rgba(235, 190, 92, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const core of active) {
      const pulseScale = 1 + Math.sin(core.pulse) * 0.14;
      const r = core.radius * pulseScale;

      const glow = ctx.createRadialGradient(core.x, core.y, 2, core.x, core.y, r * 2.3);
      glow.addColorStop(0, 'rgba(255, 249, 224, 0.98)');
      glow.addColorStop(0.38, 'rgba(235, 190, 92, 0.72)');
      glow.addColorStop(1, 'rgba(235, 190, 92, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(core.x, core.y, r * 2.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(core.x, core.y);
      ctx.rotate(physics.time * 1.6);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const rad = i % 2 === 0 ? r * 0.72 : r * 0.24;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawShockRings(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const r of this.rings) {
      if (!r.active) continue;
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha * 0.68;
      ctx.lineWidth = r.lineWidth * (0.5 + alpha * 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const p of this.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      const rad = p.size * (0.45 + alpha * 0.65) * p.depth;
      ctx.globalAlpha = alpha * 0.92;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();

      if (p.glossy && rad > 2.5) {
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = alpha * 0.85;
        ctx.beginPath();
        ctx.arc(p.x - rad * 0.28, p.y - rad * 0.28, rad * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawFloaters(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontStack =
      '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Helvetica Neue", sans-serif';

    for (const f of this.floaters) {
      if (!f.active) continue;
      const progress = 1 - f.life / f.maxLife;
      const pop =
        progress < 0.18
          ? 0.65 + (progress / 0.18) * 0.48
          : 1.0 + Math.sin(progress * Math.PI) * 0.04;
      const alpha = progress > 0.65 ? Math.max(0, (1 - progress) / 0.35) : 1;

      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(f.scale * pop, f.scale * pop);
      ctx.globalAlpha = alpha;

      ctx.font = `700 22px ${fontStack}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);

      if (f.subtext) {
        ctx.font = `600 12px ${fontStack}`;
        ctx.lineWidth = 3;
        ctx.strokeText(f.subtext, 0, 19);
        ctx.fillStyle = f.color;
        ctx.fillText(f.subtext, 0, 19);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawAtmosphericEdges(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    physics: NebulaGelPhysics,
    opts: { fever: boolean; evolutionStage: EvolutionStage; lastFiveSec: boolean }
  ): void {
    if (
      opts.lastFiveSec ||
      opts.fever ||
      physics.legendaryBloom > 0.02 ||
      physics.hiddenPrism > 0.02
    ) {
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(physics.time * (opts.lastFiveSec ? 8.5 : 4.2));
      const edge = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.32,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72
      );
      edge.addColorStop(0, 'rgba(255,255,255,0)');

      if (physics.hiddenPrism > 0.02) {
        edge.addColorStop(1, `rgba(116, 154, 255, ${physics.hiddenPrism * 0.44})`);
      } else if (physics.legendaryBloom > 0.02) {
        edge.addColorStop(1, `rgba(218, 168, 62, ${physics.legendaryBloom * 0.4})`);
      } else if (opts.lastFiveSec) {
        edge.addColorStop(1, `rgba(214, 92, 68, ${0.12 + pulse * 0.14})`);
      } else if (opts.evolutionStage >= 4) {
        edge.addColorStop(1, `rgba(148, 114, 224, ${0.12 + pulse * 0.1})`);
      } else if (opts.fever) {
        edge.addColorStop(1, `rgba(218, 168, 62, ${0.1 + pulse * 0.09})`);
      }
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}
