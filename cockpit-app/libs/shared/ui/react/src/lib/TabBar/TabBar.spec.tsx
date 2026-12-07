import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom';
import { TabBar, TabPanel } from './TabBar';

const TABS = [
  { id: 'quick-add', label: 'Quick Add' },
  { id: 'browse', label: 'Browse Templates' },
  { id: 'recent', label: 'Recent' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function Tabs({ initial = 'quick-add' }: { initial?: TabId }) {
  const [value, setValue] = useState<TabId>(initial);
  return (
    <>
      <TabBar idBase="t" tabs={TABS} value={value} onChange={setValue} />
      <TabPanel idBase="t" value={value}>
        Panel {value}
      </TabPanel>
    </>
  );
}

describe('TabBar', () => {
  it('renders a tablist with one tab per item', () => {
    render(
      <TabBar idBase="t" tabs={TABS} value="quick-add" onChange={vi.fn()} />,
    );
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });

  it('marks the active tab as selected', () => {
    render(<TabBar idBase="t" tabs={TABS} value="browse" onChange={vi.fn()} />);
    expect(
      screen.getByRole('tab', { name: 'Browse Templates' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Quick Add' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
  });

  it('reports the clicked tab id', () => {
    const onChange = vi.fn();
    render(
      <TabBar idBase="t" tabs={TABS} value="quick-add" onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Browse Templates' }));
    expect(onChange).toHaveBeenCalledWith('browse');
  });

  it('keeps only the active tab in the Tab order', () => {
    render(<Tabs initial="browse" />);
    expect(
      screen.getByRole('tab', { name: 'Browse Templates' }),
    ).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Quick Add' })).toHaveAttribute(
      'tabindex',
      '-1',
    );
  });

  it('moves selection and focus with the arrow keys, wrapping at the ends', async () => {
    render(<Tabs />);
    screen.getByRole('tab', { name: 'Quick Add' }).focus();

    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Browse Templates' })).toHaveFocus();
    expect(
      screen.getByRole('tab', { name: 'Browse Templates' }),
    ).toHaveAttribute('aria-selected', 'true');

    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Recent' })).toHaveFocus();
  });

  it('jumps to the first and last tab with Home and End', async () => {
    render(<Tabs initial="browse" />);
    screen.getByRole('tab', { name: 'Browse Templates' }).focus();

    await userEvent.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Recent' })).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Quick Add' })).toHaveFocus();
  });

  it('links the active tab and its panel', () => {
    render(<Tabs initial="browse" />);
    const tab = screen.getByRole('tab', { name: 'Browse Templates' });
    const panel = screen.getByRole('tabpanel', { name: 'Browse Templates' });
    expect(tab).toHaveAttribute('aria-controls', panel.id);
    expect(panel).toHaveTextContent('Panel browse');
  });
});
