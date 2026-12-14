import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileUp,
  Image as ImageIcon
} from 'lucide-react';
import type { ImageSizeMode } from '../types/diagram';
import {
  buildMarkdownCodeBlock,
  buildMermaidInkUrls,
  copyPNGToClipboard,
  downloadMMD,
  downloadPNG,
  downloadSVG,
  isClipboardImageAvailable
} from '../utils/export';

interface ActionsPanelProps {
  code: string;
  serializedState: string;
  isRough: boolean;
  onPickFile: () => void;
  onNotify: (message: string, variant?: 'success' | 'error') => void;
}

export function ActionsPanel({
  code,
  serializedState,
  isRough,
  onPickFile,
  onNotify
}: ActionsPanelProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [sizeMode, setSizeMode] = useState<ImageSizeMode>('auto');
  const [sizeValue, setSizeValue] = useState<number>(1080);

  const inkUrls = buildMermaidInkUrls(serializedState, window.location.href);
  const clipboardReady = isClipboardImageAvailable();

  const handleDownloadPNG = async () => {
    try {
      await downloadPNG({ mode: sizeMode, size: sizeValue }, isRough);
      onNotify('PNG downloaded');
    } catch {
      onNotify('Could not export PNG from current diagram', 'error');
    }
  };

  const handleDownloadSVG = () => {
    try {
      downloadSVG(isRough);
      onNotify('SVG downloaded');
    } catch {
      onNotify('Could not export SVG from current diagram', 'error');
    }
  };

  const handleCopyImage = async () => {
    try {
      await copyPNGToClipboard({ mode: sizeMode, size: sizeValue }, isRough);
      onNotify('Diagram image copied to clipboard');
    } catch {
      onNotify('Clipboard image copy is not permitted in this context', 'error');
    }
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownCodeBlock(code));
      onNotify('Mermaid Markdown block copied');
    } catch {
      onNotify('Could not copy Markdown to clipboard', 'error');
    }
  };

  return (
    <section className="shrink-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex h-10 w-full items-center justify-between px-3 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800/60"
      >
        <span className="flex items-center gap-2">
          <Download className="h-4 w-4 text-slate-500" />
          <span>Actions</span>
        </span>
        {isOpen ? (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronRight className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {isOpen && (
        <div className="flex flex-col gap-2.5 border-t border-slate-100 p-2.5 dark:border-slate-800">
          {/* PNG Size Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="whitespace-nowrap text-xs font-medium text-slate-600 dark:text-slate-400">
              PNG size
            </span>
            <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {(['auto', 'width', 'height'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setSizeMode(mode)}
                  className={`whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium capitalize transition-colors ${
                    sizeMode === mode
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            <input
              type="number"
              aria-label="PNG pixel dimension"
              min={100}
              max={10000}
              disabled={sizeMode === 'auto'}
              value={sizeValue}
              onChange={(e) => setSizeValue(Number(e.target.value) || 1080)}
              className="w-20 min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 tabular-nums disabled:opacity-45 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {/* Primary Download Row */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex">
              <button
                type="button"
                data-testid="download-PNG"
                onClick={handleDownloadPNG}
                className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-l-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>PNG</span>
              </button>
              <a
                href={inkUrls.png}
                target="_blank"
                rel="noopener noreferrer"
                title="Open PNG via mermaid.ink"
                aria-label="Open PNG via mermaid.ink"
                className="flex items-center justify-center rounded-r-lg border-l border-slate-300/70 bg-slate-100 px-2 text-slate-600 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="flex">
              <button
                type="button"
                data-testid="download-SVG"
                onClick={handleDownloadSVG}
                className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-l-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>SVG</span>
              </button>
              <a
                href={inkUrls.svg}
                target="_blank"
                rel="noopener noreferrer"
                title="Open SVG via mermaid.ink"
                aria-label="Open SVG via mermaid.ink"
                className="flex items-center justify-center rounded-r-lg border-l border-slate-300/70 bg-slate-100 px-2 text-slate-600 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* MMD File Actions */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="download-MMD"
              onClick={() => {
                downloadMMD(code);
                onNotify('MMD file downloaded');
              }}
              className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              <span>Save MMD</span>
            </button>
            <button
              type="button"
              data-testid="open-file-button"
              onClick={onPickFile}
              className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Open MMD</span>
            </button>
          </div>

          {/* Copy Image & Markdown */}
          <div className="grid grid-cols-2 gap-2">
            {clipboardReady && (
              <button
                type="button"
                onClick={handleCopyImage}
                className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Copy Image</span>
              </button>
            )}
            <button
              type="button"
              data-testid="copy-markdown"
              onClick={handleCopyMarkdown}
              className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 ${
                clipboardReady ? '' : 'col-span-2'
              }`}
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Markdown</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
