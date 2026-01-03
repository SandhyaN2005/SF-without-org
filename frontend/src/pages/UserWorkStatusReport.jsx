import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { fetchUserWorkStatus, fetchTaskWorkStatusByName, fetchUserWorkStatusByName, fetchUserSuggestions } from '../api/salesforceApi';
import { saveAs } from 'file-saver';
import { Document, Packer, Paragraph, TextRun, AlignmentType, HeadingLevel } from 'docx';
import { jsPDF } from 'jspdf';
import './UserWorkStatusReport.css';

const UserWorkStatusReport = () => {
  const { userId } = useParams();
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();
  const [reportType, setReportType] = useState('user');
  const [userIdInput, setUserIdInput] = useState(userId || '');
  const [taskNameInput, setTaskNameInput] = useState('');
  const [userSuggestions, setUserSuggestions] = useState([]);

  const styles = {
    exportButtons: {
      display: 'flex',
      justifyContent: 'center',
      gap: '1rem',
      margin: '1.5rem 0',
      padding: '1rem',
      backgroundColor: '#f8f9fa',
      borderRadius: '8px',
      boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
    },
    button: {
      padding: '0.75rem 1.5rem',
      borderRadius: '4px',
      border: 'none',
      color: 'white',
      fontWeight: '600',
      cursor: 'pointer',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.5rem',
      transition: 'all 0.2s ease',
      boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
    },
    buttonHover: {
      transform: 'translateY(-2px)',
      boxShadow: '0 4px 8px rgba(0,0,0,0.15)'
    },
    buttonActive: {
      transform: 'translateY(0)',
      boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
    },
    pdfButton: {
      backgroundColor: '#e74c3c'
    },
    wordButton: {
      backgroundColor: '#2c3e50'
    }
  };

  // Debounced user suggestions when typing a user name
  useEffect(() => {
    if (reportType !== 'user') {
      setUserSuggestions([]);
      return;
    }
    const q = (userIdInput || '').trim();
    if (q.length < 2) {
      setUserSuggestions([]);
      return;
    }
    const t = setTimeout(async () => {
      const list = await fetchUserSuggestions(q);
      setUserSuggestions(list);
    }, 300);
    return () => clearTimeout(t);
  }, [userIdInput, reportType]);

  const selectUserSuggestion = async (u) => {
    setUserIdInput(u.name);
    setUserSuggestions([]);
    try {
      setLoading(true);
      setError(null);
      const data = await fetchUserWorkStatusByName(u.name);
      setReportData(data);
      setError(null);
    } catch (e) {
      console.error('Error fetching user report by name (suggestion):', e);
      setError(e?.response?.data?.error || e?.message || 'Failed to fetch user report');
      setReportData(null);
    } finally {
      setLoading(false);
    }
  };

  const handleViewReport = async () => {
    const type = reportType;
    if (type === 'user') {
      const name = (userIdInput || '').trim();
      if (!name) return;
      try {
        setLoading(true);
        setError(null);
        const data = await fetchUserWorkStatusByName(name);
        setReportData(data);
        setError(null);

      } catch (e) {
        console.error('Error fetching user report by name:', e);
        setError(e?.response?.data?.error || e?.message || 'Failed to fetch user report');
        setReportData(null);
      } finally {
        setLoading(false);
      }
      return;
    }
    const name = (taskNameInput || '').trim();
    if (!name) return;
    try {
      setLoading(true);
      setError(null);
      const data = await fetchTaskWorkStatusByName(name);
      setReportData(data);
      setError(null);

    } catch (e) {
      console.error('Error fetching task report by name:', e);
      setError(e?.response?.data?.error || e?.message || 'Failed to fetch task report');
      setReportData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const load = async () => {
      try {
        if (!userId) {
          // No userId provided via route; skip fetch so UI (buttons) still render
          setLoading(false);
          return;
        }
        const data = await fetchUserWorkStatus(userId);
        setReportData(data);
        setError(null);

      } catch (e) {
        console.error('Error loading report data:', e);
        setError(e?.message || 'Failed to load report');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [userId]);

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    try {
      return format(parseISO(dateString), 'MMM dd, yyyy');
    } catch {
      return dateString;
    }
  };

  const generatePdf = () => {
    if (!reportData?.user) return;
    const doc = new jsPDF();
    let y = 20;
    doc.setFontSize(16);
    doc.text('USER WORK STATUS REPORT', 105, y, { align: 'center' }); y += 12;
    doc.setFontSize(12);
    doc.text(`Generated on: ${format(new Date(), 'MMMM dd, yyyy')}`, 14, y); y += 8;
    doc.text(`For: ${reportData.user.name || 'N/A'}`, 14, y); y += 12;

    // User Information
    doc.setFontSize(14); doc.text('1. User Information', 14, y); y += 10;
    doc.setFontSize(11);
    doc.text(`Name: ${reportData.user.name || 'N/A'}`, 18, y); y += 7;
    doc.text(`Email: ${reportData.user.email || 'N/A'}`, 18, y); y += 7;
    doc.text(`Role: ${reportData.user.role || 'N/A'}`, 18, y); y += 7;
    doc.text(`Department: ${reportData.user.department || 'N/A'}`, 18, y); y += 10;

    // Work Overview
    doc.setFontSize(14); doc.text('2. Work Overview', 14, y); y += 10;
    doc.setFontSize(11);
    doc.text(`Total Tasks: ${reportData.tasks?.total ?? 0}`, 18, y); y += 7;
    doc.text(`Completed: ${reportData.tasks?.completed ?? 0}`, 18, y); y += 7;
    doc.text(`Pending: ${reportData.tasks?.pending ?? 0}`, 18, y); y += 7;
    doc.text(`Overdue: ${reportData.tasks?.overdue ?? 0}`, 18, y); y += 10;

    // Assigned Tasks
    doc.setFontSize(14); doc.text('3. Assigned Tasks', 14, y); y += 10;
    if (Array.isArray(reportData.tasks?.details) && reportData.tasks.details.length > 0) {
      const tasks = reportData.tasks.details.slice(0, 10);
      const headers = ['Task', 'Priority', 'Status', 'Due Date'];
      const colWidths = [80, 30, 35, 30];
      let rowY = y;
      headers.forEach((hdr, i) => {
        doc.setFont(undefined, 'bold');
        doc.text(hdr, 14 + colWidths.slice(0, i).reduce((a, b) => a + b + 2, 0), rowY);
      });
      rowY += 7;
      doc.setFont(undefined, 'normal');
      tasks.forEach(t => {
        if (rowY > 270) { doc.addPage(); rowY = 20; }
        const due = t.dueDate ? format(new Date(t.dueDate), 'MMM dd, yyyy') : '—';
        const cols = [t.subject, t.priority || 'Medium', t.status || 'Not Started', due];
        cols.forEach((val, i) => {
          doc.text(val, 14 + colWidths.slice(0, i).reduce((a, b) => a + b + 2, 0), rowY);
        });
        rowY += 6;
      });
    } else {
      doc.setFontSize(11); doc.text('No tasks found.', 18, y);
    }

    doc.save(`UserWorkStatusReport_${(reportData.user.name || 'User').replace(/\s+/g, '_')}.pdf`);
  };

  const generateDocx = async () => {
    if (!reportData?.user) return;
    const doc = new Document({
      sections: [
        {
          properties: {},
          children: [
            new Paragraph({
              text: 'USER WORK STATUS REPORT',
              heading: HeadingLevel.HEADING_1,
              alignment: AlignmentType.CENTER,
            }),
            new Paragraph({ text: `Generated on: ${format(new Date(), 'MMMM dd, yyyy')}` }),
            new Paragraph({ text: `For: ${reportData.user.name || 'N/A'}` }),
            new Paragraph({ text: '' }), // spacing
            
            // User Information
            new Paragraph({
              text: '1. User Information',
              heading: HeadingLevel.HEADING_2,
            }),
            new Paragraph({ text: `Name: ${reportData.user.name || 'N/A'}` }),
            new Paragraph({ text: `Email: ${reportData.user.email || 'N/A'}` }),
            new Paragraph({ text: `Role: ${reportData.user.role || 'N/A'}` }),
            new Paragraph({ text: `Department: ${reportData.user.department || 'N/A'}` }),
            new Paragraph({ text: '' }), // spacing
            
            // Work Overview
            new Paragraph({
              text: '2. Work Overview',
              heading: HeadingLevel.HEADING_2,
            }),
            new Paragraph({ text: `Total Tasks: ${reportData.tasks?.total ?? 0}` }),
            new Paragraph({ text: `Completed: ${reportData.tasks?.completed ?? 0}` }),
            new Paragraph({ text: `Pending: ${reportData.tasks?.pending ?? 0}` }),
            new Paragraph({ text: `Overdue: ${reportData.tasks?.overdue ?? 0}` }),
            new Paragraph({ text: '' }), // spacing
            
            // Assigned Tasks
            new Paragraph({
              text: '3. Assigned Tasks',
              heading: HeadingLevel.HEADING_2,
            }),
          ],
        },
      ],
    });

    // Add tasks table if there are tasks
    if (Array.isArray(reportData.tasks?.details) && reportData.tasks.details.length > 0) {
      const tasks = reportData.tasks.details.slice(0, 10);
      
      // Create table rows
      const tableRows = [
        // Header row
        new Paragraph({
          children: [
            new TextRun({ text: 'Task', bold: true }),
            new TextRun({ text: '\t\t' }),
            new TextRun({ text: 'Priority', bold: true }),
            new TextRun({ text: '\t\t' }),
            new TextRun({ text: 'Status', bold: true }),
            new TextRun({ text: '\t\t' }),
            new TextRun({ text: 'Due Date', bold: true }),
          ],
        }),
        // Task rows
        ...tasks.map(t => 
          new Paragraph({
            children: [
              new TextRun({ text: t.subject || 'N/A' }),
              new TextRun({ text: '\t\t' }),
              new TextRun({ text: t.priority || 'Medium' }),
              new TextRun({ text: '\t\t' }),
              new TextRun({ text: t.status || 'Not Started' }),
              new TextRun({ text: '\t\t' }),
              new TextRun({ text: t.dueDate ? format(new Date(t.dueDate), 'MMM dd, yyyy') : '—' }),
            ],
          })
        ),
      ];

      // Add the table rows to the document
      if (doc.sections && doc.sections[0] && doc.sections[0].children) {
        doc.sections[0].children.push(...tableRows);
      }
    } else {
      // No tasks message
      if (doc.sections && doc.sections[0] && doc.sections[0].children) {
        doc.sections[0].children.push(
          new Paragraph({ text: 'No tasks found.' })
        );
      }
    }

    const blob = await Packer.toBlob(doc);
    saveAs(blob, `UserWorkStatusReport_${(reportData.user.name || 'User').replace(/\s+/g, '_')}.docx`);
  };

  return (
    <div className="user-work-status-report">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', marginBottom: '1rem' }}>
        <label htmlFor="reportType" style={{ fontWeight: 600 }}>Report for:</label>
        <select id="reportType" value={reportType} onChange={(e) => setReportType(e.target.value)} style={{ padding: '0.5rem', borderRadius: 4, border: '1px solid #ccc' }}>
          <option value="user">User</option>
          <option value="task">Task</option>
        </select>
        {reportType === 'user' ? (
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              value={userIdInput}
              onChange={(e) => setUserIdInput(e.target.value)}
              placeholder="Enter User Name"
              style={{ padding: '0.5rem', borderRadius: 4, border: '1px solid #ccc', minWidth: 220 }}
              autoComplete="off"
            />
            {userSuggestions && userSuggestions.length > 0 && (
              <div style={{ position: 'absolute', top: '38px', left: 0, right: 0, background: '#fff', border: '1px solid #ddd', borderRadius: 4, zIndex: 10, maxHeight: 220, overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
                {userSuggestions.map(u => (
                  <div
                    key={u.id}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectUserSuggestion(u)}
                    style={{ padding: '8px 10px', cursor: 'pointer', display: 'flex', flexDirection: 'column' }}
                  >
                    <span style={{ fontWeight: 600 }}>{u.name}</span>
                    <span style={{ fontSize: 12, color: '#666' }}>{u.email || '—'}{u.title ? ` • ${u.title}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <input
            type="text"
            value={taskNameInput}
            onChange={(e) => setTaskNameInput(e.target.value)}
            placeholder="Enter Task Name"
            style={{ padding: '0.5rem', borderRadius: 4, border: '1px solid #ccc', minWidth: 220 }}
          />
        )}
        <button
          onClick={handleViewReport}
          style={{ padding: '0.6rem 1rem', borderRadius: 4, border: 'none', background: '#4a6da7', color: '#fff', fontWeight: 600, cursor: 'pointer' }}
          disabled={reportType === 'user' ? !(userIdInput && userIdInput.trim()) : !(taskNameInput && taskNameInput.trim())}
        >
          View
        </button>
      </div>
      <div style={styles.exportButtons}>
        <button 
          onClick={generatePdf} 
          style={{ 
            ...styles.button, 
            ...styles.pdfButton,
            '&:hover': styles.buttonHover,
            '&:active': styles.buttonActive
          }}
          title="Export as PDF"
        >
          <span>Export as PDF</span>
        </button>
        <button 
          onClick={generateDocx} 
          style={{ 
            ...styles.button, 
            ...styles.wordButton,
            '&:hover': styles.buttonHover,
            '&:active': styles.buttonActive
          }}
          title="Export as Word"
        >
          <span>Export as Word</span>
        </button>
      </div>

      <div className="report-header">
        <h1>USER WORK STATUS REPORT</h1>
      </div>

      {loading && <div className="loading">Loading report...</div>}
      {error && !loading && !reportData && <div className="error">Error: {error}</div>}

      {!loading && !error && !reportData && (
        <div className="no-data">No report data available</div>
      )}

      {!loading && reportData && (
        <div className="report-content">
          <section className="report-section">
            <h2>1. User Information</h2>
            <div className="user-info">
              <p><strong>Name:</strong> {reportData.user?.name || 'N/A'}</p>
              <p><strong>Email:</strong> {reportData.user?.email || 'N/A'}</p>
              <p><strong>Role:</strong> {reportData.user?.role || 'N/A'}</p>
              <p><strong>Department:</strong> {reportData.user?.department || 'N/A'}</p>
            </div>
          </section>

          <section className="report-section">
            <h2>2. Work Overview</h2>
            <div className="metrics-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(120px, 1fr))', gap: '12px' }}>
              <div className="metric-card"><h3>Total Tasks</h3><div className="metric-value">{reportData.tasks?.total ?? 0}</div></div>
              <div className="metric-card"><h3>Completed</h3><div className="metric-value">{reportData.tasks?.completed ?? 0}</div></div>
              <div className="metric-card"><h3>Pending</h3><div className="metric-value">{reportData.tasks?.pending ?? 0}</div></div>
              <div className="metric-card"><h3>Overdue</h3><div className="metric-value">{reportData.tasks?.overdue ?? 0}</div></div>
            </div>
          </section>

          <section className="report-section">
            <h2>3. Assigned Tasks</h2>
            {Array.isArray(reportData.tasks?.details) && reportData.tasks.details.length > 0 ? (
              <table className="task-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Due Date</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.tasks.details.slice(0, 10).map(t => (
                    <tr key={t.id}>
                      <td>{t.subject}</td>
                      <td>{t.priority || 'Medium'}</td>
                      <td>{t.status || 'Not Started'}</td>
                      <td>{t.dueDate ? format(new Date(t.dueDate), 'MMM dd, yyyy') : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>No tasks found.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default UserWorkStatusReport;
