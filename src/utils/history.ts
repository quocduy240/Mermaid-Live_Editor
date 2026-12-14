import type { DiagramState, HistoryEntry, HistoryType } from '../types/diagram';

export const MAX_AUTO_HISTORY_LENGTH = 30;

const ADJECTIVES = [
  'amber',
  'brisk',
  'calm',
  'clear',
  'crisp',
  'deep',
  'fast',
  'fine',
  'keen',
  'light',
  'neat',
  'pure',
  'sharp',
  'silver',
  'steady',
  'warm'
];

const NOUNS = [
  'arch',
  'branch',
  'bridge',
  'canvas',
  'chart',
  'flow',
  'graph',
  'grid',
  'leaf',
  'link',
  'map',
  'node',
  'path',
  'plan',
  'root',
  'tree'
];

export function generateSlugName(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  return `${adj}-${noun}`;
}

export function createEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `hist-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function stateKey(state: DiagramState): string {
  return JSON.stringify({ code: state.code, mermaid: state.mermaid });
}

export function addHistoryEntry(
  entries: HistoryEntry[],
  state: DiagramState,
  type: HistoryType,
  maxLength?: number
): { added: boolean; next: HistoryEntry[] } {
  if (entries.length > 0 && stateKey(entries[0].state) === stateKey(state)) {
    return { added: false, next: entries };
  }
  const entry: HistoryEntry = {
    id: createEntryId(),
    name: generateSlugName(),
    state: { ...state },
    time: Date.now(),
    type
  };
  const trimmed = maxLength && entries.length >= maxLength ? entries.slice(0, maxLength - 1) : entries;
  return { added: true, next: [entry, ...trimmed] };
}

export function renameHistoryEntry(
  entries: HistoryEntry[],
  id: string,
  name: string
): HistoryEntry[] {
  const trimmed = name.trim();
  if (!trimmed) {
    return entries;
  }
  return entries.map((entry) => (entry.id === id ? { ...entry, name: trimmed } : entry));
}

export function removeHistoryEntry(entries: HistoryEntry[], id: string): HistoryEntry[] {
  return entries.filter((entry) => entry.id !== id);
}

export interface RestoreHistoryResult {
  manual: HistoryEntry[];
  auto: HistoryEntry[];
  restored: number;
  invalid: number;
  duplicates: number;
}

export function isValidHistoryEntry(entry: unknown): entry is HistoryEntry {
  if (typeof entry !== 'object' || entry === null) {
    return false;
  }
  const candidate = entry as Partial<HistoryEntry>;
  return (
    (candidate.type === 'auto' || candidate.type === 'manual') &&
    typeof candidate.time === 'number' &&
    Number.isFinite(candidate.time) &&
    typeof candidate.state === 'object' &&
    candidate.state !== null &&
    typeof candidate.state.code === 'string'
  );
}

export function mergeImportedHistory(
  currentManual: HistoryEntry[],
  currentAuto: HistoryEntry[],
  incomingRaw: unknown[]
): RestoreHistoryResult {
  const valid = incomingRaw.filter(isValidHistoryEntry).map((entry) => ({
    ...entry,
    id: entry.id || createEntryId(),
    name: entry.name || generateSlugName()
  }));
  const invalid = incomingRaw.length - valid.length;

  const existingManualIds = new Set(currentManual.map((e) => e.id));
  const existingAutoIds = new Set(currentAuto.map((e) => e.id));

  const freshManual = valid.filter((e) => e.type === 'manual' && !existingManualIds.has(e.id));
  const freshAuto = valid.filter((e) => e.type === 'auto' && !existingAutoIds.has(e.id));

  const manual = [...currentManual, ...freshManual].sort((a, b) => b.time - a.time);
  const auto = [...currentAuto, ...freshAuto]
    .sort((a, b) => b.time - a.time)
    .slice(0, MAX_AUTO_HISTORY_LENGTH);

  const restored = freshManual.length + freshAuto.length;
  const duplicates = valid.length - restored;

  return { manual, auto, restored, invalid, duplicates };
}
