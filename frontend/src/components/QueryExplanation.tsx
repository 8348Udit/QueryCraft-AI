import React from 'react';
import { explainSql } from '../utils/sqlExplainer';
import type { SchemaTemplate } from '../db/schemaTemplates';

interface QueryExplanationProps {
  sql: string;
  schema: SchemaTemplate;
}

export const QueryExplanation: React.FC<QueryExplanationProps> = ({ sql, schema }) => {
  if (!sql) {
    return (
      <div className="explanation-panel glass-card empty-state">
        <p>Translate or write a query to see a breakdown here.</p>
      </div>
    );
  }

  const explanation = explainSql(sql, schema);
  const normalizedSql = sql.replace(/\s+/g, ' ').trim();
  const tableNames = schema.tables.filter(table => new RegExp(`\\b${table.name}\\b`, 'i').test(sql)).map(table => table.name);
  const columnNames = schema.tables
    .flatMap(table => table.columns.map(column => `${table.name}.${column.name}`))
    .filter(name => new RegExp(`\\b${name.split('.')[1]}\\b`, 'i').test(sql));
  const conditions = normalizedSql.match(/\bWHERE\b(.+?)(\bGROUP BY\b|\bORDER BY\b|\bLIMIT\b|$)/i)?.[1]?.trim();
  const clauseSteps = explanation.steps.filter(step => ['select', 'from', 'join', 'where', 'group', 'order', 'limit', 'modify', 'insert', 'delete'].includes(step.type));

  return (
    <div className="explanation-panel glass-card">
      <div className="panel-header">
        <div className="title-area">
          <svg className="icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" width="20" height="20">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
          <h3>Query Explanation</h3>
        </div>
      </div>

      <div className="explanation-card-grid">
        <article className="explanation-card wide">
          <span>Query Summary</span>
          <p>{explanation.summary}</p>
        </article>
        <article className="explanation-card">
          <span>Tables Used</span>
          <div className="chip-list">{tableNames.length ? tableNames.map(table => <em key={table}>{table}</em>) : <em>None detected</em>}</div>
        </article>
        <article className="explanation-card">
          <span>Columns Used</span>
          <div className="chip-list">{columnNames.length ? columnNames.slice(0, 12).map(column => <em key={column}>{column}</em>) : <em>Derived from query</em>}</div>
        </article>
        <article className="explanation-card">
          <span>Conditions Applied</span>
          <p>{conditions || 'No WHERE filter detected.'}</p>
        </article>
        <article className="explanation-card wide">
          <span>SQL Clause Breakdown</span>
          <div className="clause-grid">
            {clauseSteps.map((step, idx) => (
              <div key={`${step.type}-${idx}`} className="clause-card">
                <strong>{step.title}</strong>
                <p>{step.detail}</p>
              </div>
            ))}
          </div>
        </article>
        <article className="explanation-card wide">
          <span>Beginner-Friendly Explanation</span>
          <p>This query tells the database which records to look at, which fields to return or modify, and which filters or ordering rules to apply before producing the final output.</p>
        </article>
      </div>
    </div>
  );
};
