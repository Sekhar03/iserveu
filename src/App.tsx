import React, { useState } from 'react';
import { UserSession, ModuleKey, BusinessVerticalId, Category, SubProduct, FileState, ReconRecord, ReconJob, AppUser, RolePermission, AuditLogEntry, AuditCategory, AuditSeverity, ExceptionCase } from './types';
import { CheckCircle2, X } from 'lucide-react';
import { LoginPortal } from './components/LoginPortal';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { SingleScreenRecon } from './components/SingleScreenRecon';
import { JobArchives } from './components/JobArchives';
import { CaseManager } from './components/CaseManager';
import { UserManagement } from './components/UserManagement';
import { AuditTrail } from './components/AuditTrail';
import { INITIAL_JOB_ARCHIVES } from './data/mockArchives';
import { INITIAL_USERS, INITIAL_ROLE_PERMISSIONS } from './data/initialUsers';
import { INITIAL_AUDIT_LOGS } from './data/mockAuditLogs';
import { buildCasesFromJob, buildInitialCases } from './utils/caseBuilder';

export default function App() {
  // Registered Users State (Admin can add new Finance users)
  const [usersList, setUsersList] = useState<AppUser[]>(INITIAL_USERS);
  const [permissionsList, setPermissionsList] = useState<RolePermission[]>(INITIAL_ROLE_PERMISSIONS);

  // Authentication State
  const [userSession, setUserSession] = useState<UserSession>({
    username: '',
    name: '',
    role: 'Admin',
    title: '',
    isLoggedIn: false
  });

  // Sidebar & Module State
  const [activeModule, setActiveModule] = useState<ModuleKey>('product-recon');
  const [activeVertical, setActiveVertical] = useState<BusinessVerticalId>('acquiring');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);

  const handleSelectVertical = (vertId: BusinessVerticalId) => {
    setActiveVertical(vertId);
    setActiveModule('product-recon');
  };

  // Active Reconciliation State
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [selectedSubProduct, setSelectedSubProduct] = useState<SubProduct | null>(null);
  const [targetDate, setTargetDate] = useState<string>('2026-07-28');
  const [targetCycle, setTargetCycle] = useState<string>('Cycle 1 (00:00 - 03:00 Window)');
  const [collectedFiles, setCollectedFiles] = useState<FileState[]>([]);

  // Generated Dataset State
  const [matchedRecords, setMatchedRecords] = useState<ReconRecord[]>([]);
  const [mismatchedRecords, setMismatchedRecords] = useState<ReconRecord[]>([]);
  const [currentJob, setCurrentJob] = useState<ReconJob | null>(null);

  // Job Archives State
  const [jobArchives, setJobArchives] = useState<ReconJob[]>(INITIAL_JOB_ARCHIVES);

  // Exception Case Manager State
  const [exceptionCases, setExceptionCases] = useState<ExceptionCase[]>(() =>
    buildInitialCases(INITIAL_JOB_ARCHIVES, INITIAL_USERS)
  );
  const [caseManagerJobFilter, setCaseManagerJobFilter] = useState<string>('All');

  // Initiation Modal
  const [showInitiationModal, setShowInitiationModal] = useState<boolean>(false);

  // Audit Trail Logs State
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_LOGS);

  const logAuditEvent = (
    action: string,
    module: AuditCategory,
    details: string,
    targetResource: string,
    severity: AuditSeverity = 'INFO',
    metadata?: Record<string, any>
  ) => {
    const newEntry: AuditLogEntry = {
      id: `AUD-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      timestamp: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
      actor: {
        userId: userSession.id || 'user-curr',
        name: userSession.name || 'Admin Operator',
        email: userSession.username || 'admin@iserveu.in',
        role: userSession.role,
        ipAddress: '192.168.1.104'
      },
      module,
      action,
      severity,
      status: severity === 'CRITICAL' ? 'FLAGGED' : 'SUCCESS',
      targetResource,
      details,
      metadata
    };
    setAuditLogs((prev) => [newEntry, ...prev]);
  };

  const handleAddAuditLog = (entry: AuditLogEntry) => {
    setAuditLogs((prev) => [entry, ...prev]);
  };

  // User & Permission Management Handlers
  const handleAddUser = (newUser: AppUser) => {
    setUsersList((prev) => [newUser, ...prev]);
    logAuditEvent(
      'USER_CREATED',
      'User & IAM',
      `Created new user account "${newUser.name}" (${newUser.role}) in department ${newUser.department}.`,
      `User: ${newUser.name} (${newUser.employeeId || newUser.username})`,
      'SUCCESS',
      {
        email: newUser.username,
        role: newUser.role,
        department: newUser.department,
        employeeId: newUser.employeeId
      }
    );
  };

  const handleUpdateUser = (updatedUser: AppUser) => {
    setUsersList((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    if (userSession.username.toLowerCase() === updatedUser.username.toLowerCase()) {
      setUserSession((prev) => ({
        ...prev,
        name: updatedUser.name,
        role: updatedUser.role,
        title: updatedUser.title
      }));
    }
    logAuditEvent(
      'USER_UPDATED',
      'User & IAM',
      `Updated user profile details for "${updatedUser.name}".`,
      `User: ${updatedUser.name} (${updatedUser.employeeId || updatedUser.username})`,
      'INFO',
      {
        role: updatedUser.role,
        title: updatedUser.title,
        department: updatedUser.department
      }
    );
  };

  const handleUpdateUserStatus = (userId: string, newStatus: 'Active' | 'Inactive') => {
    const targetUser = usersList.find((u) => u.id === userId);
    setUsersList((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, status: newStatus } : u))
    );
    logAuditEvent(
      'USER_STATUS_TOGGLED',
      'User & IAM',
      `Changed user account status to "${newStatus}" for ${targetUser?.name || userId}.`,
      `User: ${targetUser?.name || userId}`,
      newStatus === 'Inactive' ? 'WARNING' : 'SUCCESS',
      {
        targetUserId: userId,
        newStatus,
        previousStatus: targetUser?.status
      }
    );
  };

  const handleUpdateUserPrivileges = (userId: string, userPrivileges: Record<string, boolean>) => {
    const targetUser = usersList.find((u) => u.id === userId);
    setUsersList((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, userPrivileges } : u))
    );
    // If updating current user's session privileges:
    if (targetUser && targetUser.username.toLowerCase() === userSession.username.toLowerCase()) {
      setUserSession((prev) => ({
        ...prev,
        userPrivileges
      }));
    }
    const overrideCount = Object.keys(userPrivileges).length;
    logAuditEvent(
      'USER_PRIVILEGES_MODIFIED',
      'Privilege & Security',
      `Updated custom privilege overrides (${overrideCount} active) for ${targetUser?.name || userId}.`,
      `User: ${targetUser?.name || userId}`,
      'SUCCESS',
      {
        targetUserId: userId,
        overridesCount: overrideCount,
        overrides: userPrivileges
      }
    );
  };

  const handleDeleteUser = (userId: string) => {
    const targetUser = usersList.find((u) => u.id === userId);
    setUsersList((prev) => prev.filter((u) => u.id !== userId));
    logAuditEvent(
      'USER_DELETED',
      'User & IAM',
      `Permanently deleted user account "${targetUser?.name || userId}" from the platform.`,
      `User: ${targetUser?.name || userId}`,
      'WARNING',
      {
        deletedUserId: userId,
        email: targetUser?.username,
        role: targetUser?.role
      }
    );
  };

  const handleUpdatePermissions = (updatedPerms: RolePermission[]) => {
    setPermissionsList(updatedPerms);
    logAuditEvent(
      'ROLE_BASELINE_UPDATED',
      'Privilege & Security',
      'Modified Role Decide permission baseline matrix across Admin and Finance roles.',
      'Role Matrix Configuration',
      'WARNING',
      { totalPermissions: updatedPerms.length }
    );
  };

  const handleAddPermission = (newPerm: RolePermission) => {
    setPermissionsList((prev) => [...prev, newPerm]);
    logAuditEvent(
      'SYSTEM_PRIVILEGE_ADDED',
      'Privilege & Security',
      `Added new system privilege capability "${newPerm.name}" in category ${newPerm.category}.`,
      `Privilege: ${newPerm.name}`,
      'SUCCESS',
      {
        privilegeId: newPerm.id,
        category: newPerm.category,
        adminAllowed: newPerm.adminAllowed,
        financeAllowed: newPerm.financeAllowed
      }
    );
  };

  const handleUpdatePermission = (updatedPerm: RolePermission) => {
    setPermissionsList((prev) =>
      prev.map((p) => (p.id === updatedPerm.id ? updatedPerm : p))
    );
    logAuditEvent(
      'SYSTEM_PRIVILEGE_MODIFIED',
      'Privilege & Security',
      `Modified system privilege configuration for "${updatedPerm.name}".`,
      `Privilege: ${updatedPerm.name}`,
      'INFO',
      {
        privilegeId: updatedPerm.id,
        adminAllowed: updatedPerm.adminAllowed,
        financeAllowed: updatedPerm.financeAllowed
      }
    );
  };

  const handleDeletePermission = (permId: string) => {
    const targetPerm = permissionsList.find((p) => p.id === permId);
    setPermissionsList((prev) => prev.filter((p) => p.id !== permId));
    // Clean up user overrides referencing this deleted privilege
    setUsersList((prev) =>
      prev.map((u) => {
        if (!u.userPrivileges || !(permId in u.userPrivileges)) return u;
        const nextOverrides = { ...u.userPrivileges };
        delete nextOverrides[permId];
        return { ...u, userPrivileges: nextOverrides };
      })
    );
    logAuditEvent(
      'SYSTEM_PRIVILEGE_REMOVED',
      'Privilege & Security',
      `Removed privilege capability "${targetPerm?.name || permId}" from platform and cleaned user overrides.`,
      `Privilege: ${targetPerm?.name || permId}`,
      'WARNING',
      { deletedPermId: permId }
    );
  };

  // Handle Login
  const handleLoginSuccess = (session: UserSession) => {
    setUserSession(session);
    setActiveModule('product-recon');
  };

  // Handle Logout
  const handleLogout = () => {
    setUserSession({
      username: '',
      name: '',
      role: 'Admin',
      title: '',
      isLoggedIn: false
    });
  };

  // Single-Screen Reconciliation Handler
  const handleReconciliationInitiated = (
    subProduct: SubProduct,
    category: Category,
    date: string,
    cycle: string,
    files: FileState[],
    matched: ReconRecord[],
    mismatched: ReconRecord[],
    job: ReconJob
  ) => {
    setSelectedSubProduct(subProduct);
    setSelectedCategory(category);
    setTargetDate(date);
    setTargetCycle(cycle);
    setCollectedFiles(files);
    setMatchedRecords(matched);
    setMismatchedRecords(mismatched);
    setCurrentJob(job);

    // Save job into archives
    setJobArchives((prev) => {
      if (prev.some((j) => j.id === job.id)) return prev;
      return [job, ...prev];
    });

    // Auto-create exception cases from mismatched records (status derived from mismatch rule)
    const newCases = buildCasesFromJob(job, usersList, {
      maxPerJob: 15,
      seedOffset: exceptionCases.length,
    });
    if (newCases.length > 0) {
      setExceptionCases((prev) => [...newCases, ...prev]);
    }

    logAuditEvent(
      'RECON_JOB_INITIATED',
      'Reconciliation Engine',
      `Initiated transaction matching for ${subProduct.name} (${date} — ${cycle}): ${matched.length} matched, ${mismatched.length} discrepancies.`,
      `Job: ${job.id} (${subProduct.name})`,
      'SUCCESS',
      {
        jobId: job.id,
        category: category.name,
        date,
        cycle,
        totalRecords: job.totalRecords,
        matchedCount: matched.length,
        mismatchedCount: mismatched.length,
        matchRatePct: `${job.matchRate}%`
      }
    );

    setShowInitiationModal(true);
  };

  // Reset to Product Recon view
  const handleStartNewReconFromReport = () => {
    setActiveModule('product-recon');
  };

  // Case Manager handlers (syncs updated Switch & Middleware back to mismatch records in jobArchives)
  const handleUpdateCase = (
    caseId: string,
    updates: Partial<ExceptionCase>,
    auditAction?: string,
    auditDetail?: string,
    auditMetadata?: Record<string, any>
  ) => {
    const targetCase = exceptionCases.find((c) => c.caseId === caseId);
    setExceptionCases((prev) =>
      prev.map((c) => (c.caseId === caseId ? { ...c, ...updates } : c))
    );

    if (
      targetCase &&
      (updates.switchStatus !== undefined ||
        updates.middlewareStatus !== undefined ||
        updates.recommendedAction !== undefined)
    ) {
      setJobArchives((prev) =>
        prev.map((job) => {
          if (job.id !== targetCase.jobId) return job;
          return {
            ...job,
            mismatchedData: job.mismatchedData.map((rec) => {
              if (rec.txnId !== targetCase.txnId) return rec;
              return {
                ...rec,
                switchStatus: updates.switchStatus ?? rec.switchStatus,
                middlewareStatus: updates.middlewareStatus ?? rec.middlewareStatus,
                actionToBeTaken: updates.recommendedAction ?? rec.actionToBeTaken,
                discrepancyReason: updates.recommendedAction ?? rec.discrepancyReason,
              };
            }),
          };
        })
      );
    }

    if (auditAction && auditDetail) {
      logAuditEvent(
        auditAction,
        'Discrepancy Handling',
        auditDetail,
        `Case: ${caseId}`,
        auditAction.includes('CLOSED') || auditAction.includes('RAISED') || auditAction.includes('UPDATED')
          ? 'SUCCESS'
          : 'INFO',
        auditMetadata
      );
    }
  };

  const handleBulkUpdateCases = (
    caseIds: string[],
    updates: Partial<ExceptionCase>,
    auditDetail: string,
    auditMetadata?: Record<string, any>
  ) => {
    const idSet = new Set(caseIds);
    setExceptionCases((prev) =>
      prev.map((c) => (idSet.has(c.caseId) ? { ...c, ...updates } : c))
    );
    logAuditEvent(
      'CASES_BULK_UPDATED',
      'Discrepancy Handling',
      auditDetail,
      `${caseIds.length} Exception Cases`,
      updates.status === 'Closed' ? 'SUCCESS' : 'INFO',
      {
        count: caseIds.length,
        updates: { status: updates.status },
        ...auditMetadata,
      }
    );
  };

  const handleImportCases = (newCases: ExceptionCase[], fileName: string) => {
    setExceptionCases((prev) => [...newCases, ...prev]);
    logAuditEvent(
      'MISMATCH_FILE_IMPORTED',
      'Discrepancy Handling',
      `Imported ${newCases.length} mismatch exception case(s) from "${fileName}" into Case Manager.`,
      `File: ${fileName}`,
      'SUCCESS',
      { fileName, importedCount: newCases.length }
    );
  };

  const openCasesCount = exceptionCases.filter((c) => c.status !== 'Closed').length;

  // Render Login Portal if not logged in
  if (!userSession.isLoggedIn) {
    return <LoginPortal usersList={usersList} onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-[#f0f4f8] text-[#1b2a3e] flex flex-col">
      {/* Unified Frosted Toolbar */}
      <Header
        activeModule={activeModule}
        userSession={userSession}
        onLogout={handleLogout}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
      />

      <div className="flex-1 flex min-w-0">
        {/* Light macOS Sidebar */}
        <Sidebar
          activeModule={activeModule}
          onSelectModule={(mod) => {
            if (mod === 'case-manager') setCaseManagerJobFilter('All');
            setActiveModule(mod);
          }}
          activeVertical={activeVertical}
          onSelectVertical={handleSelectVertical}
          userSession={userSession}
          onLogout={handleLogout}
          isOpen={isSidebarOpen}
          openCasesCount={openCasesCount}
        />

        {/* Workspace */}
        <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          <main className="px-6 py-7 sm:px-8 sm:py-8 max-w-[1220px] mx-auto w-full">
            {activeModule === 'product-recon' && (
              <SingleScreenRecon
                onReconciliationInitiated={handleReconciliationInitiated}
                initialVertical={activeVertical}
                initialCategoryId={activeVertical === 'acquiring' ? 'upi' : activeVertical === 'issuing' ? 'imps' : activeVertical === 'bbps' ? 'bbps' : 'aeps'}
                initialSubProductId={activeVertical === 'acquiring' ? 'nsdlpaupi' : activeVertical === 'issuing' ? 'nsdlimps' : activeVertical === 'bbps' ? 'bbpscou' : 'aadharpay'}
                initialDate="2026-07-28"
                initialCycle="Cycle 1 (00:00 - 03:00 Window)"
              />
            )}

            {activeModule === 'job-archives' && (
              <JobArchives
                jobs={jobArchives}
                onStartNewRecon={handleStartNewReconFromReport}
                onOpenCaseManager={
                  userSession.role === 'Finance'
                    ? (jobId) => {
                        setCaseManagerJobFilter(jobId);
                        setActiveModule('case-manager');
                      }
                    : undefined
                }
              />
            )}

            {activeModule === 'case-manager' && userSession.role === 'Finance' && (
              <CaseManager
                key={caseManagerJobFilter}
                cases={exceptionCases}
                usersList={usersList}
                userSession={userSession}
                initialJobFilter={caseManagerJobFilter}
                onUpdateCase={handleUpdateCase}
                onBulkUpdateCases={handleBulkUpdateCases}
                onImportCases={handleImportCases}
              />
            )}

            {(activeModule === 'user-management' || activeModule === 'admin-settings') && (
              <UserManagement
                usersList={usersList}
                onAddUser={handleAddUser}
                onUpdateUser={handleUpdateUser}
                onUpdateUserStatus={handleUpdateUserStatus}
                onUpdateUserPrivileges={handleUpdateUserPrivileges}
                onDeleteUser={handleDeleteUser}
                permissionsList={permissionsList}
                onUpdatePermissions={handleUpdatePermissions}
                onAddPermission={handleAddPermission}
                onUpdatePermission={handleUpdatePermission}
                onDeletePermission={handleDeletePermission}
                userSession={userSession}
              />
            )}

            {activeModule === 'audit-trail' && userSession.role === 'Admin' && (
              <AuditTrail
                logs={auditLogs}
                onAddAuditLog={handleAddAuditLog}
                userSession={userSession}
              />
            )}
          </main>
        </div>
      </div>

      {/* Reconciliation Initiated Sheet */}
      {showInitiationModal && selectedSubProduct && (
        <div className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="hig-sheet p-6 max-w-[400px] w-full relative space-y-5">
            <button
              onClick={() => setShowInitiationModal(false)}
              className="absolute top-4 right-4 text-[#64748b] hover:text-[#1b2a3e] w-7 h-7 rounded-full hover:bg-[#f0f4f8] flex items-center justify-center transition cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center text-center pt-2 space-y-2.5">
              <div className="w-11 h-11 rounded-full bg-[#851419]/10 text-[#851419] flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-[17px] font-semibold text-[#1b2a3e] tracking-[-0.02em]">
                  Reconciliation Initiated
                </h3>
                <p className="text-[13px] text-[#475569] leading-relaxed">
                  Queued for <span className="font-medium text-[#1b2a3e]">{selectedSubProduct.name}</span>
                  {selectedSubProduct.description ? ` (${selectedSubProduct.description})` : ''}.
                </p>
              </div>
            </div>

            <div className="rounded-[12px] bg-[#f0f4f8] divide-y divide-[#e2e8f0] text-[13px] tabular-nums">
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-[#475569]">Business Date</span>
                <span className="font-medium text-[#1b2a3e]">{targetDate}</span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-[#475569]">Settlement Cycle</span>
                <span className="font-medium text-[#1b2a3e] truncate ml-4">{targetCycle}</span>
              </div>
              {currentJob && (
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-[#475569]">Job Reference</span>
                  <span className="font-mono text-[12px] font-medium text-[#1b2a3e]">{currentJob.id}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                onClick={() => setShowInitiationModal(false)}
                className="py-2 px-4 rounded-[9px] bg-[#851419] hover:bg-[#721115] text-white font-medium text-[13px] transition cursor-pointer"
              >
                New Run
              </button>
              <button
                onClick={() => {
                  setShowInitiationModal(false);
                  setActiveModule('job-archives');
                }}
                className="py-2 px-4 rounded-[9px] bg-[#1b2a3e] hover:bg-[#0f172a] text-white font-medium text-[13px] transition cursor-pointer"
              >
                View Reports
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
