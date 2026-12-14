// src/components/VisualPreview.tsx
import { useEffect, useRef, useState } from 'react';
import { detectEngine } from '../domain/DiagramEngine';
import { renderInfographic, type RenderedInfographic } from '../infrastructure/browser/infographic';
import { renderMermaid } from '../utils/mermaidRenderer';

let previewCounter = 0;

/** Small read-only preview for untrusted (AI) code: Mermaid in strict mode or AntV Infographic. */
export function VisualPreview({ code, height = 240 }: { code: string; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let infographic: RenderedInfographic | null = null;
    previewCounter += 1;
    const id = `visual-preview-${previewCounter}`;

    const run = async () => {
      const host = ref.current;
      if (!host) return;
      try {
        if (detectEngine(code) === 'infographic') {
          host.innerHTML = '';
          infographic = await renderInfographic(host, code, 0);
          if (cancelled) return;
          // Wide infographics stay readable: keep a minimum width and let the card scroll.
          infographic.svg.setAttribute('width', '100%');
          infographic.svg.removeAttribute('height');
          infographic.svg.style.minWidth = '520px';
          infographic.svg.style.height = 'auto';
        } else {
          const { svg } = await renderMermaid({}, code, id, 'strict');
          if (cancelled) return;
          host.innerHTML = svg;
        }
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    void run();

    return () => {
      cancelled = true;
      infographic?.destroy();
    };
  }, [code]);

  if (failed) {
    return <p className="p-3 text-xs text-rose-600">Preview could not be rendered.</p>;
  }
  return (
    <div
      ref={ref}
      style={{ height }}
      className="flex items-center overflow-auto bg-white p-2 [&_svg]:max-h-full"
    />
  );
}
