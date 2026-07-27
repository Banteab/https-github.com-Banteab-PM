import React from 'react';
import { Home } from 'lucide-react';
import { useNavigate } from 'react-router';

export interface HomeButtonProps {
  label?: string;
  targetPath?: string;
  className?: string;
  variant?: 'default' | 'subtle' | 'ghost';
  showLabel?: boolean;
}

export const HomeButton: React.FC<HomeButtonProps> = ({
  label = 'Home',
  targetPath = '/dashboard',
  className = '',
  variant = 'default',
  showLabel = true,
}) => {
  const navigate = useNavigate();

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
      onClick={() => navigate(targetPath)}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-bold text-xs uppercase tracking-wider rounded-md transition-all ${getVariantStyles()} ${className}`}
      title="Go to Home Dashboard"
    >
      <Home className="w-3.5 h-3.5" />
      {showLabel && <span>{label}</span>}
    </button>
  );
};

export default HomeButton;
