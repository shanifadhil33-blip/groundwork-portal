import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('next/font/local', () => ({ default: () => ({ variable: 'landing-display' }) }));
import Landing from '../app/page';
import { shouldUse3D, type LandingCapabilities } from '../lib/landing/capabilities';
it('renders accessible landing copy, hero and reveal actions, and legal footer on the server', () => {
  const html = renderToStaticMarkup(<Landing />);
  expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  for (const section of ['lx-hero', 'lx-finale']) {
    const content = html.split(`<section class="${section}"`)[1].split('</section>')[0];
    expect(content).toContain('href="/demo"'); expect(content).toContain('href="/sign-in"');
  }
  const footer = html.split('<footer')[1];
  expect(footer).toContain('href="/privacy"'); expect(footer).toContain('href="/terms"');
  expect(footer).not.toMatch(/portfolio|fictional/i);
  expect(html).toContain('lx-seq-poster'); expect(html).toContain('Skip to content');
  expect(html).not.toMatch(/Sparkles|✨|🚀/i);
});
const desktop: LandingCapabilities = { reducedMotion: false, smallScreen: false, coarsePointer: false, hardwareConcurrency: 8, deviceMemory: 8, saveData: false, webgl: true };
describe('3D eligibility', () => {
  it('allows capable desktops including browsers without optional memory hints', () => {
    expect(shouldUse3D(desktop)).toBe(true);
    expect(shouldUse3D({ ...desktop, deviceMemory: undefined, hardwareConcurrency: undefined })).toBe(true);
  });
  it.each([
    { reducedMotion: true }, { smallScreen: true }, { coarsePointer: true },
    { hardwareConcurrency: 4 }, { deviceMemory: 4 }, { saveData: true }, { webgl: false },
  ])('keeps the SVG fallback for %j', hint => expect(shouldUse3D({ ...desktop, ...hint })).toBe(false));
});

