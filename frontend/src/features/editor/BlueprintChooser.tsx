import { useState } from 'react';
import s from './BlueprintChooser.module.css';

interface BlueprintChooserProps {
  onSelect: (content: Record<string, unknown>) => void;
  onClose: () => void;
}

interface BlueprintDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  content: Record<string, unknown>;
}

const BLUEPRINTS: BlueprintDef[] = [
  {
    id: 'meeting-notes',
    name: '\u0417\u0430\u043C\u0435\u0442\u043A\u0438 \u0432\u0441\u0442\u0440\u0435\u0447\u0438',
    description: '\u041F\u043E\u0432\u0435\u0441\u0442\u043A\u0430, \u0443\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u0438, \u0437\u0430\u0434\u0430\u0447\u0438',
    icon: '\uD83D\uDCCB',
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: '\u0417\u0430\u043C\u0435\u0442\u043A\u0438 \u0432\u0441\u0442\u0440\u0435\u0447\u0438' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0414\u0430\u0442\u0430 \u0438 \u0443\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u0438' }] },
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: '\u0414\u0430\u0442\u0430: ' }, { type: 'text', text: new Date().toLocaleDateString('ru-RU') }] },
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: '\u0423\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u0438: ' }, { type: 'text', text: '' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u041F\u043E\u0432\u0435\u0441\u0442\u043A\u0430' }] },
        { type: 'bulletList', content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '\u0422\u0435\u043C\u0430 1' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '\u0422\u0435\u043C\u0430 2' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '\u0422\u0435\u043C\u0430 3' }] }] },
        ] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u041E\u0431\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u0435' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0417\u0430\u0434\u0430\u0447\u0438' }] },
        { type: 'bulletList', content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '[ ] \u0417\u0430\u0434\u0430\u0447\u0430 1 \u2014 @\u043E\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043D\u043D\u044B\u0439' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '[ ] \u0417\u0430\u0434\u0430\u0447\u0430 2 \u2014 @\u043E\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043D\u043D\u044B\u0439' }] }] },
        ] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0435 \u0448\u0430\u0433\u0438' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '' }] },
      ],
    },
  },
  {
    id: 'technical-spec',
    name: '\u0422\u0435\u0445\u043D\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u0441\u043F\u0435\u0446\u0438\u0444\u0438\u043A\u0430\u0446\u0438\u044F',
    description: '\u041F\u0440\u043E\u0431\u043B\u0435\u043C\u0430, \u0440\u0435\u0448\u0435\u043D\u0438\u0435, \u0430\u0440\u0445\u0438\u0442\u0435\u043A\u0442\u0443\u0440\u0430, API',
    icon: '\uD83D\uDEE0\uFE0F',
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: '\u0422\u0435\u0445\u043D\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u0441\u043F\u0435\u0446\u0438\u0444\u0438\u043A\u0430\u0446\u0438\u044F' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u041E\u0431\u0437\u043E\u0440' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '\u041A\u0440\u0430\u0442\u043A\u043E\u0435 \u043E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 \u0444\u0443\u043D\u043A\u0446\u0438\u0438 \u0438\u043B\u0438 \u0441\u0438\u0441\u0442\u0435\u043C\u044B.' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u041F\u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430 \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u044B' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u041F\u0440\u0435\u0434\u043B\u0430\u0433\u0430\u0435\u043C\u043E\u0435 \u0440\u0435\u0448\u0435\u043D\u0438\u0435' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0410\u0440\u0445\u0438\u0442\u0435\u043A\u0442\u0443\u0440\u0430' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 \u043A\u043E\u043C\u043F\u043E\u043D\u0435\u043D\u0442\u043E\u0432, \u043F\u043E\u0442\u043E\u043A\u043E\u0432 \u0434\u0430\u043D\u043D\u044B\u0445 \u0438 \u0437\u0430\u0432\u0438\u0441\u0438\u043C\u043E\u0441\u0442\u0435\u0439.' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0414\u0438\u0437\u0430\u0439\u043D API' }] },
        { type: 'codeBlock', attrs: { language: 'text' }, content: [{ type: 'text', text: 'GET /api/resource\nPOST /api/resource\nPATCH /api/resource/:id\nDELETE /api/resource/:id' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u041C\u043E\u0434\u0435\u043B\u044C \u0434\u0430\u043D\u043D\u044B\u0445' }] },
        { type: 'codeBlock', attrs: { language: 'sql' }, content: [{ type: 'text', text: 'CREATE TABLE resource (\n  id UUID PRIMARY KEY,\n  name TEXT NOT NULL,\n  created_at TIMESTAMPTZ DEFAULT now()\n);' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0420\u0438\u0441\u043A\u0438 \u0438 \u043C\u0435\u0440\u044B' }] },
        { type: 'bulletList', content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '\u0420\u0438\u0441\u043A 1 \u2014 \u041C\u0435\u0440\u0430' }] }] },
        ] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0421\u0440\u043E\u043A\u0438' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '' }] },
      ],
    },
  },
  {
    id: 'sprint-review',
    name: '\u041E\u0431\u0437\u043E\u0440 \u0441\u043F\u0440\u0438\u043D\u0442\u0430',
    description: '\u0426\u0435\u043B\u0438, \u0438\u0442\u043E\u0433\u0438, \u0434\u0435\u043C\u043E, \u0440\u0435\u0442\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0438\u0432\u0430',
    icon: '\uD83C\uDFC3',
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: '\u041E\u0431\u0437\u043E\u0440 \u0441\u043F\u0440\u0438\u043D\u0442\u0430' }] },
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: '\u0421\u043F\u0440\u0438\u043D\u0442: ' }, { type: 'text', text: '#N' }] },
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: '\u041F\u0435\u0440\u0438\u043E\u0434: ' }, { type: 'text', text: '' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0426\u0435\u043B\u0438 \u0441\u043F\u0440\u0438\u043D\u0442\u0430' }] },
        { type: 'bulletList', content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '\u0426\u0435\u043B\u044C 1' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '\u0426\u0435\u043B\u044C 2' }] }] },
        ] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0412\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043E' }] },
        { type: 'bulletList', content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '[x] \u0424\u0438\u0447\u0430 / \u0437\u0430\u0434\u0430\u0447\u0430' }] }] },
        ] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u041D\u0435 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u043E / \u041F\u0435\u0440\u0435\u043D\u0435\u0441\u0435\u043D\u043E' }] },
        { type: 'bulletList', content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '[ ] \u0417\u0430\u0434\u0430\u0447\u0430 \u2014 \u043F\u0440\u0438\u0447\u0438\u043D\u0430' }] }] },
        ] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0417\u0430\u043C\u0435\u0442\u043A\u0438 \u043A \u0434\u0435\u043C\u043E' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0420\u0435\u0442\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0438\u0432\u0430' }] },
        { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: '\u0427\u0442\u043E \u043F\u0440\u043E\u0448\u043B\u043E \u0445\u043E\u0440\u043E\u0448\u043E' }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '' }] }] }] },
        { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: '\u0427\u0442\u043E \u0443\u043B\u0443\u0447\u0448\u0438\u0442\u044C' }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '' }] }] }] },
      ],
    },
  },
  {
    id: 'knowledge-base',
    name: '\u0411\u0430\u0437\u0430 \u0437\u043D\u0430\u043D\u0438\u0439',
    description: '\u0421\u0442\u0430\u0442\u044C\u044F \u0441 \u0440\u0430\u0437\u0434\u0435\u043B\u0430\u043C\u0438 \u0438 \u0441\u0441\u044B\u043B\u043A\u0430\u043C\u0438',
    icon: '\uD83D\uDCDA',
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: '\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0441\u0442\u0430\u0442\u044C\u0438' }] },
        { type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'italic' }], text: '\u041A\u0440\u0430\u0442\u043A\u043E\u0435 \u0441\u043E\u0434\u0435\u0440\u0436\u0430\u043D\u0438\u0435 \u0441\u0442\u0430\u0442\u044C\u0438 \u0434\u043B\u044F \u0431\u044B\u0441\u0442\u0440\u043E\u0433\u043E \u043E\u0437\u043D\u0430\u043A\u043E\u043C\u043B\u0435\u043D\u0438\u044F.' }] }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0412\u0432\u0435\u0434\u0435\u043D\u0438\u0435' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '\u041A\u043E\u043D\u0442\u0435\u043A\u0441\u0442 \u0438 \u043F\u0440\u0435\u0434\u043F\u043E\u0441\u044B\u043B\u043A\u0438.' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u041A\u043B\u044E\u0447\u0435\u0432\u044B\u0435 \u043F\u043E\u043D\u044F\u0442\u0438\u044F' }] },
        { type: 'bulletList', content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: '\u041F\u043E\u043D\u044F\u0442\u0438\u0435 1' }, { type: 'text', text: ' \u2014 \u043E\u043F\u0440\u0435\u0434\u0435\u043B\u0435\u043D\u0438\u0435' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: '\u041F\u043E\u043D\u044F\u0442\u0438\u0435 2' }, { type: 'text', text: ' \u2014 \u043E\u043F\u0440\u0435\u0434\u0435\u043B\u0435\u043D\u0438\u0435' }] }] },
        ] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u043E\u0441\u0442\u0438' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u041F\u0440\u0438\u043C\u0435\u0440\u044B' }] },
        { type: 'codeBlock', attrs: { language: 'text' }, content: [{ type: 'text', text: '// \u041F\u0440\u0438\u043C\u0435\u0440 \u043A\u043E\u0434\u0430 \u0438\u043B\u0438 \u043A\u043E\u043D\u0444\u0438\u0433\u0443\u0440\u0430\u0446\u0438\u0438' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0427\u0430\u0441\u0442\u044B\u0435 \u0432\u043E\u043F\u0440\u043E\u0441\u044B' }] },
        { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: '\u0412\u043E\u043F\u0440\u043E\u0441 1?' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '\u041E\u0442\u0432\u0435\u0442.' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '\u0421\u0432\u044F\u0437\u0430\u043D\u043D\u044B\u0435 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u044B' }] },
        { type: 'bulletList', content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '[[\u0421\u0432\u044F\u0437\u0430\u043D\u043D\u0430\u044F \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0430 1]]' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '[[\u0421\u0432\u044F\u0437\u0430\u043D\u043D\u0430\u044F \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0430 2]]' }] }] },
        ] },
      ],
    },
  },
];

export default function BlueprintChooser({ onSelect, onClose }: BlueprintChooserProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <div className={s.overlay} onClick={onClose}>
      <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
        <div className={s.header}>
          <h3 className={s.title}>{'\u0412\u044B\u0431\u0440\u0430\u0442\u044C \u0448\u0430\u0431\u043B\u043E\u043D'}</h3>
          <button className={s.close} onClick={onClose}>&times;</button>
        </div>

        <div className={s.grid}>
          {BLUEPRINTS.map((bp) => (
            <button
              key={bp.id}
              className={`${s.card} ${hoveredId === bp.id ? s.cardHovered : ''}`}
              onClick={() => { onSelect(bp.content); onClose(); }}
              onMouseEnter={() => setHoveredId(bp.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              <span className={s.cardIcon}>{bp.icon}</span>
              <span className={s.cardName}>{bp.name}</span>
              <span className={s.cardDesc}>{bp.description}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
