'use client';

import type { MessageKey } from '@/i18n';
import { Button, cn, Input } from '@/components/ui';
import { ArrowRight, Check, CircleAlert, LoaderCircle, Server } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  createConnectionRequestCoordinator,
  type ConnectedServer,
  type ConnectionErrorCode,
  type ConnectionRequest,
} from './connection-api';
import { ensureClientId } from './client-identity';
import {
  defaultConnectionAddress,
  readLastConnectedAddress,
  saveLastConnectedAddress,
} from './connection-address';

const errorMessages = {
  CONNECTION_INPUT_INVALID: 'connection.error.CONNECTION_INPUT_INVALID',
  CONNECTION_TARGET_REJECTED: 'connection.error.CONNECTION_TARGET_REJECTED',
  UPSTREAM_CONTRACT_INVALID: 'connection.error.UPSTREAM_CONTRACT_INVALID',
  UPSTREAM_UNREACHABLE: 'connection.error.UPSTREAM_UNREACHABLE',
} as const satisfies Record<ConnectionErrorCode, MessageKey>;

type ConnectionStatus = 'connected' | 'connecting' | 'error' | 'idle';

export interface ConnectionAddressBarProps {
  readonly onConnected: (connection: ConnectedServer) => void;
  readonly onConnecting: () => void;
  readonly request?: ConnectionRequest;
}

export function ConnectionAddressBar({
  onConnected,
  onConnecting,
  request,
}: ConnectionAddressBarProps) {
  const { t } = useTranslation();
  const [address, setAddress] = useState(defaultConnectionAddress);
  const [errorCode, setErrorCode] = useState<ConnectionErrorCode>();
  const [hasLimitedCapabilities, setHasLimitedCapabilities] = useState(false);
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const coordinator = useMemo(
    () =>
      createConnectionRequestCoordinator({
        ...(request ? { request } : {}),
        clientId: ensureClientId(),
      }),
    [request],
  );

  useEffect(() => {
    setAddress(readLastConnectedAddress());
  }, []);

  useEffect(
    () => () => {
      coordinator.dispose();
    },
    [coordinator],
  );

  async function submit() {
    setErrorCode(undefined);
    setHasLimitedCapabilities(false);
    setStatus('connecting');
    onConnecting();

    const outcome = await coordinator.connect(address);
    if (outcome.status === 'superseded') return;
    if (!outcome.result.ok) {
      setErrorCode(outcome.result.code);
      setStatus('error');
      return;
    }

    const connection = outcome.result.value;
    const canonicalAddress = saveLastConnectedAddress(connection.baseUrl);
    if (canonicalAddress) setAddress(canonicalAddress);
    setHasLimitedCapabilities(
      Object.values(connection.capabilities).some((capability) => !capability.supported),
    );
    setStatus('connected');
    onConnected(connection);
  }

  const announcedStatus =
    status === 'connecting'
      ? t('connection.connecting')
      : status === 'connected'
        ? t(hasLimitedCapabilities ? 'connection.connectedLimited' : 'connection.connected')
        : '';

  return (
    <div className="relative min-w-0 flex-1 md:max-w-2xl">
      <p className="sr-only" role="status">
        {announcedStatus}
      </p>
      <form
        aria-busy={status === 'connecting'}
        aria-label={t('connection.address.form')}
        className={cn(
          'flex h-9 min-w-0 items-center gap-2 rounded-md border bg-muted/35 px-2 shadow-sm transition-colors',
          'focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20',
          status === 'error' && 'border-red-500/60',
        )}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Server aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <label className="sr-only" htmlFor="langgraph-server-address">
          {t('connection.address.label')}
        </label>
        <Input
          autoCapitalize="none"
          autoComplete="url"
          className="min-w-20 flex-1 border-0 bg-transparent px-0 font-mono text-xs shadow-none outline-none placeholder:text-muted-foreground/70 focus-visible:ring-0"
          id="langgraph-server-address"
          inputMode="url"
          onChange={(event) => {
            setAddress(event.target.value);
            setErrorCode(undefined);
            setStatus('idle');
          }}
          placeholder={t('connection.address.placeholder')}
          spellCheck={false}
          type="text"
          value={address}
        />

        <div
          aria-hidden="true"
          className="hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground sm:flex"
        >
          {status === 'connecting' ? (
            <>
              <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
              <span>{t('connection.connecting')}</span>
            </>
          ) : null}
          {status === 'connected' ? (
            <>
              <Check aria-hidden="true" className="size-3.5 text-emerald-600" />
              <span>{t('connection.connected')}</span>
              {hasLimitedCapabilities ? (
                <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
                  <span aria-hidden="true">·</span>
                  <span>{t('connection.capabilities.limited')}</span>
                </span>
              ) : null}
            </>
          ) : null}
        </div>

        <Button
          aria-label={t('connection.address.connect')}
          className="size-7 shrink-0"
          disabled={status === 'connecting'}
          size="icon"
          type="submit"
          variant="ghost"
        >
          {status === 'connecting' ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin sm:hidden" />
          ) : (
            <ArrowRight aria-hidden="true" className="size-4" />
          )}
        </Button>
      </form>

      {status === 'error' && errorCode ? (
        <p
          className="absolute left-0 top-full z-20 mt-1 flex max-w-full items-center gap-1.5 rounded-md border border-red-500/30 bg-card px-2.5 py-1.5 text-xs text-red-700 shadow-md dark:text-red-400"
          role="alert"
        >
          <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
          {t(errorMessages[errorCode])}
        </p>
      ) : null}
    </div>
  );
}
