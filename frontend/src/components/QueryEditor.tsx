import React, { useState, useEffect } from 'react';
import type { GeneratedQuery } from '../utils/nlpTranslator';

interface QueryEditorProps {
  queries: GeneratedQuery[];
  selectedQueryIndex: number;
  onSelectQueryIndex: (index: number) => void;
  onExecute: (sql: string) => void;
  onResetDb: () => void;
}

export const QueryEditor: React.FC<QueryEditorProps> = ({
  queries,
  selectedQueryIndex,
  onSelectQueryIndex,
  onExecute,
  onResetDb
}) => {
  const [editedSql, setEditedSql] = useState('');

  // Update editor text when query array or index changes
  useEffect(() => {
    if (queries && queries[selectedQueryIndex]) {
      setEditedSql(queries[selectedQueryIndex].sql);
    } else {
      setEditedSql('');
    }
  }, [queries, selectedQueryIndex]);

  const handleRun = () => {
    onExecute(editedSql.trim());
  };

  const handleRestore = () => {
    if (queries && queries[selectedQueryIndex]) {
      setEditedSql(queries[selectedQueryIndex].sql);
    }
  };

  // Generate line numbers
  const lines = editedSql.split('\n');

  return (
    <div className="query-editor-panel glass-card">
      <div className="panel-header-editor">
        <div className="tabs-container">
          {queries.map((q, idx) => (
            <button
              key={idx}
              className={`tab-btn ${selectedQueryIndex === idx ? 'active' : ''}`}
              onClick={() => onSelectQueryIndex(idx)}
              title={`${q.operationType || 'SQL'} confidence ${Math.round(q.confidence * 100)}%`}
            >
              Option {idx + 1} {q.isAlternative ? '(Alt)' : '(Best)'} · {Math.round(q.confidence * 100)}%
              <span className="conf-dot" style={{ opacity: q.confidence }}></span>
            </button>
          ))}
          {queries.length === 0 && (
            <span className="tab-placeholder">SQL Workspace</span>
          )}
        </div>

        <div className="editor-controls">
          <button 
            type="button" 
            className="btn-warning-sm"
            onClick={onResetDb}
            title="Reset DB back to original seed data"
          >
            🔄 Reset Seed DB
          </button>
          <button 
            type="button" 
            className="btn-secondary-sm"
            onClick={handleRestore}
            disabled={!queries[selectedQueryIndex] || editedSql === queries[selectedQueryIndex].sql}
            title="Restore original generated SQL"
          >
            Restore
          </button>
        </div>
      </div>

      <div className="editor-workspace">
        <div className="line-numbers">
          {lines.map((_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
        <textarea
          value={editedSql}
          onChange={(e) => setEditedSql(e.target.value)}
          className="code-textarea"
          spellCheck={false}
          placeholder="-- Select a template or write your custom SQL query here..."
        />
      </div>

      <div className="editor-footer">
        <div className="selected-desc">
          {queries[selectedQueryIndex] && (
            <div className="query-option-metadata">
              <p>
                <strong>AI Objective:</strong> {queries[selectedQueryIndex].description}
              </p>
              <div className="metadata-chip-row">
                <span className="metadata-chip">Operation: {queries[selectedQueryIndex].operationType || 'SQL'}</span>
                <span className="metadata-chip">Confidence: {Math.round(queries[selectedQueryIndex].confidence * 100)}%</span>
                {queries[selectedQueryIndex].tablesUsed && queries[selectedQueryIndex].tablesUsed!.length > 0 && (
                  <span className="metadata-chip">Tables: {queries[selectedQueryIndex].tablesUsed!.join(', ')}</span>
                )}
                {queries[selectedQueryIndex].columnsUsed && queries[selectedQueryIndex].columnsUsed!.length > 0 && (
                  <span className="metadata-chip">Columns: {queries[selectedQueryIndex].columnsUsed!.slice(0, 4).join(', ')}</span>
                )}
              </div>
              {queries[selectedQueryIndex].ambiguityNotes && queries[selectedQueryIndex].ambiguityNotes!.length > 0 && (
                <p className="ambiguity-note">
                  {queries[selectedQueryIndex].ambiguityNotes!.join(' ')}
                </p>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn-success glow-button-run"
          onClick={handleRun}
          disabled={!editedSql.trim()}
        >
          <svg className="btn-icon" fill="currentColor" viewBox="0 0 24 24" width="16" height="16">
            <path d="M8 5v14l11-7z" />
          </svg>
          Run SQL Query
        </button>
      </div>
    </div>
  );
};
