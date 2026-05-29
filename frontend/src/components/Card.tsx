import type { HTMLAttributes } from 'react';

type Props = HTMLAttributes<HTMLDivElement>;

export function Card({ className = '', ...props }: Props) {
  return (
    <div
      className={`rounded-xl border border-surface-border bg-surface-card p-6 shadow-sm ${className}`}
      {...props}
    />
  );
}
