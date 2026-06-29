import { useState } from 'react';
import './App.css';
import { SCHEMA_TEMPLATES } from './db/schemaTemplates';
import type { SchemaTemplate } from './db/schemaTemplates';
import { SchemaExplorer } from './components/SchemaExplorer';
import { QueryInput } from './components/QueryInput';
import { QueryEditor } from './components/QueryEditor';
import { QueryExplanation } from './components/QueryExplanation';
import { ImpactAnalyzer } from './components/ImpactAnalyzer';
import { ResultsGrid } from './components/ResultsGrid';
import { HistoryLog } from './components/HistoryLog';
import type { HistoryItem } from './components/HistoryLog';
import { SettingsModal } from './components/SettingsModal';
import { AuthScreen } from './components/Auth/AuthScreen';
import { SecurityDashboard } from './components/SecurityDashboard';
import { RiskConfirmationModal } from './components/RiskConfirmationModal';
import { QueryOptimizer } from './components/QueryOptimizer';
import { useAuth } from './context/AuthContext';
import type { GeneratedQuery } from './utils/nlpTranslator';

type ActiveTab = 'results' | 'explanation' | 'impact' | 'history' | 'security' | 'optimizer';
type ActivePage = 'dashboard' | 'assistant' | 'database' | 'history' | 'analytics' | 'optimizer' | 'security' | 'users' | 'settings';
type ThemeMode = 'dark' | 'light';

