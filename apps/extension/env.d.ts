interface ImportMetaEnv {
  readonly WXT_API_BASE_URL: string;
  /** Optional. The website's origin; defaults to https://jamful.social, or https://jamful.localhost in development. */
  readonly WXT_SITE_URL?: string;
  /** Optional. Where curated covers are served from; defaults to https://jamful.social/covers. */
  readonly WXT_COVERS_BASE_URL?: string;
  /** Optional. The PostHog project key. Without one, nothing is sent to PostHog. */
  readonly WXT_POSTHOG_KEY?: string;
  /** Optional. Defaults to PostHog's servers in the US, where the project is. */
  readonly WXT_POSTHOG_HOST?: string;
  /** "1" only in E2E builds (`bun run build:e2e`). See README "E2E build mode". */
  readonly WXT_E2E?: string;
}
