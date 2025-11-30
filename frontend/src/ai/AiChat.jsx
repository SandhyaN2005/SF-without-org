import React, { useState } from "react";
import { chatWithAI } from "./aiApi";

const AiChat = () => {
  const [input, setInput] = useState("");
  const [reply, setReply] = useState("");

  const sendMessage = async () => {
    const res = await chatWithAI(input);
    setReply(res.data.reply);
  };

  return (
    <div>
      <h2>AI Chat Assistant</h2>
      <textarea value={input} onChange={(e) => setInput(e.target.value)} />
      <button onClick={sendMessage}>Ask AI</button>
      <p><b>AI Reply:</b> {reply}</p>
    </div>
  );
};

export default AiChat;
