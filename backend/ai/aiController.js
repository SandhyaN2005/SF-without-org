const axios = require("axios");

const HUGGINGFACE_API_KEY = process.env.HUGGINGFACE_API_KEY;
const HUGGINGFACE_MODEL = process.env.HUGGINGFACE_MODEL || "mistralai/Mistral-7B-Instruct-v0.1";
const HUGGINGFACE_API_URL = `https://api-inference.huggingface.co/models/${HUGGINGFACE_MODEL}`;

async function generateWithLlama(prompt) {
  const response = await axios.post(HUGGINGFACE_API_URL, 
    { inputs: prompt },
    {
      headers: {
        Authorization: `Bearer ${HUGGINGFACE_API_KEY}`,
        "Content-Type": "application/json",
      },
      timeout: 60000,
    }
  );

  // Extract text from Hugging Face response format
  if (Array.isArray(response.data) && response.data[0]?.generated_text) {
    return response.data[0].generated_text;
  }
  return response.data[0]?.generated_text || response.data.generated_text || "";
}

/* ============================
   AI SUMMARY
=============================*/
exports.getAISummary = async (req, res) => {
  try {
    const text = await generateWithLlama(
      "Summarize the Salesforce dashboard data in a clear short summary."
    );
    res.json({ summary: text });
  } catch (err) {
    res.status(500).json({ error: "AI summary generation failed" });
  }
};

/* ============================
   AI INSIGHTS
=============================*/
exports.getAIInsights = async (req, res) => {
  try {
    const text = await generateWithLlama(
      "Analyze the Salesforce task and alert data. Give insights, trends and suggestions."
    );
    res.json({ insights: text });
  } catch (err) {
    res.status(500).json({ error: "AI insights failed" });
  }
};

/* ============================
   AI CHAT
=============================*/
exports.chatWithAI = async (req, res) => {
  try {
    const { message } = req.body;

    const reply = await generateWithLlama(
      `You are a Salesforce assistant. Answer clearly:\n\nUser: ${message}\nAI:`
    );

    res.json({ reply });
  } catch (err) {
    res.status(500).json({ error: "AI chat failed" });
  }
};
