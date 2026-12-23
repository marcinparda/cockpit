import { useState, useEffect } from 'react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Input,
  Label,
  Textarea,
} from '@cockpit-app/shared-react-ui';
import { generateSlug } from '@cockpit-app/cv-util';
import { TOUCH_DEFAULT_CLASS } from '../touch';

export interface NewPresetModalProps {
  isOpen: boolean;
  existingSlugs: string[];
  onClose: () => void;
  onConfirm: (label: string, description?: string) => Promise<void>;
}

export function NewPresetModal({
  isOpen,
  existingSlugs,
  onClose,
  onConfirm,
}: NewPresetModalProps) {
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setLabel('');
      setDescription('');
    }
  }, [isOpen]);

  const slug = generateSlug(label);
  const slugCollides = slug.length > 0 && existingSlugs.includes(slug);

  function handleClose() {
    if (isSubmitting) return;
    onClose();
  }

  async function handleConfirm() {
    if (!label.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onConfirm(label, description || undefined);
      setLabel('');
      setDescription('');
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>New Preset</AlertDialogTitle>
          <AlertDialogDescription>
            The new preset starts from the selected one.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="preset-label">
              Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="preset-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Senior Frontend"
              disabled={isSubmitting}
              className={TOUCH_DEFAULT_CLASS}
            />

            {label.trim().length > 0 && (
              <p className="text-muted-foreground text-xs">
                Will be saved as:{' '}
                <code className="bg-muted text-foreground rounded px-1 py-0.5 font-mono">
                  {slug}
                </code>
              </p>
            )}

            {slugCollides && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                A preset with this ID already exists — a suffix will be added
                automatically.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="preset-description">
              Description{' '}
              <span className="text-muted-foreground font-normal">
                (optional)
              </span>
            </Label>
            <Textarea
              id="preset-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description of this preset…"
              rows={3}
              disabled={isSubmitting}
              className="resize-none"
            />
          </div>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel
            disabled={isSubmitting}
            className={TOUCH_DEFAULT_CLASS}
          >
            Cancel
          </AlertDialogCancel>
          {/* A plain Button, not AlertDialogAction: the dialog must stay open
              while the preset is created. */}
          <Button
            onClick={handleConfirm}
            disabled={!label.trim() || isSubmitting}
            className={TOUCH_DEFAULT_CLASS}
          >
            {isSubmitting ? 'Creating…' : 'Create'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
