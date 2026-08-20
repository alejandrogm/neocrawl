import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as Switch from '@radix-ui/react-switch'
import { applyTheme, getThemePref, type ThemePref } from '../lib/theme'
import { DEFAULT_SETTINGS, useStore } from '../store'
import type { Settings } from '../types'

const UA_CUSTOM = '__custom__'

// Chrome/Safari versions in these strings age; bump the major when it starts to look stale.
const UA_PRESETS: { label: string; ua: string }[] = [
  { label: 'neocrawl (default)', ua: DEFAULT_SETTINGS.userAgent },
  {
    label: 'Googlebot smartphone',
    ua: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
  },
  {
    label: 'Googlebot desktop',
    ua: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/152.0.0.0 Safari/537.36'
  },
  {
    label: 'Chrome (macOS)',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36'
  },
  {
    label: 'Safari (iPhone)',
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
  },
  {
    label: 'Bingbot',
    ua: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/152.0.0.0 Safari/537.36'
  }
]

function num(raw: string, fallback: number): number {
  const n = Number(raw)
  return Number.isFinite(n) ? n : fallback
}

function ToggleRow({
  label,
  checked,
  onChange,
  disabled
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <div className={disabled ? 'm-row disabled' : 'm-row'}>
      <span className="flabel">{label}</span>
      <Switch.Root
        className={checked ? 's-toggle on' : 's-toggle'}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  )
}

