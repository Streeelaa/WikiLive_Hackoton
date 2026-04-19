import { useEffect, useMemo, useCallback, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { useAtomValue, useSetAtom } from 'jotai';

import FormatBar from './FormatBar';
import CommandPalette from './CommandPalette';
import LinkSuggest from './LinkSuggest';
import SheetSelector from './SheetSelector';
import AssistantPanel from './AssistantPanel';
import BlueprintChooser from './BlueprintChooser';

import { LiveSheetNode } from './extensions/LiveSheet';
import { CellPointerNode } from './extensions/CellPointer';
import { ExpressionNode } from './extensions/Expression';
import { DataViewNode } from './extensions/DataView';
import { InternalLinkNode } from './extensions/InternalLink';
import { MediaEmbedNode } from './extensions/MediaEmbed';
import { AnnotationMark } from './extensions/Annotation';

import useDocLoader from '../../shared/hooks/useDocLoader';
import useDraftSync from '../../shared/hooks/useDraftSync';
import {
  setActiveDocIdAtom,
  setEditorRefAtom,
} from '../../shared/atoms/documentAtoms';
import {
  selfAtom,
  upsertParticipantAtom,
} from '../../shared/atoms/presenceAtoms';

import s from './EditorWorkspace.module.css';

export default function EditorWorkspace() {
  const { docId } = useParams<{ docId: string }>();
  const resolvedId = docId || 'home';

  const { doc, loading, saving, persistDoc } = useDocLoader(resolvedId);
  const self = useAtomValue(selfAtom);
  const upsertParticipant = useSetAtom(upsertParticipantAtom);
  const setActiveDoc = useSetAtom(setActiveDocIdAtom);
  const setEditorAtom = useSetAtom(setEditorRefAtom);

  const [cmdMenuOpen, setCmdMenuOpen] = useState(false);
  const [cmdMenuPos, setCmdMenuPos] = useState({ top: 0, left: 0 });
  const [cmdFilter, setCmdFilter] = useState('');
  const [cmdRange, setCmdRange] = useState<{ from: number; to: number } | null>(null);

  const [ilinkOpen, setIlinkOpen] = useState(false);
  const [ilinkPos, setIlinkPos] = useState({ top: 0, left: 0 });
  const [ilinkFilter, setIlinkFilter] = useState('');
  const [ilinkRange, setIlinkRange] = useState<{ from: number; to: number } | null>(null);

  const [sheetSelectorOpen, setSheetSelectorOpen] = useState(false);
  const [sheetSelectorRange, setSheetSelectorRange] = useState<{ from: number; to: number } | null>(null);
  const [assistOpen, setAssistOpen] = useState(false);
  const [blueprintOpen, setBlueprintOpen] = useState(false);
  const [persistStatus, setPersistStatus] = useState<'saved' | 'saving' | 'draft'>('saved');
  const editorRef = useRef<any>(null);
  const workspacePaperRef = useRef<HTMLDivElement | null>(null);

  const { ydoc, provider } = useMemo(() => {
    const yDoc = new Y.Doc();
    const wsUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`;
    const wsProvider = new WebsocketProvider(wsUrl, `doc-${resolvedId}`, yDoc);
    return { ydoc: yDoc, provider: wsProvider };
  }, [resolvedId]);

  useEffect(() => {
    return () => {
      provider.disconnect();
      ydoc.destroy();
    };
  }, [provider, ydoc]);

  useEffect(() => {
    setActiveDoc(resolvedId);
  }, [resolvedId, setActiveDoc]);

  useEffect(() => {
    if (saving) {
      setPersistStatus('saving');
      return;
    }

    setPersistStatus((current) => (current === 'saving' ? 'saved' : current));
  }, [saving]);

  const resolveFloatingPosition = useCallback(
    (coords: { top: number; left: number; bottom: number }, panelWidth: number) => {
      const paperRect = workspacePaperRef.current?.getBoundingClientRect();
      const scrollTop = workspacePaperRef.current?.scrollTop || 0;
      const scrollLeft = workspacePaperRef.current?.scrollLeft || 0;
      if (!paperRect) {
        return { top: coords.bottom + 8, left: coords.left };
      }

      const maxLeft = Math.max(16, paperRect.width - panelWidth - 20);
      const left = Math.min(Math.max(coords.left - paperRect.left + scrollLeft, 16), maxLeft + scrollLeft);
      const top = Math.max(coords.bottom - paperRect.top + scrollTop + 10, 16);

      return { top, left };
    },
    [],
  );

  const { syncContent } = useDraftSync({
    pageId: resolvedId,
    getContent: useCallback(() => {
      if (!editorRef.current) return null;
      return JSON.stringify(editorRef.current.getJSON());
    }, []),
  });

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ history: false }),
        Placeholder.configure({
          placeholder: 'Начните писать или нажмите "/" для команд...',
        }),
        Collaboration.configure({ document: ydoc }),
        CollaborationCursor.configure({
          provider,
          user: self
            ? { name: self.name, color: self.color }
            : { name: 'Anonymous', color: '#999999' },
        }),
        LiveSheetNode,
        CellPointerNode,
        ExpressionNode,
        DataViewNode,
        InternalLinkNode,
        MediaEmbedNode,
        AnnotationMark,
        Underline,
      ],
      editorProps: {
        attributes: { class: s.workspaceContent },
        handleKeyDown: (_view, event) => {
          if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key === 's') {
            event.preventDefault();
            void handlePersist();
            return true;
          }
          if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'A') {
            event.preventDefault();
            setAssistOpen(true);
            return true;
          }
          if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key === 'u') {
            event.preventDefault();
            editorRef.current?.chain().focus().toggleUnderline().run();
            return true;
          }
          if ((event.ctrlKey || event.metaKey) && event.shiftKey && (event.key === 'X' || event.key === 'x')) {
            event.preventDefault();
            editorRef.current?.chain().focus().toggleStrike().run();
            return true;
          }
          if (event.key === 'Tab') {
            event.preventDefault();
            const ed = editorRef.current;
            if (!ed) return true;
            if (ed.isActive('listItem')) {
              if (event.shiftKey) {
                ed.chain().focus().liftListItem('listItem').run();
              } else {
                ed.chain().focus().sinkListItem('listItem').run();
              }
            } else {
              ed.chain().focus().insertContent('\t').run();
            }
            return true;
          }
          return false;
        },
      },
      onUpdate: ({ editor: ed }) => {
        const { from, to } = ed.state.selection;
        const textBefore = ed.state.doc.textBetween(Math.max(0, from - 50), from, '\n');

        const cmdMatch = textBefore.match(/\/([a-zA-Zа-яёА-ЯЁ0-9-]*)$/);
        if (cmdMatch) {
          const coords = ed.view.coordsAtPos(from);
          setCmdMenuOpen(true);
          setCmdMenuPos(resolveFloatingPosition(coords, 320));
          setCmdFilter(cmdMatch[1]);
          setCmdRange({ from: from - cmdMatch[0].length, to });
        } else if (cmdMenuOpen) {
          setCmdMenuOpen(false);
        }

        const ilMatch = textBefore.match(/\[\[([^\]]*?)$/);
        if (ilMatch) {
          const coords = ed.view.coordsAtPos(from);
          setIlinkOpen(true);
          setIlinkPos(resolveFloatingPosition(coords, 300));
          setIlinkFilter(ilMatch[1]);
          setIlinkRange({ from: from - ilMatch[0].length, to });
        } else if (ilinkOpen) {
          setIlinkOpen(false);
        }

        if (self) {
          upsertParticipant({
            ...self,
            cursor: { anchor: from, head: to },
            lastSeen: Date.now(),
          });
        }

        syncContent();
        setPersistStatus('draft');
      },
    },
    [ydoc, provider, resolvedId, self, resolveFloatingPosition],
  );

  const handlePersist = useCallback(async () => {
    if (!editor || !doc) return;
    const content = JSON.stringify(editor.getJSON());
    setPersistStatus('saving');

    try {
      await persistDoc({ content });
      setPersistStatus('saved');
    } catch {
      setPersistStatus('draft');
    }
  }, [editor, doc, persistDoc]);

  editorRef.current = editor;

  useEffect(() => {
    if (editor) setEditorAtom(editor);
    return () => setEditorAtom(null);
  }, [editor, setEditorAtom]);

  const handleCmdSelect = useCallback(
    (entryId: string) => {
      if (!editor || !cmdRange) return;
      editor.chain().focus().deleteRange(cmdRange).run();

      switch (entryId) {
        case 'table':
          setSheetSelectorRange(null);
          setSheetSelectorOpen(true);
          break;
        case 'ai':
          setAssistOpen(true);
          break;
        case 'cell-pointer':
          editor
            .chain()
            .focus()
            .insertContent({
              type: 'cellPointer',
              attrs: { sheetId: '', rowId: '', columnId: '', displayValue: 'Ячейка' },
            })
            .run();
          break;
        case 'expression':
          editor
            .chain()
            .focus()
            .insertContent({
              type: 'expression',
              attrs: { expression: '', result: '' },
            })
            .run();
          break;
        case 'data-view':
          editor
            .chain()
            .focus()
            .insertContent({
              type: 'dataView',
              attrs: {
                sheetId: '',
                sheetName: '',
                filters: '[]',
                displayMode: 'table',
                limit: 10,
                columns: '[]',
              },
            })
            .run();
          break;
        case 'media-embed':
          editor
            .chain()
            .focus()
            .insertContent({
              type: 'mediaEmbed',
              attrs: { url: '', embedUrl: '', serviceName: '', serviceIcon: '', preset: '' },
            })
            .run();
          break;
        case 'chart':
          editor
            .chain()
            .focus()
            .insertContent({
              type: 'mediaEmbed',
              attrs: { url: '', embedUrl: '', serviceName: '', serviceIcon: '📊', preset: 'chart' },
            })
            .run();
          break;
        case 'form':
          editor
            .chain()
            .focus()
            .insertContent({
              type: 'mediaEmbed',
              attrs: { url: '', embedUrl: '', serviceName: '', serviceIcon: '📝', preset: 'form' },
            })
            .run();
          break;
        case 'internal-link':
          editor.chain().focus().insertContent('[[').run();
          break;
        case 'heading1':
          editor.chain().focus().toggleHeading({ level: 1 }).run();
          break;
        case 'heading2':
          editor.chain().focus().toggleHeading({ level: 2 }).run();
          break;
        case 'heading3':
          editor.chain().focus().toggleHeading({ level: 3 }).run();
          break;
        case 'bullet-list':
          editor.chain().focus().toggleBulletList().run();
          break;
        case 'ordered-list':
          editor.chain().focus().toggleOrderedList().run();
          break;
        case 'code-block':
          editor.chain().focus().toggleCodeBlock().run();
          break;
        case 'quote':
          editor.chain().focus().toggleBlockquote().run();
          break;
        case 'divider':
          editor.chain().focus().setHorizontalRule().run();
          break;
        case 'blueprint':
          setBlueprintOpen(true);
          break;
        default:
          break;
      }

      setCmdMenuOpen(false);
      setCmdFilter('');
      setCmdRange(null);
    },
    [editor, cmdRange],
  );

  const handleIlinkSelect = useCallback(
    (targetDocId: string, title: string) => {
      if (!editor || !ilinkRange) return;
      editor
        .chain()
        .focus()
        .deleteRange(ilinkRange)
        .insertContent({
          type: 'internalLink',
          attrs: { docId: targetDocId, title, slug: title.toLowerCase().replace(/\s+/g, '-') },
        })
        .run();

      setIlinkOpen(false);
      setIlinkFilter('');
      setIlinkRange(null);
    },
    [editor, ilinkRange],
  );

  const handleSheetSelect = useCallback(
    (sheetId: string, _sheetName: string) => {
      if (!editor) return;
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'liveSheet',
          attrs: { sheetId, viewType: 'grid' },
        })
        .run();
      setSheetSelectorOpen(false);
      setSheetSelectorRange(null);
    },
    [editor],
  );

  const handleAssistInsert = useCallback(
    (text: string) => {
      if (!editor) return;
      editor.chain().focus().insertContent(text).run();
    },
    [editor],
  );

  const handleBlueprintSelect = useCallback(
    (content: Record<string, unknown>) => {
      if (!editor) return;
      const nodes = (content as any).content || content;
      editor.chain().focus().insertContent(nodes).run();
      setBlueprintOpen(false);
    },
    [editor],
  );

  const getSelectedText = useCallback(() => {
    if (!editor) return '';
    const { from, to } = editor.state.selection;
    if (from === to) return '';
    return editor.state.doc.textBetween(from, to, '\n');
  }, [editor]);

  const getFullContent = useCallback(() => {
    if (!editor) return '';
    return editor.state.doc.textContent;
  }, [editor]);

  const updatedLabel = doc
    ? new Date(doc.updatedAt).toLocaleString('ru-RU', {
        day: '2-digit',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Новый документ';

  const persistLabel =
    persistStatus === 'saved'
      ? 'Сохранено'
      : persistStatus === 'saving'
        ? 'Сохранение...'
        : 'Черновик';

  if (loading) {
    return (
      <div className={s.workspaceLoading}>
        <div className={s.spinner} />
        <span>Загрузка документа...</span>
      </div>
    );
  }

  return (
    <div className={s.workspaceContainer}>
      <div className={s.workspaceTopbar}>
        <div className={s.titleBlock}>
          <h1 className={s.workspaceTitle}>{doc?.title || 'Без названия'}</h1>
          <span className={s.workspaceUpdated}>Обновлено: {updatedLabel}</span>
        </div>

        <div className={s.workspaceMeta}>
          <span className={s.persistBadge} data-status={persistStatus}>
            {persistLabel}
          </span>
          <button className={s.btnAssist} onClick={() => setAssistOpen(true)} title="AI-ассистент (Ctrl+Shift+A)">
            AI
          </button>
          <button className={s.btnPrimary} onClick={() => void handlePersist()}>
            Сохранить
          </button>
        </div>
      </div>

      {editor && (
        <div className={s.workspaceToolsShell}>
          <FormatBar editor={editor} onOpenSheetSelector={() => setSheetSelectorOpen(true)} />
        </div>
      )}

      <div className={s.workspacePaper} ref={workspacePaperRef}>
        <EditorContent editor={editor} />

        {cmdMenuOpen && (
          <CommandPalette
            position={cmdMenuPos}
            filter={cmdFilter}
            onSelect={handleCmdSelect}
            onClose={() => setCmdMenuOpen(false)}
          />
        )}

        {ilinkOpen && (
          <LinkSuggest
            position={ilinkPos}
            filter={ilinkFilter}
            onSelect={handleIlinkSelect}
            onClose={() => setIlinkOpen(false)}
          />
        )}
      </div>

      {sheetSelectorOpen && (
        <SheetSelector
          onSelect={handleSheetSelect}
          onClose={() => setSheetSelectorOpen(false)}
        />
      )}

      {assistOpen && (
        <AssistantPanel
          selectedText={getSelectedText()}
          fullContent={getFullContent()}
          onInsertText={handleAssistInsert}
          onClose={() => setAssistOpen(false)}
        />
      )}

      {blueprintOpen && (
        <BlueprintChooser
          onSelect={handleBlueprintSelect}
          onClose={() => setBlueprintOpen(false)}
        />
      )}
    </div>
  );
}
