import React, { useState } from "react";
import { getInsights } from "./aiApi";

const AiInsights = () => {
  const [input, setInput] = useState("");
  const [insights, setInsights] = useState("");

  const generate = async () => {
    const data = JSON.parse(input);
    const res = await getInsights(data);
    setInsights(res.data.insights);
  };

  return (
    <div>
      <h2>AI Insights</h2>
      <textarea placeholder='Enter JSON data' value={input} onChange={(e) => setInput(e.target.value)} />
      <button onClick={generate}>Generate Insights</button>

      <p><b>Insights:</b> {insights}</p>
    </div>
  );
};

export default AiInsights;
