/**
 * 32-node soft-body spring-mass elastic gel physics with volume preservation,
 * directional finger tether stretching, Pull Beacon targets, 3-orb Crystal Cluster,
 * viscous silk ribbon trail, and sim-level hitstop weight.
 */

export interface GelNode {
  angle: number;
  baseRadius: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
}

export interface InternalBubble {
  angle: number;
  distRatio: number;
  size: number;
  phase: number;
  speed: number;
  depth: number;
}

export interface StarCoreOrb {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  orbitDist: number;
  radius: number;
  pulse: number;
}

export interface PullBeacon {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  radius: number;
  hitRadius: number;
  spawnAnim: number; // 0..1 spring scale-in
  proximity: number; // 0..1 magnetic attraction glow
  isGolden: boolean;
  snapCount: number;
}

export interface TrailPoint {
  active: boolean;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  width: number;
}

export class NebulaGelPhysics {
  public readonly nodeCount = 32;
  public nodes: GelNode[] = [];
  public bubbles: InternalBubble[] = [];
  public starCores: StarCoreOrb[] = [];
  public trail: TrailPoint[] = [];
  private trailCursor = 0;

  public beacon: PullBeacon = {
    active: true,
    x: 260,
    y: 340,
    angle: -0.62,
    radius: 30,
    hitRadius: 64,
    spawnAnim: 1,
    proximity: 0,
    isGolden: false,
    snapCount: 0,
  };

  public viewW = 390;
  public viewH = 844;
  public cx = 195;
  public cy = 430;
  public baseRadius = 128;

  // Dynamic center drift (rubber-band follow)
  public offsetX = 0;
  public offsetY = 0;
  public velX = 0;
  public velY = 0;

  // Active tether / pointer state
  public pointerDown = false;
  public pointerX = 195;
  public pointerY = 430;
  public grabAngle = 0;
  public tension = 0; // 0..1.8+
  public time = 0;

  // Juice / hitstop / screen shake / flash
  public hitstop = 0;
  public trauma = 0;
  public hitFlash = 0;
  public legendaryBloom = 0;
  public hiddenPrism = 0;

  constructor(cx: number, cy: number, radius: number) {
    this.cx = cx;
    this.cy = cy;
    this.baseRadius = radius;
    this.initNodes();
    this.initBubbles();
    this.initStarCores();
    this.initTrail();
  }

  private initNodes(): void {
    this.nodes = [];
    for (let i = 0; i < this.nodeCount; i++) {
      const angle = (i / this.nodeCount) * Math.PI * 2;
      const x = this.cx + Math.cos(angle) * this.baseRadius;
      const y = this.cy + Math.sin(angle) * this.baseRadius;
      this.nodes.push({
        angle,
        baseRadius: this.baseRadius,
        x,
        y,
        vx: 0,
        vy: 0,
        targetX: x,
        targetY: y,
      });
    }
  }

  private initBubbles(): void {
    this.bubbles = [];
    for (let i = 0; i < 22; i++) {
      this.bubbles.push({
        angle: (i * 2.39996) % (Math.PI * 2),
        distRatio: 0.14 + ((i * 0.31) % 0.66),
        size: 2.2 + (i % 5) * 2.4,
        phase: i * 1.17,
        speed: 0.35 + (i % 4) * 0.18,
        depth: 0.25 + ((i * 0.19) % 0.75),
      });
    }
  }

  private initStarCores(): void {
    this.starCores = [];
    for (let i = 0; i < 3; i++) {
      this.starCores.push({
        active: false,
        x: this.cx,
        y: this.cy,
        angle: (i * Math.PI * 2) / 3,
        orbitDist: this.baseRadius * 0.88,
        radius: 15,
        pulse: i * 1.6,
      });
    }
  }

  private initTrail(): void {
    this.trail = [];
    for (let i = 0; i < 18; i++) {
      this.trail.push({
        active: false,
        x: 0,
        y: 0,
        life: 0,
        maxLife: 0.32,
        width: 14,
      });
    }
  }

  public resize(width: number, height: number): void {
    this.viewW = width;
    this.viewH = height;
    const newCx = width * 0.5;
    const newCy = width < 640 ? height * 0.465 : height * 0.5;
    // Slightly sleeker hero radius on narrow portrait so Pull Beacons sit comfortably inside thumb reach
    const minDim = Math.min(width, height);
    const portraitRadius = width < 640 ? width * 0.305 : Math.min(minDim * 0.24, 185);
    const newRadius = Math.max(92, Math.min(188, portraitRadius));

    const dx = newCx - this.cx;
    const dy = newCy - this.cy;
    this.cx = newCx;
    this.cy = newCy;
    this.baseRadius = newRadius;

    for (const n of this.nodes) {
      n.baseRadius = newRadius;
      n.x += dx;
      n.y += dy;
    }
    this.positionBeaconAtAngle(this.beacon.angle);
  }

