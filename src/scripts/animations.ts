import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

/**
 * Scroll motion, driven by data attributes in the markup:
 *
 *   data-title       heading rises line by line from behind a mask
 *   data-rise        short text fades up
 *   data-group       children arrive one after another
 *   data-read        words light up as the reader scrolls through them
 *   data-timeline    rail fills and years switch on
 *   data-build       the word BUILD: letters react to the cursor
 *   data-tilt        project screenshot leans towards the cursor
 *   data-spotlight   card borders light up around the cursor
 *
 * Nothing here is needed to read the page: with reduced motion, or without
 * JS, everything is simply in place.
 */

const EASE = 'expo.out';

const all = <T extends HTMLElement>(selector: string, root: ParentNode = document) =>
  gsap.utils.toArray<T>(root.querySelectorAll<T>(selector));

/** Bring elements in, then hand them back to CSS so their hover states work. */
function reveal(targets: Element[], trigger: Element, vars: gsap.TweenVars = {}) {
  targets.forEach((el) => el.classList.add('is-revealing'));
  gsap.from(targets, {
    y: 36,
    opacity: 0,
    duration: 1.1,
    stagger: 0.08,
    ease: EASE,
    clearProps: 'transform,opacity',
    onComplete: () => targets.forEach((el) => el.classList.remove('is-revealing')),
    scrollTrigger: { trigger, start: 'top 86%', once: true },
    ...vars,
  });
}

function titles() {
  all('[data-title], .project-title').forEach((title) => {
    SplitText.create(title, {
      type: 'lines',
      mask: 'lines',
      linesClass: 'reveal-line',
      autoSplit: true,
      onSplit: (split) =>
        gsap.from(split.lines, {
          yPercent: 110,
          duration: 1.2,
          stagger: 0.1,
          ease: EASE,
          onComplete: () => split.revert(),
          scrollTrigger: { trigger: title, start: 'top 88%', once: true },
        }),
    });
  });
}

function hero() {
  const section = document.querySelector('#hero');
  if (!section) return;

  const leaving = { trigger: section, start: 'top top', end: 'bottom top', scrub: true };

  // Letters lift off at different speeds; the photo sinks behind them
  gsap.fromTo('#hero .hero-word', { y: 0 }, { y: -40, ease: 'none', scrollTrigger: leaving });
  gsap.fromTo(
    '#hero .hero-content-container',
    { opacity: 1 },
    { opacity: 0, ease: 'none', scrollTrigger: { ...leaving, start: '25% top', end: '75% top' } }
  );
  gsap.fromTo(
    '.hero-media-parallax',
    { yPercent: 0, scale: 1 },
    { yPercent: 6, scale: 1.08, ease: 'none', scrollTrigger: leaving }
  );
}

function statement() {
  all('[data-read]').forEach((el) => {
    const highlight = el.querySelector('.text-highlight');
    const { words } = SplitText.create(el, { type: 'words' });
    const tl = gsap.timeline({
      scrollTrigger: { trigger: el, start: 'top 82%', end: 'top 34%', scrub: 0.6 },
    });
    tl.fromTo(words, { opacity: 0.14 }, { opacity: 1, stagger: 0.12, duration: 0.4, ease: 'none' });
    if (highlight) tl.fromTo(highlight, { '--u': 0 }, { '--u': 1, duration: 0.6, ease: 'none' }, '-=0.2');
  });
}

function groups() {
  all('[data-group]').forEach((group) => reveal([...group.children], group));
  all('[data-rise]').forEach((el) => reveal([el], el, { y: 20, delay: 0.12 }));

  // Hairlines above the three pillars draw from the left
  const pillars = all('.pillar-item');
  if (pillars.length) {
    gsap.fromTo(
      pillars,
      { '--line': 0 },
      {
        '--line': 1,
        duration: 1.5,
        stagger: 0.14,
        ease: 'expo.inOut',
        scrollTrigger: { trigger: pillars[0], start: 'top 86%', once: true },
      }
    );
  }
}

function projects() {
  all('.project-story-item').forEach((item) => {
    const card = item.querySelector<HTMLElement>('.project-media-card')!;
    const frame = item.querySelector<HTMLElement>('.media-real-image-container')!;
    const image = item.querySelector<HTMLElement>('.project-showcase-img')!;
    const details = item.querySelector<HTMLElement>('.project-details')!;
    const reversed = item.classList.contains('is-reversed');

    // The screenshot is uncovered from its outer edge while it settles back
    image.classList.add('is-revealing');
    gsap
      .timeline({
        scrollTrigger: { trigger: card, start: 'top 80%', once: true },
        onComplete: () => image.classList.remove('is-revealing'),
      })
      .from(card, { opacity: 0, duration: 0.6, ease: 'none', clearProps: 'opacity' })
      .fromTo(
        frame,
        { clipPath: reversed ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)' },
        { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'expo.inOut', clearProps: 'clipPath' },
        0
      )
      .fromTo(image, { scale: 1.22 }, { scale: 1, duration: 1.8, ease: EASE, clearProps: 'transform' }, 0.25);

    reveal(
      [...details.children].filter((el) => !el.matches('.project-title')),
      details,
      { y: 22, stagger: 0.07, delay: 0.1 }
    );
  });
}

