import React from 'react';
import TaskSummaryReport from './TaskSummaryReport';
import UserProductivityReport from './UserProductivityReport';
import UserWorkStatusReport from './UserWorkStatusReport';
import './Report.css';

const Report = () => {
  return (
    <div className="report-page">
      <h1 className="report-title">Analytics Dashboard</h1>
      <div className="report-section">
        <h2>Task Summary</h2>
        <TaskSummaryReport />
      </div>
      <div className="report-section">
        <h2>User Productivity</h2>
        <UserProductivityReport />
      </div>
      <div className="report-section">
        <h2>User Work Status Report</h2>
        <UserWorkStatusReport />
      </div>
    </div>
  );
};

export default Report;