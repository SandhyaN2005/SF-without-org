import React, { useState } from 'react';
import axios from 'axios';
import './ChatWidget.css';

const API_BASE_URL = 'http://localhost:3001';

const ChatWidget = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    { id: 1, text: 'Hello! I\'m your AI assistant. How can I help you with Salesforce today?', sender: 'bot' }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const toggleChat = () => {
    setIsOpen(!isOpen);
  };

  const sendMessageToAI = async (message) => {
    try {
      setIsLoading(true);
      const response = await axios.post(
        `${API_BASE_URL}/ai/chat`,
        { message },
        { 
          withCredentials: true, // Important for sending cookies/session
          headers: {
            'Content-Type': 'application/json',
          }
        }
      );
      return response.data.reply;
    } catch (error) {
      console.error('Error sending message to AI:', error);
      return "I'm sorry, I'm having trouble connecting to the AI service. Please try again later.";
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!inputValue.trim() || isLoading) return;

    // Add user message to chat
    const userMessage = { 
      id: Date.now(), 
      text: inputValue, 
      sender: 'user' 
    };
    
    // Update messages with user message
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInputValue('');

    try {
      // Add a loading message
      const loadingMessage = { 
        id: Date.now() + 1, 
        text: '...', 
        sender: 'bot',
        loading: true
      };
      setMessages(prev => [...prev, loadingMessage]);

      // Get response from AI
      const aiResponse = await sendMessageToAI(inputValue);
      
      // Remove loading message and add AI response
      setMessages(prev => [
        ...prev.filter(msg => !msg.loading),
        { 
          id: Date.now() + 2, 
          text: aiResponse, 
          sender: 'bot' 
        }
      ]);
    } catch (error) {
      console.error('Error in chat:', error);
      // Update with error message
      setMessages(prev => [
        ...prev.filter(msg => !msg.loading),
        { 
          id: Date.now() + 2, 
          text: "I'm sorry, something went wrong. Please try again.", 
          sender: 'bot',
          isError: true
        }
      ]);
    }
  };

  return (
    <div className={`chat-widget ${isOpen ? 'open' : ''}`}>
      {isOpen ? (
        <div className="chat-container">
          <div className="chat-header">
            <h3>AI Assistant</h3>
            <button className="close-btn" onClick={toggleChat}>×</button>
          </div>
          <div className="chat-messages">
            {messages.map((message) => (
              <div key={message.id} className={`message ${message.sender}`}>
                {message.text}
              </div>
            ))}
          </div>
          <form onSubmit={handleSubmit} className="chat-input">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Type your message..."
            />
            <button type="submit">Send</button>
          </form>
        </div>
      ) : (
        <button className="chat-toggle" onClick={toggleChat}>
          <span>💬</span>
        </button>
      )}
    </div>
  );
};

export default ChatWidget;
