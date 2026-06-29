import React, { useMemo, useState } from 'react';
import type { ExecutionResult } from '../db/mockDbEngine';

interface ResultsGridProps {
  result: ExecutionResult | null;
}

type SortState = {
  column: string;
  direction: 'asc' | 'desc';
} | null;

const textEncoder = new TextEncoder();

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

const crc32 = (bytes: Uint8Array) => {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const writeUint16 = (target: number[], value: number) => {
  target.push(value & 0xff, (value >>> 8) & 0xff);
};

const writeUint32 = (target: number[], value: number) => {
  target.push(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff);
};

const createZip = (files: Array<{ name: string; content: string }>) => {
  const output: number[] = [];
  const centralDirectory: number[] = [];

  files.forEach(file => {
    const nameBytes = textEncoder.encode(file.name);
    const contentBytes = textEncoder.encode(file.content);
    const checksum = crc32(contentBytes);
    const localHeaderOffset = output.length;

    writeUint32(output, 0x04034b50);
    writeUint16(output, 20);
    writeUint16(output, 0);
    writeUint16(output, 0);
    writeUint16(output, 0);
    writeUint16(output, 0);
    writeUint32(output, checksum);
    writeUint32(output, contentBytes.length);
    writeUint32(output, contentBytes.length);
    writeUint16(output, nameBytes.length);
    writeUint16(output, 0);
    output.push(...nameBytes, ...contentBytes);

    writeUint32(centralDirectory, 0x02014b50);
    writeUint16(centralDirectory, 20);
    writeUint16(centralDirectory, 20);
    writeUint16(centralDirectory, 0);
    writeUint16(centralDirectory, 0);
    writeUint16(centralDirectory, 0);
    writeUint16(centralDirectory, 0);
    writeUint32(centralDirectory, checksum);
    writeUint32(centralDirectory, contentBytes.length);
    writeUint32(centralDirectory, contentBytes.length);
    writeUint16(centralDirectory, nameBytes.length);
    writeUint16(centralDirectory, 0);
    writeUint16(centralDirectory, 0);
    writeUint16(centralDirectory, 0);
    writeUint16(centralDirectory, 0);
    writeUint32(centralDirectory, 0);
    writeUint32(centralDirectory, localHeaderOffset);
    centralDirectory.push(...nameBytes);
  });

  const centralDirectoryOffset = output.length;
  output.push(...centralDirectory);
  writeUint32(output, 0x06054b50);
  writeUint16(output, 0);
  writeUint16(output, 0);
  writeUint16(output, files.length);
  writeUint16(output, files.length);
  writeUint32(output, centralDirectory.length);
  writeUint32(output, centralDirectoryOffset);
  writeUint16(output, 0);

  return new Uint8Array(output);
};

const escapeXml = (value: unknown) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

const columnName = (index: number) => {
  let name = '';
  let current = index + 1;
  while (current > 0) {
    const remainder = (current - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    current = Math.floor((current - 1) / 26);
  }
  return name;
};

const createXlsxBlob = (columns: string[], rows: Array<Record<string, any>>) => {
  const allRows = [columns, ...rows.map(row => columns.map(column => row[column]))];
  const sheetRows = allRows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) => {
      const reference = `${columnName(columnIndex)}${rowIndex + 1}`;
      if (typeof value === 'number' && Number.isFinite(value)) {
        return `<c r="${reference}"><v>${value}</v></c>`;
      }
      return `<c r="${reference}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
    }).join('');
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join('');

  const files = [
    { name: '[Content_Types].xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: '_rels/.rels', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Query Results" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>` },
    { name: 'xl/worksheets/sheet1.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>` }
  ];

  return new Blob([createZip(files)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
};

export const ResultsGrid: React.FC<ResultsGridProps> = ({ result }) => {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortState>(null);
  const [page, setPage] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const pageSize = 25;
  const rows = result?.success ? (result.rows || []) : [];
  const columns = result?.success ? (result.columns || []) : [];

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    let nextRows = rows;

    if (query) {
      nextRows = rows.filter(row =>
        columns.some(column => String(row[column] ?? '').toLowerCase().includes(query))
      );
    }

    if (sort) {
      nextRows = [...nextRows].sort((a, b) => {
        const left = a[sort.column];
        const right = b[sort.column];
        const leftValue = typeof left === 'number' ? left : String(left ?? '').toLowerCase();
        const rightValue = typeof right === 'number' ? right : String(right ?? '').toLowerCase();
        if (leftValue < rightValue) return sort.direction === 'asc' ? -1 : 1;
        if (leftValue > rightValue) return sort.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return nextRows;
  }, [columns, rows, search, sort]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const serializeRows = () => {
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    return [columns.join(','), ...filteredRows.map(row => columns.map(column => escape(row[column])).join(','))].join('\n');
  };

  const downloadFile = (extension: 'csv' | 'xlsx') => {
    const isCsv = extension === 'csv';
    const blob = isCsv
      ? new Blob([serializeRows()], { type: 'text/csv;charset=utf-8;' })
      : createXlsxBlob(columns, filteredRows);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `query-results.${extension}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copyResults = async () => {
    await navigator.clipboard.writeText(serializeRows());
  };

  const toggleSort = (column: string) => {
    setPage(1);
    setSort(current => current?.column === column && current.direction === 'asc' ? { column, direction: 'desc' } : { column, direction: 'asc' });
  };

  if (!result) {
    return (
      <div className="results-panel glass-card empty-state">
        <svg className="empty-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" width="48" height="48">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
        </svg>
        <p>Run a query to view execution records and stats.</p>
      </div>
    );
  }

  const approvalMessage = (result as any).approvalMessage;
  if (approvalMessage) {
    return (
      <div className="results-panel glass-card">
        <div className="write-success-card">
          <h4>Approval Required</h4>
          <p>{approvalMessage}</p>
          {(result as any).requestId && <p>Request ID: <strong>{(result as any).requestId}</strong></p>}
        </div>
      </div>
    );
  }

  if (!result.success) {
    return (
      <div className="results-panel glass-card error-state">
        <div className="error-header">
          <span className="err-mark">!</span>
          <h4>SQL Execution Failure</h4>
        </div>
        <div className="error-body">
          <pre className="error-message">{result.error}</pre>
        </div>
        <p className="error-footer">
          Please check your table and column names, ensure standard SQL syntax, and verify join conditions.
        </p>
      </div>
    );
  }

  const { affectedRows = 0, executionTimeMs } = result;
  const isSelect = Array.isArray(rows) && columns.length > 0;

  return (
    <div className={`results-panel glass-card ${isFullscreen ? 'fullscreen-results' : ''}`}>
      <div className="panel-header results-panel-header">
        <div className="title-area">
          <svg className="icon success-glow" fill="none" stroke="currentColor" viewBox="0 0 24 24" width="20" height="20">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h3>Execution Results</h3>
        </div>
        <div className="execution-stats">
          <span className="stat-badge success">Success</span>
          <span className="stat-item">Rows: <strong>{filteredRows.length || affectedRows}</strong></span>
          <span className="stat-item">Speed: <strong>{executionTimeMs} ms</strong></span>
        </div>
      </div>

      <div className="results-toolbar">
        <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search within results" aria-label="Search within results" />
        <div className="results-actions">
          <button onClick={() => downloadFile('csv')} disabled={!isSelect}>CSV</button>
          <button onClick={() => downloadFile('xlsx')} disabled={!isSelect}>Excel</button>
          <button onClick={copyResults} disabled={!isSelect}>Copy</button>
          <button onClick={() => setIsFullscreen(value => !value)}>{isFullscreen ? 'Exit' : 'Full Screen'}</button>
        </div>
      </div>

      <div className="results-container">
        {isSelect && rows.length > 0 ? (
          <>
            <div className="table-scroll-container">
              <table className="results-table">
                <thead>
                  <tr>
                    {columns.map(col => (
                      <th key={col}>
                        <button className="sort-header-button" onClick={() => toggleSort(col)}>
                          {col}
                          <span>{sort?.column === col ? (sort.direction === 'asc' ? '↑' : '↓') : '↕'}</span>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row, rowIdx) => (
                    <tr key={rowIdx}>
                      {columns.map(col => {
                        const cellValue = row[col];
                        const isNumber = typeof cellValue === 'number';
                        const displayValue = cellValue === null || cellValue === undefined ? <span className="null-val">NULL</span> : cellValue;

                        return (
                          <td key={col} className={isNumber ? 'text-right font-mono' : ''}>
                            {displayValue}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="results-pagination">
              <span>Page {currentPage} of {totalPages}</span>
              <div>
                <button onClick={() => setPage(value => Math.max(1, value - 1))} disabled={currentPage === 1}>Previous</button>
                <button onClick={() => setPage(value => Math.min(totalPages, value + 1))} disabled={currentPage === totalPages}>Next</button>
              </div>
            </div>
          </>
        ) : isSelect && rows.length === 0 ? (
          <div className="empty-results">
            <p>Empty Set: No records matched the query criteria.</p>
          </div>
        ) : (
          <div className="write-success-card">
            <h4>Transaction Applied Successfully</h4>
            <p>Modified <strong>{affectedRows}</strong> record(s) inside the mock database engine in {executionTimeMs}ms.</p>
          </div>
        )}
      </div>
    </div>
  );
};
