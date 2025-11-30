const express = require("express");
const router = express.Router();
const ai = require("./aiController");

router.get("/summary", ai.getAISummary);
router.get("/insights", ai.getAIInsights);
router.post("/chat", ai.chatWithAI);

module.exports = router;
