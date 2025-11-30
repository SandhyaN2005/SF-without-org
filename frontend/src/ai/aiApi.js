import axios from "axios";

// Create axios instance with base URL and default config
const api = axios.create({
  baseURL: 'http://localhost:3001', // Changed to match backend port
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add request interceptor for logging
api.interceptors.request.use(
  (config) => {
    console.log('Request:', config.method.toUpperCase(), config.url);
    return config;
  },
  (error) => {
    console.error('Request Error:', error);
    return Promise.reject(error);
  }
);

// Add response interceptor for error handling
api.interceptors.response.use(
  (response) => {
    console.log('Response:', response.status, response.config.url);
    return response;
  },
  (error) => {
    console.error('API Error:', {
      url: error.config?.url,
      status: error.response?.status,
      message: error.message,
    });
    return Promise.reject(error);
  }
);

export const getSummary = async () => {
  try {
    const response = await api.get('/ai/summary');
    return response.data;
  } catch (error) {
    console.error('Error in getSummary:', error);
    throw error;
  }
};

export const getInsights = async () => {
  try {
    const response = await api.get('/ai/insights');
    return response.data;
  } catch (error) {
    console.error('Error in getInsights:', error);
    throw error;
  }
};

export const chatWithAI = async (message) => {
  try {
    const response = await api.post('/ai/chat', { message });
    return response.data;
  } catch (error) {
    console.error('Error in chatWithAI:', error);
    throw error;
  }
};
