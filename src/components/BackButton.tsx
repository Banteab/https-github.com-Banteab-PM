import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigation } from '../hooks/useNavigation';

export interface BackButtonProps {
  fallbackPath?: string;
  label?: string;
  className?: string;
  variant?: 'default' | 'subtle' | 'ghost';
  showLabel?: boolean;
}

export const BackButton: React.FC<BackButtonProps> = ({
  fallbackPath = '/dashboard',
  label = 'Back',
  className = '',
  variant = 'default',
  showLabel = true,
}) => {
  const { goBack } = useNavigation();

  const getVariantStyles = () => {
    switch (variant) {
      case 'subtle':
        return 'bg-white/5 border border-white/10 hover:border-amber-400/40 hover:bg-amber-400/10 text-slate-300 hover:text-amber-400';
      case 'ghost':
        return 'bg-transparent text-slate-400 hover:text-white hover:bg-white/5';
      case 'default':
      default:
        return 'bg-white/5 border border-white/10 hover:border-amber-400/50 hover:bg-amber-400/10 text-slate-300 hover:text-amber-400 shadow-sm';
    }
  };

  return (
    <button
      type="button"
      onClick={() => goBack(fallbackPath)}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-bold text-xs uppercase tracking-wider rounded-md transition-all ${getVariantStyles()} ${className}`}
      title="Go back"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      {showLabel && <span>{label}</span>}
    </button>
  );
};

export default BackButton;
