import React, { useState, useRef, useEffect } from 'react';
import { LogOut, KeyRound, ChevronDown, CheckCircle2, Mail, X, Wallet, PanelLeft } from 'lucide-react';
import { ModuleKey, UserSession } from '../types';

interface HeaderProps {
  activeModule: ModuleKey;
  userSession: UserSession;
  onLogout: () => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeModule,
  userSession,
  onLogout,
  isSidebarOpen = true,
  onToggleSidebar
}) => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState(userSession.username || 'admin@iserveu.in');
  const [resetSent, setResetSent] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  const titles: Record<ModuleKey, string> = {
    'product-recon': 'Product Reconciliation',
    'job-archives': 'Reports',
    'case-manager': 'Case Manager',
    'admin-settings': 'User Management',
    'user-management': 'User Management',
    'audit-trail': 'Audit Trail',
  };

  const getInitials = () => {
    if (userSession.name) {
      return userSession.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();
    }
    return userSession.role === 'Admin' ? 'AD' : 'FN';
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSendReset = (e: React.FormEvent) => {
    e.preventDefault();
    setResetSent(true);
    setTimeout(() => {
      setResetSent(false);
      setIsForgotModalOpen(false);
      setIsProfileOpen(false);
    }, 2000);
  };

  return (
    <>
      <header className="h-[58px] bg-white/80 backdrop-blur-xl border-b border-[#e2e8f0] px-4 sm:px-5 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          {onToggleSidebar && (
            <button
              onClick={onToggleSidebar}
              className="w-8 h-8 rounded-[8px] hover:bg-[#f0f4f8] text-[#475569] hover:text-[#1b2a3e] transition flex items-center justify-center cursor-pointer shrink-0"
              title={isSidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
              aria-label={isSidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
            >
              <PanelLeft className="w-[17px] h-[17px]" />
            </button>
          )}

          <img
            src="/nsdl_iserveu_header_logo.svg"
            alt="NSDL Payments Bank | iServeU"
            className="h-[26px] sm:h-[28px] w-auto object-contain shrink-0"
          />

          <div className="h-4 w-px bg-black/[0.1] hidden md:block shrink-0 mx-0.5" />

          <span className="text-[13px] font-medium text-[#475569] truncate hidden md:block">
            {titles[activeModule]}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f0f4f8] text-[#475569] text-[12px] tabular-nums">
            <Wallet className="w-3.5 h-3.5 text-[#64748b]" />
            <span>Wallet</span>
            <span className="font-semibold text-[#1b2a3e]">₹ 0</span>
          </div>

          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full hover:bg-[#f0f4f8] transition cursor-pointer"
            >
              <div className="w-7 h-7 rounded-full bg-[#1b2a3e] text-white font-medium text-[11px] flex items-center justify-center shrink-0">
                {getInitials()}
              </div>

              <span className="text-[13px] font-medium text-[#1b2a3e] hidden sm:block">
                {userSession.name || userSession.title || 'User'}
              </span>

              <ChevronDown className={`w-3.5 h-3.5 text-[#64748b] transition-transform duration-150 ${isProfileOpen ? 'rotate-180' : ''}`} />
            </button>

            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-60 bg-white/95 backdrop-blur-xl rounded-[14px] shadow-[0_12px_32px_rgba(0,0,0,0.12),0_2px_6px_rgba(0,0,0,0.06)] border border-[#e2e8f0] py-1.5 z-50">
                <div className="px-3.5 py-2.5 border-b border-[#e2e8f0]">
                  <p className="text-[13px] font-semibold text-[#1b2a3e] truncate">
                    {userSession.name || userSession.title}
                  </p>
                  <p className="text-[12px] text-[#475569] truncate mt-0.5">
                    {userSession.username || 'admin@iserveu.in'}
                  </p>
                  <span className="inline-block mt-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#f0f4f8] text-[#475569]">
                    {userSession.title || 'Operator'} · {userSession.role || 'Admin'}
                  </span>
                </div>

                <div className="p-1.5 space-y-0.5">
                  <button
                    onClick={() => setIsForgotModalOpen(true)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[8px] text-[13px] text-[#1b2a3e] hover:bg-[#f0f4f8] transition cursor-pointer text-left"
                  >
                    <KeyRound className="w-4 h-4 text-[#475569]" />
                    <span>Reset Password</span>
                  </button>

                  <button
                    onClick={() => {
                      setIsProfileOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[8px] text-[13px] text-[#ef4444] hover:bg-[#ef4444]/[0.07] transition cursor-pointer text-left"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Reset Password Sheet */}
      {isForgotModalOpen && (
        <div className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="hig-sheet max-w-[400px] w-full p-6 relative">
            <button
              onClick={() => setIsForgotModalOpen(false)}
              className="absolute top-4 right-4 text-[#64748b] hover:text-[#1b2a3e] w-7 h-7 rounded-full hover:bg-[#f0f4f8] flex items-center justify-center transition cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="mb-5 pr-6">
              <h3 className="text-[17px] font-semibold text-[#1b2a3e] tracking-[-0.02em]">
                Reset Password
              </h3>
              <p className="text-[13px] text-[#475569] mt-1">
                We will send a secure reset link to your registered email.
              </p>
            </div>

            {resetSent ? (
              <div className="p-4 rounded-[12px] bg-[#10b981]/[0.08] flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#10b981] mt-0.5 shrink-0" />
                <div className="text-[13px] text-[#1b2a3e]">
                  <p className="font-medium">Reset link sent</p>
                  <p className="text-[#475569] mt-0.5">
                    Check your inbox at <span className="font-medium text-[#1b2a3e]">{resetEmail}</span>.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendReset} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-[12px] font-medium text-[#475569]">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                    <input
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      required
                      className="w-full pl-9 pr-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsForgotModalOpen(false)}
                    className="py-2 rounded-[9px] bg-[#e2e8f0] hover:bg-[#cbd5e1] text-[13px] font-medium text-[#1b2a3e] transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 rounded-[9px] bg-[#119db0] hover:bg-[#0e8696] text-white text-[13px] font-medium transition cursor-pointer"
                  >
                    Send Link
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};
