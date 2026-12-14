import { fromBase64, fromUint8Array, toBase64, toUint8Array } from 'js-base64';
import { deflate, inflate } from 'pako';
import type { DiagramState } from '../types/diagram';

interface Serde {
  serialize: (state: string) => string;
  deserialize: (state: string) => string;
}

export type SerdeType = 'base64' | 'pako';

const base64Serde: Serde = {
  serialize: (state: string): string => toBase64(state, true),
  deserialize: (state: string): string => fromBase64(state)
};

export const pakoSerde: Serde = {
  serialize: (state: string): string => {
    const data = new TextEncoder().encode(state);
    const compressed = deflate(data, { level: 9 });
    return fromUint8Array(compressed, true);
  },
  deserialize: (state: string): string => {
    const data = toUint8Array(state);
    const inflated = inflate(data);
    return typeof inflated === 'string' ? inflated : new TextDecoder().decode(inflated);
  }
};

const serdes: Record<SerdeType, Serde> = {
  base64: base64Serde,
  pako: pakoSerde
};

export const formatJSON = (data: unknown): string => JSON.stringify(data, undefined, 2);

export const serializeState = (state: DiagramState, serde: SerdeType = 'pako'): string => {
  if (!(serde in serdes)) {
    throw new Error(`Unknown serde type: ${serde}`);
  }
  const json = JSON.stringify(state);
  const serialized = serdes[serde].serialize(json);
  return `${serde}:${serialized}`;
};

export const deserializeState = (rawHash: string): DiagramState => {
  const cleaned = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  let type: SerdeType;
  let serialized: string;

  if (cleaned.includes(':')) {
    const colonIdx = cleaned.indexOf(':');
    const tempType = cleaned.slice(0, colonIdx);
    serialized = cleaned.slice(colonIdx + 1);
    if (tempType in serdes) {
      type = tempType as SerdeType;
    } else {
      throw new Error(`Unknown serde type: ${tempType}`);
    }
  } else {
    type = 'base64';
    serialized = cleaned;
  }

  const json = serdes[type].deserialize(serialized);
  const parsed = JSON.parse(json) as Partial<DiagramState>;
  if (typeof parsed !== 'object' || parsed === null || typeof parsed.code !== 'string') {
    throw new Error('Invalid diagram state payload');
  }
  return {
    code: parsed.code,
    mermaid: typeof parsed.mermaid === 'string' ? parsed.mermaid : '{}',
    rough: Boolean(parsed.rough),
    panZoom: parsed.panZoom ?? true,
    grid: parsed.grid ?? true,
    editorMode: parsed.editorMode ?? 'code',
    pan: parsed.pan,
    zoom: parsed.zoom
  };
};
