import { useState, useCallback, useRef } from 'react';
import { summarize, enhance, buildOutline, askAssistant } from '../../shared/services/assistantClient';
import s from './AssistantPanel.module.css';

interface Utterance {
  role: 'user' | 'assistant';
  text: string;
}

interface AssistantPanelProps {
  selectedText?: string;
  fullContent?: string;
  onInsertText?: (text: string) => void;
  onClose: () => void;
}

export default function AssistantPanel({
  selectedText,
  fullContent,
  onInsertText,
  onClose,
}: AssistantPanelProps) {
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const [chatHistory, setChatHistory] = useState<Utterance[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  }, []);

  const runAction = useCallback(
    async (action: () => Promise<string>, label?: string) => {
      setLoading(true);
      setResult('');
      if (label) {
        setChatHistory((prev) => [...prev, { role: 'user', text: label }]);
      }
      try {
        const text = await action();
        setResult(text);
        setChatHistory((prev) => [...prev, { role: 'assistant', text }]);
        scrollToBottom();
      } catch (err) {
        const errMsg = `Ошибка: ${(err as Error).message}`;
        setResult(errMsg);
        setChatHistory((prev) => [...prev, { role: 'assistant', text: errMsg }]);
        scrollToBottom();
      }
      setLoading(false);
    },
    [scrollToBottom],
  );

  const baseText = selectedText?.trim() || fullContent?.trim() || '';

  const handleSummarize = () =>
    runAction(
      () => summarize(baseText || 'Документ пока пустой. Кратко сообщи, что здесь пока нечего суммировать.'),
      'Суммировать',
    );

  const handleImprove = () =>
    runAction(
      () => enhance(baseText, 'Улучши этот текст, сделай его яснее и лучше структурированным'),
      'Улучшить текст',
    );

  const handleTranslate = () =>
    runAction(
      () => enhance(baseText, 'Переведи этот текст на английский. Верни только перевод.'),
      'Перевести на EN',
    );

  const handleExpand = () =>
    runAction(
      () => enhance(baseText, 'Расширь этот текст, добавь деталей и примеров'),
      'Расширить',
    );

  const handleShorten = () =>
    runAction(
      () => enhance(baseText, 'Сократи этот текст, сохранив ключевые мысли'),
      'Сократить',
    );

  const handleTOC = () =>
    runAction(
      () => buildOutline(fullContent || 'Документ пока пустой. Предложи короткий шаблон оглавления для новой wiki-страницы.'),
      'Сгенерировать оглавление',
    );

  const handleCustom = () => {
    if (!customPrompt.trim()) return;
    const prompt = customPrompt.trim();
    setCustomPrompt('');
    runAction(
      () => askAssistant(prompt, fullContent || selectedText || ''),
      prompt,
    );
  };

  const handleInsert = () => {
    if (result && onInsertText) onInsertText(result);
  };

  return (
    <div className={s.overlay}>
      <div className={s.header}>
        <h3 className={s.heading}>AI-ассистент (MWS GPT)</h3>
        <button className={s.close} onClick={onClose}>&times;</button>
      </div>

      <div className={s.body}>
        {selectedText && (
          <div className={s.selection}>
            Выделено: «{selectedText.slice(0, 100)}{selectedText.length > 100 ? '...' : ''}»
          </div>
        )}

        <div className={s.actions}>
          <button className={s.actionBtn} onClick={handleSummarize}>
            <span className={s.actionIcon}>∑</span>
            Суммировать
          </button>

          {selectedText && (
            <>
              <button className={s.actionBtn} onClick={handleImprove}>
                <span className={s.actionIcon}>✦</span>
                Улучшить текст
              </button>
              <button className={s.actionBtn} onClick={handleExpand}>
                <span className={s.actionIcon}>↔</span>
                Расширить
              </button>
              <button className={s.actionBtn} onClick={handleShorten}>
                <span className={s.actionIcon}>←</span>
                Сократить
              </button>
              <button className={s.actionBtn} onClick={handleTranslate}>
                <span className={s.actionIcon}>🌐</span>
                Перевести на EN
              </button>
            </>
          )}

          <button className={s.actionBtn} onClick={handleTOC}>
            <span className={s.actionIcon}>☰</span>
            Сгенерировать оглавление
          </button>
        </div>

        {chatHistory.length > 0 && (
          <div className={s.chatHistory}>
            {chatHistory.map((msg, i) => (
              <div
                key={i}
                className={`${s.chatMsg} ${
                  msg.role === 'user' ? s.chatMsgUser : s.chatMsgAssistant
                }`}
              >
                <span className={s.chatRole}>
                  {msg.role === 'user' ? 'Вы' : 'AI'}
                </span>
                <span className={s.chatText}>{msg.text}</span>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
        )}

        {loading && (
          <div className={s.resultLoading}>
            <div className={s.spinner} />
            Думаю...
          </div>
        )}

        {result && !loading && onInsertText && (
          <div className={s.insertRow}>
            <button className={s.insertBtn} onClick={handleInsert}>
              Вставить в документ
            </button>
          </div>
        )}
      </div>

      <div className={s.inputBar}>
        <input
          type="text"
          placeholder="Спросите AI что угодно..."
          value={customPrompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleCustom()}
        />
        <button onClick={handleCustom}>Отправить</button>
      </div>
    </div>
  );
}
