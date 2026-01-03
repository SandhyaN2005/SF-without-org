import React, { useEffect, useState } from "react";
import ErrorBoundary from '../components/ErrorBoundary';
import { getSummary, getInsights, chatWithAI } from '../ai/aiApi';
import axios from 'axios';
import './Dashboard.css';
import TaskDetails from '../components/TaskDetails';

// Create axios instance for task API
const taskApi = axios.create({
  baseURL: 'http://localhost:3001',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Task similarity implementation using LLaMA embeddings
class TaskSimilarityAnalyzer {
  constructor() {
    this.embeddingCache = new Map();
    this.similarityThreshold = 0.5; // Reduced threshold for better recall
    this.stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them']);
  }

  // Preprocess text for better embedding quality
  preprocessText(text) {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ') // Remove special characters
      .replace(/\s+/g, ' ') // Normalize whitespace
      .split(' ')
      .filter(word => word.length > 2 && !this.stopWords.has(word))
      .join(' ')
      .trim();
  }

  // Generate semantic embeddings for task descriptions using improved LLaMA model
  async generateEmbedding(text) {
    const preprocessedText = this.preprocessText(text);
    if (!preprocessedText) {
      return this.generateFallbackEmbedding(text);
    }

    // Check cache first
    const cacheKey = preprocessedText;
    if (this.embeddingCache.has(cacheKey)) {
      return this.embeddingCache.get(cacheKey);
    }

    try {
      // Call AI API to generate embedding using improved LLaMA model
      const response = await fetch('http://localhost:3001/api/ai/embedding', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: preprocessedText }),
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Failed to generate embedding');
      }

      const data = await response.json();
      const embedding = data.embedding;
      
      // Cache the embedding
      this.embeddingCache.set(cacheKey, embedding);
      return embedding;
    } catch (error) {
      console.error('Error generating embedding:', error);
      // Fallback: generate improved hash-based embedding
      return this.generateFallbackEmbedding(preprocessedText);
    }
  }

  // Improved fallback embedding generation using TF-IDF inspired approach
  generateFallbackEmbedding(text) {
    const words = text.toLowerCase().split(/\s+/).filter(word => word.length > 2);
    const embedding = new Array(384).fill(0);
    const wordFreq = new Map();
    
    // Calculate word frequencies
    words.forEach(word => {
      wordFreq.set(word, (wordFreq.get(word) || 0) + 1);
    });
    
    // Generate embedding with weighted word contributions
    words.forEach((word, index) => {
      const hash = this.hashCode(word);
      const weight = Math.log(1 + wordFreq.get(word)); // TF-IDF inspired weighting
      
      for (let i = 0; i < embedding.length; i++) {
        embedding[i] += weight * Math.sin(hash + i + index) / Math.sqrt(words.length);
      }
    });
    
    // Normalize the embedding
    const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
    return magnitude > 0 ? embedding.map(val => val / magnitude) : embedding;
  }

  hashCode(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash;
  }

  // Calculate cosine similarity between two embedding vectors
  calculateCosineSimilarity(embedding1, embedding2) {
    if (embedding1.length !== embedding2.length) {
      throw new Error('Embeddings must have the same length');
    }

    let dotProduct = 0;
    let magnitude1 = 0;
    let magnitude2 = 0;

    for (let i = 0; i < embedding1.length; i++) {
      dotProduct += embedding1[i] * embedding2[i];
      magnitude1 += embedding1[i] * embedding1[i];
      magnitude2 += embedding2[i] * embedding2[i];
    }

    magnitude1 = Math.sqrt(magnitude1);
    magnitude2 = Math.sqrt(magnitude2);

    if (magnitude1 === 0 || magnitude2 === 0) {
      return 0;
    }

    return dotProduct / (magnitude1 * magnitude2);
  }

  // Find similar tasks for a given task with improved scoring
  async findSimilarTasks(targetTask, allTasks, maxResults = 5) {
    if (!targetTask || !allTasks || allTasks.length === 0) {
      return [];
    }

    // Generate embedding for the target task with better text combination
    const targetText = this.combineTaskText(targetTask);
    if (!targetText) {
      return [];
    }

    const targetEmbedding = await this.generateEmbedding(targetText);
    const similarities = [];

    // Compare with all other tasks
    for (const task of allTasks) {
      if (task.id === targetTask.id) {
        continue; // Skip self-comparison
      }

      const taskText = this.combineTaskText(task);
      if (!taskText) {
        continue;
      }

      const taskEmbedding = await this.generateEmbedding(taskText);
      const similarity = this.calculateCosineSimilarity(targetEmbedding, taskEmbedding);
      
      // Apply additional scoring factors
      const adjustedSimilarity = this.adjustSimilarity(targetTask, task, similarity);

      if (adjustedSimilarity >= this.similarityThreshold) {
        similarities.push({
          task,
          similarity: adjustedSimilarity,
          similarityPercentage: Math.round(adjustedSimilarity * 100)
        });
      }
    }

    // Sort by similarity (highest first) and return top results
    return similarities
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, maxResults);
  }

  // Combine task text fields with better weighting
  combineTaskText(task) {
    const subject = (task.subject || '').trim();
    const description = (task.description || '').trim();
    
    // Give more weight to subject by repeating it
    return `${subject} ${subject} ${description}`.trim();
  }

  // Adjust similarity based on additional factors
  adjustSimilarity(targetTask, candidateTask, baseSimilarity) {
    let adjusted = baseSimilarity;
    
    // Boost similarity for same priority tasks
    if (targetTask.priority === candidateTask.priority) {
      adjusted += 0.05;
    }
    
    // Boost similarity for tasks with similar status
    if (targetTask.status === candidateTask.status) {
      adjusted += 0.03;
    }
    
    // Ensure similarity doesn't exceed 1.0
    return Math.min(adjusted, 1.0);
  }

  // Batch process all tasks to find all similar task groups
  async findAllSimilarTasks(tasks) {
    if (!tasks || tasks.length === 0) {
      return [];
    }

    const similarGroups = [];
    const processed = new Set();

    for (const task of tasks) {
      if (processed.has(task.id)) {
        continue;
      }

      const similarTasks = await this.findSimilarTasks(task, tasks);
      
      if (similarTasks.length > 0) {
        const group = {
          primaryTask: task,
          similarTasks,
          processed: false
        };
        similarGroups.push(group);
        
        // Mark all tasks in this group as processed
        processed.add(task.id);
        similarTasks.forEach(similar => processed.add(similar.task.id));
      }
    }

    return similarGroups;
  }
}

