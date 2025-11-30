#!/bin/bash

echo "🚀 Project Help Agent Setup Script"
echo "=================================="

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 16+ first."
    exit 1
fi

echo "✅ Node.js is installed: $(node --version)"

# Setup Backend
echo -e "\n📦 Setting up Backend..."
cd backend
if [ -f "package.json" ]; then
    echo "Installing backend dependencies..."
    npm install
    echo "✅ Backend dependencies installed"
else
    echo "❌ Backend package.json not found"
    exit 1
fi

# Setup Frontend
echo -e "\n📦 Setting up Frontend..."
cd ../frontend
if [ -f "package.json" ]; then
    echo "Installing frontend dependencies..."
    npm install
    echo "✅ Frontend dependencies installed"
else
    echo "❌ Frontend package.json not found"
    exit 1
fi

echo -e "\n🔧 Configuration Steps:"
echo "1. Configure your Salesforce credentials in backend/.env"
echo "2. Copy backend/.env.example to backend/.env"
echo "3. Update the following variables in backend/.env:"
echo "   - SF_USERNAME"
echo "   - SF_PASSWORD"
echo "   - SF_SECURITY_TOKEN"
echo "   - SF_LOGIN_URL (if using custom domain)"

echo -e "\n🚀 To start the application:"
echo "1. Backend: cd backend && npm start"
echo "2. Frontend: cd frontend && npm start"
echo "3. Open http://localhost:3000 in your browser"

echo -e "\n🧪 To run tests:"
echo "Backend: cd backend && node test.js"

echo -e "\n📚 For more information, see README.md"

echo -e "\n✅ Setup completed successfully!"