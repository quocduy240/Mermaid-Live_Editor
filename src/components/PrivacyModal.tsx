import { ShieldCheck, X } from 'lucide-react';

interface PrivacyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyModal({ open, onClose }: PrivacyModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <h2
            id="privacy-dialog-title"
            className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white"
          >
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <span>Privacy & Security</span>
          </h2>
          <button
            type="button"
            aria-label="Close privacy dialog"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          <p>
            All diagram parsing, rendering, PNG/SVG exports, and history snapshots run directly inside
            your browser. Your diagram text is never uploaded to a backend database.
          </p>
          <p>
            When you copy a shareable link, your diagram code and configuration are compressed into the
            URL hash (<code className="font-mono text-xs">#pako:...</code>) so you can share it
            without server storage.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Optional external links to mermaid.ink are only triggered if you explicitly click an external
            image link in the Actions panel.
          </p>
        </div>
      </div>
    </div>
  );
}