  private normalizeAngle(a: number): number {
    let r = a % (Math.PI * 2);
    if (r > Math.PI) r -= Math.PI * 2;
    if (r < -Math.PI) r += Math.PI * 2;
    return r;
  }

  private positionBeaconAtAngle(angle: number): void {
    let safeAngle = this.normalizeAngle(angle);
    // Avoid bottom-center dead zone (around +PI/2) where the Greed Choice card & bottom bar sit
    if (safeAngle > 0.72 && safeAngle < 2.42) {
      safeAngle = safeAngle < Math.PI * 0.5 ? 0.62 : 2.52;
    }
    this.beacon.angle = safeAngle;
    const desiredDist = this.baseRadius * 1.46;
    const padX = Math.max(46, this.beacon.radius + 18);
    const padTop = 152;
    const padBottom = this.viewW < 640 ? 255 : 180;

    const rawX = this.cx + Math.cos(safeAngle) * desiredDist;
    const rawY = this.cy + Math.sin(safeAngle) * desiredDist;

    this.beacon.x = Math.max(padX, Math.min(this.viewW - padX, rawX));
    this.beacon.y = Math.max(padTop, Math.min(this.viewH - padBottom, rawY));
  }

  public resetBeacon(): void {
    this.beacon.active = true;
    this.beacon.snapCount = 0;
    this.beacon.isGolden = false;
    this.beacon.spawnAnim = 0.2;
    this.beacon.proximity = 0;
    // Start in an inviting upper-right thumb arc
    this.positionBeaconAtAngle(-0.52);
  }

  public advanceBeacon(): void {
    this.beacon.snapCount += 1;
    this.beacon.isGolden = this.beacon.snapCount % 4 === 3;
    this.beacon.spawnAnim = 0.05;
    this.beacon.proximity = 0;
    // Pick from curated wide-arc candidate angles in upper/left/right/lower-side zones (never behind bottom card)
    const cur = this.normalizeAngle(this.beacon.angle);
    const candidates = [-2.55, -2.05, -1.55, -1.05, -0.48, 0.28, 0.62, 2.52, 2.86];
    const farCandidates = candidates.filter((a) => {
      const diff = Math.abs(this.normalizeAngle(a - cur));
      return diff >= 1.55;
    });
    const pool = farCandidates.length > 0 ? farCandidates : candidates;
    const picked = pool[Math.floor(Math.random() * pool.length)] + (Math.random() - 0.5) * 0.16;
    this.positionBeaconAtAngle(picked);
  }

