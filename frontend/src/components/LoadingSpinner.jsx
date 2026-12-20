import React from 'react';

export default function LoadingSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper">
      <div className="flex flex-col items-center gap-3">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-ink" />
        <p className="text-xs font-medium tracking-wider uppercase text-ink-subtle">Loading</p>
      </div>
    </div>
  );
}
