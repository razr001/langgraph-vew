'use client';

import {
  CheckboxItem as DropdownMenuPrimitiveCheckboxItem,
  Content as DropdownMenuPrimitiveContent,
  Group as DropdownMenuPrimitiveGroup,
  Item as DropdownMenuPrimitiveItem,
  ItemIndicator as DropdownMenuPrimitiveItemIndicator,
  Label as DropdownMenuPrimitiveLabel,
  Portal as DropdownMenuPrimitivePortal,
  RadioGroup as DropdownMenuPrimitiveRadioGroup,
  RadioItem as DropdownMenuPrimitiveRadioItem,
  Root as DropdownMenuPrimitiveRoot,
  Separator as DropdownMenuPrimitiveSeparator,
  Sub as DropdownMenuPrimitiveSub,
  SubContent as DropdownMenuPrimitiveSubContent,
  SubTrigger as DropdownMenuPrimitiveSubTrigger,
  Trigger as DropdownMenuPrimitiveTrigger,
} from '@radix-ui/react-dropdown-menu';
import { Check, ChevronRight, Circle } from 'lucide-react';
import type { ComponentProps, ComponentPropsWithoutRef, ComponentRef, Ref } from 'react';

import { cn } from '../../lib/cn.js';

export type DropdownMenuProps = ComponentProps<typeof DropdownMenuPrimitiveRoot>;

export function DropdownMenu({ ...properties }: DropdownMenuProps) {
  return <DropdownMenuPrimitiveRoot {...properties} />;
}

export type DropdownMenuTriggerProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitiveTrigger
> & {
  ref?: Ref<ComponentRef<typeof DropdownMenuPrimitiveTrigger>>;
};

export function DropdownMenuTrigger({ ref, ...properties }: DropdownMenuTriggerProps) {
  return <DropdownMenuPrimitiveTrigger ref={ref} {...properties} />;
}

export type DropdownMenuPortalProps = ComponentPropsWithoutRef<typeof DropdownMenuPrimitivePortal>;

export function DropdownMenuPortal({ ...properties }: DropdownMenuPortalProps) {
  return <DropdownMenuPrimitivePortal {...properties} />;
}

export type DropdownMenuContentProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitiveContent
> & {
  ref?: Ref<ComponentRef<typeof DropdownMenuPrimitiveContent>>;
};

export function DropdownMenuContent({
  className,
  sideOffset = 4,
  ref,
  ...properties
}: DropdownMenuContentProps) {
  return (
    <DropdownMenuPrimitivePortal>
      <DropdownMenuPrimitiveContent
        className={cn(
          'z-50 min-w-[8rem] overflow-hidden rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md',
          className,
        )}
        ref={ref}
        sideOffset={sideOffset}
        {...properties}
      />
    </DropdownMenuPrimitivePortal>
  );
}

export type DropdownMenuGroupProps = ComponentPropsWithoutRef<typeof DropdownMenuPrimitiveGroup> & {
  ref?: Ref<ComponentRef<typeof DropdownMenuPrimitiveGroup>>;
};

export function DropdownMenuGroup({ ref, ...properties }: DropdownMenuGroupProps) {
  return <DropdownMenuPrimitiveGroup ref={ref} {...properties} />;
}

export type DropdownMenuLabelProps = ComponentPropsWithoutRef<typeof DropdownMenuPrimitiveLabel> & {
  ref?: Ref<ComponentRef<typeof DropdownMenuPrimitiveLabel>>;
};

export function DropdownMenuLabel({ className, ref, ...properties }: DropdownMenuLabelProps) {
  return (
    <DropdownMenuPrimitiveLabel
      className={cn('px-2 py-1.5 text-sm font-semibold text-foreground', className)}
      ref={ref}
      {...properties}
    />
  );
}

export type DropdownMenuItemProps = ComponentPropsWithoutRef<typeof DropdownMenuPrimitiveItem> & {
  ref?: Ref<ComponentRef<typeof DropdownMenuPrimitiveItem>>;
};

export function DropdownMenuItem({ className, ref, ...properties }: DropdownMenuItemProps) {
  return (
    <DropdownMenuPrimitiveItem
      className={cn(
        'relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
        className,
      )}
      ref={ref}
      {...properties}
    />
  );
}

export type DropdownMenuCheckboxItemProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitiveCheckboxItem
> & {
  ref?: Ref<ComponentRef<typeof DropdownMenuPrimitiveCheckboxItem>>;
};

export function DropdownMenuCheckboxItem({
  className,
  children,
  ref,
  ...properties
}: DropdownMenuCheckboxItemProps) {
  return (
    <DropdownMenuPrimitiveCheckboxItem
      className={cn(
        'relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className,
      )}
      ref={ref}
      {...properties}
    >
      <span className="absolute left-2 flex size-3.5 items-center justify-center">
        <DropdownMenuPrimitiveItemIndicator>
          <Check aria-hidden="true" className="size-4" />
        </DropdownMenuPrimitiveItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitiveCheckboxItem>
  );
}

export type DropdownMenuRadioGroupProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitiveRadioGroup
> & {
  ref?: Ref<ComponentRef<typeof DropdownMenuPrimitiveRadioGroup>>;
};

export function DropdownMenuRadioGroup({ ref, ...properties }: DropdownMenuRadioGroupProps) {
  return <DropdownMenuPrimitiveRadioGroup ref={ref} {...properties} />;
}

export type DropdownMenuRadioItemProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitiveRadioItem
> & {
  ref?: Ref<ComponentRef<typeof DropdownMenuPrimitiveRadioItem>>;
};

export function DropdownMenuRadioItem({
  className,
  children,
  ref,
  ...properties
}: DropdownMenuRadioItemProps) {
  return (
    <DropdownMenuPrimitiveRadioItem
      className={cn(
        'relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className,
      )}
      ref={ref}
      {...properties}
    >
      <span className="absolute left-2 flex size-3.5 items-center justify-center">
        <DropdownMenuPrimitiveItemIndicator>
          <Circle aria-hidden="true" className="size-2 fill-current" />
        </DropdownMenuPrimitiveItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitiveRadioItem>
  );
}

export type DropdownMenuSeparatorProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitiveSeparator
> & {
  ref?: Ref<ComponentRef<typeof DropdownMenuPrimitiveSeparator>>;
};

export function DropdownMenuSeparator({
  className,
  ref,
  ...properties
}: DropdownMenuSeparatorProps) {
  return (
    <DropdownMenuPrimitiveSeparator
      className={cn('-mx-1 my-1 h-px bg-border', className)}
      ref={ref}
      {...properties}
    />
  );
}

export type DropdownMenuShortcutProps = ComponentPropsWithoutRef<'span'> & {
  ref?: Ref<HTMLSpanElement>;
};

export function DropdownMenuShortcut({ className, ref, ...properties }: DropdownMenuShortcutProps) {
  return (
    <span
      className={cn('ml-auto text-xs tracking-widest text-muted-foreground', className)}
      ref={ref}
      {...properties}
    />
  );
}

export type DropdownMenuSubProps = ComponentProps<typeof DropdownMenuPrimitiveSub>;

export function DropdownMenuSub({ ...properties }: DropdownMenuSubProps) {
  return <DropdownMenuPrimitiveSub {...properties} />;
}

export type DropdownMenuSubTriggerProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitiveSubTrigger
> & {
  ref?: Ref<ComponentRef<typeof DropdownMenuPrimitiveSubTrigger>>;
};

export function DropdownMenuSubTrigger({
  className,
  children,
  ref,
  ...properties
}: DropdownMenuSubTriggerProps) {
  return (
    <DropdownMenuPrimitiveSubTrigger
      className={cn(
        'flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-accent data-[state=open]:bg-accent [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
        className,
      )}
      ref={ref}
      {...properties}
    >
      {children}
      <ChevronRight aria-hidden="true" className="ml-auto size-4" />
    </DropdownMenuPrimitiveSubTrigger>
  );
}

export type DropdownMenuSubContentProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitiveSubContent
> & {
  ref?: Ref<ComponentRef<typeof DropdownMenuPrimitiveSubContent>>;
};

export function DropdownMenuSubContent({
  className,
  ref,
  ...properties
}: DropdownMenuSubContentProps) {
  return (
    <DropdownMenuPrimitiveSubContent
      className={cn(
        'z-50 min-w-[8rem] overflow-hidden rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md',
        className,
      )}
      ref={ref}
      {...properties}
    />
  );
}
