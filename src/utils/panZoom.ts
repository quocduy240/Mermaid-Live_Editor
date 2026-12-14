import svgPanZoom from 'svg-pan-zoom';
import type { DiagramState, Point } from '../types/diagram';

type SvgPanZoomInstance = ReturnType<typeof svgPanZoom>;

export class PanZoomController {
  private pzoom: SvgPanZoomInstance | undefined;
  private isDirty = false;
  private pan: Point | undefined;
  private zoom: number | undefined;
  private isPanEnabled = true;
  private resizeObserver: ResizeObserver | null = null;
  public onPanZoomChange?: (pan: Point, zoom: number) => void;

  constructor() {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.resize();
      });
    }
  }

  public destroy(): void {
    this.resizeObserver?.disconnect();
    try {
      this.pzoom?.destroy();
    } catch {
      // Ignore cleanup errors if SVG was already removed
    }
    this.pzoom = undefined;
  }

  public updateElement(diagramView: SVGSVGElement, state: Partial<DiagramState>): void {
    try {
      this.pzoom?.destroy();
    } catch {
      // Ignore cleanup errors
    }

    this.pzoom = svgPanZoom(diagramView, {
      center: true,
      controlIconsEnabled: false,
      fit: true,
      maxZoom: 12,
      minZoom: 0.2,
      onPan: (pan) => {
        this.pan = pan;
        this.zoom = this.pzoom?.getZoom();
        this.isDirty = true;
        if (this.zoom !== undefined) {
          this.onPanZoomChange?.(pan, this.zoom);
        }
      },
      onZoom: (zoom) => {
        this.zoom = zoom;
        this.pan = this.pzoom?.getPan();
        this.isDirty = true;
        if (this.pan) {
          this.onPanZoomChange?.(this.pan, zoom);
        }
      },
      panEnabled: true,
      zoomEnabled: true
    });

    this.pzoom.disableDblClickZoom();
    this.resizeObserver?.disconnect();
    this.resizeObserver?.observe(diagramView);

    const { pan, zoom, panZoom = true } = state;
    if (
      pan &&
      zoom &&
      Number.isFinite(zoom) &&
      Number.isFinite(pan.x) &&
      Number.isFinite(pan.y)
    ) {
      this.pzoom.zoom(zoom);
      this.pzoom.pan(pan);
    } else {
      this.reset();
    }

    this.isPanEnabled = panZoom;
    if (this.isPanEnabled) {
      this.pzoom.enablePan();
      this.pzoom.enableZoom();
    } else {
      this.pzoom.disablePan();
      this.pzoom.disableZoom();
    }
  }

  public resize(): void {
    if (!this.pzoom) return;
    try {
      this.pzoom.resize();
      if (!this.isDirty) {
        this.reset();
      }
    } catch {
      // Ignore resize when SVG has zero dimensions
    }
  }

  public zoomIn(): void {
    this.pzoom?.zoomIn();
  }

  public zoomOut(): void {
    this.pzoom?.zoomOut();
  }

  public reset(): void {
    if (!this.pzoom) return;
    try {
      this.pzoom.reset();
      this.pzoom.zoom(0.875);
      this.isDirty = false;
    } catch {
      // Ignore reset errors on unmounted SVG
    }
  }
}
