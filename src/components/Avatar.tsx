import { useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
};

export function Avatar({ src, name, size = 'md', isOnline, className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const initials = (name || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {src && !failed ? (
        <img
          src={src}
          alt={`${name} avatar`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${SIZE_MAP[size]} rounded-full object-cover bg-slate-800 border border-white/10`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_MAP[size]} rounded-full bg-gradient-to-br from-indigo-600 to-blue-600 text-white font-semibold flex items-center justify-center border border-white/10 select-none`}
        >
          {initials}
        </div>
      )}
      {typeof isOnline === 'boolean' && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#0F1219] ${
            isOnline ? 'bg-emerald-500' : 'bg-slate-600'
          }`}
        />
      )}
    </div>
  );
}
