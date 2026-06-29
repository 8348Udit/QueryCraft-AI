import React, { useState } from 'react';

interface RiskConfirmationModalProps {
  sql: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  estimatedRows: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export const RiskConfirmationModal: React.FC<RiskConfirmationModalProps> = ({
  sql,
  riskLevel,
  estimatedRows,
  onConfirm,
  onCancel
}) => {
  const [isChecked, setIsChecked] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  const isConfirmed = isChecked && confirmText.trim().toLowerCase() === 'confirm';

  return (
    <div className="modal-overlay">
      <div className="risk-modal-card glassmorphism-card animate-scale-in">
        <div className="risk-modal-header">
          <div className="warning-icon">⚠️</div>
          <h2>Risky Operation Security Warning</h2>
          <div className={`risk-tag-large risk-${riskLevel.toLowerCase()}`}>
            {riskLevel} RISK
          </div>
        </div>

        <div className="risk-modal-body">
          <p className="warning-message">
            {riskLevel === 'CRITICAL' ? (
              <strong>WARNING: You are about to execute a schema modification statement (DDL). This may permanently alter or delete database structures.</strong>
            ) : (
              <strong>ATTENTION: You are about to run a data modifying query (DML). Ensure your where clauses are correct to avoid modifying unintended data.</strong>
            )}
          </p>

          <div className="sql-preview-container">
            <span className="section-label">Target SQL Statement:</span>
            <pre className="sql-preview"><code>{sql}</code></pre>
          </div>

          <div className="risk-details-grid">
            <div className="risk-detail-item">
              <span className="detail-label">Est. Affected Rows:</span>
              <span className="detail-value">{estimatedRows} rows</span>
            </div>
            <div className="risk-detail-item">
              <span className="detail-label">Safety Shield Action:</span>
              <span className="detail-value text-warning">Awaiting Signature</span>
            </div>
          </div>

          <div className="risk-consent-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={isChecked}
                onChange={(e) => setIsChecked(e.target.checked)}
              />
              <span>I understand that this action modifies the active database state.</span>
            </label>

            <div className="confirm-text-group">
              <label htmlFor="confirmInput">Type <strong>"confirm"</strong> to sign and execute:</label>
              <input
                id="confirmInput"
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="Type confirm"
                className="confirm-text-input"
              />
            </div>
          </div>
        </div>

        <div className="risk-modal-footer">
          <button className="btn-secondary" onClick={onCancel}>
            Cancel Operation
          </button>
          <button
            className={`btn-danger ${!isConfirmed ? 'btn-disabled' : ''}`}
            onClick={onConfirm}
            disabled={!isConfirmed}
          >
            Execute Query
          </button>
        </div>
      </div>
    </div>
  );
};
