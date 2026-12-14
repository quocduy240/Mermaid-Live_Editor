import { useRef, type KeyboardEvent } from 'react';
import { AlertTriangle, BookOpen, Code2, Loader2, Settings, Sparkles, Wand2 } from 'lucide-react';
import type { EditorMode, ErrorMarker } from '../types/diagram';
import { getDiagramDocumentationUrl } from '../utils/diagramTypes';
import { formatJSON } from '../utils/serde';

interface CodeEditorProps {
  editorMode: EditorMode;
  onChangeMode: (mode: EditorMode) => void;
  code: string;
  configText: string;
  onChangeCode: (next: string) => void;
  onChangeConfig: (next: string) => void;
  diagramType?: string;
  error?: string;
  errorMarkers: ErrorMarker[];
  onSaveSnapshot: () => void;
  /** Shown on syntax errors (not JSON config errors) when provided. */
  onFixWithAi?: () => void;
  aiFixing?: boolean;
}

export function CodeEditor({
  editorMode,
  onChangeMode,
  code,
  configText,
  onChangeCode,
  onChangeConfig,
  diagramType,
  error,
  errorMarkers,
  onSaveSnapshot,
  onFixWithAi,
  aiFixing = false
}: CodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const activeValue = editorMode === 'code' ? code : configText;
  const lines = activeValue.split('\n');
  const errorLineSet = new Set<number>();
  for (const marker of errorMarkers) {
    for (let l = marker.startLineNumber; l <= marker.endLineNumber; l++) {
      errorLineSet.add(l);
    }
  }

  const docsUrl = getDiagramDocumentationUrl(diagramType, editorMode);

  const handleScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleChange = (next: string) => {
    if (editorMode === 'code') {
      onChangeCode(next);
    } else {
      onChangeConfig(next);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      onSaveSnapshot();
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      const target = event.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const nextValue = `${activeValue.slice(0, start)}  ${activeValue.slice(end)}`;
      handleChange(nextValue);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 2;
          textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  };

  const handleFormatConfig = () => {
    try {
      const parsed = JSON.parse(configText);
      onChangeConfig(formatJSON(parsed));
    } catch {
      // Keep invalid JSON as-is so the error banner remains visible
    }
  };

  return (
    <section
      aria-label="Diagram editor"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Card Header with Code / Config Tabs + Docs Link */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-3 dark:border-slate-800 dark:bg-slate-900">
        <div role="tablist" aria-label="Editor mode" className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
          <button
            type="button"
            role="tab"
            aria-selected={editorMode === 'code'}
            onClick={() => onChangeMode('code')}
            className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
              editorMode === 'code'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Code</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={editorMode === 'config'}
            onClick={() => onChangeMode('config')}
            className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
              editorMode === 'config'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Config</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {editorMode === 'config' && (
            <button
              type="button"
              onClick={handleFormatConfig}
              title="Format JSON configuration"
              className="flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Sparkles className="h-3 w-3" />
              <span>Format</span>
            </button>
          )}
          <a
            href={docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="diagram-documentation-button"
            title={`Open ${diagramType ?? 'Mermaid'} documentation`}
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Docs</span>
          </a>
        </div>
      </div>

      {/* Line-numbered Monospace Editor */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden bg-white dark:bg-slate-950">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-11 shrink-0 select-none overflow-hidden border-r border-slate-100 bg-slate-50/50 py-3 pr-2 text-right font-mono text-xs leading-6 text-slate-400 tabular-nums dark:border-slate-800/80 dark:bg-slate-900/50 dark:text-slate-500"
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const hasError = Boolean(error) && errorLineSet.has(lineNum);
            return (
              <div
                key={lineNum}
                className={
                  hasError
                    ? 'bg-rose-100/80 pr-1 font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    : ''
                }
              >
                {lineNum}
              </div>
            );
          })}
        </div>

        <textarea
          ref={textareaRef}
          aria-label={editorMode === 'code' ? 'Mermaid diagram code editor' : 'Mermaid JSON configuration editor'}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          value={activeValue}
          onChange={(e) => handleChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          placeholder={
            editorMode === 'code'
              ? 'Enter Mermaid diagram syntax...'
              : '{\n  "theme": "default"\n}'
          }
          className="h-full w-full flex-1 resize-none overflow-auto whitespace-pre border-0 bg-transparent px-3 py-3 font-mono text-[13px] leading-6 text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-600"
        />
      </div>

      {/* Syntax / JSON Error Banner */}
      {error && (
        <div
          data-testid="error-container"
          role="alert"
          className="flex max-h-28 shrink-0 items-start gap-2 overflow-y-auto border-t border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <pre className="min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed">
            {error}
          </pre>
          {onFixWithAi && editorMode === 'code' && !error.startsWith('Config JSON error') && (
            <button
              type="button"
              onClick={onFixWithAi}
              disabled={aiFixing}
              className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-rose-300 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900"
            >
              {aiFixing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
              <span>{aiFixing ? 'Fixing…' : 'Fix with AI'}</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
