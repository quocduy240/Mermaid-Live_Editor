import { useEffect, useRef, useState } from 'react';
import type { MermaidConfig } from 'mermaid';
import {
  Copy,
  Download,
  Image as ImageIcon,
  Link as LinkIcon,
  RotateCcw,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { detectEngine } from '../domain/DiagramEngine';
import { renderInfographic, type RenderedInfographic } from '../infrastructure/browser/infographic';
import type { DiagramState, Point } from '../types/diagram';
import {
  darkVariantOf,
  getDefaultTheme,
  isManagedTheme,
  renderAndPlaceDiagram,
  type RenderSecurityLevel
} from '../utils/mermaidRenderer';
import { PanZoomController } from '../utils/panZoom';
import { copyPNGToClipboard, downloadMMD, downloadPNG, downloadSVG } from '../utils/export';

interface DiagramPreviewProps {
  code: string;
  configText: string;
  rough: boolean;
  grid: boolean;
  panZoomEnabled: boolean;
  isDark: boolean;
  hasError: boolean;
  diagramType?: string;
  pan?: Point;
  zoom?: number;
  panZoomController: PanZoomController;
  onPanZoomChange: (pan: Point, zoom: number) => void;
  onRenderError: (message: string | undefined) => void;
  onNotify: (message: string, variant?: 'success' | 'error') => void;
  /** 'strict' while showing untrusted (AI-generated) code. */
  securityLevel?: RenderSecurityLevel;
}

export function DiagramPreview({
  code,
  configText,
  rough,
  grid,
  panZoomEnabled,
  isDark,
  hasError,
  diagramType,
  pan,
  zoom,
  panZoomController,
  onPanZoomChange,
  onRenderError,
  onNotify,
  securityLevel = 'loose'
}: DiagramPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const renderCounterRef = useRef(0);
  const infographicRef = useRef<RenderedInfographic | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [isRendering, setIsRendering] = useState(false);

  useEffect(() => {
    panZoomController.onPanZoomChange = onPanZoomChange;
    return () => {
      panZoomController.onPanZoomChange = undefined;
    };
  }, [panZoomController, onPanZoomChange]);

  useEffect(() => {
    if (hasError || !containerRef.current) {
      return;
    }

    let cancelled = false;
    const renderSeq = ++renderCounterRef.current;
    const viewId = `mermaid-svg-${renderSeq}`;

    const run = async () => {
      setIsRendering(true);
      try {
        const parsedConfig = JSON.parse(configText || '{}') as MermaidConfig;
        if (isManagedTheme(parsedConfig.theme)) {
          const baseTheme = getDefaultTheme(diagramType);
          parsedConfig.theme = (isDark ? darkVariantOf(baseTheme) : baseTheme) as MermaidConfig['theme'];
        }

        if (!containerRef.current || cancelled) return;

        infographicRef.current?.destroy();
        infographicRef.current = null;

        let graphDiv: SVGSVGElement | undefined;
        if (detectEngine(code) === 'infographic') {
          // AntV Infographic: rough/theme toggles don't apply; the syntax has its own theme block.
          containerRef.current.innerHTML = '';
          const rendered = await renderInfographic(containerRef.current, code, 0);
          if (cancelled || renderSeq !== renderCounterRef.current) {
            rendered.destroy();
            return;
          }
          infographicRef.current = rendered;
          graphDiv = rendered.svg;
          graphDiv.setAttribute('width', '100%');
          graphDiv.setAttribute('height', '100%');
          graphDiv.style.maxWidth = '100%';
        } else {
          ({ graphDiv } = await renderAndPlaceDiagram({
            code,
            config: parsedConfig,
            container: containerRef.current,
            rough,
            viewId,
            securityLevel
          }));
        }

        if (cancelled || renderSeq !== renderCounterRef.current) return;

        onRenderError(undefined);
        if (graphDiv) {
          const pzState: Partial<DiagramState> = {
            panZoom: panZoomEnabled,
            pan,
            zoom
          };
          panZoomController.updateElement(graphDiv, pzState);
        }
      } catch (err) {
        if (cancelled || renderSeq !== renderCounterRef.current) return;
        const msg = err instanceof Error ? err.message : 'Diagram rendering failed';
        onRenderError(msg);
      } finally {
        if (!cancelled && renderSeq === renderCounterRef.current) {
          setIsRendering(false);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [code, configText, rough, isDark, hasError, diagramType, panZoomEnabled, securityLevel]);

  useEffect(() => {
    return () => {
      infographicRef.current?.destroy();
    };
  }, []);

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const handleContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    setContextMenu({ x: event.clientX, y: event.clientY });
  };

  return (
    <div
      data-testid="diagram-preview-surface"
      onContextMenu={handleContextMenu}
      className={`relative flex h-full w-full flex-1 items-center justify-center overflow-hidden ${
        grid ? (isDark ? 'grid-bg-dark' : 'grid-bg-light') : ''
      }`}
    >
      <div
        id="diagram-container"
        ref={containerRef}
        className={`h-full w-full transition-opacity duration-150 ${
          hasError ? 'opacity-40' : isRendering ? 'opacity-80' : 'opacity-100'
        }`}
      />

      {contextMenu && (
        <div
          role="menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => panZoomController.reset()}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset View</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => panZoomController.zoomIn()}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ZoomIn className="h-3.5 w-3.5" />
            <span>Zoom In</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => panZoomController.zoomOut()}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ZoomOut className="h-3.5 w-3.5" />
            <span>Zoom Out</span>
          </button>
          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              await navigator.clipboard.writeText(code);
              onNotify('Diagram code copied');
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copy Code</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              await navigator.clipboard.writeText(window.location.href);
              onNotify('Share link copied');
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <LinkIcon className="h-3.5 w-3.5" />
            <span>Copy Share Link</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              try {
                await copyPNGToClipboard({ mode: 'auto', size: 1080 }, rough);
                onNotify('PNG copied to clipboard');
              } catch {
                onNotify('Clipboard image copy unavailable', 'error');
              }
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Copy PNG Image</span>
          </button>
          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
          <button
            type="button"
            role="menuitem"
            onClick={() => downloadSVG(rough)}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download SVG</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => void downloadPNG({ mode: 'auto', size: 1080 }, rough)}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download PNG</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => downloadMMD(code)}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download MMD</span>
          </button>
        </div>
      )}
    </div>
  );
}
