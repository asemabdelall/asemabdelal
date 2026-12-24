/**
 * About: a pinned story told on one canvas.
 *
 * Each chapter's picture is cut into tiles. Moving to another chapter breaks
 * every tile down into big pixels, swaps it, and sharpens it again, so the
 * pictures look built rather than faded. Tiles under the cursor crumble too.
 *
 * Without JS, with reduced motion, or on very short screens, the section
 * stays a plain list of chapters.
 */

const TILES = 12;
/** Pixels per tile side, from coarse to fine. Finer than the last = the photo itself. */
const LEVELS = [1, 2, 4, 8, 16];
const DURATION = 1150;
/** Share of the transition each tile spends changing; the rest is the ripple. */
const TILE_SPAN = 0.55;

type Picture = { full: HTMLImageElement; mips: HTMLCanvasElement[] };

async function loadPicture(src: string): Promise<Picture> {
  const full = new Image();
  full.src = src;
  await full.decode();
  // Halve step by step: averages colours properly in every browser
  const mips: HTMLCanvasElement[] = [];
  let from: CanvasImageSource = full;
  for (const level of [...LEVELS].reverse()) {
    const c = document.createElement('canvas');
    c.width = c.height = TILES * level;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, c.width, c.height);
    mips.unshift(c);
    from = c;
  }
  return { full, mips };
}

class PixelScreen {
  private ctx: CanvasRenderingContext2D;
  private pictures: (Picture | undefined)[] = [];
  private from = -1;
  private to = -1;
  private started = 0;
  private raf = 0;
  private last = 0;
  private delays: number[] = [];
  private heat = new Float32Array(TILES * TILES);
  private pointer: { x: number; y: number } | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    // The change ripples up from the bottom-left corner, with some disorder
    for (let y = 0; y < TILES; y++) {
      for (let x = 0; x < TILES; x++) {
        const wave = (x + (TILES - 1 - y)) / (2 * (TILES - 1));
        this.delays.push((wave * 0.6 + Math.random() * 0.4) * (1 - TILE_SPAN));
      }
    }
    new ResizeObserver(() => {
      const size = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio));
      if (size && size !== canvas.width) {
        canvas.width = canvas.height = size;
        this.wake();
      }
    }).observe(canvas);
  }

  async load(sources: string[]) {
    await Promise.all(
      sources.map(async (src, i) => {
        this.pictures[i] = await loadPicture(src).catch(() => undefined);
        // The picture on show arrived late: build it now
        if (i === this.to) this.started = performance.now();
        this.wake();
      })
    );
  }

  show(index: number) {
    if (index === this.to) return;
    this.from = this.to;
    this.to = index;
    this.started = performance.now();
    this.wake();
  }

  point(e: PointerEvent | null) {
    if (!e) this.pointer = null;
    else {
      const r = this.canvas.getBoundingClientRect();
      this.pointer = { x: ((e.clientX - r.left) / r.width) * TILES, y: ((e.clientY - r.top) / r.height) * TILES };
    }
    this.wake();
  }

  private wake() {
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  private frame = (now: number) => {
    const { ctx, canvas } = this;
    const dt = Math.min(50, now - this.last);
    this.last = now;
    const progress = Math.max(0, (now - this.started) / DURATION);
    let busy = progress < 1;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < TILES * TILES; i++) {
      const x = i % TILES;
      const y = (i / TILES) | 0;

      const near = this.pointer ? Math.hypot(this.pointer.x - x - 0.5, this.pointer.y - y - 0.5) : 99;
      const target = Math.max(0, 1 - near / 2.6);
      const heat = this.heat[i];
      this.heat[i] = target > heat ? target : Math.max(target, heat - dt / 700);
      if (this.heat[i] !== target) busy = true;

      const t = Math.min(1, Math.max(0, (progress - this.delays[i]) / TILE_SPAN));
      const picture = this.pictures[t < 0.5 ? this.from : this.to];
      if (!picture) continue;
      // 0 = one flat colour per tile, 1 = fully sharp
      const sharp = Math.min(t < 0.5 ? 1 - t * 2 : t * 2 - 1, 1 - this.heat[i] * 0.72);
      this.tile(picture, x, y, sharp);
    }

    this.raf = busy ? requestAnimationFrame(this.frame) : 0;
  };

  private tile(picture: Picture, x: number, y: number, sharp: number) {
    const { ctx, canvas } = this;
    const edge = (n: number) => Math.round((n * canvas.width) / TILES);
    const dx = edge(x);
    const dy = edge(y);
    const w = edge(x + 1) - dx;
    const h = edge(y + 1) - dy;
    const level = Math.floor(sharp * LEVELS.length);

    if (level >= LEVELS.length) {
      const s = picture.full.naturalWidth / TILES;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(picture.full, x * s, y * s, s, s, dx, dy, w, h);
    } else {
      const s = LEVELS[level];
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(picture.mips[level], x * s, y * s, s, s, dx, dy, w, h);
    }
  }
}

