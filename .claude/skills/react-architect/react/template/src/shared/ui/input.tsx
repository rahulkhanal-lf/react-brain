import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/cn';

export function Input({ className, type, ...props }: ComponentProps<'input'>) {
  return <input type={type} data-slot="input" className={cn('h-9 w-full rounded-md border px-3 text-sm', className)} {...props} />;
}
