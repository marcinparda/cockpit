import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfettiAnimation } from './ConfettiAnimation';

describe('ConfettiAnimation', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('falls over the screen, lets taps through, then calls onDone and goes', () => {
    const onDone = vi.fn();
    const { container } = render(<ConfettiAnimation onDone={onDone} />);
    const layer = container.firstElementChild as HTMLElement;
    expect(layer).toHaveClass('pointer-events-none');
    expect(layer.querySelectorAll('div')).toHaveLength(40);

    act(() => void vi.advanceTimersByTime(2000));

    expect(onDone).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows nothing with reduced motion but still calls onDone', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const onDone = vi.fn();
    const { container } = render(<ConfettiAnimation onDone={onDone} />);
    expect(container).toBeEmptyDOMElement();

    act(() => void vi.advanceTimersByTime(2000));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
