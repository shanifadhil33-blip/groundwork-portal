# Landing media

The screenshots and the screen recording on `/` are captures of the current app running on the demo data. The one exception is the scrolling building behind the story, which is kept on purpose: it is the 3D scene (`components/landing/scene.ts`) and its pre-rendered frames (`public/landing/seq`, `seq-light`, `building-*`), and it is never presented as the app.

| File | What it shows | Size |
| --- | --- | --- |
| `public/landing/dashboard.webp` | Imran (owner) Home on a laptop, light theme, 1440 × 900 at 2x | 2880 × 1800 |
| `public/landing/ravi-today.webp` | Ravi (technician) Today on a phone, light theme, 390 × 844 at 3x | 1170 × 2532 |
| `public/landing/plan.mp4`, `plan.webm` | About 9 s screen recording: Imran opens today's plan and approves it | 1280 × 800 |
| `public/landing/plan-720.mp4`, `plan-720.webm` | The same recording for screens up to 768 px wide | 720 × 450 |
| `public/landing/plan-poster.webp` | First frame of that recording | 1280 × 800 |

The two screenshots sit in the hero. Both have fixed width and height, load eagerly with high priority and are preloaded from the page head, so the first image is there at first paint with no blank gap. The recording sits in the section under the hero, which is a tall scroll track. The line and the recording stay pinned on screen while you scroll through it, and the scroll position sets the recording's time: scrolling down plays it forward, scrolling up plays it back, and a thin bar under it shows how far it has got. The video loads only when the section comes near the screen; until then its poster shows. Every encode has a keyframe each half second so seeking stays smooth. With reduced motion there is no scroll track: the recording shows its poster and its own play control.

## Refreshing the captures

Start the app on the demo data (for example `pnpm build && pnpm start`), then run:

```
BASE_URL=http://localhost:3000 node scripts/capture-landing.mjs
```

The script starts the Imran and Ravi demos through `/api/demo/start`, takes the two screenshots and records the plan approval with the browser screencast, then encodes the recording with ffmpeg. It needs Playwright (from `e2e/` or the global install) and ffmpeg on the path.

`tests/landing.test.tsx` checks the image sizes, the recording markup and the byte budgets.

## The scrolling building

- Laptops with WebGL draw the live 3D scene; other laptops and all phones draw the pre-rendered frames of the same scene (`components/landing/sequence-runtime.ts`).
- On phones the building sits under the hero and stays pinned under the header while you scroll, and the scroll builds it floor by floor; then it scrolls away. It used to be a still picture on phones (commit 408d460).
- Reduced motion or data saving shows the finished building, still.
- Its timing covers only the story (hero, line, steps). The recording section after it is left out (`storyProgress` in `lib/landing/hero.ts`).
- `lib/landing/generate-media.sh` rebuilds the building posters and videos from `design/building-night-source.png`.
