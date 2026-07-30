'use client';

import { useEffect, useRef } from 'react';
import type { KeyboardEvent, PointerEvent, RefObject } from 'react';

import { clampWorkspaceSplit, getWorkspaceSplitFromPointer } from './workspace-split';

export function WorkspaceSplitHandle({
  containerRef,
  label,
  onChange,
  percentage,
}: {
  readonly containerRef: RefObject<HTMLDivElement | null>;
  readonly label: string;
  readonly onChange: (percentage: number) => void;
  readonly percentage: number;
}) {
  const draggingRef = useRef(false);
  const previousBodyStyles = useRef<{ cursor: string; userSelect: string } | undefined>(undefined);

  const stopDragging = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const previous = previousBodyStyles.current;
    if (previous) {
      document.body.style.cursor = previous.cursor;
      document.body.style.userSelect = previous.userSelect;
    }
  };

  useEffect(() => stopDragging, []);

  const updateFromPointer = (clientX: number) => {
    const bounds = containerRef.current?.getBoundingClientRect();
    if (!bounds) return;
    onChange(getWorkspaceSplitFromPointer(clientX, bounds));
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    previousBodyStyles.current = {
      cursor: document.body.style.cursor,
      userSelect: document.body.style.userSelect,
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    event.currentTarget.setPointerCapture(event.pointerId);
    updateFromPointer(event.clientX);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const width = containerRef.current?.getBoundingClientRect().width;
    if (!width) return;
    event.preventDefault();
    const delta = event.key === 'ArrowLeft' ? -2 : 2;
    onChange(clampWorkspaceSplit(percentage + delta, width));
  };

  return (
    <div
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(percentage)}
      className="workspace-split-handle"
      onKeyDown={handleKeyDown}
      onLostPointerCapture={stopDragging}
      onPointerCancel={stopDragging}
      onPointerDown={handlePointerDown}
      onPointerMove={(event) => {
        if (draggingRef.current) updateFromPointer(event.clientX);
      }}
      onPointerUp={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
        stopDragging();
      }}
      role="separator"
      tabIndex={0}
    >
      <span aria-hidden="true" />
    </div>
  );
}
