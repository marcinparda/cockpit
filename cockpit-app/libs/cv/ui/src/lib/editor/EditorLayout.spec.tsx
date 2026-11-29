import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { EditorLayout } from './EditorLayout';

// jsdom has no ResizeObserver, which the real panels need.
vi.mock('react-resizable-panels', () => ({
  Panel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Group: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Separator: () => <div />,
}));

let viewportWidth = 0;
const changeListeners = new Set<() => void>();

/**
 * Stubs `matchMedia` so `(min-width: …)` queries match only at `width`;
 * calling it again resizes the viewport and notifies subscribed queries.
 */
function setViewportWidth(width: number) {
  viewportWidth = width;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches:
      viewportWidth >= Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0),
    media: query,
    addEventListener: (_type: 'change', listener: () => void) =>
      changeListeners.add(listener),
    removeEventListener: (_type: 'change', listener: () => void) =>
      changeListeners.delete(listener),
  }));
  act(() => changeListeners.forEach((listener) => listener()));
}

function renderLayout() {
  render(
    <EditorLayout
      editor={<p>editor content</p>}
      preview={<p>preview content</p>}
    />,
  );
}

describe('EditorLayout', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    changeListeners.clear();
  });

  describe('on a phone', () => {
    it('shows Edit and Preview tabs with the editor open', () => {
      setViewportWidth(375);
      renderLayout();
      expect(screen.getByRole('tab', { name: 'Edit' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(screen.getByRole('tab', { name: 'Preview' })).toHaveAttribute(
        'aria-selected',
        'false',
      );
      expect(screen.getByText('editor content')).toBeVisible();
      expect(screen.getByText('preview content')).not.toBeVisible();
    });

    it('switches between the editor and the preview', () => {
      setViewportWidth(375);
      renderLayout();

      fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
      expect(screen.getByRole('tab', { name: 'Preview' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(screen.getByText('preview content')).toBeVisible();
      expect(screen.getByText('editor content')).not.toBeVisible();

      fireEvent.click(screen.getByRole('tab', { name: 'Edit' }));
      expect(screen.getByText('editor content')).toBeVisible();
      expect(screen.getByText('preview content')).not.toBeVisible();
    });

    it('names the open view panel after its tab', () => {
      setViewportWidth(375);
      renderLayout();
      fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
      expect(
        screen.getByRole('tabpanel', { name: 'Preview' }),
      ).toBeInTheDocument();
    });
  });

  describe('on a desktop', () => {
    it('shows the editor and the preview side by side, without tabs', () => {
      setViewportWidth(1280);
      renderLayout();
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
      expect(screen.getByText('editor content')).toBeVisible();
      expect(screen.getByText('preview content')).toBeVisible();
    });

    it('treats the md breakpoint (768px) as desktop', () => {
      setViewportWidth(768);
      renderLayout();
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    });

    it('switches layout when the viewport crosses the breakpoint', () => {
      setViewportWidth(1280);
      renderLayout();
      setViewportWidth(375);
      expect(screen.getByRole('tab', { name: 'Edit' })).toBeInTheDocument();
      setViewportWidth(1280);
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    });

    it('falls back to desktop where matchMedia is missing', () => {
      vi.stubGlobal('matchMedia', undefined);
      renderLayout();
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    });
  });
});
