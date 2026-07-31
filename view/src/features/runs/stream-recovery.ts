export interface RetryStreamOptions {
  readonly initialCursor: string;
  readonly maxAttempts: number;
  readonly connect: (cursor: string) => Promise<string>;
  readonly wait?: (milliseconds: number) => Promise<void>;
}

export type RetryStreamResult =
  | { readonly ok: true; readonly cursor: string; readonly attempts: number }
  | { readonly ok: false; readonly cursor: string; readonly attempts: number };

function defaultWait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

export async function retryStream(options: RetryStreamOptions): Promise<RetryStreamResult> {
  const wait = options.wait ?? defaultWait;
  for (let attempt = 1; attempt <= options.maxAttempts; attempt += 1) {
    try {
      const cursor = await options.connect(options.initialCursor);
      return { ok: true, cursor, attempts: attempt };
    } catch {
      if (attempt < options.maxAttempts) {
        await wait(250 * 2 ** (attempt - 1));
      }
    }
  }
  return {
    ok: false,
    cursor: options.initialCursor,
    attempts: options.maxAttempts,
  };
}
