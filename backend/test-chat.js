require('dotenv').config();
const { generateAIResponse } = require('./utils/geminiClient');

async function testChat() {
  try {
    console.log('Testing AI response...');
    const response = await generateAIResponse('Hello, how are you?');
    console.log('Response:', response);
  } catch (error) {
    console.error('Error:', error.message);
  }
}

testChat();
