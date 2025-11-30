const axios = require("axios");

async function generateWithLlama(prompt) {
  const response = await axios.post("http://localhost:11434/api/generate", {
    model: "llama3.2",
    prompt: prompt,
    stream: false,
  });

  return response.data.response;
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
