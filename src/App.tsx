import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionsPanel } from './components/ActionsPanel';
import { AdminTokenModal } from './components/AdminTokenModal';
import { AiPanel } from './components/AiPanel';
import { CloudLibraryPanel, type CloudLink } from './components/CloudLibraryPanel';
import { CodeEditor } from './components/CodeEditor';
import { DiagramPreview } from './components/DiagramPreview';
import {
  PanZoomToolbar,
  SyncRoughToolbar,
  VersionSecurityToolbar
} from './components/FloatingToolbars';
import { HistoryPanel } from './components/HistoryPanel';
import { Navbar } from './components/Navbar';
import { PresetPanel } from './components/PresetPanel';
import { PrivacyModal } from './components/PrivacyModal';
import { ShareModal } from './components/ShareModal';
import { ToastContainer, type ToastItem } from './components/Toast';
import { useAiDiagram } from './components/useAiDiagram';
import { useVisualSuggestions } from './components/useVisualSuggestions';
import type { CloudDiagramRecord } from './shared/cloudContracts';
import {
  defaultState,
  type DiagramState,
  type EditorMode,
  type ErrorMarker,
  type HistoryEntry,
  type HistoryType,
  type Point
} from './types/diagram';
import { detectEngine } from './domain/DiagramEngine';
import { checkInfographic } from './infrastructure/browser/infographic';
import { ADMIN_TOKEN_REQUIRED_EVENT, hasAdminToken } from './utils/cloudApi';
import { extractErrorMarkers } from './utils/errorHandling';
import {
  MAX_AUTO_HISTORY_LENGTH,
  addHistoryEntry,
  mergeImportedHistory,
  removeHistoryEntry,
  renameHistoryEntry
} from './utils/history';
import { parseMermaid } from './utils/mermaidRenderer';
import { PanZoomController } from './utils/panZoom';
import { deserializeState, serializeState } from './utils/serde';

const CODE_STORE_KEY = 'codeStore';
const MANUAL_HISTORY_KEY = 'manualHistoryStore';
const AUTO_HISTORY_KEY = 'autoHistoryStore';
const THEME_KEY = 'mermaidThemeMode';

function readInitialState(): DiagramState {
  try {
    if (window.location.hash && window.location.hash.length > 2) {
      return deserializeState(window.location.hash);
    }
  } catch {
    // Ignore malformed hash and fall back to localStorage
  }

  try {
    const raw = localStorage.getItem(CODE_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DiagramState>;
      if (typeof parsed.code === 'string') {
        return {
          ...defaultState,
          ...parsed,
          mermaid: typeof parsed.mermaid === 'string' ? parsed.mermaid : '{}'
        };
      }
    }
  } catch {
    // Ignore invalid localStorage payload
  }

  return { ...defaultState };
}

