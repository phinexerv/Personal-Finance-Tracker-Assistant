import React from 'react';
import { cn } from '@/lib/cn';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  framed?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 'h-5 w-5 rounded-md p-0.5', img: 'h-4 w-4' },
  sm: { box: 'h-9 w-9 rounded-xl p-1.5', img: 'h-7 w-7' },
  md: { box: 'h-14 w-14 rounded-[18px] p-2', img: 'h-12 w-12' },
  lg: { box: 'h-[72px] w-[72px] rounded-[22px] p-2.5', img: 'h-16 w-16' },
  xl: { box: 'h-20 w-20 rounded-[26px] p-3', img: 'h-[72px] w-[72px]' },
} as const;

export function BrandLogo({ size = 'lg', framed = true, className }: BrandLogoProps) {
  const s = SIZE_MAP[size];

  if (!framed) {
    return (
      <img
        src="/logo-mark.png"
        alt="Finance Fleur Logo"
        draggable={false}
        className={cn(
          'select-none object-contain drop-shadow-[0_6px_16px_rgba(56,189,248,0.3)]',
          s.img,
          className,
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        'ios-glass-pill relative inline-flex items-center justify-center overflow-hidden shadow-[0_10px_28px_-8px_rgba(37,99,235,0.32)]',
        s.box,
        className,
      )}
    >
      <img
        src="/logo-mark.png"
        alt="Finance Fleur Logo"
        draggable={false}
        className="h-full w-full select-none object-contain drop-shadow-[0_4px_10px_rgba(37,99,235,0.28)]"
      />
    </div>
  );
}
