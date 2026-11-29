import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
} from '@cockpit-app/shared-react-ui';
import { TOUCH_DEFAULT_CLASS } from '../touch';

export interface UnsavedChangesDialogProps {
  isOpen: boolean;
  targetPresetLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function UnsavedChangesDialog({
  isOpen,
  targetPresetLabel,
  onConfirm,
  onCancel,
}: UnsavedChangesDialogProps) {
  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Unsaved changes</AlertDialogTitle>
          <AlertDialogDescription>
            You have unsaved changes. Switching to{' '}
            <span className="text-foreground font-medium">
              {targetPresetLabel}
            </span>{' '}
            will discard them.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={TOUCH_DEFAULT_CLASS}>
            Stay here
          </AlertDialogCancel>
          {/* A plain Button, not AlertDialogAction: the parent closes the
              dialog, so confirming never also fires onCancel. */}
          <Button
            variant="destructive"
            onClick={onConfirm}
            className={TOUCH_DEFAULT_CLASS}
          >
            Discard changes
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