export function SettingsModal() {
  const open = useStore((s) => s.settingsOpen)
  const setOpen = useStore((s) => s.setSettingsOpen)
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const setError = useStore((s) => s.setError)

  const [draft, setDraft] = useState<Settings>(settings)
  const [themePref, setThemePref] = useState<ThemePref>(getThemePref)
  const [maxDepth, setMaxDepth] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setDraft(settings)
    setThemePref(getThemePref())
    setMaxDepth(settings.maxDepth == null ? '' : String(settings.maxDepth))
    setSaveError(null)
  }, [open, settings])

  function patch(partial: Partial<Settings>): void {
    setDraft((d) => ({ ...d, ...partial }))
  }

  function onTheme(pref: ThemePref): void {
    applyTheme(pref)
    setThemePref(pref)
    setSettings({ ...useStore.getState().settings, theme: pref })
  }

  async function save(): Promise<void> {
    const next: Settings = {
      ...draft,
      concurrency: Math.max(1, Math.round(num(String(draft.concurrency), DEFAULT_SETTINGS.concurrency))),
      timeout: Math.max(1, num(String(draft.timeout), DEFAULT_SETTINGS.timeout)),
      maxUrls: Math.max(1, Math.round(num(String(draft.maxUrls), DEFAULT_SETTINGS.maxUrls))),
      maxDepth: maxDepth.trim() === '' ? null : Math.max(0, Math.round(num(maxDepth, 0))),
      userAgent: draft.userAgent.trim() || DEFAULT_SETTINGS.userAgent,
      customSitemap: draft.customSitemap.trim(),
      crawlSitemapOnly: draft.crawlSitemaps ? draft.crawlSitemapOnly : false,
      theme: themePref
    }
    try {
      await window.neocrawl.setSettings(next)
      setSettings(next)
      setSaveError(null)
      setOpen(false)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save settings'
      setSaveError(msg)
      setError(msg)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay">
          <Dialog.Content className="modal">
            <div className="m-hdr">
              <Dialog.Title className="m-title">Settings</Dialog.Title>
              <Dialog.Description className="m-sub">
                Limits, discovery, and appearance. Applied to the next crawl.
              </Dialog.Description>
            </div>
            <div className="m-body">
              {saveError ? <div className="empty err">{saveError}</div> : null}
              <div className="m-sec">Appearance</div>
              <div className="m-row">
                <span className="flabel">Theme</span>
                <div className="seg">
                  {(['light', 'dark', 'system'] as const).map((pref) => (
                    <button
                      key={pref}
                      type="button"
                      className={themePref === pref ? 'seg-opt on' : 'seg-opt'}
                      onClick={() => onTheme(pref)}
                    >
                      {pref === 'system' ? 'System' : pref[0].toUpperCase() + pref.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="m-sec">Limits</div>
              <div className="frow-2">
                <div className="fg">
                  <label className="flabel" htmlFor="set-concurrency">
                    Concurrency
                  </label>
                  <input
                    id="set-concurrency"
                    className="finput"
                    type="number"
                    min={1}
                    value={draft.concurrency}
                    onChange={(e) => patch({ concurrency: num(e.target.value, 1) })}
                  />
                </div>
                <div className="fg">
                  <label className="flabel" htmlFor="set-timeout">
                    Timeout (s)
                  </label>
                  <input
                    id="set-timeout"
                    className="finput"
                    type="number"
                    min={1}
                    value={draft.timeout}
                    onChange={(e) => patch({ timeout: num(e.target.value, 1) })}
                  />
                </div>
              </div>
              <div className="frow-2">
                <div className="fg">
                  <label className="flabel" htmlFor="set-max-urls">
                    Max URLs
                  </label>
                  <input
                    id="set-max-urls"
                    className="finput"
                    type="number"
                    min={1}
                    value={draft.maxUrls}
                    onChange={(e) => patch({ maxUrls: num(e.target.value, 1) })}
                  />
                </div>
                <div className="fg">
                  <label className="flabel" htmlFor="set-max-depth">
                    Max depth
                  </label>
                  <input
                    id="set-max-depth"
                    className="finput"
                    type="number"
                    min={0}
                    placeholder="Unlimited"
                    value={maxDepth}
                    onChange={(e) => setMaxDepth(e.target.value)}
                  />
                  <div className="fhint">Leave empty for unlimited</div>
                </div>
              </div>
              <div className="fg">
                <label className="flabel" htmlFor="set-ua-preset">
                  User-Agent preset
                </label>
                <select
                  id="set-ua-preset"
                  className="finput"
                  value={UA_PRESETS.find((p) => p.ua === draft.userAgent)?.ua ?? UA_CUSTOM}
                  onChange={(e) => {
                    if (e.target.value === UA_CUSTOM) return
                    patch({ userAgent: e.target.value })
                  }}
                >
                  <option value={UA_CUSTOM} disabled hidden>
                    Custom
                  </option>
                  {UA_PRESETS.map((p) => (
                    <option key={p.label} value={p.ua}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <label className="flabel" htmlFor="set-ua">
                  User-Agent
                </label>
                <input
                  id="set-ua"
                  className="finput"
                  value={draft.userAgent}
                  onChange={(e) => patch({ userAgent: e.target.value })}
                />
              </div>

              <div className="m-sec">Discovery</div>
              <ToggleRow
                label="Respect robots.txt"
                checked={draft.respectRobots}
                onChange={(v) => patch({ respectRobots: v })}
              />
              <ToggleRow
                label="Respect nofollow"
                checked={draft.respectNofollow}
                onChange={(v) => patch({ respectNofollow: v })}
              />
              <ToggleRow
                label="Crawl subdomains"
                checked={draft.crawlSubdomains}
                onChange={(v) => patch({ crawlSubdomains: v })}
              />
              <ToggleRow
                label="Crawl XML sitemaps"
                checked={draft.crawlSitemaps}
                onChange={(v) => patch({ crawlSitemaps: v })}
              />
              <div className={draft.crawlSitemaps ? 'fg' : 'fg disabled'}>
                <label className="flabel" htmlFor="set-custom-sitemap">
                  Custom sitemap URL
                </label>
                <input
                  id="set-custom-sitemap"
                  className="finput"
                  placeholder="https://example.com/sitemap.xml"
                  value={draft.customSitemap}
                  disabled={!draft.crawlSitemaps}
                  onChange={(e) => patch({ customSitemap: e.target.value })}
                />
                <div className="fhint">
                  Must be on this site. Leave empty to use robots.txt Sitemap: or /sitemap.xml
                </div>
              </div>
              <ToggleRow
                label="Crawl sitemap only"
                checked={draft.crawlSitemapOnly}
                onChange={(v) => patch({ crawlSitemapOnly: v })}
                disabled={!draft.crawlSitemaps}
              />
              <ToggleRow
                label="Follow internal nofollow"
                checked={draft.followInternalNofollow}
                onChange={(v) => patch({ followInternalNofollow: v })}
                disabled={!draft.respectNofollow}
              />
              <ToggleRow
                label="Follow external nofollow"
                checked={draft.followExternalNofollow}
                onChange={(v) => patch({ followExternalNofollow: v })}
                disabled={!draft.respectNofollow}
              />
              <ToggleRow
                label="Check images"
                checked={draft.checkImages}
                onChange={(v) => patch({ checkImages: v })}
              />
              <ToggleRow
                label="Check CSS"
                checked={draft.checkCss}
                onChange={(v) => patch({ checkCss: v })}
              />
              <ToggleRow
                label="Check JS"
                checked={draft.checkJs}
                onChange={(v) => patch({ checkJs: v })}
              />
            </div>
            <div className="m-ftr">
              <Dialog.Close className="btn btn-default" type="button">
                Cancel
              </Dialog.Close>
              <button className="btn btn-primary" type="button" onClick={() => void save()}>
                Save
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