export function initStory() {
  const story = document.querySelector<HTMLElement>('[data-story]');
  if (!story) return;

  const chapters = [...story.querySelectorAll<HTMLElement>('.chapter')];
  const steps = [...story.querySelectorAll<HTMLButtonElement>('.story-step')];
  const images = chapters.map((c) => c.querySelector<HTMLImageElement>('.chapter-image')!);
  const caption = story.querySelector<HTMLElement>('.story-caption')!;
  const canvas = story.querySelector<HTMLCanvasElement>('.story-canvas')!;
  const roomy = window.matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 600px)');

  let screen: PixelScreen | undefined;
  let current = -1;

  const stem = (i: number) => chapters[i]?.dataset.stem;

  const go = (index: number) => {
    if (index === current) return;
    const kept = stem(index) === stem(current);
    chapters.forEach((c, i) => {
      c.classList.toggle('keeps-stem', kept && (i === index || i === current));
      c.classList.toggle('is-current', i === index);
      c.classList.toggle('is-past', i < index);
    });
    steps.forEach((s, i) => {
      s.classList.toggle('is-on', i === index);
      s.classList.toggle('is-done', i < index);
      s.toggleAttribute('aria-current', i === index);
    });
    caption.textContent = images[index].dataset.caption ?? '';
    screen?.show(index);
    current = index;
  };

  const stepHeight = () => (story.offsetHeight - window.innerHeight) / chapters.length;
  const top = () => story.getBoundingClientRect().top + window.scrollY;

  const onScroll = () => {
    if (!story.classList.contains('is-staged')) return;
    const at = Math.floor((window.scrollY - top()) / stepHeight() + 0.02);
    go(Math.min(chapters.length - 1, Math.max(0, at)));
  };

  const jump = (i: number) => window.scrollTo({ top: top() + stepHeight() * (i + 0.35) });
  steps.forEach((s, i) => s.addEventListener('click', () => jump(i)));
  // Tabbing to a link inside a chapter that is not on stage brings it on
  chapters.forEach((c, i) => c.addEventListener('focusin', () => i !== current && roomy.matches && jump(i)));

  const layout = () => {
    story.classList.toggle('is-staged', roomy.matches);
    if (!roomy.matches) return;
    if (!screen) {
      screen = new PixelScreen(canvas);
      canvas.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && screen!.point(e));
      canvas.addEventListener('pointerleave', () => screen!.point(null));
      // Build the portrait when the reader gets here, not before
      new IntersectionObserver((entries, io) => {
        if (!entries[0].isIntersecting) return;
        io.disconnect();
        screen!.load(images.map((img) => img.src));
      }, { rootMargin: '0px 0px -20% 0px' }).observe(story);
    }
    onScroll();
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  roomy.addEventListener('change', layout);
  layout();
}
