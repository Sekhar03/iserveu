import React, { useState } from 'react';
import { Layers, History, ChevronDown, ChevronRight, Users, ClipboardList, Briefcase } from 'lucide-react';
import { ModuleKey, UserSession, BusinessVerticalId } from '../types';
import { BUSINESS_VERTICALS } from '../data/categoriesAndSubProducts';

interface SidebarProps {
  activeModule: ModuleKey;
  onSelectModule: (module: ModuleKey) => void;
  activeVertical: BusinessVerticalId;
  onSelectVertical: (verticalId: BusinessVerticalId) => void;
  userSession: UserSession;
  onLogout: () => void;
  isOpen?: boolean;
  openCasesCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelectModule,
  activeVertical,
  onSelectVertical,
  userSession,
  isOpen = true,
  openCasesCount = 0,
}) => {
  const [isProductReconExpanded, setIsProductReconExpanded] = useState<boolean>(true);

  const handleProductReconClick = () => {
    onSelectModule('product-recon');
    setIsProductReconExpanded(!isProductReconExpanded);
  };

  return (
    <aside
      className={`${
        isOpen ? 'w-[244px] min-w-[244px]' : 'hidden'
      } bg-[#1b2a3e] text-white flex flex-col justify-between h-[calc(100vh-58px)] sticky top-[58px] border-r border-[#253650] z-20 overflow-y-auto`}
    >
      <div className="p-3.5 space-y-5">
        {/* Operator Summary */}
        <div className="px-2.5 pt-2 pb-3 border-b border-[#253650]">
          <p className="text-[11px] font-medium text-slate-400">
            {userSession.role} Console
          </p>
          <p className="text-[13.5px] font-semibold text-white truncate mt-0.5">
            {userSession.name || userSession.title || 'System Operator'}
          </p>
        </div>

        {/* Navigation */}
        <nav className="space-y-1">
          <div className="px-2.5 pb-1 text-[11px] font-medium text-slate-400">
            Reconciliation Modules
          </div>

          {/* Product Recon */}
          <div>
            <button
              type="button"
              onClick={handleProductReconClick}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-[13px] transition cursor-pointer ${
                activeModule === 'product-recon'
                  ? 'bg-[#119db0] text-white font-medium'
                  : 'text-slate-300 hover:bg-[#253650] hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Layers className={`w-[16px] h-[16px] ${activeModule === 'product-recon' ? 'text-white' : 'text-[#23c5da]'}`} />
                <span>Product Recon</span>
              </div>
              {isProductReconExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-200" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>

            {isProductReconExpanded && (
              <div className="mt-1 ml-5 pl-2.5 border-l border-[#253650] space-y-0.5 py-0.5">
                {BUSINESS_VERTICALS.map((vert) => {
                  const isSubActive = activeModule === 'product-recon' && activeVertical === vert.id;
                  return (
                    <button
                      key={vert.id}
                      type="button"
                      onClick={() => onSelectVertical(vert.id)}
                      className={`w-full text-left px-3 py-1.5 rounded-[8px] text-[12.5px] transition cursor-pointer ${
                        isSubActive
                          ? 'bg-[#23c5da]/20 text-[#23c5da] font-medium'
                          : 'text-slate-300 hover:bg-[#253650]/80 hover:text-white'
                      }`}
                    >
                      {vert.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Reports */}
          <button
            type="button"
            onClick={() => onSelectModule('job-archives')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13px] transition cursor-pointer ${
              activeModule === 'job-archives'
                ? 'bg-[#119db0] text-white font-medium'
                : 'text-slate-300 hover:bg-[#253650] hover:text-white'
            }`}
          >
            <History className={`w-[16px] h-[16px] ${activeModule === 'job-archives' ? 'text-white' : 'text-[#23c5da]'}`} />
            <span>Report</span>
          </button>

          {/* Case Manager (Finance only) */}
          {userSession.role === 'Finance' && (
            <button
              type="button"
              onClick={() => onSelectModule('case-manager')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-[13px] transition cursor-pointer ${
                activeModule === 'case-manager'
                  ? 'bg-[#119db0] text-white font-medium'
                  : 'text-slate-300 hover:bg-[#253650] hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Briefcase className={`w-[16px] h-[16px] ${activeModule === 'case-manager' ? 'text-white' : 'text-[#23c5da]'}`} />
                <span>Case Manager</span>
              </div>
              {openCasesCount > 0 && (
                <span
                  className={`text-[11px] font-medium tabular-nums ${
                    activeModule === 'case-manager' ? 'text-white/90' : 'text-slate-400'
                  }`}
                >
                  {openCasesCount}
                </span>
              )}
            </button>
          )}

          {/* User Management */}
          {(userSession.role === 'Admin' || userSession.userPrivileges?.['perm-001'] || userSession.userPrivileges?.['perm-002']) && (
            <button
              type="button"
              onClick={() => onSelectModule('user-management')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13px] transition cursor-pointer ${
                activeModule === 'user-management' || activeModule === 'admin-settings'
                  ? 'bg-[#119db0] text-white font-medium'
                  : 'text-slate-300 hover:bg-[#253650] hover:text-white'
              }`}
            >
              <Users
                className={`w-[16px] h-[16px] ${
                  activeModule === 'user-management' || activeModule === 'admin-settings'
                    ? 'text-white'
                    : 'text-[#23c5da]'
                }`}
              />
              <span>User Management</span>
            </button>
          )}

          {/* Audit Trail (Admin only) */}
          {userSession.role === 'Admin' && (
            <button
              type="button"
              onClick={() => onSelectModule('audit-trail')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13px] transition cursor-pointer ${
                activeModule === 'audit-trail'
                  ? 'bg-[#119db0] text-white font-medium'
                  : 'text-slate-300 hover:bg-[#253650] hover:text-white'
              }`}
            >
              <ClipboardList className={`w-[16px] h-[16px] ${activeModule === 'audit-trail' ? 'text-white' : 'text-[#23c5da]'}`} />
              <span>Audit Trail</span>
            </button>
          )}
        </nav>
      </div>

      <div className="px-5 py-3.5 border-t border-[#253650] bg-[#152233]/60 text-[11px] text-slate-400">
        NSDL Payments Bank · iServeU
      </div>
    </aside>
  );
};
