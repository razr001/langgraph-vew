'use client';

import { Braces, MessageSquareText } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@langgraph-view/ui';

import type { TraceSpan, TraceTurn } from './trace-span-model';
import { TraceDataView } from './trace-data-view';

export interface TraceSelection {
  readonly key: string;
  readonly name: string;
  readonly id: string;
  readonly input?: unknown;
  readonly output?: unknown;
  readonly attributes?: TraceTurn['attributes'];
  readonly kind: 'graph' | TraceSpan['kind'];
}

type TraceDetailSection = 'input' | 'output' | 'attributes';

export function TraceDetails({ selection }: { readonly selection: TraceSelection }) {
  const { t } = useTranslation();
  const [activeSection, setActiveSection] = useState<TraceDetailSection>(() =>
    selection.input === undefined && selection.output !== undefined ? 'output' : 'input',
  );
  const tabLabels: Readonly<Record<TraceDetailSection, string>> = {
    input: t('trace.input'),
    output: t('trace.output'),
    attributes: t('trace.attributes'),
  };

  return (
    <div className="min-w-0 overflow-y-auto">
      <header className="flex min-h-14 items-center gap-3 border-b px-5">
        <TraceKindIcon kind={selection.kind} />
        <h3 className="min-w-0 truncate text-base font-semibold">{selection.name}</h3>
        <span className="truncate rounded bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
          ID {selection.id}
        </span>
      </header>
      <Tabs
        className="flex flex-col"
        onValueChange={(value) => {
          setActiveSection(value as TraceDetailSection);
        }}
        value={activeSection}
      >
        <TabsList
          aria-label={t('trace.detailNavigation')}
          className="h-auto w-full justify-start gap-1 rounded-none border-b bg-transparent px-5 py-2"
        >
          <TabsTrigger
            className="data-[state=active]:bg-muted data-[state=active]:shadow-none"
            value="input"
          >
            {tabLabels.input}
          </TabsTrigger>
          <TabsTrigger
            className="data-[state=active]:bg-muted data-[state=active]:shadow-none"
            value="output"
          >
            {tabLabels.output}
          </TabsTrigger>
          <TabsTrigger
            className="data-[state=active]:bg-muted data-[state=active]:shadow-none"
            value="attributes"
          >
            {tabLabels.attributes}
          </TabsTrigger>
        </TabsList>
        <TabsContent className="p-5" value="input">
          <TraceDetailPanel section="input" selection={selection} title={tabLabels.input} />
        </TabsContent>
        <TabsContent className="p-5" value="output">
          <TraceDetailPanel section="output" selection={selection} title={tabLabels.output} />
        </TabsContent>
        <TabsContent className="p-5" value="attributes">
          <TraceDetailPanel
            section="attributes"
            selection={selection}
            title={tabLabels.attributes}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function TraceDetailPanel({
  section,
  selection,
  title,
}: {
  readonly section: TraceDetailSection;
  readonly selection: TraceSelection;
  readonly title: string;
}) {
  const values = {
    input: selection.input,
    output: selection.output,
    attributes: selection.attributes,
  };
  return (
    <DetailSection
      icon={
        section === 'attributes' ? (
          <Braces aria-hidden="true" className="size-4" />
        ) : (
          <MessageSquareText aria-hidden="true" className="size-4" />
        )
      }
      title={title}
    >
      <TraceDataView value={values[section]} />
    </DetailSection>
  );
}

function DetailSection({
  children,
  icon,
  title,
}: {
  readonly children: ReactNode;
  readonly icon: ReactNode;
  readonly title: string;
}) {
  return (
    <section>
      <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        {icon}
        {title}
      </h4>
      {children}
    </section>
  );
}

function TraceKindIcon({ kind }: { readonly kind: TraceSelection['kind'] }) {
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded bg-blue-600 text-xs font-semibold text-white">
      {kind === 'model' ? 'M' : kind === 'tool' ? 'T' : 'G'}
    </span>
  );
}
