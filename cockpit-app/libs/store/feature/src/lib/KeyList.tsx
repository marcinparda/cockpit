import { useReducer, useEffect, useRef } from 'react';
import { Server, Folder, Key, ChevronRight, ChevronDown, Plus } from 'lucide-react';
import { Button, Input, Separator, Skeleton } from '@cockpit-app/shared-react-ui';
import {
  getStorePrefixes,
  getStoreCategories,
  getStoreKeys,
} from '@cockpit-app/store-data-access';

interface KeyListProps {
  selectedKey: string | null;
  deletedKey: string | null;
  createdKey: string | null;
  onKeySelected: (key: string) => void;
  onCreate: (ctx?: { prefix: string; category: string }) => void;
}

interface CategoryNode {
  name: string;
  keys: string[];
  expanded: boolean;
  loading: boolean;
}

interface PrefixNode {
  name: string;
  categories: CategoryNode[];
  expanded: boolean;
  loading: boolean;
}

interface TreeState {
  prefixNodes: PrefixNode[];
  loadingPrefixes: boolean;
  addingPrefix: boolean;
  newPrefixInput: string;
}

type TreeAction =
  | { type: 'SET_LOADING_PREFIXES'; loading: boolean }
  | { type: 'SET_PREFIXES'; prefixes: string[] }
  | { type: 'TOGGLE_PREFIX'; prefix: string }
  | { type: 'SET_CATEGORIES'; prefix: string; categories: string[] }
  | { type: 'TOGGLE_CATEGORY'; prefix: string; category: string }
  | { type: 'SET_KEYS'; prefix: string; category: string; keys: string[] }
  | { type: 'START_ADD_PREFIX' }
  | { type: 'CONFIRM_ADD_PREFIX'; name: string }
  | { type: 'CANCEL_ADD_PREFIX' }
  | { type: 'SET_NEW_PREFIX_INPUT'; value: string }
  | { type: 'REMOVE_KEY'; key: string }
  | { type: 'ADD_KEY'; key: string };

/** Full-width tree row; 44px tall on phones, compact from `md:` up. */
const TREE_ROW = 'h-11 w-full justify-start px-2 font-normal md:h-8';

const initialState: TreeState = {
  prefixNodes: [],
  loadingPrefixes: true,
  addingPrefix: false,
  newPrefixInput: '',
};

function treeReducer(state: TreeState, action: TreeAction): TreeState {
  switch (action.type) {
    case 'SET_LOADING_PREFIXES':
      return { ...state, loadingPrefixes: action.loading };

    case 'SET_PREFIXES':
      return {
        ...state,
        loadingPrefixes: false,
        prefixNodes: action.prefixes.map((name) => ({
          name,
          categories: [],
          expanded: false,
          loading: false,
        })),
      };

    case 'TOGGLE_PREFIX':
      return {
        ...state,
        prefixNodes: state.prefixNodes.map((p) =>
          p.name === action.prefix
            ? { ...p, expanded: !p.expanded, loading: !p.expanded && p.categories.length === 0 }
            : p,
        ),
      };

    case 'SET_CATEGORIES':
      return {
        ...state,
        prefixNodes: state.prefixNodes.map((p) =>
          p.name === action.prefix
            ? {
                ...p,
                loading: false,
                categories: action.categories.map((name) => ({
                  name,
                  keys: [],
                  expanded: false,
                  loading: false,
                })),
              }
            : p,
        ),
      };

    case 'TOGGLE_CATEGORY':
      return {
        ...state,
        prefixNodes: state.prefixNodes.map((p) =>
          p.name === action.prefix
            ? {
                ...p,
                categories: p.categories.map((c) =>
                  c.name === action.category
                    ? {
                        ...c,
                        expanded: !c.expanded,
                        loading: !c.expanded && c.keys.length === 0,
                      }
                    : c,
                ),
              }
            : p,
        ),
      };

    case 'SET_KEYS':
      return {
        ...state,
        prefixNodes: state.prefixNodes.map((p) =>
          p.name === action.prefix
            ? {
                ...p,
                categories: p.categories.map((c) =>
                  c.name === action.category
                    ? { ...c, loading: false, keys: action.keys }
                    : c,
                ),
              }
            : p,
        ),
      };

    case 'START_ADD_PREFIX':
      return { ...state, addingPrefix: true, newPrefixInput: '' };

    case 'CONFIRM_ADD_PREFIX':
      if (!action.name.trim()) return { ...state, addingPrefix: false, newPrefixInput: '' };
      return {
        ...state,
        addingPrefix: false,
        newPrefixInput: '',
        prefixNodes: [
          ...state.prefixNodes,
          {
            name: action.name.trim(),
            categories: [],
            expanded: false,
            loading: false,
          },
        ],
      };

    case 'CANCEL_ADD_PREFIX':
      return { ...state, addingPrefix: false, newPrefixInput: '' };

    case 'SET_NEW_PREFIX_INPUT':
      return { ...state, newPrefixInput: action.value };

    case 'REMOVE_KEY': {
      const [keyPrefix, keyCategory] = action.key.split(':');
      return {
        ...state,
        prefixNodes: state.prefixNodes.map((p) =>
          p.name === keyPrefix
            ? {
                ...p,
                categories: p.categories.map((c) =>
                  c.name === keyCategory
                    ? { ...c, keys: c.keys.filter((k) => k !== action.key) }
                    : c,
                ),
              }
            : p,
        ),
      };
    }

    case 'ADD_KEY': {
      const [keyPrefix, keyCategory] = action.key.split(':');
      return {
        ...state,
        prefixNodes: state.prefixNodes.map((p) =>
          p.name === keyPrefix
            ? {
                ...p,
                categories: p.categories.map((c) =>
                  c.name === keyCategory && c.expanded
                    ? { ...c, keys: [...c.keys, action.key] }
                    : c,
                ),
              }
            : p,
        ),
      };
    }

    default:
      return state;
  }
}

