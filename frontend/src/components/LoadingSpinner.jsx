import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading...', size = 'md' }) {
  const sizes = {
    sm: 'h-4 w-4',
    md: 'h-6 w-6',
    lg: 'h-8 w-8',
  };

  return (
    <div className="flex flex-col items-center justify-center gap-2.5 py-8 text-slate-500">
      <Loader2 className={`${sizes[size] || sizes.md} animate-spin text-indigo-600`} />
      {label ? <p className="text-sm font-medium">{label}</p> : null}
    </div>
  );
}

