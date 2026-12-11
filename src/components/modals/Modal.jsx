// src/components/modals/Modal.jsx
import React, { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const SIZES = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  '2xl': 'max-w-5xl',
  full: 'max-w-6xl'
};

export const Modal = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon: Icon,
  size = 'xl',
  children,
  footer,
  iconColor = 'text-teal-600',
  iconBg = 'bg-teal-50',
  belowNavbar = false
}) => {
  const getFallbackLayoutBounds = useCallback(() => {
    const isDesktop = typeof window !== 'undefined' ? window.innerWidth >= 640 : true;
    return {
      navHeight: isDesktop ? 80 : 64,
      padY: isDesktop ? 32 : 16
    };
  }, []);

  const [layoutBounds, setLayoutBounds] = useState(getFallbackLayoutBounds);

  useEffect(() => {
    if (!isOpen || !belowNavbar || typeof window === 'undefined') return undefined;

    const measureNavbar = () => {
      const fallback = getFallbackLayoutBounds();
      const navEl = document.querySelector('.app-shell > header') || document.querySelector('header');
      const measuredHeight = navEl ? Math.ceil(navEl.getBoundingClientRect().height) : 0;
      setLayoutBounds({
        navHeight: measuredHeight > 0 ? measuredHeight : fallback.navHeight,
        padY: fallback.padY
      });
    };

    measureNavbar();
    window.addEventListener('resize', measureNavbar);

    let observer = null;
    const navEl = document.querySelector('.app-shell > header') || document.querySelector('header');
    if (navEl && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measureNavbar);
      observer.observe(navEl);
    }

    return () => {
      window.removeEventListener('resize', measureNavbar);
      if (observer) observer.disconnect();
    };
  }, [isOpen, belowNavbar, getFallbackLayoutBounds]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalMarkup = (
    <div
      style={belowNavbar ? { top: `${layoutBounds.navHeight}px` } : undefined}
      className={`fixed left-0 right-0 bottom-0 flex justify-center items-center overflow-hidden ${
        belowNavbar ? 'z-[110] p-2 sm:p-4' : 'top-0 z-50 p-2 sm:p-5'
      }`}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Modal Container */}
      <div
        style={
          belowNavbar
            ? { maxHeight: `calc(100dvh - ${layoutBounds.navHeight + layoutBounds.padY}px)` }
            : undefined
        }
        className={`relative w-full ${SIZES[size] || SIZES.xl} flex flex-col ${
          belowNavbar ? '' : 'max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2.5rem)]'
        } overflow-hidden rounded-2xl sm:rounded-3xl bg-white text-left shadow-2xl border border-slate-200`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4 bg-slate-50/95 flex-shrink-0 sticky top-0 z-10">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 pr-2">
            {Icon && (
              <div className={`p-2 sm:p-2.5 rounded-xl ${iconBg} ${iconColor} flex-shrink-0`}>
                <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base md:text-lg font-bold text-slate-900 truncate">{title}</h3>
              {subtitle && <p className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5">{subtitle}</p>}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition flex-shrink-0 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body with Independent Viewport-Safe Scrolling */}
        <div className="overflow-y-auto overflow-x-hidden min-h-0 min-w-0 p-3.5 sm:p-6 space-y-4 touch-scroll flex-1 text-slate-800">
          {children}
        </div>

        {/* Sticky Footer (Responsive Stacking on Mobile) */}
        {footer && (
          <div className="border-t border-slate-200 px-4 sm:px-6 py-3 bg-slate-50 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-2.5 flex-shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalMarkup, document.body);
  }
  return modalMarkup;
};
