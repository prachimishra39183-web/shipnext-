
import { useEffect, useState, useCallback } from 'react';
import API_URL from '../config/api';
import {
  Users,
  UserRound,
  ShieldCheck,
  CalendarCheck,
  ClipboardList,
  Activity,
  ChartNoAxesCombined,
  Search,
  Plus,
  RefreshCw,
  Save,
  X,
  ArrowLeft,
  Download
} from 'lucide-react';
import './AdminStaffManagement.css';

const permissionOptions = [
  ['DASHBOARD', 'Dashboard'],
  ['CUSTOMERS', 'Customers'],
  ['SHIPMENTS', 'Shipments'],
  ['BOOKINGS', 'Bookings'],
  ['WALLET', 'Wallet'],
  ['ENQUIRIES', 'Enquiries'],
  ['SUPPORT', 'Support'],
  ['NDR', 'NDR Management'],
  ['REPORTS', 'Reports & Analytics'],
  ['RATE_MASTER', 'Rate Master'],
  ['STAFF_MANAGEMENT', 'Staff Management']
];

const departments = [
  'Administration',
  'Operations',
  'Shipments',
  'Customer Support',
  'Finance & Wallet',
  'NDR Management',
  'KYC & Verification',
  'Reports & Analytics'
];

const designations = [
  'Administrator',
  'Operations Manager',
  'Shipment Executive',
  'Customer Support Executive',
  'Finance Executive',
  'NDR Executive',
  'KYC Executive',
  'Reports Executive'
];

const today = () => {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
};

const emptyProfile = {
  name: '',
  email: '',
  phone: '',
  employeeCode: '',
  designation: '',
  department: '',
  employmentType: 'FULL_TIME',
  joiningDate: '',
  permissions: [],
  notes: ''
};

