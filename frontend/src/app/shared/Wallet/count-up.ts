/** How long the wallet takes to count from one amount to the next */
export const COUNT_MS = 600;

/**
 * Counts from [from] to [to], up or down, calling [step] with each whole number on the way and
 * slowing down at the end. Returns a function that stops it where it is.
 */
export function countUp(from: number, to: number, step: (value: number) => void): () => void {
  const frame =
    typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame
      : (callback: FrameRequestCallback) => setTimeout(() => callback(Date.now()), 16) as never;
  const cancel =
    typeof cancelAnimationFrame === 'function'
      ? cancelAnimationFrame
      : (id: number) => clearTimeout(id);
  const start = Date.now();
  let request = 0;
  const tick = () => {
    const progress = Math.min(1, (Date.now() - start) / COUNT_MS);
    const eased = 1 - (1 - progress) ** 3;
    step(Math.round(from + (to - from) * eased));
    if (progress < 1) {
      request = frame(tick);
    }
  };
  request = frame(tick);
  return () => cancel(request);
}
