import { useState } from 'react';
import { useAtomValue } from 'jotai';
import { activeDocIdAtom, editorRefAtom } from '../shared/atoms/documentAtoms';
import DocTree from '../features/explorer/DocTree';
import References from '../features/explorer/References';
import Discussions from '../features/explorer/Discussions';
import Revisions from '../features/explorer/Revisions';
import MiniNetwork from '../features/graph/MiniNetwork';
import AppRoutes from './routes';
import s from './Shell.module.css';

type NavTab = 'pages' | 'backlinks' | 'comments' | 'history';

const TABS: Array<{ id: NavTab; label: string }> = [
  { id: 'pages', label: 'Документы' },
  { id: 'backlinks', label: 'Связи' },
  { id: 'comments', label: 'Комментарии' },
  { id: 'history', label: 'Версии' },
];

export default function Shell() {
  const [navTab, setNavTab] = useState<NavTab>('pages');
  const [navCollapsed, setNavCollapsed] = useState(() => window.innerWidth < 840);
  const activeDocId = useAtomValue(activeDocIdAtom);
  const editorRef = useAtomValue(editorRefAtom);

  return (
    <div className={`shell-layout ${s.shellRoot}`}>
      <button
        className="mobile-nav-toggle"
        onClick={() => setNavCollapsed(!navCollapsed)}
        aria-label={navCollapsed ? 'Открыть меню' : 'Закрыть меню'}
      >
        {navCollapsed ? '\u2630' : '\u2715'}
      </button>

      {!navCollapsed && (
        <div
          className="mobile-nav-overlay"
          onClick={() => setNavCollapsed(true)}
        />
      )}

      <aside className={`shell-nav ${navCollapsed ? 'collapsed' : ''}`}>
        <div className="nav-header">
          {!navCollapsed && (
            <div className="nav-logo">
              <span className="logo-icon" aria-hidden="true">
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <circle cx="6" cy="6" r="3" fill="currentColor" />
                  <circle cx="18" cy="8" r="2.5" fill="currentColor" opacity="0.82" />
                  <circle cx="11" cy="18" r="3" fill="currentColor" opacity="0.92" />
                  <path d="M8.6 7.8L15.4 16.2M8.7 7.6L15.1 8.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </span>
              <div className="logo-copy">
                <span className="logo-text">WikiLive</span>
                <span className="logo-subtitle">editorial workspace</span>
              </div>
            </div>
          )}
          <button
            className="nav-toggle"
            onClick={() => setNavCollapsed(!navCollapsed)}
            title={navCollapsed ? 'Развернуть' : 'Свернуть'}
          >
            {navCollapsed ? '\u25B6' : '\u25C0'}
          </button>
        </div>

        {!navCollapsed && (
          <>
            <nav className="nav-tabs">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  className={`nav-tab ${navTab === tab.id ? 'active' : ''}`}
                  onClick={() => setNavTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            <div className="nav-content">
              {navTab === 'pages' && <DocTree />}
              {navTab === 'backlinks' && <References />}
              {navTab === 'comments' && (
                <Discussions docId={activeDocId || 'home'} editor={editorRef} />
              )}
              {navTab === 'history' && (
                <Revisions docId={activeDocId || 'home'} />
              )}
            </div>

            <div className="nav-minimap">
              <MiniNetwork />
            </div>

            <div className="nav-footer">
              <span className="nav-footer-label">Сейчас в фокусе</span>
              <span className="nav-footer-value">{activeDocId || 'home'}</span>
            </div>
          </>
        )}
      </aside>

      <main className="shell-main">
        <AppRoutes />
      </main>
    </div>
  );
}
