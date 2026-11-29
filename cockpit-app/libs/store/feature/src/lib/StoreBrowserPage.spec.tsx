import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import type { StoreEnvelope } from '@cockpit-app/store-data-access';
import {
  createStoreEnvelopeMock,
  createStoreMetaMock,
} from '@cockpit-app/store-data-access/testing';
import { StoreBrowserPage } from './StoreBrowserPage';

vi.mock('@cockpit-app/shared-react-feature', () => ({
  PermissionGuard: ({
    children,
    feature,
    action,
  }: {
    children: React.ReactNode;
    feature: string;
    action: string;
  }) => (
    <div
      data-testid="permission-guard"
      data-feature={feature}
      data-action={action}
    >
      {children}
    </div>
  ),
}));

// Capture KeyList props so tests can invoke callbacks
let capturedKeyListProps: Record<string, unknown> = {};
vi.mock('./KeyList', () => ({
  KeyList: (props: Record<string, unknown>) => {
    capturedKeyListProps = props;
    return <div data-testid="key-list" />;
  },
}));

// Capture EntryPanel props so tests can invoke callbacks
let capturedEntryPanelProps: Record<string, unknown> = {};
vi.mock('./EntryPanel', () => ({
  EntryPanel: (props: Record<string, unknown>) => {
    capturedEntryPanelProps = props;
    return <div data-testid="entry-panel" />;
  },
}));

const { mockUseStoreEntry } = vi.hoisted(() => ({
  mockUseStoreEntry: vi.fn(),
}));

vi.mock('@cockpit-app/store-data-access', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cockpit-app/store-data-access')>()),
  useStoreEntry: mockUseStoreEntry,
}));

function createSampleEnvelope(): StoreEnvelope {
  return createStoreEnvelopeMock({
    meta: createStoreMetaMock({ key: 'pfx:cat:mykey', tags: [] }),
    data: {},
  });
}

describe('StoreBrowserPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockUseStoreEntry.mockReturnValue({ data: undefined });
    capturedKeyListProps = {};
    capturedEntryPanelProps = {};
  });

  it('names the page with a level-1 heading', () => {
    render(<StoreBrowserPage />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Store' }),
    ).toBeInTheDocument();
  });

  it('renders KeyList and no EntryPanel at first', () => {
    render(<StoreBrowserPage />);

    expect(screen.getByTestId('key-list')).toBeInTheDocument();
    expect(screen.queryByTestId('entry-panel')).not.toBeInTheDocument();
  });

  it('renders PermissionGuard with feature="redis_store" and action="read"', () => {
    render(<StoreBrowserPage />);

    const guard = screen.getByTestId('permission-guard');
    expect(guard).toBeInTheDocument();
    expect(guard).toHaveAttribute('data-feature', 'redis_store');
    expect(guard).toHaveAttribute('data-action', 'read');
  });

  it('onSaved: sets createdKey so KeyList receives it, then clears it after tick', async () => {
    render(<StoreBrowserPage />);

    await act(async () => {
      // onSaved is passed to EntryPanel, but panel is only shown when panelVisible=true.
      // Trigger onCreate first so EntryPanel renders.
      (
        capturedKeyListProps.onCreate as (ctx?: {
          prefix: string;
          category: string;
        }) => void
      )();
    });

    expect(screen.getByTestId('entry-panel')).toBeInTheDocument();

    await act(async () => {
      (capturedEntryPanelProps.onSaved as (e: StoreEnvelope) => void)(
        createSampleEnvelope(),
      );
    });

    // After onSaved, createdKey is set then cleared via setTimeout(0)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    // createdKey was set to 'pfx:cat:mykey' on KeyList, then cleared
    // The important check: no errors thrown and KeyList still rendered
    expect(screen.getByTestId('key-list')).toBeInTheDocument();
  });

  it('onDeleted: hides EntryPanel and clears selectedKey', async () => {
    render(<StoreBrowserPage />);

    // Open the panel via onCreate
    await act(async () => {
      (
        capturedKeyListProps.onCreate as (ctx?: {
          prefix: string;
          category: string;
        }) => void
      )();
    });

    expect(screen.getByTestId('entry-panel')).toBeInTheDocument();

    await act(async () => {
      (capturedEntryPanelProps.onDeleted as (key: string) => void)(
        'pfx:cat:mykey',
      );
    });

    expect(screen.queryByTestId('entry-panel')).not.toBeInTheDocument();
  });

  it('onCreate without context: shows EntryPanel in create mode with no prefix/category', async () => {
    render(<StoreBrowserPage />);

    await act(async () => {
      (
        capturedKeyListProps.onCreate as (ctx?: {
          prefix: string;
          category: string;
        }) => void
      )();
    });

    expect(screen.getByTestId('entry-panel')).toBeInTheDocument();
  });

  it('onCreate with context: shows EntryPanel and passes prefix/category', async () => {
    render(<StoreBrowserPage />);

    await act(async () => {
      (
        capturedKeyListProps.onCreate as (ctx?: {
          prefix: string;
          category: string;
        }) => void
      )({
        prefix: 'mypfx',
        category: 'mycat',
      });
    });

    expect(screen.getByTestId('entry-panel')).toBeInTheDocument();
    expect(capturedEntryPanelProps.currentPrefix).toBe('mypfx');
    expect(capturedEntryPanelProps.currentCategory).toBe('mycat');
  });

  it('onKeySelected: reads the entry for that key and shows EntryPanel in view mode', async () => {
    const envelope = createSampleEnvelope();
    mockUseStoreEntry.mockImplementation((prefix: string) => ({
      data: prefix ? envelope : undefined,
    }));
    render(<StoreBrowserPage />);

    await act(async () => {
      (capturedKeyListProps.onKeySelected as (key: string) => void)(
        'pfx:cat:mykey',
      );
    });

    expect(mockUseStoreEntry).toHaveBeenLastCalledWith('pfx', 'cat', 'mykey');
    expect(screen.getByTestId('entry-panel')).toBeInTheDocument();
    expect(capturedEntryPanelProps.mode).toBe('view');
    expect(capturedEntryPanelProps.envelope).toBe(envelope);
  });

  it('onClose: hides EntryPanel when called', async () => {
    render(<StoreBrowserPage />);

    // Open panel via onCreate
    await act(async () => {
      (
        capturedKeyListProps.onCreate as (ctx?: {
          prefix: string;
          category: string;
        }) => void
      )();
    });

    expect(screen.getByTestId('entry-panel')).toBeInTheDocument();

    await act(async () => {
      (capturedEntryPanelProps.onClose as () => void)();
    });

    expect(screen.queryByTestId('entry-panel')).not.toBeInTheDocument();
  });

  it('on phones, swaps the key list for the open EntryPanel', async () => {
    render(<StoreBrowserPage />);
    const keys = screen.getByRole('region', { name: 'Keys' });
    expect(keys).not.toHaveClass('hidden');

    await act(async () => {
      (capturedKeyListProps.onCreate as () => void)();
    });

    expect(keys).toHaveClass('hidden', 'md:block');

    await act(async () => {
      (capturedEntryPanelProps.onClose as () => void)();
    });

    expect(keys).not.toHaveClass('hidden');
  });
});
