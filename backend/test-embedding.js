require('dotenv').config();
const { generateEmbedding } = require('./utils/geminiClient');

async function testEmbedding() {
  try {
    console.log('Testing embedding...');
    const embedding = await generateEmbedding('Hello world');
    console.log('Embedding length:', embedding.length);
    console.log('First 5 values:', embedding.slice(0, 5));
  } catch (error) {
    console.error('Error:', error.message);
  }
}

testEmbedding();
