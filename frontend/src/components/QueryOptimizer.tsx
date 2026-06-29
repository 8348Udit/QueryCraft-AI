import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

interface QueryOptimizerProps {
  sql: string;
  schemaId: string;
  onApplyOptimizedSql: (optimizedSql: string) => void;
}

interface OptimizationData {
  originalSql: string;
  optimizedSql: string;
  optimizationScore: number;
  suggestions: string[];
  explainPlan: string;
}

export const QueryOptimizer: React.FC<QueryOptimizerProps> = ({ sql, schemaId, onApplyOptimizedSql }) => {
  const { authFetch } = useAuth();
  const [loading, setLoading] = useState(false);
  const [optimization, setOptimization] = useState<OptimizationData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sql) {
      setOptimization(null);
      return;
    }

    const fetchOptimization = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await authFetch('/api/queries/optimize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sql, schemaId })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setOptimization(data.optimization);
        } else {
          setError(data.message || 'Failed to fetch optimization data.');
        }
      } catch (err) {
        setError('Network error loading database optimization details.');
      } finally {
        setLoading(false);
      }
    };

    fetchOptimization();
  }, [sql, schemaId, authFetch]);

  if (!sql) {
    return (
      <div className="empty-state-panel">
        <span className="empty-icon">📊</span>
        <p>Write or select a query above to analyze database execution optimization and index rules.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="optimizer-loading">
        <div className="spinner"></div>
        <p>Running database optimizer & extracting execution plan...</p>
      </div>
    );
  }

  if (error || !optimization) {
    return (
      <div className="optimizer-error">
        <span className="error-icon">⚠️</span>
        <p>{error || 'No optimization recommendations available for this statement.'}</p>
      </div>
    );
  }

  const { optimizationScore, suggestions, optimizedSql, explainPlan, originalSql } = optimization;

  // Determine score color
  const getScoreColor = (score: number) => {
    if (score >= 90) return '#39e5a1'; // Green
    if (score >= 70) return '#ffd043'; // Yellow
    return '#ff4b4b'; // Red
  };

  const scoreColor = getScoreColor(optimizationScore);

  return (
    <div className="query-optimizer-container animate-zoom">
      <div className="optimizer-header-grid">
        {/* Score Ring Widget */}
        <div className="score-card glass-card">
          <div className="score-ring-wrapper">
            <svg viewBox="0 0 36 36" className="circular-chart">
              <path
                className="circle-bg"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              <path
                className="circle"
                strokeDasharray={`${optimizationScore}, 100`}
                stroke={scoreColor}
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              <text x="18" y="20.35" className="percentage" fill={scoreColor}>
                {optimizationScore}
              </text>
            </svg>
            <span className="score-label">Efficiency Rating</span>
          </div>
        </div>

        {/* Suggestions Column */}
        <div className="suggestions-card">
          <h4>Performance Inspection Suggestions</h4>
          {suggestions.length === 0 ? (
            <div className="perfect-score-msg">
              <span className="perfect-icon">🎉</span>
              <p>Excellent structure! Your SQL query is fully optimized with zero detected performance bottlenecks.</p>
            </div>
          ) : (
            <ul className="suggestions-list">
              {suggestions.map((suggestion, index) => (
                <li key={index} className="suggestion-item">
                  <span className="bullet-warning" style={{ backgroundColor: scoreColor }}>⚠️</span>
                  <p>{suggestion}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="optimizer-comparison-grid">
        <div className="code-rewrite-card glass-card">
          <div className="panel-header-row">
            <h5>Original SQL</h5>
          </div>
          <pre className="optimized-sql-preview">
            <code>{originalSql || sql}</code>
          </pre>
        </div>
        <div className="code-rewrite-card glass-card">
          <div className="panel-header-row">
            <h5>Optimized SQL</h5>
            {optimizedSql !== sql && (
              <button
                className="btn-apply-optimized"
                onClick={() => onApplyOptimizedSql(optimizedSql)}
              >
                Apply Optimization
              </button>
            )}
          </div>
          <pre className="optimized-sql-preview">
            <code>{optimizedSql}</code>
          </pre>
        </div>
      </div>

      <div className="optimizer-panels-grid">
        <div className="explain-plan-card glass-card">
          <h5>Database Compiler EXPLAIN PLAN</h5>
          <pre className="explain-plan-terminal">
            <code>{explainPlan}</code>
          </pre>
        </div>
        <div className="performance-card glass-card">
          <h5>Performance Comparison</h5>
          <div className="performance-comparison">
            <div><span>Original Cost</span><strong>{optimizationScore >= 90 ? 'Low' : optimizationScore >= 70 ? 'Medium' : 'High'}</strong></div>
            <div><span>Optimized Cost</span><strong>{optimizationScore >= 80 ? 'Low' : 'Medium'}</strong></div>
            <div><span>Optimization Score</span><strong>{optimizationScore}/100</strong></div>
            <div><span>Suggestion Count</span><strong>{suggestions.length}</strong></div>
          </div>
        </div>
      </div>
    </div>
  );
};
