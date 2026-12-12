declare module "*.md" {
  const text: string;
  export default text;
}

interface Env {
  ANTHROPIC_API_KEY: string;
  HANDOFF_WEBHOOK_URL: string;
  ALLOWED_ORIGINS: string;
  MODEL: string;
  /** Optional: point the SDK at a mock server for local tests. */
  ANTHROPIC_BASE_URL?: string;
  LIMITER: RateLimit;
  ASSETS: Fetcher;
}
