
const axios = require("axios");

const ollamaClient = axios.create({
  baseURL: "http://localhost:11434/api",
  timeout: 60000,
});

module.exports = ollamaClient;

