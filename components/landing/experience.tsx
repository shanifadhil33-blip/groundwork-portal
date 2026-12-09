'use client';
import { useEffect, useRef } from 'react';
import { shouldUse3D } from '../../lib/landing/capabilities';
import { clamp, selectHero, shouldLoadHeroVideo, storyProgress } from '../../lib/landing/hero';
import { startSequence } from './sequence-runtime';
/**
 * The building behind the story: a live 3D scene on capable laptops, otherwise the pre-rendered frames of the
 * same scene, drawn from the scroll position on phones and laptops alike. Text blocks fade in once as they
 * scroll into view.
 */
export function LandingExperience() {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = mount.current!;
    const root = host.closest<HTMLElement>('.lx-root')!;
    const main = root.querySelector<HTMLElement>('.lx-main')!;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const small = matchMedia('(max-width: 768px)');
    const coarse = matchMedia('(pointer: coarse)');
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; addEventListener?: (type: string, listener: () => void) => void; removeEventListener?: (type: string, listener: () => void) => void } };
    let cleanupScene: (() => void) | undefined, cleanupSequence: (() => void) | undefined;
    const story = root.querySelector<HTMLElement>('.lx-story')!;
    const video = root.querySelector<HTMLVideoElement>('.lx-media video')!;
    const visual = root.querySelector<HTMLElement>('.lx-visual')!;
    let variant = selectHero(location.search);
    root.dataset.hero = variant;
    let disposed = false, generation = 0, frame = 0, near = false, videoLoaded = false;
    let targetTime = 0;
    function seek() {
      if (!videoLoaded || video.readyState < 2 || video.seeking || !Number.isFinite(video.duration)) return;
      if (Math.abs(video.currentTime - targetTime) > 1 / 30) video.currentTime = targetTime;
    }
    function videoReady() { if (videoLoaded) { video.classList.add('lx-video-ready'); scroll(); } }
    function videoError() { video.classList.remove('lx-video-ready'); }
    function mediaEligibility() {
      const allowed = shouldLoadHeroVideo(variant, motion.matches, !!nav.connection?.saveData, near);
      if (allowed && !videoLoaded) {
        videoLoaded = true;
        video.preload = 'auto';
        video.querySelectorAll('source').forEach(source => { source.src = source.dataset.src!; });
        video.load();
      } else if (videoLoaded && (variant !== 'media' || motion.matches || nav.connection?.saveData)) {
        videoLoaded = false;
        video.preload = 'none';
        video.classList.remove('lx-video-ready');
        video.querySelectorAll('source').forEach(source => source.removeAttribute('src'));
        video.load();
      }
    }
    const mediaObserver = new IntersectionObserver(entries => {
      near = entries[0].isIntersecting; mediaEligibility(); if (near) scroll();
    }, { rootMargin: '240px' });
    mediaObserver.observe(visual);
    video.addEventListener('loadeddata', videoReady);
    video.addEventListener('seeked', scroll);
    video.addEventListener('error', videoError);
    const sections = root.querySelectorAll<HTMLElement>('.lx-reveal-text');
    const reveal = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('lx-visible'); reveal.unobserve(e.target); }
    }), { threshold: .12 });
    sections.forEach(section => { reveal.observe(section); section.classList.add('lx-observed'); });
    function update() {
      frame = 0;
      if (document.hidden) return;
      const progress = storyProgress(main);
      root.style.setProperty('--lx-ghost', String(1 - clamp((progress - .72) / .18) * .88));
      if (variant === 'media' && videoLoaded && near && !motion.matches) {
        const rect = story.getBoundingClientRect();
        const scrub = clamp(-rect.top / Math.max(1, story.offsetHeight - innerHeight));
        targetTime = scrub * Math.max(0, (Number.isFinite(video.duration) ? video.duration : 5) - .04);
        seek();
      }
    }
    function scroll() { if (!frame) frame = requestAnimationFrame(update); }
    async function eligibility() {
      const ticket = ++generation;
      variant = selectHero(location.search); root.dataset.hero = variant;
      mediaEligibility(); scroll();
      cleanupScene?.(); cleanupScene = undefined;
      cleanupSequence?.(); cleanupSequence = undefined;
      // Wherever the live scene is skipped or fails, the pre-rendered frames of that same scene play instead.
      const fallback = () => {
        if (disposed || ticket !== generation || variant !== 'code' || cleanupSequence) return;
        root.dataset.scene = 'seq';
        cleanupSequence = startSequence(root, { reducedMotion: motion.matches, saveData: !!nav.connection?.saveData, phone: () => small.matches || coarse.matches });
      };
      const allowed = shouldUse3D({ reducedMotion: motion.matches, smallScreen: small.matches, coarsePointer: coarse.matches,
        hardwareConcurrency: nav.hardwareConcurrency, deviceMemory: nav.deviceMemory, saveData: nav.connection?.saveData,
        webgl: 'WebGLRenderingContext' in window });
      if (variant !== 'code') { delete root.dataset.scene; return; }
      if (!allowed) { fallback(); return; }
      root.dataset.scene = '3d';
      const canvas = document.createElement('canvas');
      let context: WebGL2RenderingContext | null = null;
      const release = () => context?.getExtension('WEBGL_lose_context')?.loseContext();
      try {
        context = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' });
        if (!context) { fallback(); return; }
        const { createScene } = await import('./scene');
        if (disposed || ticket !== generation) { release(); return; }
        if (context.isContextLost()) { release(); fallback(); return; }
        const disposeScene = await createScene(host, main, canvas, context);
        if (disposed || ticket !== generation) disposeScene();
        else cleanupScene = disposeScene;
      } catch { release(); host.parentElement?.classList.remove('lx-ready'); fallback(); }
    }
    void eligibility(); scroll();
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', scroll, { passive: true });
    window.addEventListener('popstate', eligibility);
    document.addEventListener('visibilitychange', scroll);
    [motion, small, coarse].forEach(m => m.addEventListener('change', eligibility));
    nav.connection?.addEventListener?.('change', eligibility);
    return () => {
      disposed = true; generation++; cleanupScene?.(); cleanupSequence?.(); reveal.disconnect(); mediaObserver.disconnect(); cancelAnimationFrame(frame);
      video.removeEventListener('loadeddata', videoReady); video.removeEventListener('seeked', scroll);
      video.removeEventListener('error', videoError);
      video.querySelectorAll('source').forEach(source => source.removeAttribute('src'));
      if (videoLoaded) video.load();
      window.removeEventListener('popstate', eligibility); document.removeEventListener('visibilitychange', scroll);
      sections.forEach(s => s.classList.remove('lx-observed', 'lx-visible'));
      window.removeEventListener('scroll', scroll); window.removeEventListener('resize', scroll);
      [motion, small, coarse].forEach(m => m.removeEventListener('change', eligibility));
      nav.connection?.removeEventListener?.('change', eligibility);
    };
  }, []);
  return <div ref={mount} className="lx-canvas" aria-hidden="true" />;
}

/**
 * Scrolling through the pinned recording section plays the screen recording forward (and back when you
 * scroll up). With reduced motion the recording waits for its play control.
 */
export function RecordingScrub() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.lx-root');
    if (!root) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const video = root.querySelector<HTMLVideoElement>('.lx-recording video');
    const track = root.querySelector<HTMLElement>('.lx-watch');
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
    return () => { watch?.disconnect(); cancelAnimationFrame(frame); removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); video?.removeEventListener('seeked', seek); };
  }, []);
  return null;
}
