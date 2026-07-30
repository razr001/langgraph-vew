'use client';

import {
  Content as SelectPrimitiveContent,
  Group as SelectPrimitiveGroup,
  Icon as SelectPrimitiveIcon,
  Item as SelectPrimitiveItem,
  ItemIndicator as SelectPrimitiveItemIndicator,
  ItemText as SelectPrimitiveItemText,
  Label as SelectPrimitiveLabel,
  Portal as SelectPrimitivePortal,
  Root as SelectPrimitiveRoot,
  ScrollDownButton as SelectPrimitiveScrollDownButton,
  ScrollUpButton as SelectPrimitiveScrollUpButton,
  Separator as SelectPrimitiveSeparator,
  Trigger as SelectPrimitiveTrigger,
  Value as SelectPrimitiveValue,
  Viewport as SelectPrimitiveViewport,
} from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import type { ComponentProps, ComponentPropsWithoutRef, ComponentRef, Ref } from 'react';

import { cn } from '../../lib/cn.js';

export type SelectProps = ComponentProps<typeof SelectPrimitiveRoot>;

export function Select({ ...properties }: SelectProps) {
  return <SelectPrimitiveRoot {...properties} />;
}

export type SelectGroupProps = ComponentPropsWithoutRef<typeof SelectPrimitiveGroup> & {
  ref?: Ref<ComponentRef<typeof SelectPrimitiveGroup>>;
};

export function SelectGroup({ ...properties }: SelectGroupProps) {
  return <SelectPrimitiveGroup {...properties} />;
}

export type SelectValueProps = ComponentPropsWithoutRef<typeof SelectPrimitiveValue> & {
  ref?: Ref<ComponentRef<typeof SelectPrimitiveValue>>;
};

export function SelectValue({ ...properties }: SelectValueProps) {
  return <SelectPrimitiveValue {...properties} />;
}

export type SelectTriggerProps = ComponentPropsWithoutRef<typeof SelectPrimitiveTrigger> & {
  ref?: Ref<ComponentRef<typeof SelectPrimitiveTrigger>>;
};

export function SelectTrigger({ className, children, ref, ...properties }: SelectTriggerProps) {
  return (
    <SelectPrimitiveTrigger
      className={cn(
        'flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm text-card-foreground shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1',
        className,
      )}
      ref={ref}
      {...properties}
    >
      {children}
      <SelectPrimitiveIcon asChild>
        <ChevronDown aria-hidden="true" className="size-4 opacity-50" />
      </SelectPrimitiveIcon>
    </SelectPrimitiveTrigger>
  );
}

export type SelectContentProps = ComponentPropsWithoutRef<typeof SelectPrimitiveContent> & {
  ref?: Ref<ComponentRef<typeof SelectPrimitiveContent>>;
};

export function SelectContent({
  className,
  children,
  position = 'popper',
  ref,
  ...properties
}: SelectContentProps) {
  return (
    <SelectPrimitivePortal>
      <SelectPrimitiveContent
        className={cn(
          'relative z-50 max-h-96 min-w-[8rem] overflow-hidden rounded-md border border-input bg-popover text-popover-foreground shadow-md',
          className,
        )}
        position={position}
        ref={ref}
        {...properties}
      >
        <SelectScrollUpButton />
        <SelectPrimitiveViewport
          className={cn(
            'p-1',
            position === 'popper' &&
              'h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)]',
          )}
        >
          {children}
        </SelectPrimitiveViewport>
        <SelectScrollDownButton />
      </SelectPrimitiveContent>
    </SelectPrimitivePortal>
  );
}

export type SelectLabelProps = ComponentPropsWithoutRef<typeof SelectPrimitiveLabel> & {
  ref?: Ref<ComponentRef<typeof SelectPrimitiveLabel>>;
};

export function SelectLabel({ className, ref, ...properties }: SelectLabelProps) {
  return (
    <SelectPrimitiveLabel
      className={cn('px-2 py-1.5 text-xs text-muted-foreground', className)}
      ref={ref}
      {...properties}
    />
  );
}

export type SelectItemProps = ComponentPropsWithoutRef<typeof SelectPrimitiveItem> & {
  ref?: Ref<ComponentRef<typeof SelectPrimitiveItem>>;
};

export function SelectItem({ className, children, ref, ...properties }: SelectItemProps) {
  return (
    <SelectPrimitiveItem
      className={cn(
        'relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className,
      )}
      ref={ref}
      {...properties}
    >
      <span className="absolute right-2 flex size-3.5 items-center justify-center">
        <SelectPrimitiveItemIndicator>
          <Check aria-hidden="true" className="size-4" />
        </SelectPrimitiveItemIndicator>
      </span>
      <SelectPrimitiveItemText>{children}</SelectPrimitiveItemText>
    </SelectPrimitiveItem>
  );
}

export type SelectSeparatorProps = ComponentPropsWithoutRef<typeof SelectPrimitiveSeparator> & {
  ref?: Ref<ComponentRef<typeof SelectPrimitiveSeparator>>;
};

export function SelectSeparator({ className, ref, ...properties }: SelectSeparatorProps) {
  return (
    <SelectPrimitiveSeparator
      className={cn('-mx-1 my-1 h-px bg-border', className)}
      ref={ref}
      {...properties}
    />
  );
}

export type SelectScrollUpButtonProps = ComponentPropsWithoutRef<
  typeof SelectPrimitiveScrollUpButton
> & {
  ref?: Ref<ComponentRef<typeof SelectPrimitiveScrollUpButton>>;
};

export function SelectScrollUpButton({ className, ref, ...properties }: SelectScrollUpButtonProps) {
  return (
    <SelectPrimitiveScrollUpButton
      className={cn('flex cursor-default items-center justify-center py-1', className)}
      ref={ref}
      {...properties}
    >
      <ChevronUp aria-hidden="true" className="size-4" />
    </SelectPrimitiveScrollUpButton>
  );
}

export type SelectScrollDownButtonProps = ComponentPropsWithoutRef<
  typeof SelectPrimitiveScrollDownButton
> & {
  ref?: Ref<ComponentRef<typeof SelectPrimitiveScrollDownButton>>;
};

export function SelectScrollDownButton({
  className,
  ref,
  ...properties
}: SelectScrollDownButtonProps) {
  return (
    <SelectPrimitiveScrollDownButton
      className={cn('flex cursor-default items-center justify-center py-1', className)}
      ref={ref}
      {...properties}
    >
      <ChevronDown aria-hidden="true" className="size-4" />
    </SelectPrimitiveScrollDownButton>
  );
}
