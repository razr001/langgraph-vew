'use client';

import {
  Indicator as CheckboxPrimitiveIndicator,
  Root as CheckboxPrimitiveRoot,
} from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';
import type { ComponentPropsWithoutRef, ComponentRef, Ref } from 'react';

import { cn } from '../../lib/cn.js';

export type CheckboxProps = ComponentPropsWithoutRef<typeof CheckboxPrimitiveRoot> & {
  ref?: Ref<ComponentRef<typeof CheckboxPrimitiveRoot>>;
};

export function Checkbox({ className, ...properties }: CheckboxProps) {
  return (
    <CheckboxPrimitiveRoot
      className={cn(
        'peer size-4 shrink-0 rounded-sm border border-border bg-transparent shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground',
        className,
      )}
      {...properties}
    >
      <CheckboxPrimitiveIndicator className={cn('flex items-center justify-center text-current')}>
        <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
      </CheckboxPrimitiveIndicator>
    </CheckboxPrimitiveRoot>
  );
}
