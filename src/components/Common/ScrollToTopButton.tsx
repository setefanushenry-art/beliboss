import React, { useState, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';

interface ScrollToTopButtonProps {
  label?: string;
  threshold?: number;
  className?: string;
}

export const ScrollToTopButton: React.FC<ScrollToTopButtonProps> = ({
  label = 'Ke Atas',
  threshold = 280,
  className = '',
}) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const scrollPos = window.scrollY || document.documentElement.scrollTop;
      setIsVisible(scrollPos > threshold);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [threshold]);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  if (!isVisible) return null;

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label="Kembali ke bagian atas halaman"
      title="Kembali ke paling atas (Scroll to Top)"
      className={`fixed bottom-36 right-4 sm:bottom-40 sm:right-6 z-30 flex items-center gap-1.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-2xl bg-slate-900/95 hover:bg-indigo-600 text-slate-200 hover:text-white border border-indigo-400/40 hover:border-indigo-400 shadow-lg shadow-black/40 text-xs font-bold transition-colors duration-100 active:scale-95 cursor-pointer no-print group ${className}`}
    >
      <div className="w-5 h-5 rounded-lg bg-indigo-500/20 group-hover:bg-white/20 flex items-center justify-center text-indigo-300 group-hover:text-white transition-colors">
        <ArrowUp className="w-3.5 h-3.5" />
      </div>
      <span className="hidden sm:inline font-semibold">{label}</span>
    </button>
  );
};
