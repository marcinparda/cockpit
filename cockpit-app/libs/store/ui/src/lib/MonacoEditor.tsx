import { useImperativeHandle, useRef, type Ref } from 'react';
import Editor from '@monaco-editor/react';
import type * as monaco from 'monaco-editor/esm/vs/editor/editor.api';

export interface MonacoEditorRef {
  getValue(): string;
}

interface MonacoEditorProps {
  value: string;
  readOnly: boolean;
  onChange?: (value: string) => void;
  ref?: Ref<MonacoEditorRef>;
}

/** JSON editor; `ref.getValue()` reads the current, possibly unsaved text. */
export function MonacoEditor({
  value,
  readOnly,
  onChange,
  ref,
}: MonacoEditorProps) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  useImperativeHandle(ref, () => ({
    getValue: () => editorRef.current?.getValue() ?? '',
  }));

  function handleMount(editor: monaco.editor.IStandaloneCodeEditor) {
    editorRef.current = editor;
  }

  return (
    <Editor
      value={value}
      language="json"
      theme="vs-dark"
      options={{
        readOnly,
        minimap: { enabled: false },
        wordWrap: 'on',
      }}
      onMount={handleMount}
      onChange={(next) => onChange?.(next ?? '')}
    />
  );
}
