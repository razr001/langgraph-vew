export const WORKSPACE_SPLIT_HANDLE_WIDTH = 8;
export const WORKSPACE_SPLIT_MIN_PANE_WIDTH = 352;

export type WorkspaceSplitMode = 'standard' | 'trace';
export type WorkspaceSplitPreferences = Partial<Record<WorkspaceSplitMode, number>>;

export const DEFAULT_WORKSPACE_SPLITS: Readonly<Record<WorkspaceSplitMode, number>> = {
  standard: 60,
  trace: 34,
};

export function clampWorkspaceSplit(percentage: number, containerWidth: number): number {
  const availableWidth = containerWidth - WORKSPACE_SPLIT_HANDLE_WIDTH;
  if (availableWidth < WORKSPACE_SPLIT_MIN_PANE_WIDTH * 2) return 50;

  const minimumPercentage = (WORKSPACE_SPLIT_MIN_PANE_WIDTH / availableWidth) * 100;
  return Math.min(100 - minimumPercentage, Math.max(minimumPercentage, percentage));
}

export function getWorkspaceSplitFromPointer(
  clientX: number,
  container: { readonly left: number; readonly width: number },
): number {
  const percentage = ((clientX - container.left) / container.width) * 100;
  return clampWorkspaceSplit(percentage, container.width);
}

export function parseWorkspaceSplitPreferences(value: string | null): WorkspaceSplitPreferences {
  if (!value) return {};

  try {
    const candidate = JSON.parse(value) as Record<string, unknown>;
    return (['standard', 'trace'] as const).reduce<WorkspaceSplitPreferences>(
      (preferences, mode) => {
        const percentage = candidate[mode];
        if (typeof percentage === 'number' && percentage > 0 && percentage < 100) {
          preferences[mode] = percentage;
        }
        return preferences;
      },
      {},
    );
  } catch {
    return {};
  }
}
