import { useNavigate, useLocation } from 'react-router';
import { useCallback } from 'react';

/**
 * Custom navigation hook that intelligently handles application back navigation,
 * verifying browser history depth and providing safe fallback redirection to /dashboard
 * or a custom path when history is unavailable or at root.
 */
export function useNavigation() {
  const navigate = useNavigate();
  const location = useLocation();

  const goBack = useCallback((fallbackPath: string = '/dashboard') => {
    // Check if browser history index indicates we can go back safely
    const windowState = window.history.state;
    const hasHistory = typeof windowState?.idx === 'number' ? windowState.idx > 0 : window.history.length > 1;

    if (location.pathname === '/' || location.pathname === '/dashboard') {
      navigate('/dashboard', { replace: true });
    } else if (hasHistory) {
      navigate(-1);
    } else {
      navigate(fallbackPath, { replace: true });
    }
  }, [navigate, location.pathname]);

  return {
    goBack,
    navigate,
    location,
    pathname: location.pathname,
  };
}
