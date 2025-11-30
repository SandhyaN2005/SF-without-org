import axios from 'axios';

const API_BASE_URL = 'http://localhost:3001';

export const fetchUsers = async () => {
  try {
    const response = await axios.get(`${API_BASE_URL}/api/users`, {
      withCredentials: true
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching users:', error);
    throw error;
  }
};

export const fetchUserSuggestions = async (name) => {
  try {
    const response = await axios.get(`${API_BASE_URL}/api/users/search`, {
      withCredentials: true,
      headers: { 'Content-Type': 'application/json' },
      params: { name }
    });
    return response.data?.users || [];
  } catch (error) {
    console.error('Error fetching user suggestions:', error);
    return [];
  }
};

export const fetchUserWorkStatusByName = async (name) => {
  try {
    const response = await axios.get(`${API_BASE_URL}/api/reports/user-work-status-by-name`, {
      withCredentials: true,
      headers: { 'Content-Type': 'application/json' },
      params: { name }
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching user work status by name:', error);
    throw error;
  }
};

export const fetchTaskWorkStatusByName = async (name) => {
  try {
    const response = await axios.get(`${API_BASE_URL}/api/reports/task-work-status`, {
      withCredentials: true,
      headers: { 'Content-Type': 'application/json' },
      params: { name }
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching task work status by name:', error);
    throw error;
  }
};

export const createTask = async (taskData) => {
  try {
    const response = await axios.post(`${API_BASE_URL}/api/tasks`, taskData, {
      withCredentials: true,
      headers: {
        'Content-Type': 'application/json'
      }
    });
    return response.data;
  } catch (error) {
    console.error('Error creating task:', error);
    throw error;
  }
};

export const fetchTaskAnalytics = async () => {
  try {
    const response = await axios.get(`${API_BASE_URL}/api/analytics/tasks`, {
      withCredentials: true
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching task analytics:', error);
    throw error;
  }
};

export const fetchUserWorkStatus = async (userId) => {
  try {
    const response = await axios.get(`${API_BASE_URL}/api/reports/user-work-status/${userId}`, {
      withCredentials: true,
      headers: {
        'Content-Type': 'application/json',
      },
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching user work status:', error);
    throw error;
  }
};

export const fetchUserProductivity = async () => {
  try {
    console.log(`Fetching from: ${API_BASE_URL}/api/analytics/user-productivity`);
    const response = await axios.get(`${API_BASE_URL}/api/analytics/user-productivity`, {
      withCredentials: true,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });
    
    if (!response.data) {
      throw new Error('No data in response');
    }
    
    console.log('User productivity response:', {
      status: response.status,
      statusText: response.statusText,
      data: response.data
    });
    
    return response.data;
  } catch (error) {
    console.error('Error in fetchUserProductivity:', {
      message: error.message,
      response: error.response ? {
        status: error.response.status,
        statusText: error.response.statusText,
        data: error.response.data
      } : 'No response',
      config: error.config ? {
        url: error.config.url,
        method: error.config.method,
        headers: error.config.headers
      } : 'No config'
    });
    
    // Return a mock response for development
    if (process.env.NODE_ENV === 'development') {
      console.warn('Using mock data for development');
      return {
        userProductivity: [
          {
            userId: '1',
            userName: 'John Doe',
            userEmail: 'john@example.com',
            tasksCreated: 10,
            tasksCompleted: 8,
            tasksPending: 2,
            completionRate: 80,
            avgCompletionTime: 3.5
          },
          {
            userId: '2',
            userName: 'Jane Smith',
            userEmail: 'jane@example.com',
            tasksCreated: 15,
            tasksCompleted: 10,
            tasksPending: 5,
            completionRate: 67,
            avgCompletionTime: 2.8
          }
        ]
      };
    }
    
    throw error;
  }
};