function AdminStaffManagement() {
  const token = sessionStorage.getItem('shipnextToken');

  let loggedInUser = {};
  try {
    loggedInUser = JSON.parse(
      sessionStorage.getItem('shipnextUser') || '{}'
    );
  } catch {
    loggedInUser = {};
  }

  const currentUserId = loggedInUser.id;

  const [activeSection, setActiveSection] = useState('directory');
  const [reportSection, setReportSection] = useState('overview');

  const [staff, setStaff] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [profile, setProfile] = useState(emptyProfile);

  const [attendance, setAttendance] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activities, setActivities] = useState([]);
  const [reportData, setReportData] = useState(null);

  const [search, setSearch] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [attendanceForm, setAttendanceForm] = useState({
    date: today(),
    checkIn: '',
    checkOut: '',
    status: 'PRESENT',
    notes: ''
  });

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assignedToId: '',
    priority: 'MEDIUM',
    dueDate: ''
  });

  const [activityForm, setActivityForm] = useState({
    action: '',
    module: 'ADMIN',
    description: ''
  });

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const api = useCallback(async (path, options = {}) => {
    const response = await fetch(`${API_URL}/api/admin/staff${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers
      }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || 'Request failed.');
    }

    return data;
  }, [token]);

  const loadStaff = useCallback(async () => {
    const data = await api('');
    setStaff(data.staff || []);
  }, [api]);

  const loadAttendance = useCallback(async () => {
    const params = new URLSearchParams();

    if (selectedStaffId) params.set('staffId', selectedStaffId);
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);

    const data = await api(`/attendance?${params.toString()}`);
    setAttendance(data.attendance || []);
  }, [api, selectedStaffId, fromDate, toDate]);

  const loadTasks = useCallback(async () => {
    const params = new URLSearchParams();
    if (selectedStaffId) params.set('staffId', selectedStaffId);

    const data = await api(`/tasks?${params.toString()}`);
    setTasks(data.tasks || []);
  }, [api, selectedStaffId]);

  const loadActivities = useCallback(async () => {
    const params = new URLSearchParams();
    if (selectedStaffId) params.set('staffId', selectedStaffId);
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', `${toDate}T23:59:59.999`);

    const data = await api(`/activities?${params.toString()}`);
    setActivities(data.activities || []);
  }, [api, selectedStaffId, fromDate, toDate]);

  const loadReports = useCallback(async () => {
    const params = new URLSearchParams();
    if (selectedStaffId) params.set('staffId', selectedStaffId);
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', `${toDate}T23:59:59.999`);

    const data = await api(`/reports?${params.toString()}`);
    setReportData(data);
  }, [api, selectedStaffId, fromDate, toDate]);

  const refreshCurrentSection = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      if (activeSection === 'directory' || activeSection === 'profile') {
        await loadStaff();
      } else if (activeSection === 'attendance') {
        await Promise.all([loadStaff(), loadAttendance()]);
      } else if (activeSection === 'tasks') {
        await Promise.all([loadStaff(), loadTasks()]);
      } else if (activeSection === 'activities') {
        await Promise.all([loadStaff(), loadActivities()]);
      } else if (activeSection === 'reports') {
        await Promise.all([loadStaff(), loadReports()]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [
    activeSection,
    loadStaff,
    loadAttendance,
    loadTasks,
    loadActivities,
    loadReports
  ]);

  useEffect(() => {
    refreshCurrentSection();
  }, [refreshCurrentSection]);

  const openProfile = (member) => {
    const saved = member.staffProfile || {};

    setSelectedUser(member);
    setSelectedStaffId(saved.id || '');
    setProfile({
      name: member.name || '',
      email: member.email || '',
      phone: member.phone || '',
      employeeCode: saved.employeeCode || '',
      designation: saved.designation || '',
      department: saved.department || '',
      employmentType: saved.employmentType || 'FULL_TIME',
      joiningDate: saved.joiningDate
        ? saved.joiningDate.slice(0, 10)
        : '',
      permissions: saved.permissions || [],
      notes: saved.notes || ''
    });

    setActiveSection('profile');
    setError('');
    setSuccess('');
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    if (!selectedUser) return;

    try {
      setSaving(true);
      setError('');
      setSuccess('');

      const payload = { ...profile };

      // Do not submit permissions when editing your own account.
      if (selectedUser.id === currentUserId) {
        delete payload.permissions;
      }

      const data = await api(`/${selectedUser.id}/profile`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });

      setSuccess(data.message || 'Staff profile saved.');
      await loadStaff();

      const refreshed = await api('');
      const updated = (refreshed.staff || []).find(
        item => item.id === selectedUser.id
      );

      if (updated) {
        setSelectedUser(updated);
        setSelectedStaffId(updated.staffProfile?.id || '');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const togglePermission = (permission) => {
    setProfile(prev => ({
      ...prev,
      permissions: prev.permissions.includes(permission)
        ? prev.permissions.filter(item => item !== permission)
        : [...prev.permissions, permission]
    }));
  };

  const saveAttendance = async (event) => {
    event.preventDefault();

    if (!selectedStaffId) {
      setError('Select a staff member with a saved profile first.');
      return;
    }

    try {
      setSaving(true);
      setError('');

      const payload = {
        staffId: selectedStaffId,
        ...attendanceForm,
        checkIn: attendanceForm.checkIn
          ? new Date(`${attendanceForm.date}T${attendanceForm.checkIn}`).toISOString()
          : null,
        checkOut: attendanceForm.checkOut
          ? new Date(`${attendanceForm.date}T${attendanceForm.checkOut}`).toISOString()
          : null
      };

      const data = await api('/attendance', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      setSuccess(data.message || 'Attendance saved.');
      await loadAttendance();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const createTask = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError('');

      const data = await api('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          ...taskForm,
          dueDate: taskForm.dueDate
            ? new Date(`${taskForm.dueDate}T23:59:59`).toISOString()
            : null
        })
      });

      setSuccess(data.message || 'Task assigned.');
      setTaskForm({
        title: '',
        description: '',
        assignedToId: '',
        priority: 'MEDIUM',
        dueDate: ''
      });

      await loadTasks();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const updateTask = async (taskId, status) => {
    try {
      setError('');

      await api(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });

      setSuccess('Task status updated.');
      await loadTasks();
    } catch (err) {
      setError(err.message);
    }
  };

  const logActivity = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError('');

      await api('/activities', {
        method: 'POST',
        body: JSON.stringify(activityForm)
      });

      setActivityForm({
        action: '',
        module: 'ADMIN',
        description: ''
      });

      setSuccess('Activity recorded.');
      await loadActivities();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const filteredStaff = staff.filter(member => {
    const text = `${member.name} ${member.email} ${
      member.staffProfile?.designation || ''
    } ${member.staffProfile?.department || ''}`.toLowerCase();

    return text.includes(search.toLowerCase());
  });

  const staffProfiles = staff.filter(member => member.staffProfile);

  const downloadCSV = () => {
    if (!reportData) return;

    const rows = [
      ['Staff Name', 'Email', 'Department', 'Designation',
        'Total Tasks', 'Completed Tasks', 'Pending Tasks',
        'Present Days', 'Absent Days', 'Activity Count'],
      ...(reportData.staff || []).map(item => [
        item.name,
        item.email,
        item.department || '',
        item.designation || '',
        item.totalTasks,
        item.completedTasks,
        item.pendingTasks,
        item.presentDays,
        item.absentDays,
        item.activityCount
      ])
    ];

    const csv = rows.map(row =>
      row.map(value =>
        `"${String(value ?? '').replace(/"/g, '""')}"`
      ).join(',')
    ).join('\n');

    const blob = new Blob([csv], {
      type: 'text/csv;charset=utf-8;'
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'shipnext-staff-report.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const stat = reportData?.summary || {};
  const reportStaff = reportData?.staff || [];

  const sections = [
    { id: 'directory', label: 'Staff Directory', icon: Users },
    { id: 'profile', label: 'Staff Profile', icon: UserRound },
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'tasks', label: 'Task Management', icon: ClipboardList },
    { id: 'activities', label: 'Activity Logs', icon: Activity },
    { id: 'reports', label: 'Staff Reports', icon: ChartNoAxesCombined }
  ];

  return (
      <div className="admin-staff-management-page">

      <header className="staff-page-header">

  <button
    className="staff-back-btn"
    onClick={() => window.location.href = "/admin"}
  >
    <ArrowLeft size={18} />
    Back to Dashboard
  </button>

  <div className="staff-header-title">
   
    <h1>Staff Management</h1>
    <p>Manage staff profiles, responsibilities, attendance and performance.</p>
  </div>

  <div className="staff-header-count">
    <Users size={22} />
    <strong>{staff.length}</strong>
    <span>Admin Accounts</span>
  </div>

</header>
      <nav className="staff-main-nav">
        {sections.map(section => {
          const Icon = section.icon;

          return (
            <button
              key={section.id}
              className={activeSection === section.id ? 'active' : ''}
              onClick={() => {
                setActiveSection(section.id);
                setError('');
                setSuccess('');
              }}
            >
              <Icon size={17} />
              {section.label}
            </button>
          );
        })}
      </nav>

      {error && <div className="staff-alert error">{error}</div>}
      {success && <div className="staff-alert success">{success}</div>}

      <div className="staff-toolbar">
        <div className="staff-search">
          <Search size={17} />
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search staff by name, email or role..."
          />
        </div>

        <button
          className="staff-refresh-btn"
          onClick={refreshCurrentSection}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {loading && (
        <div className="staff-loading">Loading staff information...</div>
      )}

      {/* STAFF DIRECTORY */}
      {activeSection === 'directory' && !loading && (
        <section className="staff-panel">
          <div className="staff-panel-heading">
            <div>
              <h2>Staff Directory</h2>
              <p>All existing ADMIN accounts in your ShipNext system.</p>
            </div>
            <span>{filteredStaff.length} members</span>
          </div>

          <div className="staff-directory-grid">
            {filteredStaff.map(member => (
              <article className="staff-member-card" key={member.id}>
                <div className="staff-member-top">
                  <div className="staff-avatar">
                    {member.name?.charAt(0)?.toUpperCase() || 'A'}
                  </div>
                  <span className={
                    member.isActive ? 'staff-status active' : 'staff-status inactive'
                  }>
                    {member.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <h3>{member.name}</h3>
                <p className="staff-member-email">{member.email}</p>

                <div className="staff-member-details">
                  <span>{member.staffProfile?.designation || 'Designation not assigned'}</span>
                  <span>{member.staffProfile?.department || 'Department not assigned'}</span>
                  <span>
                    Employee ID: {member.staffProfile?.employeeCode || 'Not assigned'}
                  </span>
                </div>

                <button
                  className="staff-primary-btn"
                  onClick={() => openProfile(member)}
                >
                  <UserRound size={15} />
                  View / Edit Profile
                </button>
              </article>
            ))}
          </div>

          {!filteredStaff.length && (
            <div className="staff-empty">
              No matching admin accounts found.
            </div>
          )}
        </section>
      )}

      {/* STAFF PROFILE AND PERMISSIONS */}
      {activeSection === 'profile' && (
        <section className="staff-panel">
          <div className="staff-panel-heading">
            <div>
              <h2>Staff Profile & Responsibilities</h2>
              <p>Select an admin account and maintain their employment details.</p>
            </div>
          </div>

          <div className="staff-form-group">
            <label>Select Staff Member</label>
            <select
              value={selectedUser?.id || ''}
              onChange={event => {
                const member = staff.find(item => item.id === event.target.value);
                if (member) openProfile(member);
                else {
                  setSelectedUser(null);
                  setProfile(emptyProfile);
                }
              }}
            >
              <option value="">Choose an admin account</option>
              {staff.map(member => (
                <option key={member.id} value={member.id}>
                  {member.name} — {member.email}
                </option>
              ))}
            </select>
          </div>

          {selectedUser && (
            <form onSubmit={saveProfile}>
              <div className="staff-form-grid">
                <div className="staff-form-group">
                  <label>Full Name</label>
                  <input
                    required
                    value={profile.name}
                    onChange={e => setProfile({ ...profile, name: e.target.value })}
                  />
                </div>

                <div className="staff-form-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    required
                    value={profile.email}
                    onChange={e => setProfile({ ...profile, email: e.target.value })}
                  />
                </div>

                <div className="staff-form-group">
                  <label>Phone Number</label>
                  <input
                    value={profile.phone}
                    onChange={e => setProfile({ ...profile, phone: e.target.value })}
                  />
                </div>

                <div className="staff-form-group">
                  <label>Employee ID</label>
                  <input
                    value={profile.employeeCode}
                    onChange={e => setProfile({ ...profile, employeeCode: e.target.value })}
                    placeholder="e.g. SN-EMP-001"
                  />
                </div>

                <div className="staff-form-group">
                  <label>Designation</label>
                  <select
                    required
                    value={profile.designation}
                    onChange={e => setProfile({ ...profile, designation: e.target.value })}
                  >
                    <option value="">Select designation</option>
                    {designations.map(item => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </div>

                <div className="staff-form-group">
                  <label>Department</label>
                  <select
                    value={profile.department}
                    onChange={e => setProfile({ ...profile, department: e.target.value })}
                  >
                    <option value="">Select department</option>
                    {departments.map(item => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </div>

                <div className="staff-form-group">
                  <label>Employment Type</label>
                  <select
                    value={profile.employmentType}
                    onChange={e => setProfile({ ...profile, employmentType: e.target.value })}
                  >
                    <option value="FULL_TIME">Full Time</option>
                    <option value="PART_TIME">Part Time</option>
                    <option value="CONTRACT">Contract</option>
                    <option value="INTERN">Intern</option>
                  </select>
                </div>

                <div className="staff-form-group">
                  <label>Joining Date</label>
                  <input
                    type="date"
                    value={profile.joiningDate}
                    onChange={e => setProfile({ ...profile, joiningDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="staff-form-group">
                <label>Notes / Responsibilities</label>
                <textarea
                  rows="3"
                  value={profile.notes}
                  onChange={e => setProfile({ ...profile, notes: e.target.value })}
                  placeholder="Add staff responsibilities or internal notes..."
                />
              </div>

              <div className="staff-permission-section">
                <div>
                  <h3><ShieldCheck size={18} /> Module Permissions</h3>
                  <p>Choose which admin sections this person is permitted to access.</p>
                </div>

                {selectedUser.id === currentUserId ? (
                  <div className="staff-info-note">
                    You cannot change your own permissions. Another admin must update them.
                  </div>
                ) : (
                  <div className="staff-permission-grid">
                    {permissionOptions.map(([value, label]) => (
                      <label key={value} className="staff-permission-item">
                        <input
                          type="checkbox"
                          checked={profile.permissions.includes(value)}
                          onChange={() => togglePermission(value)}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="staff-form-actions">
                <button
                  type="submit"
                  className="staff-primary-btn"
                  disabled={saving}
                >
                  <Save size={16} />
                  {saving ? 'Saving...' : 'Save Staff Profile'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* ATTENDANCE */}
      {activeSection === 'attendance' && (
        <section className="staff-panel">
          <div className="staff-panel-heading">
            <div>
              <h2>Attendance Management</h2>
              <p>Record and review staff attendance.</p>
            </div>
          </div>

          <form className="staff-entry-form" onSubmit={saveAttendance}>
            <div className="staff-form-grid">
              <div className="staff-form-group">
                <label>Staff Member</label>
                <select
                  required
                  value={selectedStaffId}
                  onChange={e => setSelectedStaffId(e.target.value)}
                >
                  <option value="">Select staff profile</option>
                  {staffProfiles.map(member => (
                    <option key={member.staffProfile.id} value={member.staffProfile.id}>
                      {member.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="staff-form-group">
                <label>Date</label>
                <input
                  type="date"
                  required
                  value={attendanceForm.date}
                  onChange={e => setAttendanceForm({
                    ...attendanceForm, date: e.target.value
                  })}
                />
              </div>

              <div className="staff-form-group">
                <label>Check In</label>
                <input
                  type="time"
                  value={attendanceForm.checkIn}
                  onChange={e => setAttendanceForm({
                    ...attendanceForm, checkIn: e.target.value
                  })}
                />
              </div>

              <div className="staff-form-group">
                <label>Check Out</label>
                <input
                  type="time"
                  value={attendanceForm.checkOut}
                  onChange={e => setAttendanceForm({
                    ...attendanceForm, checkOut: e.target.value
                  })}
                />
              </div>

              <div className="staff-form-group">
                <label>Attendance Status</label>
                <select
                  value={attendanceForm.status}
                  onChange={e => setAttendanceForm({
                    ...attendanceForm, status: e.target.value
                  })}
                >
                  {['PRESENT', 'HALF_DAY', 'ABSENT', 'LEAVE', 'HOLIDAY'].map(item => (
                    <option key={item} value={item}>{item.replace('_', ' ')}</option>
                  ))}
                </select>
              </div>

              <div className="staff-form-group">
                <label>Notes</label>
                <input
                  value={attendanceForm.notes}
                  onChange={e => setAttendanceForm({
                    ...attendanceForm, notes: e.target.value
                  })}
                  placeholder="Optional note"
                />
              </div>
            </div>

            <button className="staff-primary-btn" disabled={saving}>
              <Save size={16} /> Save Attendance
            </button>
          </form>

          <StaffTable
            headers={['Staff Member', 'Date', 'Check In', 'Check Out', 'Status']}
            rows={attendance.map(item => [
              item.staff?.user?.name || 'Unknown',
              item.date ? new Date(item.date).toLocaleDateString() : '—',
              item.checkIn ? new Date(item.checkIn).toLocaleTimeString() : '—',
              item.checkOut ? new Date(item.checkOut).toLocaleTimeString() : '—',
              item.status
            ])}
          />
        </section>
      )}

      {/* TASK MANAGEMENT */}
      {activeSection === 'tasks' && (
        <section className="staff-panel">
          <div className="staff-panel-heading">
            <div>
              <h2>Task Assignment & Workload</h2>
              <p>Assign responsibilities and monitor task completion.</p>
            </div>
          </div>

          <form className="staff-entry-form" onSubmit={createTask}>
            <div className="staff-form-grid">
              <div className="staff-form-group">
                <label>Task Title</label>
                <input
                  required
                  value={taskForm.title}
                  onChange={e => setTaskForm({ ...taskForm, title: e.target.value })}
                  placeholder="Enter task title"
                />
              </div>

              <div className="staff-form-group">
                <label>Assign To</label>
                <select
                  required
                  value={taskForm.assignedToId}
                  onChange={e => setTaskForm({
                    ...taskForm, assignedToId: e.target.value
                  })}
                >
                  <option value="">Select staff member</option>
                  {staffProfiles.map(member => (
                    <option key={member.staffProfile.id} value={member.staffProfile.id}>
                      {member.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="staff-form-group">
                <label>Priority</label>
                <select
                  value={taskForm.priority}
                  onChange={e => setTaskForm({ ...taskForm, priority: e.target.value })}
                >
                  {['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map(item => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </div>

              <div className="staff-form-group">
                <label>Due Date</label>
                <input
                  type="date"
                  value={taskForm.dueDate}
                  onChange={e => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                />
              </div>
            </div>

            <div className="staff-form-group">
              <label>Description</label>
              <textarea
                rows="3"
                value={taskForm.description}
                onChange={e => setTaskForm({
                  ...taskForm, description: e.target.value
                })}
                placeholder="Describe the assigned work..."
              />
            </div>

            <button className="staff-primary-btn" disabled={saving}>
              <Plus size={16} /> Assign Task
            </button>
          </form>

          <StaffTable
            headers={['Task', 'Assigned To', 'Priority', 'Due Date', 'Status', 'Update']}
            rows={tasks.map(task => [
              task.title,
              task.assignedTo?.user?.name || 'Unknown',
              task.priority,
              task.dueDate ? new Date(task.dueDate).toLocaleDateString() : '—',
              task.status,
              <select
                key={task.id}
                value={task.status}
                onChange={e => updateTask(task.id, e.target.value)}
              >
                {['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map(status => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            ])}
          />
        </section>
      )}

      {/* ACTIVITY LOGS */}
      {activeSection === 'activities' && (
        <section className="staff-panel">
          <div className="staff-panel-heading">
            <div>
              <h2>Staff Activity Logs</h2>
              <p>Record and review actions performed by logged-in admins.</p>
            </div>
          </div>

          <form className="staff-entry-form" onSubmit={logActivity}>
            <div className="staff-form-grid">
              <div className="staff-form-group">
                <label>Action</label>
                <input
                  required
                  value={activityForm.action}
                  onChange={e => setActivityForm({
                    ...activityForm, action: e.target.value
                  })}
                  placeholder="e.g. Updated shipment"
                />
              </div>

              <div className="staff-form-group">
                <label>Module</label>
                <select
                  value={activityForm.module}
                  onChange={e => setActivityForm({
                    ...activityForm, module: e.target.value
                  })}
                >
                  {['ADMIN', 'CUSTOMERS', 'SHIPMENTS', 'WALLET',
                    'SUPPORT', 'NDR', 'REPORTS', 'STAFF'].map(item => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="staff-form-group">
              <label>Description</label>
              <textarea
                rows="2"
                value={activityForm.description}
                onChange={e => setActivityForm({
                  ...activityForm, description: e.target.value
                })}
                placeholder="Describe what was done..."
              />
            </div>

            <button className="staff-primary-btn" disabled={saving}>
              <Plus size={16} /> Record Activity
            </button>
          </form>

          <StaffTable
            headers={['Staff Member', 'Action', 'Module', 'Description', 'Date & Time']}
            rows={activities.map(item => [
              item.staff?.user?.name || 'Unknown',
              item.action,
              item.module,
              item.description || '—',
              new Date(item.createdAt).toLocaleString()
            ])}
          />
        </section>
      )}

      {/* STAFF REPORTS */}
      {activeSection === 'reports' && (
        <section className="staff-panel">
          <div className="staff-panel-heading">
            <div>
              <h2>Staff Reports & Analytics</h2>
              <p>Review staff performance, workload, attendance and activity.</p>
            </div>

            <button
              className="staff-secondary-btn"
              onClick={downloadCSV}
              disabled={!reportData}
            >
              <Download size={16} /> Export CSV
            </button>
          </div>

          <div className="staff-report-filters">
            <div className="staff-form-group">
              <label>Staff Member</label>
              <select
                value={selectedStaffId}
                onChange={e => setSelectedStaffId(e.target.value)}
              >
                <option value="">All Staff</option>
                {staffProfiles.map(member => (
                  <option key={member.staffProfile.id} value={member.staffProfile.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="staff-form-group">
              <label>From Date</label>
              <input
                type="date"
                value={fromDate}
                onChange={e => setFromDate(e.target.value)}
              />
            </div>

            <div className="staff-form-group">
              <label>To Date</label>
              <input
                type="date"
                value={toDate}
                onChange={e => setToDate(e.target.value)}
              />
            </div>

            <button
              className="staff-primary-btn"
              onClick={loadReports}
            >
              Generate Report
            </button>
          </div>

          <div className="staff-report-tabs">
            {[
              ['overview', 'Overview'],
              ['performance', 'Performance'],
              ['activities', 'Activity Logs'],
              ['workload', 'Workload'],
              ['attendance', 'Attendance']
            ].map(([id, label]) => (
              <button
                key={id}
                className={reportSection === id ? 'active' : ''}
                onClick={() => setReportSection(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {!reportData ? (
            <div className="staff-empty">
              Generate a report to view staff statistics.
            </div>
          ) : (
            <>
              {reportSection === 'overview' && (
                <>
                  <div className="staff-stat-grid">
                    <StatCard label="Total Staff Profiles" value={stat.totalStaff} />
                    <StatCard label="Total Tasks" value={stat.totalTasks} />
                    <StatCard label="Completed Tasks" value={stat.completedTasks} />
                    <StatCard label="Pending Tasks" value={stat.pendingTasks} />
                    <StatCard label="Attendance Records" value={stat.attendanceRecords} />
                    <StatCard label="Recorded Activities" value={stat.activityCount} />
                  </div>

                  <StaffTable
                    headers={['Staff Member', 'Department', 'Designation', 'Tasks Completed', 'Attendance', 'Activities']}
                    rows={reportStaff.map(item => [
                      item.name,
                      item.department || '—',
                      item.designation || '—',
                      `${item.completedTasks}/${item.totalTasks}`,
                      item.attendanceRecords,
                      item.activityCount
                    ])}
                  />
                </>
              )}

              {reportSection === 'performance' && (
                <StaffTable
                  headers={['Staff Member', 'Total Tasks', 'Completed', 'Pending', 'In Progress']}
                  rows={reportStaff.map(item => [
                    item.name,
                    item.totalTasks,
                    item.completedTasks,
                    item.pendingTasks,
                    item.inProgressTasks
                  ])}
                />
              )}

              {reportSection === 'activities' && (
                <StaffTable
                  headers={['Staff Member', 'Action', 'Module', 'Description', 'Date']}
                  rows={(reportData.activities || []).map(item => [
                    item.staff?.user?.name || 'Unknown',
                    item.action,
                    item.module,
                    item.description || '—',
                    new Date(item.createdAt).toLocaleString()
                  ])}
                />
              )}

              {reportSection === 'workload' && (
                <StaffTable
                  headers={['Task', 'Assigned To', 'Priority', 'Status', 'Due Date']}
                  rows={(reportData.tasks || []).map(item => [
                    item.title,
                    item.assignedToId,
                    item.priority,
                    item.status,
                    item.dueDate ? new Date(item.dueDate).toLocaleDateString() : '—'
                  ])}
                />
              )}

              {reportSection === 'attendance' && (
                <StaffTable
                  headers={['Staff Member', 'Present', 'Half Days', 'Absent', 'Leave', 'Records']}
                  rows={reportStaff.map(item => [
                    item.name,
                    item.presentDays,
                    item.halfDays,
                    item.absentDays,
                    item.leaveDays,
                    item.attendanceRecords
                  ])}
                />
              )}

              <div className="staff-report-print">
                <button
                  className="staff-secondary-btn"
                  onClick={() => window.print()}
                >
                  Print / Save as PDF
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="staff-stat-card">
      <span>{label}</span>
      <strong>{value ?? 0}</strong>
    </div>
  );
}

function StaffTable({ headers, rows }) {
  return (
    <div className="staff-table-wrap">
      <table className="staff-table">
        <thead>
          <tr>
            {headers.map(header => <th key={header}>{header}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell ?? '—'}</td>
              ))}
            </tr>
          )) : (
            <tr>
              <td colSpan={headers.length} className="staff-table-empty">
                No records available yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default AdminStaffManagement;
