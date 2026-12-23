import { useRef } from 'react';
import { Download } from 'lucide-react';
import { useReactToPrint } from 'react-to-print';
import { Button } from '@cockpit-app/shared-react-ui';
import type { CVData } from '@cockpit-app/cv-util';
import { CVDocument } from '../document/CVDocument';
import { TOUCH_BUTTON_CLASS } from '../touch';
import { PanelHeader } from './PanelHeader';

export interface CVPreviewProps {
  cvData: CVData;
  presetId: string;
}

export function CVPreview({ cvData, presetId }: CVPreviewProps) {
  const previewRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: previewRef,
    documentTitle: `${presetId}-cv`,
  });

  return (
    <div className="bg-muted relative h-full overflow-y-auto">
      <PanelHeader
        title="Preview"
        actions={
          <Button
            size="sm"
            onClick={() => handlePrint()}
            className={TOUCH_BUTTON_CLASS}
          >
            <Download aria-hidden />
            Export PDF
          </Button>
        }
      />
      <div className="bg-background flex justify-center p-8 max-sm:p-4">
        <div
          id="cv-preview-content"
          ref={previewRef}
          className="cv-light bg-background mx-auto w-full max-w-4xl"
        >
          <CVDocument cvData={cvData} />
        </div>
      </div>
    </div>
  );
}
