export type HeroVariant = 'code' | 'media';
export const DEFAULT_HERO: HeroVariant = 'code';

export function selectHero(search: string): HeroVariant {
  const value = new URLSearchParams(search).get('hero');
  return value === 'code' || value === 'media' ? value : DEFAULT_HERO;
}

// Runs directly after the root opens, before its visible content is parsed.
// Only the validated enum is written to the DOM; the URL never becomes markup.
export const heroBootstrap = `(()=>{const r=document.currentScript?.parentElement;if(r){const h=new URLSearchParams(location.search).get('hero');r.dataset.hero=h==='code'||h==='media'?h:${JSON.stringify(DEFAULT_HERO)}}})();`;
export const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** How far the building story has played (0..1). The pinned recording section is left out, so it does not stretch the building's timing. */
export function storyProgress(main: HTMLElement) {
  const watch = main.querySelector<HTMLElement>('.lx-watch')?.offsetHeight ?? 0;
  return clamp(-main.getBoundingClientRect().top / Math.max(1, main.offsetHeight - watch - innerHeight));
}

export function shouldLoadHeroVideo(variant: HeroVariant, reducedMotion: boolean, saveData: boolean, near: boolean) {
  return variant === 'media' && !reducedMotion && !saveData && near;
}
