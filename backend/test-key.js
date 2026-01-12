require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

async function testKey() {
  try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    
    console.log('Testing API key...');
    const result = await model.generateContent('Test');
    console.log('✅ API key is valid');
  } catch (error) {
    console.error('❌ API key error:', error.message);
    if (error.message.includes('API key not valid')) {
      console.log('\nPlease check:');
      console.log('1. Go to https://aistudio.google.com/');
      console.log('2. Create a new API key');
      console.log('3. Update your .env file with the new key');
    }
  }
}

testKey();
