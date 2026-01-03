import React, { useEffect, useState } from "react";

function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState("");
  const [isSalesforceAuthed, setIsSalesforceAuthed] = useState(true);
  const [newUser, setNewUser] = useState({
    name: "",
    email: "",
    username: ""
  });

  useEffect(() => {
    // Check if user is authenticated with Salesforce
    fetch("http://localhost:3001/api/users")
      .then((res) => {
        if (res.status === 401) {
          setIsSalesforceAuthed(false);
          setError("Not authenticated with Salesforce. Please log in first.");
          setLoading(false);
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (!data) return;
        if (Array.isArray(data)) {
          setUsers(data); // Handle direct array response
        } else if (data.success && data.users) {
          setUsers(data.users); // Handle success object response
        } else if (data.error) {
          throw new Error(data.error);
        } else {
          throw new Error("Invalid response format");
        }
        setLoading(false);
      })
      .catch((err) => {
        setError(`Failed to fetch users: ${err.message}`);
        setLoading(false);
      });
  }, []);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreateLoading(true);
    setCreateError("");

    // Validate inputs
    if (!newUser.name.trim()) {
      setCreateError("Name is required");
      setCreateLoading(false);
      return;
    }

    if (!newUser.email.trim()) {
      setCreateError("Email is required");
      setCreateLoading(false);
      return;
    }

    // Validate username format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newUser.username)) {
      setCreateError("Username must be in email format (e.g., user@example.com)");
      setCreateLoading(false);
      return;
    }

    try {
      console.log("📤 Sending user creation request:", newUser);
      
      const response = await fetch("http://localhost:3001/api/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(newUser),
      });

      console.log("📥 Response status:", response.status);
      
      const data = await response.json();
      console.log("📥 Response data:", data);
      
      if (response.ok && (data.success || data.user || data.id)) {
        console.log("✅ User created successfully!");
        
        // Refresh the users list
        const usersResponse = await fetch("http://localhost:3001/api/users");
        const usersData = await usersResponse.json();
        if (Array.isArray(usersData)) {
          setUsers(usersData);
        } else if (usersData.success && usersData.users) {
          setUsers(usersData.users);
        }
        
        // Reset form
        setNewUser({ name: "", email: "", username: "" });
        setShowCreateForm(false);
        setCreateError("");
        alert("✅ User created successfully!");
      } else {
        console.error("❌ API returned error:", data);
        console.error("Response status:", response.status);
        console.error("Full response:", response);
        const errorMsg = data.error || data.message || data.details || "Failed to create user";
        if (errorMsg.includes("Not authorized")) {
          setCreateError("Not authorized with Salesforce. Please log in via the Login page first.");
        } else {
          // Show full details if available
          setCreateError(`${errorMsg}${data.details ? ` - ${data.details}` : ''}`);
        }
      }
    } catch (err) {
      console.error("❌ Network error:", err);
      console.error("Error message:", err.message);
      const errorMsg = err.message || "Failed to create user";
      if (errorMsg.includes("401") || errorMsg.includes("unauthorized") || errorMsg.includes("Not authorized")) {
        setCreateError("Not authorized with Salesforce. Please log in via the Login page.");
      } else {
        setCreateError(`Error: ${errorMsg}. Make sure the backend is running on http://localhost:3001 and you are authenticated with Salesforce.`);
      }
    } finally {
      setCreateLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setNewUser(prev => ({
      ...prev,
      [name]: value
    }));
  };

  return (
    <div style={{ padding: "20px" }}>
      {!isSalesforceAuthed && (
        <div style={{
          backgroundColor: "#fff3cd",
          border: "1px solid #ffc107",
          color: "#856404",
          padding: "15px",
          borderRadius: "5px",
          marginBottom: "20px"
        }}>
          <strong>⚠️ Salesforce Authentication Required</strong>
          <p>You are not authenticated with Salesforce. Please <a href="/login" style={{ color: "#0056b3" }}>log in</a> to create users.</p>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <div>
          <h2>Users (Real-time)</h2>
          <p>These users are fetched directly from your Salesforce backend API.</p>
        </div>
        <button
          onClick={() => setShowCreateForm(!showCreateForm)}
          disabled={!isSalesforceAuthed}
          style={{
            padding: "10px 20px",
            backgroundColor: !isSalesforceAuthed ? "#6c757d" : "#007bff",
            color: "white",
            border: "none",
            borderRadius: "5px",
            cursor: !isSalesforceAuthed ? "not-allowed" : "pointer",
            fontSize: "14px"
          }}
        >
          {showCreateForm ? "Cancel" : "Add New User"}
        </button>
      </div>

      {showCreateForm && (
        <div style={{
          backgroundColor: "#f8f9fa",
          padding: "20px",
          borderRadius: "8px",
          marginBottom: "20px",
          border: "1px solid #dee2e6"
        }}>
          <h3>Create New User</h3>
          <form onSubmit={handleCreateUser}>
            <div style={{ marginBottom: "15px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "bold" }}>
                Name:
              </label>
              <input
                type="text"
                name="name"
                value={newUser.name}
                onChange={handleInputChange}
                required
                style={{
                  width: "100%",
                  padding: "8px",
                  border: "1px solid #ccc",
                  borderRadius: "4px",
                  fontSize: "14px"
                }}
                placeholder="Enter user's full name"
              />
            </div>

            <div style={{ marginBottom: "15px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "bold" }}>
                Email:
              </label>
              <input
                type="email"
                name="email"
                value={newUser.email}
                onChange={handleInputChange}
                required
                style={{
                  width: "100%",
                  padding: "8px",
                  border: "1px solid #ccc",
                  borderRadius: "4px",
                  fontSize: "14px"
                }}
                placeholder="Enter user's email address"
              />
            </div>

            <div style={{ marginBottom: "15px" }}>
              <label style={{ display: "block", marginBottom: "5px", fontWeight: "bold" }}>
                Username:
              </label>
              <input
                type="email"
                name="username"
                value={newUser.username}
                onChange={handleInputChange}
                required
                style={{
                  width: "100%",
                  padding: "8px",
                  border: "1px solid #ccc",
                  borderRadius: "4px",
                  fontSize: "14px"
                }}
                placeholder="Enter username (must be email format: user@example.com)"
              />
              <small style={{ display: "block", marginTop: "5px", color: "#666", fontSize: "12px" }}>
                Username must be in email format (e.g., user@example.com)
              </small>
            </div>

            {createError && (
              <div style={{ color: "red", marginBottom: "10px", fontSize: "14px" }}>
                {createError}
              </div>
            )}

            <div style={{ display: "flex", gap: "10px" }}>
              <button
                type="submit"
                disabled={createLoading}
                style={{
                  padding: "10px 20px",
                  backgroundColor: createLoading ? "#6c757d" : "#28a745",
                  color: "white",
                  border: "none",
                  borderRadius: "4px",
                  cursor: createLoading ? "not-allowed" : "pointer",
                  fontSize: "14px"
                }}
              >
                {createLoading ? "Creating..." : "Create User"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCreateForm(false);
                  setNewUser({ name: "", email: "", username: "" });
                  setCreateError("");
                }}
                style={{
                  padding: "10px 20px",
                  backgroundColor: "#6c757d",
                  color: "white",
                  border: "none",
                  borderRadius: "4px",
                  cursor: "pointer",
                  fontSize: "14px"
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {loading && <p>Loading users...</p>}
      {error && <p style={{ color: "red" }}>{error}</p>}

      {!loading && !error && (
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            marginTop: "20px",
            background: "#fff",
            borderRadius: "10px",
          }}
        >
          <thead>
            <tr style={{ background: "#f3f3f3" }}>
              <th style={{ padding: "10px" }}>Name</th>
              <th style={{ padding: "10px" }}>Email</th>
              <th style={{ padding: "10px" }}>Username</th>
              <th style={{ padding: "10px" }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.Id}>
                <td style={{ padding: "10px" }}>{u.Name}</td>
                <td style={{ padding: "10px" }}>{u.Email}</td>
                <td style={{ padding: "10px" }}>{u.Username}</td>
                <td style={{ padding: "10px", color: u.IsActive ? "green" : "red" }}>
                  {u.IsActive ? "Active" : "Inactive"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default Users;
