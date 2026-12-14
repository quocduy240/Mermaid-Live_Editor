import type { EditorMode } from '../types/diagram';

export interface DiagramDocs {
  code: string;
  config?: string;
}

export interface DiagramInfo {
  id: string;
  configSection?: string;
  docs?: DiagramDocs;
}

const aliases: Record<string, string> = {
  classDiagram: 'class',
  'flowchart-elk': 'flowchart',
  'flowchart-v2': 'flowchart',
  graph: 'flowchart',
  stateDiagram: 'state',
  'stateDiagram-v2': 'state'
};

const catalog: Record<string, Omit<DiagramInfo, 'id'>> = {
  architecture: {
    docs: { code: '/syntax/architecture.html' }
  },
  block: {
    docs: { code: '/syntax/block.html' }
  },
  c4: {
    docs: { code: '/syntax/c4.html' }
  },
  class: {
    docs: { code: '/syntax/classDiagram.html', config: '/syntax/classDiagram.html#configuration' }
  },
  er: {
    docs: {
      code: '/syntax/entityRelationshipDiagram.html',
      config: '/syntax/entityRelationshipDiagram.html#styling'
    }
  },
  flowchart: {
    docs: { code: '/syntax/flowchart.html', config: '/syntax/flowchart.html#configuration' }
  },
  gantt: {
    docs: { code: '/syntax/gantt.html', config: '/syntax/gantt.html#configuration' }
  },
  gitGraph: {
    docs: {
      code: '/syntax/gitgraph.html',
      config: '/syntax/gitgraph.html#gitgraph-specific-configuration-options'
    }
  },
  journey: {
    docs: { code: '/syntax/userJourney.html' }
  },
  kanban: {
    docs: { code: '/syntax/kanban.html', config: '/syntax/kanban.html#configuration-options' }
  },
  mindmap: {
    docs: { code: '/syntax/mindmap.html' }
  },
  packet: {
    docs: {
      code: '/syntax/packet.html',
      config: '/config/schema-docs/config-defs-packet-diagram-config.html'
    }
  },
  pie: {
    docs: { code: '/syntax/pie.html', config: '/syntax/pie.html#configuration' }
  },
  quadrantChart: {
    docs: {
      code: '/syntax/quadrantChart.html',
      config: '/syntax/quadrantChart.html#chart-configurations'
    }
  },
  radar: {
    docs: { code: '/syntax/radar.html', config: '/syntax/radar.html#configuration' }
  },
  requirement: {
    docs: { code: '/syntax/requirementDiagram.html' }
  },
  sankey: {
    docs: { code: '/syntax/sankey.html', config: '/syntax/sankey.html#configuration' }
  },
  sequence: {
    docs: {
      code: '/syntax/sequenceDiagram.html',
      config: '/syntax/sequenceDiagram.html#configuration'
    }
  },
  state: {
    docs: { code: '/syntax/stateDiagram.html' }
  },
  timeline: {
    docs: { code: '/syntax/timeline.html', config: '/syntax/timeline.html#themes' }
  },
  treemap: {
    docs: { code: '/syntax/treemap.html', config: '/syntax/treemap.html#configuration-options' }
  },
  xychart: {
    configSection: 'xyChart',
    docs: { code: '/syntax/xyChart.html', config: '/syntax/xyChart.html#chart-configurations' }
  },
  zenuml: {
    docs: { code: '/syntax/zenuml.html' }
  }
};

export const describeDiagram = (detectedType: string | undefined): DiagramInfo | undefined => {
  if (!detectedType) {
    return undefined;
  }
  const id = aliases[detectedType] ?? detectedType;
  const entry = catalog[id];
  return {
    id,
    ...(entry?.configSection ? { configSection: entry.configSection } : {}),
    ...(entry?.docs ? { docs: entry.docs } : {})
  };
};

export const getDiagramDocumentationUrl = (
  diagramType: string | undefined,
  editorMode: EditorMode,
  docsBaseUrl = 'https://mermaid.js.org'
): string => {
  const base = docsBaseUrl.replace(/\/+$/, '');
  if (diagramType === 'infographic') {
    return 'https://infographic.antv.vision/learn/infographic-syntax';
  }
  const info = describeDiagram(diagramType);
  if (!info?.docs) {
    return `${base}/intro/`;
  }
  const path = info.docs[editorMode] ?? info.docs.code;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
};
