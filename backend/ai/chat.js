const express = require("express");
const router = express.Router();
const ollama = require("../../utils/ollamaClient");

router.post("/chat", async (req, res) => {
  try {
    const { prompt } = req.body;

    const payload = {
      model: "llama3.2",
      prompt: prompt,
      stream: false
    };

    const response = await ollama.post("/generate", payload);

    res.json({
      reply: response.data.response
    });
  } catch (err) {
    console.error("Ollama Error:", err);
    res.status(500).json({ error: "AI processing failed" });
  }
});

module.exports = router;
