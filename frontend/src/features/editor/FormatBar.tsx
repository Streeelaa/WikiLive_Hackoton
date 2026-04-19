import type { Editor } from '@tiptap/react';
import s from './FormatBar.module.css';

interface FormatBarProps {
  editor: Editor;
  onOpenSheetSelector?: () => void;
}

export default function FormatBar({ editor, onOpenSheetSelector }: FormatBarProps) {
  const insertLiveSheet = () => {
    if (onOpenSheetSelector) {
      onOpenSheetSelector();
    } else {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'liveSheet',
          attrs: { sheetId: '', viewType: 'grid' },
        })
        .run();
    }
  };

  const insertCellPointer = () => {
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'cellPointer',
        attrs: {
          sheetId: '',
          rowId: '',
          columnId: '',
          displayValue: 'Ячейка',
        },
      })
      .run();
  };

  const insertInternalLink = () => {
    editor.chain().focus().insertContent('[[').run();
  };

  return (
    <div className={s.fmtBar}>
      <div className={s.fmtGroup}>
        <button
          className={`${s.fmtBtn} ${editor.isActive('bold') ? s.active : ''}`}
          onClick={() => editor.chain().focus().toggleBold().run()}
          title="Жирный (Ctrl+B)"
        >
          <strong>B</strong>
        </button>
        <button
          className={`${s.fmtBtn} ${editor.isActive('italic') ? s.active : ''}`}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          title="Курсив (Ctrl+I)"
        >
          <em>I</em>
        </button>
        <button
          className={`${s.fmtBtn} ${editor.isActive('underline') ? s.active : ''}`}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          title="Подчёркнутый (Ctrl+U)"
        >
          <u>U</u>
        </button>
        <button
          className={`${s.fmtBtn} ${editor.isActive('strike') ? s.active : ''}`}
          onClick={() => editor.chain().focus().toggleStrike().run()}
          title="Зачёркнутый (Ctrl+Shift+X)"
        >
          <s>S</s>
        </button>
      </div>

      <div className={s.fmtDivider} />

      <div className={s.fmtGroup}>
        <button
          className={`${s.fmtBtn} ${editor.isActive('heading', { level: 1 }) ? s.active : ''}`}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          title="Заголовок 1"
        >
          H1
        </button>
        <button
          className={`${s.fmtBtn} ${editor.isActive('heading', { level: 2 }) ? s.active : ''}`}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          title="Заголовок 2"
        >
          H2
        </button>
        <button
          className={`${s.fmtBtn} ${editor.isActive('heading', { level: 3 }) ? s.active : ''}`}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          title="Заголовок 3"
        >
          H3
        </button>
      </div>

      <div className={s.fmtDivider} />

      <div className={s.fmtGroup}>
        <button
          className={`${s.fmtBtn} ${editor.isActive('bulletList') ? s.active : ''}`}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          title="Маркированный список"
        >
          <span className={s.fmtIcon}>{'\u2022'}</span>
        </button>
        <button
          className={`${s.fmtBtn} ${editor.isActive('orderedList') ? s.active : ''}`}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          title="Нумерованный список"
        >
          <span className={s.fmtIcon}>1.</span>
        </button>
        <button
          className={`${s.fmtBtn} ${editor.isActive('codeBlock') ? s.active : ''}`}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          title="Блок кода"
        >
          <span className={s.fmtIcon}>&lt;/&gt;</span>
        </button>
      </div>

      <div className={s.fmtDivider} />

      <div className={s.fmtGroup}>
        <button
          className={`${s.fmtBtn} ${s.fmtInsert}`}
          onClick={insertLiveSheet}
          title="Вставить таблицу"
        >
          <span className={s.fmtIcon}>{'\u2637'}</span>
          <span className={s.fmtLabel}>Таблица</span>
        </button>
        <button
          className={`${s.fmtBtn} ${s.fmtInsert}`}
          onClick={insertCellPointer}
          title="Вставить ссылку на ячейку"
        >
          <span className={s.fmtIcon}>{'\u29C9'}</span>
          <span className={s.fmtLabel}>Ячейка</span>
        </button>
        <button
          className={`${s.fmtBtn} ${s.fmtInsert}`}
          onClick={insertInternalLink}
          title="Вставить wiki-ссылку"
        >
          <span className={s.fmtIcon}>{'\u{1F517}'}</span>
          <span className={s.fmtLabel}>Ссылка</span>
        </button>
      </div>
    </div>
  );
}
