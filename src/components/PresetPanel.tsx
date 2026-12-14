import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, GitFork } from 'lucide-react';
import { getSampleDiagramGroups } from '../utils/samples';

interface PresetPanelProps {
  onSelectSample: (code: string, label: string) => void;
}

export function PresetPanel({ onSelectSample }: PresetPanelProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const sampleGroups = useMemo(() => getSampleDiagramGroups(), []);

  return (
    <section className="shrink-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex h-10 w-full items-center justify-between px-3 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800/60"
      >
        <span className="flex items-center gap-2">
          <GitFork className="h-4 w-4 text-slate-500" />
          <span>Sample Diagrams</span>
        </span>
        {isOpen ? (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronRight className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {isOpen && (
        <div className="max-h-44 overflow-y-auto border-t border-slate-100 p-2.5 dark:border-slate-800">
          <div className="flex flex-wrap gap-1.5">
            {sampleGroups.map((group) => {
              const hasMultiple = group.examples.length > 1;
              const isDropdownOpen = openDropdown === group.name;

              return (
                <div key={group.name} className="relative flex min-w-20 flex-grow">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSample(group.examples[0].code, group.name);
                      setOpenDropdown(null);
                    }}
                    className={`flex-grow whitespace-nowrap bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 ${
                      hasMultiple ? 'rounded-l-lg' : 'rounded-lg'
                    }`}
                  >
                    {group.name}
                  </button>

                  {hasMultiple && (
                    <button
                      type="button"
                      aria-label={`Choose ${group.name} example`}
                      aria-expanded={isDropdownOpen}
                      onClick={() =>
                        setOpenDropdown((prev) => (prev === group.name ? null : group.name))
                      }
                      className="flex items-center justify-center rounded-r-lg border-l border-slate-300/70 bg-slate-100 px-1.5 text-slate-600 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {hasMultiple && isDropdownOpen && (
                    <div className="absolute left-0 top-9 z-40 min-w-44 overflow-hidden rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                      {group.examples.map((example) => (
                        <button
                          key={example.title}
                          type="button"
                          onClick={() => {
                            onSelectSample(example.code, `${group.name}: ${example.title}`);
                            setOpenDropdown(null);
                          }}
                          className="block w-full rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {example.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
