// backend/ai/insights.js

const { openai } = require("../utils/openaiClient");

async function generateInsights(data) {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "Analyze data and provide insights." },
        { role: "user", content: JSON.stringify(data) }
      ]
    });

    return response.choices[0].message.content;
  } catch (error) {
    console.error("AI Insights Error:", error);
    throw new Error("Failed to generate insights");
  }
}

module.exports = generateInsights;
