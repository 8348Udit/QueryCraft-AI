import React from 'react';
import { analyzeImpact } from '../utils/sqlExplainer';
import type { SchemaTemplate } from '../db/schemaTemplates';

interface ImpactAnalyzerProps {
  sql: string;
  dbData: Record<string, any[]>;
  schema: SchemaTemplate;
  confidence?: number;
  executionResult?: any;
}

export const ImpactAnalyzer: React.FC<ImpactAnalyzerProps> = ({ sql, dbData, schema, confidence, executionResult }) => {
  if (!sql) {
    return (
      <div className="impact-panel glass-card empty-state">
        <p>Awaiting SQL query for execution profiling.</p>
      </div>
    );
  }

  const analysis = analyzeImpact(sql, dbData, schema);
  const affectedColumns = schema.tables
    .filter(table => analysis.affectedTables.includes(table.name))
    .flatMap(table => table.columns.map(column => `${table.name}.${column.name}`));
  const riskLevel = analysis.warnings.some(w => w.severity === 'high') ? 'High' : analysis.warnings.some(w => w.severity === 'medium') ? 'Medium' : 'Low';
  const queryCost = analysis.optimizations.length > 2 ? 'High' : analysis.optimizations.length > 0 ? 'Medium' : 'Low';
  const expectedOutput = analysis.operationType === 'read' ? 'Tabular result set' : 'Database rows modified';

  const getOpBadgeClass = (op: string) => {
    switch (op) {
      case 'read': return 'badge-read';
      case 'write': return 'badge-write';
      case 'delete': return 'badge-delete';
      case 'insert': return 'badge-insert';
      default: return '';
    }
  };

  return (
    <div className="impact-panel glass-card">
      <div className="panel-header">
        <div className="title-area">
          <svg className="icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" width="20" height="20">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <h3>Query Impact Profile</h3>
        </div>
      </div>

      <div className="impact-card-grid">
        <div className="impact-metric-card"><span>Confidence Score</span><strong>{confidence ? `${confidence}%` : '--'}</strong></div>
        <div className="impact-metric-card"><span>Risk Level</span><strong className={`risk-badge risk-${riskLevel.toLowerCase()}`}>{riskLevel}</strong></div>
        <div className="impact-metric-card"><span>Estimated Rows</span><strong>{executionResult?.affectedRows ?? analysis.estimatedRowsAffected} row(s)</strong></div>
        <div className="impact-metric-card"><span>Execution Time</span><strong>{executionResult?.executionTimeMs ? `${executionResult.executionTimeMs} ms` : '--'}</strong></div>
        <div className="impact-metric-card"><span>Execution Cost</span><strong className={`risk-badge risk-${queryCost.toLowerCase()}`}>{queryCost}</strong></div>
        <div className="impact-metric-card"><span>Query Type</span><strong className={`op-badge ${getOpBadgeClass(analysis.operationType)}`}>{analysis.operationType.toUpperCase()}</strong></div>
        <div className="impact-metric-card wide"><span>Affected Tables</span><strong>{analysis.affectedTables.join(', ') || 'None detected'}</strong></div>
        <div className="impact-metric-card wide"><span>Affected Columns</span><strong>{affectedColumns.slice(0, 10).join(', ') || 'No specific columns detected'}</strong></div>
        <div className="impact-metric-card wide"><span>Expected Output</span><strong>{expectedOutput}</strong></div>
      </div>

      {analysis.warnings.length > 0 && (
        <div className="warnings-section">
          <h4>Risk Warnings</h4>
          <div className="warnings-container">
            {analysis.warnings.map((w, idx) => (
              <div key={idx} className={`warning-card severity-${w.severity}`}>
                <div className="warn-header">
                  <strong>{w.message}</strong>
                </div>
                <p className="warn-body">{w.suggestion}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {analysis.optimizations.length > 0 && (
        <div className="optimizations-section">
          <h4>Optimization Advice</h4>
          <ul className="optimizations-list">
            {analysis.optimizations.map((o, idx) => (
              <li key={idx}>{o}</li>
            ))}
          </ul>
        </div>
      )}

      {analysis.warnings.length === 0 && analysis.optimizations.length === 0 && (
        <div className="clean-profile-msg">
          <p>Query impact profile is clean. No high-risk operations or immediate performance issues detected.</p>
        </div>
      )}
    </div>
  );
};
