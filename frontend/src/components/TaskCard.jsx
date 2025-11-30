import React from 'react';
import './TaskCard.css';

const TaskCard = ({ task, onClose }) => {
  return (
    <div className="task-card">
      <button className="close-button" onClick={onClose}>
        ×
      </button>
      <h2 className="task-title">{task.title}</h2>
      <div className="task-meta">
        <p>
          <strong>Status:</strong>{' '}
          <span className={`status-badge status-${task.status.toLowerCase().replace(' ', '-')}`}>
            {task.status}
          </span>
        </p>
        <p>
          <strong>Priority:</strong>{' '}
          <span className={`priority-badge priority-${task.priority.toLowerCase()}`}>
            {task.priority}
          </span>
        </p>
      </div>
      <p className="task-description">{task.description}</p>
    </div>
  );
};

export default TaskCard;
