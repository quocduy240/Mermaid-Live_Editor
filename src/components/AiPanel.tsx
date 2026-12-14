// src/components/AiPanel.tsx
import { useState } from 'react';
import { AlertTriangle, Check, Copy, KeyRound, LayoutGrid, Loader2, Sparkles, Wand2, X } from 'lucide-react';
import { DIAGRAM_KINDS, MAX_SOURCE_LENGTH } from '../domain/DiagramRequest';
import type { AiFormInput, useAiDiagram } from './useAiDiagram';
import type { useVisualSuggestions } from './useVisualSuggestions';
import { VisualPreview } from './VisualPreview';

type AiController = ReturnType<typeof useAiDiagram>;
type VisualsController = ReturnType<typeof useVisualSuggestions>;
type Mode = 'ideas' | 'diagram';

interface AiPanelProps {
  ai: AiController;
  visuals: VisualsController;
  hasToken: boolean;
  onRequestToken: () => void;
  onApply: (code: string) => void;
  onClose: () => void;
  onNotify: (message: string, variant?: 'success' | 'error') => void;
}

const KIND_LABELS: Record<string, string> = {
  auto: 'Auto (AI chooses)',
  flowchart: 'Flowchart',
  mindmap: 'Mind map',
  sequenceDiagram: 'Sequence',
  timeline: 'Timeline',
  gantt: 'Gantt',
  erDiagram: 'ER diagram',
  classDiagram: 'Class diagram',
  'stateDiagram-v2': 'State diagram'
};

const PHASE_LABELS = {
  generating: 'Generating',
  validating: 'Checking syntax',
  repairing: 'Fixing syntax',
  done: 'Done'
} as const;

