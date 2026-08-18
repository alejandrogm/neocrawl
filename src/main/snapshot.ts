import { z } from 'zod'
import type { CrawlSnapshot, Settings } from './crawler/types'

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
  followInternalNofollow: z.boolean(),
  followExternalNofollow: z.boolean(),
  checkImages: z.boolean(),
  checkCss: z.boolean(),
  checkJs: z.boolean()
})

export const settingsSchema = crawlConfigSchema.omit({ startUrl: true }).extend({
  theme: z.enum(['light', 'dark', 'system'])
})

const crawlRowSchema = z.object({
  address: z.string(),
  contentType: z.string(),
  statusCode: z.number(),
  status: z.string(),
  indexability: z.enum(['Indexable', 'Non-Indexable']),
  indexabilityStatus: z.string(),
  title: z.string(),
  titleLength: z.number(),
  titleCount: z.number(),
  metaDescription: z.string(),
  metaDescriptionLength: z.number(),
  metaDescriptionCount: z.number(),
  metaKeywords: z.string(),
  h1: z.string(),
  h1Length: z.number(),
  h1Count: z.number(),
  h2_1: z.string(),
  h2_2: z.string(),
  hasNofollowLinks: z.boolean(),
  metaRobots: z.string(),
  xRobotsTag: z.string(),
  canonical: z.string(),
  wordCount: z.number(),
  size: z.number(),
  responseTime: z.number(),
  redirectUrl: z.string(),
  redirectType: z.string(),
  inlinks: z.number(),
  outlinks: z.number(),
  uniqueInlinks: z.number(),
  uniqueOutlinks: z.number(),
  crawlDepth: z.number(),
  internal: z.boolean(),
  alt: z.string()
})

const linkSchema = z.object({
  from: z.string(),
  to: z.string(),
  anchor: z.string(),
  alt: z.string(),
  rel: z.string(),
  type: z.enum(['ahref', 'img', 'css', 'js', 'canonical', 'hreflang'])
})

const snapshotSchema = z.object({
  rows: z.array(crawlRowSchema),
  links: z.array(linkSchema),
  config: crawlConfigSchema
})

export function parseSettings(input: unknown): Settings {
  return settingsSchema.parse(input)
}

export function parseSnapshot(raw: string): CrawlSnapshot {
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    throw new Error('Could not open crawl: file is not valid JSON')
  }
  const parsed = snapshotSchema.safeParse(json)
  if (!parsed.success) {
    throw new Error('Could not open crawl: file is not a valid .neocrawl snapshot')
  }
  return parsed.data
}
