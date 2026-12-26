/** The `cubic-bezier` of CSS as an ease of GSAP, which has none of its own without a plugin */
export function bezier(x1: number, y1: number, x2: number, y2: number): (at: number) => number {
  const along = (a: number, b: number, t: number) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (at) => {
    if (at <= 0 || at >= 1) {
      return at <= 0 ? 0 : 1;
    }
    // The time always grows with `t`, so halving finds it
    let low = 0;
    let high = 1;
    for (let step = 0; step < 24; step++) {
      const middle = (low + high) / 2;
      if (along(x1, x2, middle) < at) {
        low = middle;
      } else {
        high = middle;
      }
    }
    return along(y1, y2, (low + high) / 2);
  };
}
