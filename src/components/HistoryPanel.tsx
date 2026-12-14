import { useRef, useState } from 'react';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import {
  Check,
  Download,
  ExternalLink,
  History as HistoryIcon,
  Pencil,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import type { DiagramState, HistoryEntry, HistoryType } from '../types/diagram';
import { serializeState } from '../utils/serde';
import { triggerDownload } from '../utils/export';

dayjs.extend(relativeTime);

interface HistoryPanelProps {
  mode: HistoryType;
  onChangeMode: (mode: HistoryType) => void;
  manualEntries: HistoryEntry[];
  autoEntries: HistoryEntry[];
  onSaveSnapshot: () => void;
  onRestore: (state: DiagramState) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onClearActive: () => void;
  onImportEntries: (entries: unknown[]) => void;
  onClose: () => void;
  onNotify: (message: string, variant?: 'success' | 'error') => void;
}

export function HistoryPanel({
  mode,
  onChangeMode,
  manualEntries,
  autoEntries,
  onSaveSnapshot,
  onRestore,
  onDelete,
  onRename,
  onClearActive,
  onImportEntries,
  onClose,
  onNotify
}: HistoryPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const entries = mode === 'manual' ? manualEntries : autoEntries;

  const handleExportHistory = () => {
    const all = [...manualEntries, ...autoEntries];
    if (all.length === 0) {
      onNotify('No history entries to export', 'error');
      return;
    }
    const payload = JSON.stringify(all, null, 2);
    const url = `data:application/json;charset=utf-8,${encodeURIComponent(payload)}`;
    triggerDownload(`mermaid-history-${dayjs().format('YYYY-MM-DD-HHmmss')}.json`, url);
    onNotify('History exported as JSON');
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        onNotify('Invalid history JSON file', 'error');
        return;
      }
      onImportEntries(parsed);
    } catch {
      onNotify('Could not read history JSON file', 'error');
    } finally {
      event.target.value = '';
    }
  };

  return (
    <aside
      aria-label="Diagram history"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50/70 px-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          <HistoryIcon className="h-4 w-4 text-slate-500" />
          <span>History</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Save current diagram to history"
            title="Save snapshot (Ctrl/Cmd+S)"
            onClick={onSaveSnapshot}
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Save className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Import history JSON"
            title="Import history JSON"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Export history JSON"
            title="Export history JSON"
            onClick={handleExportHistory}
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Clear current history list"
            title="Clear current tab"
            onClick={onClearActive}
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Close history panel"
            title="Close history"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-800">
        <div role="tablist" aria-label="History type" className="flex w-full gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'manual'}
            onClick={() => onChangeMode('manual')}
            className={`flex-1 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
              mode === 'manual'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Saved ({manualEntries.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'auto'}
            onClick={() => onChangeMode('auto')}
            className={`flex-1 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
              mode === 'auto'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Timeline ({autoEntries.length})
          </button>
        </div>
      </div>

      {/* Entries List */}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {entries.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
            <HistoryIcon className="h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {mode === 'manual' ? 'No saved snapshots yet' : 'No automatic timeline snapshots yet'}
            </p>
            <p className="max-w-56 text-xs text-slate-500 dark:text-slate-400">
              {mode === 'manual'
                ? 'Click Save above or press Ctrl/Cmd+S to capture a named revision.'
                : 'Snapshots are captured automatically every minute while editing.'}
            </p>
            {mode === 'manual' && (
              <button
                type="button"
                onClick={onSaveSnapshot}
                className="mt-1 rounded-lg bg-[#E0004D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C20042]"
              >
                Save Current Snapshot
              </button>
            )}
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
            {entries.map((entry) => {
              const openUrl = `${window.location.pathname}#${serializeState(entry.state)}`;
              const isEditing = editingId === entry.id;

              return (
                <li key={entry.id} className="py-2.5 px-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            aria-label="Rename history snapshot"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                onRename(entry.id, editingName);
                                setEditingId(null);
                              } else if (e.key === 'Escape') {
                                setEditingId(null);
                              }
                            }}
                            autoFocus
                            className="w-full rounded border border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-white"
                          />
                          <button
                            type="button"
                            aria-label="Confirm rename"
                            onClick={() => {
                              onRename(entry.id, editingName);
                              setEditingId(null);
                            }}
                            className="rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {entry.name}
                          </span>
                          <button
                            type="button"
                            aria-label={`Rename ${entry.name}`}
                            title="Rename"
                            onClick={() => {
                              setEditingId(entry.id);
                              setEditingName(entry.name);
                            }}
                            className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                      <div className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        <span>{dayjs(entry.time).fromNow()}</span>
                        <span aria-hidden="true">·</span>
                        <span>{new Date(entry.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <a
                        href={openUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${entry.name} in new tab`}
                        title="Open in new tab"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        aria-label={`Restore ${entry.name}`}
                        title="Restore this version"
                        onClick={() => onRestore(entry.state)}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${entry.name}`}
                        title="Delete this version"
                        onClick={() => onDelete(entry.id)}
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

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportFile}
      />
    </aside>
  );
}
