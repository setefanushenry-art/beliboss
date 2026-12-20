import React from 'react';

interface ScreenTransitionProps {
  /**
   * Unique key representing the active screen or tab
   */
  screenKey?: string;
  /**
   * Children components for the active screen
   */
  children: React.ReactNode;
  /**
   * Optional callback when user swipes left
   */
  onSwipeNext?: () => void;
  /**
   * Optional callback when user swipes right
   */
  onSwipePrev?: () => void;
  /**
   * Slide direction: 'forward' | 'backward' | 'auto'
   */
  direction?: 'forward' | 'backward' | 'auto';
  /**
   * Optional className for outer container
   */
  className?: string;
}

/**
 * ScreenTransition: Clean, instant container without transparent overlay animations, sliding ghosting, or drag jitter.
 */
export const ScreenTransition: React.FC<ScreenTransitionProps> = ({
  children,
  className = '',
}) => {
  return <div className={`w-full relative ${className}`}>{children}</div>;
};
