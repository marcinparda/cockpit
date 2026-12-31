import { tidyNumber } from './tidyNumber';

describe('tidyNumber', () => {
  it('drops floating-point noise', () => {
    expect(tidyNumber(0.1 + 0.2)).toBe(0.3);
    expect(tidyNumber(1.1 * 3)).toBe(3.3);
    expect(tidyNumber(10 - 9.9)).toBe(0.1);
  });

  it('keeps digits a User could have typed', () => {
    expect(tidyNumber(0.125)).toBe(0.125);
    expect(tidyNumber(123456.789012)).toBe(123456.789012);
    expect(tidyNumber(1000000)).toBe(1000000);
    expect(tidyNumber(0)).toBe(0);
    expect(tidyNumber(-0.30000000000000004)).toBe(-0.3);
  });
});
