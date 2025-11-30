// backend/ai/summary.js

const { openai } = require("../utils/openaiClient");

async function generateSummary(text) {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "Summarize text clearly and concisely." },
        { role: "user", content: text }
      ]
    });

    return response.choices[0].message.content;
  } catch (error) {
    console.error("AI Summary Error:", error);
    throw new Error("Failed to generate summary");
  }
}

module.exports = generateSummary;
