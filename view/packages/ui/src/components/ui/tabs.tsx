'use client';

import {
  Content as TabsPrimitiveContent,
  List as TabsPrimitiveList,
  Root as TabsPrimitiveRoot,
  Trigger as TabsPrimitiveTrigger,
} from '@radix-ui/react-tabs';
import type { ComponentPropsWithoutRef, ComponentRef, Ref } from 'react';

import { cn } from '../../lib/cn.js';

export type TabsProps = ComponentPropsWithoutRef<typeof TabsPrimitiveRoot> & {
  ref?: Ref<ComponentRef<typeof TabsPrimitiveRoot>>;
};

export function Tabs({ className, ...properties }: TabsProps) {
  return <TabsPrimitiveRoot className={cn(className)} {...properties} />;
}

export type TabsListProps = ComponentPropsWithoutRef<typeof TabsPrimitiveList> & {
  ref?: Ref<ComponentRef<typeof TabsPrimitiveList>>;
};

export function TabsList({ className, ...properties }: TabsListProps) {
  return (
    <TabsPrimitiveList
      className={cn(
        'inline-flex h-9 items-center justify-center gap-1 rounded-md border bg-muted/45 p-0.5 text-muted-foreground',
        className,
      )}
      {...properties}
    />
  );
}

export type TabsTriggerProps = ComponentPropsWithoutRef<typeof TabsPrimitiveTrigger> & {
  ref?: Ref<ComponentRef<typeof TabsPrimitiveTrigger>>;
};

export function TabsTrigger({ className, ...properties }: TabsTriggerProps) {
  return (
    <TabsPrimitiveTrigger
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap rounded-sm px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm',
        className,
      )}
      {...properties}
    />
  );
}

export type TabsContentProps = ComponentPropsWithoutRef<typeof TabsPrimitiveContent> & {
  ref?: Ref<ComponentRef<typeof TabsPrimitiveContent>>;
};

export function TabsContent({ className, ...properties }: TabsContentProps) {
  return <TabsPrimitiveContent className={cn('flex-1 outline-none', className)} {...properties} />;
}
