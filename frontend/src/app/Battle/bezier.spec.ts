import { bezier } from './bezier';

describe('bezier', () => {
  it('goes from start to end as the curve of CSS does', () => {
    const slide = bezier(0.42, 0, 1, 1);

    expect([-1, 0, 1, 2].map(slide)).toEqual([0, 0, 1, 1]);
    // The value of `ease-in` halfway, as the browsers give it
    expect(slide(0.5)).toBeCloseTo(0.315, 3);
    expect(bezier(0, 0, 1, 1)(0.3)).toBeCloseTo(0.3, 5);
  });

  it('may go past the end before coming back', () => {
    expect(bezier(0.2, 1.4, 0.4, 1)(0.5)).toBeGreaterThan(1);
  });
});
