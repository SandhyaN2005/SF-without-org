// =========================
//  SERVER CONFIG & IMPORTS
// =========================
require('dotenv').config(); // Load environment variables FIRST
const express = require('express');
const cors = require('cors');
const jsforce = require('jsforce');
const natural = require('natural');
const stringSimilarity = require('string-similarity');
const session = require('express-session');
const crypto = require('crypto');
const helmet = require('helmet');
const morgan = require('morgan');
const nodemailer = require('nodemailer');
const { generateAIResponse, generateEmbedding } = require('./utils/geminiClient');

// Initialize Express app early so routes below can register
const app = express();
const PORT = process.env.PORT || 3001;

// Email configuration
const emailConfig = {
  host: process.env.EMAIL_SERVER || 'smtp.gmail.com',
  port: Number(process.env.EMAIL_PORT || 587),
  secure: process.env.EMAIL_SECURE === 'true',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD
  },
  connectionTimeout: 15000,
  greetingTimeout: 15000,
  socketTimeout: 15000,
};

const transporter = nodemailer.createTransport(emailConfig);

// Optional SMTP verification to avoid blocking startup in restricted networks
if (process.env.EMAIL_VERIFY_AT_STARTUP === 'true') {
  transporter.verify().then(() => {
    console.log('✅ Email server is ready to take our messages');
  }).catch((error) => {
    console.warn('⚠️  Email server verification failed (startup will continue):', error.message);
  });
} else {
  console.log('ℹ️  Skipping SMTP verification at startup. Set EMAIL_VERIFY_AT_STARTUP=true to enable.');
}

app.get('/api/users/search', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;
  try {
    const name = (req.query.name || '').trim();
    if (!name) return res.json({ users: [] });
    const users = await conn.sobject('User')
      .find({ Name: { $like: `%${name}%` }, IsActive: true })
      .limit(10)
      .select('Id, Name, Email, Title');
    res.json({ users: users.map(u => ({ id: u.Id, name: u.Name, email: u.Email, title: u.Title })) });
  } catch (e) {
    console.error('User search error:', e);
    res.status(500).json({ error: 'Failed to search users' });
  }
});

// (moved) USER WORK STATUS BY NAME endpoint registered after middleware

// (moved) TASK WORK STATUS BY NAME endpoint registered after middleware

/**
 * Send email with Nodemailer as fallback
 */
