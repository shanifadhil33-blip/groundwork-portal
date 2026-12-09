import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('next/font/local', () => ({ default: () => ({ variable: 'landing-display' }) }));
import Landing from '../app/page';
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
  expect(html).toContain('Skip to content');
  expect(html).not.toMatch(/Sparkles|✨|🚀/i);
});

import { existsSync, readFileSync, statSync } from 'node:fs';

describe('landing media are real app captures', () => {
  it('keeps the route server rendered with all sections in order', () => {
    const html = renderToStaticMarkup(<Landing />);
    const copy = ['Run every job', 'A request becomes a plan.', 'Screen recording of the demo', 'Requests come in', 'Your team schedules and works them', 'Clients see progress', 'Speak in your own words.', 'Every job,', 'Privacy'];
    const positions = copy.map(text => html.indexOf(text));
    expect(positions.every(index => index >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    const page = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
    expect(page).not.toMatch(/searchParams|useSearchParams/);
  });
  it('shows a short screen recording with a poster instead of a generated illustration', () => {
    const html = renderToStaticMarkup(<Landing />);
    expect(html).not.toMatch(/building-|seq-light|lx-seq|lx-scene|data-hero/);
    const video = html.match(/<video\s[^>]*>/)![0];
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
  it('pins the line and the recording in a tall scroll track that plays it forward', () => {
    const html = renderToStaticMarkup(<Landing />);
    const rise = html.split('<section class="lx-rise"')[1].split('</section>')[0];
    expect(rise).toMatch(/^[^>]*><div class="lx-rise-pin"><p class="lx-reveal-text">A request becomes a plan\./);
    expect(rise).toContain('class="lx-scrub" aria-hidden="true"');
    expect(rise).not.toMatch(/<video[^>]*\sloop/);
    const css = readFileSync(new URL('../components/landing/landing.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.lx-rise-pin\{position:sticky;top:0;min-height:100svh/);
    expect(css).toMatch(/prefers-reduced-motion:reduce\)\{\n\.lx-root \.lx-rise\{min-height:0\}/);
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
    expect(existsSync(new URL('../lib/landing/generate-media.sh', import.meta.url))).toBe(false);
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
