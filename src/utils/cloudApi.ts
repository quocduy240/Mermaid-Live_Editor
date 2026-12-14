// src/utils/cloudApi.ts
import type {
  AiDiagramRequestBody,
  AiVisualsRequestBody,
  CloudDiagramRecord,
  SaveCloudDiagramInput,
  VisualSuggestionDto
} from '../shared/cloudContracts';

export const ADMIN_TOKEN_KEY = 'mle.adminToken';
export const ADMIN_TOKEN_REQUIRED_EVENT = 'mle:admin-token-required';

export class CloudApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string
  ) {
    super(message);
    this.name = 'CloudApiError';
  }
}

export function getAdminToken(): string | null {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // storage unavailable (private mode): token lives only for this call
  }
}

export function hasAdminToken(): boolean {
  return Boolean(getAdminToken());
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getAdminToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const response = await fetch(path, { ...init, headers });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const err = (data as { error?: { code?: string; message?: string } | string } | null)?.error;
    const message = typeof err === 'string' ? err : err?.message ?? `Request failed (${response.status})`;
    const code = typeof err === 'object' && err?.code ? err.code : 'HTTP_ERROR';
    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent(ADMIN_TOKEN_REQUIRED_EVENT));
    }
    throw new CloudApiError(message, response.status, code);
  }
  return data as T;
}

export async function verifyAdminToken(token: string): Promise<boolean> {
  const trimmed = token.trim();
  if (!trimmed) return false;

  const response = await fetch('/api/auth/verify', {
    headers: { Authorization: `Bearer ${trimmed}` }
  });
  if (response.status === 401) {
    return false;
  }
  if (!response.ok) {
    throw new CloudApiError(`Verification failed (${response.status})`, response.status, 'HTTP_ERROR');
  }
  return true;
}

export async function fetchCloudDiagrams(projectKey?: string): Promise<CloudDiagramRecord[]> {
  const qs =
    projectKey && projectKey !== 'all' ? `?projectKey=${encodeURIComponent(projectKey)}` : '';
  const data = await request<{ diagrams?: CloudDiagramRecord[] }>(`/api/diagrams${qs}`);
  return data.diagrams ?? [];
}

export async function saveCloudDiagram(payload: SaveCloudDiagramInput): Promise<CloudDiagramRecord> {
  const data = await request<{ diagram: CloudDiagramRecord }>('/api/diagrams', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return data.diagram;
}

export async function updateCloudDiagram(slug: string, payload: SaveCloudDiagramInput): Promise<CloudDiagramRecord> {
  const data = await request<{ diagram: CloudDiagramRecord }>(`/api/diagrams/${encodeURIComponent(slug)}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
  return data.diagram;
}

export async function deleteCloudDiagram(slug: string, options?: { hard?: boolean }): Promise<void> {
  const qs = options?.hard ? '?hard=1' : '';
  await request<{ ok: boolean }>(`/api/diagrams/${encodeURIComponent(slug)}${qs}`, { method: 'DELETE' });
}

export async function restoreCloudDiagram(slug: string): Promise<CloudDiagramRecord> {
  const data = await request<{ diagram: CloudDiagramRecord }>(
    `/api/diagrams/${encodeURIComponent(slug)}/restore`,
    { method: 'POST' }
  );
  return data.diagram;
}

export async function requestAiDiagram(body: AiDiagramRequestBody): Promise<string> {
  const data = await request<{ code: string }>('/api/ai/diagram', {
    method: 'POST',
    body: JSON.stringify(body)
  });
  return data.code;
}

export async function requestVisualSuggestions(body: AiVisualsRequestBody): Promise<VisualSuggestionDto[]> {
  const data = await request<{ suggestions: VisualSuggestionDto[] }>('/api/ai/visuals', {
    method: 'POST',
    body: JSON.stringify(body)
  });
  return data.suggestions ?? [];
}

export function imageUrls(slug: string, origin = window.location.origin) {
  return {
    png: `${origin}/i/${slug}.png`,
    svg: `${origin}/i/${slug}.svg`,
    og: `${origin}/i/${slug}.og.png`,
    edit: `${origin}/s/${slug}`
  };
}

/** Live preview SVG (with htmlLabels). Prefer `buildCloudSnapshots` for storage. */
export function captureCurrentSvgSnapshot(): string | undefined {
  const svg = document.querySelector<SVGSVGElement>('#diagram-container svg');
  if (!svg) return undefined;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const viewport = clone.querySelector<SVGGElement>('.svg-pan-zoom_viewport');
  if (viewport) {
    viewport.removeAttribute('transform');
    viewport.removeAttribute('style');
  }
  return clone.outerHTML;
}
