import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { LazyMonacoEditor } from './LazyMonacoEditor';

vi.mock('./MonacoEditor', () => ({
  MonacoEditor: () => <div data-testid="monaco" />,
}));

describe('LazyMonacoEditor', () => {
  it('shows a loading fallback, then the editor once its chunk has loaded', async () => {
    render(<LazyMonacoEditor value="{}" readOnly />);

    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(await screen.findByTestId('monaco')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
  });
});
