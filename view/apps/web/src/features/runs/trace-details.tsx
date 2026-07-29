import { Braces, MessageSquareText } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { TraceSpan, TraceTurn } from './trace-span-model.js';
import { TraceDataView } from './trace-data-view.js';

export interface TraceSelection {
  readonly key: string;
  readonly name: string;
  readonly id: string;
  readonly input?: unknown;
  readonly output?: unknown;
  readonly attributes?: TraceTurn['attributes'];
  readonly kind: 'graph' | TraceSpan['kind'];
}

type TraceDetailSection = 'feedback' | 'input' | 'output' | 'attributes';

const detailTabs: readonly TraceDetailSection[] = ['feedback', 'input', 'output', 'attributes'];

export function TraceDetails({ selection }: { readonly selection: TraceSelection }) {
  const { t } = useTranslation();
  const [activeSection, setActiveSection] = useState<TraceDetailSection>('feedback');
  const tabSetId = useId();
  const tabLabels: Readonly<Record<TraceDetailSection, string>> = {
    feedback: t('trace.feedback'),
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
      <div
        aria-label={t('trace.detailNavigation')}
        className="flex gap-1 border-b px-5 py-2 text-sm text-muted-foreground"
        role="tablist"
      >
        {detailTabs.map((section) => (
          <button
            aria-controls={`${tabSetId}-${section}-panel`}
            aria-selected={activeSection === section}
            className="rounded px-3 py-1.5 hover:bg-muted/65 hover:text-foreground aria-selected:bg-muted aria-selected:text-foreground"
            id={`${tabSetId}-${section}-tab`}
            key={section}
            onClick={() => {
              setActiveSection(section);
            }}
            role="tab"
            type="button"
          >
            {tabLabels[section]}
          </button>
        ))}
      </div>
      <div
        aria-labelledby={`${tabSetId}-${activeSection}-tab`}
        className="p-5"
        id={`${tabSetId}-${activeSection}-panel`}
        role="tabpanel"
      >
        <TraceDetailPanel
          section={activeSection}
          selection={selection}
          title={tabLabels[activeSection]}
        />
      </div>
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
  const { t } = useTranslation();
  if (section === 'feedback') {
    return (
      <DetailSection
        icon={<MessageSquareText aria-hidden="true" className="size-4" />}
        title={title}
      >
        <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          {t('trace.feedbackUnavailable')}
        </p>
      </DetailSection>
    );
  }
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
