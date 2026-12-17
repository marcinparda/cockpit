import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import type { StoreEnvelope } from '@cockpit-app/store-data-access';
import { createStoreEnvelopeMock } from '@cockpit-app/store-data-access/testing';
import { EntryPanel } from './EntryPanel';

vi.mock('@cockpit-app/store-ui', () => ({
  LazyMonacoEditor: React.forwardRef(
    (
      { value, onChange }: { value: string; onChange?: (v: string) => void },
      ref: React.Ref<{ getValue(): string }>,
    ) => {
      React.useImperativeHandle(ref, () => ({ getValue: () => value || '{}' }));
      return (
        <textarea
          data-testid="monaco-editor"
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          readOnly
        />
      );
    },
  ),
}));

const mockCreateOrUpdate = vi.fn();
const mockDelete = vi.fn();

vi.mock('@cockpit-app/store-data-access', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cockpit-app/store-data-access')>()),
  useCreateOrUpdateStoreEntry: vi.fn(() => ({
    mutateAsync: mockCreateOrUpdate,
    isPending: false,
  })),
  useDeleteStoreEntry: vi.fn(() => ({
    mutateAsync: mockDelete,
    isPending: false,
  })),
}));

const sampleEnvelope: StoreEnvelope = createStoreEnvelopeMock();

function defaultViewProps() {
  return {
    visible: true,
    mode: 'view' as const,
    envelope: sampleEnvelope,
    onClose: vi.fn(),
    onSaved: vi.fn(),
    onDeleted: vi.fn(),
  };
}

