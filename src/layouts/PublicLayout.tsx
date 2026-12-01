import React, { useEffect, useRef } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LogIn, UserPlus } from 'lucide-react';
import { withNext } from '../lib/returnTo';

/**
 * Shell for visitors who are not signed in: the public internship list and
 * details. Signing in or creating an account from here brings the visitor back
 * to the page they were on. Signed-in students get the normal DashboardLayout
 * for the same pages (see OpenLayout in App.tsx).
 */
export const PublicLayout: React.FC = () => {
  const location = useLocation();
  const here = location.pathname + location.search;
  // #root is fixed-height with overflow hidden (index.css, for the dashboard
  // layout), so the page cannot scroll the window: this box scrolls instead.
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div ref={scrollRef} className="fixed inset-0 overflow-y-auto bg-zinc-50 flex flex-col">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-zinc-200">
        <div className="mx-auto max-w-7xl h-16 px-4 md:px-6 lg:px-8 flex items-center justify-between gap-3">
          <Link to="/internships" className="flex items-center min-w-0" aria-label="Internships">
            <img src="/parul-university-logo.svg" alt="Parul University — NAAC A++" className="h-7 sm:h-9 w-auto" />
          </Link>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Link
              to={withNext('/login', here)}
              className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-4 whitespace-nowrap rounded-lg border border-zinc-200 bg-white text-sm font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors"
            >
              <LogIn size={15} className="hidden sm:block" />
              Sign in
            </Link>
            <Link
              to={withNext('/register', here)}
              className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-4 whitespace-nowrap rounded-lg bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              <UserPlus size={15} className="hidden sm:block" />
              <span className="hidden sm:inline">Create account</span>
              <span className="sm:hidden">Sign up</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 shrink-0">
        <div className="mx-auto max-w-7xl p-4 md:p-6 lg:p-8">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            <Outlet />
          </motion.div>
        </div>
      </main>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 md:px-6 lg:px-8 py-4 text-xs text-zinc-400 text-center">
          Parul University · Internship Cell
        </div>
      </footer>
    </div>
  );
};
