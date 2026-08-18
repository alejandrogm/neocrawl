import { z } from 'zod'
import type { Settings } from './crawler/types'

const crawlConfigSchema = z.object({
  startUrl: z.string(),
  concurrency: z.number(),
  timeout: z.number(),
  userAgent: z.string(),
  maxUrls: z.number(),
  maxDepth: z.number().nullable(),
  respectRobots: z.boolean(),
  respectNofollow: z.boolean(),
  crawlSubdomains: z.boolean(),
  // Older saved prefs omit this; default on to match DEFAULT_SETTINGS.
  crawlSitemaps: z.boolean().default(true),
  customSitemap: z.string().default(''),
  crawlSitemapOnly: z.boolean().default(false),
  followInternalNofollow: z.boolean(),
  followExternalNofollow: z.boolean(),
  checkImages: z.boolean(),
  checkCss: z.boolean(),
  checkJs: z.boolean()
})

export const settingsSchema = crawlConfigSchema.omit({ startUrl: true }).extend({
  theme: z.enum(['light', 'dark', 'system'])
})

export function parseSettings(input: unknown): Settings {
  return settingsSchema.parse(input)
}
