import { useState, useEffect, useRef, useCallback } from 'react';
import s from './CommandPalette.module.css';

interface CommandPaletteProps {
  position: { top: number; left: number };
  filter: string;
  onSelect: (entryId: string) => void;
  onClose: () => void;
}

interface PaletteEntry {
  id: string;
  label: string;
  description: string;
  icon: string;
  category: string;
  aliases?: string[];
}

const ENTRIES: PaletteEntry[] = [
  {
    id: 'table',
    label: 'Таблица',
    description: 'Встроить живую таблицу',
    icon: '\u2637',
    category: 'Встраивание',
    aliases: ['table', 'tables', 'таблица', 'таблицы', 'таблицу'],
  },
  {
    id: 'cell-pointer',
    label: 'Ссылка на ячейку',
    description: 'Вставить значение ячейки',
    icon: '\u29C9',
    category: 'Встраивание',
    aliases: ['cell-pointer', 'ячейка', 'ссылка'],
  },
  {
    id: 'expression',
    label: 'Формула',
    description: 'Вставить вычисляемую формулу',
    icon: 'fx',
    category: 'Встраивание',
    aliases: ['expression', 'формула'],
  },
  {
    id: 'data-view',
    label: 'Запрос',
    description: 'Динамический запрос к таблице',
    icon: '\u{1F50D}',
    category: 'Встраивание',
    aliases: ['data-view', 'запрос'],
  },
  {
    id: 'chart',
    label: 'Диаграмма',
    description: 'Вставить визуализацию',
    icon: '\u{1F4CA}',
    category: 'Встраивание',
    aliases: ['chart', 'диаграмма', 'график'],
  },
  {
    id: 'form',
    label: 'Форма',
    description: 'Встроить форму ввода',
    icon: '\u{1F4CB}',
    category: 'Встраивание',
    aliases: ['form', 'форма'],
  },
  {
    id: 'media-embed',
    label: 'Embed',
    description: 'YouTube, Google Docs, Figma, Miro',
    icon: '\u{1F310}',
    category: 'Встраивание',
    aliases: ['media-embed', 'встроить', 'вставить'],
  },
  {
    id: 'internal-link',
    label: 'Wiki-ссылка',
    description: 'Ссылка на другую страницу',
    icon: '\u{1F517}',
    category: 'Контент',
    aliases: ['internal-link', 'вики', 'ссылка'],
  },
  {
    id: 'blueprint',
    label: 'Шаблон',
    description: 'Вставить из шаблона',
    icon: '\u{1F4C4}',
    category: 'Контент',
    aliases: ['blueprint', 'шаблон'],
  },
  {
    id: 'heading1',
    label: 'Заголовок 1',
    description: 'Крупный заголовок',
    icon: 'H1',
    category: 'Форматирование',
    aliases: ['heading1', 'h1', 'заголовок1', 'заголовок'],
  },
  {
    id: 'heading2',
    label: 'Заголовок 2',
    description: 'Средний заголовок',
    icon: 'H2',
    category: 'Форматирование',
    aliases: ['heading2', 'h2', 'заголовок2'],
  },
  {
    id: 'heading3',
    label: 'Заголовок 3',
    description: 'Малый заголовок',
    icon: 'H3',
    category: 'Форматирование',
    aliases: ['heading3', 'h3', 'заголовок3'],
  },
  {
    id: 'bullet-list',
    label: 'Маркированный список',
    description: 'Ненумерованный список',
    icon: '\u2022',
    category: 'Форматирование',
    aliases: ['bullet-list', 'список', 'маркированный'],
  },
  {
    id: 'ordered-list',
    label: 'Нумерованный список',
    description: 'Список с номерами',
    icon: '1.',
    category: 'Форматирование',
    aliases: ['ordered-list', 'нумерованный'],
  },
  {
    id: 'code-block',
    label: 'Блок кода',
    description: 'Код с подсветкой синтаксиса',
    icon: '</>',
    category: 'Форматирование',
    aliases: ['code-block', 'code', 'код'],
  },
  {
    id: 'quote',
    label: 'Цитата',
    description: 'Блок цитаты',
    icon: '\u201C',
    category: 'Форматирование',
    aliases: ['quote', 'цитата'],
  },
  {
    id: 'divider',
    label: 'Разделитель',
    description: 'Горизонтальная линия',
    icon: '\u2015',
    category: 'Форматирование',
    aliases: ['divider', 'разделитель', 'линия'],
  },
  {
    id: 'ai',
    label: 'AI-ассистент',
    description: 'Сгенерировать, улучшить или суммировать текст',
    icon: '\u{1F916}',
    category: 'Инструменты',
    aliases: ['ai', 'аи', 'ассистент', 'помощник'],
  },
];

export default function CommandPalette({ position, filter, onSelect, onClose }: CommandPaletteProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const matched = ENTRIES.filter(
    (entry) =>
      entry.label.toLowerCase().includes(filter.toLowerCase()) ||
      entry.description.toLowerCase().includes(filter.toLowerCase()) ||
      entry.category.toLowerCase().includes(filter.toLowerCase()) ||
      entry.id.toLowerCase().includes(filter.toLowerCase()) ||
      (entry.aliases && entry.aliases.some((a) => a.toLowerCase().includes(filter.toLowerCase())))
  );

  /* group by category */
  const grouped = matched.reduce<Record<string, PaletteEntry[]>>((acc, entry) => {
    if (!acc[entry.category]) acc[entry.category] = [];
    acc[entry.category].push(entry);
    return acc;
  }, {});

  /* reset on filter change */
  useEffect(() => {
    setActiveIdx(0);
  }, [filter]);

  /* scroll active into view */
  useEffect(() => {
    const el = rowRefs.current.get(activeIdx);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  /* keyboard nav */
  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setActiveIdx((prev) => Math.min(prev + 1, matched.length - 1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setActiveIdx((prev) => Math.max(prev - 1, 0));
          break;
        case 'Enter':
          e.preventDefault();
          if (matched[activeIdx]) onSelect(matched[activeIdx].id);
          break;
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
      }
    },
    [matched, activeIdx, onSelect, onClose],
  );

  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onKeyDown]);

  /* click outside */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  if (matched.length === 0) {
    return (
      <div className={s.cmdPanel} ref={panelRef} style={{ top: position.top, left: position.left }}>
        <div className={s.cmdEmpty}>Команды не найдены</div>
      </div>
    );
  }

  let flatIdx = 0;

  return (
    <div className={s.cmdPanel} ref={panelRef} style={{ top: position.top, left: position.left }}>
      <div className={s.cmdHeader}>Команды</div>
      {Object.entries(grouped).map(([category, entries]) => (
        <div key={category} className={s.cmdGroup}>
          <div className={s.cmdCategory}>{category}</div>
          {entries.map((entry) => {
            const idx = flatIdx++;
            return (
              <button
                key={entry.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(idx, el);
                }}
                className={`${s.cmdRow} ${idx === activeIdx ? s.selected : ''}`}
                onClick={() => onSelect(entry.id)}
                onMouseEnter={() => setActiveIdx(idx)}
              >
                <span className={s.cmdIcon}>{entry.icon}</span>
                <div className={s.cmdText}>
                  <span className={s.cmdLabel}>{entry.label}</span>
                  <span className={s.cmdDesc}>{entry.description}</span>
                </div>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
