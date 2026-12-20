interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = "w-6 h-6" }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="bm-bg" x1="6" y1="4" x2="30" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DFEBFF" />
        </linearGradient>
        <linearGradient id="bm-ring" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9BC4FF" />
          <stop offset="100%" stopColor="#B8A9FF" />
        </linearGradient>
        <linearGradient id="bm-star" x1="9" y1="8" x2="19" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9B67D9" />
          <stop offset="100%" stopColor="#4F79F0" />
        </linearGradient>
        <linearGradient id="bm-div" x1="17" y1="18" x2="27" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#3B63D6" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r="16.5" fill="url(#bm-bg)" stroke="url(#bm-ring)" strokeWidth="1.5" />
      {/* 4-point star */}
      <path
        d="M13.5 8.5C13.9 11.6 15.4 13.1 18.5 13.5C15.4 13.9 13.9 15.4 13.5 18.5C13.1 15.4 11.6 13.9 8.5 13.5C11.6 13.1 13.1 11.6 13.5 8.5Z"
        fill="url(#bm-star)"
      />
      {/* Division sign */}
      <circle cx="22.5" cy="19.5" r="1.45" fill="url(#bm-div)" />
      <rect x="18.3" y="21.9" width="8.4" height="2" rx="1" fill="url(#bm-div)" />
      <circle cx="22.5" cy="26.3" r="1.45" fill="url(#bm-div)" />
    </svg>
  );
}

export function HeroEmblem() {
  return (
    <div
      className="emblem-orb relative w-24 h-24 sm:w-[108px] sm:h-[108px] rounded-full flex items-center justify-center select-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 88 88"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[74px] h-[74px] sm:w-[82px] sm:h-[82px]"
      >
        <defs>
          <linearGradient id="hero-star-grad" x1="16" y1="16" x2="45" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9A63CF" />
            <stop offset="55%" stopColor="#6B6FE5" />
            <stop offset="100%" stopColor="#427CF2" />
          </linearGradient>
          <linearGradient id="hero-div-grad" x1="42" y1="44" x2="68" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0E9F9A" />
            <stop offset="55%" stopColor="#256EEB" />
            <stop offset="100%" stopColor="#4F46E5" />
          </linearGradient>
        </defs>
        {/* 4-point star */}
        <path
          d="M31 15C32.2 24.4 36.6 28.8 46 30C36.6 31.2 32.2 35.6 31 45C29.8 35.6 25.4 31.2 16 30C25.4 28.8 29.8 24.4 31 15Z"
          fill="url(#hero-star-grad)"
        />
        {/* Clean division sign */}
        <circle cx="55" cy="45.5" r="3.4" fill="url(#hero-div-grad)" />
        <rect x="44" y="51.6" width="22" height="5" rx="2.5" fill="url(#hero-div-grad)" />
        <circle cx="55" cy="62.7" r="3.4" fill="url(#hero-div-grad)" />
      </svg>
    </div>
  );
}
