import React from "react";
import "./HomePage.css";

const HomePage = () => {
  return (
    <div className="home-container">

      {/* HERO SECTION */}
      <section className="hero">
        <h1>Project Help Agent</h1>
        <p>AI-powered task and workflow automation system</p>
      </section>

      {/* DESCRIPTION */}
      <section className="description">
        <p>
          This platform is designed to streamline task management, automate workflows,
          and provide AI-assisted insights to improve productivity for teams working 
          on Salesforce modules. The system ensures smooth coordination, efficient 
          task tracking, and enhanced decision-making for developers and managers.
        </p>
      </section>

      {/* FEATURES */}
      <section className="features">
        <h2>Key Features</h2>

        <div className="feature-card">
          <h3>AI Task Prioritization</h3>
          <p>Automatically suggests which tasks should be completed first based on priority and deadlines.</p>
        </div>

        <div className="feature-card">
          <h3>Workflow Automation</h3>
          <p>Streamlines processes by automating routine task updates and notifications.</p>
        </div>

        <div className="feature-card">
          <h3>Role-based User Management</h3>
          <p>Secure access for Admins, Managers, and Team Members with role-based permissions.</p>
        </div>
      </section>

        </div>
  );
};

export default HomePage;
