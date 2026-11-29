import { useState, useEffect } from 'react';
import { toast, Toaster } from '@cockpit-app/shared-react-ui';
import { PermissionGuard } from '@cockpit-app/shared-react-feature';
import {
  parseStoreKey,
  useStoreEntry,
  type StoreEnvelope,
} from '@cockpit-app/store-data-access';
import { KeyList } from './KeyList';
import { EntryPanel } from './EntryPanel';

export function StoreBrowserPage() {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [panelVisible, setPanelVisible] = useState(false);
  const [panelMode, setPanelMode] = useState<'view' | 'create'>('view');
  const [currentPrefix, setCurrentPrefix] = useState<string | undefined>(
    undefined,
  );
  const [currentCategory, setCurrentCategory] = useState<string | undefined>(
    undefined,
  );
  const [deletedKey, setDeletedKey] = useState<string | null>(null);
  const [createdKey, setCreatedKey] = useState<string | null>(null);

  const selected = parseStoreKey(selectedKey ?? '');
  const { data: selectedEnvelope } = useStoreEntry(
    selected.prefix,
    selected.category,
    selected.key,
  );

  useEffect(() => {
    if (deletedKey) {
      const t = setTimeout(() => setDeletedKey(null), 0);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [deletedKey]);

  useEffect(() => {
    if (createdKey) {
      const t = setTimeout(() => setCreatedKey(null), 0);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [createdKey]);

  function onKeySelected(key: string) {
    setSelectedKey(key);
    setPanelMode('view');
    setPanelVisible(true);
  }

  function onCreate(ctx?: { prefix: string; category: string }) {
    setPanelMode('create');
    setCurrentPrefix(ctx?.prefix);
    setCurrentCategory(ctx?.category);
    setPanelVisible(true);
  }

  function onSaved(envelope: StoreEnvelope) {
    toast.success('Saved');
    setCreatedKey(envelope.meta.key);
  }

  function onDeleted(key: string) {
    toast.success('Deleted');
    setDeletedKey(key);
    setSelectedKey(null);
    setPanelVisible(false);
  }

  function onClose() {
    setPanelVisible(false);
  }

  return (
    <>
      <Toaster />
      <h1 className="sr-only">Store</h1>
      <PermissionGuard feature="redis_store" action="read">
        <div className="flex flex-col md:flex-row">
          <section
            aria-label="Keys"
            className={`w-full md:w-72 md:shrink-0 md:border-r ${
              panelVisible ? 'hidden md:block' : ''
            }`}
          >
            <KeyList
              selectedKey={selectedKey}
              deletedKey={deletedKey}
              createdKey={createdKey}
              onKeySelected={onKeySelected}
              onCreate={onCreate}
            />
          </section>
          <div className="min-w-0 flex-1">
            {panelVisible && (
              <EntryPanel
                visible={panelVisible}
                mode={panelMode}
                envelope={
                  panelMode === 'view' ? (selectedEnvelope ?? null) : null
                }
                currentPrefix={currentPrefix}
                currentCategory={currentCategory}
                onClose={onClose}
                onSaved={onSaved}
                onDeleted={onDeleted}
              />
            )}
          </div>
        </div>
      </PermissionGuard>
    </>
  );
}
