import React, { useEffect } from 'react';

interface IntroSplashProps {
  onFinish: () => void;
}

export const DramaStreamMark: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg
    viewBox="0 0 108 108"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="dramaStreamGrad" x1="26" y1="20" x2="84" y2="88" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FB7185" />
        <stop offset="55%" stopColor="#E11D48" />
        <stop offset="100%" stopColor="#BE123C" />
      </linearGradient>
    </defs>
    <rect width="108" height="108" rx="24" fill="#0D0F16" />
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M28 22H56C73.6731 22 86 34.3269 86 54C86 73.6731 73.6731 86 56 86H28V22ZM42 35V73H55C65.4934 73 72 65.8366 72 54C72 42.1634 65.4934 35 55 35H42Z"
      fill="url(#dramaStreamGrad)"
    />
    <path d="M51 44L66 54L51 64V44Z" fill="#FB7185" />
  </svg>
);

export const IntroSplash: React.FC<IntroSplashProps> = ({ onFinish }) => {
  useEffect(() => {
    const timer = window.setTimeout(onFinish, 1350);
    return () => window.clearTimeout(timer);
  }, [onFinish]);

  return (
    <div
      onClick={onFinish}
      role="presentation"
      className="fixed inset-0 z-50 bg-[#08090C] flex flex-col items-center justify-center px-6 cursor-pointer select-none"
    >
      <div className="dramastream-mark-enter flex flex-col items-center text-center">
        <div className="relative mb-5">
          <div className="absolute -inset-6 rounded-full bg-rose-600/20 blur-2xl pointer-events-none" />
          <DramaStreamMark className="relative w-20 h-20 shadow-2xl shadow-rose-950/60" />
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-white">
          Drama <span className="text-rose-500">Stream</span>
        </h1>
        <p className="mt-1.5 text-xs text-zinc-400 tracking-wide">
          Streaming &amp; hors-ligne dramas
        </p>
        <div className="mt-6 w-36 h-0.5 rounded-full bg-zinc-800 overflow-hidden">
          <div className="dramastream-bar-enter h-full w-full bg-gradient-to-r from-rose-500 to-rose-300 rounded-full" />
        </div>
      </div>
    </div>
  );
};
