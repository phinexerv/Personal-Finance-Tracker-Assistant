import React from 'react';
import { cn } from '@/lib/cn';

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'p3-glass rounded-2xl p-5 transition-all duration-200 hover:border-[var(--border-strong)]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary:
      'bg-gradient-to-r from-[#00D8FF] via-[#26E4FF] to-[#56EEFF] dark:text-[#031233] text-[#031233] font-bold shadow-p3-glow hover:brightness-110 active:scale-[0.98]',
    secondary:
      'p3-glass text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-surface-muted',
    danger:
      'bg-gradient-to-r from-[#FF1F53] to-[#E11D48] text-white font-bold shadow-p3-crimson hover:brightness-110 active:scale-[0.98]',
    ghost: 'text-[var(--text-secondary)] hover:bg-surface-muted hover:text-[var(--text-primary)]',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-base',
  };
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className,
      )}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('p3-glass animate-pulse rounded-2xl bg-surface-muted/60', className)} />;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="p3-glass flex flex-col items-center justify-center rounded-2xl border-dashed py-12 px-6 text-center">
      <p className="p3-title text-lg text-primary">{title}</p>
      <p className="mt-1.5 max-w-sm text-sm text-[var(--text-secondary)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
