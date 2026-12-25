import { tabPillColors } from './tabPillColors';

describe('tabPillColors', () => {
  it('returns light theme colors', () => {
    const c = tabPillColors(false);
    expect(c.activeBorder).toBe('#000000');
    expect(c.inactiveBg).toBe('#FBF8FF');
  });

  it('returns dark theme colors', () => {
    const c = tabPillColors(true);
    expect(c.activeIcon).toBe('#ABC8F4');
    expect(c.inactiveBg).toBe('#2D2F44');
  });
});
