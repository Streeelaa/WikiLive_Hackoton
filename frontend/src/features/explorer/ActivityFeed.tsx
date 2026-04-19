import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ActivityEntry } from '../../shared/types/models';
import s from './ActivityFeed.module.css';

const MOCK_ENTRIES: ActivityEntry[] = [
  {
    id: '1',
    docId: 'home',
    docTitle: '\u0413\u043B\u0430\u0432\u043D\u0430\u044F',
    docSlug: 'home',
    userId: 'user-1',
    userName: 'Alice',
    action: 'updated',
    summary: '\u041E\u0431\u043D\u043E\u0432\u043B\u0451\u043D \u0440\u0430\u0437\u0434\u0435\u043B \u0432\u0432\u0435\u0434\u0435\u043D\u0438\u044F',
    timestamp: new Date(Date.now() - 10 * 60000).toISOString(),
  },
  {
    id: '2',
    docId: 'api-docs',
    docTitle: '\u0414\u043E\u043A\u0443\u043C\u0435\u043D\u0442\u0430\u0446\u0438\u044F API',
    docSlug: 'api-docs',
    userId: 'user-2',
    userName: 'Bob',
    action: 'created',
    summary: '\u0421\u043E\u0437\u0434\u0430\u043D\u0430 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0430 \u0434\u043E\u043A\u0443\u043C\u0435\u043D\u0442\u0430\u0446\u0438\u0438 API',
    timestamp: new Date(Date.now() - 30 * 60000).toISOString(),
  },
  {
    id: '3',
    docId: 'architecture',
    docTitle: '\u0410\u0440\u0445\u0438\u0442\u0435\u043A\u0442\u0443\u0440\u0430',
    docSlug: 'architecture',
    userId: 'user-1',
    userName: 'Alice',
    action: 'updated',
    summary: '\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u0430 \u0434\u0438\u0430\u0433\u0440\u0430\u043C\u043C\u0430 \u043F\u043E\u0442\u043E\u043A\u043E\u0432 \u0434\u0430\u043D\u043D\u044B\u0445',
    timestamp: new Date(Date.now() - 2 * 3600000).toISOString(),
  },
  {
    id: '4',
    docId: 'getting-started',
    docTitle: '\u041D\u0430\u0447\u0430\u043B\u043E \u0440\u0430\u0431\u043E\u0442\u044B',
    docSlug: 'getting-started',
    userId: 'user-3',
    userName: 'Charlie',
    action: 'updated',
    summary: '\u0418\u0441\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u044B \u0448\u0430\u0433\u0438 \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438',
    timestamp: new Date(Date.now() - 5 * 3600000).toISOString(),
  },
  {
    id: '5',
    docId: 'old-page',
    docTitle: '\u0421\u0442\u0430\u0440\u0430\u044F \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0430',
    docSlug: 'old-page',
    userId: 'user-2',
    userName: 'Bob',
    action: 'deleted',
    summary: '\u0423\u0434\u0430\u043B\u0435\u043D\u0430 \u0443\u0441\u0442\u0430\u0440\u0435\u0432\u0448\u0430\u044F \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0430',
    timestamp: new Date(Date.now() - 24 * 3600000).toISOString(),
  },
  {
    id: '6',
    docId: 'team',
    docTitle: '\u041A\u043E\u043C\u0430\u043D\u0434\u0430',
    docSlug: 'team',
    userId: 'user-1',
    userName: 'Alice',
    action: 'renamed',
    summary: '\u041F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u043D\u0430 \u0438\u0437 \u00AB\u041E \u043D\u0430\u0441\u00BB \u0432 \u00AB\u041A\u043E\u043C\u0430\u043D\u0434\u0430\u00BB',
    timestamp: new Date(Date.now() - 48 * 3600000).toISOString(),
  },
];

const ACTION_ICONS: Record<string, string> = {
  created: '\u2795',
  updated: '\u270F\uFE0F',
  deleted: '\u{1F5D1}',
  renamed: '\u{1F4DD}',
};

const ACTION_COLORS: Record<string, string> = {
  created: '#16A34A',
  updated: '#2563EB',
  deleted: '#DC2626',
  renamed: '#D97706',
};

export default function ActivityFeed() {
  const navigate = useNavigate();
  const [entries, setEntries] = useState<ActivityEntry[]>(MOCK_ENTRIES);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const loadEntries = async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/v1/docs/activity');
        if (res.ok) {
          const data = await res.json();
          setEntries(data);
        }
      } catch {
        // Use mock data
      } finally {
        setLoading(false);
      }
    };
    loadEntries();
  }, []);

  const handleClick = useCallback(
    (entry: ActivityEntry) => {
      if (entry.action !== 'deleted') {
        navigate(`/wiki/${entry.docSlug}`);
      }
    },
    [navigate]
  );

  const formatTime = (timestamp: string): string => {
    const diff = Date.now() - new Date(timestamp).getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return '\u0442\u043E\u043B\u044C\u043A\u043E \u0447\u0442\u043E';
    if (minutes < 60) return `${minutes} \u043C\u0438\u043D \u043D\u0430\u0437\u0430\u0434`;
    if (hours < 24) return `${hours} \u0447 \u043D\u0430\u0437\u0430\u0434`;
    if (days < 7) return `${days} \u0434\u043D \u043D\u0430\u0437\u0430\u0434`;
    return new Date(timestamp).toLocaleDateString('ru-RU');
  };

  const groupByDate = (items: ActivityEntry[]) => {
    const groups: Record<string, ActivityEntry[]> = {};
    items.forEach((item) => {
      const date = new Date(item.timestamp);
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);

      let key: string;
      if (date.toDateString() === today.toDateString()) {
        key = '\u0421\u0435\u0433\u043E\u0434\u043D\u044F';
      } else if (date.toDateString() === yesterday.toDateString()) {
        key = '\u0412\u0447\u0435\u0440\u0430';
      } else {
        key = date.toLocaleDateString('ru-RU', {
          month: 'short',
          day: 'numeric',
        });
      }

      if (!groups[key]) groups[key] = [];
      groups[key].push(item);
    });
    return groups;
  };

  const grouped = groupByDate(entries);

  return (
    <div className={s.activity}>
      <div className={s.activityHeader}>
        <h3 className={s.activityTitle}>{'\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F'}</h3>
      </div>

      {loading && (
        <div className={s.activityLoading}>
          <div className="loading-spinner small" />
          <span>{'\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430...'}</span>
        </div>
      )}

      {!loading && entries.length === 0 && (
        <div className={s.activityEmpty}>{'\u041D\u0435\u0442 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439'}</div>
      )}

      <div className={s.activityList}>
        {Object.entries(grouped).map(([dateLabel, items]) => (
          <div key={dateLabel} className={s.activityGroup}>
            <div className={s.activityDate}>{dateLabel}</div>
            {items.map((entry) => (
              <button
                key={entry.id}
                className={`${s.activityItem} ${entry.action === 'deleted' ? s.deleted : ''}`}
                onClick={() => handleClick(entry)}
              >
                <div className={s.activityIconCol}>
                  <span
                    className={s.activityActionIcon}
                    style={{ color: ACTION_COLORS[entry.action] }}
                  >
                    {ACTION_ICONS[entry.action] || '\u2022'}
                  </span>
                </div>
                <div className={s.activityContent}>
                  <div className={s.activityDocTitle}>{entry.docTitle}</div>
                  <div className={s.activitySummary}>{entry.summary}</div>
                  <div className={s.activityMeta}>
                    <span className={s.activityUser}>{entry.userName}</span>
                    <span className={s.activityTime}>
                      {formatTime(entry.timestamp)}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
