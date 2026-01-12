const express = require("express");
const router = express.Router();
const { generateAIResponse } = require("../utils/geminiClient");

router.post("/chat", async (req, res) => {
  try {
    // Accept either `message` (frontend) or `prompt` (older clients)
    const { message, prompt } = req.body;
    const text = message || prompt;
    
    if (!text) {
      return res.status(400).json({ error: "Message or prompt is required" });
    }

    const response = await generateAIResponse(text);

    res.json({
      reply: response
    });
  } catch (err) {
    console.error("AI Error:", err);
    res.status(500).json({ 
      error: "AI processing failed",
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});

module.exports = router;
