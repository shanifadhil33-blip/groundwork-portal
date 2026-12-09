'use client';
import { useEffect } from 'react';

/**
 * The landing's only script: text blocks fade in once as they scroll into view, and scrolling through the
 * pinned section plays the screen recording forward (and back when you scroll up). With reduced motion
 * everything is shown at once and the recording waits for its play control.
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
    const track = root.querySelector<HTMLElement>('.lx-rise');
    const bar = root.querySelector<HTMLElement>('.lx-scrub');
    let watch: IntersectionObserver | undefined, frame = 0, wanted = 0, ready = false;
    const progress = () => {
      // 0 when the track's top reaches the top of the screen, 1 when its end does: the pinned part of the scroll.
      const box = track!.getBoundingClientRect(), span = Math.max(1, box.height - innerHeight);
      return Math.min(1, Math.max(0, -box.top / span));
    };
    const seek = () => {
      if (!ready || !video || video.seeking) return;
      const target = wanted * Math.max(0, video.duration - .05);
      if (Math.abs(video.currentTime - target) > 1 / 60) video.currentTime = target;
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; wanted = progress(); bar?.style.setProperty('--lx-progress', wanted.toFixed(4)); seek(); });
    };
    if (video && track) {
      if (motion.matches) { video.poster = '/landing/plan-poster.webp'; video.controls = true; }
      else {
        // Load the recording only when the section comes near, then let the scroll drive it.
        watch = new IntersectionObserver(([entry]) => {
          if (!entry.isIntersecting) return;
          watch?.disconnect();
          video.preload = 'auto';
          video.addEventListener('loadeddata', () => {
            // Some phones draw no frame until the video has played once.
            const settle = () => { ready = true; wanted = progress(); seek(); };
            video.play().then(() => { video.pause(); settle(); }).catch(settle);
          }, { once: true });
          video.addEventListener('seeked', seek);
          video.load();
        }, { rootMargin: '800px 0px' });
        watch.observe(track);
        addEventListener('scroll', onScroll, { passive: true });
        addEventListener('resize', onScroll);
        onScroll();
      }
    }
    return () => { reveal.disconnect(); watch?.disconnect(); cancelAnimationFrame(frame); removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); video?.removeEventListener('seeked', seek); };
  }, []);
  return null;
}
