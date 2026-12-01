export const STARTER: string
export function isolatedStarter(opts?: {
  keep?: boolean
  starter?: string
  /** Runs after the build, before the temp dir is removed; its result is returned. */
  inspect?: (distDir: string) => unknown
}): unknown
