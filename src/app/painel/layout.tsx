import { AdminHeader } from "@/components/admin/admin-header";
import { FaixaAmbienteTeste } from "@/components/ambiente-teste";
import { Brand } from "@/components/admin/brand";
import { SidebarNav } from "@/components/admin/sidebar-nav";
import { requireAdmin } from "@/lib/require-admin";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="min-h-svh bg-muted/40 print:bg-white">
      <div className="print:hidden">
        <FaixaAmbienteTeste />
      </div>
      <div className="flex">
        <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r bg-sidebar lg:flex print:hidden">
          <div className="flex h-14 shrink-0 items-center border-b px-4">
            <Brand />
          </div>
          <SidebarNav className="flex-1 overflow-y-auto py-3" />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="print:hidden">
            <AdminHeader />
          </div>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8 print:max-w-none print:p-0">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