/** Two-column layout only: the screenshot drifts slightly against the text. */
function projectDepth() {
  all('.project-story-item').forEach((item) => {
    gsap.fromTo(
      item.querySelector('.project-media-card'),
      { y: 34 },
      { y: -34, ease: 'none', scrollTrigger: { trigger: item, start: 'top bottom', end: 'bottom top', scrub: 0.5 } }
    );
  });
}

function timeline() {
  const el = document.querySelector<HTMLElement>('[data-timeline]');
  if (!el) return;

  gsap.fromTo(
    el,
    { '--progress': 0 },
    { '--progress': 1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 62%', end: 'bottom 62%', scrub: 0.4 } }
  );

  all('.timeline-row', el).forEach((row) => {
    row.classList.add('is-ahead');
    ScrollTrigger.create({
      trigger: row,
      start: 'top 60%',
      onEnter: () => row.classList.remove('is-ahead'),
      onLeaveBack: () => row.classList.add('is-ahead'),
    });
    reveal([row.querySelector('.timeline-period')!, row.querySelector('.timeline-main')!], row, { y: 24 });
  });
}

function closingWord() {
  const word = document.querySelector<HTMLElement>('[data-build="scroll"]');
  if (!word) return;

  // Same build as the hero, so the page ends where it started
  gsap.fromTo(
    all('.build-letter', word),
    { yPercent: 100, clipPath: 'inset(0% -10% 100% -10%)' },
    {
      yPercent: 0,
      clipPath: 'inset(-10% -10% -10% -10%)',
      duration: 1.2,
      stagger: 0.09,
      ease: EASE,
      clearProps: 'transform,clipPath',
      scrollTrigger: { trigger: word, start: 'top 86%', once: true },
    }
  );
}

// ---------------------------------------------------------------------------
// Cursor effects: mouse and trackpad only
// ---------------------------------------------------------------------------

function cursorWord(word: HTMLElement, signal: AbortSignal) {
  const letters = all('.build-letter', word);
  const setters = letters.map((l) => gsap.quickTo(l, '--h', { duration: 0.55, ease: 'power3.out' }));
  const area = word.closest('section')!;
  let boxes: { x: number; y: number; reach: number }[] = [];

  // Measured at rest and on entry only: weight changes would move the target
  const measure = () => {
    boxes = letters.map((l) => {
      const r = l.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 + window.scrollY, reach: r.height * 1.15 };
    });
  };
  area.addEventListener('pointerenter', measure, { signal });
  window.addEventListener('resize', measure, { signal });

  area.addEventListener(
    'pointermove',
    (e) => {
      if (!boxes.length) measure();
      boxes.forEach((b, i) => {
        const near = 1 - Math.min(1, Math.hypot(e.clientX - b.x, e.clientY + window.scrollY - b.y) / b.reach);
        setters[i](near * near * (3 - 2 * near));
      });
    },
    { signal, passive: true }
  );
  area.addEventListener('pointerleave', () => setters.forEach((set) => set(0)), { signal });
}

function tilt(el: HTMLElement, signal: AbortSignal) {
  el.parentElement!.addEventListener(
    'pointermove',
    (e) => {
      const r = el.parentElement!.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--ry', `${(x - 0.5) * 7}deg`);
      el.style.setProperty('--rx', `${(0.5 - y) * 6}deg`);
      el.style.setProperty('--gx', `${x * 100}%`);
      el.style.setProperty('--gy', `${y * 100}%`);
    },
    { signal, passive: true }
  );
  el.parentElement!.addEventListener(
    'pointerleave',
    () => ['--rx', '--ry'].forEach((p) => el.style.removeProperty(p)),
    { signal }
  );
}

function spotlight(group: HTMLElement, signal: AbortSignal) {
  const cards = all('.spot', group);
  group.addEventListener(
    'pointermove',
    (e) => {
      const rects = cards.map((c) => c.getBoundingClientRect());
      cards.forEach((card, i) => {
        card.style.setProperty('--mx', `${e.clientX - rects[i].left}px`);
        card.style.setProperty('--my', `${e.clientY - rects[i].top}px`);
      });
    },
    { signal, passive: true }
  );
}

export function initAnimations() {
  const mm = gsap.matchMedia();
  const motion = '(prefers-reduced-motion: no-preference)';

  mm.add(motion, () => {
    hero();
    statement();
    titles();
    groups();
    projects();
    timeline();
    closingWord();
  });

  mm.add(`${motion} and (min-width: 981px)`, projectDepth);

  mm.add(`${motion} and (hover: hover) and (pointer: fine)`, () => {
    const stop = new AbortController();
    all('[data-build]').forEach((el) => cursorWord(el, stop.signal));
    all('[data-tilt]').forEach((el) => tilt(el, stop.signal));
    all('[data-spotlight]').forEach((el) => spotlight(el, stop.signal));
    return () => stop.abort();
  });

  document.fonts.ready.then(() => ScrollTrigger.refresh());
}
