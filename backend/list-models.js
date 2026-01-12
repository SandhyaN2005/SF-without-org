require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

async function listModels() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.error('❌ Error: GEMINI_API_KEY not found in .env file');
    return;
  }

  console.log('🔑 Found Gemini API key');
  console.log('🔄 Fetching available models...');

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    
    // List available models
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
    const data = await response.json();
    
    console.log('\n✅ Available models:');
    if (data.models) {
      data.models.forEach(model => {
        console.log(`- ${model.name} (${model.displayName})`);
        console.log(`  Supported methods: ${model.supportedGenerationMethods?.join(', ')}`);
        console.log('');
      });
    } else {
      console.log('No models found or error:', data);
    }

  } catch (error) {
    console.error('❌ Error listing models:', error.message);
  }
}

listModels();
