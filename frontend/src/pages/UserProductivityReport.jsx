import React, { useState, useEffect } from 'react';
import { fetchUserProductivity } from '../api/salesforceApi';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import './UserProductivityReport.css';

const UserProductivityReport = () => {
  const [userData, setUserData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState({
    totalUsers: 0,
    mostActiveUser: { name: '', count: 0 },
    highestCompletionRate: { name: '', rate: 0 }
  });

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        console.log('Fetching user productivity data...');
        const response = await fetchUserProductivity();
        console.log('API Response:', response);
        
        if (!response) {
          throw new Error('No response from server');
        }
        
        if (response.error) {
          throw new Error(response.error);
        }
        
        const data = response.userProductivity || [];
        console.log('User productivity data:', data);
        
        setUserData(data);
        
        // Calculate summary statistics
        if (data.length > 0) {
          const mostActive = data.reduce((max, user) => {
            const count = parseInt(user.tasksCreated || 0);
            return count > max.count 
              ? { name: user.userName || 'Unknown', count } 
              : max;
          }, { name: '', count: -1 });
          
          const highestCompletion = data.reduce((max, user) => {
            const rate = parseFloat(user.completionRate || 0);
            return rate > max.rate 
              ? { name: user.userName || 'Unknown', rate } 
              : max;
          }, { name: '', rate: -1 });
          
          setSummary({
            totalUsers: data.length,
            mostActiveUser: mostActive,
            highestCompletionRate: highestCompletion
          });
        } else {
          console.warn('No user productivity data found');
        }
        
        setError(null);
      } catch (err) {
        console.error('Error in loadData:', {
          message: err.message,
          response: err.response,
          stack: err.stack
        });
        setError(`Failed to load user productivity data: ${err.message}`);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // Prepare data for the bar chart
  const chartData = userData.map(user => ({
    name: user.userName,
    'Completed': user.tasksCompleted,
    'Pending': user.tasksCreated - user.tasksCompleted
  }));

  if (loading) {
    return <div className="loading">Loading user productivity data...</div>;
  }

  if (error) {
    return <div className="error">{error}</div>;
  }

  return (
    <div className="user-productivity-report">
      <div className="summary-cards">
        <div className="summary-card">
          <h3>Total Users</h3>
          <div className="summary-value">{summary.totalUsers}</div>
        </div>
        <div className="summary-card">
          <h3>Most Active User</h3>
          <div className="summary-value">
            {summary.mostActiveUser.name || 'N/A'}
            {summary.mostActiveUser.count > 0 && 
              <span className="summary-subtext">{summary.mostActiveUser.count} tasks</span>
            }
          </div>
        </div>
        <div className="summary-card">
          <h3>Highest Completion Rate</h3>
          <div className="summary-value">
            {summary.highestCompletionRate.name || 'N/A'}
            {summary.highestCompletionRate.rate >= 0 && 
              <span className="summary-subtext">{summary.highestCompletionRate.rate.toFixed(1)}%</span>
            }
          </div>
        </div>
      </div>

      <div className="chart-container">
        <h3>Tasks by User</h3>
        <div className="chart-wrapper">
          <ResponsiveContainer width="100%" height={400}>
            <BarChart
              data={chartData}
              margin={{
                top: 20,
                right: 30,
                left: 20,
                bottom: 5,
              }}
            >
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="Completed" fill="#4CAF50" name="Completed Tasks" />
              <Bar dataKey="Pending" fill="#FFC107" name="Pending Tasks" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="user-table-container">
        <h3>Detailed User Statistics</h3>
        <div className="table-responsive">
          <table className="user-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Email</th>
                <th>Tasks Created</th>
                <th>Tasks Completed</th>
                <th>Completion Rate</th>
                <th>Avg. Completion Time</th>
              </tr>
            </thead>
            <tbody>
              {userData.map((user, index) => (
                <tr key={index}>
                  <td>{user.userName}</td>
                  <td>{user.userEmail}</td>
                  <td>{user.tasksCreated}</td>
                  <td>{user.tasksCompleted}</td>
                  <td>{user.completionRate ? `${user.completionRate.toFixed(1)}%` : 'N/A'}</td>
                  <td>{user.avgCompletionTime ? `${user.avgCompletionTime.toFixed(1)} days` : 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      
      <div className="report-explanation">
        <h3>How These Metrics Are Calculated</h3>
        <ul>
          <li><strong>Tasks Created:</strong> Total number of tasks assigned to the user</li>
          <li><strong>Tasks Completed:</strong> Number of tasks marked as 'Completed'</li>
          <li><strong>Completion Rate:</strong> (Tasks Completed / Tasks Created) * 100</li>
          <li><strong>Avg. Completion Time:</strong> Average time taken to complete tasks (in days)</li>
        </ul>
      </div>
    </div>
  );
};

export default UserProductivityReport;
