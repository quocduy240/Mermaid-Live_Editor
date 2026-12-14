import { useCallback, useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import {
  Cloud,
  Copy,
  ExternalLink,
  FolderOpen,
  ImageOff,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X
} from 'lucide-react';
import type { CloudDiagramRecord } from '../shared/cloudContracts';
import type { DiagramState } from '../types/diagram';
import {
  deleteCloudDiagram,
  fetchCloudDiagrams,
  imageUrls,
  saveCloudDiagram,
  updateCloudDiagram
} from '../utils/cloudApi';
import { buildCloudSnapshots } from '../utils/snapshot';

export interface CloudLink {
  slug: string;
  title: string;
}

dayjs.extend(relativeTime);

interface CloudLibraryPanelProps {
  code: string;
  configText: string;
  rough: boolean;
  diagramType?: string;
  hasToken: boolean;
  currentCloud: CloudLink | null;
  onRequestToken: () => void;
  onCloudLinked: (record: CloudDiagramRecord) => void;
  onLoadDiagram: (state: DiagramState, record: CloudDiagramRecord) => void;
  onClose: () => void;
  onNotify: (message: string, variant?: 'success' | 'error') => void;
}

export function CloudLibraryPanel({
  code,
  configText,
  rough,
  diagramType,
  hasToken,
  currentCloud,
  onRequestToken,
  onCloudLinked,
  onLoadDiagram,
  onClose,
  onNotify
}: CloudLibraryPanelProps) {
  const [diagrams, setDiagrams] = useState<CloudDiagramRecord[]>([]);
  const [loading, setLoading] = useState(hasToken);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [search, setSearch] = useState('');

  const loadList = useCallback(async () => {
    if (!hasToken) {
      setDiagrams([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const items = await fetchCloudDiagrams();
      setDiagrams(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load cloud library');
    } finally {
      setLoading(false);
    }
  }, [hasToken]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    setTitle(currentCloud?.title ?? '');
  }, [currentCloud?.slug, currentCloud?.title]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return diagrams;
    return diagrams.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        (item.diagramType ?? '').toLowerCase().includes(q)
    );
  }, [diagrams, search]);

  const persist = async (mode: 'create' | 'update') => {
    const trimmed = title.trim() || currentCloud?.title || '';
    if (!trimmed) {
      onNotify('Please enter a diagram title before saving', 'error');
      return;
    }
    if (!hasToken) {
      onRequestToken();
      return;
    }

    setSaving(true);
    try {
      const snapshots = await buildCloudSnapshots(code, configText, rough, trimmed);
      const payload = {
        title: trimmed,
        code,
        config: configText || '{}',
        rough,
        diagramType,
        ...snapshots
      };
      if (mode === 'update' && currentCloud) {
        const updated = await updateCloudDiagram(currentCloud.slug, payload);
        setDiagrams((prev) => [updated, ...prev.filter((d) => d.slug !== updated.slug)]);
        onCloudLinked(updated);
        onNotify(`Updated "${updated.title}" (v${updated.version})`);
      } else {
        const created = await saveCloudDiagram(payload);
        setDiagrams((prev) => [created, ...prev]);
        onCloudLinked(created);
        onNotify(`Saved "${created.title}" to the cloud`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cloud save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    await persist(currentCloud ? 'update' : 'create');
  };

  const handleDelete = async (item: CloudDiagramRecord) => {
    try {
      await deleteCloudDiagram(item.slug);
      setDiagrams((prev) => prev.filter((d) => d.slug !== item.slug));
      onNotify(`Deleted "${item.title}"`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete cloud diagram', 'error');
    }
  };

  return (
    <aside
      aria-label="Cloud library"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50/70 px-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          <Cloud className="h-4 w-4 text-[#E0004D]" />
          <span>Cloud Library</span>
        </div>
        <button
          type="button"
          aria-label="Close cloud library"
          title="Close cloud library"
          onClick={onClose}
          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Save Form */}
      <form
        onSubmit={handleSave}
        className="flex shrink-0 flex-col gap-2 border-b border-slate-100 p-3 dark:border-slate-800"
      >
        <label htmlFor="cloud-diagram-title" className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {currentCloud ? (
            <>
              Editing cloud diagram <span className="font-mono">{currentCloud.slug}</span>
            </>
          ) : (
            'Save current diagram to the cloud'
          )}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id="cloud-diagram-title"
            type="text"
            placeholder="e.g. Checkout Flow v2"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#E0004D] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={saving}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#E0004D] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#C20042] disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : currentCloud ? (
              <RefreshCw className="h-3.5 w-3.5" />
            ) : (
              <UploadCloud className="h-3.5 w-3.5" />
            )}
            <span>{currentCloud ? 'Update' : 'Save'}</span>
          </button>
        </div>
        {currentCloud && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void persist('create')}
            className="self-start text-[11px] font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline disabled:opacity-50 dark:text-slate-400 dark:hover:text-slate-200"
          >
            Save as a new diagram instead
          </button>
        )}
      </form>

      {/* Search */}
      <div className="shrink-0 border-b border-slate-100 px-3 py-2 dark:border-slate-800">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            aria-label="Filter cloud diagrams"
            placeholder="Search saved diagrams..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-300 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </div>

      {/* List */}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {!hasToken ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
            <KeyRound className="h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Admin token required</p>
            <p className="max-w-56 text-xs text-slate-500 dark:text-slate-400">
              Enter the admin token to list, save and update cloud diagrams.
            </p>
            <button
              type="button"
              onClick={onRequestToken}
              className="mt-1 rounded-lg bg-[#E0004D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C20042]"
            >
              Enter admin token
            </button>
          </div>
        ) : loading ? (
          <div className="flex h-40 items-center justify-center text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            <span>Loading cloud diagrams...</span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center gap-2 p-6 text-center">
            <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
            <button
              type="button"
              onClick={() => void loadList()}
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
            <Cloud className="h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {diagrams.length === 0 ? 'No cloud diagrams saved yet' : 'No matching diagrams'}
            </p>
            <p className="max-w-56 text-xs text-slate-500 dark:text-slate-400">
              Save any diagram above to get a short link and embeddable SVG/PNG images.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((item) => {
              const shortUrl = `${window.location.origin}/s/${item.slug}`;
              const urls = imageUrls(item.slug);
              const imageUrl = item.r2PngKey ? urls.png : item.r2SvgKey ? urls.svg : undefined;

              return (
                <li key={item.id} className="px-1.5 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        <span>{item.diagramType ?? 'diagram'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{dayjs(item.updatedAt).fromNow()}</span>
                        {!item.r2PngKey && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className="flex items-center gap-0.5 text-amber-600 dark:text-amber-400"
                              title="No PNG yet — open it and press Update"
                            >
                              <ImageOff className="h-3 w-3" />
                              No PNG
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={`Load ${item.title}`}
                        title="Open in editor"
                        onClick={() =>
                          onLoadDiagram(
                            {
                              code: item.code,
                              mermaid: item.config,
                              rough: item.rough,
                              grid: true,
                              panZoom: true,
                              editorMode: 'code'
                            },
                            item
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Copy short link for ${item.title}`}
                        title="Copy /s/ short link"
                        onClick={async () => {
                          await navigator.clipboard.writeText(shortUrl);
                          onNotify('Short link copied');
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      {imageUrl && (
                        <a
                          href={imageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open image for ${item.title}`}
                          title="Open embeddable image"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        aria-label={`Delete ${item.title}`}
                        title="Delete from cloud"
                        onClick={() => void handleDelete(item)}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
