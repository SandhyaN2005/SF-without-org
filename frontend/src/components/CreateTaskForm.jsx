import React, { useState, useEffect } from 'react';
import './CreateTaskForm.css';
// Remove the unused import

const CreateTaskForm = ({ onTaskCreated, onCancel }) => {
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    subject: '',
    description: '',
    status: 'Not Started',
    priority: 'Medium',
    dueDate: '',
    assigneeId: ''
  });

  useEffect(() => {
    const loadUsers = async () => {
      setIsLoading(true);
      try {
        console.log('Fetching users from API...');
        const response = await fetch('http://localhost:3001/api/users', {
          credentials: 'include',
        });
        
        console.log('Response status:', response.status);
        const responseData = await response.json();
        console.log('API Response:', responseData);
        
        if (!response.ok) {
          throw new Error('Failed to fetch users');
        }
        
        // Handle different possible response formats
        let userList = [];
        if (Array.isArray(responseData)) {
          userList = responseData;
        } else if (responseData.records && Array.isArray(responseData.records)) {
          userList = responseData.records;
        } else if (responseData.users && Array.isArray(responseData.users)) {
          userList = responseData.users;
        }
        
        console.log('Processed user list:', userList);
        setUsers(userList);
      } catch (error) {
        console.error('Failed to load users:', error);
        setUsers([]); // Set to empty array on error
      } finally {
        setIsLoading(false);
      }
    };

    loadUsers();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState({ success: null, message: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    
    setIsSubmitting(true);
    setSubmitStatus({ success: null, message: '' });

    try {
      const response = await fetch('http://localhost:3001/api/tasks', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to create task');
      }

      setSubmitStatus({
        success: true,
        message: 'Task created successfully in Salesforce!',
      });
      
      // Reset form
      setFormData({
        subject: '',
        description: '',
        status: 'Not Started',
        priority: 'Medium',
        dueDate: '',
        assigneeId: ''
      });

      // Call the onTaskCreated callback if provided
      if (onTaskCreated) {
        onTaskCreated(result.task);
      }
      
    } catch (error) {
      console.error('Error creating task:', error);
      setSubmitStatus({
        success: false,
        message: error.message || 'Failed to create task. Please try again.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="create-task-form">
      <h3>Create New Task</h3>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Subject *</label>
          <input
            type="text"
            name="subject"
            value={formData.subject}
            onChange={handleChange}
            required
            placeholder="Enter task subject"
          />
        </div>

        <div className="form-group">
          <label>Description</label>
          <textarea
            name="description"
            value={formData.description}
            onChange={handleChange}
            rows="4"
            placeholder="Enter task description"
          />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Status</label>
            <select
              name="status"
              value={formData.status}
              onChange={handleChange}
            >
              <option value="Not Started">Not Started</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Blocked">Blocked</option>
            </select>
          </div>

          <div className="form-group">
            <label>Priority</label>
            <select
              name="priority"
              value={formData.priority}
              onChange={handleChange}
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </div>
        </div>

        <div className="form-group">
          <label>Due Date</label>
          <input
            type="date"
            name="dueDate"
            value={formData.dueDate}
            onChange={handleChange}
          />
        </div>

        <div className="form-group">
          <label>Assignee</label>
          <select
            name="assigneeId"
            value={formData.assigneeId}
            onChange={handleChange}
            className={!formData.assigneeId ? 'placeholder-option' : ''}
            required
          >
            <option value="">Select an assignee</option>
            {isLoading ? (
              <option disabled>Loading users...</option>
            ) : (
              (() => {
                console.log('Rendering users dropdown. Users count:', users.length);
                console.log('Users data:', users);
                
                if (users.length === 0) {
                  return <option disabled>No users available</option>;
                }
                
                return users.map((user) => {
                  console.log('User object:', user);
                  return (
                    <option key={user.Id} value={user.Id}>
                      {user.Name} - {user.Email}
                    </option>
                  );
                });
              })()
            )}
          </select>
        </div>

        {submitStatus.message && (
          <div className={`form-message ${submitStatus.success ? 'success' : 'error'}`}>
            {submitStatus.message}
          </div>
        )}

        <div className="form-actions">
          <button
            type="button"
            className="cancel-btn"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button 
            type="submit" 
            className="submit-btn"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Creating...' : 'Create Task'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateTaskForm;