describe('EntryPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateOrUpdate.mockResolvedValue(sampleEnvelope);
    mockDelete.mockResolvedValue(undefined);
  });

  it('view mode: renders key, type, tags as Badge components, and Monaco editor', () => {
    render(<EntryPanel {...defaultViewProps()} />);

    expect(screen.getByText('mykey')).toBeInTheDocument();
    expect(screen.getByText('object')).toBeInTheDocument();
    expect(screen.getByText('tagA')).toBeInTheDocument();
    expect(screen.getByText('tagB')).toBeInTheDocument();
    expect(screen.getByTestId('monaco-editor')).toBeInTheDocument();
  });

  it('edit mode: clicking Edit button enables Monaco editor and shows Save button', async () => {
    render(<EntryPanel {...defaultViewProps()} />);

    const editButton = screen.getByRole('button', { name: /edit/i });
    fireEvent.click(editButton);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument();
    });
  });

  it('create mode: shows prefix/category/key inputs and Monaco with empty {}', () => {
    render(
      <EntryPanel
        visible={true}
        mode="create"
        envelope={null}
        currentPrefix="pfx"
        currentCategory="cat"
        onClose={vi.fn()}
        onSaved={vi.fn()}
        onDeleted={vi.fn()}
      />,
    );

    expect(screen.getByPlaceholderText(/prefix/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/category/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/key/i)).toBeInTheDocument();

    const editor = screen.getByTestId('monaco-editor') as HTMLTextAreaElement;
    expect(editor.value).toBe('{}');
  });

  it('save: calls createOrUpdateStoreEntry mutation with correct args on Save button click', async () => {
    render(<EntryPanel {...defaultViewProps()} />);

    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(mockCreateOrUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          prefix: 'myprefix',
          category: 'mycategory',
          key: 'mykey',
        }),
      );
    });
  });

  it('delete confirmation: AlertDialog renders; clicking confirm calls deleteStoreEntry mutation', async () => {
    render(<EntryPanel {...defaultViewProps()} />);

    const deleteButton = screen.getByRole('button', { name: /delete/i });
    fireEvent.click(deleteButton);

    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });

    const confirmButton = screen.getByRole('button', {
      name: /confirm|delete|yes/i,
    });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(mockDelete).toHaveBeenCalledWith({
        prefix: 'myprefix',
        category: 'mycategory',
        key: 'mykey',
      });
    });
  });

  it('onClose is called when close button is clicked', () => {
    const onClose = vi.fn();
    render(<EntryPanel {...defaultViewProps()} onClose={onClose} />);

    const closeButton = screen.getByRole('button', { name: /close/i });
    fireEvent.click(closeButton);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('save: shows inline error when the save request fails', async () => {
    render(<EntryPanel {...defaultViewProps()} />);

    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument();
    });

    // Trigger save — mock returns '{}' which is valid JSON, so mutation is called
    mockCreateOrUpdate.mockRejectedValue(new Error('Server error'));
    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(screen.getByText('Server error')).toBeInTheDocument();
    });
  });

  it('create mode: shows error when required fields are empty', async () => {
    render(
      <EntryPanel
        visible={true}
        mode="create"
        envelope={null}
        currentPrefix=""
        currentCategory=""
        onClose={vi.fn()}
        onSaved={vi.fn()}
        onDeleted={vi.fn()}
      />,
    );

    // Click Create with empty prefix/category/key
    const createButton = screen.getByRole('button', { name: /^create$/i });
    fireEvent.click(createButton);

    await waitFor(() => {
      expect(
        screen.getByText(/prefix, category, and key are required/i),
      ).toBeInTheDocument();
    });

    expect(mockCreateOrUpdate).not.toHaveBeenCalled();
  });

  it('renders nothing when visible=false', () => {
    const { container } = render(
      <EntryPanel {...defaultViewProps()} visible={false} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('view mode with null envelope renders nothing (early return)', () => {
    const { container } = render(
      <EntryPanel
        visible={true}
        mode="view"
        envelope={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
        onDeleted={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('view mode: serializes string data as-is in Monaco editor value', () => {
    const stringEnvelope: StoreEnvelope = {
      ...sampleEnvelope,
      meta: { ...sampleEnvelope.meta },
      data: 'raw string value' as unknown as Record<string, unknown>,
    };
    render(<EntryPanel {...defaultViewProps()} envelope={stringEnvelope} />);
    const editor = screen.getByTestId('monaco-editor') as HTMLTextAreaElement;
    expect(editor.value).toBe('raw string value');
  });

  it('create mode: calls onSaved and onClose after successful create', async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <EntryPanel
        visible={true}
        mode="create"
        envelope={null}
        currentPrefix="pfx"
        currentCategory="cat"
        onClose={onClose}
        onSaved={onSaved}
        onDeleted={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText(/^key$/i), {
      target: { value: 'mykey' },
    });

    const createButton = screen.getByRole('button', { name: /^create$/i });
    fireEvent.click(createButton);

    await waitFor(() => {
      expect(mockCreateOrUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          prefix: 'pfx',
          category: 'cat',
          key: 'mykey',
        }),
      );
      expect(onSaved).toHaveBeenCalledWith(sampleEnvelope);
      expect(onClose).toHaveBeenCalled();
    });
  });

  function renderCreate(
    overrides: Partial<React.ComponentProps<typeof EntryPanel>> = {},
  ) {
    const props = {
      visible: true,
      mode: 'create' as const,
      envelope: null,
      onClose: vi.fn(),
      onSaved: vi.fn(),
      onDeleted: vi.fn(),
      ...overrides,
    };
    render(<EntryPanel {...props} />);
    return props;
  }

  it('create mode: every field has an accessible label', () => {
    renderCreate();

    for (const label of ['Prefix', 'Category', 'Key', 'Tags']) {
      expect(screen.getByRole('textbox', { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole('combobox', { name: 'Type' })).toBeInTheDocument();
  });

  it('edit mode: the Type select and Tags input have accessible labels', () => {
    render(<EntryPanel {...defaultViewProps()} />);
    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    expect(screen.getByRole('combobox', { name: 'Type' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Tags' })).toBeInTheDocument();
  });

  it('create mode: sends trimmed key parts, split tags and parsed JSON', async () => {
    renderCreate();

    fireEvent.change(screen.getByLabelText('Prefix'), {
      target: { value: ' pfx ' },
    });
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: ' cat ' },
    });
    fireEvent.change(screen.getByLabelText('Key'), {
      target: { value: ' k ' },
    });
    fireEvent.change(screen.getByLabelText('Tags'), {
      target: { value: 'a, b, ' },
    });
    fireEvent.change(screen.getByTestId('monaco-editor'), {
      target: { value: '{"x":1}' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^create$/i }));

    await waitFor(() => {
      expect(mockCreateOrUpdate).toHaveBeenCalledWith({
        prefix: 'pfx',
        category: 'cat',
        key: 'k',
        body: { type: 'object', tags: ['a', 'b'], data: { x: 1 } },
      });
    });
  });

  it('create mode: shows an error and sends nothing for invalid JSON', async () => {
    renderCreate({ currentPrefix: 'pfx', currentCategory: 'cat' });

    fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'k' } });
    fireEvent.change(screen.getByTestId('monaco-editor'), {
      target: { value: '{oops' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^create$/i }));

    expect(await screen.findByText('Invalid JSON')).toBeInTheDocument();
    expect(mockCreateOrUpdate).not.toHaveBeenCalled();
  });

  it('create mode: shows the server error and keeps the panel open', async () => {
    mockCreateOrUpdate.mockRejectedValue(new Error('Key taken'));
    const props = renderCreate({
      currentPrefix: 'pfx',
      currentCategory: 'cat',
    });

    fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'k' } });
    fireEvent.click(screen.getByRole('button', { name: /^create$/i }));

    expect(await screen.findByText('Key taken')).toBeInTheDocument();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('edit mode: saves edited tags, and Cancel returns to view mode', async () => {
    render(<EntryPanel {...defaultViewProps()} />);

    fireEvent.click(screen.getByRole('button', { name: /edit/i }));
    fireEvent.change(screen.getByLabelText('Tags'), {
      target: { value: 'x, y' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(mockCreateOrUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ tags: ['x', 'y'] }),
        }),
      );
    });

    fireEvent.click(await screen.findByRole('button', { name: /edit/i }));
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(screen.getByRole('button', { name: /edit/i })).toBeInTheDocument();
  });

  it('delete: shows a generic message, never the API error detail, when deleting fails', async () => {
    mockDelete.mockRejectedValue(new Error('Redis connection refused'));
    const props = defaultViewProps();
    render(<EntryPanel {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    fireEvent.click(await screen.findByRole('button', { name: /confirm/i }));

    expect(
      await screen.findByText("Couldn't delete the entry. Please try again."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Redis connection refused/),
    ).not.toBeInTheDocument();
    expect(props.onDeleted).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });
});
