import React, { useState, useEffect } from "react";
import axios from "axios";
import CreateTaskForm from "./CreateTaskForm";
import "./ProjectHelpAgent.css";

const ProjectHelpAgent = () => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [authRequired, setAuthRequired] = useState(false);
  const [searchHistory, setSearchHistory] = useState([]);
  const [showAdvancedSearch, setShowAdvancedSearch] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [filters, setFilters] = useState({
    status: "",
    priority: "",
    assignedTo: "",
    dateRange: ""
  });

  useEffect(() => {
    const saved = localStorage.getItem("projectHelpSearchHistory");
    if (saved) {
      try {
        setSearchHistory(JSON.parse(saved));
      } catch (_) {}
    }
  }, []);

  const handleSearch = async () => {
    const q = query.trim();
    if (!q) {
      setError("Please enter a task description to search.");
      return;
    }

    setLoading(true);
    setError("");
    setAuthRequired(false);

    try {
      const payload = { query: q, ...filters };
      const res = await axios.post(
        "http://localhost:3001/api/search-tasks",
        payload,
        { withCredentials: true }
      );

      if (res.data?.success) {
        setResults(res.data.tasks || []);

        const newHistory = [q, ...searchHistory.filter((h) => h !== q)].slice(0, 10);
        setSearchHistory(newHistory);
        localStorage.setItem("projectHelpSearchHistory", JSON.stringify(newHistory));
      } else {
        setError("Failed to search tasks.");
      }
    } catch (err) {
      if (err?.response?.status === 401) {
        setAuthRequired(true);
        setError("Salesforce is not connected. Please connect to Salesforce.");
      } else {
        setError("Backend unreachable. Check http://localhost:3001.");
      }
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSearch();
    }
  };

  const clearResults = () => {
    setResults([]);
    setError("");
  };

  const handleTaskCreated = (newTask) => {
    setShowCreateForm(false);
    setQuery(newTask.subject);
    handleSearch();
  };

  return (
    <div className="project-help-agent">
      <div className="header-row">
        <h2>Project Help Agent</h2>

        <button
          onClick={() => setShowCreateForm(true)}
          className="create-task-button"
          disabled={showCreateForm}
        >
          + Create New Task
        </button>
      </div>

      <div className="search-bar">
        <input
          type="text"
          placeholder="Describe your task..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyPress}
        />
        <button onClick={handleSearch} disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </button>
        <button
          className="toggle-advanced"
          onClick={() => setShowAdvancedSearch((v) => !v)}
          aria-expanded={showAdvancedSearch}
        >
          {showAdvancedSearch ? "Hide Filters" : "Show Filters"}
        </button>
      </div>

      {showAdvancedSearch && (
        <div className="advanced-filters">
          <div className="filter-row">
            <label>Status</label>
            <input
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              placeholder="e.g., In Progress"
            />
          </div>

          <div className="filter-row">
            <label>Priority</label>
            <input
              value={filters.priority}
              onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
              placeholder="e.g., High"
            />
          </div>

          <div className="filter-row">
            <label>Assigned To</label>
            <input
              value={filters.assignedTo}
              onChange={(e) =>
                setFilters({ ...filters, assignedTo: e.target.value })
              }
              placeholder="Owner name contains..."
            />
          </div>

          <div className="filter-row">
            <label>Date Range</label>
            <select
              value={filters.dateRange}
              onChange={(e) =>
                setFilters({ ...filters, dateRange: e.target.value })
              }
            >
              <option value="">Any time</option>
              <option value="today">Today</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
              <option value="quarter">This quarter</option>
            </select>
          </div>
        </div>
      )}

      {error && (
        <div className="error-message">
          <p>❌ {error}</p>

          {authRequired && (
            <a
              href="http://localhost:3001/auth/salesforce"
              target="_blank"
              rel="noopener noreferrer"
              className="connect-cta"
            >
              🔐 Connect to Salesforce
            </a>
          )}

          <button className="clear-button" onClick={clearResults}>
            Clear
          </button>
        </div>
      )}

      {loading && (
        <div className="loading">
          <div className="spinner"></div>
          <p>🔄 Searching for similar tasks...</p>
        </div>
      )}

      {showCreateForm && (
        <div className="create-task-container">
          <CreateTaskForm
            onTaskCreated={handleTaskCreated}
            onCancel={() => setShowCreateForm(false)}
          />
        </div>
      )}

      {!loading && !showCreateForm && results.length > 0 && (
        <div className="results-section">
          <div className="results-header">
            <h3>Results</h3>

            <div className="history">
              {searchHistory.map((h, i) => (
                <button
                  key={i}
                  className="history-chip"
                  onClick={() => setQuery(h)}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>

          <div className="results-grid">
            {results.map((task, index) => (
              <div
                key={index}
                className={`task-card similarity-${(task.similarity || "low").toLowerCase()}`}
              >
                <div className="task-header">
                  <h3 className="task-name">{task.name}</h3>

                  <div className="task-badges">
                    {task.similarity && (
                      <span
                        className={`similarity-badge similarity-${task.similarity.toLowerCase()}`}
                      >
                        {task.similarity} Match
                      </span>
                    )}

                    {task.isPotentialDuplicate && (
                      <span className="duplicate-badge">
                        Duplicate?
                      </span>
                    )}

                    {task.status && (
                      <span
                        className={`status-badge status-${String(task.status)
                          .toLowerCase()
                          .replace(" ", "-")}`}
                      >
                        {task.status}
                      </span>
                    )}

                    {task.priority && (
                      <span
                        className={`priority-badge priority-${String(task.priority).toLowerCase()}`}
                      >
                        {task.priority}
                      </span>
                    )}
                  </div>
                </div>

                {task.description && (
                  <div className="task-description">
                    <p>{task.description}</p>
                  </div>
                )}

                {task.similaritySummary && (
                  <div className="similarity-summary">
                    <span className="detail-label">🤝 Why similar:</span>
                    <span className="detail-value">
                      {task.similaritySummary}
                    </span>
                  </div>
                )}

                <div className="details">
                  {task.createdDate && (
                    <div className="detail-item">
                      <span className="detail-label">📅 Created:</span>
                      <span className="detail-value">{task.createdDate}</span>
                    </div>
                  )}

                  {task.type && (
                    <div className="detail-item">
                      <span className="detail-label">🏷️ Type:</span>
                      <span className="detail-value">{task.type}</span>
                    </div>
                  )}
                </div>

                <div className="task-actions">
                  {task.salesforceUrl && (
                    <a
                      href={task.salesforceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="view-task-link"
                    >
                      🔗 View in Salesforce
                    </a>
                  )}

                  {typeof task.similarityScore === "number" && (
                    <button
                      className="similarity-info-button"
                      title={`Similarity Score: ${(task.similarityScore * 100).toFixed(1)}%`}
                    >
                      ℹ️
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {results.length === 0 && !loading && !error && !showCreateForm && (
        <div className="no-results">
          <div className="no-results-icon">🔍</div>
          <h3>No tasks found</h3>
          <p>Enter a task description above to find similar tasks.</p>

          <div className="help-text">
            <h4>💡 Tips for better results:</h4>
            <ul>
              <li>Be specific about the task</li>
              <li>Include keywords or technologies</li>
              <li>Mention type (bug fix, feature)</li>
              <li>Include module or project name</li>
              <li>Use advanced filters</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectHelpAgent;
