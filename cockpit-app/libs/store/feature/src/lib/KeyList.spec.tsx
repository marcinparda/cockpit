import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { KeyList } from './KeyList';

const { mockUseStorePrefixes, mockFetchCategories, mockFetchKeys } = vi.hoisted(
  () => ({
    mockUseStorePrefixes: vi.fn(),
    mockFetchCategories: vi.fn(),
    mockFetchKeys: vi.fn(),
  }),
);

vi.mock('@cockpit-app/store-data-access', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cockpit-app/store-data-access')>()),
  useStorePrefixes: mockUseStorePrefixes,
  useStoreTreeFetchers: () => ({
    fetchCategories: mockFetchCategories,
    fetchKeys: mockFetchKeys,
  }),
}));

function mockPrefixes(prefixes: string[] | undefined) {
  mockUseStorePrefixes.mockReturnValue({
    data: prefixes,
    isPending: prefixes === undefined,
  });
}

function defaultProps() {
  return {
    selectedKey: null,
    deletedKey: null,
    createdKey: null,
    onKeySelected: vi.fn(),
    onCreate: vi.fn(),
  };
}

describe('KeyList', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('renders the prefix list from useStorePrefixes', async () => {
    mockPrefixes(['alpha', 'beta']);

    render(<KeyList {...defaultProps()} />);

    await waitFor(() => {
      expect(screen.getByText('alpha')).toBeInTheDocument();
      expect(screen.getByText('beta')).toBeInTheDocument();
    });
  });

  it('shows Skeleton while prefixes are loading', async () => {
    mockPrefixes(undefined);

    render(<KeyList {...defaultProps()} />);

    await waitFor(() => {
      expect(
        document.querySelector('[data-slot="skeleton"]'),
      ).toBeInTheDocument();
    });
  });

  it('expands a prefix and shows categories after clicking its row', async () => {
    mockPrefixes(['myprefix']);
    mockFetchCategories.mockResolvedValue(['catA', 'catB']);

    render(<KeyList {...defaultProps()} />);

    await waitFor(() => {
      expect(screen.getByText('myprefix')).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByText('myprefix'));
    });

    await waitFor(() => {
      expect(screen.getByText('catA')).toBeInTheDocument();
      expect(screen.getByText('catB')).toBeInTheDocument();
    });

    expect(mockFetchCategories).toHaveBeenCalledWith('myprefix');
  });

  it('expands a category and shows keys after clicking its row', async () => {
    mockPrefixes(['myprefix']);
    mockFetchCategories.mockResolvedValue(['catA']);
    mockFetchKeys.mockResolvedValue([
      'myprefix:catA:key1',
      'myprefix:catA:key2',
    ]);

    render(<KeyList {...defaultProps()} />);

    await waitFor(() => {
      expect(screen.getByText('myprefix')).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByText('myprefix'));
    });

    await waitFor(() => {
      expect(screen.getByText('catA')).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByText('catA'));
    });

    await waitFor(() => {
      expect(screen.getByText('key1')).toBeInTheDocument();
      expect(screen.getByText('key2')).toBeInTheDocument();
    });

    expect(mockFetchKeys).toHaveBeenCalledWith('myprefix', 'catA');
  });

  it('calls onKeySelected with the key string when a key row is clicked', async () => {
    const onKeySelected = vi.fn();
    mockPrefixes(['myprefix']);
    mockFetchCategories.mockResolvedValue(['catA']);
    mockFetchKeys.mockResolvedValue(['myprefix:catA:key1']);

    render(<KeyList {...defaultProps()} onKeySelected={onKeySelected} />);

    await waitFor(() =>
      expect(screen.getByText('myprefix')).toBeInTheDocument(),
    );

    await act(async () => {
      fireEvent.click(screen.getByText('myprefix'));
    });

    await waitFor(() => expect(screen.getByText('catA')).toBeInTheDocument());

    await act(async () => {
      fireEvent.click(screen.getByText('catA'));
    });

    await waitFor(() => expect(screen.getByText('key1')).toBeInTheDocument());

    fireEvent.click(screen.getByText('key1'));

    expect(onKeySelected).toHaveBeenCalledWith('myprefix:catA:key1');
  });

  it('inline add prefix: Plus button shows input row; typing a name and pressing Enter adds a new prefix node', async () => {
    mockPrefixes(['existing']);

    render(<KeyList {...defaultProps()} />);

    await waitFor(() =>
      expect(screen.getByText('existing')).toBeInTheDocument(),
    );

    const plusButton = screen.getByTestId('add-prefix-button');
    fireEvent.click(plusButton);

    const input = screen.getByRole('textbox', { name: 'New prefix name' });

    await act(async () => {
      fireEvent.change(input, { target: { value: 'newprefix' } });
      fireEvent.keyDown(input, { key: 'Enter' });
    });

    await waitFor(() => {
      expect(screen.getByText('newprefix')).toBeInTheDocument();
    });
  });

  it('deletedKey: key disappears from expanded category when deletedKey prop is set', async () => {
    mockPrefixes(['myprefix']);
    mockFetchCategories.mockResolvedValue(['catA']);
    mockFetchKeys.mockResolvedValue([
      'myprefix:catA:key1',
      'myprefix:catA:key2',
    ]);

    const { rerender } = render(<KeyList {...defaultProps()} />);

    await waitFor(() =>
      expect(screen.getByText('myprefix')).toBeInTheDocument(),
    );

    await act(async () => {
      fireEvent.click(screen.getByText('myprefix'));
    });
    await waitFor(() => expect(screen.getByText('catA')).toBeInTheDocument());
    await act(async () => {
      fireEvent.click(screen.getByText('catA'));
    });
    await waitFor(() => expect(screen.getByText('key1')).toBeInTheDocument());

    // Now pass deletedKey to remove key1
    await act(async () => {
      rerender(<KeyList {...defaultProps()} deletedKey="myprefix:catA:key1" />);
    });

    await waitFor(() => {
      expect(screen.queryByText('key1')).not.toBeInTheDocument();
      expect(screen.getByText('key2')).toBeInTheDocument();
    });
  });

  it('createdKey: key is added to expanded category node when createdKey prop is set', async () => {
    mockPrefixes(['myprefix']);
    mockFetchCategories.mockResolvedValue(['catA']);
    mockFetchKeys.mockResolvedValue(['myprefix:catA:key1']);

    const { rerender } = render(<KeyList {...defaultProps()} />);

    await waitFor(() =>
      expect(screen.getByText('myprefix')).toBeInTheDocument(),
    );

    await act(async () => {
      fireEvent.click(screen.getByText('myprefix'));
    });
    await waitFor(() => expect(screen.getByText('catA')).toBeInTheDocument());
    await act(async () => {
      fireEvent.click(screen.getByText('catA'));
    });
    await waitFor(() => expect(screen.getByText('key1')).toBeInTheDocument());

    // Pass createdKey to add newkey into expanded catA
    await act(async () => {
      rerender(
        <KeyList {...defaultProps()} createdKey="myprefix:catA:newkey" />,
      );
    });

    await waitFor(() => {
      expect(screen.getByText('newkey')).toBeInTheDocument();
    });
  });

  it('tree rows are buttons that report their expanded state', async () => {
    mockPrefixes(['myprefix']);
    mockFetchCategories.mockResolvedValue(['catA']);

    render(<KeyList {...defaultProps()} />);

    const prefixRow = await screen.findByRole('button', { name: 'myprefix' });
    expect(prefixRow).toHaveAttribute('aria-expanded', 'false');

    await act(async () => {
      fireEvent.click(prefixRow);
    });

    expect(prefixRow).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByRole('button', { name: 'catA' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('marks the selected key row as current', async () => {
    mockPrefixes(['myprefix']);
    mockFetchCategories.mockResolvedValue(['catA']);
    mockFetchKeys.mockResolvedValue([
      'myprefix:catA:key1',
      'myprefix:catA:key2',
    ]);

    render(<KeyList {...defaultProps()} selectedKey="myprefix:catA:key1" />);

    const myprefixRow = await screen.findByRole('button', { name: 'myprefix' });
    await act(async () => {
      fireEvent.click(myprefixRow);
    });
    const catARow = await screen.findByRole('button', { name: 'catA' });
    await act(async () => {
      fireEvent.click(catARow);
    });

    expect(await screen.findByRole('button', { name: 'key1' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByRole('button', { name: 'key2' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('labelled New entry button creates an entry in its category without toggling it', async () => {
    const onCreate = vi.fn();
    mockPrefixes(['myprefix']);
    mockFetchCategories.mockResolvedValue(['catA']);

    render(<KeyList {...defaultProps()} onCreate={onCreate} />);

    const myprefixRow = await screen.findByRole('button', { name: 'myprefix' });
    await act(async () => {
      fireEvent.click(myprefixRow);
    });
    fireEvent.click(
      await screen.findByRole('button', { name: 'New entry in catA' }),
    );

    expect(onCreate).toHaveBeenCalledWith({
      prefix: 'myprefix',
      category: 'catA',
    });
    expect(mockFetchKeys).not.toHaveBeenCalled();
  });
});
