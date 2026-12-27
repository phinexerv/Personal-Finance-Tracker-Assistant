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
        'ios-glass ios-glass-card rounded-[28px] p-5 sm:p-6 transition-colors duration-200 hover:border-[var(--border-strong)]',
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
  variant?: 'primary' | 'indigo' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary:
      'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2B2ED4] dark:to-[#6D28D9] text-white font-semibold border border-white/15 shadow-ios-obsidian hover:opacity-90 active:scale-[0.98]',
    indigo:
      'bg-gradient-to-r from-[#181EA8] via-[#2B2ED4] to-[#6D28D9] text-white font-semibold border border-white/25 shadow-ios-glow hover:brightness-110 active:scale-[0.98]',
    secondary:
      'ios-glass-pill text-[var(--text-primary)] font-semibold hover:border-[var(--border-strong)] active:scale-[0.98]',
    danger:
      'bg-gradient-to-b from-[#F87171] to-[#EF4444] text-white font-semibold border border-white/25 shadow-ios-crimson hover:brightness-110 active:scale-[0.98]',
    ghost:
      'text-[var(--text-secondary)] hover:bg-surface-muted hover:text-[var(--text-primary)]',
  };
  const sizes = {
    sm: 'px-3.5 py-1.5 text-xs rounded-full',
    md: 'px-4 py-2.5 text-sm rounded-full',
    lg: 'px-5 py-3 text-sm sm:text-base rounded-full',
  };
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className,
      )}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('ios-glass ui-skeleton rounded-[28px] bg-surface-muted/45', className)}
    />
  );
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
    <div className="ios-glass ios-glass-card ui-fade-up flex flex-col items-center justify-center rounded-[28px] py-12 px-6 text-center">
      <p className="ios-title text-lg text-[var(--text-primary)]">{title}</p>
      <p className="mt-1.5 max-w-sm text-sm text-[var(--text-secondary)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
