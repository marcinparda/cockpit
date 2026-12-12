import { render, screen } from '@testing-library/react';
import { WorkPage } from './WorkPage';

describe('WorkPage', () => {
  it('shouldShowTheSectionsAndRecommendations', () => {
    render(<WorkPage />);

    expect(
      screen.getByRole('heading', { name: 'What I do as a developer?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My CV' })).toHaveAttribute(
      'href',
      '/cv.pdf',
    );
    expect(
      screen.getByRole('img', { name: 'Portrait of a Szymon Darmofał' }),
    ).toHaveAttribute('src', '/szymi.png');
    expect(
      screen.getByText('Architecture on Frontend (Architektura na Froncie)')
        .tagName,
    ).toBe('LI');
  });
});