  public spawnStarCluster(): void {
    const startAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < this.starCores.length; i++) {
      const c = this.starCores[i];
      c.active = true;
      c.angle = startAngle + (i * Math.PI * 2) / this.starCores.length;
      c.orbitDist = this.baseRadius * 0.92;
      c.pulse = i * 1.4;
      c.x = this.cx + Math.cos(c.angle) * c.orbitDist;
      c.y = this.cy + Math.sin(c.angle) * c.orbitDist;
    }
  }

  public hasActiveStarCores(): boolean {
    return this.starCores.some((c) => c.active);
  }

  public clearStarCores(): void {
    for (const c of this.starCores) c.active = false;
  }

  public pushTrailPoint(x: number, y: number, width: number): void {
    const t = this.trail[this.trailCursor];
    this.trailCursor = (this.trailCursor + 1) % this.trail.length;
    t.active = true;
    t.x = x;
    t.y = y;
    t.maxLife = 0.3;
    t.life = t.maxLife;
    t.width = width;
  }

  public clearTrail(): void {
    for (const t of this.trail) t.active = false;
  }

  public onPointerDown(x: number, y: number): void {
    this.pointerDown = true;
    this.pointerX = x;
    this.pointerY = y;
    this.grabAngle = Math.atan2(y - (this.cy + this.offsetY), x - (this.cx + this.offsetX));
    this.applyRadialImpulse(x, y, 185);
    this.pushTrailPoint(x, y, 14);
  }

  public onPointerMove(x: number, y: number): void {
    const moveDist = Math.hypot(x - this.pointerX, y - this.pointerY);
    this.pointerX = x;
    this.pointerY = y;
    const centerX = this.cx + this.offsetX;
    const centerY = this.cy + this.offsetY;
    this.grabAngle = Math.atan2(y - centerY, x - centerX);
    if (moveDist > 8) {
      this.pushTrailPoint(x, y, Math.min(22, 10 + this.tension * 8));
    }
  }

  public onPointerUp(): number {
    const releasedTension = this.tension;
    this.pointerDown = false;
    if (releasedTension > 0.2) {
      const kick = Math.min(540, releasedTension * 390);
      this.velX -= Math.cos(this.grabAngle) * kick * 0.45;
      this.velY -= Math.sin(this.grabAngle) * kick * 0.45;
      for (const n of this.nodes) {
        const diff = angleDiff(n.angle, this.grabAngle);
        const w = Math.exp(-(diff * diff) / 0.55);
        n.vx -= Math.cos(this.grabAngle) * kick * w * 0.95;
        n.vy -= Math.sin(this.grabAngle) * kick * w * 0.95;
      }
      this.addTrauma(Math.min(0.48, releasedTension * 0.32));
    }
    return releasedTension;
  }

  public applyRadialImpulse(sourceX: number, sourceY: number, strength: number): void {
    for (const n of this.nodes) {
      const dx = n.x - sourceX;
      const dy = n.y - sourceY;
      const dist = Math.hypot(dx, dy) + 1;
      const influence = Math.max(0, 1 - dist / (this.baseRadius * 2.2));
      if (influence > 0) {
        const nx = dx / dist;
        const ny = dy / dist;
        n.vx -= nx * strength * influence;
        n.vy -= ny * strength * influence;
      }
    }
  }

  public triggerSnapRecoil(fromX: number, fromY: number, intensity = 320): void {
    const ang = Math.atan2(fromY - (this.cy + this.offsetY), fromX - (this.cx + this.offsetX));
    this.velX -= Math.cos(ang) * intensity * 0.52;
    this.velY -= Math.sin(ang) * intensity * 0.52;
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      const diff = angleDiff(n.angle, ang);
      const lobe = Math.exp(-(diff * diff) / 0.5);
      const ripple = Math.sin(i * 2.1 + this.time * 12) * 0.35;
      n.vx -= Math.cos(ang) * intensity * lobe * 1.15;
      n.vy -= Math.sin(ang) * intensity * lobe * 1.15;
      n.vx += Math.cos(n.angle) * intensity * 0.45 * ripple;
      n.vy += Math.sin(n.angle) * intensity * 0.45 * ripple;
    }
    this.hitFlash = Math.min(1, this.hitFlash + 0.85);
    this.hitstop = Math.max(this.hitstop, 0.032);
  }

  public triggerBurstWave(intensity: number): void {
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      const wobble = 1 + Math.sin(i * 1.9 + this.time * 9) * 0.38;
      n.vx += Math.cos(n.angle) * intensity * wobble;
      n.vy += Math.sin(n.angle) * intensity * wobble;
    }
    this.hitFlash = Math.min(1, this.hitFlash + 0.78);
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  public step(dt: number, swirlSpeed: number, fever: boolean): void {
    const safeDt = Math.min(dt, 0.05);

    // Decay transient juice & hitstop in real time
    this.trauma = Math.max(0, this.trauma - safeDt * 1.85);
    this.hitFlash = Math.max(0, this.hitFlash - safeDt * 4.0);
    this.legendaryBloom = Math.max(0, this.legendaryBloom - safeDt * 1.05);
    this.hiddenPrism = Math.max(0, this.hiddenPrism - safeDt * 0.72);

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - safeDt);
      return;
    }

    this.time += safeDt;

    // Trail decay
    for (const t of this.trail) {
      if (!t.active) continue;
      t.life -= safeDt;
      if (t.life <= 0) t.active = false;
    }

    // Pull Beacon spring animation & magnetic proximity glow
    if (this.beacon.active) {
      this.beacon.spawnAnim += (1 - this.beacon.spawnAnim) * Math.min(1, safeDt * 11);
      if (this.pointerDown) {
        const d = Math.hypot(this.pointerX - this.beacon.x, this.pointerY - this.beacon.y);
        const targetProx = Math.max(0, 1 - d / (this.baseRadius * 1.75));
        this.beacon.proximity += (targetProx - this.beacon.proximity) * Math.min(1, safeDt * 14);
      } else {
        this.beacon.proximity += (0 - this.beacon.proximity) * Math.min(1, safeDt * 8);
      }
    }

    // Subtle idle levitation & breathing
    const breathAmp = fever ? 6.0 : 3.4;
    const idleBobY = Math.sin(this.time * 1.55) * 4.5;
    const idleBobX = Math.cos(this.time * 1.05) * 2.2;

    let targetOffsetX = idleBobX;
    let targetOffsetY = idleBobY;

    if (this.pointerDown) {
      const rawDx = this.pointerX - this.cx;
      const rawDy = this.pointerY - this.cy;
      const rawDist = Math.hypot(rawDx, rawDy);
      const maxCenterDrift = this.baseRadius * 0.36;
      const clampedDrift = Math.min(maxCenterDrift, rawDist * 0.22);
      const ang = Math.atan2(rawDy, rawDx);
      targetOffsetX += Math.cos(ang) * clampedDrift;
      targetOffsetY += Math.sin(ang) * clampedDrift;
      this.tension = Math.min(1.85, rawDist / (this.baseRadius * 1.15));
    } else {
      this.tension = Math.max(0, this.tension - safeDt * 4.5);
    }

    // Center damped spring (snappy Apple overshoot)
    const centerK = 155;
    const centerDamp = 13.5;
    this.velX += ((targetOffsetX - this.offsetX) * centerK - this.velX * centerDamp) * safeDt;
    this.velY += ((targetOffsetY - this.offsetY) * centerK - this.velY * centerDamp) * safeDt;
    this.offsetX += this.velX * safeDt;
    this.offsetY += this.velY * safeDt;

    const curCx = this.cx + this.offsetX;
    const curCy = this.cy + this.offsetY;

    // Soft-body contour nodes with dramatic volume-preserving stretch toward finger
    const pullVecX = this.pointerDown ? this.pointerX - curCx : 0;
    const pullVecY = this.pointerDown ? this.pointerY - curCy : 0;
    const pullDist = Math.hypot(pullVecX, pullVecY);
    const maxPullStretch = this.baseRadius * 1.28;
    const effectiveStretch = this.pointerDown
      ? Math.min(maxPullStretch, Math.max(0, pullDist - this.baseRadius * 0.16) * 0.84)
      : 0;

    // Micro-vibration when stretched taut right near the snap threshold!
    const jitterAmp = this.pointerDown && this.tension > 0.85 ? (this.tension - 0.85) * 2.8 : 0;

    const kSpring = 188;
    const damping = 10.6;

    for (let i = 0; i < this.nodeCount; i++) {
      const n = this.nodes[i];
      const organicWave =
        Math.sin(n.angle * 3 + this.time * 2.2 * swirlSpeed) * breathAmp +
        Math.cos(n.angle * 5 - this.time * 1.7 * swirlSpeed) * (breathAmp * 0.45);

      let radius = this.baseRadius + organicWave;

      if (this.pointerDown && effectiveStretch > 1) {
        const diff = angleDiff(n.angle, this.grabAngle);
        const absDiff = Math.abs(diff);
        const stretchWeight = Math.exp(-(absDiff * absDiff) / 0.36);
        const waistWeight = Math.exp(-Math.pow(absDiff - Math.PI * 0.55, 2) / 0.38);
        const tautBuzz = jitterAmp * Math.sin(this.time * 58 + i * 2.3) * stretchWeight;
        radius += effectiveStretch * stretchWeight - effectiveStretch * 0.28 * waistWeight + tautBuzz;
      }

      n.targetX = curCx + Math.cos(n.angle) * radius;
      n.targetY = curCy + Math.sin(n.angle) * radius;

      const fx = (n.targetX - n.x) * kSpring;
      const fy = (n.targetY - n.y) * kSpring;
      n.vx += (fx - n.vx * damping) * safeDt;
      n.vy += (fy - n.vy * damping) * safeDt;
    }

    const coupling = 0.22;
    for (let i = 0; i < this.nodeCount; i++) {
      const prev = this.nodes[(i - 1 + this.nodeCount) % this.nodeCount];
      const curr = this.nodes[i];
      const next = this.nodes[(i + 1) % this.nodeCount];
      curr.vx += ((prev.vx + next.vx) * 0.5 - curr.vx) * coupling;
      curr.vy += ((prev.vy + next.vy) * 0.5 - curr.vy) * coupling;
    }

    for (const n of this.nodes) {
      n.x += n.vx * safeDt;
      n.y += n.vy * safeDt;
    }

    // Orbiting 3-orb Star Core Crystal Cluster
    for (const core of this.starCores) {
      if (!core.active) continue;
      core.angle += safeDt * (1.15 * swirlSpeed);
      core.pulse += safeDt * 4.8;
      core.x = curCx + Math.cos(core.angle) * core.orbitDist;
      core.y = curCy + Math.sin(core.angle) * core.orbitDist;
    }
  }
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
