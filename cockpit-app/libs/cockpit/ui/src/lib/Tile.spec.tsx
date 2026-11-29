import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tile } from './Tile';
import { ForwardRefExoticComponent, RefAttributes } from 'react';
import { LucideProps } from 'lucide-react';
import '@testing-library/jest-dom';

// @ts-expect-error: Dummy icon for testing
const DummyIcon: ForwardRefExoticComponent<
  Omit<LucideProps, 'ref'> & RefAttributes<SVGSVGElement>
> = (props) => <svg data-testid="dummy-icon" {...props} />;

function renderTile(isFavorite = false, onToggleFavorite = vi.fn()) {
  render(
    <Tile
      name="Twodo"
      description="Todo tasks."
      url="/twodo"
      Icon={DummyIcon}
      isFavorite={isFavorite}
      onToggleFavorite={onToggleFavorite}
    />,
  );
  return onToggleFavorite;
}

describe('Tile', () => {
  it('renders name, description, icon and link', () => {
    renderTile();

    expect(screen.getByText('Twodo')).toBeInTheDocument();
    expect(screen.getByText('Todo tasks.')).toBeInTheDocument();
    expect(screen.getByTestId('dummy-icon')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/twodo');
  });

  it('labels the star for adding when not a favorite', () => {
    renderTile(false);

    const star = screen.getByRole('button', { name: 'Add Twodo to favorites' });
    expect(star).toHaveAttribute('aria-pressed', 'false');
  });

  it('labels the star for removing when a favorite', () => {
    renderTile(true);

    const star = screen.getByRole('button', {
      name: 'Remove Twodo from favorites',
    });
    expect(star).toHaveAttribute('aria-pressed', 'true');
  });

  it('calls onToggleFavorite when the star is clicked', async () => {
    const onToggleFavorite = renderTile();

    await userEvent.click(screen.getByRole('button'));

    expect(onToggleFavorite).toHaveBeenCalledOnce();
  });
});
