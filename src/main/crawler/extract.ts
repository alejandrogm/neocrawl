import { load } from 'cheerio'
import type { Link } from './types'

export interface DiscoveredLink {
  href: string
  anchor: string
  alt: string
  rel: string
  type: Link['type']
  nofollow: boolean
}

export interface Extracted {
  title: string
  titleCount: number
  metaDescription: string
  metaDescriptionCount: number
  metaKeywords: string
  h1: string
  h1Count: number
  h2_1: string
  h2_2: string
  metaRobots: string
  canonical: string
  wordCount: number
  hasNofollowLinks: boolean
  links: DiscoveredLink[]
}

function collapse(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

function attr($el: { attr: (name: string) => string | undefined }, name: string): string {
  return $el.attr(name) ?? ''
}

function skipHref(href: string): boolean {
  const t = href.trim()
  if (!t || t === '#') return true
  const lower = t.toLowerCase()
  if (lower.startsWith('mailto:') || lower.startsWith('tel:') || lower.startsWith('javascript:')) {
    return true
  }
  if (t.startsWith('#')) return true
  return false
}

function isDataHref(href: string): boolean {
  return href.trim().toLowerCase().startsWith('data:')
}

function firstSrcsetUrl(srcset: string): string {
  return srcset.trim().split(/\s+/)[0] ?? ''
}

function resolveHref(href: string, baseUrl: string): string | null {
  try {
    const u = new URL(href.trim(), baseUrl)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return u.href
  } catch {
    return null
  }
}

function hasNofollow(rel: string, pageNofollow: boolean): boolean {
  return pageNofollow || /\bnofollow\b/i.test(rel)
}

export function extractHtml(html: string, pageUrl: string): Extracted {
  const $ = load(html)

  const baseHref = $('base[href]').first().attr('href')
  let baseUrl = pageUrl
  if (baseHref) {
    try {
      baseUrl = new URL(baseHref, pageUrl).href
    } catch {
      baseUrl = pageUrl
    }
  }

  const $titles = $('title')
  const titleCount = $titles.length
  const title = collapse($titles.first().text())
  const $descs = $('meta[name="description" i]')
  const metaDescriptionCount = $descs.length
  const metaDescription = collapse($descs.first().attr('content') ?? '')
  const metaKeywords = collapse($('meta[name="keywords" i]').first().attr('content') ?? '')
  const metaRobots = collapse($('meta[name="robots" i]').first().attr('content') ?? '')
  const canonicalRaw = $('link[rel="canonical" i]').first().attr('href') ?? ''
  const canonical = canonicalRaw ? (resolveHref(canonicalRaw, baseUrl) ?? canonicalRaw) : ''

  const $h1s = $('h1')
  const h1Count = $h1s.length
  const h1 = collapse($h1s.first().text())
  const h2s = $('h2')
    .toArray()
    .slice(0, 2)
    .map((el) => collapse($(el).text()))
  const h2_1 = h2s[0] ?? ''
  const h2_2 = h2s[1] ?? ''

  const pageNofollow = /\bnofollow\b/i.test(metaRobots) || /\bnone\b/i.test(metaRobots)
  const links: DiscoveredLink[] = []
  const push = (href: string, rest: Omit<DiscoveredLink, 'href'>): void => {
    if (skipHref(href)) return
    const resolved = resolveHref(href, baseUrl)
    if (!resolved) return
    links.push({ href: resolved, ...rest })
  }

  $('a[href]').each((_, el) => {
    const $el = $(el)
    const rel = attr($el, 'rel')
    push(attr($el, 'href'), {
      anchor: collapse($el.text()),
      alt: '',
      rel,
      type: 'ahref',
      nofollow: hasNofollow(rel, pageNofollow)
    })
  })

  $('link[rel="canonical" i]').each((_, el) => {
    const $el = $(el)
    push(attr($el, 'href'), {
      anchor: '',
      alt: '',
      rel: attr($el, 'rel'),
      type: 'canonical',
      nofollow: false
    })
  })

  $('link[rel="alternate" i]').each((_, el) => {
    const $el = $(el)
    push(attr($el, 'href'), {
      anchor: '',
      alt: '',
      rel: attr($el, 'rel'),
      type: 'hreflang',
      nofollow: false
    })
  })

  const seenImg = new Set<string>()
  const pushImg = (href: string, alt: string): void => {
    if (!href || isDataHref(href) || skipHref(href)) return
    const resolved = resolveHref(href, baseUrl)
    if (!resolved || seenImg.has(resolved)) return
    seenImg.add(resolved)
    links.push({ href: resolved, anchor: '', alt, rel: '', type: 'img', nofollow: false })
  }

  $('img').each((_, el) => {
    const $el = $(el)
    const href =
      [attr($el, 'data-src'), firstSrcsetUrl(attr($el, 'srcset') || attr($el, 'data-srcset')), attr($el, 'src')].find(
        (c) => c && !isDataHref(c)
      ) ?? ''
    pushImg(href, attr($el, 'alt'))
  })

  $('picture source').each((_, el) => {
    const $el = $(el)
    pushImg(
      firstSrcsetUrl(attr($el, 'srcset') || attr($el, 'data-srcset')),
      attr($el.siblings('img').first(), 'alt')
    )
  })

  $('script[src]').each((_, el) => {
    const $el = $(el)
    push(attr($el, 'src'), {
      anchor: '',
      alt: '',
      rel: '',
      type: 'js',
      nofollow: false
    })
  })

  $('link[rel="stylesheet" i]').each((_, el) => {
    const $el = $(el)
    push(attr($el, 'href'), {
      anchor: '',
      alt: '',
      rel: attr($el, 'rel'),
      type: 'css',
      nofollow: false
    })
  })

  $('script, style, noscript').remove()
  const text = collapse($('body').text())
  const wordCount = text ? text.split(' ').length : 0

  return {
    title,
    titleCount,
    metaDescription,
    metaDescriptionCount,
    metaKeywords,
    h1,
    h1Count,
    h2_1,
    h2_2,
    metaRobots,
    canonical,
    wordCount,
    hasNofollowLinks: links.some((l) => l.type === 'ahref' && l.nofollow),
    links
  }
}

export function isHtmlContentType(contentType: string): boolean {
  const mime = contentType.split(';')[0]?.trim().toLowerCase() ?? ''
  return mime === 'text/html'
}

export function decodeBody(buf: Buffer, contentType: string): string {
  const m = /charset=([^;]+)/i.exec(contentType)
  const charset = (m?.[1] ?? 'utf-8').trim().replace(/["']/g, '')
  try {
    return new TextDecoder(charset).decode(buf)
  } catch {
    return buf.toString('utf8')
  }
}
