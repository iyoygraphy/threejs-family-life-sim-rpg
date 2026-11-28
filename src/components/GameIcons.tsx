import React from 'react';
import type { WeatherType } from '../game/types';

export const AizahTitleLockup: React.FC<{ className?: string }> = ({ className = 'w-64 h-auto' }) => (
  <svg
    viewBox="0 0 360 124"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label="Aizah — Rumah Aizah"
  >
    {/* Warm storybook house roofline crest */}
    <path
      d="M84 40 L180 10 L276 40"
      stroke="#D96B43"
      strokeWidth="7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M104 42 L180 19 L256 42"
      stroke="#FFD166"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Tiny princess tiara gem above roof peak */}
    <circle cx="180" cy="10" r="6" fill="#F2849E" stroke="#5B3624" strokeWidth="2.5" />
    <circle cx="164" cy="16" r="3.5" fill="#FFD166" stroke="#5B3624" strokeWidth="2" />
    <circle cx="196" cy="16" r="3.5" fill="#FFD166" stroke="#5B3624" strokeWidth="2" />

    {/* Main Display Wordmark "Aizah" with crisp storybook outline */}
    <text
      x="180"
      y="92"
      textAnchor="middle"
      fontFamily="'Trebuchet MS', 'Nunito', 'Segoe UI', sans-serif"
      fontWeight="900"
      fontSize="66"
      letterSpacing="2"
      fill="#FFF9F0"
      stroke="#5A3321"
      strokeWidth="12"
      paintOrder="stroke fill"
    >
      Aizah
    </text>
    <text
      x="180"
      y="92"
      textAnchor="middle"
      fontFamily="'Trebuchet MS', 'Nunito', 'Segoe UI', sans-serif"
      fontWeight="900"
      fontSize="66"
      letterSpacing="2"
      fill="#FFE29A"
    >
      Aizah
    </text>

    {/* Sub-label */}
    <text
      x="180"
      y="117"
      textAnchor="middle"
      fontFamily="'Trebuchet MS', 'Segoe UI', sans-serif"
      fontWeight="800"
      fontSize="14"
      letterSpacing="5"
      fill="#FFF5E6"
      stroke="#4E2D1D"
      strokeWidth="5"
      paintOrder="stroke fill"
    >
      RUMAH AIZAH
    </text>
  </svg>
);

export const WeatherIcon: React.FC<{ weather: WeatherType; isNight?: boolean; className?: string }> = ({
  weather,
  isNight = false,
  className = 'w-6 h-6',
}) => {
  if (weather === 'hujan') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none">
        <path
          d="M6.5 14.5h11a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.2 6.4 3.5 3.5 0 0 0 6.5 14.5Z"
          fill="#B6D0E2"
          stroke="#3B4D5E"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3" stroke="#5AA9E6" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (weather === 'mendung') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none">
        <path
          d="M6 16.5h12a3.5 3.5 0 0 0 .4-6.98A5.2 5.2 0 0 0 8.2 7.8 3.6 3.6 0 0 0 6 16.5Z"
          fill="#DCE4EB"
          stroke="#4A5A68"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (isNight) {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none">
        <path
          d="M18.5 14.6A6.8 6.8 0 0 1 9.4 5.5a6.8 6.8 0 1 0 9.1 9.1Z"
          fill="#FFE082"
          stroke="#5C4426"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <circle cx="12" cy="12" r="4.5" fill="#FFD166" stroke="#8F5520" strokeWidth="1.8" />
      <path
        d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"
        stroke="#E69A28"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const ActionSvgIcon: React.FC<{ icon: string; className?: string }> = ({ icon, className = 'w-6 h-6' }) => {
  switch (icon) {
    case 'tv':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="3" y="5" width="18" height="12" rx="2.5" fill="#89C2D9" stroke="#3B281E" strokeWidth="2" />
          <path d="M8 20h8M12 17v3" stroke="#3B281E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'bed':
    case 'moon':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M3 12h18v6H3v-6Z" fill="#F29BB2" stroke="#3B281E" strokeWidth="2" strokeLinejoin="round" />
          <rect x="5" y="8" width="5" height="4" rx="1.5" fill="#FFF7EC" stroke="#3B281E" strokeWidth="1.8" />
          <path d="M3 18v2M21 18v2" stroke="#3B281E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'cook':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="4" y="10" width="16" height="9" rx="3" fill="#E98A57" stroke="#3B281E" strokeWidth="2" />
          <path d="M9 6c0-1 1-1.5 1-2.5M14 6c0-1 1-1.5 1-2.5" stroke="#3B281E" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M2 12h2M20 12h2" stroke="#3B281E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'bath':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M7 11c0-3 2-5 5-5s5 2 5 5" stroke="#3B281E" strokeWidth="2" strokeLinecap="round" />
          <circle cx="9" cy="16" r="1.5" fill="#70B7E8" />
          <circle cx="12" cy="18.5" r="1.5" fill="#70B7E8" />
          <circle cx="15" cy="16" r="1.5" fill="#70B7E8" />
        </svg>
      );
    case 'wardrobe':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="4" y="3" width="16" height="18" rx="2" fill="#D89B5E" stroke="#3B281E" strokeWidth="2" />
          <path d="M12 3v18M10 11v2M14 11v2" stroke="#3B281E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'door':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="6" y="3" width="12" height="18" rx="1.5" fill="#769F98" stroke="#3B281E" strokeWidth="2" />
          <circle cx="15" cy="12" r="1.3" fill="#FFD166" />
        </svg>
      );
    case 'slide':
    case 'swing':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M4 19V7h5l10 12h2" stroke="#3B281E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 7l9 12" stroke="#FAD03A" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'car':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M4 14l2-5h12l2 5v4H4v-4Z" fill="#6D9DC5" stroke="#3B281E" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="7.5" cy="18" r="2.2" fill="#3B281E" />
          <circle cx="16.5" cy="18" r="2.2" fill="#3B281E" />
          <rect x="9.5" y="6" width="5" height="2.5" rx="1" fill="#E63946" />
        </svg>
      );
    case 'cat':
    case 'heart':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M5 10l2-5 3 2.5h4L17 5l2 5a7 7 0 1 1-14 0Z"
            fill="#F4A261"
            stroke="#3B281E"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="9.5" cy="13" r="1.2" fill="#3B281E" />
          <circle cx="14.5" cy="13" r="1.2" fill="#3B281E" />
        </svg>
      );
    case 'hand':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M12 20s-7-4.4-7-9.5A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7 3.1c0 5.1-7 9.5-7 9.5Z"
            fill="#F2849E"
            stroke="#3B281E"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="12" cy="12" r="7" fill="#FFD166" stroke="#3B281E" strokeWidth="2" />
          <path d="M12 8.5v7M8.5 12h7" stroke="#3B281E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
};