function readHistoryStore(key: string): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const searchParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const isEmbed = searchParams.get('embed') === '1';
  const embedModeParam = searchParams.get('mode');
  const embedControls = searchParams.get('controls') !== '0';
  const embedGrid = searchParams.get('grid') !== '0';

  const [state, setState] = useState<DiagramState>(readInitialState);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (isEmbed && (embedModeParam === 'dark' || embedModeParam === 'light')) {
      return embedModeParam === 'dark';
    }
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved === 'dark';
    }
    return false;
  });

  const [diagramType, setDiagramType] = useState<string | undefined>('flowchart');
  const [parseError, setParseError] = useState<string | undefined>(undefined);
  const [renderError, setRenderError] = useState<string | undefined>(undefined);
  const [errorMarkers, setErrorMarkers] = useState<ErrorMarker[]>([]);

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isCloudOpen, setIsCloudOpen] = useState(false);
  const [historyMode, setHistoryMode] = useState<HistoryType>('manual');
  const [manualHistory, setManualHistory] = useState<HistoryEntry[]>(() =>
    readHistoryStore(MANUAL_HISTORY_KEY)
  );
  const [autoHistory, setAutoHistory] = useState<HistoryEntry[]>(() =>
    readHistoryStore(AUTO_HISTORY_KEY)
  );

  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [isFullscreenView, setIsFullscreenView] = useState(searchParams.get('view') === '1');
  const [mobileView, setMobileView] = useState<'edit' | 'view'>('edit');
  const [editorWidthPct, setEditorWidthPct] = useState(38);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [isTokenOpen, setIsTokenOpen] = useState(false);
  const [hasToken, setHasToken] = useState<boolean>(() => hasAdminToken());
  const [currentCloud, setCurrentCloud] = useState<CloudLink | null>(null);
  /** True while the editor shows AI-generated code the user has not edited yet. */
  const [aiStrict, setAiStrict] = useState(false);
  const ai = useAiDiagram();
  const visuals = useVisualSuggestions();

  const panZoomController = useMemo(() => new PanZoomController(), []);
  const mmdInputRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const latestStateRef = useRef<DiagramState>(state);
  latestStateRef.current = state;

  const notify = useCallback((message: string, variant: 'success' | 'error' = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3000);
  }, []);

  // Any 401 from the API opens the admin token dialog
  useEffect(() => {
    const onTokenRequired = () => setIsTokenOpen(true);
    window.addEventListener(ADMIN_TOKEN_REQUIRED_EVENT, onTokenRequired);
    return () => window.removeEventListener(ADMIN_TOKEN_REQUIRED_EVENT, onTokenRequired);
  }, []);

  const linkCloud = useCallback((record: CloudDiagramRecord) => {
    setCurrentCloud({ slug: record.slug, title: record.title, projectKey: record.projectKey });
  }, []);

  /** Applies AI output: keeps the previous version in History and renders in strict mode. */
  const applyAiCode = useCallback(
    (code: string) => {
      setManualHistory((prev) => addHistoryEntry(prev, latestStateRef.current, 'manual').next);
      setState((prev) => ({ ...prev, code, editorMode: 'code', pan: undefined, zoom: undefined }));
      setAiStrict(true);
      notify('AI diagram applied — previous version saved to History');
    },
    [notify]
  );

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (!isEmbed) {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    }
  }, [isDark, isEmbed]);

  // Serialize state into localStorage and URL hash
  const serializedState = useMemo(() => {
    try {
      return serializeState(state);
    } catch {
      return '';
    }
  }, [state]);

  useEffect(() => {
    if (isEmbed) return;
    try {
      localStorage.setItem(CODE_STORE_KEY, JSON.stringify(state));
      if (serializedState) {
        const nextHash = `#${serializedState}`;
        if (window.location.hash !== nextHash) {
          window.history.replaceState(null, '', nextHash);
        }
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [state, serializedState, isEmbed]);

  // Persist history stores
  useEffect(() => {
    try {
      localStorage.setItem(MANUAL_HISTORY_KEY, JSON.stringify(manualHistory));
    } catch {
      // Ignore storage quota issues
    }
  }, [manualHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(AUTO_HISTORY_KEY, JSON.stringify(autoHistory));
    } catch {
      // Ignore storage quota issues
    }
  }, [autoHistory]);

  // Auto-save timeline every 60 seconds
  useEffect(() => {
    if (isEmbed) return;
    const interval = setInterval(() => {
      setAutoHistory((prev) => {
        const res = addHistoryEntry(prev, latestStateRef.current, 'auto', MAX_AUTO_HISTORY_LENGTH);
        return res.added ? res.next : prev;
      });
    }, 60_000);
    return () => clearInterval(interval);
  }, [isEmbed]);

  // Cleanup PanZoom on unmount
  useEffect(() => {
    return () => {
      panZoomController.destroy();
    };
  }, [panZoomController]);

  // Listen to browser hashchange (e.g. navigating back or pasting a #pako URL)
  useEffect(() => {
    const onHashChange = () => {
      if (!window.location.hash || window.location.hash.length <= 2) return;
      try {
        const decoded = deserializeState(window.location.hash);
        setState(decoded);
      } catch {
        // Ignore malformed external hash
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Debounced validation of Mermaid syntax & JSON config
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        JSON.parse(state.mermaid || '{}');
      } catch (jsonErr) {
        if (cancelled) return;
        const msg = jsonErr instanceof Error ? jsonErr.message : 'Invalid JSON configuration';
        setParseError(`Config JSON error: ${msg}`);
        setErrorMarkers(extractErrorMarkers(jsonErr, state.mermaid).markers);
        return;
      }

      if (detectEngine(state.code) === 'infographic') {
        const issue = await checkInfographic(state.code);
        if (cancelled) return;
        setDiagramType('infographic');
        if (issue) {
          const lineText = state.code.split('\n')[issue.line - 1] ?? '';
          setParseError(issue.message);
          setErrorMarkers([
            {
              message: issue.message,
              startLineNumber: issue.line,
              startColumn: 1,
              endLineNumber: issue.line,
              endColumn: lineText.length + 1
            }
          ]);
        } else {
          setParseError(undefined);
          setErrorMarkers([]);
        }
        return;
      }

      try {
        const { diagramType: detected } = await parseMermaid(state.code);
        if (cancelled) return;
        setDiagramType(detected);
        setParseError(undefined);
        setErrorMarkers([]);
      } catch (err) {
        if (cancelled) return;
        const extracted = extractErrorMarkers(err, state.code);
        setParseError(extracted.message);
        setErrorMarkers(extracted.markers);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [state.code, state.mermaid]);

  const handleSaveManualSnapshot = useCallback(() => {
    setManualHistory((prev) => {
      const res = addHistoryEntry(prev, latestStateRef.current, 'manual');
      if (res.added) {
        notify('Snapshot saved to History');
        return res.next;
      }
      notify('Snapshot already matches latest saved version');
      return prev;
    });
  }, [notify]);

  const handleSelectSample = useCallback(
    (code: string, label: string) => {
      setState((prev) => ({
        ...prev,
        code,
        editorMode: 'code',
        pan: undefined,
        zoom: undefined
      }));
      notify(`Loaded ${label}`);
    },
    [notify]
  );

  const handleOpenMmdFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setState((prev) => ({
        ...prev,
        code: text,
        editorMode: 'code',
        pan: undefined,
        zoom: undefined
      }));
      notify(`Loaded ${file.name}`);
    } catch {
      notify('Failed to read selected file', 'error');
    } finally {
      event.target.value = '';
    }
  };

  const handlePanZoomChange = useCallback((pan: Point, zoom: number) => {
    setState((prev) => ({ ...prev, pan, zoom }));
  }, []);

  const startResize = (event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const container = workspaceRef.current;
    if (!container) return;

    const onMove = (moveEvent: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const rawPct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(22, Math.min(62, rawPct));
      setEditorWidthPct(clamped);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const activeError = parseError ?? renderError;

  const handleFixWithAi = async () => {
    if (!hasToken) {
      setIsTokenOpen(true);
      return;
    }
    // Mermaid's parser can accept code that still fails to render, so use whichever error is shown.
    if (!activeError) return;
    const fixed = await ai.repair(state.code, activeError);
    if (fixed) {
      applyAiCode(fixed.code);
    } else {
      notify('AI could not fix this diagram. Open the AI panel for details.', 'error');
    }
  };

  // Embedded read-only view (?embed=1)
  if (isEmbed) {
    return (
      <main className="relative flex h-screen w-screen flex-col overflow-hidden bg-white dark:bg-slate-950">
        <DiagramPreview
          code={state.code}
          configText={state.mermaid}
          rough={state.rough}
          grid={embedGrid}
          panZoomEnabled={embedControls}
          isDark={isDark}
          hasError={Boolean(parseError)}
          diagramType={diagramType}
          pan={state.pan}
          zoom={state.zoom}
          panZoomController={panZoomController}
          onPanZoomChange={handlePanZoomChange}
          onRenderError={setRenderError}
          onNotify={notify}
        />
        {embedControls && (
          <div className="absolute right-3 top-3 z-20">
            <PanZoomToolbar
              panZoomController={panZoomController}
              isFullscreenView={false}
              onToggleFullscreenView={() => {
                window.open(`${window.location.origin}${window.location.pathname}#${serializedState}`, '_blank');
              }}
            />
          </div>
        )}
      </main>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Navbar
        isDark={isDark}
        onToggleDark={() => setIsDark((prev) => !prev)}
        isHistoryOpen={isHistoryOpen}
        onToggleHistory={() => {
          setIsHistoryOpen((prev) => !prev);
          setIsCloudOpen(false);
          setIsAiOpen(false);
        }}
        isCloudOpen={isCloudOpen}
        onToggleCloud={() => {
          setIsCloudOpen((prev) => !prev);
          setIsHistoryOpen(false);
          setIsAiOpen(false);
        }}
        isAiOpen={isAiOpen}
        onToggleAi={() => {
          setIsAiOpen((prev) => !prev);
          setIsHistoryOpen(false);
          setIsCloudOpen(false);
        }}
        hasToken={hasToken}
        onOpenToken={() => setIsTokenOpen(true)}
        onOpenShare={() => setIsShareOpen(true)}
        onOpenPrivacy={() => setIsPrivacyOpen(true)}
        onPickFile={() => mmdInputRef.current?.click()}
        onResetDefault={() => {
          setState({ ...defaultState });
          setCurrentCloud(null);
          setAiStrict(false);
          notify('Reset to default diagram');
        }}
        mobileView={mobileView}
        onChangeMobileView={setMobileView}
      />

      <main
        ref={workspaceRef}
        className="flex min-h-0 flex-1 overflow-hidden p-3 sm:p-4"
      >
        {/* Left Pane: Code/Config Editor + Sample Diagrams + Actions */}
        {!isFullscreenView && (
          <div
            style={{ width: `${editorWidthPct}%` }}
            className={`min-h-0 flex-col gap-3 max-md:w-full! ${
              mobileView === 'edit' ? 'flex' : 'hidden md:flex'
            }`}
          >
            <CodeEditor
              editorMode={state.editorMode ?? 'code'}
              onChangeMode={(mode: EditorMode) =>
                setState((prev) => ({ ...prev, editorMode: mode }))
              }
              code={state.code}
              configText={state.mermaid}
              onChangeCode={(code) => {
                setAiStrict(false);
                setState((prev) => ({ ...prev, code }));
              }}
              onChangeConfig={(mermaid) => setState((prev) => ({ ...prev, mermaid }))}
              diagramType={diagramType}
              error={activeError}
              errorMarkers={errorMarkers}
              onSaveSnapshot={handleSaveManualSnapshot}
              onFixWithAi={detectEngine(state.code) === 'mermaid' ? () => void handleFixWithAi() : undefined}
              aiFixing={ai.state.status === 'running'}
            />

            <PresetPanel onSelectSample={handleSelectSample} />

            <ActionsPanel
              code={state.code}
              serializedState={serializedState}
              isRough={state.rough}
              onPickFile={() => mmdInputRef.current?.click()}
              onNotify={notify}
            />
          </div>
        )}

        {/* Drag Resize Handle (Desktop) */}
        {!isFullscreenView && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize editor and preview panels"
            onMouseDown={startResize}
            className="hidden w-3 shrink-0 cursor-col-resize items-center justify-center md:flex group"
          >
            <div className="h-10 w-1 rounded-full bg-slate-200 transition-colors group-hover:bg-[#E0004D] dark:bg-slate-800" />
          </div>
        )}

        {/* Center/Right Pane: Live Diagram Preview + Floating Toolbars */}
        <div
          className={`relative min-h-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 ${
            isFullscreenView || mobileView === 'view' ? 'flex' : 'hidden md:flex'
          }`}
        >
          <DiagramPreview
            code={state.code}
            configText={state.mermaid}
            rough={state.rough}
            grid={state.grid ?? true}
            panZoomEnabled={state.panZoom ?? true}
            isDark={isDark}
            hasError={Boolean(parseError)}
            diagramType={diagramType}
            pan={state.pan}
            zoom={state.zoom}
            panZoomController={panZoomController}
            onPanZoomChange={handlePanZoomChange}
            onRenderError={setRenderError}
            onNotify={notify}
            securityLevel={aiStrict ? 'strict' : 'loose'}
          />

          {/* Top-right Pan/Zoom Controls */}
          <div className="absolute right-3 top-3 z-20">
            <PanZoomToolbar
              panZoomController={panZoomController}
              isFullscreenView={isFullscreenView}
              onToggleFullscreenView={() => setIsFullscreenView((prev) => !prev)}
            />
          </div>

          {/* Bottom-left Rough & Grid Controls */}
          <div className="absolute bottom-3 left-3 z-20">
            <SyncRoughToolbar
              rough={state.rough}
              onToggleRough={() =>
                setState((prev) => ({ ...prev, rough: !prev.rough }))
              }
              grid={state.grid ?? true}
              onToggleGrid={() =>
                setState((prev) => ({ ...prev, grid: !(prev.grid ?? true) }))
              }
              panZoomEnabled={state.panZoom ?? true}
              onTogglePanZoom={() =>
                setState((prev) => ({ ...prev, panZoom: !(prev.panZoom ?? true) }))
              }
            />
          </div>

          {/* Bottom-right Version, Privacy, Dark/Light Theme */}
          <div className="absolute bottom-3 right-3 z-20">
            <VersionSecurityToolbar
              isDark={isDark}
              onToggleDark={() => setIsDark((prev) => !prev)}
              onOpenPrivacy={() => setIsPrivacyOpen(true)}
            />
          </div>
        </div>

        {/* Optional Collapsible History Panel (Docked on lg+, Overlay Drawer on <lg) */}
        {isHistoryOpen && !isFullscreenView && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setIsHistoryOpen(false)}
              className="fixed inset-0 top-14 z-30 bg-slate-950/35 backdrop-blur-xs lg:hidden"
            />
            <div className="fixed inset-y-14 right-0 z-40 w-80 max-w-[90vw] p-3 lg:static lg:inset-auto lg:ml-3 lg:h-full lg:shrink-0 lg:p-0">
            <HistoryPanel
              mode={historyMode}
              onChangeMode={setHistoryMode}
              manualEntries={manualHistory}
              autoEntries={autoHistory}
              onSaveSnapshot={handleSaveManualSnapshot}
              onRestore={(restored) => {
                setState({ ...restored });
                notify('Diagram version restored');
              }}
              onDelete={(id) => {
                if (historyMode === 'manual') {
                  setManualHistory((prev) => removeHistoryEntry(prev, id));
                } else {
                  setAutoHistory((prev) => removeHistoryEntry(prev, id));
                }
              }}
              onRename={(id, name) => {
                if (historyMode === 'manual') {
                  setManualHistory((prev) => renameHistoryEntry(prev, id, name));
                } else {
                  setAutoHistory((prev) => renameHistoryEntry(prev, id, name));
                }
              }}
              onClearActive={() => {
                if (historyMode === 'manual') {
                  setManualHistory([]);
                } else {
                  setAutoHistory([]);
                }
                notify('History list cleared');
              }}
              onImportEntries={(incoming) => {
                const res = mergeImportedHistory(manualHistory, autoHistory, incoming);
                setManualHistory(res.manual);
                setAutoHistory(res.auto);
                notify(`Imported ${res.restored} entries (${res.duplicates} duplicates skipped)`);
              }}
              onClose={() => setIsHistoryOpen(false)}
              onNotify={notify}
            />
            </div>
          </>
        )}
        {/* Optional Collapsible AI Panel */}
        {isAiOpen && !isFullscreenView && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setIsAiOpen(false)}
              className="fixed inset-0 top-14 z-30 bg-slate-950/35 backdrop-blur-xs lg:hidden"
            />
            <div className="fixed inset-y-14 right-0 z-40 w-80 max-w-[90vw] p-3 lg:static lg:inset-auto lg:ml-3 lg:h-full lg:shrink-0 lg:p-0">
              <AiPanel
                ai={ai}
                visuals={visuals}
                hasToken={hasToken}
                onRequestToken={() => setIsTokenOpen(true)}
                onApply={applyAiCode}
                onClose={() => setIsAiOpen(false)}
                onNotify={notify}
              />
            </div>
          </>
        )}
        {/* Optional Collapsible Cloud Library Panel */}
        {isCloudOpen && !isFullscreenView && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setIsCloudOpen(false)}
              className="fixed inset-0 top-14 z-30 bg-slate-950/35 backdrop-blur-xs lg:hidden"
            />
            <div className="fixed inset-y-14 right-0 z-40 w-80 max-w-[90vw] p-3 lg:static lg:inset-auto lg:ml-3 lg:h-full lg:shrink-0 lg:p-0">
              <CloudLibraryPanel
                code={state.code}
                configText={state.mermaid}
                rough={state.rough}
                diagramType={diagramType}
                hasToken={hasToken}
                currentCloud={currentCloud}
                onRequestToken={() => setIsTokenOpen(true)}
                onCloudLinked={linkCloud}
                onLoadDiagram={(loaded, record) => {
                  setState({ ...loaded });
                  linkCloud(record);
                  setAiStrict(false);
                  notify(`Loaded "${record.title}" from cloud`);
                }}
                onClose={() => setIsCloudOpen(false)}
                onNotify={notify}
              />
            </div>
          </>
        )}
      </main>

      {/* Hidden File Input for .mmd / .mermaid files */}
      <input
        ref={mmdInputRef}
        type="file"
        accept=".mmd,.mermaid,.txt"
        className="hidden"
        onChange={handleOpenMmdFile}
      />

      {/* Modals & Toasts */}
      <ShareModal
        open={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        code={state.code}
        configText={state.mermaid}
        rough={state.rough}
        diagramType={diagramType}
        hasToken={hasToken}
        currentCloud={currentCloud}
        onRequestToken={() => setIsTokenOpen(true)}
        onCloudLinked={linkCloud}
        onNotify={notify}
      />

      <AdminTokenModal
        open={isTokenOpen}
        onClose={() => setIsTokenOpen(false)}
        onChanged={setHasToken}
        onNotify={notify}
      />

      <PrivacyModal open={isPrivacyOpen} onClose={() => setIsPrivacyOpen(false)} />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
      />
    </div>
  );
}
