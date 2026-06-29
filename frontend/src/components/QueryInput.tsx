import React, { useState, useEffect } from 'react';

interface QueryInputProps {
  schemaId: string;
  onTranslate: (prompt: string, dbEngine: string) => void;
  isLoading: boolean;
  useAi: boolean;
  hasApiKey: boolean;
  dbEngine: string;
  onDbEngineChange: (engine: string) => void;
}

interface ExamplePrompt {
  label: string;
  prompt: string;
}

const EXAMPLES_BY_SCHEMA: Record<string, ExamplePrompt[]> = {
  hr: [
    { label: 'Filter Salaries', prompt: 'Show all employees whose salary is greater than ₹50,000' },
    { label: 'Department Update', prompt: 'Increase salary of all employees in IT department by 10%' },
    { label: 'Find Orphans', prompt: 'Find employees with no manager' },
    { label: 'Wildcard Search', prompt: 'Show employees whose name starts with A' }
  ],
  ecommerce: [
    { label: 'Location Filter', prompt: 'Find all customers who live in Mumbai' },
    { label: 'Recent Top Orders', prompt: 'Find top 5 orders sorted by total amount' },
    { label: 'Specific Order Items', prompt: 'Show items purchased in order 1001' },
    { label: 'Product Stock Check', prompt: 'Show products with stock less than 30' }
  ],
  university: [
    { label: 'Leaderboard', prompt: 'Find the top 5 students with highest CGPA' },
    { label: 'Course Enrollees', prompt: 'Find all students enrolled in CS202' },
    { label: 'Registration Logs', prompt: 'List student name, grade, and course title for all registrations' },
    { label: 'Average GPA', prompt: 'What is the average cgpa of computer science major students' }
  ]
};

export const QueryInput: React.FC<QueryInputProps> = ({
  schemaId,
  onTranslate,
  isLoading,
  useAi,
  hasApiKey,
  dbEngine,
  onDbEngineChange
}) => {
  const [promptText, setPromptText] = useState('');
  const examples = EXAMPLES_BY_SCHEMA[schemaId] || [];

  // Reset input when schema changes
  useEffect(() => {
    setPromptText('');
  }, [schemaId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptText.trim()) return;
    onTranslate(promptText.trim(), dbEngine);
  };

  const handleExampleClick = (prompt: string) => {
    setPromptText(prompt);
    onTranslate(prompt, dbEngine);
  };

  return (
    <div className="query-input-panel glass-card">
      <div className="panel-header">
        <div className="title-area">
          <svg className="icon active-glow" fill="none" stroke="currentColor" viewBox="0 0 24 24" width="20" height="20">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          <h3>Translate Natural Language</h3>
        </div>

        <div className="header-options-wrapper" style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div className="engine-select-group" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="engine-select-label" style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>Target Dialect:</span>
            <select
              value={dbEngine}
              onChange={(e) => onDbEngineChange(e.target.value)}
              className="engine-select-dropdown"
              disabled={isLoading}
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.2)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                padding: '3px 8px',
                borderRadius: '4px',
                fontSize: '0.75rem',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="sqlite">SQLite</option>
              <option value="mysql">MySQL</option>
              <option value="postgres">PostgreSQL</option>
            </select>
          </div>
          {useAi && (
            <span className={`ai-badge ${hasApiKey ? 'active' : 'inactive'}`}>
              {hasApiKey ? 'Gemini 3.5 Active' : 'Gemini Fallback Local'}
            </span>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="prompt-form">
        <div className="input-container">
          <textarea
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            placeholder="Type your request in English... (e.g. 'Show the top 5 students with highest CGPA')"
            className="prompt-textarea"
            rows={3}
            disabled={isLoading}
          />
        </div>

        <div className="action-row">
          <div className="quick-examples">
            <span className="example-label">Examples:</span>
            <div className="example-tags">
              {examples.map((ex, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="example-tag-btn"
                  onClick={() => handleExampleClick(ex.prompt)}
                  disabled={isLoading}
                  title={ex.prompt}
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>
          
          <div className="submit-buttons">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setPromptText('')}
              disabled={isLoading || !promptText}
            >
              Clear
            </button>
            <button
              type="submit"
              className="btn-primary glow-button"
              disabled={isLoading || !promptText.trim()}
            >
              {isLoading ? (
                <span className="spinner-loader"></span>
              ) : (
                <>
                  <span>Translate</span>
                  <svg className="btn-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" width="16" height="16">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
