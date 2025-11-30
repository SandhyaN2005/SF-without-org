import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import ProjectHelpAgent from "./components/ProjectHelpAgent";
import Dashboard from "./pages/Dashboard";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Report from "./pages/Report";
import Users from "./pages/Users";
import UserWorkStatusReport from "./pages/UserWorkStatusReport";
import ChatWidget from "./components/ChatWidget";
import "./App.css";

function App() {
  return (
    <Router>
      <div className="app">
        <Navbar />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/project-help" element={<ProjectHelpAgent />} />
            <Route path="/users" element={<Users />} />
            <Route path="/reports" element={<Report />} />
            <Route path="/reports/user-work-status" element={<UserWorkStatusReport />} />
            <Route path="/reports/user-work-status/:userId" element={<UserWorkStatusReport />} />
            <Route path="/login" element={<Login />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ChatWidget />
        </main>
      </div>
    </Router>
  );
}

export default App;
