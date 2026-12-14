import { useMemo, useState } from 'react';
import { Check, Code2, Copy, Image as ImageIcon, Link2, Loader2, Share2, X } from 'lucide-react';
import { MERMAID_LOOKS, MERMAID_THEMES } from '../types/diagram';
import { detectEngine } from '../domain/DiagramEngine';
import type { CloudDiagramRecord } from '../shared/cloudContracts';
import { imageUrls, saveCloudDiagram } from '../utils/cloudApi';
import { buildCloudSnapshots } from '../utils/snapshot';
import type { CloudLink } from './CloudLibraryPanel';
import { serializeState } from '../utils/serde';
import { MermaidMark } from './Navbar';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  code: string;
  configText: string;
  rough: boolean;
  diagramType?: string;
  hasToken: boolean;
  currentCloud: CloudLink | null;
  onRequestToken: () => void;
  onCloudLinked: (record: CloudDiagramRecord) => void;
  onNotify: (message: string, variant?: 'success' | 'error') => void;
}

export function ShareModal({
  open,
  onClose,
  code,
  configText,
  rough,
  diagramType,
  hasToken,
  currentCloud,
  onRequestToken,
  onCloudLinked,
  onNotify
}: ShareModalProps) {
  const parsedConfig = useMemo(() => {
    try {
      return JSON.parse(configText || '{}') as Record<string, unknown>;
    } catch {
      return {};
    }
  }, [configText]);

  const [theme, setTheme] = useState<string>(
    typeof parsedConfig.theme === 'string' ? parsedConfig.theme : 'default'
  );
  const [look, setLook] = useState<string>(
    typeof parsedConfig.look === 'string' ? parsedConfig.look : 'classic'
  );
  const [mode, setMode] = useState<'light' | 'dark'>(
    theme.includes('dark') ? 'dark' : 'light'
  );
  const [width, setWidth] = useState('100%');
  const [height, setHeight] = useState('480');
  const [controls, setControls] = useState(true);
  const [grid, setGrid] = useState(true);
  const [showPreview, setShowPreview] = useState(false);
  const [format, setFormat] = useState<'iframe' | 'webComponent'>('iframe');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [shortTitle, setShortTitle] = useState('Shared Diagram');
  const [shortLink, setShortLink] = useState<string | null>(null);
  const [creatingShort, setCreatingShort] = useState(false);

  const embedUrl = useMemo(() => {
    const mergedConfig = {
      ...parsedConfig,
      theme,
      look
    };
    const serialized = serializeState({
      code,
      mermaid: JSON.stringify(mergedConfig),
      rough: look === 'handDrawn',
      panZoom: controls,
      grid
    });
    const params = new URLSearchParams({
      embed: '1',
      mode,
      controls: controls ? '1' : '0',
      grid: grid ? '1' : '0'
    });
    return `${window.location.origin}${window.location.pathname}?${params.toString()}#${serialized}`;
  }, [code, parsedConfig, theme, look, mode, controls, grid]);

  const snippet = useMemo(() => {
    if (format === 'iframe') {
      return `<iframe src="${embedUrl}" width="${width}" height="${height}" style="border: 1px solid #e2e8f0; border-radius: 8px;" sandbox="allow-scripts allow-same-origin" loading="lazy"></iframe>`;
    }
    return `<pre class="mermaid">\n${code.trim()}\n</pre>\n<script type="module">\n  import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@12/dist/mermaid.esm.min.mjs';\n  mermaid.initialize({ startOnLoad: true, theme: '${theme}', look: '${look}' });\n</script>`;
  }, [format, embedUrl, width, height, code, theme, look]);

  if (!open) return null;

  const copyValue = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      onNotify(`${label} copied`);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      onNotify('Clipboard copy failed', 'error');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2
              id="share-dialog-title"
              className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white"
            >
              <Share2 className="h-5 w-5 text-[#E0004D]" />
              <span>Shareable Links & Embed</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Diagram data is encoded in the URL hash and stays in your browser.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close share dialog"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto p-5">
          {/* Direct Link */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              <MermaidMark />
              <span>Direct Editor URL</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                aria-label="Shareable URL"
                value={window.location.href}
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => copyValue('url', window.location.href, 'Share link')}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#E0004D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C20042]"
              >
                {copiedKey === 'url' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedKey === 'url' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Cloudflare Short Link */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              <Link2 className="h-4 w-4 text-slate-500" />
              <span>Cloud Short Link (D1 + KV + R2)</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                aria-label="Short link title"
                placeholder="Diagram title"
                value={shortTitle}
                onChange={(e) => setShortTitle(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={creatingShort}
                onClick={async () => {
                  const trimmed = shortTitle.trim() || 'Shared Diagram';
                  if (!hasToken) {
                    onRequestToken();
                    return;
                  }
                  setCreatingShort(true);
                  try {
                    const snapshots = await buildCloudSnapshots(code, configText, rough, trimmed);
                    const created = await saveCloudDiagram({
                      title: trimmed,
                      code,
                      config: configText || '{}',
                      rough,
                      diagramType,
                      projectKey: currentCloud?.projectKey ?? 'general',
                      tags: [],
                      ...snapshots
                    });
                    const link = `${window.location.origin}/s/${created.slug}`;
                    setShortLink(link);
                    onCloudLinked(created);
                    onNotify('Short link and images created');
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Short link failed', 'error');
                  } finally {
                    setCreatingShort(false);
                  }
                }}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-200 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {creatingShort ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>Create Short Link</span>
              </button>
            </div>
            {shortLink && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  aria-label="Generated short link"
                  value={shortLink}
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                />
                <button
                  type="button"
                  onClick={() => copyValue('short', shortLink, 'Short link')}
                  className="flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#E0004D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C20042]"
                >
                  {copiedKey === 'short' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedKey === 'short' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Embed as image (for articles on other websites) */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              <ImageIcon className="h-4 w-4 text-slate-500" />
              <span>Embed as image in articles</span>
            </div>
            {currentCloud ? (
              (() => {
                const urls = imageUrls(currentCloud.slug);
                const alt = currentCloud.title.replace(/"/g, '&quot;');
                const isInfographic = detectEngine(code) === 'infographic';
                const items: Array<[string, string, string]> = [
                  ['img-png', 'PNG URL', urls.png],
                  ...(isInfographic ? [] : [['img-svg', 'SVG URL', urls.svg] as [string, string, string]]),
                  ['img-og', 'Social image (1200×630)', urls.og],
                  ['img-share', 'Share link (with preview)', urls.edit],
                  ['img-html', 'HTML', `<img src="${urls.png}" alt="${alt}" loading="lazy">`],
                  ['img-md', 'Markdown', `![${currentCloud.title}](${urls.png})`],
                  ['img-md-edit', 'Markdown + edit link', `[![${currentCloud.title}](${urls.png})](${urls.edit})`],
                  ['img-bo3', 'bo3 shortcode', `[diagram slug="${currentCloud.slug}" caption="${alt}"]`]
                ];
                return (
                  <ul className="flex flex-col gap-1.5">
                    {items.map(([key, label, value]) => (
                      <li key={key} className="flex items-center gap-2">
                        <span className="w-32 shrink-0 text-[11px] text-slate-500">{label}</span>
                        <input
                          type="text"
                          readOnly
                          aria-label={label}
                          value={value}
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        />
                        <button
                          type="button"
                          onClick={() => copyValue(key, value, label)}
                          aria-label={`Copy ${label}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          {copiedKey === key ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </li>
                    ))}
                    <li className="text-[11px] text-slate-500 dark:text-slate-400">
                      Images refresh within ~5 minutes after you press Update in the Cloud Library.
                    </li>
                  </ul>
                );
              })()
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create a short link above (or save from the Cloud Library) to get stable PNG/SVG URLs for your articles.
              </p>
            )}
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800" />

          {/* Embed Builder */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              <Code2 className="h-4 w-4 text-slate-500" />
              <span>Embed in Website or Docs</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>Theme</span>
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {MERMAID_THEMES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>Look</span>
                <select
                  value={look}
                  onChange={(e) => setLook(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {MERMAID_LOOKS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>Width</span>
                <input
                  type="text"
                  value={width}
                  onChange={(e) => setWidth(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>Height</span>
                <input
                  type="text"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {(['light', 'dark'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                      mode === m
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={controls}
                  onChange={(e) => setControls(e.target.checked)}
                  className="accent-[#E0004D]"
                />
                <span>Controls</span>
              </label>

              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={grid}
                  onChange={(e) => setGrid(e.target.checked)}
                  className="accent-[#E0004D]"
                />
                <span>Grid</span>
              </label>

              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={showPreview}
                  onChange={(e) => setShowPreview(e.target.checked)}
                  className="accent-[#E0004D]"
                />
                <span>Preview</span>
              </label>
            </div>

            {showPreview && (
              <iframe
                data-testid="embed-preview"
                src={embedUrl}
                title="Embed preview"
                className="h-52 w-full rounded-xl border border-slate-200 dark:border-slate-700"
                sandbox="allow-scripts allow-same-origin"
              />
            )}

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setFormat('iframe')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                      format === 'iframe'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    iframe
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat('webComponent')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                      format === 'webComponent'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    ESM Snippet
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => copyValue('snippet', snippet, 'Embed snippet')}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {copiedKey === 'snippet' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedKey === 'snippet' ? 'Copied' : 'Copy Snippet'}</span>
                </button>
              </div>

              <textarea
                data-testid="embed-snippet"
                readOnly
                rows={4}
                aria-label="Embed code snippet"
                value={snippet}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