function App() {
  const { user, loading, authFetch } = useAuth();

  const [activeSchema, setActiveSchema] = useState<SchemaTemplate>(SCHEMA_TEMPLATES[0]);
  const [queries, setQueries] = useState<GeneratedQuery[]>([]);
  const [selectedQueryIndex, setSelectedQueryIndex] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(false);
  const [recommendedSchemaId, setRecommendedSchemaId] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string>('');
  const [dbEngine, setDbEngine] = useState<string>(() => localStorage.getItem('sql_generator_db_engine') || 'sqlite');
  const [activeTab, setActiveTab] = useState<ActiveTab>('results');
  const [activePage, setActivePage] = useState<ActivePage>('assistant');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => (localStorage.getItem('querycraft_theme') as ThemeMode) || 'dark');
  const [executionResult, setExecutionResult] = useState<any>(null);
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    const saved = localStorage.getItem('sql_generator_history');
    return saved ? JSON.parse(saved) : [];
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [useAi, setUseAi] = useState<boolean>(() => {
    const saved = localStorage.getItem('sql_generator_use_ai');
    return saved ? JSON.parse(saved) === 'true' : false;
  });
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem('sql_generator_api_key') || '');
  const [pendingSql, setPendingSql] = useState<string>('');
  const [showRiskModal, setShowRiskModal] = useState(false);
  const [pendingRiskLevel, setPendingRiskLevel] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('LOW');
  const [pendingEstRows, setPendingEstRows] = useState(0);

  const handleSchemaChange = (schemaId: string) => {
    const nextSchema = SCHEMA_TEMPLATES.find(s => s.id === schemaId) || SCHEMA_TEMPLATES[0];
    setActiveSchema(nextSchema);
    setQueries([]);
    setSelectedQueryIndex(0);
    setExecutionResult(null);
    setActiveTab('results');
  };

  const handleUpdateSchema = (updatedSchema: SchemaTemplate) => setActiveSchema(updatedSchema);

  const handleTranslate = async (prompt: string, engine: string = dbEngine) => {
    setLastPrompt(prompt);
    setDbEngine(engine);
    localStorage.setItem('sql_generator_db_engine', engine);
    setIsLoading(true);
    setExecutionResult(null);

    const lower = prompt.toLowerCase();
    const universityScore = (lower.match(/\b(student|students|cgpa|gpa|major|enroll|enrollment|enrollments|course|courses|grade|credits)\b/g) || []).length;
    const ecommerceScore = (lower.match(/\b(customer|customers|order|orders|product|products|price|stock|quantity|items|category|purchase)\b/g) || []).length;
    const hrScore = (lower.match(/\b(employee|employees|salary|salaries|manager|department|departments|hire|dept)\b/g) || []).length;

    let recommendation: string | null = null;
    if (universityScore > 0 && universityScore > ecommerceScore && universityScore > hrScore) recommendation = 'university';
    else if (ecommerceScore > 0 && ecommerceScore > universityScore && ecommerceScore > hrScore) recommendation = 'ecommerce';
    else if (hrScore > 0 && hrScore > universityScore && hrScore > ecommerceScore) recommendation = 'hr';
    setRecommendedSchemaId(recommendation && recommendation !== activeSchema.id ? recommendation : null);

    try {
      const res = await authFetch('/api/queries/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, schemaTemplate: activeSchema, apiKey: useAi ? apiKey : undefined, dbEngine: engine })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setQueries(data.queries);
        setSelectedQueryIndex(0);
        setActiveTab('explanation');
        setActivePage('assistant');
      } else {
        alert(data.message || 'Translation failed.');
      }
    } catch (e: any) {
      alert('Network error during NLP translation.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSchemaChangeAndTranslate = async (schemaId: string, prompt: string) => {
    const nextSchema = SCHEMA_TEMPLATES.find(s => s.id === schemaId) || SCHEMA_TEMPLATES[0];
    setActiveSchema(nextSchema);
    setExecutionResult(null);
    setRecommendedSchemaId(null);
    setIsLoading(true);

    try {
      const res = await authFetch('/api/queries/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, schemaTemplate: nextSchema, apiKey: useAi ? apiKey : undefined, dbEngine })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setQueries(data.queries);
        setSelectedQueryIndex(0);
        setActiveTab('explanation');
        setActivePage('assistant');
      } else {
        alert(data.message || 'Translation failed.');
      }
    } catch (e) {
      alert('Network error during translation.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleExecute = async (sql: string) => {
    if (!user) return;
    if (user.role === 'Viewer') {
      setExecutionResult({ success: false, error: 'Access Denied: Viewers do not have execution permissions on QueryCraft AI. Please contact your system administrator to request an Analyst or Database Manager role.' });
      setActiveTab('results');
      return;
    }

    try {
      const dryRunRes = await authFetch('/api/queries/dry-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql })
      });
      const dryData = await dryRunRes.json();
      if (dryData.success && dryData.analysis.requiresConfirmation) {
        setPendingSql(sql);
        setPendingRiskLevel(dryData.analysis.riskLevel);
        setPendingEstRows(dryData.analysis.affectedRowsEstimate);
        setShowRiskModal(true);
        return;
      }
      await executeQueryOnBackend(sql);
    } catch (e) {
      setExecutionResult({ success: false, error: 'Failed to run dry-run validation.' });
    }
  };

  const executeQueryOnBackend = async (sql: string) => {
    setShowRiskModal(false);
    setExecutionResult(null);

    try {
      const res = await authFetch('/api/queries/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql, schemaId: activeSchema.id, prompt: lastPrompt })
      });
      const data = await res.json();
      let transformedResult;
      if (res.status === 202 && data.requiresApproval) {
        transformedResult = { success: true, rows: [], columns: [], affectedRows: 0, executionTimeMs: 0, approvalMessage: data.message, requestId: data.requestId };
      } else if (res.ok && data.success) {
        transformedResult = { success: true, rows: data.data || [], columns: data.data && data.data.length > 0 ? Object.keys(data.data[0]) : [], affectedRows: data.rowsAffected, executionTimeMs: data.executionTimeMs };
      } else {
        transformedResult = { success: false, error: data.message || 'Database error occurred' };
      }

      setExecutionResult(transformedResult);
      setActiveTab('results');
      setActivePage('assistant');

      const activePrompt = queries[selectedQueryIndex]?.description ? `Goal: ${queries[selectedQueryIndex].description}` : 'Manual SQL Execution';
      const newLogItem: HistoryItem = { id: Date.now().toString(), timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), prompt: activePrompt, sql, success: transformedResult.success, starred: false };
      const updatedHistory = [newLogItem, ...history].slice(0, 50);
      setHistory(updatedHistory);
      localStorage.setItem('sql_generator_history', JSON.stringify(updatedHistory));
    } catch (e) {
      setExecutionResult({ success: false, error: 'Network connection lost during execution.' });
    }
  };

  const handleResetDb = async () => {
    if (window.confirm('Are you sure you want to reset mock schemas? All table alterations, updates, and deletes will be re-seeded.')) {
      try {
        await authFetch('/api/queries/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sql: 'VACUUM;', schemaId: activeSchema.id })
        });
        alert('SQLite Mock Database reset successful!');
        setExecutionResult(null);
      } catch (e) {
        alert('Failed to reset database schemas.');
      }
    }
  };

  const handleSelectHistoryItem = (item: HistoryItem) => {
    setQueries([{ sql: item.sql, description: item.prompt, confidence: 1.0 }]);
    setSelectedQueryIndex(0);
    setActiveTab('results');
    setActivePage('assistant');
  };

  const handleToggleStar = (id: string) => {
    const updatedHistory = history.map(item => item.id === id ? { ...item, starred: !item.starred } : item);
    setHistory(updatedHistory);
    localStorage.setItem('sql_generator_history', JSON.stringify(updatedHistory));
  };

  const handleSaveSettings = (key: string, enabled: boolean) => {
    setApiKey(key);
    setUseAi(enabled);
    localStorage.setItem('sql_generator_api_key', key);
    localStorage.setItem('sql_generator_use_ai', enabled ? 'true' : 'false');
  };

  const handleApplyOptimizedSql = (optimizedSql: string) => {
    if (queries.length === 0) return;
    const updated = [...queries];
    updated[selectedQueryIndex] = { ...updated[selectedQueryIndex], sql: optimizedSql };
    setQueries(updated);
    setActivePage('assistant');
    alert('Optimized SQL loaded into editor!');
  };

  const handleThemeToggle = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    localStorage.setItem('querycraft_theme', nextTheme);
  };

  const handleWorkflowStepClick = (step: string) => {
    const sectionIdByStep: Record<string, string> = {
      Prompt: 'prompt-workflow-section',
      SQL: 'sql-workflow-section',
      Analysis: 'analysis-workflow-section',
      Preview: 'analysis-workflow-section',
      Run: 'sql-workflow-section'
    };

    setActivePage('assistant');
    if (step === 'SQL') setActiveTab('explanation');
    if (step === 'Analysis') setActiveTab('impact');
    if (step === 'Preview') setActiveTab('results');
    if (step === 'Run') {
      if (activeSql) {
        handleExecute(activeSql);
      } else {
        setActiveTab('explanation');
      }
    }

    requestAnimationFrame(() => {
      document.getElementById(sectionIdByStep[step])?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const activeSql = queries[selectedQueryIndex]?.sql || '';
  const selectedQuery = queries[selectedQueryIndex];
  const totalQueries = history.length;
  const successfulQueries = history.filter(item => item.success).length;
  const failedQueries = Math.max(totalQueries - successfulQueries, 0);
  const pendingApprovals = executionResult?.approvalMessage ? 1 : 0;
  const confidence = selectedQuery ? Math.round(selectedQuery.confidence * 100) : 0;
  const currentStep = executionResult ? 5 : activeSql ? 3 : isLoading ? 2 : 1;
  const isAdminOrSuper = ['Admin', 'Super Admin'].includes(user?.role || '');

  if (loading) {
    return <div className="app-loading"><div className="spinner"></div><p>QueryCraft AI workspace is loading...</p></div>;
  }

  if (!user) return <AuthScreen onSuccess={() => {}} />;

  const navItems: Array<{ id: ActivePage; label: string; icon: string }> = [
    { id: 'dashboard', label: 'Dashboard', icon: 'OV' },
    { id: 'assistant', label: 'AI SQL Assistant', icon: 'AI' },
    { id: 'database', label: 'Database Explorer', icon: 'DB' },
    { id: 'history', label: 'Query History', icon: 'QH' },
    { id: 'analytics', label: 'Analytics', icon: 'AN' },
    { id: 'optimizer', label: 'Query Optimizer', icon: 'OP' },
    { id: 'security', label: 'Security Center', icon: 'SE' },
    { id: 'users', label: 'User Management', icon: 'UM' },
    { id: 'settings', label: 'Settings', icon: 'ST' }
  ];

  const renderDashboard = () => (
    <div className="page-stack">
      <section className="hero-workspace">
        <div>
          <span className="eyebrow">Production SQL workspace</span>
          <h2>QueryCraft AI Workspace</h2>
          <p>Translate business questions into governed SQL, inspect execution impact, and route sensitive changes through approval with role-aware controls.</p>
        </div>
        <button className="btn-primary enterprise-cta" onClick={() => setActivePage('assistant')}>Open Assistant</button>
      </section>
      <section className="status-strip" aria-label="Workspace status">
        <div><span>Environment</span><strong>Local secure sandbox</strong></div>
        <div><span>Schema</span><strong>{activeSchema.name}</strong></div>
        <div><span>Access</span><strong>{user.role}</strong></div>
        <div><span>Engine</span><strong>{dbEngine.toUpperCase()}</strong></div>
      </section>
      <section className="metrics-grid">
        {[
          ['Total Queries', totalQueries], ['Successful Queries', successfulQueries], ['Failed Queries', failedQueries],
          ['Average Response', executionResult?.executionTimeMs ? `${executionResult.executionTimeMs} ms` : '0 ms'],
          ['Database Count', SCHEMA_TEMPLATES.length], ['Users', isAdminOrSuper ? 'Admin access' : 'Role limited'],
          ['Pending Approvals', pendingApprovals], ['AI Accuracy', confidence ? `${confidence}%` : 'Ready']
        ].map(([label, value]) => <article className="metric-card" key={label}><span>{label}</span><strong>{value}</strong></article>)}
      </section>
      <section className="analytics-grid">
        <div className="insight-panel"><div className="panel-heading"><h3>Daily Usage</h3><span>Last 7 sessions</span></div><div className="bar-chart" aria-label="Daily usage chart">{[38, 64, 42, 78, 55, 86, 70].map((height, index) => <span key={index} style={{ height: `${height}%` }} />)}</div></div>
        <div className="insight-panel"><div className="panel-heading"><h3>Workflow Health</h3><span>Current run</span></div><div className="donut-summary"><div className="donut-ring">{confidence || 96}%</div><div><p>Quality combines SQL confidence, execution status, and approval readiness.</p><button className="btn-secondary" onClick={() => setActivePage('analytics')}>View Analytics</button></div></div></div>
      </section>
    </div>
  );

  const renderAssistant = () => (
    <div className="assistant-layout">
      <section className="workflow-panel">
        <div className="workflow-stepper">{['Prompt', 'SQL', 'Analysis', 'Preview', 'Run'].map((label, index) => <button type="button" className={`workflow-step ${currentStep >= index + 1 ? 'active' : ''}`} key={label} onClick={() => handleWorkflowStepClick(label)}><span>{index + 1}</span><p>{label}</p></button>)}</div>
        <div id="prompt-workflow-section">
          <QueryInput schemaId={activeSchema.id} onTranslate={handleTranslate} isLoading={isLoading} useAi={useAi} hasApiKey={!!apiKey} dbEngine={dbEngine} onDbEngineChange={(engine) => { setDbEngine(engine); localStorage.setItem('sql_generator_db_engine', engine); }} />
        </div>
        {recommendedSchemaId && <div className="schema-recommendation-banner animate-zoom"><span className="banner-text"><strong>Suggestion:</strong> This prompt references the <strong>{SCHEMA_TEMPLATES.find(s => s.id === recommendedSchemaId)?.name}</strong>.</span><button className="btn-switch-recommendation" onClick={() => handleSchemaChangeAndTranslate(recommendedSchemaId, lastPrompt)}>Switch Database Schema</button></div>}
        <div id="sql-workflow-section">
          <QueryEditor queries={queries} selectedQueryIndex={selectedQueryIndex} onSelectQueryIndex={setSelectedQueryIndex} onExecute={handleExecute} onResetDb={handleResetDb} />
        </div>
      </section>
      <section id="analysis-workflow-section" className="workspace-tabs-card glass-card">
        <div className="workspace-tabs-header">
          {[
            ['results', 'Results', '▦'],
            ['explanation', 'Explanation', '☰'],
            ['impact', 'Impact', '◇'],
            ['optimizer', 'Optimize', '↗']
          ].map(([id, label, icon]) => (
            <button key={id} className={`workspace-tab ${activeTab === id ? 'active' : ''}`} onClick={() => setActiveTab(id as ActiveTab)}>
              <span className="workspace-tab-icon">{icon}</span>
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="workspace-tab-content">
          {activeTab === 'results' && <ResultsGrid result={executionResult} />}
          {activeTab === 'explanation' && <QueryExplanation sql={activeSql} schema={activeSchema} />}
          {activeTab === 'impact' && <ImpactAnalyzer sql={activeSql} dbData={{}} schema={activeSchema} confidence={confidence} executionResult={executionResult} />}
          {activeTab === 'optimizer' && <QueryOptimizer sql={activeSql} schemaId={activeSchema.id} onApplyOptimizedSql={handleApplyOptimizedSql} />}
        </div>
      </section>
    </div>
  );

  const renderMainPage = () => {
    if (activePage === 'dashboard') return renderDashboard();
    if (activePage === 'assistant') return renderAssistant();
    if (activePage === 'database') return <div className="single-page-panel"><SchemaExplorer activeSchema={activeSchema} onSchemaChange={handleSchemaChange} onUpdateSchema={handleUpdateSchema} /></div>;
    if (activePage === 'history') return <div className="single-page-panel"><HistoryLog history={history} onSelectHistoryItem={handleSelectHistoryItem} onToggleStar={handleToggleStar} /></div>;
    if (activePage === 'optimizer') return <div className="single-page-panel"><QueryOptimizer sql={activeSql} schemaId={activeSchema.id} onApplyOptimizedSql={handleApplyOptimizedSql} /></div>;
    if (activePage === 'security') return <div className="single-page-panel">{isAdminOrSuper ? <SecurityDashboard /> : <div className="empty-state glass-card"><p>Security Center requires an Admin or Super Admin role.</p></div>}</div>;
    if (activePage === 'settings') return <div className="single-page-panel settings-page-card"><h2>Workspace Settings</h2><p>Manage AI provider settings, profile preferences, sessions, and theme from the account panel.</p><button className="btn-primary" onClick={() => setIsSettingsOpen(true)}>Open Account Settings</button></div>;
    if (activePage === 'analytics') {
      const successRate = totalQueries ? Math.round((successfulQueries / totalQueries) * 100) : 100;

      return (
        <div className="page-stack">
          <section className="metrics-grid">
            <article className="metric-card"><span>Run Volume</span><strong>{totalQueries}</strong></article>
            <article className="metric-card"><span>Success Rate</span><strong>{totalQueries ? `${successRate}%` : 'Ready'}</strong></article>
            <article className="metric-card"><span>Current Confidence</span><strong>{confidence ? `${confidence}%` : 'No query'}</strong></article>
            <article className="metric-card"><span>Pending Reviews</span><strong>{pendingApprovals}</strong></article>
          </section>
          <section className="analytics-grid">
            <div className="insight-panel"><div className="panel-heading"><h3>Execution Trend</h3><span>Recent activity</span></div><div className="bar-chart" aria-label="Execution trend chart">{[52, 46, 66, 71, 60, 82, Math.max(confidence, 44)].map((height, index) => <span key={index} style={{ height: `${height}%` }} />)}</div></div>
            <div className="insight-panel"><div className="panel-heading"><h3>Reliability</h3><span>Workspace history</span></div><div className="donut-summary"><div className="donut-ring">{successRate}%</div><div><p>Reliability is calculated from successful executions stored in local query history.</p><button className="btn-secondary" onClick={() => setActivePage('history')}>Open History</button></div></div></div>
          </section>
        </div>
      );
    }

    return (
      <div className="page-stack">
        <section className="hero-workspace">
          <div>
            <span className="eyebrow">Access control</span>
            <h2>User Management</h2>
            <p>Review your current role and route privileged work through the security center.</p>
          </div>
          <button className="btn-primary enterprise-cta" onClick={() => setActivePage('security')}>Open Security</button>
        </section>
        <section className="metrics-grid">
          <article className="metric-card"><span>Signed In As</span><strong>{user.username}</strong></article>
          <article className="metric-card"><span>Role</span><strong>{user.role}</strong></article>
          <article className="metric-card"><span>Security Access</span><strong>{isAdminOrSuper ? 'Enabled' : 'Limited'}</strong></article>
          <article className="metric-card"><span>Active Database</span><strong>{activeSchema.name}</strong></article>
        </section>
      </div>
    );
  };

  return (
    <div className={`app-container enterprise-shell theme-${theme} ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <header className="app-header">
        <div className="logo-section">
          <button className="nav-collapse-btn" onClick={() => setSidebarCollapsed(!sidebarCollapsed)} aria-label="Toggle sidebar"><span></span><span></span><span></span></button>
          <div className="logo-icon"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" /></svg></div>
          <div className="app-title"><h1>QueryCraft AI</h1><span className="app-subtitle">{activePage.charAt(0).toUpperCase() + activePage.slice(1)} / {activeSchema.name}</span></div>
        </div>
        <div className="header-actions">
          <div className="global-search"><span>Search</span><input aria-label="Search workspace" placeholder="Queries, tables, users..." /></div>
          <button className="icon-shell-button" aria-label="Notifications"><span className="notification-dot"></span>NT</button>
          <button className="icon-shell-button" onClick={handleThemeToggle} aria-label="Toggle theme">{theme === 'dark' ? 'LT' : 'DK'}</button>
          <div className="user-welcome-badge"><span className="welcome-name">{user.username}</span><span className={`role-badge role-${user.role.replace(' ', '-').toLowerCase()}`}>{user.role}</span></div>
          <button className="btn-settings" onClick={() => setIsSettingsOpen(true)}><svg fill="none" stroke="currentColor" viewBox="0 0 24 24" width="16" height="16"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg><span>Account</span></button>
        </div>
      </header>
      <main className="dashboard-body">
        <aside className="enterprise-sidebar">
          <div className="database-switcher"><span>Current Database</span><select value={activeSchema.id} onChange={(e) => handleSchemaChange(e.target.value)}>{SCHEMA_TEMPLATES.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <nav className="side-nav" aria-label="Workspace navigation">{navItems.map(item => <button key={item.id} className={`side-nav-item ${activePage === item.id ? 'active' : ''}`} onClick={() => { setActivePage(item.id); if (item.id === 'security') setActiveTab('security'); if (item.id === 'history') setActiveTab('history'); if (item.id === 'optimizer') setActiveTab('optimizer'); }}><span className="nav-icon">{item.icon}</span><span className="nav-label">{item.label}</span></button>)}</nav>
        </aside>
        <section className="center-workspace enterprise-main">{renderMainPage()}</section>
      </main>
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} apiKey={apiKey} useAi={useAi} onSave={handleSaveSettings} />
      {showRiskModal && <RiskConfirmationModal sql={pendingSql} riskLevel={pendingRiskLevel} estimatedRows={pendingEstRows} onConfirm={() => executeQueryOnBackend(pendingSql)} onCancel={() => setShowRiskModal(false)} />}
    </div>
  );
}

export default App;
