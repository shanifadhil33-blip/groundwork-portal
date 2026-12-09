'use client';
import { useEffect } from 'react';

/**
 * The landing's only script: text blocks fade in once as they scroll into view, and the screen recording
 * plays only while it is on screen. With reduced motion everything is shown at once and the recording
 * waits for the play control.
 */
export function LandingReveal() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.lx-root');
    if (!root) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const sections = root.querySelectorAll<HTMLElement>('.lx-reveal-text');
    const reveal = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('lx-visible'); reveal.unobserve(e.target); }
    }), { threshold: .12 });
    if (!motion.matches) sections.forEach(section => { section.classList.add('lx-observed'); reveal.observe(section); });
    const video = root.querySelector<HTMLVideoElement>('.lx-recording video');
    let watch: IntersectionObserver | undefined;
    if (video) {
      if (motion.matches) { video.poster = '/landing/plan-poster.webp'; video.controls = true; }
      else {
        watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) void video.play().catch(() => { video.controls = true; }); else video.pause(); }, { threshold: .25 });
        watch.observe(video);
      }
    }
    return () => { reveal.disconnect(); watch?.disconnect(); };
  }, []);
  return null;
}
