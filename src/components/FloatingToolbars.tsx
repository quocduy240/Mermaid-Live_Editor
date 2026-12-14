import {
  Grid3x3,
  Maximize2,
  Minimize2,
  Moon,
  Move,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Sun,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import mermaidPackage from 'mermaid/package.json';
import type { PanZoomController } from '../utils/panZoom';

interface PanZoomToolbarProps {
  panZoomController: PanZoomController;
  isFullscreenView: boolean;
  onToggleFullscreenView: () => void;
}

export function PanZoomToolbar({
  panZoomController,
  isFullscreenView,
  onToggleFullscreenView
}: PanZoomToolbarProps) {
  return (
    <div className="flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/95">
      <button
        type="button"
        aria-label="Reset view"
        title="Reset view"
        onClick={() => panZoomController.reset()}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <RotateCcw className="h-4 w-4" />
      </button>
      <div className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />
      <button
        type="button"
        aria-label="Zoom out"
        title="Zoom out"
        onClick={() => panZoomController.zoomOut()}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <ZoomOut className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Zoom in"
        title="Zoom in"
        onClick={() => panZoomController.zoomIn()}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <ZoomIn className="h-4 w-4" />
      </button>
      <div className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />
      <button
        type="button"
        aria-label={isFullscreenView ? 'Exit full view' : 'Open full view'}
        title={isFullscreenView ? 'Exit full view' : 'Full screen preview'}
        data-testid="live-preview-button"
        onClick={onToggleFullscreenView}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {isFullscreenView ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      </button>
    </div>
  );
}

interface SyncRoughToolbarProps {
  rough: boolean;
  onToggleRough: () => void;
  grid: boolean;
  onToggleGrid: () => void;
  panZoomEnabled: boolean;
  onTogglePanZoom: () => void;
}

export function SyncRoughToolbar({
  rough,
  onToggleRough,
  grid,
  onToggleGrid,
  panZoomEnabled,
  onTogglePanZoom
}: SyncRoughToolbarProps) {
  return (
    <div className="flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/95">
      <button
        type="button"
        aria-pressed={rough}
        aria-label="Toggle hand-drawn style"
        title="Hand-Drawn Style"
        onClick={onToggleRough}
        className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
          rough
            ? 'bg-[#E0004D]/10 text-[#E0004D] dark:bg-[#E0004D]/20 dark:text-[#FF558C]'
            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
        }`}
      >
        <Pencil className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Rough</span>
      </button>
      <button
        type="button"
        aria-pressed={grid}
        aria-label="Toggle background grid"
        title="Background Grid"
        onClick={onToggleGrid}
        className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
          grid
            ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
            : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
        }`}
      >
        <Grid3x3 className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Grid</span>
      </button>
      <button
        type="button"
        aria-pressed={panZoomEnabled}
        aria-label="Toggle pan and zoom"
        title="Enable or lock Pan & Zoom"
        onClick={onTogglePanZoom}
        className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
          panZoomEnabled
            ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
            : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
        }`}
      >
        <Move className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Pan</span>
      </button>
    </div>
  );
}

interface VersionSecurityToolbarProps {
  isDark: boolean;
  onToggleDark: () => void;
  onOpenPrivacy: () => void;
}

export function VersionSecurityToolbar({
  isDark,
  onToggleDark,
  onOpenPrivacy
}: VersionSecurityToolbarProps) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/95">
      <span className="px-2 font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
        v{mermaidPackage.version}
      </span>
      <button
        type="button"
        aria-label="Privacy & Security"
        title="Privacy & Security"
        onClick={onOpenPrivacy}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <ShieldCheck className="h-4 w-4" />
      </button>
      <div className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />
      <button
        type="button"
        data-testid="theme-toggle-button"
        aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
        title={`Switch to ${isDark ? 'light' : 'dark'} theme`}
        onClick={onToggleDark}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
      </button>
    </div>
  );
}
