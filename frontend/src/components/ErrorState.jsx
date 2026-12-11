import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function ErrorState({ message = 'Something went wrong while loading data.', onRetry }) {
  return (
    <div className="card border-rose-200 bg-rose-50/60 p-6">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-lg bg-rose-100 p-2 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-rose-900">Unable to load</h3>
            <p className="mt-0.5 text-sm text-rose-700">{message}</p>
          </div>
        </div>
        {onRetry ? (
          <button type="button" onClick={onRetry} className="btn-secondary shrink-0">
            <RotateCcw className="h-4 w-4" />
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

