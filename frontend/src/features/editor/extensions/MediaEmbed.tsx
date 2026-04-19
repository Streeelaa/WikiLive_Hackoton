import React, { useState, useCallback } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, NodeViewProps } from '@tiptap/react';

interface MediaService {
  name: string;
  icon: string;
  match: RegExp;
  toEmbed: (url: string) => string;
}

const MEDIA_PROVIDERS: MediaService[] = [
  {
    name: 'YouTube',
    icon: '▶',
    match: /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    toEmbed: (url: string) => {
      const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      return m ? `https://www.youtube.com/embed/${m[1]}` : url;
    },
  },
  {
    name: 'Google Docs',
    icon: '📄',
    match: /docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/,
    toEmbed: (url: string) => {
      const m = url.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/);
      return m ? `https://docs.google.com/document/d/${m[1]}/preview` : url;
    },
  },
  {
    name: 'Google Sheets',
    icon: '📊',
    match: /docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/,
    toEmbed: (url: string) => {
      const m = url.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
      return m ? `https://docs.google.com/spreadsheets/d/${m[1]}/preview` : url;
    },
  },
  {
    name: 'Figma',
    icon: '🎨',
    match: /figma\.com\/(file|proto|design)\/([a-zA-Z0-9]+)/,
    toEmbed: (url: string) =>
      `https://www.figma.com/embed?embed_host=wikilive&url=${encodeURIComponent(url)}`,
  },
  {
    name: 'Miro',
    icon: '🖼',
    match: /miro\.com\/app\/board\/([a-zA-Z0-9_=-]+)/,
    toEmbed: (url: string) => {
      const m = url.match(/miro\.com\/app\/board\/([a-zA-Z0-9_=-]+)/);
      return m ? `https://miro.com/app/live-embed/${m[1]}/` : url;
    },
  },
  {
    name: 'Rutube',
    icon: '🎥',
    match: /rutube\.ru\/video\/([a-zA-Z0-9]+)/,
    toEmbed: (url: string) => {
      const m = url.match(/rutube\.ru\/video\/([a-zA-Z0-9]+)/);
      return m ? `https://rutube.ru/play/embed/${m[1]}` : url;
    },
  },
];

function resolveProvider(url: string): MediaService | null {
  for (const provider of MEDIA_PROVIDERS) {
    if (provider.match.test(url)) return provider;
  }
  return null;
}

export default function MediaEmbedView({ node, updateAttributes, selected }: NodeViewProps) {
  const { url, embedUrl, serviceName, serviceIcon, height, preset } = node.attrs;
  const [editMode, setEditMode] = useState(!url);
  const [inputUrl, setInputUrl] = useState(url || '');

  const panelTitle =
    preset === 'chart'
      ? 'Вставить ссылку на диаграмму'
      : preset === 'form'
        ? 'Вставить ссылку на форму'
        : 'Встроить внешний контент';

  const panelPlaceholder =
    preset === 'chart'
      ? 'URL диаграммы, dashboard, графика, Google Sheets, Figma...'
      : preset === 'form'
        ? 'URL формы MWS, Google Forms, Typeform и т.д.'
        : 'URL YouTube, Google Docs, Figma, Miro, формы или другого сервиса...';

  const handleSubmit = useCallback(() => {
    const trimmed = inputUrl.trim();
    if (!trimmed) return;

    const provider = resolveProvider(trimmed);
    if (provider) {
      updateAttributes({
        url: trimmed,
        embedUrl: provider.toEmbed(trimmed),
        serviceName: provider.name,
        serviceIcon: provider.icon,
      });
    } else {
      updateAttributes({
        url: trimmed,
        embedUrl: trimmed,
        serviceName: preset === 'chart' ? 'Chart' : preset === 'form' ? 'Form' : 'Web',
        serviceIcon: preset === 'chart' ? '📊' : preset === 'form' ? '📝' : '🌐',
      });
    }
    setEditMode(false);
  }, [inputUrl, preset, updateAttributes]);

  if (editMode || !embedUrl) {
    return (
      <NodeViewWrapper className="media-wrapper">
        <div className={`media-block ${selected ? 'selected' : ''}`}>
          <div className="media-input-container">
            <div className="media-input-header">
              <span className="media-input-icon">🌐</span>
              <span className="media-input-title">{panelTitle}</span>
            </div>
            <div className="media-input-row">
              <input
                className="media-url-input"
                type="text"
                placeholder={panelPlaceholder}
                value={inputUrl}
                onChange={(e) => setInputUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                autoFocus
              />
              <button className="media-submit-btn" onClick={handleSubmit}>
                Встроить
              </button>
            </div>
            <div className="media-supported">
              {MEDIA_PROVIDERS.map((provider) => (
                <span key={provider.name} className="media-service-tag">
                  {provider.icon} {provider.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper className="media-wrapper">
      <div className={`media-block ${selected ? 'selected' : ''}`}>
        <div className="media-header">
          <span className="media-service-badge">
            {serviceIcon} {serviceName}
          </span>
          <div className="media-actions">
            <button
              className="media-action-btn"
              onClick={() => setEditMode(true)}
              title="Изменить URL"
            >
              Изменить
            </button>
            <a
              className="media-action-btn"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              title="Открыть в новой вкладке"
            >
              Открыть
            </a>
          </div>
        </div>
        <div className="media-iframe-container" style={{ height: `${height || 400}px` }}>
          <iframe
            src={embedUrl}
            title={`${serviceName} embed`}
            className="media-iframe"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
          />
        </div>
      </div>
    </NodeViewWrapper>
  );
}

export const MediaEmbedNode = Node.create({
  name: 'mediaEmbed',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      url: { default: '' },
      embedUrl: { default: '' },
      serviceName: { default: '' },
      serviceIcon: { default: '🌐' },
      height: { default: 400 },
      preset: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="media-embed"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'media-embed' }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MediaEmbedView);
  },
});
