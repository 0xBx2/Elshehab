import { requireAdmin } from '@/lib/auth';
import AdminSidebar from '@/components/admin/AdminSidebar';

export const metadata = {
  title: 'لوحة التحكم',
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }) {
  await requireAdmin();

  return (
    <div className="admin-shell">
      <AdminSidebar />
      <div className="admin-main">{children}</div>
    </div>
  );
}
