import { createGitHubClient } from "@/core/fetch/github";

/**
 * The app's one GitHub client. GITHUB_TOKEN is optional: without it GitHub
 * allows 60 requests an hour per server IP, with it 5,000.
 *
 * Server-side only: it reads a secret from the environment. Import it from
 * Server Components and route handlers, never from a "use client" file.
 */
export const github = createGitHubClient({ token: process.env.GITHUB_TOKEN || undefined });
