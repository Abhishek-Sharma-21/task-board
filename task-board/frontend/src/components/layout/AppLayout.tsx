import { useCallback, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { MainContent } from './MainContent';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const closeMobileSidebar = useCallback(
    () => setMobileSidebarOpen(false),
    [],
  );

  useEffect(() => {
    if (!mobileSidebarOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMobileSidebar();
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [closeMobileSidebar, mobileSidebarOpen]);

  return (
    <div className="app">
      <Sidebar mobileOpen={mobileSidebarOpen} onClose={closeMobileSidebar} />
      {mobileSidebarOpen && (
        <button
          type="button"
          className="mobile-nav-backdrop"
          aria-label="Close navigation overlay"
          onClick={closeMobileSidebar}
        />
      )}
      <MainContent>
        <Header
          mobileMenuOpen={mobileSidebarOpen}
          onMenuClick={() => setMobileSidebarOpen(true)}
        />
        <Outlet />
      </MainContent>
    </div>
  );
}
