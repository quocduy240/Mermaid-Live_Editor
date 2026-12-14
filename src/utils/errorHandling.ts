import type { ErrorMarker } from '../types/diagram';

export interface MermaidErrorLike {
  message?: string;
  str?: string;
  hash?: {
    loc?: {
      first_line?: number;
      last_line?: number;
      first_column?: number;
      last_column?: number;
    };
  };
}

export function extractErrorLineText(errorMessage: string): string {
  const regex = /Error: Parse error on line (\d+):/;
  const match = regex.exec(errorMessage);
  if (match) {
    return `line ${match[1]}`;
  }
  return '';
}

export function findMostRelevantLineNumber(errorMessage: string, code: string): number {
  const match = /line\s+(\d+)/i.exec(errorMessage);
  if (match) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      const totalLines = code.split('\n').length;
      return Math.min(parsed, totalLines);
    }
  }
  return 1;
}

export function replaceLineNumberInErrorMessage(
  errorMessage: string,
  newLineNumber: number
): string {
  return errorMessage.replace(/line \d+/i, `line ${newLineNumber}`);
}

export function extractErrorMarkers(error: unknown, code: string): {
  message: string;
  markers: ErrorMarker[];
} {
  const lines = code.split('\n');
  const errObj = (typeof error === 'object' && error !== null ? error : {}) as MermaidErrorLike;
  const rawMessage =
    errObj.str ?? errObj.message ?? (typeof error === 'string' ? error : 'Unknown syntax error');

  const loc = errObj.hash?.loc;
  if (loc && typeof loc.first_line === 'number') {
    const startLine = Math.max(1, Math.min(loc.first_line, lines.length));
    const endLine = Math.max(startLine, Math.min(loc.last_line ?? startLine, lines.length));
    const startColumn = Math.max(1, (loc.first_column ?? 0) + 1);
    const endColumn = Math.max(startColumn + 1, (loc.last_column ?? lines[endLine - 1]?.length ?? 1) + 1);
    return {
      message: rawMessage,
      markers: [
        {
          message: rawMessage,
          startLineNumber: startLine,
          startColumn,
          endLineNumber: endLine,
          endColumn
        }
      ]
    };
  }

  const lineNumber = findMostRelevantLineNumber(rawMessage, code);
  const lineLength = Math.max(1, lines[lineNumber - 1]?.length ?? 1);
  return {
    message: rawMessage,
    markers: [
      {
        message: rawMessage,
        startLineNumber: lineNumber,
        startColumn: 1,
        endLineNumber: lineNumber,
        endColumn: lineLength + 1
      }
    ]
  };
}
