import React, { memo } from 'react';
import { cn } from './screenshotHelpers';


// --- Components ---
export const FilterButton = memo(({ active, label, icon: Icon, onClick }) => (
  <button
    onClick={onClick}
    className={cn(
      "flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all border",
      active
        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-md transform scale-105"
        : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
    )}
  >
    {Icon && <Icon size={14} />}
    {label}
  </button>
));

FilterButton.displayName = 'FilterButton';

export const ToggleSwitch = memo(({ label, enabled, onChange }) => (
  <div className="flex items-center justify-between w-full bg-white dark:bg-slate-900 p-3 sm:p-2 sm:pr-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm min-h-[44px]">
    <span className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide">{label}</span>
    <button
      onClick={() => onChange(!enabled)}
      className={cn(
        "relative h-6 w-10 flex-shrink-0 rounded-full transition-colors duration-300 focus:outline-none",
        enabled ? "bg-emerald-500" : "bg-slate-200 dark:bg-slate-700"
      )}
    >
      <span
        className={cn(
          "block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-300",
          enabled ? "translate-x-5" : "translate-x-1"
        )}
      />
    </button>
  </div>
));

ToggleSwitch.displayName = 'ToggleSwitch';
