import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CVPreview } from './CVPreview';
import { createCVDataMock } from '@cockpit-app/cv-util/testing';

const mockPrint = vi.fn();

vi.mock('react-to-print', () => ({
  useReactToPrint: () => mockPrint,
}));

const mockCVData = createCVDataMock({
  header: {
    name: 'Preview User',
    title: 'Engineer',
    phone: '+48 000',
    email: 'user@example.com',
    linkedin: { url: 'linkedin.com/in/user' },
    location: 'Warsaw',
  },
  summary: ['Short summary.'],
  skills: [{ name: 'TypeScript', years: 3, description: '' }],
});

describe('CVPreview', () => {
  it('renders the Preview heading', () => {
    render(<CVPreview cvData={mockCVData} presetId="base" />);
    expect(screen.getByText('Preview')).toBeInTheDocument();
  });

  it('renders CV content with user name', () => {
    render(<CVPreview cvData={mockCVData} presetId="base" />);
    expect(screen.getByText('Preview User')).toBeInTheDocument();
  });

  it('renders Export PDF button', () => {
    render(<CVPreview cvData={mockCVData} presetId="base" />);
    expect(
      screen.getByRole('button', { name: /export pdf/i }),
    ).toBeInTheDocument();
  });

  it('prints the CV when Export PDF is clicked', () => {
    render(<CVPreview cvData={mockCVData} presetId="base" />);
    fireEvent.click(screen.getByRole('button', { name: /export pdf/i }));
    expect(mockPrint).toHaveBeenCalledOnce();
  });

  it('pins the CV document to the light theme under a dark ancestor', () => {
    render(
      <div className="dark">
        <CVPreview cvData={mockCVData} presetId="base" />
      </div>,
    );
    const root = document.getElementById('cv-preview-content');
    expect(root).toHaveClass('cv-light');
    expect(root).toContainElement(screen.getByText('Preview User'));
  });
});
