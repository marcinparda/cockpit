import { useEffect, useRef, useState } from 'react';
import {
  parseStoreKey,
  useCreateOrUpdateStoreEntry,
  useDeleteStoreEntry,
  type StoreEnvelope,
} from '@cockpit-app/store-data-access';
import { LazyMonacoEditor, type MonacoEditorRef } from '@cockpit-app/store-ui';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@cockpit-app/shared-react-ui';
import { TAP_TARGET } from './tapTarget';

interface EntryPanelProps {
  visible: boolean;
  mode: 'view' | 'create';
  envelope: StoreEnvelope | null;
  currentPrefix?: string;
  currentCategory?: string;
  onClose: () => void;
  onSaved: (envelope: StoreEnvelope) => void;
  onDeleted: (key: string) => void;
}

const DELETE_FAILED_MESSAGE = "Couldn't delete the entry. Please try again.";

const TYPE_OPTIONS = [
  'object',
  'string',
  'number',
  'boolean',
  'array',
  'cv_section',
];

export function EntryPanel({
  visible,
  mode,
  envelope,
  currentPrefix,
  currentCategory,
  onClose,
  onSaved,
  onDeleted,
}: EntryPanelProps) {
  const editorRef = useRef<MonacoEditorRef>(null);

  // View/edit mode state
  const [editMode, setEditMode] = useState(false);
  const [editType, setEditType] = useState('object');
  const [editTags, setEditTags] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jsonValue, setJsonValue] = useState('{}');

  // Create mode state
  const [newPrefix, setNewPrefix] = useState(currentPrefix ?? '');
  const [newCategory, setNewCategory] = useState(currentCategory ?? '');
  const [newKey, setNewKey] = useState('');
  const [newType, setNewType] = useState('object');
  const [newTags, setNewTags] = useState('');
  const [newJson, setNewJson] = useState('{}');

  const { mutateAsync: createOrUpdate } = useCreateOrUpdateStoreEntry();
  const { mutateAsync: deleteEntry } = useDeleteStoreEntry();

  useEffect(() => {
    if (envelope) {
      const serialized =
        typeof envelope.data === 'string'
          ? envelope.data
          : JSON.stringify(envelope.data, null, 2);
      setJsonValue(serialized);
      setEditType(envelope.meta.type);
      setEditTags(envelope.meta.tags.join(', '));
      setEditMode(false);
      setError(null);
    }
  }, [envelope]);

  useEffect(() => {
    if (mode === 'create') {
      setNewPrefix(currentPrefix ?? '');
      setNewCategory(currentCategory ?? '');
      setNewKey('');
      setNewType('object');
      setNewTags('');
      setNewJson('{}');
    }
  }, [mode, currentPrefix, currentCategory]);

  async function handleSave() {
    if (!envelope) return;

    const raw = editorRef.current?.getValue() ?? '{}';
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      setError('Invalid JSON');
      return;
    }

    const { prefix, category, key: keyName } = parseStoreKey(envelope.meta.key);
    const tags = editTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    setError(null);
    try {
      const result = await createOrUpdate({
        prefix,
        category,
        key: keyName,
        body: { type: editType, tags, data: parsed },
      });
      onSaved(result);
      setEditMode(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreate() {
    if (!newPrefix.trim() || !newCategory.trim() || !newKey.trim()) {
      setError('Prefix, category, and key are required');
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(newJson);
    } catch {
      setError('Invalid JSON');
      return;
    }

    const tags = newTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    setError(null);
    try {
      const result = await createOrUpdate({
        prefix: newPrefix.trim(),
        category: newCategory.trim(),
        key: newKey.trim(),
        body: { type: newType, tags, data: parsed },
      });
      onSaved(result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!envelope) return;
    const { prefix, category, key: keyName } = parseStoreKey(envelope.meta.key);
    try {
      await deleteEntry({ prefix, category, key: keyName });
      onDeleted(envelope.meta.key);
      onClose();
    } catch {
      // The API's error detail is for logs, not users: the entry stays and a plain message shows.
      setError(DELETE_FAILED_MESSAGE);
    }
  }

  if (!visible) return null;

  if (mode === 'create') {
    return (
      <div className="flex flex-col gap-4 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Create Entry</h2>
          <Button
            variant="ghost"
            size="sm"
            className={TAP_TARGET}
            onClick={onClose}
            aria-label="Close"
          >
            Close
          </Button>
        </div>

        {error && <p className="text-destructive text-sm">{error}</p>}

        <Input
          className={TAP_TARGET}
          aria-label="Prefix"
          placeholder="Prefix"
          value={newPrefix}
          onChange={(e) => setNewPrefix(e.target.value)}
        />
        <Input
          className={TAP_TARGET}
          aria-label="Category"
          placeholder="Category"
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
        />
        <Input
          className={TAP_TARGET}
          aria-label="Key"
          placeholder="Key"
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
        />

        <Select value={newType} onValueChange={setNewType}>
          <SelectTrigger className={TAP_TARGET} aria-label="Type">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            {TYPE_OPTIONS.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          className={TAP_TARGET}
          aria-label="Tags"
          placeholder="Tags (comma-separated)"
          value={newTags}
          onChange={(e) => setNewTags(e.target.value)}
        />

        <div className="h-64">
          <LazyMonacoEditor
            ref={editorRef}
            value={newJson}
            readOnly={false}
            onChange={setNewJson}
          />
        </div>

        <div className="flex gap-2">
          <Button
            className={TAP_TARGET}
            onClick={handleCreate}
            disabled={saving}
          >
            {saving ? 'Creating...' : 'Create'}
          </Button>
          <Button className={TAP_TARGET} variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  // View mode
  if (!envelope) return null;

  const { prefix, category, key: keyName } = parseStoreKey(envelope.meta.key);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{keyName}</h2>
        <Button
          variant="ghost"
          size="sm"
          className={TAP_TARGET}
          onClick={onClose}
          aria-label="Close"
        >
          Close
        </Button>
      </div>

      {error && <p className="text-destructive text-sm">{error}</p>}

      <div className="flex items-center gap-2">
        <span className="text-muted-foreground text-sm">Type:</span>
        {editMode ? (
          <Select value={editType} onValueChange={setEditType}>
            <SelectTrigger className={`${TAP_TARGET} w-40`} aria-label="Type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPE_OPTIONS.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Badge>{editType}</Badge>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground text-sm">Tags:</span>
        {editMode ? (
          <Input
            className={TAP_TARGET}
            value={editTags}
            onChange={(e) => setEditTags(e.target.value)}
            aria-label="Tags"
            placeholder="Tags (comma-separated)"
          />
        ) : (
          envelope.meta.tags.map((tag) => <Badge key={tag}>{tag}</Badge>)
        )}
      </div>

      <div className="h-64">
        <LazyMonacoEditor
          ref={editorRef}
          value={jsonValue}
          readOnly={!editMode}
          onChange={setJsonValue}
        />
      </div>

      <div className="flex gap-2">
        {editMode ? (
          <>
            <Button
              className={TAP_TARGET}
              onClick={handleSave}
              disabled={saving}
              aria-label="Save"
            >
              {saving ? 'Saving...' : 'Save'}
            </Button>
            <Button
              className={TAP_TARGET}
              variant="ghost"
              onClick={() => setEditMode(false)}
            >
              Cancel
            </Button>
          </>
        ) : (
          <Button
            className={TAP_TARGET}
            onClick={() => setEditMode(true)}
            aria-label="Edit"
          >
            Edit
          </Button>
        )}

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              className={TAP_TARGET}
              variant="destructive"
              aria-label="Delete"
            >
              Delete
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Entry</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete {prefix}:{category}:{keyName}?
                This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete}>
                Confirm
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
