# Landing media

Every picture on `/` is a capture of the current app running on the demo data. Nothing on the landing is generated, drawn or stock.

| File | What it shows | Size |
| --- | --- | --- |
| `public/landing/dashboard.webp` | Imran (owner) Home on a laptop, light theme, 1440 × 900 at 2x | 2880 × 1800 |
| `public/landing/ravi-today.webp` | Ravi (technician) Today on a phone, light theme, 390 × 844 at 3x | 1170 × 2532 |
| `public/landing/plan.mp4`, `plan.webm` | About 9 s screen recording: Imran opens today's plan and approves it | 1280 × 800 |
| `public/landing/plan-poster.webp` | First frame of that recording | 1280 × 800 |

The two screenshots sit in the hero. Both have fixed width and height, load eagerly with high priority and are preloaded from the page head, so the first image is there at first paint with no blank gap. The recording sits in the section under the hero. It plays muted and looped only while it is on screen. With reduced motion it does not autoplay and shows its controls and poster instead.

## Refreshing the captures

Start the app on the demo data (for example `pnpm build && pnpm start`), then run:

```
BASE_URL=http://localhost:3000 node scripts/capture-landing.mjs
```

The script starts the Imran and Ravi demos through `/api/demo/start`, takes the two screenshots and records the plan approval with the browser screencast, then encodes the recording with ffmpeg. It needs Playwright (from `e2e/` or the global install) and ffmpeg on the path.

`tests/landing.test.tsx` checks the image sizes, the recording markup and the byte budgets.
