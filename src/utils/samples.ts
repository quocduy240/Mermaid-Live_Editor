import { diagramData } from '@mermaid-js/examples';
import type { SampleExample } from '../types/diagram';

const MAIN_DIAGRAMS = [
  'Flowchart',
  'Class',
  'Sequence',
  'Entity Relationship',
  'State',
  'Mindmap'
];

export interface SampleGroup {
  name: string;
  examples: SampleExample[];
}

export function getSampleDiagramGroups(): SampleGroup[] {
  const grouped: Record<string, SampleExample[]> = {};

  for (const diagram of diagramData) {
    if (!diagram.name || !diagram.examples || diagram.examples.length === 0) {
      continue;
    }
    const cleanName = diagram.name.replace(/ (Diagram|Chart|Graph)/, '');
    const sorted = [...diagram.examples].sort(
      (a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault))
    );
    grouped[cleanName] = sorted;
  }

  const orderedNames = [
    ...MAIN_DIAGRAMS.filter((name) => name in grouped),
    ...Object.keys(grouped)
      .filter((name) => !MAIN_DIAGRAMS.includes(name))
      .sort((a, b) => a.localeCompare(b))
  ];

  return orderedNames.map((name) => ({
    name,
    examples: grouped[name]
  }));
}
