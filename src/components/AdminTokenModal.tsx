// src/components/AdminTokenModal.tsx
import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { getAdminToken, setAdminToken } from '../utils/cloudApi';

interface AdminTokenModalProps {
  open: boolean;
  onClose: () => void;
  onChanged: (hasToken: boolean) => void;
  onNotify: (message: string, variant?: 'success' | 'error') => void;
}

export function AdminTokenModal({ open, onClose, onChanged, onNotify }: AdminTokenModalProps) {
  const [value, setValue] = useState('');
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setValue(getAdminToken() ?? '');
      setVisible(false);
    }
  }, [open]);

  if (!open) return null;

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      onNotify('Please enter the admin token', 'error');
      return;
    }
    setAdminToken(trimmed);
    onChanged(true);
    onNotify('Admin token saved in this browser');
    onClose();
  };

  const clear = () => {
    setAdminToken(null);
    setValue('');
    onChanged(false);
    onNotify('Admin token removed from this browser');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-token-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={save}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <h2 id="admin-token-title" className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <KeyRound className="h-5 w-5 text-[#E0004D]" />
            <span>Admin token</span>
          </h2>
          <button
            type="button"
            aria-label="Close admin token dialog"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          The Cloud Library and AI features need the <code className="font-mono">ADMIN_TOKEN</code> configured on the
          server. The token is stored only in this browser&apos;s local storage and sent as a Bearer header.
        </p>

        <label htmlFor="admin-token-input" className="mt-4 block text-xs font-medium text-slate-700 dark:text-slate-200">
          Token
        </label>
        <div className="mt-1 flex items-center gap-1.5">
          <input
            id="admin-token-input"
            type={visible ? 'text' : 'password'}
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-[#E0004D] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="button"
            aria-label={visible ? 'Hide token' : 'Show token'}
            onClick={() => setVisible((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="mt-5 flex items-center justify-between">
          <button
            type="button"
            onClick={clear}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Remove token
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#E0004D] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#C20042]"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