export function KeyList({ selectedKey, deletedKey, createdKey, onKeySelected, onCreate }: KeyListProps) {
  const [state, dispatch] = useReducer(treeReducer, initialState);
  const newPrefixInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    dispatch({ type: 'SET_LOADING_PREFIXES', loading: true });
    getStorePrefixes().then((prefixes) => {
      dispatch({ type: 'SET_PREFIXES', prefixes });
    });
  }, []);

  useEffect(() => {
    if (deletedKey) {
      dispatch({ type: 'REMOVE_KEY', key: deletedKey });
    }
  }, [deletedKey]);

  useEffect(() => {
    if (createdKey) {
      dispatch({ type: 'ADD_KEY', key: createdKey });
    }
  }, [createdKey]);

  function togglePrefix(prefix: string) {
    const node = state.prefixNodes.find((p) => p.name === prefix);
    if (!node) return;
    dispatch({ type: 'TOGGLE_PREFIX', prefix });
    if (!node.expanded && node.categories.length === 0) {
      getStoreCategories(prefix).then((categories) => {
        dispatch({ type: 'SET_CATEGORIES', prefix, categories });
      });
    }
  }

  function toggleCategory(prefix: string, category: string) {
    const prefixNode = state.prefixNodes.find((p) => p.name === prefix);
    const catNode = prefixNode?.categories.find((c) => c.name === category);
    if (!catNode) return;
    dispatch({ type: 'TOGGLE_CATEGORY', prefix, category });
    if (!catNode.expanded && catNode.keys.length === 0) {
      getStoreKeys(prefix, category).then((keys) => {
        dispatch({ type: 'SET_KEYS', prefix, category, keys });
      });
    }
  }

  function handleAddPrefixClick() {
    dispatch({ type: 'START_ADD_PREFIX' });
    setTimeout(() => newPrefixInputRef.current?.focus(), 0);
  }

  function handleConfirmAddPrefix() {
    dispatch({ type: 'CONFIRM_ADD_PREFIX', name: state.newPrefixInput });
  }

  function handlePrefixInputKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') handleConfirmAddPrefix();
    if (e.key === 'Escape') dispatch({ type: 'CANCEL_ADD_PREFIX' });
  }

  return (
    <div className="flex flex-col gap-1 p-2">
      {state.loadingPrefixes && (
        <div className="flex flex-col gap-2 p-2">
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-6 w-5/6" />
        </div>
      )}

      {state.prefixNodes.map((prefixNode) => (
        <div key={prefixNode.name}>
          <Button
            variant="ghost"
            className={TREE_ROW}
            aria-expanded={prefixNode.expanded}
            onClick={() => togglePrefix(prefixNode.name)}
          >
            {prefixNode.expanded ? (
              <ChevronDown aria-hidden />
            ) : (
              <ChevronRight aria-hidden />
            )}
            <Server aria-hidden />
            <span className="truncate">{prefixNode.name}</span>
          </Button>

          {prefixNode.expanded && (
            <div className="ml-4">
              {prefixNode.loading && <Skeleton className="m-2 h-4 w-3/4" />}

              {prefixNode.categories.map((catNode) => (
                <div key={catNode.name}>
                  <div className="flex items-center">
                    <Button
                      variant="ghost"
                      className={`${TREE_ROW} min-w-0 flex-1`}
                      aria-expanded={catNode.expanded}
                      onClick={() => toggleCategory(prefixNode.name, catNode.name)}
                    >
                      {catNode.expanded ? (
                        <ChevronDown aria-hidden />
                      ) : (
                        <ChevronRight aria-hidden />
                      )}
                      <Folder aria-hidden />
                      <span className="truncate">{catNode.name}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11 md:size-8"
                      aria-label={`New entry in ${catNode.name}`}
                      onClick={() =>
                        onCreate({ prefix: prefixNode.name, category: catNode.name })
                      }
                    >
                      <Plus aria-hidden />
                    </Button>
                  </div>

                  {catNode.expanded && (
                    <div className="ml-4">
                      {catNode.loading && <Skeleton className="m-2 h-4 w-1/2" />}

                      {catNode.keys.map((keyName) => {
                        const displayName = keyName.split(':').pop() ?? keyName;
                        return (
                          <Button
                            key={keyName}
                            variant="ghost"
                            className={`${TREE_ROW} ${
                              selectedKey === keyName ? 'bg-accent' : ''
                            }`}
                            aria-current={selectedKey === keyName || undefined}
                            onClick={() => onKeySelected(keyName)}
                          >
                            <Key aria-hidden />
                            <span className="truncate">{displayName}</span>
                          </Button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <Separator className="my-0.5" />
        </div>
      ))}

      {state.addingPrefix && (
        <div className="px-2 py-1">
          <Input
            ref={newPrefixInputRef}
            data-testid="new-prefix-input"
            value={state.newPrefixInput}
            onChange={(e) =>
              dispatch({ type: 'SET_NEW_PREFIX_INPUT', value: e.target.value })
            }
            onKeyDown={handlePrefixInputKeyDown}
            onBlur={handleConfirmAddPrefix}
            placeholder="Prefix name..."
          />
        </div>
      )}

      <Button
        variant="ghost"
        data-testid="add-prefix-button"
        className={`${TREE_ROW} text-muted-foreground`}
        onClick={handleAddPrefixClick}
      >
        <Plus aria-hidden />
        <span>Add prefix</span>
      </Button>
    </div>
  );
}

