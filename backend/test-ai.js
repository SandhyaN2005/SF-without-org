require('dotenv').config();
const { generateAIResponse } = require('./utils/huggingfaceClient');

async function test() {
  try {
    const res = await generateAIResponse('how many tasks are overdue');
    console.log('AI Response:', res);
  } catch (err) {
    console.error('Test AI Error:', err);
  }
}

test();
