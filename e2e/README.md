# End-to-end tests

`bun run test:e2e`, from the repo root. It builds the extension for Chrome, Firefox and Safari as the stores would get
it, and checks what each asks for and that nothing meant for development is inside.

A test that needs to drive the popup can use the E2E build (`apps/extension/README.md`). What belongs here is in the root
`README.md` under Tests.

`scripts/generate-brand-assets.ts` uses the Playwright installed here.
