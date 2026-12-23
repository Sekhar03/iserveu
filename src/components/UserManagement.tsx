import React, { useState, useMemo } from 'react';
import {
  UserPlus, ShieldCheck, Users, Lock, CheckCircle2, AlertCircle,
  Search, Filter, Trash2, Key, Sliders, Check, X, Building, Mail,
  User, Phone, Contact, Plus, Shield,
  Edit3, ShieldAlert, RotateCcw, CheckSquare, XSquare,
  FileText
} from 'lucide-react';
import { AppUser, UserRole, RolePermission, UserSession, hasUserPrivilege } from '../types';

interface UserManagementProps {
  usersList: AppUser[];
  onAddUser: (user: AppUser) => void;
  onUpdateUser: (user: AppUser) => void;
  onUpdateUserStatus: (userId: string, status: 'Active' | 'Inactive') => void;
  onUpdateUserPrivileges: (userId: string, userPrivileges: Record<string, boolean>) => void;
  onDeleteUser: (userId: string) => void;
  permissionsList: RolePermission[];
  onUpdatePermissions: (permissions: RolePermission[]) => void;
  onAddPermission: (newPerm: RolePermission) => void;
  onUpdatePermission: (updatedPerm: RolePermission) => void;
  onDeletePermission: (permId: string) => void;
  userSession: UserSession;
}

