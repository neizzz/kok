import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function BackButton({ to, label }: { to: string; label: string }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate(to)}
      className="-ml-2 inline-flex items-center justify-center w-10 h-10 rounded-lg text-paper/70 hover:bg-white/10 active:bg-white/15 transition-colors"
      aria-label={label}
      title={label}
    >
      <ArrowLeft className="w-5 h-5" />
    </button>
  );
}