// These tests are intentionally independent of the portal/database.
import { readFileSync, statSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { DEFAULT_HERO, heroBootstrap, selectHero, shouldLoadHeroVideo } from '../lib/landing/hero';

describe('static hero variants', () => {
  it.each([
    ['', DEFAULT_HERO], ['?hero=code', 'code'], ['?hero=media', 'media'],
    ['?utm_source=test&hero=media', 'media'], ['?hero=unknown', DEFAULT_HERO],
    ['?hero=%3Cscript%3E', DEFAULT_HERO],
  ])('selects %s on the client, including the before-paint bootstrap', (search, expected) => {
    expect(selectHero(search)).toBe(expected);
    const root = { dataset: { hero: DEFAULT_HERO } };
    runInNewContext(heroBootstrap, { document: { currentScript: { parentElement: root } }, location: { search }, URLSearchParams });
    expect(root.dataset.hero).toBe(expected);
  });
  it('keeps the route server rendered with one illustration and all sections in order', () => {
    const html = renderToStaticMarkup(<Landing />);
    expect(html).toContain(`data-hero="${DEFAULT_HERO}"`);
    expect(html.match(/class="lx-seq-poster" data-tone="light"/g)).toHaveLength(1); expect(html.match(/class="lx-seq-poster" data-tone="dark"/g)).toHaveLength(1);
    expect(html.match(/class="lx-seq-canvas"/g)).toHaveLength(1);
    expect(html).not.toMatch(/lx-building|lx-floor|<svg[^>]*viewBox="90 70/);
    const copy = ['Run every job', 'A request becomes a plan.', 'Requests come in', 'Your team schedules and works them', 'Clients see progress', 'Screen recording of the demo', 'Speak in your own words.', 'Every job,', 'Privacy'];
    const positions = copy.map(text => html.indexOf(text));
    expect(positions.every(index => index >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    const page = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
    expect(page).not.toMatch(/searchParams|useSearchParams/);
  });
  it('renders dimensioned responsive posters and defers every video source', () => {
    const html = renderToStaticMarkup(<Landing />);
    expect(html).toMatch(/<img[^>]*width="1600"[^>]*height="1066"[^>]*alt=""/);
    expect(html).toContain('/landing/building-800.webp 800w, /landing/building-1600.webp 1600w');
    expect(html).toMatch(/<video[^>]*width="1280"[^>]*height="854"[^>]*muted=""[^>]*playsInline=""[^>]*preload="none"[^>]*aria-hidden="true"/);
    // The building video's sources stay deferred until it is needed.
    expect(html.split('<div class="lx-media"')[1].split('</video>')[0]).not.toMatch(/<source[^>]*\ssrc=/);
    expect(html).not.toContain('/landing/src/');
    for (const width of [720, 1280]) for (const format of ['mp4', 'webm']) {
      const path = `/landing/building-${width}.${format}`;
      expect(html).toContain(`data-src="${path}"`);
      expect(statSync(new URL(`../public${path}`, import.meta.url)).size).toBeLessThanOrEqual(900_000);
    }
    for (const width of [800, 1600]) {
      expect(statSync(new URL(`../public/landing/building-${width}.webp`, import.meta.url)).size).toBeLessThanOrEqual(120_000);
    }
  });
});

describe('scroll and motion fallbacks', () => {
  it('loads media only near the viewport, with motion allowed and data saving off', () => {
    expect(shouldLoadHeroVideo('media', false, false, true)).toBe(true);
    expect(shouldLoadHeroVideo('code', false, false, true)).toBe(false);
    expect(shouldLoadHeroVideo('media', true, false, true)).toBe(false);
    expect(shouldLoadHeroVideo('media', false, true, true)).toBe(false);
    expect(shouldLoadHeroVideo('media', false, false, false)).toBe(false);
  });
});

it('positions the product as real: no portfolio or fictional wording on the landing, sign in and footer, and no scroll cue', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['app/page.tsx', 'app/(public)/sign-in/page.tsx', 'components/public/chrome.tsx', 'components/public/terms-notice.tsx', 'lib/ui/privacy-notice.ts', 'lib/terms-notice-ar.tsx', 'lib/privacy-notice-ar.ts']) {
    const src = readFileSync(f, 'utf8');
    expect(src, f).not.toMatch(/portfolio|fictional/i);
  }
  expect(readFileSync('app/page.tsx', 'utf8')).not.toContain('lx-scroll');
});

import { FRAME_COUNT, SEQ_START, fitFrame, frameIndex, frameSrc, loadOrder, nearestLoaded, phoneCurve, blendFrames, frameFloat } from '../lib/landing/sequence';
describe('pre-rendered building sequence for phones', () => {
  it('server renders a dimensioned first-frame poster and the canvas', () => {
    const html = renderToStaticMarkup(<Landing />);
    expect(html).toMatch(/<picture class="lx-seq-pic" data-tone="light"><source type="image\/avif" srcSet="\/landing\/seq-light\/f000\.avif"\/><img class="lx-seq-poster" data-tone="light" src="\/landing\/seq-light\/f000\.webp" width="900" height="1250" alt=""/);
    expect(html).toMatch(/<picture class="lx-seq-pic" data-tone="dark"><source type="image\/avif" srcSet="\/landing\/seq\/f000\.avif"\/><img class="lx-seq-poster" data-tone="dark" src="\/landing\/seq\/f000\.webp" width="900" height="1250" alt=""/);
  });
  it('ships every frame within the byte budget', () => {
    // Each device loads only one tone, so the budget holds per tone.
    for (const tone of ['light', 'dark'] as const) for (const [format, each, budget] of [['avif', 25_000, 1_500_000], ['webp', 30_000, 2_000_000]] as const) {
      let total = 0;
      for (let i = 0; i < FRAME_COUNT; i++) {
        const size = statSync(new URL(`../public${frameSrc(i, format, tone)}`, import.meta.url)).size;
        expect(size).toBeLessThanOrEqual(each); total += size;
      }
      expect(total).toBeLessThanOrEqual(budget);
    }
  });
  it('maps progress to frames and falls back to the nearest loaded frame', () => {
    expect(frameIndex(0)).toBe(0); expect(frameIndex(SEQ_START)).toBe(0); expect(frameIndex(1)).toBe(119); expect([59, 60]).toContain(frameIndex(SEQ_START + (1 - SEQ_START) / 2)); expect(frameIndex(2)).toBe(119);
    const loaded = new Array(120).fill(false); expect(nearestLoaded(50, loaded)).toBe(-1);
    loaded[0] = loaded[56] = true; expect(nearestLoaded(50, loaded)).toBe(56); expect(nearestLoaded(20, loaded)).toBe(0);
    loaded[44] = true; expect(nearestLoaded(50, loaded)).toBe(44);
  });
  it('loads coarse to fine and covers every frame once', () => {
    const order = loadOrder(); expect(order.slice(0, 4)).toEqual([0, 119, 4, 8]);
    // The assembly frames (what the first scroll reaches) all load before any later frame except the last.
    expect(order.slice(2, 41).every(i => i <= 40)).toBe(true);
    expect(new Set(order).size).toBe(120); expect(order).toHaveLength(120);
  });
  it('maps phone scroll through one continuous, strictly rising curve with no holds', () => {
    expect(phoneCurve(0)).toBe(0); expect(phoneCurve(1)).toBe(1);
    let previous = -1, minSlope = Infinity;
    for (let i = 0; i <= 1000; i++) {
      const value = phoneCurve(i / 1000);
      expect(value).toBeGreaterThan(previous);
      if (i) minSlope = Math.min(minSlope, (value - previous) * 1000);
      previous = value;
    }
    expect(minSlope).toBeGreaterThanOrEqual(.25);
  });
  it('starts the assembly on the first scroll at an even pace and keeps the lighting timing exactly', () => {
    const lit = (x: number) => .25 * x + .75 * Math.pow(x, 2.2), light = (.33 - SEQ_START) / (1 - SEQ_START);
    const slope = (t: number) => (phoneCurve(t + 1e-4) - phoneCurve(t)) / 1e-4;
    // Twice the v8 start speed from the first pixel, and the same speed all through the floors.
    expect(slope(0)).toBeGreaterThan(.5); expect(Math.abs(slope(.05) - slope(.3))).toBeLessThan(1e-6);
    // Lighting: identical to v8 from the moment the first band lights.
    for (let t = .49; t <= 1; t += .01) if (lit(t) >= light) expect(phoneCurve(t)).toBe(lit(t));
    // The hand over is smooth: no jump in value or speed anywhere.
    for (let i = 1; i < 1000; i++) expect(Math.abs(slope(i / 1000) - slope((i - 1) / 1000))).toBeLessThan(.02);
  });
  it('crossfades neighbouring frames', () => {
    const loaded = new Array(120).fill(false); expect(blendFrames(10.4, loaded)).toBeNull();
    loaded[10] = loaded[11] = true; expect(blendFrames(10.4, loaded)).toEqual({ base: 10, over: 11, mix: expect.closeTo(.4) });
    loaded[11] = false; expect(blendFrames(10.6, loaded)).toEqual({ base: 10, over: 10, mix: 0 });
    loaded[119] = true; expect(blendFrames(119, loaded)).toEqual({ base: 119, over: 119, mix: 0 });
  });
  it('fits frames as cover or contain', () => {
    expect(fitFrame(900, 1250, 'cover')).toEqual({ x: 0, y: 0, width: 900, height: 1250 });
    const cover = fitFrame(390, 400, 'cover', .55); expect(cover.width).toBe(390); expect(cover.height).toBeGreaterThan(400);
    const inset = fitFrame(390, 439, 'cover', .5, 24); expect(inset.y).toBeCloseTo(24 + (415 - inset.height) / 2); expect(inset.width).toBe(390);
    const contain = fitFrame(1400, 1250, 'contain'); expect(contain.height).toBe(1250); expect(contain.x).toBe(250);
  });
});

it('labels the key with the colours the 3D bands actually use', () => {
  const css = readFileSync(new URL('../components/landing/landing.css', import.meta.url), 'utf8');
  const scene = readFileSync(new URL('../components/landing/scene.ts', import.meta.url), 'utf8');
  expect(scene).toContain('0x89a9b0'); expect(scene).toContain('0xc69753');
  expect(css).toMatch(/\.lx-scheduled\{background:#89a9b0\}/); expect(css).toMatch(/\.lx-done\{background:#c69753\}/);
  expect(css).toMatch(/\.lx-open\{background:#292929/);
});

describe('phone path', () => {
  it('follows one curve: page speed at the start, a smooth near stop, page speed again, never a jump or push', async () => {
    const { phonePath, phoneFade } = await import('../lib/landing/sequence');
    for (const [range, travel] of [[1035, 335], [990, 300]]) {
      const path = phonePath(range, travel);
      expect(path.velocity(0)).toBeCloseTo(-1, 6);
      expect(path.velocity(1.3)).toBeCloseTo(-1, 6);
      let last = path.velocity(0), maxChange = 0, prevTop = path.offset(0);
      for (let i = 1; i <= 1600; i++) {
        const p = i / 1000, v = path.velocity(p), top = path.offset(p);
        // Always moving up (never stops), never faster than the page, and velocity changes gradually.
        expect(v).toBeLessThan(0); expect(v).toBeGreaterThanOrEqual(-1 - 1e-9);
        expect(top).toBeLessThan(prevTop);
        maxChange = Math.max(maxChange, Math.abs(v - last)); last = v; prevTop = top;
      }
      expect(maxChange).toBeLessThan(.01);
      // Settles about `travel` px up once the slowdown is done.
      expect(Math.abs(-path.offset(path.rampTo) - travel)).toBeLessThan(6);
    }
    expect(phoneFade(.5)).toBe(1); expect(phoneFade(.95)).toBeCloseTo(0, 9);
  });
});

describe('compositor driven phone stage', () => {
  it('builds scroll timeline keyframes from the same curve, with a px range and no smoothing', async () => {
    const { phonePath, phoneGeometry, phoneKeyframes, flowState, phoneLength } = await import('../lib/landing/sequence');
    const layout = { range: 1035, startTop: 414, boxHeight: 430, viewHeight: 844, path: phonePath(1035, 335) };
    const css = phoneKeyframes(layout, [900, 1200]);
    expect(css).toContain('@keyframes lx-stage{0.000%{transform:translate3d(0,0.00px,0)');
    expect(css).toContain(`animation-timeline:scroll(root block);animation-range:0px ${phoneLength(layout)}px`);
    expect(css).toContain('@keyframes lx-flow-1');
    // The stage element scrolls with the page; the animation only adds the path's offset on top.
    for (const y of [0, 200, 600, 1000]) {
      const g = phoneGeometry(layout, y);
      expect(layout.startTop - y + g.shift).toBeCloseTo(layout.startTop + layout.path.offset(y / layout.range), 6);
    }
    // Text is fully gone before its top reaches the building's bottom edge.
    const y = 700, edge = phoneGeometry(layout, y).bottom;
    expect(flowState(layout, edge + y, y).opacity).toBeLessThan(1e-9);
    expect(flowState(layout, edge + y + 200, y).opacity).toBeGreaterThan(.9);
  });
});

it('shows exactly two hero actions and the verified language count', () => {
  const html = renderToStaticMarkup(<Landing />);
  const hero = html.split('<section class="lx-hero"')[1].split('</section>')[0];
  // Two actions for a visitor; a signed in person sees only Open the app instead.
  const visitor = hero.split('data-variant="out"')[1].split('data-variant="in"')[0];
  expect(visitor.match(/<a\s/g)).toHaveLength(2);
  expect(hero).toContain('Try the demo');
  expect(hero).toContain('Sign in');
  expect(hero).toContain('Owners, office and technicians in one app. Voice notes in 22 languages.');
  expect(hero.slice(hero.indexOf('>') + 1).replace(/<[^>]*>/g, '')).not.toMatch(/[-–—]/);
});

it('reserves space for both real product images and loads them eagerly', () => {
  const html = renderToStaticMarkup(<Landing />);
  const hero = html.split('<section class="lx-hero"')[1].split('</section>')[0];
  const images = hero.match(/<img\s[^>]*>/g)!;
  expect(images).toHaveLength(2);
  for (const img of images) {
    expect(img).toMatch(/alt="[^"]+"/);
    expect(img).toMatch(/width="\d+"/);
    expect(img).toMatch(/height="\d+"/);
    expect(img).toContain('loading="eager"');
    expect(img).toContain('fetchPriority="high"');
  }
});

it('uses a solid pill action and an accent word without a highlight box', () => {
  const css = readFileSync(new URL('../components/landing/landing.css', import.meta.url), 'utf8');
  const rules = css.match(/[^{}]*\.lx-primary[^{}]*\{[^}]*\}/g)!;
  expect(rules.length).toBeGreaterThan(0);
  for (const rule of rules) expect(rule).not.toContain('gradient');
  expect(css).toContain('background:var(--lx-accent)');
  expect(css).not.toMatch(/\.lx-highlight::(?:before|after)/);
});

describe('landing media are real app captures', () => {
  it('shows a short screen recording of the app with a poster', () => {
    const html = renderToStaticMarkup(<Landing />);
    const watch = html.split('<section class="lx-watch"')[1].split('</section>')[0];
    const video = watch.match(/<video\s[^>]*>/)![0];
    for (const attr of ['muted=""', 'playsInline=""', 'preload="none"', 'width="1280"', 'height="800"']) expect(video).toContain(attr);
    expect(video).not.toContain('autoPlay');
    // The poster is a lazy image, so it does not take bandwidth from the hero screenshots.
    expect(html).toMatch(/<img src="\/landing\/plan-poster\.webp" width="1280" height="800" alt="" loading="lazy"/);
    expect(video).toMatch(/aria-label="[^"]+"/);
    expect(html).toContain('<source src="/landing/plan-720.webm" type="video/webm" media="(max-width: 768px)"/>');
    expect(html).toContain('<source src="/landing/plan-720.mp4" type="video/mp4" media="(max-width: 768px)"/>');
    expect(html).toContain('<source src="/landing/plan.webm" type="video/webm"/>');
    expect(html).toContain('<source src="/landing/plan.mp4" type="video/mp4"/>');
    for (const [file, budget] of [['plan.mp4', 900_000], ['plan.webm', 900_000], ['plan-720.mp4', 400_000], ['plan-720.webm', 400_000], ['plan-poster.webp', 150_000], ['dashboard.webp', 250_000], ['ravi-today.webp', 250_000]] as const) {
      expect(statSync(new URL(`../public/landing/${file}`, import.meta.url)).size, file).toBeLessThanOrEqual(budget);
    }
  });
  it('pins the recording in a tall scroll track after the building story, and the scroll plays it forward', () => {
    const html = renderToStaticMarkup(<Landing />);
    const watch = html.split('<section class="lx-watch"')[1].split('</section>')[0];
    expect(watch).toMatch(/^[^>]*><div class="lx-watch-pin"><figure class="lx-recording">/);
    expect(watch).toContain('class="lx-scrub" aria-hidden="true"');
    expect(watch).not.toMatch(/<video[^>]*\sloop/);
    // The recording comes after the story, so the building and its sticky scene never overlap it.
    expect(html.indexOf('class="lx-watch"')).toBeGreaterThan(html.indexOf('Clients see progress'));
    const css = readFileSync(new URL('../components/landing/landing.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.lx-watch-pin\{position:sticky;top:0;min-height:100svh/);
    expect(css).toMatch(/prefers-reduced-motion:reduce\)\{\n\.lx-root \.lx-watch\{min-height:0\}/);
    // Seeking needs keyframes close together: the recordings have one every half second.
    const script = readFileSync(new URL('../scripts/capture-landing.mjs', import.meta.url), 'utf8');
    expect(script).toContain("'-g', '15'");
  });
  it('captures the laptop shot at 1440 px 2x and the phone shot at 390 px 3x', () => {
    const size = (file: string) => {
      const b = readFileSync(new URL(`../public/landing/${file}`, import.meta.url));
      // Lossy VP8 frame header: 14 bit width and height after the 9d 01 2a start code.
      expect(b.toString('ascii', 12, 16)).toBe('VP8 ');
      expect([...b.subarray(23, 26)]).toEqual([0x9d, 0x01, 0x2a]);
      return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    };
    expect(size('dashboard.webp')).toEqual([2880, 1800]);
    expect(size('ravi-today.webp')).toEqual([1170, 2532]);
    const html = renderToStaticMarkup(<Landing />);
    expect(html).toMatch(/<img[^>]*src="\/landing\/dashboard\.webp"[^>]*width="2880"[^>]*height="1800"/);
    expect(html).toMatch(/<img[^>]*src="\/landing\/ravi-today\.webp"[^>]*width="1170"[^>]*height="2532"/);
  });
  it('fills both hero frames at first paint with tiny inlined copies of the same screenshots', () => {
    const html = renderToStaticMarkup(<Landing />);
    const hero = html.split('<section class="lx-hero"')[1].split('</section>')[0];
    const inline = hero.match(/background-image:url\(data:image\/webp;base64,[A-Za-z0-9+/=]+\)/g)!;
    expect(inline).toHaveLength(2);
    for (const uri of inline) expect(uri.length).toBeLessThan(1_000);
  });
  it('the capture script records the app itself, never a generator', () => {
    const script = readFileSync(new URL('../scripts/capture-landing.mjs', import.meta.url), 'utf8');
    expect(script).toContain('/api/demo/start');
    expect(script).toMatch(/1440/); expect(script).toMatch(/390/);
  });
});

describe('the building plays with the scroll on phones too', () => {
  it('never freezes phones on the finished building', () => {
    const runtime = readFileSync(new URL('../components/landing/sequence-runtime.ts', import.meta.url), 'utf8');
    expect(runtime).toMatch(/const still = options\.reducedMotion \|\| options\.saveData;/);
    expect(runtime).not.toMatch(/if \(options\.phone\(\)\) return SEQ_START;/);
  });
  it('pins the phone stage under the header while the scroll builds it', () => {
    const css = readFileSync(new URL('../components/landing/landing.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.lx-root \.lx-scene-sticky\{position:sticky;top:64px;height:min\(104vw,500px\)/);
    expect(css).toMatch(/\.lx-root \.lx-scene\{position:relative;inset:auto;order:1;height:calc\(min\(104vw,500px\) \+ 70svh\)/);
  });
});

it('shows exactly two hero actions and the verified language count', () => {
  const html = renderToStaticMarkup(<Landing />);
  const hero = html.split('<section class="lx-hero"')[1].split('</section>')[0];
  // Two actions for a visitor; a signed in person sees only Open the app instead.
  const visitor = hero.split('data-variant="out"')[1].split('data-variant="in"')[0];
  expect(visitor.match(/<a\s/g)).toHaveLength(2);
  expect(hero).toContain('Try the demo');
  expect(hero).toContain('Sign in');
  expect(hero).toContain('Owners, office and technicians in one app. Voice notes in 22 languages.');
  expect(hero.slice(hero.indexOf('>') + 1).replace(/<[^>]*>/g, '')).not.toMatch(/[-–—]/);
});

it('reserves space for both real product images and loads them eagerly', () => {
  const html = renderToStaticMarkup(<Landing />);
  const hero = html.split('<section class="lx-hero"')[1].split('</section>')[0];
  const images = hero.match(/<img\s[^>]*>/g)!;
  expect(images).toHaveLength(2);
  for (const img of images) {
    expect(img).toMatch(/alt="[^"]+"/);
    expect(img).toMatch(/width="\d+"/);
    expect(img).toMatch(/height="\d+"/);
    expect(img).toContain('loading="eager"');
    expect(img).toContain('fetchPriority="high"');
  }
});

it('uses a solid pill action and an accent word without a highlight box', () => {
  const css = readFileSync(new URL('../components/landing/landing.css', import.meta.url), 'utf8');
  const rules = css.match(/[^{}]*\.lx-primary[^{}]*\{[^}]*\}/g)!;
  expect(rules.length).toBeGreaterThan(0);
  for (const rule of rules) expect(rule).not.toContain('gradient');
  expect(css).toContain('background:var(--lx-accent)');
  expect(css).not.toMatch(/\.lx-highlight::(?:before|after)/);
});
