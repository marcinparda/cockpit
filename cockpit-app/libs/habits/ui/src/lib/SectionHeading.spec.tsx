import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import '@testing-library/jest-dom';
import { SectionHeading } from './SectionHeading';

describe('SectionHeading', () => {
  it('renders a level-2 heading by default', () => {
    render(<SectionHeading>Weekly Progress</SectionHeading>);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Weekly Progress' }),
    ).toBeInTheDocument();
  });

  it('renders the requested level and passes the id through', () => {
    render(
      <SectionHeading as="h3" variant="subsection" id="add-heading">
        Add New Category
      </SectionHeading>,
    );
    const heading = screen.getByRole('heading', {
      level: 3,
      name: 'Add New Category',
    });
    expect(heading).toHaveAttribute('id', 'add-heading');
  });
});
