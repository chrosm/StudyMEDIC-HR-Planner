import { useEffect, useState } from 'react';

interface TeamAvatarProps {
  src: string;
  name: string;
  sizeClass?: string;
}

export function TeamAvatar({
  src,
  name,
  sizeClass = 'w-8 h-8',
}: TeamAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  if (failed || !src) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center shrink-0`}
        aria-label={name}
      >
        {initials || 'HR'}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-full object-cover bg-slate-100 shrink-0`}
    />
  );
}
