const express = require('express');
const jsforce = require('jsforce');
require('dotenv').config();

const app = express();

// Salesforce OAuth2 configuration
const oauth2 = new jsforce.OAuth2({
  loginUrl: process.env.SF_LOGIN_URL || 'https://login.salesforce.com',
  clientId: process.env.SF_CLIENT_ID,
  clientSecret: process.env.SF_CLIENT_SECRET,
  redirectUri: process.env.SF_CALLBACK_URL
});

// Step 1: Redirect user to Salesforce login
app.get('/auth/salesforce', (req, res) => {
  const url = oauth2.getAuthorizationUrl({ scope: 'full' });
  res.redirect(url);
});

// Step 2: Callback URL Salesforce redirects to
app.get('/callback', (req, res) => {
  const conn = new jsforce.Connection({ oauth2 });
  const code = req.query.code;

  conn.authorize(code, (err, userInfo) => {
    if (err) {
      return res.status(500).send('OAuth Error: ' + err);
    }

    // Save accessToken & instanceUrl (use a DB in real app)
    console.log('Access Token: ', conn.accessToken);
    console.log('Instance URL: ', conn.instanceUrl);

    res.send('Salesforce Connected! You can now make API calls.');
  });
});

app.listen(3001, () => {
  console.log('Server running on http://localhost:3001');
  console.log('Start login at: http://localhost:3001/auth/salesforce');
});
