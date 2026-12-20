import { Outlet } from 'react-router-dom';
import AdminHeader from '../components/AdminHeader.jsx';

export default function AdminLayout() {
  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      <AdminHeader />
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}
