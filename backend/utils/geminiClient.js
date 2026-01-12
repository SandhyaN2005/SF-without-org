const { GoogleGenerativeAI } = require('@google/generative-ai');

// Initialize Google Generative AI client
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Function to generate embeddings
async function generateEmbedding(text) {
  try {
    const model = genAI.getGenerativeModel({ model: 'text-embedding-004' });
    const result = await model.embedContent(text);
    return result.embedding.values;
  } catch (error) {
    console.error('Error generating embedding:', error);
    // Return a simple fallback embedding if Gemini fails
    const words = text.toLowerCase().split(/\s+/);
    const embedding = new Array(384).fill(0);
    words.forEach((word, i) => {
      const hash = word.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
      embedding[i % embedding.length] = (hash % 100) / 100;
    });
    return embedding;
  }
}

// Function to generate AI responses
async function generateAIResponse(message) {
  try {
    console.log('Generating AI response for:', message);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    
    const prompt = `You are a helpful Salesforce assistant. Provide concise and helpful responses about Salesforce data.

Important: never guess or invent numeric metrics (counts, totals, etc.). If the user asks for counts or exact data and you don't have that data in context, reply that you don't have access to the exact numbers and that the server can fetch them (e.g. "I don't have access to live data — I can fetch current counts for you"). If status/metric context is provided in the prompt, use that context to answer precisely.

${message}
Assistant:`;

    console.log('Sending prompt to Gemini...');
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();
    console.log('Gemini response received');
    return text || "I couldn't generate a response. Please try again.";
  } catch (error) {
    console.error('AI Error:', error);
    console.error('Error details:', error.message);
    // Return a fallback response
    return "I'm here to help with your Salesforce data. What would you like to know?";
  }
}

module.exports = {
  generateEmbedding,
  generateAIResponse
};
