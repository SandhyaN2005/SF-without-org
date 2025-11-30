import React, { useState, useEffect } from 'react';
import { PieChart, Pie, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';
import { format } from 'date-fns';
import { fetchTaskAnalytics } from '../api/salesforceApi';
import { useNavigate } from 'react-router-dom';
import './TaskSummaryReport.css';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

const TaskSummaryReport = () => {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      try {
        const data = await fetchTaskAnalytics();
        setAnalytics(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  if (loading) return <div className="loading">Loading task analytics...</div>;
  if (error) return <div className="error">Error: {error}</div>;
  if (!analytics) return <div className="no-data">No task data available</div>;

  const { metrics, dailyTaskData } = analytics;

  // Prepare pie chart data
  const pieData = [
    { name: 'Completed', value: metrics.completedTasks },
    { name: 'Pending', value: metrics.pendingTasks },
    { name: 'Overdue', value: metrics.overdueTasks },
  ];

  // Prepare line chart data
  const lineData = dailyTaskData.map(item => ({
    date: format(new Date(item.date), 'MMM dd'),
    count: item.count,
  }));

  return (
    <div className="task-summary-report">
      <h1>Task Summary Report</h1>
      
      <div className="metrics-grid">
        <div className="metric-card">
          <h3>Total Tasks</h3>
          <div className="metric-value">{metrics.totalTasks}</div>
        </div>
        
        <div className="metric-card">
          <h3>Completed</h3>
          <div className="metric-value">{metrics.completedTasks}</div>
        </div>
        
        <div className="metric-card">
          <h3>Pending</h3>
          <div className="metric-value">{metrics.pendingTasks}</div>
        </div>
        
        <div className="metric-card">
          <h3>Overdue</h3>
          <div className="metric-value">{metrics.overdueTasks}</div>
        </div>
        
        <div className="metric-card">
          <h3>Today</h3>
          <div className="metric-value">{metrics.tasksToday}</div>
        </div>
        
        <div className="metric-card">
          <h3>This Week</h3>
          <div className="metric-value">{metrics.tasksThisWeek}</div>
        </div>
        
        <div className="metric-card">
          <h3>This Month</h3>
          <div className="metric-value">{metrics.tasksThisMonth}</div>
        </div>
      </div>

      <div className="charts-container">
        <div className="chart">
          <h3>Task Status Distribution</h3>
          <div className="chart-wrapper">
            <ResponsiveContainer width="100%" height={400}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  labelLine={true}
                  outerRadius={120}
                  fill="#8884d8"
                  dataKey="value"
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="chart">
          <h3>Tasks Created (Last 30 Days)</h3>
          <div className="chart-wrapper">
            <ResponsiveContainer width="100%" height={400}>
              <BarChart
                data={lineData}
                margin={{
                  top: 5,
                  right: 30,
                  left: 20,
                  bottom: 5,
                }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="count" name="Tasks Created" fill="#8884d8" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TaskSummaryReport;
