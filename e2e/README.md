# Build checks

Builds the extension for Chrome, Firefox and Safari as the stores would get it, and checks what each asks
for and that nothing meant for development is inside. Also checks that the deployed server has no development
flags. No servers, no browser and no accounts are needed.

```sh
bun run test:e2e   # from the repo root
```

How the server behaves is tested in `apps/worker/test`. There are no UI, copy or unit tests, by decision.

`scripts/generate-brand-assets.ts` uses the Playwright installed here.
