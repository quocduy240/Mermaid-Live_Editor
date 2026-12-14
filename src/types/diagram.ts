export type EditorMode = 'code' | 'config';

export type HistoryType = 'auto' | 'manual';

export type ImageSizeMode = 'auto' | 'width' | 'height';

export interface ImageSize {
  mode: ImageSizeMode;
  size: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface DiagramState {
  code: string;
  mermaid: string;
  rough: boolean;
  panZoom?: boolean;
  grid?: boolean;
  editorMode?: EditorMode;
  pan?: Point;
  zoom?: number;
}

export interface ErrorMarker {
  message: string;
  startLineNumber: number;
  startColumn: number;
  endLineNumber: number;
  endColumn: number;
}

export interface ValidatedState extends DiagramState {
  editorMode: EditorMode;
  diagramType?: string;
  error?: string;
  errorMarkers: ErrorMarker[];
  serialized: string;
}

export interface HistoryEntry {
  id: string;
  name: string;
  state: DiagramState;
  time: number;
  type: HistoryType;
}

export interface SampleExample {
  title: string;
  code: string;
  isDefault?: boolean;
}

export const MERMAID_THEMES = [
  'default',
  'neutral',
  'forest',
  'dark',
  'base',
  'neo',
  'neo-dark',
  'redux',
  'redux-dark',
  'redux-color',
  'redux-dark-color'
] as const;

export const MERMAID_LOOKS = ['classic', 'handDrawn', 'neo'] as const;

export const defaultState: DiagramState = {
  code: `flowchart TD
    A[Christmas] -->|Get money| B(Go shopping)
    B --> C{Let me think}
    C -->|One| D[Laptop]
    C -->|Two| E[iPhone]
    C -->|Three| F[Car]`,
  mermaid: '{}',
  rough: false,
  panZoom: true,
  grid: true,
  editorMode: 'code'
};
