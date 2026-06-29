import React, { useState } from 'react';
import { SCHEMA_TEMPLATES } from '../db/schemaTemplates';
import type { SchemaTemplate, Table, Column } from '../db/schemaTemplates';

interface SchemaExplorerProps {
  activeSchema: SchemaTemplate;
  onSchemaChange: (schemaId: string) => void;
  onUpdateSchema: (updatedSchema: SchemaTemplate) => void;
}

export const SchemaExplorer: React.FC<SchemaExplorerProps> = ({
  activeSchema,
  onSchemaChange,
  onUpdateSchema
}) => {
  const [newTableName, setNewTableName] = useState('');
  const [addingTable, setAddingTable] = useState(false);
  
  // Custom Column State
  const [targetTable, setTargetTable] = useState<string>('');
  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState('VARCHAR(50)');
  const [newColNullable, setNewColNullable] = useState(true);

  const handleAddTable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTableName.trim()) return;

    const formattedName = newTableName.trim().replace(/\s+/g, '');
    const exists = activeSchema.tables.some(t => t.name.toLowerCase() === formattedName.toLowerCase());
    if (exists) {
      alert('Table already exists!');
      return;
    }

    const newTable: Table = {
      name: formattedName,
      columns: [
        { name: 'id', type: 'INT', isPrimaryKey: true, isNullable: false }
      ]
    };

    const updatedSchema = {
      ...activeSchema,
      tables: [...activeSchema.tables, newTable],
      seedData: {
        ...activeSchema.seedData,
        [formattedName]: [{ id: 1 }] // Add default seed row
      }
    };

    onUpdateSchema(updatedSchema);
    setNewTableName('');
    setAddingTable(false);
  };

  const handleAddColumn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim() || !targetTable) return;

    const formattedColName = newColName.trim().replace(/\s+/g, '_').toLowerCase();
    const tableIndex = activeSchema.tables.findIndex(t => t.name === targetTable);
    
    if (tableIndex === -1) return;
    
    const table = activeSchema.tables[tableIndex];
    const exists = table.columns.some(c => c.name.toLowerCase() === formattedColName);
    
    if (exists) {
      alert('Column already exists in this table!');
      return;
    }

    const newCol: Column = {
      name: formattedColName,
      type: newColType,
      isPrimaryKey: false,
      isNullable: newColNullable
    };

    const updatedTables = [...activeSchema.tables];
    updatedTables[tableIndex] = {
      ...table,
      columns: [...table.columns, newCol]
    };

    // Update seed data for all rows in this table with null/empty defaults
    const tableSeed = activeSchema.seedData[targetTable] || [];
    const updatedSeed = tableSeed.map(row => ({
      ...row,
      [formattedColName]: newColNullable ? null : (newColType.includes('INT') ? 0 : '')
    }));

    const updatedSchema = {
      ...activeSchema,
      tables: updatedTables,
      seedData: {
        ...activeSchema.seedData,
        [targetTable]: updatedSeed
      }
    };

    onUpdateSchema(updatedSchema);
    setNewColName('');
    setTargetTable('');
  };

  return (
    <div className="schema-explorer glass-card">
      <div className="panel-header">
        <div className="title-area">
          <svg className="icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" width="20" height="20">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2 1 3 3 3h10c2 0 3-1 3-3V7c0-2-1-3-3-3H7C5 4 4 5 4 7z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17h6M9 13h6M9 9h6" />
          </svg>
          <h3>Database Schema</h3>
        </div>
        <select 
          className="select-schema-dropdown"
          value={activeSchema.id}
          onChange={(e) => onSchemaChange(e.target.value)}
        >
          {SCHEMA_TEMPLATES.map(s => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      <div className="schema-description">
        <p>{activeSchema.description}</p>
      </div>

      <div className="schema-visualizer">
        {activeSchema.tables.map(table => (
          <div key={table.name} className="table-node glass-card-nested">
            <div className="table-node-header">
              <span className="table-tag">TBL</span>
              <h4>{table.name}</h4>
              <button 
                className="add-column-btn"
                title="Add Column"
                onClick={() => setTargetTable(table.name)}
              >
                + Col
              </button>
            </div>
            
            <div className="table-node-columns">
              {table.columns.map(col => (
                <div key={col.name} className="column-row">
                  <div className="column-identity">
                    {col.isPrimaryKey && (
                      <span className="pk-badge" title="Primary Key">🔑</span>
                    )}
                    {table.foreignKeys?.some(fk => fk.column === col.name) && (
                      <span className="fk-badge" title="Foreign Key">🔗</span>
                    )}
                    <span className={`column-name ${col.isPrimaryKey ? 'bold' : ''}`}>
                      {col.name}
                    </span>
                  </div>
                  <span className="column-type">{col.type.toLowerCase()}</span>
                </div>
              ))}
            </div>

            {table.foreignKeys && table.foreignKeys.length > 0 && (
              <div className="table-node-relations">
                {table.foreignKeys.map((fk, idx) => (
                  <div key={idx} className="relation-tag">
                    {fk.column} → {fk.referencedTable}({fk.referencedColumn})
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Schema Editing Forms */}
      <div className="schema-actions">
        {addingTable ? (
          <form onSubmit={handleAddTable} className="action-form">
            <h5>New Table</h5>
            <input
              type="text"
              placeholder="e.g. Projects"
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              className="form-input"
              autoFocus
            />
            <div className="form-buttons">
              <button type="submit" className="btn-primary-sm">Create</button>
              <button type="button" className="btn-secondary-sm" onClick={() => setAddingTable(false)}>Cancel</button>
            </div>
          </form>
        ) : targetTable ? (
          <form onSubmit={handleAddColumn} className="action-form">
            <h5>Add to {targetTable}</h5>
            <input
              type="text"
              placeholder="column_name"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              className="form-input"
              autoFocus
            />
            <div className="form-row-nested">
              <select
                value={newColType}
                onChange={(e) => setNewColType(e.target.value)}
                className="form-select"
              >
                <option value="INT">int</option>
                <option value="VARCHAR(100)">varchar(100)</option>
                <option value="DECIMAL(10,2)">decimal(10,2)</option>
                <option value="FLOAT">float</option>
                <option value="DATE">date</option>
              </select>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={newColNullable}
                  onChange={(e) => setNewColNullable(e.target.checked)}
                />
                null
              </label>
            </div>
            <div className="form-buttons">
              <button type="submit" className="btn-primary-sm">Add</button>
              <button type="button" className="btn-secondary-sm" onClick={() => setTargetTable('')}>Cancel</button>
            </div>
          </form>
        ) : (
          <button 
            className="btn-accent-outline"
            onClick={() => setAddingTable(true)}
          >
            + Create New Table
          </button>
        )}
      </div>
    </div>
  );
};
