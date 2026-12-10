'use client';

import { CheckSquare, Square } from 'lucide-react';

interface ChecklistActionsProps {
  onCheckAll: () => void;
  onUncheckAll: () => void;
  allChecked: boolean;
  noneChecked: boolean;
  tone?: 'blue' | 'green' | 'red';
  size?: 'sm' | 'xs';
}

const toneStyles: Record<NonNullable<ChecklistActionsProps['tone']>, { check: string; uncheckBorder: string }> = {
  blue: {
    check: 'bg-blue-100 hover:bg-blue-200 dark:bg-blue-900/60 dark:hover:bg-blue-900 text-blue-800 dark:text-blue-200',
    uncheckBorder: 'border-blue-200 dark:border-slate-700',
  },
  green: {
    check: 'bg-green-100 hover:bg-green-200 dark:bg-green-900/60 dark:hover:bg-green-900 text-green-800 dark:text-green-200',
    uncheckBorder: 'border-green-200 dark:border-slate-700',
  },
  red: {
    check: 'bg-red-100 hover:bg-red-200 dark:bg-red-900/60 dark:hover:bg-red-900 text-red-800 dark:text-red-200',
    uncheckBorder: 'border-red-200 dark:border-slate-700',
  },
};

export default function ChecklistActions({
  onCheckAll,
  onUncheckAll,
  allChecked,
  noneChecked,
  tone = 'blue',
  size = 'sm',
}: ChecklistActionsProps) {
  const styles = toneStyles[tone];
  const padClass = size === 'xs' ? 'text-[11px] px-2 py-0.5' : 'text-xs px-2.5 py-1';
  const iconSize = size === 'xs' ? 12 : 13;

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={onCheckAll}
        disabled={allChecked}
        className={`inline-flex items-center gap-1 font-semibold rounded-md disabled:opacity-50 transition ${padClass} ${styles.check}`}
      >
        <CheckSquare size={iconSize} />
        Check All
      </button>
      <button
        type="button"
        onClick={onUncheckAll}
        disabled={noneChecked}
        className={`inline-flex items-center gap-1 font-semibold rounded-md bg-white hover:bg-slate-100 disabled:opacity-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border transition ${padClass} ${styles.uncheckBorder}`}
      >
        <Square size={iconSize} />
        Uncheck All
      </button>
    </div>
  );
}
