import React from "react";
import "./TaskDetails.css";

const TaskDetails = ({ task, onClose }) => {
  if (!task) return null;

  const formatDate = (dateString) => {
    if (!dateString) return "Not set";
    const options = { year: "numeric", month: "short", day: "numeric" };
    return new Date(dateString).toLocaleDateString(undefined, options);
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="task-detail-modal">
        
        {/* Header with Close Button */}
        <div className="modal-header">
          <h2 className="modal-title">{task.subject || "Task Details"}</h2>

          <button className="modal-close-btn red-close" onClick={onClose}>
            ×
          </button>
        </div>

        {/* Status & Priority */}
        <div className="meta-row">
          <div className="meta-item">
            <span className="meta-label">Status</span>
            <span
              className={`status-badge status-${(task.status || "not-started")
                .toLowerCase()
                .replace(/\s+/g, "-")}`}
            >
              {task.status || "Not Started"}
            </span>
          </div>

          <div className="meta-item">
            <span className="meta-label">Priority</span>
            <span
              className={`priority-badge priority-${(task.priority || "normal").toLowerCase()}`}
            >
              {task.priority || "Normal"}
            </span>
          </div>
        </div>

        {/* Details */}
        <div className="modal-body">

          <div className="detail-row">
            <span className="detail-label">Assigned To:</span>
            <span className="detail-value">{task.assignedTo || "Unassigned"}</span>
          </div>

          <div className="detail-row">
            <span className="detail-label">Due Date:</span>
            <span className="detail-value">{formatDate(task.dueDate)}</span>
          </div>

          <div className="detail-row">
            <span className="detail-label">Created:</span>
            <span className="detail-value">{formatDate(task.createdAt)}</span>
          </div>

          {task.lastModified && (
            <div className="detail-row">
              <span className="detail-label">Last Modified:</span>
              <span className="detail-value">{formatDate(task.lastModified)}</span>
            </div>
          )}

          {/* Description moved into normal row (aligned like status/priority) */}
          <div className="detail-row">
            <span className="detail-label">Description:</span>
            <div className="task-description">{task.description}</div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default TaskDetails;
