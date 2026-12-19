import { contrastRatio, luminance } from '../contrast';
import { contrastFloor, controlPairs, density, palette, textPairs } from '../tokens';

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
  });

  it('rejects malformed colours', () => {
    expect(() => luminance('red')).toThrow();
  });
});

describe('Aangan palette', () => {
  it.each(textPairs)('$fg on $bg meets the $mode $size floor', ({ fg, bg, size, mode }) => {
    expect(contrastRatio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(contrastFloor[mode][size]);
  });

  it.each(controlPairs)('$fg on $bg ($what) meets 3:1', ({ fg, bg }) => {
    expect(contrastRatio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(3);
  });

  it('keeps the background off pure white to cut glare', () => {
    expect(palette.paper).not.toBe('#FFFFFF');
  });
});

describe('density', () => {
  it('gives parent mode larger text and touch targets than family mode', () => {
    expect(density.parent.body).toBeGreaterThanOrEqual(22);
    expect(density.parent.touch).toBeGreaterThanOrEqual(64);
    expect(density.family.touch).toBeGreaterThanOrEqual(48);
    expect(density.parent.body).toBeGreaterThan(density.family.body);
  });
});
