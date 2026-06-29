import React, { useState } from 'react';

export interface HistoryItem {
  id: string;
  timestamp: string;
  prompt: string;
  sql: string;
  success: boolean;
  starred: boolean;
}

interface HistoryLogProps {
  history: HistoryItem[];
  onSelectHistoryItem: (item: HistoryItem) => void;
  onToggleStar: (id: string) => void;
}

export const HistoryLog: React.FC<HistoryLogProps> = ({
  history,
  onSelectHistoryItem,
  onToggleStar
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'favorites'>('all');

  const filteredHistory = history.filter(item => {
    if (filterMode === 'favorites') return item.starred;
    return true;
  });

  return (
    <div className="history-log-panel glass-card">
      <div className="panel-header-history">
        <div className="title-area">
          <svg className="icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" width="20" height="20">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h3>Query Log History</h3>
        </div>
        
        <div className="history-filters">
          <button
            className={`filter-tab-btn ${filterMode === 'all' ? 'active' : ''}`}
            onClick={() => setFilterMode('all')}
          >
            All
          </button>
          <button
            className={`filter-tab-btn ${filterMode === 'favorites' ? 'active' : ''}`}
            onClick={() => setFilterMode('favorites')}
          >
            ⭐ Bookmarks
          </button>
        </div>
      </div>

      <div className="history-list-container">
        {filteredHistory.length === 0 ? (
          <div className="empty-history">
            <p>
              {filterMode === 'favorites' 
                ? 'No starred queries yet. Click the star icon next to a history log to save it!' 
                : 'Workspace history is empty. Try translating an NL request.'}
            </p>
          </div>
        ) : (
          <div className="history-list">
            {filteredHistory.map(item => (
              <div key={item.id} className={`history-item-card ${item.success ? 'success' : 'failed'}`}>
                <div className="history-item-header">
                  <span className="timestamp">{item.timestamp}</span>
                  <div className="actions">
                    <button
                      className={`star-btn ${item.starred ? 'starred' : ''}`}
                      onClick={() => onToggleStar(item.id)}
                      title={item.starred ? 'Remove bookmark' : 'Bookmark query'}
                    >
                      ★
                    </button>
                    <button
                      className="load-btn"
                      onClick={() => onSelectHistoryItem(item)}
                      title="Load query into workspace"
                    >
                      ⚡ Load
                    </button>
                  </div>
                </div>

                <div className="history-item-body">
                  <p className="nl-prompt">💬 {item.prompt}</p>
                  <code className="sql-code-snippet">{item.sql}</code>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
