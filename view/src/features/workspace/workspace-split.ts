export const WORKSPACE_SPLIT_HANDLE_WIDTH = 8;
export const WORKSPACE_SPLIT_HANDLE_HEIGHT = 8;
export const WORKSPACE_SPLIT_MIN_PANE_WIDTH = 352;
export const WORKSPACE_SPLIT_MIN_PANE_HEIGHT = 192;

export type WorkspaceSplitMode = 'standard' | 'trace';

export interface WorkspaceSplitPreferences {
  standard?: number;
  trace?: number;
  graphHeight?: number;
}

export const DEFAULT_WORKSPACE_SPLITS: Readonly<Record<WorkspaceSplitMode, number>> = {
  standard: 60,
  trace: 34,
};

export const DEFAULT_WORKSPACE_GRAPH_HEIGHT = 55;

function clampSplit(
  percentage: number,
  containerSize: number,
  minPaneSize: number,
  handleSize: number,
): number {
  const availableSize = containerSize - handleSize;
  if (availableSize < minPaneSize * 2) return 50;

  const minimumPercentage = (minPaneSize / availableSize) * 100;
  return Math.min(100 - minimumPercentage, Math.max(minimumPercentage, percentage));
}

export function clampWorkspaceSplit(percentage: number, containerWidth: number): number {
  return clampSplit(
    percentage,
    containerWidth,
    WORKSPACE_SPLIT_MIN_PANE_WIDTH,
    WORKSPACE_SPLIT_HANDLE_WIDTH,
  );
}

export function clampWorkspaceGraphHeight(percentage: number, containerHeight: number): number {
  return clampSplit(
    percentage,
    containerHeight,
    WORKSPACE_SPLIT_MIN_PANE_HEIGHT,
    WORKSPACE_SPLIT_HANDLE_HEIGHT,
  );
}

function fromPointer(
  coordinate: number,
  offset: number,
  size: number,
  minPaneSize: number,
  handleSize: number,
): number {
  const percentage = ((coordinate - offset) / size) * 100;
  return clampSplit(percentage, size, minPaneSize, handleSize);
}

export function getWorkspaceSplitFromPointer(
  clientX: number,
  container: { readonly left: number; readonly width: number },
): number {
  return fromPointer(
    clientX,
    container.left,
    container.width,
    WORKSPACE_SPLIT_MIN_PANE_WIDTH,
    WORKSPACE_SPLIT_HANDLE_WIDTH,
  );
}

export function getWorkspaceGraphHeightFromPointer(
  clientY: number,
  container: { readonly top: number; readonly height: number },
): number {
  return fromPointer(
    clientY,
    container.top,
    container.height,
    WORKSPACE_SPLIT_MIN_PANE_HEIGHT,
    WORKSPACE_SPLIT_HANDLE_HEIGHT,
  );
}

export function parseWorkspaceSplitPreferences(value: string | null): WorkspaceSplitPreferences {
  if (!value) return {};

  try {
    const candidate = JSON.parse(value) as Record<string, unknown>;
    const preferences: WorkspaceSplitPreferences = {};
    for (const mode of ['standard', 'trace'] as const) {
      const percentage = candidate[mode];
      if (typeof percentage === 'number' && percentage > 0 && percentage < 100) {
        preferences[mode] = percentage;
      }
    }
    const graphHeight = candidate.graphHeight;
    if (typeof graphHeight === 'number' && graphHeight > 0 && graphHeight < 100) {
      preferences.graphHeight = graphHeight;
    }
    return preferences;
  } catch {
    return {};
  }
}
