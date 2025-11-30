import jsforce from "jsforce";
import { embedText } from "./aiEngine.js";

let TASKS = [];
let EMBEDDINGS = [];

const conn = new jsforce.Connection({
  loginUrl: process.env.SF_LOGIN_URL
});

export async function loadTasksWithEmbeddings() {
  await conn.login(
      process.env.SF_USERNAME,
      process.env.SF_PASSWORD + process.env.SF_SECURITY_TOKEN
  );

  const query = `
     SELECT Id, Subject, Description
     FROM Task
     WHERE Description != null
  `;

  const result = await conn.query(query);
  TASKS = result.records;

  EMBEDDINGS = await Promise.all(
    TASKS.map(t => embedText(t.Description))
  );

  console.log("AI embeddings ready:", EMBEDDINGS.length, "tasks embedded");
}

export function getVectorData() {
  return { TASKS, EMBEDDINGS };
}