export const UserManagement: React.FC<UserManagementProps> = ({
  usersList,
  onAddUser,
  onUpdateUser,
  onUpdateUserStatus,
  onUpdateUserPrivileges,
  onDeleteUser,
  permissionsList,
  onUpdatePermissions,
  onAddPermission,
  onUpdatePermission,
  onDeletePermission,
  userSession
}) => {
  // Navigation Tabs: 'users' | 'user-privileges' | 'system-privileges' | 'role-matrix'
  const [activeTab, setActiveTab] = useState<'users' | 'user-privileges' | 'system-privileges' | 'role-matrix'>('users');

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | 'Admin' | 'Finance'>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [overrideFilter, setOverrideFilter] = useState<'All' | 'Custom' | 'Default'>('All');

  // Modal States
  const [isCreateUserModalOpen, setIsCreateUserModalOpen] = useState(false);
  const [isEditUserModalOpen, setIsEditUserModalOpen] = useState(false);
  const [isAddPrivilegeModalOpen, setIsAddPrivilegeModalOpen] = useState(false);
  const [isEditPrivilegeModalOpen, setIsEditPrivilegeModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<AppUser | null>(null);
  const [privilegeToDelete, setPrivilegeToDelete] = useState<RolePermission | null>(null);

  // Active User for Managing Privileges
  const [selectedUserForPrivileges, setSelectedUserForPrivileges] = useState<AppUser | null>(null);
  const [tempPrivileges, setTempPrivileges] = useState<Record<string, boolean>>({});
  const [privilegeSearchQuery, setPrivilegeSearchQuery] = useState('');
  const [privilegeCategoryFilter, setPrivilegeCategoryFilter] = useState<string>('All');

  // Selected User for Editing
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);

  // Selected System Privilege for Editing
  const [editingPrivilege, setEditingPrivilege] = useState<RolePermission | null>(null);

  // Form State: Create User
  const [createFullName, setCreateFullName] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createEmployeeId, setCreateEmployeeId] = useState('');
  const [createMobile, setCreateMobile] = useState('');
  const [createPassword, setCreatePassword] = useState('finance@2026');
  const [createRole, setCreateRole] = useState<UserRole>('Finance');
  const [createDepartment, setCreateDepartment] = useState('Finance Operations');
  const [createTitle, setCreateTitle] = useState('Finance Analyst');
  const [createCustomPrivilegesMode, setCreateCustomPrivilegesMode] = useState(false);
  const [createInitialPrivileges, setCreateInitialPrivileges] = useState<Record<string, boolean>>({});

  // Form State: Add System Privilege
  const [newPrivName, setNewPrivName] = useState('');
  const [newPrivCategory, setNewPrivCategory] = useState('Reconciliation Operations');
  const [newPrivDescription, setNewPrivDescription] = useState('');
  const [newPrivAdminAllowed, setNewPrivAdminAllowed] = useState(true);
  const [newPrivFinanceAllowed, setNewPrivFinanceAllowed] = useState(false);

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3800);
  };

  const isAdmin = userSession.role === 'Admin';

  // Distinct Categories in permissionsList
  const allCategories = useMemo(() => {
    const set = new Set<string>();
    permissionsList.forEach((p) => set.add(p.category));
    return ['All', ...Array.from(set)];
  }, [permissionsList]);

  // Filtered Users
  const filteredUsers = useMemo(() => {
    return usersList.filter((u) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.employeeId && u.employeeId.toLowerCase().includes(q)) ||
        u.department.toLowerCase().includes(q) ||
        u.title.toLowerCase().includes(q);

      const matchesRole = roleFilter === 'All' || u.role === roleFilter;
      const matchesStatus = statusFilter === 'All' || u.status === statusFilter;

      const hasCustom = u.userPrivileges && Object.keys(u.userPrivileges).length > 0;
      const matchesOverride =
        overrideFilter === 'All' ||
        (overrideFilter === 'Custom' && hasCustom) ||
        (overrideFilter === 'Default' && !hasCustom);

      return matchesSearch && matchesRole && matchesStatus && matchesOverride;
    });
  }, [usersList, searchQuery, roleFilter, statusFilter, overrideFilter]);

  // Statistics
  const totalUsersCount = usersList.length;
  const activeUsersCount = usersList.filter((u) => u.status === 'Active').length;
  const adminCount = usersList.filter((u) => u.role === 'Admin').length;
  const financeCount = usersList.filter((u) => u.role === 'Finance').length;
  const customOverridesCount = usersList.filter(
    (u) => u.userPrivileges && Object.keys(u.userPrivileges).length > 0
  ).length;

  // Open Privilege Manager Modal for a specific user
  const handleOpenPrivilegeManager = (user: AppUser) => {
    setSelectedUserForPrivileges(user);
    setTempPrivileges(user.userPrivileges ? { ...user.userPrivileges } : {});
    setPrivilegeSearchQuery('');
    setPrivilegeCategoryFilter('All');
  };

  // Save User Privileges
  const handleSavePrivileges = () => {
    if (!selectedUserForPrivileges) return;
    onUpdateUserPrivileges(selectedUserForPrivileges.id, tempPrivileges);
    showToast(`Successfully updated privileges for ${selectedUserForPrivileges.name}`);
    setSelectedUserForPrivileges(null);
  };

  // Privilege toggles for specific user
  const handleAddUserPrivilege = (permId: string) => {
    setTempPrivileges((prev) => ({ ...prev, [permId]: true }));
  };

  const handleRemoveUserPrivilege = (permId: string) => {
    setTempPrivileges((prev) => ({ ...prev, [permId]: false }));
  };

  const handleResetUserPrivilege = (permId: string) => {
    setTempPrivileges((prev) => {
      const next = { ...prev };
      delete next[permId];
      return next;
    });
  };

  // Bulk Privilege Presets
  const handleApplyPreset = (preset: 'all-grant' | 'all-revoke' | 'reset-defaults' | 'recon-only' | 'auditor-only') => {
    if (!selectedUserForPrivileges) return;

    if (preset === 'reset-defaults') {
      setTempPrivileges({});
      showToast('Reset all privileges to role defaults');
      return;
    }

    if (preset === 'all-grant') {
      const full: Record<string, boolean> = {};
      permissionsList.forEach((p) => {
        full[p.id] = true;
      });
      setTempPrivileges(full);
      showToast('All privileges granted (+ Added) to user');
      return;
    }

    if (preset === 'all-revoke') {
      const restricted: Record<string, boolean> = {};
      permissionsList.forEach((p) => {
        restricted[p.id] = false;
      });
      setTempPrivileges(restricted);
      showToast('All privileges revoked (- Removed) from user');
      return;
    }

    if (preset === 'recon-only') {
      const custom: Record<string, boolean> = {};
      permissionsList.forEach((p) => {
        if (p.category === 'Reconciliation Operations' || p.category === 'Data Export') {
          custom[p.id] = true;
        } else {
          custom[p.id] = false;
        }
      });
      setTempPrivileges(custom);
      showToast('Applied "Reconciliation Operations Only" preset');
      return;
    }

    if (preset === 'auditor-only') {
      const custom: Record<string, boolean> = {};
      permissionsList.forEach((p) => {
        if (p.category === 'Reporting & Analytics' || p.category === 'Risk Control') {
          custom[p.id] = true;
        } else {
          custom[p.id] = false;
        }
      });
      setTempPrivileges(custom);
      showToast('Applied "Auditor & Analytics" preset');
      return;
    }
  };

  // Create User Handler
  const handleCreateUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!createFullName.trim() || !createEmail.trim()) {
      alert('Please fill out all required fields.');
      return;
    }

    if (usersList.some((u) => u.username.toLowerCase() === createEmail.trim().toLowerCase())) {
      alert('A user with this email address / username already exists.');
      return;
    }

    const newUser: AppUser = {
      id: `user-${Date.now().toString().slice(-4)}`,
      name: createFullName.trim(),
      username: createEmail.trim().toLowerCase(),
      employeeId: createEmployeeId.trim() || `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
      mobileNumber: createMobile.trim() || '+91 98765 43210',
      password: createPassword || (createRole === 'Admin' ? 'admin@2026' : 'finance@2026'),
      role: createRole,
      department: createDepartment.trim() || (createRole === 'Admin' ? 'Risk & Systems Admin' : 'Finance Operations'),
      title: createTitle.trim() || (createRole === 'Admin' ? 'System Administrator' : 'Finance Analyst'),
      status: 'Active',
      createdAt: new Date().toISOString().split('T')[0],
      userPrivileges: createCustomPrivilegesMode ? { ...createInitialPrivileges } : {}
    };

    onAddUser(newUser);
    setIsCreateUserModalOpen(false);
    showToast(`Created user "${newUser.name}" (${newUser.role}) successfully!`);

    // Reset Form
    setCreateFullName('');
    setCreateEmail('');
    setCreateEmployeeId('');
    setCreateMobile('');
    setCreatePassword('finance@2026');
    setCreateRole('Finance');
    setCreateDepartment('Finance Operations');
    setCreateTitle('Finance Analyst');
    setCreateCustomPrivilegesMode(false);
    setCreateInitialPrivileges({});
  };

  // Open Edit User Modal
  const handleOpenEditUser = (user: AppUser) => {
    setEditingUser({ ...user });
    setIsEditUserModalOpen(true);
  };

  // Save Edited User
  const handleSaveEditUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    onUpdateUser(editingUser);
    setIsEditUserModalOpen(false);
    showToast(`User details for "${editingUser.name}" updated successfully.`);
    setEditingUser(null);
  };

  // Delete User Confirmed
  const handleConfirmDeleteUser = () => {
    if (!userToDelete) return;
    if (userToDelete.username === userSession.username) {
      alert('You cannot delete your own logged-in account.');
      setUserToDelete(null);
      return;
    }
    onDeleteUser(userToDelete.id);
    showToast(`User account "${userToDelete.name}" deleted.`);
    setUserToDelete(null);
  };

  // Add System Privilege Feature Submit
  const handleAddPrivilegeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrivName.trim() || !newPrivDescription.trim()) {
      alert('Please fill out privilege name and description.');
      return;
    }

    const newPerm: RolePermission = {
      id: `perm-${Date.now().toString().slice(-4)}`,
      name: newPrivName.trim(),
      category: newPrivCategory,
      description: newPrivDescription.trim(),
      adminAllowed: newPrivAdminAllowed,
      financeAllowed: newPrivFinanceAllowed
    };

    onAddPermission(newPerm);
    setIsAddPrivilegeModalOpen(false);
    showToast(`Added system privilege "${newPerm.name}" to platform.`);

    // Reset
    setNewPrivName('');
    setNewPrivCategory('Reconciliation Operations');
    setNewPrivDescription('');
    setNewPrivAdminAllowed(true);
    setNewPrivFinanceAllowed(false);
  };

  // Save Edited System Privilege
  const handleSaveEditPrivilege = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPrivilege) return;

    onUpdatePermission(editingPrivilege);
    setIsEditPrivilegeModalOpen(false);
    showToast(`Updated system privilege "${editingPrivilege.name}".`);
    setEditingPrivilege(null);
  };

  // Delete System Privilege Confirmed
  const handleConfirmDeletePrivilege = () => {
    if (!privilegeToDelete) return;
    onDeletePermission(privilegeToDelete.id);
    showToast(`Privilege "${privilegeToDelete.name}" removed from platform.`);
    setPrivilegeToDelete(null);
  };

  // Toggle Role Default Permission
  const handleToggleRolePermission = (permId: string, role: 'Admin' | 'Finance') => {
    if (!isAdmin) {
      alert('Only Admin users can modify role baselines.');
      return;
    }

    const updated = permissionsList.map((p) => {
      if (p.id === permId) {
        return {
          ...p,
          adminAllowed: role === 'Admin' ? !p.adminAllowed : p.adminAllowed,
          financeAllowed: role === 'Finance' ? !p.financeAllowed : p.financeAllowed
        };
      }
      return p;
    });

    onUpdatePermissions(updated);
    showToast(`Updated default ${role} baseline for privilege.`);
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1b2a3e] tracking-[-0.03em] leading-tight">
            User Management
          </h1>
          <p className="text-[14px] text-[#475569] mt-1">
            Manage accounts, privilege overrides, system capabilities, and role baselines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsAddPrivilegeModalOpen(true)}
            disabled={!isAdmin}
            className="px-4 py-2 rounded-full bg-[#f0f4f8] hover:bg-[#e2e8f0] text-[#1b2a3e] font-medium text-[13px] transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Add a new privilege feature to the system"
          >
            <Plus className="w-3.5 h-3.5 text-[#475569]" />
            <span>Add Privilege</span>
          </button>

          <button
            onClick={() => setIsCreateUserModalOpen(true)}
            disabled={!isAdmin}
            className={`px-4 py-2 rounded-full font-medium text-[13px] transition flex items-center gap-1.5 ${
              isAdmin
                ? 'bg-[#119db0] hover:bg-[#0e8696] text-white cursor-pointer'
                : 'bg-[#e2e8f0] text-[#64748b] cursor-not-allowed'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Create User</span>
          </button>
        </div>
      </div>

      {/* Non-Admin Notice */}
      {!isAdmin && (
        <div className="px-4 py-3 rounded-[12px] bg-[#d97706]/[0.08] text-[#d97706] flex items-center gap-2.5 text-[13px]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            Read-only mode. Creating users and modifying privileges requires an <strong className="font-semibold">Admin</strong> account.
          </span>
        </div>
      )}

      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#1b2a3e]/90 backdrop-blur-xl text-white px-4 py-2.5 rounded-full shadow-[0_12px_32px_rgba(0,0,0,0.2)] flex items-center gap-2 text-[13px] font-medium">
          <CheckCircle2 className="w-4 h-4 text-[#23c5da]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Total Users</span>
            <Users className="w-4 h-4 text-[#64748b]" />
          </div>
          <p className="text-[26px] font-semibold text-[#1b2a3e] tracking-[-0.025em] mt-1 tabular-nums">{totalUsersCount}</p>
          <p className="text-[11.5px] text-[#64748b] mt-0.5 tabular-nums">{activeUsersCount} active</p>
        </div>

        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Admins</span>
            <ShieldCheck className="w-4 h-4 text-[#64748b]" />
          </div>
          <p className="text-[26px] font-semibold text-[#1b2a3e] tracking-[-0.025em] mt-1 tabular-nums">{adminCount}</p>
          <p className="text-[11.5px] text-[#64748b] mt-0.5">Full access</p>
        </div>

        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Finance Users</span>
            <User className="w-4 h-4 text-[#64748b]" />
          </div>
          <p className="text-[26px] font-semibold text-[#1b2a3e] tracking-[-0.025em] mt-1 tabular-nums">{financeCount}</p>
          <p className="text-[11.5px] text-[#64748b] mt-0.5">Recon & reports</p>
        </div>

        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Overrides</span>
            <Key className="w-4 h-4 text-[#64748b]" />
          </div>
          <p className="text-[26px] font-semibold text-[#1b2a3e] tracking-[-0.025em] mt-1 tabular-nums">{customOverridesCount}</p>
          <p className="text-[11.5px] text-[#64748b] mt-0.5">Per-user rules</p>
        </div>

        <div className="hig-card p-4 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Privileges</span>
            <Sliders className="w-4 h-4 text-[#64748b]" />
          </div>
          <p className="text-[26px] font-semibold text-[#1b2a3e] tracking-[-0.025em] mt-1 tabular-nums">{permissionsList.length}</p>
          <p className="text-[11.5px] text-[#64748b] mt-0.5">Capabilities</p>
        </div>
      </div>

      {/* Apple Segmented Tab Bar */}
      <div className="overflow-x-auto">
        <div className="hig-segmented inline-flex items-center gap-0.5 min-w-max">
          <button
            onClick={() => setActiveTab('users')}
            className={`px-4 py-1.5 rounded-[7px] text-[13px] font-medium whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'users'
                ? 'hig-segmented-active'
                : 'text-[#475569] hover:text-[#1b2a3e]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Users ({usersList.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('user-privileges');
              if (!selectedUserForPrivileges && usersList.length > 0) {
                handleOpenPrivilegeManager(usersList[0]);
              }
            }}
            className={`px-4 py-1.5 rounded-[7px] text-[13px] font-medium whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'user-privileges'
                ? 'hig-segmented-active'
                : 'text-[#475569] hover:text-[#1b2a3e]'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            <span>User Privileges</span>
          </button>

          <button
            onClick={() => setActiveTab('system-privileges')}
            className={`px-4 py-1.5 rounded-[7px] text-[13px] font-medium whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'system-privileges'
                ? 'hig-segmented-active'
                : 'text-[#475569] hover:text-[#1b2a3e]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Privilege Catalog ({permissionsList.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('role-matrix')}
            className={`px-4 py-1.5 rounded-[7px] text-[13px] font-medium whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'role-matrix'
                ? 'hig-segmented-active'
                : 'text-[#475569] hover:text-[#1b2a3e]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Role Matrix</span>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: USER DIRECTORY & MANAGEMENT                        */}
      {/* ========================================================= */}
      {activeTab === 'users' && (
        <div className="hig-card p-5 space-y-5">
          {/* Controls Bar: Search & Filters */}
          <div className="flex flex-col lg:flex-row items-center justify-between gap-4 pb-3 border-b border-[#e2e8f0]">
            {/* Search */}
            <div className="relative w-full lg:w-84">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748b]" />
              <input
                type="text"
                placeholder="Search by name, email, EMP ID, dept..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[12.5px] text-[#1b2a3e] focus:outline-none transition"
              />
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
              {/* Role Filter */}
              <div className="hig-segmented flex items-center gap-0.5">
                <span className="text-[10px] font-medium text-[#64748b] uppercase px-2">Role:</span>
                {(['All', 'Admin', 'Finance'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setRoleFilter(r)}
                    className={`px-2.5 py-1 rounded-[12px] text-xs font-medium transition cursor-pointer ${
                      roleFilter === r
                        ? 'bg-[#119db0] text-white '
                        : 'text-[#475569] hover:bg-slate-200/60'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>

              {/* Status Filter */}
              <div className="hig-segmented flex items-center gap-0.5">
                <span className="text-[10px] font-medium text-[#64748b] uppercase px-2">Status:</span>
                {(['All', 'Active', 'Inactive'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={`px-2.5 py-1 rounded-[12px] text-xs font-medium transition cursor-pointer ${
                      statusFilter === s
                        ? 'bg-[#1b2a3e] text-white '
                        : 'text-[#475569] hover:bg-slate-200/60'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              {/* Privilege Filter */}
              <div className="hig-segmented flex items-center gap-0.5">
                <span className="text-[10px] font-medium text-[#64748b] uppercase px-2">Privilege:</span>
                {(['All', 'Custom', 'Default'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setOverrideFilter(p)}
                    className={`px-2.5 py-1 rounded-[12px] text-xs font-medium transition cursor-pointer ${
                      overrideFilter === p
                        ? 'bg-[#1b2a3e] text-white '
                        : 'text-[#475569] hover:bg-slate-200/60'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* User Table */}
          <div className="overflow-x-auto rounded-[12px] border border-[#e2e8f0]">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="bg-[#1b2a3e] border-b border-[#253650] text-[11.5px] font-semibold text-white">
                  <th className="py-3 px-4 whitespace-nowrap">User</th>
                  <th className="py-3 px-4 whitespace-nowrap">Role</th>
                  <th className="py-3 px-4 whitespace-nowrap">Department</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 whitespace-nowrap">Privileges</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0] text-xs font-medium text-[#1b2a3e]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#64748b] font-semibold">
                      <Users className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                      No users found matching your filters.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    // Calculate allowed count
                    const allowedCount = permissionsList.filter((p) =>
                      hasUserPrivilege(u, p.id, permissionsList)
                    ).length;

                    // Calculate custom overrides count
                    const customOverrides = u.userPrivileges || {};
                    let addedCount = 0;
                    let removedCount = 0;
                    permissionsList.forEach((p) => {
                      const roleDefault = u.role === 'Admin' ? p.adminAllowed : p.financeAllowed;
                      if (p.id in customOverrides) {
                        if (customOverrides[p.id] && !roleDefault) addedCount++;
                        if (!customOverrides[p.id] && roleDefault) removedCount++;
                      }
                    });

                    return (
                      <tr key={u.id} className="hover:bg-[#f0f4f8]/60 transition">
                        {/* User Info */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-[#1b2a3e] text-[13px]">{u.name}</span>
                            {u.employeeId && (
                              <span className="text-[#64748b] font-mono text-[11px] tabular-nums">
                                {u.employeeId}
                              </span>
                            )}
                          </div>
                          <p className="text-[11.5px] text-[#64748b] mt-0.5">
                            {u.username}{u.mobileNumber ? ` · ${u.mobileNumber}` : ''}
                          </p>
                        </td>

                        {/* Role */}
                        <td className="py-3 px-4 whitespace-nowrap text-[12.5px] font-medium text-[#1b2a3e]">
                          {u.role}
                        </td>

                        {/* Department & Title */}
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#1b2a3e] text-[12.5px]">{u.title}</p>
                          <p className="text-[11.5px] text-[#64748b]">{u.department}</p>
                        </td>

                        {/* Status */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            onClick={() =>
                              onUpdateUserStatus(u.id, u.status === 'Active' ? 'Inactive' : 'Active')
                            }
                            disabled={!isAdmin || u.username === userSession.username}
                            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569] hover:text-[#1b2a3e] transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                            title={u.status === 'Active' ? 'Click to Deactivate' : 'Click to Activate'}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                u.status === 'Active' ? 'bg-[#10b981]' : 'bg-slate-400'
                              }`}
                            />
                            <span>{u.status}</span>
                          </button>
                        </td>

                        {/* Privileges */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            onClick={() => {
                              handleOpenPrivilegeManager(u);
                              setActiveTab('user-privileges');
                            }}
                            disabled={!isAdmin}
                            className="text-[12.5px] font-medium text-[#119db0] hover:text-[#0e8696] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed tabular-nums"
                            title="Manage privileges for this user"
                          >
                            Manage ({allowedCount}/{permissionsList.length})
                          </button>
                          {(addedCount > 0 || removedCount > 0) && (
                            <p className="text-[11px] text-[#64748b] tabular-nums mt-0.5">
                              {addedCount > 0 && <span className="text-[#10b981]">+{addedCount}</span>}
                              {addedCount > 0 && removedCount > 0 && ' / '}
                              {removedCount > 0 && <span className="text-[#ef4444]">-{removedCount}</span>}
                              {' '}override
                            </p>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleOpenEditUser(u)}
                              disabled={!isAdmin}
                              className="w-7 h-7 rounded-full text-[#475569] hover:bg-[#e2e8f0] hover:text-[#1b2a3e] transition inline-flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              title="Edit user"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => setUserToDelete(u)}
                              disabled={!isAdmin || u.username === userSession.username || usersList.length <= 1}
                              className="w-7 h-7 rounded-full text-[#475569] hover:bg-red-50 hover:text-[#ef4444] transition inline-flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              title={
                                u.username === userSession.username
                                  ? 'Cannot delete your own active session'
                                  : 'Delete User'
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: USER PRIVILEGE MANAGER (PER-USER PRIVILEGES)       */}
      {/* ========================================================= */}
      {activeTab === 'user-privileges' && (
        <div className="hig-card p-5 space-y-6">
          {/* User Selector Dropdown Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-[12px] bg-[#f0f4f8]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[9px] bg-[#1b2a3e] text-white flex items-center justify-center shrink-0">
                <Key className="w-5 h-5 text-[#5ec7d4]" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#1b2a3e]">Configuring User Privileges</h3>
                <p className="text-xs text-[#475569]">
                  Select a user to grant (+ Add) or revoke (- Remove) specific capabilities.
                </p>
              </div>
            </div>

            {/* Select User Dropdown */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#475569] uppercase">Target User:</span>
              <select
                value={selectedUserForPrivileges?.id || ''}
                onChange={(e) => {
                  const target = usersList.find((u) => u.id === e.target.value);
                  if (target) handleOpenPrivilegeManager(target);
                }}
                className="px-3.5 py-2 rounded-[9px] bg-white border border-[#e2e8f0] text-[13px] font-medium text-[#1b2a3e] focus:outline-none focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 transition"
              >
                {usersList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role}) — {u.employeeId || u.username}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedUserForPrivileges ? (
            <div className="space-y-6">
              {/* Selected User Header Card */}
              <div className="p-4 rounded-[12px] bg-[#f0f4f8] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[9px] bg-[#1b2a3e] text-white font-semibold text-xs flex items-center justify-center shrink-0">
                    {selectedUserForPrivileges.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-semibold text-[#1b2a3e]">{selectedUserForPrivileges.name}</h4>
                      <span className="bg-white text-[#1b2a3e] border border-[#e2e8f0] font-medium text-[10px] px-1.5 py-0.5 rounded">
                        {selectedUserForPrivileges.role}
                      </span>
                      {selectedUserForPrivileges.employeeId && (
                        <span className="bg-white text-[#475569] border border-[#e2e8f0] font-mono text-[10px] px-1.5 py-0.5 rounded">
                          {selectedUserForPrivileges.employeeId}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#475569] mt-0.5">
                      {selectedUserForPrivileges.username} · {selectedUserForPrivileges.title} ({selectedUserForPrivileges.department})
                    </p>
                  </div>
                </div>

                <div className="bg-white px-3.5 py-2 rounded-[9px] border border-[#e2e8f0] text-right shrink-0">
                  <p className="text-[10px] text-[#475569] font-medium uppercase tracking-wider">Effective Privileges</p>
                  <p className="text-sm font-semibold text-[#1b2a3e] tabular-nums mt-0.5">
                    {
                      permissionsList.filter((p) => {
                        if (p.id in tempPrivileges) return tempPrivileges[p.id];
                        return selectedUserForPrivileges.role === 'Admin'
                          ? p.adminAllowed
                          : p.financeAllowed;
                      }).length
                    }{' '}
                    / {permissionsList.length}
                  </p>
                </div>
              </div>

              {/* Quick Presets */}
              <div className="p-4 rounded-[12px] bg-[#f0f4f8] space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-[#1b2a3e]">
                    Quick Presets
                  </span>
                  <span className="text-[11px] text-[#475569]">
                    Apply a standard privilege profile
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleApplyPreset('all-grant')}
                    disabled={!isAdmin}
                    className="px-3 py-1.5 rounded-[9px] bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs  transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>+ Add All Privileges</span>
                  </button>

                  <button
                    onClick={() => handleApplyPreset('all-revoke')}
                    disabled={!isAdmin}
                    className="px-3 py-1.5 rounded-[9px] bg-red-600 hover:bg-red-700 text-white font-medium text-xs  transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <XSquare className="w-3.5 h-3.5" />
                    <span>- Remove All Privileges</span>
                  </button>

                  <button
                    onClick={() => handleApplyPreset('recon-only')}
                    disabled={!isAdmin}
                    className="px-3 py-1.5 rounded-[9px] bg-[#119db0] hover:bg-[#0e8696] text-white font-medium text-xs  transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Recon Operations Only</span>
                  </button>

                  <button
                    onClick={() => handleApplyPreset('auditor-only')}
                    disabled={!isAdmin}
                    className="px-3 py-1.5 rounded-[9px] bg-[#1b2a3e] hover:bg-[#0f172a] text-white font-medium text-xs  transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Auditor & Analytics</span>
                  </button>

                  <button
                    onClick={() => handleApplyPreset('reset-defaults')}
                    disabled={!isAdmin}
                    className="px-3 py-1.5 rounded-[9px] border border-[#cbd5e1] text-[#1b2a3e] hover:bg-slate-200/70 font-medium text-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ml-auto"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset to Role Defaults</span>
                  </button>
                </div>
              </div>

              {/* Filters for Privileges List */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pb-2 border-b border-[#e2e8f0]">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                  <input
                    type="text"
                    placeholder="Search privilege feature..."
                    value={privilegeSearchQuery}
                    onChange={(e) => setPrivilegeSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[12.5px] text-[#1b2a3e] focus:outline-none transition"
                  />
                </div>

                {/* Category Pills */}
                <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                  {allCategories.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setPrivilegeCategoryFilter(cat)}
                      className={`px-2.5 py-1 rounded-[12px] text-[11px] font-medium transition cursor-pointer ${
                        privilegeCategoryFilter === cat
                          ? 'bg-[#1b2a3e] text-white '
                          : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Privilege Features List */}
              <div className="rounded-[12px] border border-[#e2e8f0] divide-y divide-[#e2e8f0] max-h-[500px] overflow-y-auto">
                {permissionsList
                  .filter((p) => {
                    const matchesQ =
                      !privilegeSearchQuery ||
                      p.name.toLowerCase().includes(privilegeSearchQuery.toLowerCase()) ||
                      p.description.toLowerCase().includes(privilegeSearchQuery.toLowerCase()) ||
                      p.category.toLowerCase().includes(privilegeSearchQuery.toLowerCase());
                    const matchesC =
                      privilegeCategoryFilter === 'All' || p.category === privilegeCategoryFilter;
                    return matchesQ && matchesC;
                  })
                  .map((perm) => {
                    const roleDefault =
                      selectedUserForPrivileges.role === 'Admin'
                        ? perm.adminAllowed
                        : perm.financeAllowed;
                    const isExplicitlyOverridden = perm.id in tempPrivileges;
                    const effectiveState = isExplicitlyOverridden
                      ? tempPrivileges[perm.id]
                      : roleDefault;

                    return (
                      <div
                        key={perm.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#f8fafc] transition"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <h5 className="font-medium text-xs text-[#1b2a3e]">{perm.name}</h5>
                            <span className="text-[10px] font-medium text-[#475569] bg-slate-100 px-2 py-0.5 rounded border border-[#e2e8f0]">
                              {perm.category}
                            </span>

                            {/* State Badge */}
                            {effectiveState ? (
                              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-medium px-2 py-0.5 rounded-full flex items-center gap-1">
                                <Check className="w-3 h-3" />
                                <span>Granted</span>
                              </span>
                            ) : (
                              <span className="bg-red-100 text-red-700 text-[10px] font-medium px-2 py-0.5 rounded-full flex items-center gap-1">
                                <X className="w-3 h-3" />
                                <span>Denied</span>
                              </span>
                            )}

                            {/* Override Badge */}
                            {isExplicitlyOverridden && (
                              <span
                                className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${
                                  effectiveState
                                    ? 'bg-emerald-500 text-white'
                                    : 'bg-red-500 text-white'
                                }`}
                              >
                                {effectiveState ? 'Custom Added' : 'Custom Removed'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#475569]">{perm.description}</p>
                          <p className="text-[10px] text-[#64748b]">
                            Base Role Default:{' '}
                            <strong className="text-[#475569]">
                              {roleDefault ? 'Allowed' : 'Restricted'}
                            </strong>
                          </p>
                        </div>

                        {/* Direct Add / Remove Buttons for This Specific User */}
                        <div className="flex items-center gap-2 shrink-0">
                          {/* + Add Privilege */}
                          <button
                            type="button"
                            onClick={() => handleAddUserPrivilege(perm.id)}
                            disabled={!isAdmin}
                            className={`px-3 py-1.5 rounded-[9px] text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                              effectiveState && isExplicitlyOverridden
                                ? 'bg-emerald-600 text-white '
                                : effectiveState
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-slate-100 text-[#475569] hover:bg-emerald-50 hover:text-emerald-700'
                            } disabled:opacity-40 disabled:cursor-not-allowed`}
                            title="Explicitly add/grant this privilege to this user"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Privilege</span>
                          </button>

                          {/* - Remove Privilege */}
                          <button
                            type="button"
                            onClick={() => handleRemoveUserPrivilege(perm.id)}
                            disabled={!isAdmin}
                            className={`px-3 py-1.5 rounded-[9px] text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                              !effectiveState && isExplicitlyOverridden
                                ? 'bg-red-600 text-white '
                                : !effectiveState
                                ? 'bg-red-50 text-red-600 border border-red-200 hover:bg-red-100'
                                : 'bg-slate-100 text-[#475569] hover:bg-red-50 hover:text-red-600'
                            } disabled:opacity-40 disabled:cursor-not-allowed`}
                            title="Explicitly remove/revoke this privilege from this user"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Remove Privilege</span>
                          </button>

                          {/* Reset */}
                          {isExplicitlyOverridden && (
                            <button
                              type="button"
                              onClick={() => handleResetUserPrivilege(perm.id)}
                              disabled={!isAdmin}
                              className="px-2 py-1 text-[11px] font-medium text-[#64748b] hover:text-[#1b2a3e] transition cursor-pointer"
                              title="Reset to role default"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Save Bar */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#e2e8f0]">
                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className="px-4 py-2.5 rounded-[9px] border border-[#cbd5e1] text-xs font-medium text-[#475569] hover:bg-slate-100 transition cursor-pointer"
                >
                  Back to Users
                </button>
                <button
                  type="button"
                  onClick={handleSavePrivileges}
                  disabled={!isAdmin}
                  className="px-6 py-2.5 rounded-[9px] bg-[#119db0] hover:bg-[#0e8696] text-white text-xs font-medium  transition cursor-pointer flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Check className="w-4 h-4" />
                  <span>Save Privileges for {selectedUserForPrivileges.name}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-[#64748b]">
              <Key className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              Please select a user from the dropdown above to manage privileges.
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: SYSTEM PRIVILEGE CATALOG (ADD & REMOVE PRIVILEGES) */}
      {/* ========================================================= */}
      {activeTab === 'system-privileges' && (
        <div className="hig-card p-5 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e2e8f0]">
            <div>
              <div className="flex items-center gap-2 text-[#119db0]">
                <Shield className="w-5 h-5" />
                <h3 className="text-lg font-semibold text-[#1b2a3e]">System Privilege Capabilities</h3>
              </div>
              <p className="text-xs text-[#475569] mt-0.5">
                Manage all registered privilege rules. Add new privilege features to the platform or remove capabilities.
              </p>
            </div>

            <button
              onClick={() => setIsAddPrivilegeModalOpen(true)}
              disabled={!isAdmin}
              className="px-4 py-2.5 rounded-[9px] bg-[#119db0] hover:bg-[#0e8696] text-white text-xs font-medium  transition flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Privilege Feature</span>
            </button>
          </div>

          {/* Privilege Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {permissionsList.map((perm) => {
              // Count users having this privilege
              const activeCount = usersList.filter((u) =>
                hasUserPrivilege(u, perm.id, permissionsList)
              ).length;

              return (
                <div
                  key={perm.id}
                  className="p-5 rounded-[12px] border border-[#e2e8f0] hover:border-[#119db0]/50 bg-white hover: transition space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-medium text-[#119db0] bg-[#119db0]/10 px-2 py-0.5 rounded">
                        {perm.category}
                      </span>
                      <h4 className="font-semibold text-sm text-[#1b2a3e] mt-1">{perm.name}</h4>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Edit Privilege */}
                      <button
                        onClick={() => {
                          setEditingPrivilege({ ...perm });
                          setIsEditPrivilegeModalOpen(true);
                        }}
                        disabled={!isAdmin}
                        className="p-1.5 rounded-[12px] border border-[#e2e8f0] text-[#475569] hover:bg-slate-100 hover:text-[#1b2a3e] transition cursor-pointer disabled:opacity-40"
                        title="Edit privilege details"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      {/* Remove Privilege */}
                      <button
                        onClick={() => setPrivilegeToDelete(perm)}
                        disabled={!isAdmin || permissionsList.length <= 1}
                        className="p-1.5 rounded-[12px] border border-red-200 text-red-500 hover:bg-red-50 transition cursor-pointer disabled:opacity-40"
                        title="Remove privilege feature from platform"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[#475569] leading-relaxed">{perm.description}</p>

                  <div className="pt-2 border-t border-[#e2e8f0] flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-medium text-[#64748b]">Defaults:</span>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded ${
                          perm.adminAllowed
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-[#64748b]'
                        }`}
                      >
                        Admin: {perm.adminAllowed ? 'Yes' : 'No'}
                      </span>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded ${
                          perm.financeAllowed
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-[#64748b]'
                        }`}
                      >
                        Finance: {perm.financeAllowed ? 'Yes' : 'No'}
                      </span>
                    </div>

                    <span className="text-[10px] font-medium text-[#475569]">
                      {activeCount} users have access
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: ROLE DECIDE (ROLE MATRIX)                          */}
      {/* ========================================================= */}
      {activeTab === 'role-matrix' && (
        <div className="hig-card p-5 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e2e8f0]">
            <div>
              <div className="flex items-center gap-2 text-[#119db0]">
                <Sliders className="w-5 h-5" />
                <h3 className="text-lg font-semibold text-[#1b2a3e]">Role Decide Baseline Matrix</h3>
              </div>
              <p className="text-xs text-[#475569] mt-0.5">
                Decide default access privileges for Admin and Finance roles. Individual user overrides take precedence over these rules.
              </p>
            </div>
          </div>

          {/* Matrix Table */}
          <div className="overflow-x-auto rounded-[12px] border border-[#e2e8f0]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#e2e8f0] text-[11px] font-semibold text-[#475569] uppercase tracking-wider">
                  <th className="py-3.5 px-4 w-2/5">Privilege Feature</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4 text-center bg-slate-100/70 border-x border-[#e2e8f0]">
                    <div className="flex items-center justify-center gap-1.5 text-[#1b2a3e] font-semibold">
                      <ShieldCheck className="w-4 h-4 text-[#119db0]" />
                      <span>Admin Baseline</span>
                    </div>
                  </th>
                  <th className="py-3.5 px-4 text-center">
                    <div className="flex items-center justify-center gap-1.5 text-emerald-700 font-semibold">
                      <User className="w-4 h-4 text-emerald-600" />
                      <span>Finance Baseline</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0] text-xs font-medium text-[#1b2a3e]">
                {permissionsList.map((perm) => (
                  <tr key={perm.id} className="hover:bg-[#f8fafc] transition">
                    <td className="py-4 px-4">
                      <p className="font-medium text-[#1b2a3e]">{perm.name}</p>
                      <p className="text-[11px] text-[#475569] mt-0.5">{perm.description}</p>
                    </td>

                    <td className="py-4 px-4">
                      <span className="inline-block bg-slate-100 text-[#475569] font-medium text-[10px] px-2.5 py-1 rounded-[12px] border border-[#e2e8f0]">
                        {perm.category}
                      </span>
                    </td>

                    {/* Admin Toggle */}
                    <td className="py-4 px-4 text-center bg-[#f8fafc]/40 border-x border-[#e2e8f0]">
                      <button
                        onClick={() => handleToggleRolePermission(perm.id, 'Admin')}
                        disabled={!isAdmin}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[9px] font-medium text-xs transition cursor-pointer ${
                          perm.adminAllowed
                            ? 'bg-[#1b2a3e] text-white '
                            : 'bg-slate-200 text-[#475569]'
                        } disabled:opacity-60 disabled:cursor-not-allowed`}
                      >
                        {perm.adminAllowed ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#5ec7d4]" />
                            <span>Allowed</span>
                          </>
                        ) : (
                          <>
                            <X className="w-3.5 h-3.5 text-red-400" />
                            <span>Restricted</span>
                          </>
                        )}
                      </button>
                    </td>

                    {/* Finance Toggle */}
                    <td className="py-4 px-4 text-center">
                      <button
                        onClick={() => handleToggleRolePermission(perm.id, 'Finance')}
                        disabled={!isAdmin}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[9px] font-medium text-xs transition cursor-pointer ${
                          perm.financeAllowed
                            ? 'bg-emerald-600 text-white '
                            : 'bg-slate-200 text-[#475569]'
                        } disabled:opacity-60 disabled:cursor-not-allowed`}
                      >
                        {perm.financeAllowed ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-white" />
                            <span>Allowed</span>
                          </>
                        ) : (
                          <>
                            <X className="w-3.5 h-3.5 text-red-400" />
                            <span>Restricted</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: CREATE USER (WITH OPTIONAL PRIVILEGE ASSIGNMENT) */}
      {/* ========================================================= */}
      {isCreateUserModalOpen && (
        <div className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-[9px] max-w-xl w-full p-6 shadow-lg border border-[#e2e8f0] relative space-y-5 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsCreateUserModalOpen(false)}
              className="absolute top-5 right-5 text-[#64748b] hover:text-[#475569] p-2 rounded-[9px] hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#f0f4f8] text-[#1b2a3e] flex items-center justify-center shrink-0">
                <UserPlus className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1b2a3e]">Create New User Account</h3>
                <p className="text-xs text-[#475569]">
                  Provision an Admin or Finance operator and set their initial privileges
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateUserSubmit} className="space-y-4 pt-1">
              {/* Full Name */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748b]" />
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rajesh Kumar"
                    value={createFullName}
                    onChange={(e) => setCreateFullName(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Email / Username */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">
                  Email ID / Username <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748b]" />
                  <input
                    type="email"
                    required
                    placeholder="e.g. rajesh.kumar@iserveu.in"
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Employee ID & Mobile */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#1b2a3e]">
                    Employee ID <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Contact className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748b]" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. EMP-1005"
                      value={createEmployeeId}
                      onChange={(e) => setCreateEmployeeId(e.target.value)}
                      className="w-full pl-10 pr-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#1b2a3e]">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748b]" />
                    <input
                      type="tel"
                      required
                      placeholder="e.g. +91 98765 43210"
                      value={createMobile}
                      onChange={(e) => setCreateMobile(e.target.value)}
                      className="w-full pl-10 pr-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                    />
                  </div>
                </div>
              </div>

              {/* Password */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">
                  Initial Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748b]" />
                  <input
                    type="text"
                    required
                    value={createPassword}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Role Selection & Title */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#1b2a3e]">Role</label>
                  <select
                    value={createRole}
                    onChange={(e) => {
                      const selected = e.target.value as UserRole;
                      setCreateRole(selected);
                      if (selected === 'Admin') {
                        setCreateTitle('System Administrator');
                        setCreateDepartment('Risk & Systems Admin');
                        setCreatePassword('admin@2026');
                      } else {
                        setCreateTitle('Finance Analyst');
                        setCreateDepartment('Finance Operations');
                        setCreatePassword('finance@2026');
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] font-medium text-[#1b2a3e] focus:outline-none transition"
                  >
                    <option value="Finance">Finance Role</option>
                    <option value="Admin">Admin Role</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#1b2a3e]">Title</label>
                  <input
                    type="text"
                    value={createTitle}
                    onChange={(e) => setCreateTitle(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Department */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">Department</label>
                <input
                  type="text"
                  value={createDepartment}
                  onChange={(e) => setCreateDepartment(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                />
              </div>

              {/* Privilege Assignment Section in Creation Form */}
              <div className="pt-2 border-t border-[#e2e8f0]">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-xs font-medium text-[#1b2a3e]">
                      Set Initial Privileges
                    </label>
                    <p className="text-[11px] text-[#475569]">
                      Configure custom privileges now or use standard {createRole} role defaults
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreateCustomPrivilegesMode(!createCustomPrivilegesMode)}
                    className={`px-3 py-1.5 rounded-[9px] text-xs font-medium transition cursor-pointer ${
                      createCustomPrivilegesMode
                        ? 'bg-[#119db0] text-white'
                        : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
                    }`}
                  >
                    {createCustomPrivilegesMode ? 'Customizing Privileges' : 'Use Role Defaults'}
                  </button>
                </div>

                {createCustomPrivilegesMode && (
                  <div className="mt-3 p-3 rounded-[12px] bg-[#f8fafc] border border-[#e2e8f0] space-y-2 max-h-56 overflow-y-auto">
                    <p className="text-[10px] font-medium text-[#475569] uppercase tracking-wider">
                      Select privileges to grant (+) or deny (-):
                    </p>
                    {permissionsList.map((perm) => {
                      const isAssigned =
                        perm.id in createInitialPrivileges
                          ? createInitialPrivileges[perm.id]
                          : createRole === 'Admin'
                          ? perm.adminAllowed
                          : perm.financeAllowed;

                      return (
                        <div
                          key={perm.id}
                          className="flex items-center justify-between p-2 rounded-[9px] bg-white border border-[#e2e8f0] text-xs"
                        >
                          <div>
                            <span className="font-medium text-[#1b2a3e]">{perm.name}</span>
                            <span className="text-[10px] text-[#64748b] ml-1.5 font-medium">
                              ({perm.category})
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setCreateInitialPrivileges((prev) => ({ ...prev, [perm.id]: true }))
                              }
                              className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                                isAssigned
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
                              }`}
                            >
                              + Add
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCreateInitialPrivileges((prev) => ({ ...prev, [perm.id]: false }))
                              }
                              className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                                !isAssigned
                                  ? 'bg-red-600 text-white'
                                  : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
                              }`}
                            >
                              - Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsCreateUserModalOpen(false)}
                  className="px-4 py-2.5 rounded-[9px] border border-[#cbd5e1] text-xs font-medium text-[#475569] hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-[9px] bg-[#119db0] hover:bg-[#0e8696] text-white text-xs font-medium  transition cursor-pointer"
                >
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: EDIT USER DETAILS                                */}
      {/* ========================================================= */}
      {isEditUserModalOpen && editingUser && (
        <div className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-[9px] max-w-lg w-full p-6 shadow-lg border border-[#e2e8f0] relative space-y-5">
            <button
              onClick={() => setIsEditUserModalOpen(false)}
              className="absolute top-5 right-5 text-[#64748b] hover:text-[#475569] p-2 rounded-[9px] hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#119db0]/10 text-[#119db0] flex items-center justify-center shrink-0">
                <Edit3 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1b2a3e]">Edit User Profile</h3>
                <p className="text-xs text-[#475569]">Update account info for {editingUser.name}</p>
              </div>
            </div>

            <form onSubmit={handleSaveEditUser} className="space-y-4 pt-1">
              {/* Full Name */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">Full Name</label>
                <input
                  type="text"
                  required
                  value={editingUser.name}
                  onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                />
              </div>

              {/* Email / Username */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">Email ID / Username</label>
                <input
                  type="email"
                  required
                  value={editingUser.username}
                  onChange={(e) => setEditingUser({ ...editingUser, username: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                />
              </div>

              {/* Employee ID & Mobile */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#1b2a3e]">Employee ID</label>
                  <input
                    type="text"
                    value={editingUser.employeeId || ''}
                    onChange={(e) => setEditingUser({ ...editingUser, employeeId: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#1b2a3e]">Mobile Number</label>
                  <input
                    type="tel"
                    value={editingUser.mobileNumber || ''}
                    onChange={(e) => setEditingUser({ ...editingUser, mobileNumber: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Role & Title */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#1b2a3e]">Role</label>
                  <select
                    value={editingUser.role}
                    onChange={(e) =>
                      setEditingUser({ ...editingUser, role: e.target.value as UserRole })
                    }
                    className="w-full px-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] font-medium text-[#1b2a3e] focus:outline-none transition"
                  >
                    <option value="Finance">Finance Role</option>
                    <option value="Admin">Admin Role</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#1b2a3e]">Title</label>
                  <input
                    type="text"
                    value={editingUser.title}
                    onChange={(e) => setEditingUser({ ...editingUser, title: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Department */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">Department</label>
                <input
                  type="text"
                  value={editingUser.department}
                  onChange={(e) => setEditingUser({ ...editingUser, department: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsEditUserModalOpen(false)}
                  className="px-4 py-2.5 rounded-[9px] border border-[#cbd5e1] text-xs font-medium text-[#475569] hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-[9px] bg-[#119db0] hover:bg-[#0e8696] text-white text-xs font-medium  transition cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: ADD NEW SYSTEM PRIVILEGE FEATURE                 */}
      {/* ========================================================= */}
      {isAddPrivilegeModalOpen && (
        <div className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-[9px] max-w-md w-full p-6 shadow-lg border border-[#e2e8f0] relative space-y-5">
            <button
              onClick={() => setIsAddPrivilegeModalOpen(false)}
              className="absolute top-5 right-5 text-[#64748b] hover:text-[#475569] p-2 rounded-[9px] hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#f0f4f8] text-[#1b2a3e] flex items-center justify-center shrink-0">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1b2a3e]">Add System Privilege</h3>
                <p className="text-xs text-[#475569]">Register a new capability rule in the platform</p>
              </div>
            </div>

            <form onSubmit={handleAddPrivilegeSubmit} className="space-y-4 pt-1">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">
                  Feature / Capability Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Force Mismatch Clearance"
                  value={newPrivName}
                  onChange={(e) => setNewPrivName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">Category</label>
                <select
                  value={newPrivCategory}
                  onChange={(e) => setNewPrivCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] font-medium text-[#1b2a3e] focus:outline-none transition"
                >
                  <option value="Reconciliation Operations">Reconciliation Operations</option>
                  <option value="User Administration">User Administration</option>
                  <option value="Reporting & Analytics">Reporting & Analytics</option>
                  <option value="Data Export">Data Export</option>
                  <option value="Risk Control">Risk Control</option>
                  <option value="Audit & Compliance">Audit & Compliance</option>
                  <option value="System Integrations">System Integrations</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">
                  Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="Describe what access this privilege feature grants..."
                  value={newPrivDescription}
                  onChange={(e) => setNewPrivDescription(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                />
              </div>

              {/* Default Role Access */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="p-3 rounded-[9px] border border-[#e2e8f0] bg-[#f8fafc] flex items-center justify-between cursor-pointer">
                  <span className="text-xs font-medium text-[#1b2a3e]">Admin Default</span>
                  <input
                    type="checkbox"
                    checked={newPrivAdminAllowed}
                    onChange={(e) => setNewPrivAdminAllowed(e.target.checked)}
                    className="w-4 h-4 text-[#119db0] rounded cursor-pointer"
                  />
                </label>

                <label className="p-3 rounded-[9px] border border-[#e2e8f0] bg-[#f8fafc] flex items-center justify-between cursor-pointer">
                  <span className="text-xs font-medium text-[#1b2a3e]">Finance Default</span>
                  <input
                    type="checkbox"
                    checked={newPrivFinanceAllowed}
                    onChange={(e) => setNewPrivFinanceAllowed(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddPrivilegeModalOpen(false)}
                  className="px-4 py-2.5 rounded-[9px] border border-[#cbd5e1] text-xs font-medium text-[#475569] hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-[9px] bg-[#119db0] hover:bg-[#0e8696] text-white text-xs font-medium  transition cursor-pointer"
                >
                  Add Privilege
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: EDIT SYSTEM PRIVILEGE FEATURE                    */}
      {/* ========================================================= */}
      {isEditPrivilegeModalOpen && editingPrivilege && (
        <div className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-[9px] max-w-md w-full p-6 shadow-lg border border-[#e2e8f0] relative space-y-5">
            <button
              onClick={() => setIsEditPrivilegeModalOpen(false)}
              className="absolute top-5 right-5 text-[#64748b] hover:text-[#475569] p-2 rounded-[9px] hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#119db0]/10 text-[#119db0] flex items-center justify-center shrink-0">
                <Edit3 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1b2a3e]">Edit System Privilege</h3>
                <p className="text-xs text-[#475569]">Update capability definition and defaults</p>
              </div>
            </div>

            <form onSubmit={handleSaveEditPrivilege} className="space-y-4 pt-1">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">Feature Name</label>
                <input
                  type="text"
                  required
                  value={editingPrivilege.name}
                  onChange={(e) =>
                    setEditingPrivilege({ ...editingPrivilege, name: e.target.value })
                  }
                  className="w-full px-4 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">Category</label>
                <select
                  value={editingPrivilege.category}
                  onChange={(e) =>
                    setEditingPrivilege({ ...editingPrivilege, category: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] font-medium text-[#1b2a3e] focus:outline-none transition"
                >
                  <option value="Reconciliation Operations">Reconciliation Operations</option>
                  <option value="User Administration">User Administration</option>
                  <option value="Reporting & Analytics">Reporting & Analytics</option>
                  <option value="Data Export">Data Export</option>
                  <option value="Risk Control">Risk Control</option>
                  <option value="Audit & Compliance">Audit & Compliance</option>
                  <option value="System Integrations">System Integrations</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#1b2a3e]">Description</label>
                <textarea
                  required
                  rows={2}
                  value={editingPrivilege.description}
                  onChange={(e) =>
                    setEditingPrivilege({ ...editingPrivilege, description: e.target.value })
                  }
                  className="w-full px-4 py-2.5 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="p-3 rounded-[9px] border border-[#e2e8f0] bg-[#f8fafc] flex items-center justify-between cursor-pointer">
                  <span className="text-xs font-medium text-[#1b2a3e]">Admin Default</span>
                  <input
                    type="checkbox"
                    checked={editingPrivilege.adminAllowed}
                    onChange={(e) =>
                      setEditingPrivilege({ ...editingPrivilege, adminAllowed: e.target.checked })
                    }
                    className="w-4 h-4 text-[#119db0] rounded cursor-pointer"
                  />
                </label>

                <label className="p-3 rounded-[9px] border border-[#e2e8f0] bg-[#f8fafc] flex items-center justify-between cursor-pointer">
                  <span className="text-xs font-medium text-[#1b2a3e]">Finance Default</span>
                  <input
                    type="checkbox"
                    checked={editingPrivilege.financeAllowed}
                    onChange={(e) =>
                      setEditingPrivilege({ ...editingPrivilege, financeAllowed: e.target.checked })
                    }
                    className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsEditPrivilegeModalOpen(false)}
                  className="px-4 py-2.5 rounded-[9px] border border-[#cbd5e1] text-xs font-medium text-[#475569] hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-[9px] bg-[#119db0] hover:bg-[#0e8696] text-white text-xs font-medium  transition cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 5: DELETE USER CONFIRMATION                         */}
      {/* ========================================================= */}
      {userToDelete && (
        <div className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-[9px] max-w-md w-full p-6 shadow-lg border border-[#e2e8f0] space-y-4">
            <div className="w-11 h-11 rounded-full bg-[#ef4444]/10 text-[#ef4444] flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-lg font-semibold text-[#1b2a3e]">Delete User Account</h3>
              <p className="text-xs text-[#475569]">
                Are you sure you want to permanently delete <strong className="text-[#1b2a3e]">{userToDelete.name}</strong> ({userToDelete.username})? This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setUserToDelete(null)}
                className="px-4 py-2 rounded-[9px] border border-[#cbd5e1] text-xs font-medium text-[#475569] hover:bg-slate-100 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDeleteUser}
                className="px-5 py-2 rounded-[9px] bg-red-600 hover:bg-red-700 text-white text-xs font-medium  transition cursor-pointer"
              >
                Yes, Delete User
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 6: DELETE SYSTEM PRIVILEGE CONFIRMATION             */}
      {/* ========================================================= */}
      {privilegeToDelete && (
        <div className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-[9px] max-w-md w-full p-6 shadow-lg border border-[#e2e8f0] space-y-4">
            <div className="w-11 h-11 rounded-full bg-[#ef4444]/10 text-[#ef4444] flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-lg font-semibold text-[#1b2a3e]">Remove Privilege Feature</h3>
              <p className="text-xs text-[#475569]">
                Are you sure you want to remove <strong className="text-[#1b2a3e]">{privilegeToDelete.name}</strong> from the platform? This will revoke this capability across all roles and user accounts.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setPrivilegeToDelete(null)}
                className="px-4 py-2 rounded-[9px] border border-[#cbd5e1] text-xs font-medium text-[#475569] hover:bg-slate-100 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDeletePrivilege}
                className="px-5 py-2 rounded-[9px] bg-red-600 hover:bg-red-700 text-white text-xs font-medium  transition cursor-pointer"
              >
                Yes, Remove Privilege
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
