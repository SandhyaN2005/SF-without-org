const axios = require('axios');

async function checkSummary() {
  try {
    const response = await axios.get('http://localhost:3001/ai/summary', {
      withCredentials: true,
      headers: {
        'Cookie': 'connect.sid=s%3ATJv6bYU9bpZn1e1xjXTB6GKf7EPXO9ro.H8vUsH77QSdPtXXUTMIGPWMgx1eDPMM9wl3GDcemfO0'
      }
    });
    console.log('Summary Response:');
    console.log(JSON.stringify(response.data, null, 2));
  } catch (error) {
    console.error('Error:', error.message);
  }
}

checkSummary();
