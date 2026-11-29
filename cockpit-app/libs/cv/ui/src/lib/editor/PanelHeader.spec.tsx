import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { PanelHeader } from './PanelHeader';

describe('PanelHeader', () => {
  it('renders the title as a heading with its addon and actions', () => {
    render(
      <PanelHeader
        title="Preview"
        titleAddon={<span>addon</span>}
        actions={<button>Export</button>}
      />,
    );
    expect(
      screen.getByRole('heading', { level: 2, name: 'Preview' }),
    ).toBeInTheDocument();
    expect(screen.getByText('addon')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
  });

  it('renders without actions', () => {
    render(<PanelHeader title="Preview" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
