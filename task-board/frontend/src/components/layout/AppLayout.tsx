import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { MainContent } from './MainContent';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  return (
    <div className="app">
      <Sidebar />
      <MainContent>
        <Header />
        <Outlet />
      </MainContent>
    </div>
  );
}