const Dashboard = () => {
  const [aiResponse, setAiResponse] = useState("");
  const [openChat, setOpenChat] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState({});
  const [recent, setRecent] = useState([]);
  const [alerts, setAlerts] = useState({});
  const [tasks, setTasks] = useState([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [taskError, setTaskError] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  
  // Task similarity states
  const [similarityAnalyzer] = useState(() => new TaskSimilarityAnalyzer());
  const [similarTaskGroups, setSimilarTaskGroups] = useState([]);
  const [isAnalyzingSimilarity, setIsAnalyzingSimilarity] = useState(false);
  const [showSimilarityPanel, setShowSimilarityPanel] = useState(false);
  const [selectedTaskSimilarity, setSelectedTaskSimilarity] = useState(null);

const handleAIInsights = async () => {
    try {
      setAiResponse("Generating insights...");
      const response = await getInsights();
      
      // Check if response is an object and has an insights property
      const insights = response?.insights || response;
      
      // Convert to string if it's an object
      const insightsText = typeof insights === 'object'
        ? JSON.stringify(insights, null, 2)
        : String(insights || "No insights available.");
      
      setAiResponse(insightsText);
    } catch (err) {
      console.error("AI Insights error:", err);
      setAiResponse("Failed to generate insights. Please try again.");
    }
  };

  const handleAIChat = async () => {
    if (!chatInput.trim()) return;
    try {
      const userMessage = chatInput;
      setChatInput("");
      setAiResponse(prev => prev ? `${prev}\n\nYou: ${userMessage}\nAI: Thinking...` : `You: ${userMessage}\nAI: Thinking...`);
      
      const data = await chatWithAI(userMessage);
      
      setAiResponse(prev => {
        const base = prev ? prev.split('\nAI: Thinking...')[0] : '';
        return `${base}\nAI: ${data.reply || "No response from AI."}`;
      });
    } catch (err) {
      console.error("AI Chat error:", err);
      setAiResponse(prev => `${prev}\nAI: Failed to send message. Please try again.`);
    }
  };

  const handleTaskClick = (task) => {
    setSelectedTask(task);
  };

  const handleCloseTaskDetails = () => {
    setSelectedTask(null);
  };

  // Task similarity functions
  const analyzeTaskSimilarity = async () => {
    if (!tasks || tasks.length === 0) {
      setAiResponse("No tasks available for similarity analysis.");
      return;
    }

    setIsAnalyzingSimilarity(true);
    setAiResponse("Analyzing task similarities using LLaMA embeddings...");

    try {
      const similarGroups = await similarityAnalyzer.findAllSimilarTasks(tasks);
      setSimilarTaskGroups(similarGroups);

      if (similarGroups.length === 0) {
        setAiResponse("No similar tasks found. All tasks appear to be unique.");
      } else {
        const summary = similarGroups.map(group => 
          `Task "${group.primaryTask.subject}" has ${group.similarTasks.length} similar task(s)`
        ).join('\n');
        
        setAiResponse(`Task Similarity Analysis Complete:\n\nFound ${similarGroups.length} group(s) of similar tasks:\n\n${summary}\n\nClick on any task to see its similar tasks in detail.`);
      }
    } catch (error) {
      console.error('Error analyzing task similarity:', error);
      setAiResponse("Failed to analyze task similarity. Please try again.");
    } finally {
      setIsAnalyzingSimilarity(false);
    }
  };

  const findSimilarTasksForTask = async (task) => {
    setIsAnalyzingSimilarity(true);
    setSelectedTaskSimilarity(null);

    try {
      const similarTasks = await similarityAnalyzer.findSimilarTasks(task, tasks);
      setSelectedTaskSimilarity({
        targetTask: task,
        similarTasks
      });
      setShowSimilarityPanel(true);
    } catch (error) {
      console.error('Error finding similar tasks:', error);
      setAiResponse("Failed to find similar tasks for the selected task.");
    } finally {
      setIsAnalyzingSimilarity(false);
    }
  };

  const closeSimilarityPanel = () => {
    setShowSimilarityPanel(false);
    setSelectedTaskSimilarity(null);
  };

  const getSimilarityColor = (percentage) => {
    if (percentage >= 70) return '#22c55e'; // High similarity - green
    if (percentage >= 55) return '#f59e0b'; // Medium similarity - amber
    return '#ef4444'; // Low similarity - red
  };

  const getSimilarityLabel = (percentage) => {
    if (percentage >= 70) return 'Very Similar';
    if (percentage >= 55) return 'Similar';
    return 'Possibly Related';
  };

  const fetchTasks = async () => {
    console.log('Starting to fetch tasks...');
    setIsLoadingTasks(true);
    setTaskError(null);
    
    try {
      console.log('Making API request to /api/dashboard/recent...');
      const response = await taskApi.get('/api/dashboard/recent');
      console.log('API Response received:', {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        dataType: typeof response.data,
        dataKeys: response.data ? Object.keys(response.data) : 'No data'
      });
      
      // Log raw response data for debugging
      console.log('Raw response data:', JSON.stringify(response.data, null, 2));
      
      // Function to extract tasks from different response structures
      const extractTasks = (data) => {
        if (!data) return [];
        
        // Case 1: Direct array
        if (Array.isArray(data)) {
          console.log('Found direct array of tasks');
          return data;
        }
        
        // Case 2: Common response structures
        const possibleArrayKeys = ['data', 'records', 'items', 'result', 'tasks'];
        for (const key of possibleArrayKeys) {
          if (Array.isArray(data[key])) {
            console.log(`Found tasks array in key: ${key}`);
            return data[key];
          }
        }
        
        // Case 3: Check if any direct property is an array
        const arrayValues = Object.values(data).filter(Array.isArray);
        if (arrayValues.length > 0) {
          console.log('Found array in direct properties');
          return arrayValues[0];
        }
        
        // Case 4: Single task object
        if (data && typeof data === 'object' && (data.Subject || data.subject || data.Task_Name)) {
          console.log('Found single task object');
          return [data];
        }
        
        // Case 5: Object with task objects as values
        const taskObjects = Object.values(data).filter(
          item => item && typeof item === 'object' && (item.Subject || item.subject || item.Task_Name)
        );
        if (taskObjects.length > 0) {
          console.log('Found task objects in values');
          return taskObjects;
        }
        
        console.warn('Could not identify task data structure');
        return [];
      };
      
      const tasksData = extractTasks(response.data);
      console.log(`Extracted ${tasksData.length} tasks`);
      
      // Process tasks to ensure consistent structure
      const processedTasks = tasksData
        .filter(task => task && (task.Subject || task.subject || task.Task_Name || task.name || task.title))
        .map(task => ({
          id: task.Id || task.id || `task-${Math.random().toString(36).substr(2, 9)}`,
          subject: task.Subject || task.subject || task.Task_Name || task.name || task.title || 'No Subject',
          priority: task.Priority || task.priority || 'Not specified',
          status: task.Status || task.status || 'Not specified',
          assignedTo: task.Owner?.Name || task.owner?.name || task.Assigned_To || task.assignedTo || 'Unassigned',
          dueDate: task.ActivityDate || task.activityDate || task.Due_Date || task.dueDate,
          raw: task // Keep original data for debugging
        }));
      
      console.log(`Processed ${processedTasks.length} valid tasks`);
      
      if (processedTasks.length > 0) {
        console.log('Sample task:', processedTasks[0]);
        setTasks(processedTasks);
      } else {
        console.warn('No valid tasks found in response');
        console.log('Full response data:', response.data);
        setTaskError('No tasks found or invalid task data received');
        setTasks([]);
      }
      
    } catch (err) {
      console.error('Error in fetchTasks:', {
        message: err.message,
        response: {
          status: err.response?.status,
          statusText: err.response?.statusText,
          data: err.response?.data
        },
        config: {
          url: err.config?.url,
          method: err.config?.method,
          headers: err.config?.headers
        },
        stack: err.stack
      });
      
      const errorMessage = err.response 
        ? `Server error: ${err.response.status} - ${err.response.statusText}`
        : err.message || 'Failed to fetch tasks';
      
      setTaskError(`Error: ${errorMessage}. Check console for details.`);
      setTasks([]);
    } finally {
      console.log('Finished fetching tasks');
      setIsLoadingTasks(false);
    }
  };

  const fetchSummary = async () => {
    try {
      const data = await getSummary();
      setSummary(data.summary || {});
    } catch (err) {
      console.error("Error fetching summary:", err);
      setError("Failed to load summary data");
      setSummary({});
    }
  };

  useEffect(() => {
    const initializeDashboard = async () => {
      try {
        await Promise.all([
          fetchSummary(),
          fetchTasks()
        ]);
      } catch (err) {
        setError("Failed to load dashboard data");
        console.error("Dashboard initialization error:", err);
      } finally {
        setIsLoading(false);
      }
    };

    initializeDashboard();
  }, []);

  const getPriorityColor = (priority) => {
    switch ((priority || '').toLowerCase()) {
      case 'high':
        return 'priority-high';
      case 'medium':
        return 'priority-medium';
      case 'low':
        return 'priority-low';
      default:
        return '';
    }
  };

  const getStatusColor = (status) => {
    switch ((status || '').toLowerCase()) {
      case 'completed':
        return 'status-completed';
      case 'in progress':
        return 'status-in-progress';
      case 'not started':
        return 'status-not-started';
      default:
        return '';
    }
  };

  if (error) {
    return (
      <div className="error-message">
        {error}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100%',
        fontSize: '18px',
        color: '#4a5568'
      }}>
        Loading dashboard...
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="dashboard-container">
        {/* AI Assistance Section */}
        <div style={{ padding: "30px" }}>
          <h2 style={{ fontSize: "24px", margin: "20px 0 10px 0", color: "#2d3748" }}>AI Assistance</h2>
          <div style={{ display: "flex", gap: "10px", marginBottom: "20px", flexWrap: 'wrap' }}>
            <button 
              style={{
                padding: "10px 14px",
                border: "none",
                background: "#4c6ef5",
                color: "white",
                fontWeight: "600",
                borderRadius: "8px",
                cursor: "pointer"
              }} 
              onClick={handleAIInsights}
              disabled={isLoading}
            >
              Generate Insights
            </button>
            <button 
              style={{
                padding: "10px 14px",
                border: "none",
                background: "#4c6ef5",
                color: "white",
                fontWeight: "600",
                borderRadius: "8px",
                cursor: "pointer",
              }} 
              onClick={() => setOpenChat(true)}
              disabled={isLoading}
            >
              Open AI Chat
            </button>
            <button 
              style={{
                padding: "10px 14px",
                border: "none",
                background: "#4c6ef5",
                color: "white",
                fontWeight: "600",
                borderRadius: "8px",
                cursor: "pointer",
              }} 
              onClick={analyzeTaskSimilarity}
              disabled={isLoading || isAnalyzingSimilarity || !tasks || tasks.length === 0}
            >
              {isAnalyzingSimilarity ? 'Analyzing...' : 'Analyze Task Similarity'}
            </button>
          </div>

          {aiResponse && (
            <div style={{
              background: "#eef2ff",
              border: "1px solid #ccd0ff",
              padding: "15px",
              borderRadius: "10px",
              marginBottom: "30px",
            }}>
              <div style={{ whiteSpace: 'pre-line' }}>{aiResponse}</div>
            </div>
          )}

          <h2 style={{ fontSize: "24px", margin: "20px 0 10px 0", color: "#2d3748" }}>Dashboard Overview</h2>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "20px",
            marginBottom: "40px",
          }}>
            {[
              { title: 'Total Tasks', value: summary?.totalTasks || 0 },
              { title: 'Completed', value: summary?.completedTasks || 0 },
              { title: 'Pending', value: summary?.pendingTasks || 0 },
              { title: 'In Progress', value: summary?.inProgressTasks || 0 },
              { title: 'Not Started', value: summary?.notStartedTasks || 0 },
              { 
                title: 'Overdue', 
                value: summary?.overdueTasks || 0, 
                isAlert: (summary?.overdueTasks || 0) > 0 
              }
            ].map((item, index) => (
              <div 
                key={index} 
                style={{ 
                  background: "white",
                  padding: "20px",
                  borderRadius: "10px",
                  border: "1px solid #e0e0e0",
                  textAlign: "center",
                  boxShadow: "0 2px 4px rgba(0,0,0,0.05)",
                  ...(item.isAlert ? { 
                    background: "#ffe6e6",
                    borderLeft: '4px solid #ff4d4f'
                  } : {}) 
                }}
              >
                <h3 style={{ margin: "0 0 10px 0", color: "#4a5568", fontSize: "16px" }}>{item.title}</h3>
                <p style={{ fontSize: "26px", fontWeight: "bold", margin: "10px 0 0 0", color: "#2d3748" }}>{item.value}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Tasks Section */}
        <div className="tasks-section" style={{ marginTop: '40px', padding: '0 30px' }}>
          <h2 style={{ fontSize: '24px', marginBottom: '20px', color: '#2d3748' }}>Task List</h2>
          {isLoadingTasks ? (
            <div style={{ textAlign: 'center', padding: '20px', color: '#4a5568' }}>
              <p>Loading tasks...</p>
              <p>Please wait while we fetch your tasks.</p>
            </div>
          ) : taskError ? (
            <div style={{ 
              color: '#e53e3e', 
              padding: '20px', 
              textAlign: 'center',
              backgroundColor: '#fff5f5',
              borderRadius: '8px',
              border: '1px solid #fed7d7',
              margin: '10px 0'
            }}>
              <p style={{ fontWeight: 'bold', marginBottom: '10px' }}>Error loading tasks</p>
              <p>{taskError}</p>
              <button 
                onClick={fetchTasks}
                style={{
                  marginTop: '10px',
                  padding: '8px 16px',
                  backgroundColor: '#4299e1',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Retry
              </button>
            </div>
          ) : tasks && tasks.length > 0 && tasks.some(task => task) ? (
            <div className="tasks-table-container" style={{ 
              overflowX: 'auto',
              boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              backgroundColor: 'white'
            }}>
              <table className="tasks-table" style={{ 
                width: '100%', 
                borderCollapse: 'collapse',
                minWidth: '800px'
              }}>
                <thead>
                  <tr style={{ 
                    backgroundColor: '#f8fafc',
                    borderBottom: '2px solid #e2e8f0'
                  }}>
                    <th style={{ 
                      padding: '16px', 
                      textAlign: 'left', 
                      color: '#4a5568',
                      fontWeight: '600',
                      fontSize: '0.75rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em'
                    }}>Task Name</th>
                    <th style={{ 
                      padding: '16px', 
                      textAlign: 'left',
                      color: '#4a5568',
                      fontWeight: '600',
                      fontSize: '0.75rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em'
                    }}>Priority</th>
                    <th style={{ 
                      padding: '16px', 
                      textAlign: 'left',
                      color: '#4a5568',
                      fontWeight: '600',
                      fontSize: '0.75rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em'
                    }}>Status</th>
                    <th style={{ 
                      padding: '16px', 
                      textAlign: 'left',
                      color: '#4a5568',
                      fontWeight: '600',
                      fontSize: '0.75rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em'
                    }}>Assigned To</th>
                    <th style={{ 
                      padding: '16px', 
                      textAlign: 'left',
                      color: '#4a5568',
                      fontWeight: '600',
                      fontSize: '0.75rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em'
                    }}>Due Date</th>
                    <th style={{ 
                      padding: '16px', 
                      textAlign: 'left',
                      color: '#4a5568',
                      fontWeight: '600',
                      fontSize: '0.75rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em'
                    }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks
                    .filter(task => task && (task.Subject || task.subject || task.Task_Name))
                    .map((task, index) => {
                      const taskName = task.Subject || task.subject || task.Task_Name || 'No subject';
                      const priority = task.Priority || task.priority || 'Not specified';
                      const status = task.Status || task.status || 'Not specified';
                      const assignedTo = task.Owner?.Name || task.owner?.name || task.Assigned_To || task.assignedTo || 'Unassigned';
                      const dueDate = task.ActivityDate || task.activityDate || task.Due_Date || task.dueDate;
                      
                      return (
                      <tr 
                        key={task.Id || task.id || `task-${index}`} 
                        style={{ 
                          borderBottom: '1px solid #e2e8f0',
                          transition: 'background-color 0.2s',
                          cursor: 'pointer',
                        }}
                        onClick={() => handleTaskClick(task)}
                        className="task-row"
                      >
                        <td style={{ 
                          padding: '16px',
                          color: '#2d3748',
                          fontSize: '0.875rem'
                        }}>
                          {taskName}
                        </td>
                        <td style={{ padding: '16px' }}>
                          <span 
                            className={`priority-badge ${getPriorityColor(priority)}`}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minWidth: '100px',
                              padding: '4px 12px',
                              borderRadius: '9999px',
                              fontSize: '0.75rem',
                              fontWeight: '600',
                              textTransform: 'capitalize'
                            }}
                          >
                            {priority}
                          </span>
                        </td>
                        <td style={{ padding: '16px' }}>
                          <span 
                            className={`status-badge ${getStatusColor(status)}`}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minWidth: '120px',
                              padding: '4px 12px',
                              borderRadius: '9999px',
                              fontSize: '0.75rem',
                              fontWeight: '600',
                              textTransform: 'capitalize'
                            }}
                          >
                            {status}
                          </span>
                        </td>
                        <td style={{ 
                          padding: '16px',
                          color: '#4a5568',
                          fontSize: '0.875rem'
                        }}>
                          {assignedTo}
                        </td>
                        <td style={{ 
                          padding: '16px',
                          color: '#4a5568',
                          fontSize: '0.875rem'
                        }}>
                          {dueDate ? new Date(dueDate).toLocaleDateString() : 'No due date'}
                        </td>
                        <td style={{ padding: '16px' }}>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                findSimilarTasksForTask(task);
                              }}
                              disabled={isAnalyzingSimilarity}
                              style={{
                                padding: '6px 12px',
                                fontSize: '0.75rem',
                                background: '#4c6ef5',
                                color: 'white',
                                border: 'none',
                                borderRadius: '4px',
                                cursor: isAnalyzingSimilarity ? 'not-allowed' : 'pointer',
                                fontWeight: '500',
                                transition: 'background-color 0.2s'
                              }}
                              title="Find similar tasks using AI"
                            >
                              {isAnalyzingSimilarity ? '...' : 'Similar'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ 
              textAlign: 'center', 
              padding: '40px 20px', 
              backgroundColor: '#f8fafc',
              borderRadius: '8px',
              border: '1px dashed #cbd5e0',
              margin: '20px 0'
            }}>
              <div style={{ 
                fontSize: '48px',
                marginBottom: '16px',
                color: '#cbd5e0'
              }}>
                📋
              </div>
              <h3 style={{ 
                fontSize: '18px', 
                color: '#4a5568',
                marginBottom: '8px'
              }}>
                No tasks found
              </h3>
              <p style={{ 
                color: '#718096',
                maxWidth: '400px',
                margin: '0 auto 20px',
                lineHeight: '1.5'
              }}>
                There are no tasks to display. Create a new task or check back later.
              </p>
              <button 
                onClick={fetchTasks}
                style={{
                  padding: '8px 24px',
                  backgroundColor: '#4299e1',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.875rem',
                  fontWeight: '500',
                  transition: 'background-color 0.2s'
                }}
              >
                <span>⟳</span> Refresh Tasks
              </button>
            </div>
          )}
        </div>

        {selectedTask && (
          <TaskDetails 
            task={selectedTask} 
            onClose={handleCloseTaskDetails} 
          />
        )}

        {/* Task Similarity Panel */}
        {showSimilarityPanel && selectedTaskSimilarity && (
          <div style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}>
            <div style={{
              width: "90%",
              maxWidth: "800px",
              maxHeight: "80vh",
              background: "white",
              padding: "24px",
              borderRadius: "12px",
              boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
              overflowY: "auto"
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <div>
                  <h3 style={{ margin: 0, color: '#2d3748', fontSize: '20px' }}>Task Similarity Analysis</h3>
                  <p style={{ margin: '4px 0 0 0', color: '#718096', fontSize: '14px' }}>
                    Using LLaMA semantic embeddings and cosine similarity
                  </p>
                </div>
                <button 
                  onClick={closeSimilarityPanel}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '24px',
                    cursor: 'pointer',
                    color: '#666',
                    padding: '4px',
                    borderRadius: '4px'
                  }}
                >
                  ×
                </button>
              </div>
              
              {/* Target Task */}
              <div style={{
                backgroundColor: '#f8fafc',
                padding: '16px',
                borderRadius: '8px',
                marginBottom: '20px',
                border: '2px solid #8b5cf6'
              }}>
                <h4 style={{ margin: '0 0 8px 0', color: '#8b5cf6', fontSize: '16px' }}>Target Task</h4>
                <p style={{ margin: 0, color: '#2d3748', fontWeight: '500' }}>
                  {selectedTaskSimilarity.targetTask.subject}
                </p>
                <p style={{ margin: '4px 0 0 0', color: '#718096', fontSize: '14px' }}>
                  {selectedTaskSimilarity.targetTask.description || 'No description available'}
                </p>
              </div>
              
              {/* Similar Tasks */}
              <div>
                <h4 style={{ margin: '0 0 16px 0', color: '#2d3748', fontSize: '16px' }}>
                  Similar Tasks ({selectedTaskSimilarity.similarTasks.length} found)
                </h4>
                
                {selectedTaskSimilarity.similarTasks.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {selectedTaskSimilarity.similarTasks.map(({ task, similarity, similarityPercentage }) => (
                      <div key={task.id} style={{
                        backgroundColor: '#fff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        padding: '16px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '16px',
                        transition: 'all 0.2s',
                        cursor: 'pointer'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = '#f8fafc';
                        e.currentTarget.style.borderColor = '#8b5cf6';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = '#fff';
                        e.currentTarget.style.borderColor = '#e2e8f0';
                      }}
                      onClick={() => handleTaskClick(task)}
                    >
                        <div style={{
                          flex: 1,
                          minWidth: 0
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                            <h5 style={{ 
                              margin: 0, 
                              color: '#2d3748', 
                              fontSize: '15px',
                              fontWeight: '500'
                            }}>
                              {task.subject}
                            </h5>
                            <div style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '4px 8px',
                              borderRadius: '12px',
                              fontSize: '12px',
                              fontWeight: '600',
                              backgroundColor: `${getSimilarityColor(similarityPercentage)}20`,
                              color: getSimilarityColor(similarityPercentage)
                            }}>
                              {similarityPercentage}% {getSimilarityLabel(similarityPercentage)}
                            </div>
                          </div>
                          <p style={{ 
                            margin: 0, 
                            color: '#718096', 
                            fontSize: '14px',
                            lineHeight: '1.4'
                          }}>
                            {task.description || 'No description available'}
                          </p>
                          <div style={{ display: 'flex', gap: '16px', marginTop: '8px' }}>
                            <span style={{ fontSize: '12px', color: '#718096' }}>
                              Priority: <span style={{ fontWeight: '500' }}>{task.priority}</span>
                            </span>
                            <span style={{ fontSize: '12px', color: '#718096' }}>
                              Status: <span style={{ fontWeight: '500' }}>{task.status}</span>
                            </span>
                            <span style={{ fontSize: '12px', color: '#718096' }}>
                              Assigned: <span style={{ fontWeight: '500' }}>{task.assignedTo}</span>
                            </span>
                          </div>
                        </div>
                        
                        {/* Similarity Bar */}
                        <div style={{
                          width: '60px',
                          height: '60px',
                          position: 'relative',
                          flexShrink: 0
                        }}>
                          <svg width="60" height="60" style={{ transform: 'rotate(-90deg)' }}>
                            <circle
                              cx="30"
                              cy="30"
                              r="25"
                              stroke="#e2e8f0"
                              strokeWidth="4"
                              fill="none"
                            />
                            <circle
                              cx="30"
                              cy="30"
                              r="25"
                              stroke={getSimilarityColor(similarityPercentage)}
                              strokeWidth="4"
                              fill="none"
                              strokeDasharray={`${(similarityPercentage / 100) * 157} 157`}
                              strokeLinecap="round"
                            />
                          </svg>
                          <div style={{
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            transform: 'translate(-50%, -50%)',
                            fontSize: '12px',
                            fontWeight: 'bold',
                            color: getSimilarityColor(similarityPercentage)
                          }}>
                            {similarityPercentage}%
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{
                    textAlign: 'center',
                    padding: '40px 20px',
                    color: '#718096'
                  }}>
                    <div style={{ fontSize: '48px', marginBottom: '16px', opacity: 0.5 }}>
                      🔍
                    </div>
                    <h4 style={{ margin: '0 0 8px 0', color: '#4a5568' }}>No Similar Tasks Found</h4>
                    <p style={{ margin: 0, fontSize: '14px' }}>
                      This task appears to be unique compared to other tasks in the system.
                    </p>
                  </div>
                )}
              </div>
              
              {/* Explanation */}
              <div style={{
                marginTop: '24px',
                padding: '16px',
                backgroundColor: '#f0f9ff',
                borderRadius: '8px',
                border: '1px solid #bae6fd'
              }}>
                <h5 style={{ margin: '0 0 8px 0', color: '#0369a1', fontSize: '14px' }}>
                  How This Works:
                </h5>
                <p style={{ margin: 0, fontSize: '13px', color: '#0c4a6e', lineHeight: '1.5' }}>
                  Task similarity is implemented using LLaMA to generate semantic embeddings for task descriptions. 
                  The system uses cosine similarity to compare these embeddings, identifying tasks that are 
                  semantically related even when they use different wording. This helps detect duplicate tasks, 
                  related work items, and potential task consolidation opportunities.
                </p>
              </div>
            </div>
          </div>
        )}

        {openChat && (
          <div style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}>
            <div style={{
              width: "400px",
              background: "white",
              padding: "20px",
              borderRadius: "10px",
              boxShadow: "0 2px 10px rgba(0,0,0,0.1)",
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                <h3 style={{ margin: 0 }}>AI Assistant</h3>
                <button 
                  onClick={() => setOpenChat(false)}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '20px',
                    cursor: 'pointer',
                    color: '#666',
                    padding: '5px',
                  }}
                >
                  ×
                </button>
              </div>
              
              <div style={{
                minHeight: "200px",
                maxHeight: "400px",
                overflowY: "auto",
                padding: "15px",
                border: "1px solid #e0e0e0",
                borderRadius: "8px",
                marginBottom: "15px",
                background: "#f9fafb",
              }}>
                {aiResponse ? (
                  <div style={{ whiteSpace: 'pre-line' }}>{aiResponse}</div>
                ) : (
                  <div style={{ color: '#666', textAlign: 'center', padding: '20px' }}>
                    Ask me anything about your Salesforce data...
                  </div>
                )}
              </div>
              
              <div style={{ display: 'flex', gap: '10px', marginTop: '15px' }}>
                <input
                  type="text"
                  style={{
                    flex: 1,
                    padding: "10px",
                    borderRadius: "6px",
                    border: "1px solid #ccc",
                    minHeight: "40px",
                  }}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleAIChat()}
                  placeholder="Type your message..."
                  disabled={isLoading}
                />
                <button 
                  onClick={handleAIChat} 
                  style={{
                    padding: "10px 20px",
                    background: "#4c6ef5",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontWeight: "600",
                  }}
                  disabled={isLoading || !chatInput.trim()}
                >
                  {isLoading ? 'Sending...' : 'Send'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
};

// Add global styles for the table
const styleElement = document.createElement('style');
styleElement.textContent = `
  .tasks-table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.5;
  }
  
  .tasks-table thead th {
    position: sticky;
    top: 0;
    z-index: 10;
    background-color: #f8fafc;
    color: #4a5568;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    font-size: 0.75rem;
    padding: 16px;
    white-space: nowrap;
    border-bottom: 2px solid #e2e8f0;
  }
  
  .tasks-table td {
    padding: 16px;
    vertical-align: middle;
    color: #2d3748;
    border-bottom: 1px solid #edf2f7;
    transition: background-color 0.2s;
  }
  
  .tasks-table tbody tr {
    transition: background-color 0.2s;
  }
  
  .tasks-table tbody tr:hover {
    background-color: #f8fafc;
  }
  
  .priority-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 80px;
    padding: 4px 12px;
    border-radius: 9999px;
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: capitalize;
  }
  
  .priority-high { 
    background-color: #fee2e2; 
    color: #b91c1c; 
  }
  
  .priority-medium { 
    background-color: #fef3c7; 
    color: #92400e; 
  }
  
  .priority-low { 
    background-color: #d1fae5; 
    color: #065f46; 
  }
  
  .status-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 100px;
    padding: 4px 12px;
    border-radius: 9999px;
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: capitalize;
  }
  
  .status-completed { 
    background-color: #dcfce7; 
    color: #166534; 
  }
  
  .status-in-progress { 
    background-color: #dbeafe; 
    color: #1e40af; 
  }
  
  .status-not-started { 
    background-color: #f3f4f6; 
    color: #4b5563; 
  }
  
  @media (max-width: 1024px) {
    .tasks-table-container {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow: hidden;
    }
    
    .tasks-table {
      display: block;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }
    
    .tasks-table thead {
      display: none;
    }
    
    .tasks-table tbody {
      display: block;
      width: 100%;
    }
    
    .tasks-table tr {
      display: block;
      padding: 16px;
      border-bottom: 1px solid #e2e8f0;
    }
    
    .tasks-table td {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 0;
      border: none;
    }
    
    .tasks-table td::before {
      content: attr(data-label);
      font-weight: 600;
      color: #4a5568;
      margin-right: 16px;
      flex: 0 0 120px;
    }
    
    .tasks-table td > * {
      flex: 1;
      text-align: right;
    }
  }
`;

document.head.appendChild(styleElement);

export default Dashboard;