export function AiPanel({ ai, visuals, hasToken, onRequestToken, onApply, onClose, onNotify }: AiPanelProps) {
  const [mode, setMode] = useState<Mode>('ideas');
  const [form, setForm] = useState<AiFormInput>({
    sourceText: '',
    kind: 'auto',
    direction: 'TD',
    language: 'vi',
    detail: 'normal'
  });
  const { state } = ai;
  const running = state.status === 'running' || visuals.state.status === 'running';

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!hasToken) {
      onRequestToken();
      return;
    }
    if (mode === 'ideas') {
      await visuals.suggest(form.sourceText, form.language);
    } else {
      await ai.generate(form);
    }
  };

  const tabClass = (active: boolean) =>
    `flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
      active
        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
    }`;

  const selectClass =
    'w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-[#E0004D] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

  return (
    <aside
      aria-label="AI diagram generator"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50/70 px-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          <Sparkles className="h-4 w-4 text-[#E0004D]" />
          <span>AI diagram</span>
        </div>
        <button
          type="button"
          aria-label="Close AI panel"
          onClick={onClose}
          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!hasToken && (
          <div className="m-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              AI needs the admin token.{' '}
              <button type="button" onClick={onRequestToken} className="font-semibold underline">
                Enter token
              </button>
            </span>
          </div>
        )}

        <div role="tablist" aria-label="AI mode" className="mx-3 mt-3 flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          <button type="button" role="tab" aria-selected={mode === 'ideas'} onClick={() => setMode('ideas')} className={tabClass(mode === 'ideas')}>
            <LayoutGrid className="h-3.5 w-3.5" />
            3 visual ideas
          </button>
          <button type="button" role="tab" aria-selected={mode === 'diagram'} onClick={() => setMode('diagram')} className={tabClass(mode === 'diagram')}>
            <Wand2 className="h-3.5 w-3.5" />
            One diagram
          </button>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-2.5 p-3">
          <label htmlFor="ai-source" className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Paste a paragraph, outline or process to visualise
          </label>
          <textarea
            id="ai-source"
            rows={7}
            maxLength={MAX_SOURCE_LENGTH}
            value={form.sourceText}
            onChange={(e) => setForm((f) => ({ ...f, sourceText: e.target.value }))}
            placeholder="VD: Quy trình nấu gạo lứt: vo gạo, ngâm 6–8 tiếng, nấu với tỉ lệ nước 1:2, ủ 15 phút, xới đều"
            className="w-full resize-y rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#E0004D] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <div className="text-right text-[10px] tabular-nums text-slate-400">
            {form.sourceText.length}/{MAX_SOURCE_LENGTH}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {mode === 'diagram' && (
            <label className="flex flex-col gap-1 text-[11px] text-slate-500">
              Type
              <select
                className={selectClass}
                value={form.kind}
                onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}
              >
                {DIAGRAM_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABELS[k] ?? k}
                  </option>
                ))}
              </select>
            </label>
            )}
            {mode === 'diagram' && (
            <label className="flex flex-col gap-1 text-[11px] text-slate-500">
              Detail
              <select
                className={selectClass}
                value={form.detail}
                onChange={(e) => setForm((f) => ({ ...f, detail: e.target.value as AiFormInput['detail'] }))}
              >
                <option value="brief">Brief (≤ 8 nodes)</option>
                <option value="normal">Normal (≤ 15)</option>
                <option value="detailed">Detailed (≤ 30)</option>
              </select>
            </label>
            )}
            <label className="flex flex-col gap-1 text-[11px] text-slate-500">
              Labels
              <select
                className={selectClass}
                value={form.language}
                onChange={(e) => setForm((f) => ({ ...f, language: e.target.value as AiFormInput['language'] }))}
              >
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
              </select>
            </label>
            {mode === 'diagram' && form.kind === 'flowchart' && (
              <label className="flex flex-col gap-1 text-[11px] text-slate-500">
                Direction
                <select
                  className={selectClass}
                  value={form.direction}
                  onChange={(e) => setForm((f) => ({ ...f, direction: e.target.value as AiFormInput['direction'] }))}
                >
                  <option value="TD">Top → down</option>
                  <option value="LR">Left → right</option>
                </select>
              </label>
            )}
          </div>

          <button
            type="submit"
            disabled={running || form.sourceText.trim().length < 10}
            className="mt-1 flex items-center justify-center gap-1.5 rounded-lg bg-[#E0004D] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#C20042] disabled:opacity-50"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
            <span>{running ? 'Working…' : mode === 'ideas' ? 'Suggest 3 visuals' : 'Generate diagram'}</span>
          </button>
        </form>

        {mode === 'ideas' && visuals.state.status === 'running' && (
          <p role="status" className="px-3 text-xs text-slate-500 dark:text-slate-400">
            Designing visuals and checking that each one renders…
          </p>
        )}

        {mode === 'ideas' && visuals.state.status === 'failed' && visuals.state.error && (
          <div role="alert" className="mx-3 mt-1 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="break-words">{visuals.state.error}</span>
          </div>
        )}

        {mode === 'ideas' && visuals.state.status === 'done' && (
          <ul aria-label="Visual suggestions" className="flex flex-col gap-3 p-3">
            {visuals.state.items.map((item, index) => (
              <li key={`${index}-${item.title}`} className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5 dark:border-slate-800">
                  <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{item.title}</span>
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800">
                    {item.engine === 'infographic' ? 'Infographic' : item.diagramType}
                  </span>
                </div>
                <VisualPreview code={item.code} height={200} />
                <div className="border-t border-slate-100 p-2 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onApply(item.code)}
                    className="w-full rounded-lg bg-[#E0004D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C20042]"
                  >
                    Use this visual
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {mode === 'diagram' && running && state.progress && (
          <p role="status" className="px-3 text-xs text-slate-500 dark:text-slate-400">
            {PHASE_LABELS[state.progress.phase]} — attempt {state.progress.attempt}/{state.progress.max}
          </p>
        )}

        {mode === 'diagram' && state.status === 'failed' && state.error && (
          <div role="alert" className="mx-3 mt-1 flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="break-words">{state.error}</span>
            </div>
            {state.failedCode && (
              <button
                type="button"
                onClick={() => onApply(state.failedCode ?? '')}
                className="self-start font-semibold underline"
              >
                Open the last attempt in the editor anyway
              </button>
            )}
          </div>
        )}

        {mode === 'diagram' && state.status === 'done' && state.result && (
          <div className="m-3 flex flex-col gap-2 rounded-lg border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5 text-[11px] text-slate-500 dark:border-slate-800">
              <span>
                {state.result.diagramType} · {state.result.attempts} attempt{state.result.attempts > 1 ? 's' : ''}
              </span>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <VisualPreview code={state.result.code} />
            <div className="flex items-center gap-1.5 border-t border-slate-100 p-2 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onApply(state.result?.code ?? '')}
                className="flex-1 rounded-lg bg-[#E0004D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C20042]"
              >
                Replace editor code
              </button>
              <button
                type="button"
                aria-label="Copy generated code"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(state.result?.code ?? '');
                    onNotify('Mermaid code copied');
                  } catch {
                    onNotify('Clipboard copy failed', 'error');
                  }
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
