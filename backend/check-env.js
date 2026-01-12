require('dotenv').config();
console.log('API Key exists:', !!process.env.GEMINI_API_KEY);
console.log('API Key starts with AIzaSy:', process.env.GEMINI_API_KEY?.startsWith('AIzaSy'));
