import React from 'react';

interface ToastProps {
  message: string | null;
}

export const Toast: React.FC<ToastProps> = ({ message }) => {
  if (!message) return null;

  return (
    <div
      id="toast"
      role="status"
      aria-live="polite"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-light-inverse-surface text-light-inverse-on-surface px-4 py-2.5 rounded-full shadow-md flex items-center gap-2 whitespace-nowrap max-w-[calc(100vw-32px)]"
    >
      <span
        className="material-symbols-outlined text-[18px] text-light-inverse-primary shrink-0"
        aria-hidden="true"
      >
        check_circle
      </span>
      <span className="font-label text-[14px] leading-[20px] font-bold truncate">{message}</span>
    </div>
  );
};
