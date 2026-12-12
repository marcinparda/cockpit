import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { LazyCVPreview } from './LazyCVPreview';

vi.mock('./CVPreview', () => ({
  CVPreview: () => <div data-testid="preview" />,
}));

describe('LazyCVPreview', () => {
  it('shows a loading fallback, then the preview once its chunk has loaded', async () => {
    render(<LazyCVPreview cvData={{} as never} presetId="default" />);

    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(await screen.findByTestId('preview')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
  });
});
