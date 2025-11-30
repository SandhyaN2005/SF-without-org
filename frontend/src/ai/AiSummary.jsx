import React, { useState } from "react";
import { getSummary } from "./aiApi";

const AiSummary = () => {
  const [text, setText] = useState("");
  const [summary, setSummary] = useState("");

  const generate = async () => {
    const res = await getSummary(text);
    setSummary(res.data.summary);
  };

  return (
    <div>
      <h2>AI Summary</h2>
      <textarea value={text} onChange={(e) => setText(e.target.value)} />
      <button onClick={generate}>Generate Summary</button>

      <p><b>Summary:</b> {summary}</p>
    </div>
  );
};

export default AiSummary;
