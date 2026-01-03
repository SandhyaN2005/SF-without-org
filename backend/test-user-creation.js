const http = require('http');

const postData = JSON.stringify({
  name: "Test User",
  email: "testuser@example.com",
  username: "testuser@example.com"
});

const options = {
  hostname: 'localhost',
  port: 3001,
  path: '/api/users',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(postData)
  }
};

const req = http.request(options, (res) => {
  console.log(`\n📥 Status: ${res.statusCode}`);
  console.log(`Headers: ${JSON.stringify(res.headers)}`);

  res.setEncoding('utf8');
  let body = '';
  res.on('data', (chunk) => {
    body += chunk;
  });
  res.on('end', () => {
    try {
      const jsonBody = JSON.parse(body);
      console.log('\n📋 Response body:', JSON.stringify(jsonBody, null, 2));
    } catch (e) {
      console.log('\n📋 Response body:', body);
    }
  });
});

req.on('error', (e) => {
  console.error(`\n❌ Problem with request: ${e.message}`);
});

console.log('📤 Sending user creation request...');
console.log('Data:', postData);
req.write(postData);
req.end();
