import mermaid, { type MermaidConfig, type RenderResult } from 'mermaid';
import { Svg2Roughjs } from 'svg2roughjs';
import { describeDiagram } from './diagramTypes';

export const defaultMermaidConfig = mermaid.mermaidAPI.defaultConfig ?? {};

const themeOfSection = (section: unknown): string | undefined => {
  if (section && typeof section === 'object' && 'theme' in section) {
    const { theme } = section as { theme?: unknown };
    if (typeof theme === 'string') {
      return theme;
    }
  }
  return undefined;
};

const globalDefaultTheme: string = defaultMermaidConfig.theme ?? 'default';

export const darkVariantOf = (theme: string): string => {
  if (theme.includes('dark')) {
    return theme;
  }
  return theme.startsWith('redux') ? theme.replace('redux', 'redux-dark') : 'dark';
};

const managedThemes = new Set<string>();
for (const theme of [
  globalDefaultTheme,
  ...Object.values(defaultMermaidConfig).map(themeOfSection)
]) {
  if (theme) {
    managedThemes.add(theme);
    managedThemes.add(darkVariantOf(theme));
  }
}

export const isManagedTheme = (theme: unknown): boolean =>
  theme === undefined || (typeof theme === 'string' && managedThemes.has(theme));

export const getDefaultTheme = (diagramType: string | undefined): string => {
  const info = describeDiagram(diagramType);
  const key = info?.configSection ?? info?.id ?? diagramType ?? '';
  const section = (defaultMermaidConfig as Record<string, unknown>)[key];
  return themeOfSection(section) ?? globalDefaultTheme;
};

export async function parseMermaid(code: string): Promise<{ diagramType: string }> {
  const result = await mermaid.parse(code);
  return {
    diagramType: result && typeof result === 'object' && 'diagramType' in result
      ? String(result.diagramType)
      : 'flowchart'
  };
}

export type RenderSecurityLevel = 'loose' | 'strict';

/**
 * `strict` is enforced after the user config so AI-generated or other untrusted
 * code cannot re-enable click callbacks / HTML injection through the config.
 */
export async function renderMermaid(
  config: MermaidConfig,
  code: string,
  id: string,
  securityLevel: RenderSecurityLevel = 'loose'
): Promise<RenderResult> {
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'loose',
    ...config,
    ...(securityLevel === 'strict' ? { securityLevel: 'strict' } : {})
  });
  return mermaid.render(id, code);
}

export interface PlacedDiagram {
  diagramType?: string;
  graphDiv?: SVGSVGElement;
}

export async function renderAndPlaceDiagram({
  code,
  config,
  container,
  rough,
  viewId,
  securityLevel = 'loose'
}: {
  code: string;
  config: MermaidConfig;
  container: HTMLDivElement;
  rough: boolean;
  viewId: string;
  securityLevel?: RenderSecurityLevel;
}): Promise<PlacedDiagram> {
  const containerSelector = `#${container.id}`;
  delete container.dataset.processed;

  const { svg, bindFunctions, diagramType } = await renderMermaid(config, code, viewId, securityLevel);
  if (!svg) {
    return { diagramType };
  }

  container.innerHTML = svg;
  let graphDiv = container.querySelector<SVGSVGElement>(`#${viewId}`) ?? container.querySelector('svg');
  if (!graphDiv) {
    throw new Error('Rendered SVG element not found');
  }

  if (rough) {
    const svg2roughjs = new Svg2Roughjs(containerSelector);
    svg2roughjs.svg = graphDiv;
    await svg2roughjs.sketch();
    graphDiv.remove();
    const sketch = container.querySelector<SVGSVGElement>('svg');
    if (!sketch) {
      throw new Error('Rough sketch SVG element not found');
    }
    const height = sketch.getAttribute('height') ?? '600';
    const width = sketch.getAttribute('width') ?? '800';
    sketch.setAttribute('id', 'graph-div');
    sketch.setAttribute('height', '100%');
    sketch.setAttribute('width', '100%');
    if (!sketch.getAttribute('viewBox')) {
      sketch.setAttribute('viewBox', `0 0 ${parseFloat(width) || 800} ${parseFloat(height) || 600}`);
    }
    sketch.style.maxWidth = '100%';
    graphDiv = sketch;
  } else {
    graphDiv.setAttribute('height', '100%');
    graphDiv.setAttribute('width', '100%');
    graphDiv.style.maxWidth = '100%';
    if (bindFunctions) {
      bindFunctions(graphDiv);
    }
  }

  return { diagramType, graphDiv };
}
