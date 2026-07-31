'use client';

import { useEffect, useRef } from 'react';
import type { KeyboardEvent, PointerEvent, RefObject } from 'react';

import {
  clampWorkspaceGraphHeight,
  clampWorkspaceSplit,
  getWorkspaceGraphHeightFromPointer,
  getWorkspaceSplitFromPointer,
} from './workspace-split';

export type WorkspaceSplitOrientation = 'vertical' | 'horizontal';

export function WorkspaceSplitHandle({
  containerRef,
  label,
  onChange,
  orientation = 'vertical',
  percentage,
}: {
  readonly containerRef: RefObject<HTMLDivElement | null>;
  readonly label: string;
  readonly onChange: (percentage: number) => void;
  readonly orientation?: WorkspaceSplitOrientation;
  readonly percentage: number;
}) {
  const draggingRef = useRef(false);
  const previousBodyStyles = useRef<{ cursor: string; userSelect: string } | undefined>(undefined);
  const isHorizontal = orientation === 'horizontal';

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

  const updateFromPointer = (clientCoordinate: number) => {
    const bounds = containerRef.current?.getBoundingClientRect();
    if (!bounds) return;
    onChange(
      isHorizontal
        ? getWorkspaceGraphHeightFromPointer(clientCoordinate, {
            top: bounds.top,
            height: bounds.height,
          })
        : getWorkspaceSplitFromPointer(clientCoordinate, {
            left: bounds.left,
            width: bounds.width,
          }),
    );
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    previousBodyStyles.current = {
      cursor: document.body.style.cursor,
      userSelect: document.body.style.userSelect,
    };
    document.body.style.cursor = isHorizontal ? 'row-resize' : 'col-resize';
    document.body.style.userSelect = 'none';
    event.currentTarget.setPointerCapture(event.pointerId);
    updateFromPointer(isHorizontal ? event.clientY : event.clientX);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const decreaseKey = isHorizontal ? 'ArrowUp' : 'ArrowLeft';
    const increaseKey = isHorizontal ? 'ArrowDown' : 'ArrowRight';
    if (event.key !== decreaseKey && event.key !== increaseKey) return;
    const bounds = containerRef.current?.getBoundingClientRect();
    const size = isHorizontal ? bounds?.height : bounds?.width;
    if (!size) return;
    event.preventDefault();
    const delta = event.key === decreaseKey ? -2 : 2;
    onChange(
      isHorizontal
        ? clampWorkspaceGraphHeight(percentage + delta, size)
        : clampWorkspaceSplit(percentage + delta, size),
    );
  };

  return (
    <div
      aria-label={label}
      aria-orientation={orientation}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(percentage)}
      className="workspace-split-handle"
      onKeyDown={handleKeyDown}
      onLostPointerCapture={stopDragging}
      onPointerCancel={stopDragging}
      onPointerDown={handlePointerDown}
      onPointerMove={(event) => {
        if (draggingRef.current) {
          updateFromPointer(isHorizontal ? event.clientY : event.clientX);
        }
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