async function sendEmailWithNodemailer({ to, subject, html, text }) {
  try {
    const mailOptions = {
      from: `"Task Manager" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      text,
      html
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('📧 Email sent via Nodemailer:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('❌ Nodemailer error:', error);
    return { success: false, error: error.message };
  }
}


// ENV CONFIG
const ALLOWED_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3000';
const SESSION_SECRET = process.env.SESSION_SECRET || 'change-me-dev-secret';
const OAUTH_SCOPES = process.env.OAUTH_SCOPES || 'api refresh_token full';
const SF_LOGIN_URL = process.env.SF_LOGIN_URL || 'https://login.salesforce.com';

// =========================
//  MIDDLEWARE
// =========================
const corsConfig = { origin: true, credentials: true };
app.use(cors(corsConfig));
app.options('*', cors(corsConfig));

app.use(express.json({ limit: '10mb' }));
app.use(helmet());
app.use(morgan('combined'));

// Safety net: ensure CORS headers are always present
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Vary', 'Origin');
  }
  res.header('Access-Control-Allow-Credentials', 'true');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Configure session with enhanced security
const sessionConfig = {
  secret: SESSION_SECRET,
  resave: true,  // Changed to true to ensure session is saved to store
  saveUninitialized: true,
  cookie: { 
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    sameSite: 'lax',
    secure: false, // Set to true if using HTTPS
    httpOnly: true
  },
  // Add a session store - using MemoryStore for development, but consider a proper store for production
  store: new (require('express-session').MemoryStore)({
    // 1 hour expiration for session store
    checkPeriod: 1000 * 60 * 60
  })
};

app.use(session(sessionConfig));

// Add middleware to ensure session is saved
app.use((req, res, next) => {
  if (!req.session) {
    return next(new Error('Session not initialized'));
  }
  next();
});

// =========================
//  PKCE HELPERS
// =========================
const generateCodeVerifier = () => crypto.randomBytes(32).toString('base64url');
const generateCodeChallenge = (verifier) =>
  crypto.createHash('sha256').update(verifier).digest('base64url');

// =========================
//  GLOBAL SALESFORCE CONNECTION
// =========================
let salesforceConnection = null;

// =========================
//  AI HELPER FUNCTIONS
// =========================
// generateAIResponse is now imported from huggingfaceClient.js

// Create fresh JSForce connection
const createConnection = () => {
  return new jsforce.Connection({
    oauth2: {
      clientId: process.env.SF_CLIENT_ID,
      clientSecret: process.env.SF_CLIENT_SECRET,
      redirectUri: process.env.SF_CALLBACK_URL,
    },
    loginUrl: SF_LOGIN_URL,
  });
};

// Auth protection
const ensureSF = (req, res) => {
  if (!salesforceConnection || !salesforceConnection.accessToken) {
    res.status(401).json({ error: "Not authorized with Salesforce. Login via /auth/salesforce" });
    return null;
  }
  return salesforceConnection;
};

// =========================
//       SALESFORCE OAUTH
// =========================

// --- STEP 1: LOGIN REDIRECT ---
app.get('/auth/salesforce', (req, res) => {
  const conn = createConnection();

  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);
  const state = crypto.randomBytes(16).toString('hex');

  // Save session data
  req.session.codeVerifier = codeVerifier;
  req.session.oauthState = state;
  
  // Save the session before generating the auth URL
  req.session.save((err) => {
    if (err) {
      console.error('Session save error:', err);
      return res.status(500).send('Failed to initialize session');
    }
    
    const authUrl = conn.oauth2.getAuthorizationUrl({
      scope: OAUTH_SCOPES,
      state: state, // Ensure state is passed correctly
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'consent',
    });

    console.log('Redirecting to Salesforce with state:', state);
    console.log('Session state:', req.session.oauthState);
    
    res.redirect(authUrl);
  });
});

// --- STEP 2: CALLBACK ---
app.get('/callback', async (req, res) => {
  console.log('=== OAuth Callback Received ===');
  console.log('Query Params:', req.query);
  console.log('Session ID:', req.sessionID);
  console.log('Session State:', req.session.oauthState);
  console.log('Request State:', req.query.state);
  
  const { code, state, error } = req.query;

  if (error) {
    console.error('OAuth Error:', error, req.query.error_description);
    return res.status(400).send(`OAuth Error: ${error} - ${req.query.error_description}`);
  }
  
  if (!code) {
    console.error('Missing code in callback');
    return res.status(400).send("Missing 'code' in OAuth callback");
  }
  
  if (!req.session) {
    console.error('No session found');
    return res.status(400).send('Session not found. Please try logging in again.');
  }
  
  if (state !== req.session.oauthState) {
    console.error('State mismatch:', {
      sessionState: req.session.oauthState,
      callbackState: state,
      sessionId: req.sessionID
    });
    return res.status(400).send("Invalid OAuth State. The session may have expired. Please try logging in again.");
  }

  const codeVerifier = req.session.codeVerifier;
  if (!codeVerifier) {
    console.error('Missing code_verifier in session');
    return res.status(400).send("Missing PKCE code_verifier in session");
  }

  try {
    const conn = createConnection();
    await conn.authorize(code, { code_verifier: codeVerifier });

    // Save globally
    salesforceConnection = conn;

    res.send(`
      <h2>Salesforce Connected Successfully!</h2>
      <p>You can now use the dashboard & API.</p>
    `);

  } catch (err) {
    console.error("OAuth callback error:", err);
    res.status(500).send(`OAuth Failed: ${err.message}`);
  }
});

// =========================
//  USER WORK STATUS BY NAME
// =========================
app.get('/api/reports/user-work-status-by-name', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const name = (req.query.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'User name is required as query param "name"' });
    }

    const users = await conn.sobject('User')
      .find({ Name: { $like: `%${name}%` } })
      .limit(1)
      .select('Id, Name, Title, Department, ManagerId, Email, IsActive');

    if (!users || users.length === 0) {
      return res.status(404).json({ error: 'No user found matching that name' });
    }

    const u = users[0];

    let manager = null;
    if (u.ManagerId) {
      manager = await conn.sobject('User')
        .findOne({ Id: u.ManagerId })
        .select('Id, Name, Title, Email');
    }

    const tasks = await conn.sobject('Task')
      .find({ OwnerId: u.Id })
      .sort({ CreatedDate: -1 })
      .select('Id, Subject, Description, Priority, Status, ActivityDate, CreatedDate, LastModifiedDate, IsClosed');

    const completedTasks = tasks.filter(t => t.IsClosed);
    const pendingTasks = tasks.filter(t => !t.IsClosed && t.Status !== 'Completed');
    const overdueTasks = tasks.filter(t => {
      if (t.IsClosed) return false;
      if (!t.ActivityDate) return false;
      const due = new Date(t.ActivityDate);
      return !isNaN(due) && due < new Date();
    });

    const reportData = {
      user: {
        id: u.Id,
        name: u.Name,
        role: u.Title || 'Not specified',
        department: u.Department || 'Not specified',
        email: u.Email || null,
        isActive: !!u.IsActive,
        manager: manager ? { id: manager.Id, name: manager.Name, role: manager.Title, email: manager.Email } : null,
      },
      tasks: {
        total: tasks.length,
        completed: completedTasks.length,
        pending: pendingTasks.length,
        overdue: overdueTasks.length,
        details: tasks.map(t => ({
          id: t.Id,
          subject: t.Subject,
          description: t.Description || 'No description',
          priority: t.Priority || 'Medium',
          status: t.Status || 'Not Started',
          dueDate: t.ActivityDate,
          createdDate: t.CreatedDate,
        })),
      },
      recentActivities: tasks.slice(0, 10).map(t => ({
        id: t.Id,
        subject: t.Subject,
        status: t.Status,
        lastModified: t.LastModifiedDate,
        modifiedById: null,
      })),
      generatedAt: new Date().toISOString(),
      source: { type: 'user', query: name },
    };

    res.json(reportData);
  } catch (error) {
    console.error('Error generating user work status by name:', error);
    res.status(500).json({ error: 'Failed to fetch user report', details: error.message });
  }
});

// =========================
//  TASK WORK STATUS BY NAME
// =========================
app.get('/api/reports/task-work-status', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const name = (req.query.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Task name is required as query param "name"' });
    }

    const tasks = await conn.sobject('Task')
      .find({ Subject: { $like: `%${name}%` } })
      .sort({ LastModifiedDate: -1 })
      .limit(25)
      .select('Id, Subject, Description, Priority, Status, ActivityDate, CreatedDate, LastModifiedDate, IsClosed, OwnerId, Owner.Name, Owner.Title, Owner.Email, Owner.IsActive');

    if (!tasks || tasks.length === 0) {
      return res.status(404).json({ error: 'No tasks found matching that name' });
    }

    const top = tasks[0];

    const reportData = {
      user: {
        id: top.OwnerId,
        name: top.Owner?.Name || 'Unknown',
        role: top.Owner?.Title || 'Not specified',
        department: 'Not specified', // Removed Owner.Department as it's not available
        email: top.Owner?.Email || null,
        isActive: !!top.Owner?.IsActive,
        manager: null,
      },
      tasks: {
        total: tasks.length,
        completed: tasks.filter(t => t.IsClosed).length,
        pending: tasks.filter(t => !t.IsClosed && t.Status !== 'Completed').length,
        overdue: tasks.filter(t => {
          if (t.IsClosed) return false;
          if (!t.ActivityDate) return false;
          const due = new Date(t.ActivityDate);
          return !isNaN(due) && due < new Date();
        }).length,
        details: tasks.map(t => ({
          id: t.Id,
          subject: t.Subject,
          description: t.Description || 'No description',
          priority: t.Priority || 'Medium',
          status: t.Status || 'Not Started',
          dueDate: t.ActivityDate,
          createdDate: t.CreatedDate,
        })),
      },
      recentActivities: tasks.slice(0, 10).map(t => ({
        id: t.Id,
        subject: t.Subject,
        status: t.Status,
        lastModified: t.LastModifiedDate,
        modifiedById: null,
      })),
      generatedAt: new Date().toISOString(),
      source: { type: 'task', query: name },
    };

    res.json(reportData);
  } catch (error) {
    console.error('Error generating task work status report:', error);
    res.status(500).json({ error: 'Failed to fetch task report', details: error.message });
  }
});

// =========================
//  USER SEARCH (SUGGESTIONS)
// =========================
app.get('/api/users/search', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;
  try {
    const name = (req.query.name || '').trim();
    if (!name) return res.json({ users: [] });
    const users = await conn.sobject('User')
      .find({ Name: { $like: `%${name}%` }, IsActive: true })
      .limit(10)
      .select('Id, Name, Email, Title');
    res.json({ users: users.map(u => ({ id: u.Id, name: u.Name, email: u.Email, title: u.Title })) });
  } catch (e) {
    console.error('User search error:', e);
    res.status(500).json({ error: 'Failed to search users' });
  }
});

// =========================
//  DASHBOARD ENDPOINTS
// =========================

// SUMMARY
app.get('/api/dashboard/summary', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const soql = `
      SELECT Id, Subject, Status, Priority, Owner.Name, ActivityDate, CreatedDate
      FROM Task
      ORDER BY CreatedDate DESC
      LIMIT 2000
    `;

    const tasks = (await conn.query(soql)).records || [];
    let totalTasks = tasks.length;

    let completedTasks = 0;
    let pendingTasks = 0;
    let inProgressTasks = 0;
    let overdueTasks = 0;

    const now = new Date();

    tasks.forEach(t => {
      const status = (t.Status || "").toLowerCase();

      if (status === "completed") completedTasks++;
      else if (status === "pending") pendingTasks++;
      else if (status.includes("progress")) inProgressTasks++;

      if (t.ActivityDate) {
        const d = new Date(t.ActivityDate);
        if (!isNaN(d) && d < now && status !== "completed") overdueTasks++;
      }
    });

    const usersRes = await conn.query("SELECT Id FROM User LIMIT 1");
    const totalUsers = usersRes.totalSize;

    res.json({
      success: true,
      summary: {
        totalTasks,
        completedTasks,
        pendingTasks,
        inProgressTasks,
        overdueTasks,
        totalUsers,
      }
    });

  } catch (err) {
    console.error("Summary error:", err);
    res.status(500).json({ error: "Failed to load summary", details: err.message });
  }
});

// RECENT TASKS
app.get('/api/dashboard/recent', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const soql = `
      SELECT Id, Subject, Status, Priority, Owner.Name, ActivityDate, CreatedDate
      FROM Task
      ORDER BY CreatedDate DESC
      LIMIT 10
    `;

    const result = await conn.query(soql);

    res.json({ success: true, recent: result.records });

  } catch (err) {
    console.error("Recent error:", err);
    res.status(500).json({ error: "Failed to load recent tasks", details: err.message });
  }
});

// ALERTS
app.get('/api/dashboard/alerts', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const now = new Date();
    const next48 = new Date(Date.now() + 48 * 3600 * 1000);

    const soql = `
      SELECT Id, Subject, Status, ActivityDate
      FROM Task
      WHERE ActivityDate != NULL
      LIMIT 2000
    `;

    const tasks = (await conn.query(soql)).records;

    let overdue = 0, approaching = 0;

    tasks.forEach(t => {
      const date = new Date(t.ActivityDate);
      const status = (t.Status || '').toLowerCase();

      if (isNaN(date) || status === "completed") return;

      if (date < now) overdue++;
      else if (date <= next48) approaching++;
    });

    res.json({
      success: true,
      alerts: {
        overdueCount: overdue,
        deadlineApproachingCount: approaching
      }
    });

  } catch (err) {
    console.error("Alerts error:", err);
    res.status(500).json({ error: "Failed to load alerts", details: err.message });
  }
});

// =========================
//  SEARCH + TASK DETAILS
// =========================

// SEARCH TASKS
app.post('/api/search-tasks', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: "Query required" });

    const soql = `
      SELECT Id, Subject, Description, Status, Priority, Owner.Name, CreatedDate
      FROM Task
      ORDER BY CreatedDate DESC
      LIMIT 200
    `;

    const result = await conn.query(soql);

    const filtered = result.records.filter(t => {
      const text = `${t.Subject} ${t.Description}`.toLowerCase();
      return text.includes(query.toLowerCase());
    });

    res.json({
      success: true,
      tasks: filtered.map(t => ({
        id: t.Id,
        name: t.Subject,
        description: t.Description,
        status: t.Status,
        priority: t.Priority,
        assignedTo: t.Owner?.Name || 'Unassigned',
        salesforceUrl: `${conn.instanceUrl}/${t.Id}`
      }))
    });

  } catch (err) {
    console.error("Search error:", err);
    res.status(500).json({ error: "Search failed", details: err.message });
  }
});

// GET SINGLE TASK
app.get('/api/task/:id', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const task = await conn.sobject("Task").retrieve(req.params.id);

    res.json({
      success: true,
      task: {
        id: task.Id,
        name: task.Subject,
        description: task.Description,
        status: task.Status,
        priority: task.Priority,
        createdDate: task.CreatedDate,
        deadline: task.ActivityDate,
        salesforceUrl: `${conn.instanceUrl}/${task.Id}`
      }
    });

  } catch (err) {
    console.error("Task error:", err);
    res.status(500).json({ error: "Could not load task", details: err.message });
  }
});

// =========================
//  ROOT PATH
// =========================
app.get('/', (req, res) => {
  res.json({
    message: "Salesforce Project Backend",
    login: "/auth/salesforce",
    callback: "/callback"
  });
});


// =========================
//        USERS API
// =========================

// GET ALL USERS
app.get('/api/users', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const result = await conn.query(`
      SELECT Id, Name, Email, Username, IsActive 
      FROM User 
      ORDER BY CreatedDate DESC
      LIMIT 100
    `);

    res.json({ success: true, users: result.records });

  } catch (err) {
    console.error("Users fetch error:", err);
    res.status(500).json({ error: "Failed to fetch users", details: err.message });
  }
});

// AI Embedding endpoint for task similarity
app.post('/api/ai/embedding', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const { text } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text is required for embedding generation' });
    }

    let embedding;
    try {
      // Generate embedding using Hugging Face
      embedding = await generateEmbedding(text);
    } catch (error) {
      console.error('Error generating embedding:', error);
      // Fallback: generate embedding on server side
      embedding = generateServerSideEmbedding(text);
    }

    res.json({ embedding });

  } catch (error) {
    console.error('Error generating embedding:', error);
    res.status(500).json({ error: 'Failed to generate embedding', details: error.message });
  }
});

// Server-side fallback embedding generation
function generateServerSideEmbedding(text) {
  const { cosineSimilarity } = require('./ai/similarity');
  
  // Preprocess text
  const processedText = text.toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter(word => word.length > 2)
    .join(' ')
    .trim();

  if (!processedText) {
    return new Array(384).fill(0);
  }

  const words = processedText.split(' ');
  const embedding = new Array(384).fill(0);
  const wordFreq = new Map();
  
  // Calculate word frequencies
  words.forEach(word => {
    wordFreq.set(word, (wordFreq.get(word) || 0) + 1);
  });
  
  // Generate embedding with weighted word contributions
  words.forEach((word, index) => {
    const hash = hashCode(word);
    const weight = Math.log(1 + wordFreq.get(word));
    
    for (let i = 0; i < embedding.length; i++) {
      embedding[i] += weight * Math.sin(hash + i + index) / Math.sqrt(words.length);
    }
  });
  
  // Normalize the embedding
  const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
  return magnitude > 0 ? embedding.map(val => val / magnitude) : embedding;
}

// Hash function for server-side embedding
function hashCode(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash;
}



// AI Embedding endpoint for task similarity
app.post('/api/ai/embedding', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    console.log('Fetching users from Salesforce...');
    const result = await conn.query(
      "SELECT Id, Name, Email, Username, IsActive FROM User WHERE IsActive = true ORDER BY Name"
    );
    console.log('Users fetched:', result.records.length);
    if (result.records.length === 0) {
      console.warn('No active users found in Salesforce');
    }
    res.json(result.records);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Create a new task in Salesforce
app.post('/api/tasks', async (req, res) => {
  console.log('Received task creation request:', req.body);
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const { subject, description, status, priority, dueDate, assigneeId } = req.body;
    
    // Log all received data for debugging
    console.log('Task data received:', {
      subject,
      description,
      status,
      priority,
      dueDate,
      assigneeId
    });

    // Validate required fields
    if (!subject || !assigneeId) {
      const errorMsg = 'Missing required fields: ' + 
        (!subject ? 'subject ' : '') + 
        (!assigneeId ? 'assigneeId' : '');
      console.error(errorMsg);
      return res.status(400).json({ 
        success: false,
        message: errorMsg
      });
    }

    // Validate status against allowed values
    const allowedStatuses = ['Not Started', 'In Progress', 'Completed', 'Waiting on someone else', 'Deferred'];
    if (status && !allowedStatuses.includes(status)) {
      console.error('Invalid status value:', status);
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values are: ${allowedStatuses.join(', ')}`
      });
    }

    // Validate priority against allowed values
    const allowedPriorities = ['Low', 'Medium', 'High', 'Urgent'];
    if (priority && !allowedPriorities.includes(priority)) {
      console.error('Invalid priority value:', priority);
      return res.status(400).json({
        success: false,
        message: `Invalid priority. Allowed values are: ${allowedPriorities.join(', ')}`
      });
    }

    // Format date if provided
    let formattedDueDate = null;
    if (dueDate) {
      try {
        formattedDueDate = new Date(dueDate).toISOString().split('T')[0];
      } catch (e) {
        console.error('Error formatting date:', e);
        return res.status(400).json({
          success: false,
          message: 'Invalid date format. Please use YYYY-MM-DD'
        });
      }
    }

    // Calculate reminder time (1 hour before due date or 1 hour from now if no due date)
    const reminderTime = dueDate 
      ? new Date(new Date(dueDate).getTime() - 60 * 60 * 1000) // 1 hour before due date
      : new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now

    // Format date for Salesforce (ISO 8601 format)
    const formatDateForSalesforce = (date) => {
      return date.toISOString().replace(/\..+/, '+00:00');
    };

    // Create minimal task object with only required fields
    const task = {
      Subject: subject,
      Description: description || 'No description provided',
      Status: status || 'Not Started',
      Priority: priority || 'Medium',
      ActivityDate: formattedDueDate,
      OwnerId: assigneeId
      // Removed ReminderDateTime as it was causing issues
    };
    
    console.log('Creating task with minimal fields:', JSON.stringify(task, null, 2));

    console.log('Attempting to create task with data:', JSON.stringify(task, null, 2));
    
    try {
      // First, verify the connection is still valid
      if (!conn || !conn.accessToken) {
        console.error('No valid Salesforce connection found');
        return res.status(401).json({
          success: false,
          message: 'Not authenticated with Salesforce. Please log in again.'
        });
      }

      // Verify the user exists and is active
      try {
        const user = await conn.sobject('User').retrieve(assigneeId);
        console.log('Assignee user found:', user.Name, user.IsActive ? '(Active)' : '(Inactive)');
        if (!user.IsActive) {
          return res.status(400).json({
            success: false,
            message: 'The selected assignee is not an active user in Salesforce.'
          });
        }
      } catch (userError) {
        console.error('Error verifying assignee:', userError);
        return res.status(400).json({
          success: false,
          message: 'Invalid assignee selected. Please choose a valid user.'
        });
      }

      // Insert the task into Salesforce
      console.log('Creating task in Salesforce...');
      const result = await conn.sobject('Task').create(task);
      console.log('✅ Task created successfully with ID:', result.id);
      
      // Try to set reminder separately after task creation
      if (formattedDueDate) {
        try {
          const reminderTime = new Date(formattedDueDate);
          reminderTime.setHours(reminderTime.getHours() - 1); // 1 hour before due date
          
          await conn.sobject('Task').update({
            Id: result.id,
            IsReminderSet: true,
            ReminderDateTime: reminderTime.toISOString()
          });
          console.log('🔔 Reminder set successfully');
        } catch (reminderError) {
          console.warn('⚠️ Could not set reminder, but task was created:', reminderError.message);
        }
      }
      
      // Send email notification to the assignee
      try {
        // Get assignee details including email
        const assignee = await conn.sobject('User').retrieve(assigneeId, ['Id', 'Name', 'Email', 'IsActive']);
        
        // Validate assignee and email
        if (!assignee.IsActive) {
          console.warn('⚠️ Assignee is not active, skipping email notification');
          return;
        }
        
        if (!assignee.Email) {
          console.warn('⚠️ No email address found for assignee, skipping email notification');
          return;
        }
        
        console.log('📧 Sending email notification to:', assignee.Email);
        
        // Create email content
        const emailSubject = `New Task Assigned: ${subject}`;
        const emailTemplate = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6;">
            <h2 style="color: #2c3e50;">New Task Assigned: ${subject}</h2>
            <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #3498db;">
              <p><strong>📋 Description:</strong> ${(description || 'No description provided').replace(/\n/g, '<br>')}</p>
              <p><strong>🔝 Priority:</strong> <span style="color: ${priority === 'High' ? '#e74c3c' : (priority === 'Medium' ? '#f39c12' : '#2ecc71')};">${priority || 'Medium'}</span></p>
              <p><strong>📅 Due Date:</strong> ${formattedDueDate ? new Date(formattedDueDate).toLocaleDateString() : 'Not specified'}</p>
              <p><strong>🔄 Status:</strong> ${status || 'Not Started'}</p>
              <p><strong>👤 Assigned To:</strong> ${assignee.Name}</p>
            </div>
            <p style="text-align: center;">
              <a href="${conn.instanceUrl}/s/" style="display: inline-block; padding: 10px 20px; background-color: #3498db; color: white; text-decoration: none; border-radius: 4px; margin: 10px 0;">
                View Task in Salesforce
              </a>
            </p>
            <div style="margin-top: 30px; font-size: 12px; color: #7f8c8d; border-top: 1px solid #eee; padding-top: 15px;">
              <p>This is an automated message. Please do not reply to this email.</p>
              <p>© ${new Date().getFullYear()} Your Company Name. All rights reserved.</p>
            </div>
          </div>
        `;

        // Plain text version for email clients that don't support HTML
        const plainTextBody = `
          New Task: ${subject}
          ${'='.repeat(50)}
          
          Description: ${description || 'No description provided'}
          Priority: ${priority || 'Medium'}
          Due Date: ${formattedDueDate || 'Not specified'}
          Status: ${status || 'Not Started'}
          Assigned To: ${assignee.Name}
          
          Please log in to Salesforce to view and update this task:
          ${conn.instanceUrl}/s/
          
          ---
          This is an automated message. Please do not reply to this email.
        `;

        // Try Salesforce email first
        try {
          console.log('📤 Attempting to send email via Salesforce...');
          const emailResult = await conn.sobject('SingleEmailMessage').create({
            targetObjectId: assignee.Id,
            subject: emailSubject,
            htmlBody: emailTemplate,
            saveAsActivity: true
          });
          console.log('✅ Email sent successfully via Salesforce');
        } catch (sfError) {
          console.warn('⚠️ Salesforce email failed, trying Nodemailer...', sfError.message);
          
          // Fallback to Nodemailer if Salesforce email fails
          const nodemailerResult = await sendEmailWithNodemailer({
            to: assignee.Email,
            subject: emailSubject,
            html: emailTemplate,
            text: plainTextBody
          });

          if (!nodemailerResult.success) {
            console.error('❌ All email sending methods failed');
            // You might want to log this to an error tracking service
          }
        }
      } catch (error) {
        console.error('❌ Error in email notification process:', {
          message: error.message,
          stack: error.stack
        });
        // Continue with task creation even if email fails
      }
      
      // Fetch the created task with all fields for confirmation
      console.log('Fetching created task details...');
      const createdTask = await conn.sobject('Task').retrieve(result.id);
      console.log('Created task details:', createdTask);
      
      return res.status(201).json({
        success: true,
        message: 'Task created successfully in Salesforce!',
        task: createdTask
      });
    } catch (sfError) {
      console.error('Salesforce API Error:', {
        name: sfError.name,
        message: sfError.message,
        errorCode: sfError.errorCode,
        stack: sfError.stack
      });
      throw sfError;
    }
    
  } catch (error) {
    console.error('Error in task creation:', {
      name: error.name,
      message: error.message,
      errorCode: error.errorCode,
      stack: error.stack
    });
    
    let errorMessage = 'Failed to create task in Salesforce. ';
    
    // Handle specific Salesforce API errors
    if (error.errorCode) {
      switch(error.errorCode) {
        case 'INVALID_FIELD_FOR_INSERT_UPDATE':
          errorMessage += 'Invalid field value provided. Please check the task details.';
          break;
        case 'INVALID_SESSION_ID':
          errorMessage += 'Session expired. Please log in again.';
          break;
        case 'INSUFFICIENT_ACCESS':
          errorMessage += 'Insufficient permissions to create tasks in Salesforce.';
          break;
        default:
          errorMessage += `Salesforce error: ${error.message || 'Unknown error'}`;
      }
    } else {
      errorMessage += error.message || 'Unknown error occurred';
    }
    
    // Log the full error for debugging
    console.error('Full error details:', JSON.stringify(error, null, 2));
    
    return res.status(500).json({
      success: false,
      message: errorMessage,
      error: {
        name: error.name,
        message: error.message,
        errorCode: error.errorCode
      }
    });
  }
});

app.post('/api/users', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const { name, email, username } = req.body;

    console.log('=== USER CREATION DEBUG ===');
    console.log('Input data:', { name, email, username });
    console.log('Username length:', username.length);
    console.log('Username format:', username);

    // Validate input
    if (!name || !email || !username) {
      return res.status(400).json({ 
        success: false, 
        error: 'Name, email, and username are required' 
      });
    }

    // Split name into first and last name
    const nameParts = name.trim().split(' ');
    const firstName = nameParts[0] || 'User';
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'User';

    // First, let's check what fields are actually required for User object
    try {
      const describe = await conn.sobject("User").describe();
      const requiredFields = describe.fields.filter(f => f.createable && f.required);
      console.log('Required fields for User:', requiredFields.map(f => ({ name: f.name, required: f.required, createable: f.createable })));
    } catch (descErr) {
      console.log('Could not describe User object:', descErr.message);
    }

    // Try creating user with the most basic fields
    const userData = {
      FirstName: firstName,
      LastName: lastName,
      Email: email,
      Username: username,
      Alias: username.substring(0, 8).toUpperCase(),
      TimeZoneSidKey: "Asia/Kolkata",
      LocaleSidKey: "en_US",
      EmailEncodingKey: "UTF-8",
      LanguageLocaleKey: "en_US"
    };

    console.log('User data to create:', userData);

    try {
      const user = await conn.sobject("User").create(userData);
      console.log('User created successfully:', user);
      res.json({ success: true, user });
    } catch (createErr) {
      console.error("=== USER CREATION ERROR ===");
      console.error("Error:", createErr);
      console.error("Error code:", createErr.errorCode);
      console.error("Error message:", createErr.message);
      
      // Try with a ProfileId if that's the issue or if license is exceeded
      if (createErr.errorCode === 'REQUIRED_FIELD_MISSING' || createErr.message.includes('ProfileId') || createErr.errorCode === 'MALFORMED_ID' || createErr.errorCode === 'LICENSE_LIMIT_EXCEEDED') {
        try {
          console.log('Trying to get available profiles...');
          const profiles = await conn.sobject("Profile")
            .find({})
            .limit(20)
            .select('Id, Name');
          
          console.log('Available profiles:', profiles.map(p => p.Name));
          
          // Try different profiles, preferring those with lower license requirements
          const preferredProfiles = [
            'Chatter Free User',
            'Chatter External User',
            'Customer Community User',
            'Customer Community Login User',
            'Partner Community User',
            'Authenticated Website',
            'Site.com Contributor',
            'Site.com Publisher',
            'Analytics Cloud Integration User'
          ];
          
          let selectedProfile = null;
          
          // First try preferred profiles
          for (const profileName of preferredProfiles) {
            const profile = profiles.find(p => p.Name === profileName);
            if (profile) {
              selectedProfile = profile;
              console.log('Selected preferred profile:', profile.Name, 'ID:', profile.Id);
              break;
            }
          }
          
          // If no preferred profile found, try any profile except System Administrator
          if (!selectedProfile) {
            for (const profile of profiles) {
              if (profile.Name !== 'System Administrator') {
                selectedProfile = profile;
                console.log('Selected profile (not SysAdmin):', profile.Name, 'ID:', profile.Id);
                break;
              }
            }
          }
          
          // If still no profile, use the first one
          if (!selectedProfile && profiles.length > 0) {
            selectedProfile = profiles[0];
            console.log('Using first available profile:', selectedProfile.Name, 'ID:', selectedProfile.Id);
          }
          
          if (selectedProfile) {
            const profileId = selectedProfile.Id;
            
            const userDataWithProfile = {
              FirstName: firstName,
              LastName: lastName,
              Email: email,
              Username: username,
              Alias: username.substring(0, 8).toUpperCase(),
              TimeZoneSidKey: "Asia/Kolkata",
              LocaleSidKey: "en_US",
              EmailEncodingKey: "UTF-8",
              ProfileId: profileId,
              LanguageLocaleKey: "en_US"
            };
            
            console.log('Trying user creation with profile:', selectedProfile.Name);
            
            const user = await conn.sobject("User").create(userDataWithProfile);
            console.log('✅ User created with profile:', selectedProfile.Name, user);
            res.json({ success: true, user });
            return;
          }
        } catch (profileErr) {
          console.error('❌ Profile approach failed:', profileErr.message, 'Error code:', profileErr.errorCode);
        }
      }
      
      res.status(500).json({ success: false, error: "Failed to create user", details: createErr.message });
    }

  } catch (err) {
    console.error("=== OUTER ERROR ===");
    console.error("Error:", err);
    res.status(500).json({ success: false, error: "Failed to create user", details: err.message });
  }
});

// DELETE USER
app.delete('/api/users/:id', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    await conn.sobject("User").delete(req.params.id);
    res.json({ success: true, message: "User deleted" });

  } catch (err) {
    console.error("User delete error:", err);
    res.status(500).json({ error: "Failed to delete user", details: err.message });
  }
});


// =========================
//  AI ENDPOINTS
// =========================

// Get Dashboard Summary
app.get('/ai/summary', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    // Get task counts by status
    const result = await conn.query(`
      SELECT Status, COUNT(Id) total
      FROM Task
      GROUP BY Status
    `);

    console.log('=== TASK STATUS BREAKDOWN ===');
    console.log('Raw records from Salesforce:');
    result.records.forEach(r => console.log(`  Status: "${r.Status}" | Count: ${r.total}`));

    // Calculate summary - ensure EVERY task is counted
    const summary = {
      totalTasks: 0,
      completedTasks: 0,
      pendingTasks: 0,
      inProgressTasks: 0,
      notStartedTasks: 0,
      overdueTasks: 0
    };

    // Track which tasks went into which category for debugging
    const categoryMap = {};

    // Process task counts - normalize status values
    result.records.forEach(record => {
      summary.totalTasks += record.total;
      const status = (record.Status || '').toLowerCase().trim();
      const originalStatus = record.Status || '';
      
      let category = 'OTHER';
      
      if (status === 'completed') {
        summary.completedTasks += record.total;
        category = 'COMPLETED';
      } else if (status === 'pending') {
        summary.pendingTasks += record.total;
        category = 'PENDING';
      } else if (status === 'in progress') {
        summary.inProgressTasks += record.total;
        category = 'IN_PROGRESS';
      } else if (status === 'not started') {
        summary.notStartedTasks += record.total;
        category = 'NOT_STARTED';
      } else {
        // Log unknown statuses
        console.log(`  ⚠️ Unknown status: "${originalStatus}" (${record.total} tasks) - adding to Pending`);
        summary.pendingTasks += record.total;
        category = 'PENDING_OTHER';
      }
      
      categoryMap[originalStatus] = category;
      console.log(`  "${originalStatus}" → ${category} (+${record.total})`);
    });

    console.log('=== SUMMARY RESULTS ===');
    console.log(`Total Tasks: ${summary.totalTasks}`);
    console.log(`├─ Completed: ${summary.completedTasks}`);
    console.log(`├─ Pending: ${summary.pendingTasks}`);
    console.log(`├─ In Progress: ${summary.inProgressTasks}`);
    console.log(`├─ Not Started: ${summary.notStartedTasks}`);
    console.log(`└─ SUM: ${summary.completedTasks + summary.pendingTasks + summary.inProgressTasks + summary.notStartedTasks}`);
    
    if (summary.totalTasks !== (summary.completedTasks + summary.pendingTasks + summary.inProgressTasks + summary.notStartedTasks)) {
      console.error(`❌ MISMATCH: Total (${summary.totalTasks}) != Sum of categories (${summary.completedTasks + summary.pendingTasks + summary.inProgressTasks + summary.notStartedTasks})`);
    } else {
      console.log('✅ All tasks accounted for');
    }

    // Get overdue tasks: tasks with ActivityDate < today AND status != "Completed"
    // Calculate overdue tasks on the client side with the fetched data
    const allTasks = await conn.query(`
      SELECT Id, Status, ActivityDate
      FROM Task
      WHERE Status != 'Completed'
    `);
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    summary.overdueTasks = allTasks.records.filter(task => {
      if (!task.ActivityDate) return false;
      const taskDate = new Date(task.ActivityDate);
      return taskDate < today;
    }).length;

    // Get total users
    const userResult = await conn.query(`
      SELECT COUNT(Id) total
      FROM User
      WHERE IsActive = true
    `);
    
    summary.totalUsers = userResult.records[0].total || 0;

    res.json({ summary });
  } catch (error) {
    console.error('Error fetching summary:', error);
    res.status(500).json({ error: 'Failed to fetch summary data' });
  }
});

// Get AI Insights
// Task Analytics Endpoint
app.get('/api/analytics/tasks', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const today = new Date().toISOString().split('T')[0];
    const startOfWeek = new Date();
    startOfWeek.setDate(startOfWeek.getDate() - 7);
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Get all tasks
    const tasks = await conn.query("SELECT Id, Status, CreatedDate, ActivityDate FROM Task WHERE IsDeleted = false");
    
    // Calculate metrics
    const totalTasks = tasks.totalSize;
    const completedTasks = tasks.records.filter(t => t.Status === 'Completed').length;
    const pendingTasks = tasks.records.filter(t => t.Status !== 'Completed' && 
      (!t.ActivityDate || new Date(t.ActivityDate) >= new Date())).length;
    const overdueTasks = tasks.records.filter(t => t.Status !== 'Completed' && 
      t.ActivityDate && new Date(t.ActivityDate) < new Date()).length;
    
    const tasksToday = tasks.records.filter(t => new Date(t.CreatedDate).toISOString().split('T')[0] === today).length;
    
    const tasksThisWeek = tasks.records.filter(t => 
      new Date(t.CreatedDate) >= startOfWeek).length;
      
    const tasksThisMonth = tasks.records.filter(t => 
      new Date(t.CreatedDate) >= startOfMonth).length;

    // Get tasks created in last 30 days for line chart
    const dailyTaskCounts = {};
    for (let i = 0; i < 30; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      dailyTaskCounts[dateStr] = 0;
    }

    tasks.records.forEach(task => {
      const taskDate = new Date(task.CreatedDate).toISOString().split('T')[0];
      if (dailyTaskCounts.hasOwnProperty(taskDate)) {
        dailyTaskCounts[taskDate]++;
      }
    });

    const dailyTaskData = Object.entries(dailyTaskCounts)
      .map(([date, count]) => ({
        date,
        count
      }))
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    res.json({
      metrics: {
        totalTasks,
        completedTasks,
        pendingTasks,
        overdueTasks,
        tasksToday,
        tasksThisWeek,
        tasksThisMonth
      },
      dailyTaskData
    });

  } catch (error) {
    console.error('Error fetching task analytics:', error);
    res.status(500).json({ error: 'Failed to fetch task analytics' });
  }
});

// User Productivity Analytics
app.get('/api/analytics/user-productivity', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    // Get all active users
    const usersResult = await conn.query(`
      SELECT Id, Name, Email, Username, IsActive
      FROM User 
      WHERE IsActive = true
      ORDER BY Name
    `);

    // Get all tasks with owner and status information
    const tasksResult = await conn.query(`
      SELECT Id, OwnerId, Owner.Name, Status, CreatedDate, LastModifiedDate, ActivityDate, IsClosed
      FROM Task 
      WHERE IsDeleted = false
      AND Owner.IsActive = true
    `);

    const now = new Date();
    const userProductivity = usersResult.records.map(user => {
      const userTasks = tasksResult.records.filter(task => task.OwnerId === user.Id);
      const completedTasks = userTasks.filter(task => 
        task.Status && task.Status.toLowerCase() === 'completed'
      );
      
      // Calculate average completion time in days for completed tasks
      let totalCompletionTime = 0;
      let tasksWithCompletionTime = 0;
      
      completedTasks.forEach(task => {
        if (task.LastModifiedDate && task.CreatedDate) {
          const created = new Date(task.CreatedDate);
          const completed = new Date(task.LastModifiedDate);
          const diffTime = Math.abs(completed - created);
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          totalCompletionTime += diffDays;
          tasksWithCompletionTime++;
        }
      });
      
      const avgCompletionTime = tasksWithCompletionTime > 0 
        ? totalCompletionTime / tasksWithCompletionTime 
        : 0;
      
      return {
        userId: user.Id,
        userName: user.Name,
        userEmail: user.Email,
        tasksCreated: userTasks.length,
        tasksCompleted: completedTasks.length,
        tasksPending: userTasks.length - completedTasks.length,
        completionRate: userTasks.length > 0 
          ? Math.round((completedTasks.length / userTasks.length) * 100) 
          : 0,
        avgCompletionTime: avgCompletionTime
      };
    });

    res.json({ userProductivity });
  } catch (error) {
    console.error('Error fetching user productivity data:', error);
    res.status(500).json({ error: 'Failed to fetch user productivity data' });
  }
});

// AI Insights
app.get('/ai/insights', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    // Get recent tasks
    const recentTasks = await conn.query(`
      SELECT Subject, Status, Priority, ActivityDate, Owner.Name
      FROM Task
      ORDER BY CreatedDate DESC
      LIMIT 5
    `);

    // Generate insights
    let insights = "Here are some insights about your tasks:\n\n";
    
    if (recentTasks.records.length > 0) {
      insights += `• You have ${recentTasks.records.length} recent tasks.\n`;
      
      const completed = recentTasks.records.filter(t => 
        t.Status && t.Status.toLowerCase().includes('completed')
      ).length;
      
      if (completed > 0) {
        insights += `• ${completed} of them are already completed.\n`;
      }
      
      const overdue = recentTasks.records.filter(t => 
        t.ActivityDate && new Date(t.ActivityDate) < new Date() && 
        !(t.Status && t.Status.toLowerCase().includes('completed'))
      ).length;
      
      if (overdue > 0) {
        insights += `• ⚠️ ${overdue} tasks are overdue.\n`;
      }
    } else {
      insights += "No recent tasks found. You're all caught up!\n";
    }

    res.json({ insights });
  } catch (error) {
    console.error('Error generating insights:', error);
    res.status(500).json({ error: 'Failed to generate insights' });
  }
});

// Simple AI Chat (no auth required)
app.post('/ai/simple-chat', async (req, res) => {
  const { message } = req.body;
  if (!message) {
    return res.status(400).json({ error: 'Message is required' });
  }

  try {
    const response = await generateAIResponse(message);
    res.json({ reply: response });
  } catch (error) {
    console.error('Error in AI chat:', error);
    res.status(500).json({ error: 'Failed to process chat message' });
  }
});

// AI Chat (requires Salesforce)
app.post('/ai/chat', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  const { message } = req.body;
  if (!message) {
    return res.status(400).json({ error: 'Message is required' });
  }

  try {
    const rawMsg = (message || '').trim();
    const msg = rawMsg.toLowerCase();

    // 1) Pull a status breakdown for fallback and totals
    const statusBreakdown = await conn.query(`
      SELECT Status, COUNT(Id) total
      FROM Task
      GROUP BY Status
    `);

    const summary = {
      totalTasks: 0,
      completedTasks: 0,
      pendingTasks: 0,
      inProgressTasks: 0,
      notStartedTasks: 0
    };

    statusBreakdown.records.forEach(record => {
      const count = record.total || 0;
      summary.totalTasks += count;
      const status = (record.Status || '').toLowerCase().trim();

      if (status === 'completed') summary.completedTasks += count;
      else if (status === 'pending') summary.pendingTasks += count;
      else if (status === 'in progress' || status === 'inprogress' || status === 'in-progress') summary.inProgressTasks += count;
      else if (status === 'not started') summary.notStartedTasks += count;
      else summary.pendingTasks += count; // other/unknown -> pending bucket
    });

    // 2) Detect more complex intents: user filter, priority, date ranges, list requests
    const filters = [];
    let whereClauses = [];
    let listLimit = 5; // default for listing
    let listRequested = false;

    // User filter: "for user Alice" or "assigned to Alice"
    const userMatch = msg.match(/(?:for user|assigned to|by user|for) ([a-z0-9 \-\.']{2,50})/i);
    let userIdFilter = null;
    if (userMatch) {
      const name = userMatch[1].trim();
      console.log('AI chat: resolving user name:', name);
      try {
        const users = await conn.sobject('User').find({ Name: { $like: `%${name}%` } }).select('Id, Name');
        if (Array.isArray(users) && users.length > 0) {
          userIdFilter = users[0].Id;
          whereClauses.push(`OwnerId = '${userIdFilter}'`);
        } else {
          console.log('AI chat: no matching user found for', name);
        }
      } catch (e) {
        console.error('AI chat user lookup error:', e.message);
      }
    }

    // Priority filter: can be phrased as "priority high" or "high priority"
    const priorityMatch = msg.match(/(?:priority\s*(?:is\s*)?(high|medium|low))|(?:\b(high|medium|low)\s+priority\b)/i);
    if (priorityMatch) {
      const priority = (priorityMatch[1] || priorityMatch[2]).toLowerCase();
      whereClauses.push(`Priority = '${priority.charAt(0).toUpperCase() + priority.slice(1)}'`);
    }

    // Date range detection
    const now = new Date();
    let dateFrom = null;
    let dateTo = null;

    if (msg.includes('today')) {
      const d = new Date();
      dateFrom = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      dateTo = new Date(dateFrom);
    } else if (msg.includes('this week')) {
      const d = new Date();
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday start
      dateFrom = new Date(d.setDate(diff));
      dateFrom.setHours(0,0,0,0);
      dateTo = new Date();
      dateTo.setHours(23,59,59,999);
    } else if (msg.includes('last week')) {
      const d = new Date();
      const day = d.getDay();
      const diffToLastMonday = d.getDate() - day - 6;
      dateFrom = new Date(d.setDate(diffToLastMonday));
      dateFrom.setHours(0,0,0,0);
      dateTo = new Date(dateFrom);
      dateTo.setDate(dateTo.getDate() + 6);
      dateTo.setHours(23,59,59,999);
    } else if (msg.includes('this month')) {
      const d = new Date();
      dateFrom = new Date(d.getFullYear(), d.getMonth(), 1);
      dateTo = new Date(); dateTo.setHours(23,59,59,999);
    } else {
      // match last N days
      const lastNDays = msg.match(/last (\d{1,3}) days?/i);
      if (lastNDays) {
        const n = parseInt(lastNDays[1], 10);
        dateFrom = new Date(); dateFrom.setDate(dateFrom.getDate() - n);
        dateFrom.setHours(0,0,0,0);
      }
    }

    if (dateFrom) {
      const isoFrom = dateFrom.toISOString().split('T')[0];
      whereClauses.push(`ActivityDate >= ${isoFrom}`);
    }
    if (dateTo) {
      const isoTo = dateTo.toISOString().split('T')[0];
      whereClauses.push(`ActivityDate <= ${isoTo}`);
    }

    // Overdue / status filters
    if (msg.includes('overdue')) {
      whereClauses.push(`Status != 'Completed'`);
      whereClauses.push('ActivityDate < TODAY');
    }

    if (msg.includes('completed')) {
      whereClauses.push(`Status = 'Completed'`);
    }

    if (/\b(in progress|inprogress|in-progress)\b/.test(msg)) {
      whereClauses.push(`(Status = 'In Progress' OR Status = 'InProgress' OR Status = 'In-Progress')`);
    }

    if (msg.includes('pending')) {
      whereClauses.push(`Status = 'Pending'`);
    }

    // List requests: include verbs like name, which, what are, list, show, give me
    if (/\b(list|show|give me|what are|which|name)\b/i.test(msg) && /\b(tasks?|task names?)\b/i.test(msg)) {
      listRequested = true;
      const topN = msg.match(/top (\d{1,2})/i);
      if (topN) listLimit = parseInt(topN[1], 10);
      // If user asked specifically for overdue tasks and a list, ensure overdue clause present
      if (msg.includes('overdue')) {
        // already added above
      }
    }

    // Debugging: log decision state before choosing metric vs custom query
    const simpleMetric = /^(how many|count of|number of)\b/.test(msg) || /\bhow many\b/.test(msg);
    console.log('AI chat decision debug:', { msg: rawMsg, simpleMetric, listRequested, whereClauses, dateFrom: !!dateFrom, dateTo: !!dateTo, priorityFilter: !!priorityMatch, userFilter: !!userIdFilter });

    if (simpleMetric && !listRequested && whereClauses.length === 0) {
      // use summary
      if (msg.includes('total')) return res.json({ reply: `There are ${summary.totalTasks} tasks in total.` });
      if (msg.includes('overdue')) return res.json({ reply: `There are ${summary.pendingTasks} overdue tasks (non-completed tasks with past ActivityDate).` });
      if (msg.includes('completed')) return res.json({ reply: `There are ${summary.completedTasks} completed tasks.` });
      if (msg.includes('pending')) return res.json({ reply: `There are ${summary.pendingTasks} pending tasks.` });
      if (msg.includes('in progress')) return res.json({ reply: `There are ${summary.inProgressTasks} in-progress tasks.` });
    }

    // Build WHERE clause for custom filters
    const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    // If a list is requested, return top tasks
    if (listRequested) {
      const listQuery = `SELECT Id, Subject, Status, Priority, ActivityDate, Owner.Name FROM Task ${whereClause} ORDER BY ActivityDate ASC LIMIT ${listLimit}`;
      console.log('AI chat executing list query:', listQuery);
      const listRes = await conn.query(listQuery);
      const rows = (listRes.records || []).slice(0, listLimit).map(r => {
        return `${r.Subject || 'No subject'} — ${r.Status || 'Unknown'} — ${r.Priority || 'None'} — ${r.Owner?.Name || 'Unassigned'} — Due: ${r.ActivityDate || 'No date'}`;
      });
      if (rows.length === 0) return res.json({ reply: 'No tasks matched your query.' });
      return res.json({ reply: `Here are the top ${rows.length} tasks:

${rows.join('\n')}` });
    }

    // If we have a custom WHERE clause and it's a counting question, run a count query
    if ((simpleMetric || msg.includes('how many') || msg.includes('count')) && whereClause) {
      const countQuery = `SELECT COUNT(Id) total FROM Task ${whereClause}`;
      console.log('AI chat executing count query:', countQuery);
      const countRes = await conn.query(countQuery);
      const total = countRes.records[0]?.total || 0;
      return res.json({ reply: `There are ${total} tasks matching your criteria.` });
    }

    // If none of the above matched, pass status breakdown + recent tasks as context to the AI
    let contextText = 'Task counts by status:\n';
    statusBreakdown.records.forEach(r => { contextText += `${r.Status}: ${r.total}\n`; });

    // Also include an example list of 5 upcoming tasks to help the model reason
    const exampleTasksRes = await conn.query(`SELECT Subject, Status, ActivityDate FROM Task ORDER BY ActivityDate ASC LIMIT 5`);
    const exampleTasks = (exampleTasksRes.records || []).map(t => `${t.Subject} (${t.Status}) — Due: ${t.ActivityDate}`);

    const response = await generateAIResponse(`${contextText}\nExample tasks:\n${exampleTasks.join('\n')}\nUser: ${rawMsg}`);
    res.json({ reply: response });

  } catch (error) {
    console.error('Error in AI chat:', error);
    res.status(500).json({ error: 'Failed to process chat message' });
  }
});

// =========================
//  USER WORK STATUS REPORT
// =========================
app.get('/api/reports/user-work-status/:userId', async (req, res) => {
  const conn = ensureSF(req, res);
  if (!conn) return;

  try {
    const { userId } = req.params;
    
    // 1. Get user details
    const user = await conn.sobject('User')
      .findOne({ Id: userId })
      .select('Id, Name, Title, Department, ManagerId, Email, IsActive');

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // 2. Get manager details
    let manager = null;
    if (user.ManagerId) {
      manager = await conn.sobject('User')
        .findOne({ Id: user.ManagerId })
        .select('Id, Name, Title, Email');
    }

    // 3. Get assigned tasks
    const tasks = await conn.sobject('Task')
      .find({ OwnerId: userId })
      .sort({ CreatedDate: -1 })
      .select('Id, Subject, Description, Priority, Status, ActivityDate, CreatedDate, LastModifiedDate, IsClosed');

    // 4. Categorize tasks
    const completedTasks = tasks.filter(task => task.IsClosed);
    const pendingTasks = tasks.filter(task => !task.IsClosed && task.Status !== 'Completed');
    const overdueTasks = tasks.filter(task => {
      if (task.IsClosed) return false;
      if (!task.ActivityDate) return false;
      const dueDate = new Date(task.ActivityDate);
      return dueDate < new Date() && !task.IsClosed;
    });

    // 5. Get recent activities
    const recentActivities = await conn.sobject('Task')
      .find({ OwnerId: userId })
      .sort({ LastModifiedDate: -1 })
      .limit(10)
      .select('Id, Subject, Status, LastModifiedDate, LastModifiedById');

    // 6. Prepare response
    const reportData = {
      user: {
        id: user.Id,
        name: user.Name,
        role: user.Title || 'Not specified',
        department: user.Department || 'Not specified',
        email: user.Email,
        isActive: user.IsActive,
        manager: manager ? {
          id: manager.Id,
          name: manager.Name,
          role: manager.Title,
          email: manager.Email
        } : null
      },
      tasks: {
        total: tasks.length,
        completed: completedTasks.length,
        pending: pendingTasks.length,
        overdue: overdueTasks.length,
        details: tasks.map(task => ({
          id: task.Id,
          subject: task.Subject,
          description: task.Description || 'No description',
          priority: task.Priority || 'Medium',
          status: task.Status || 'Not Started',
          dueDate: task.ActivityDate,
          createdDate: task.CreatedDate,
          isOverdue: overdueTasks.some(t => t.Id === task.Id)
        }))
      },
      recentActivities: recentActivities.map(activity => ({
        id: activity.Id,
        subject: activity.Subject,
        status: activity.Status,
        lastModified: activity.LastModifiedDate,
        modifiedById: activity.LastModifiedById
      })),
      generatedAt: new Date().toISOString()
    };

    res.json(reportData);
  } catch (error) {
    console.error('Error generating user work status report:', error);
    res.status(500).json({
      error: 'Failed to generate report',
      details: error.message
    });
  }
});

// =========================
//  START SERVER
// =========================
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`CORS enabled for: ${ALLOWED_ORIGIN}`);
  console.log(`Login via Salesforce: http://localhost:${PORT}/auth/salesforce`);
});
