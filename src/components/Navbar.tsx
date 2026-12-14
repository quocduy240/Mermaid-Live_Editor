import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Cloud,
  ExternalLink,
  FileUp,
  History,
  KeyRound,
  Menu,
  Moon,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun
} from 'lucide-react';

interface NavbarProps {
  isDark: boolean;
  onToggleDark: () => void;
  isHistoryOpen: boolean;
  onToggleHistory: () => void;
  isCloudOpen: boolean;
  onToggleCloud: () => void;
  isAiOpen: boolean;
  onToggleAi: () => void;
  hasToken: boolean;
  onOpenToken: () => void;
  onOpenShare: () => void;
  onOpenPrivacy: () => void;
  onPickFile: () => void;
  onResetDefault: () => void;
  mobileView: 'edit' | 'view';
  onChangeMobileView: (view: 'edit' | 'view') => void;
}

export function MermaidMark() {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className="h-6 w-6 shrink-0"
      fill="none"
    >
      <rect width="32" height="32" rx="7" fill="#E0004D" />
      <path
        d="M24.2 9.4c-3.3 0-6.2 1.8-8.2 4.5-2-2.7-4.9-4.5-8.2-4.5-.7 0-1.3.6-1.3 1.3 0 3.7 2.1 7 5.2 8.7.6.3 1.1.9 1.3 1.6l1.3 4.3c.2.6.8 1 1.7 1s1.5-.4 1.7-1l1.3-4.3c.2-.7.7-1.3 1.3-1.6 3.1-1.7 5.2-5 5.2-8.7 0-.7-.6-1.3-1.3-1.3Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function Navbar({
  isDark,
  onToggleDark,
  isHistoryOpen,
  onToggleHistory,
  isCloudOpen,
  onToggleCloud,
  isAiOpen,
  onToggleAi,
  hasToken,
  onOpenToken,
  onOpenShare,
  onOpenPrivacy,
  onPickFile,
  onResetDefault,
  mobileView,
  onChangeMobileView
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const githubRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
      if (githubRef.current && !githubRef.current.contains(event.target as Node)) {
        setGithubOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-950 sm:px-6 md:gap-8">
      {/* Zone 1: Menu trigger + Brand wordmark */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            aria-label="Open main menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E0004D] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Menu className="h-5 w-5" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute left-0 top-11 z-50 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onPickFile();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 border-b border-slate-100 px-3.5 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FileUp className="h-4 w-4 text-slate-500" />
                <span>Open MMD File</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onResetDefault();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 border-b border-slate-100 px-3.5 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4 text-slate-500" />
                <span>Reset to Default Diagram</span>
              </button>
              <a
                href="https://mermaid.js.org/intro/"
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center justify-between border-b border-slate-100 px-3.5 py-2.5 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span className="flex items-center gap-2.5">
                  <BookOpen className="h-4 w-4 text-slate-500" />
                  <span>Mermaid Documentation</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </a>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleHistory();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center justify-between border-b border-slate-100 px-3.5 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span className="flex items-center gap-2.5">
                  <History className="h-4 w-4 text-slate-500" />
                  <span>History</span>
                </span>
                <span className="text-xs text-slate-400">{isHistoryOpen ? 'Open' : 'Closed'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleCloud();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center justify-between border-b border-slate-100 px-3.5 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span className="flex items-center gap-2.5">
                  <Cloud className="h-4 w-4 text-slate-500" />
                  <span>Cloud Library</span>
                </span>
                <span className="text-xs text-slate-400">{isCloudOpen ? 'Open' : 'Closed'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleAi();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center justify-between border-b border-slate-100 px-3.5 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span className="flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 text-[#E0004D]" />
                  <span>AI diagram</span>
                </span>
                <span className="text-xs text-slate-400">{isAiOpen ? 'Open' : 'Closed'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenToken();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center justify-between border-b border-slate-100 px-3.5 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span className="flex items-center gap-2.5">
                  <KeyRound className="h-4 w-4 text-slate-500" />
                  <span>Admin token</span>
                </span>
                <span className="text-xs text-slate-400">{hasToken ? 'Set' : 'Not set'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleDark();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center justify-between border-b border-slate-100 px-3.5 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span className="flex items-center gap-2.5">
                  {isDark ? (
                    <Sun className="h-4 w-4 text-amber-400" />
                  ) : (
                    <Moon className="h-4 w-4 text-slate-500" />
                  )}
                  <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                </span>
                <span className="text-xs text-slate-400">{isDark ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenPrivacy();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ShieldCheck className="h-4 w-4 text-slate-500" />
                <span>Privacy & Security</span>
              </button>
            </div>
          )}
        </div>

        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
          }}
          className="flex min-w-0 items-center gap-2 whitespace-nowrap"
        >
          <MermaidMark />
          <span className="truncate text-sm font-semibold tracking-tight text-[#E0004D] dark:text-[#FF3377] sm:text-lg">
            <span className="hidden sm:inline">Mermaid </span>Live Editor
          </span>
        </a>
      </div>

      {/* Zone 2: Clean single-line navigation links */}
      <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
        <div ref={githubRef} className="relative">
          <button
            type="button"
            aria-expanded={githubOpen}
            onClick={() => setGithubOpen((prev) => !prev)}
            className="flex items-center gap-1 whitespace-nowrap shrink-0 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <span>GitHub</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          {githubOpen && (
            <div className="absolute right-0 top-9 z-50 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
              <a
                href="https://github.com/mermaid-js/mermaid"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>Mermaid JS</span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </a>
              <a
                href="https://github.com/mermaid-js/mermaid-live-editor"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>Mermaid Live Editor</span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </a>
              <a
                href="https://github.com/mermaid-js/mermaid-cli"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3.5 py-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>Mermaid CLI</span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </a>
            </div>
          )}
        </div>

        <a
          href="https://mermaid.js.org/intro/"
          target="_blank"
          rel="noopener noreferrer"
          className="whitespace-nowrap shrink-0 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 hover:underline underline-offset-4 dark:text-slate-300 dark:hover:text-white"
        >
          Documentation
        </a>

        <button
          type="button"
          aria-pressed={isHistoryOpen}
          onClick={onToggleHistory}
          className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ${
            isHistoryOpen
              ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          <History className="h-4 w-4" />
          <span>History</span>
        </button>

        <button
          type="button"
          aria-pressed={isCloudOpen}
          onClick={onToggleCloud}
          className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ${
            isCloudOpen
              ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          <Cloud className="h-4 w-4" />
          <span>Cloud</span>
        </button>

        <button
          type="button"
          aria-pressed={isAiOpen}
          onClick={onToggleAi}
          className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ${
            isAiOpen
              ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          <Sparkles className="h-4 w-4 text-[#E0004D]" />
          <span>AI</span>
        </button>

        <button
          type="button"
          onClick={onOpenToken}
          aria-label={hasToken ? 'Admin token is set' : 'Set admin token'}
          title={hasToken ? 'Admin token is set' : 'Set admin token'}
          className="relative flex items-center justify-center rounded-lg px-2 py-1.5 text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <KeyRound className="h-4 w-4" />
          <span
            aria-hidden="true"
            className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${hasToken ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
          />
        </button>
      </nav>

      {/* Zone 3: Primary Share action + mobile Edit/View switch */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <div className="flex items-center rounded-lg bg-slate-100 p-0.5 md:hidden dark:bg-slate-800">
          <button
            type="button"
            onClick={() => onChangeMobileView('edit')}
            className={`whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors ${
              mobileView === 'edit'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => onChangeMobileView('view')}
            className={`whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors ${
              mobileView === 'view'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            View
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenShare}
          className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#E0004D] px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#C20042] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E0004D] sm:px-3.5"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span>Share</span>
        </button>
      </div>
    </header>
  );
}
