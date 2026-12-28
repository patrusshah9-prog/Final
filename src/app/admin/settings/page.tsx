import { requireAdmin } from "@/lib/supabase/authz";
import DashboardTotalsSettings from "@/components/DashboardTotalsSettings";
import ReferralEmailSettings from "@/components/ReferralEmailSettings";

export default async function AdminSettingsPage() {
  const admin = await requireAdmin();

  return (
    <div className="max-w-lg space-y-6">
      <h1 className="text-2xl font-bold text-white">Settings</h1>

      <div className="card space-y-3 p-5">
        <div>
          <p className="label-text">Admin username</p>
          <p className="text-gray-200">{admin?.username}</p>
        </div>

        <div>
          <p className="label-text">Role</p>
          <p className="text-gray-200 capitalize">{admin?.role}</p>
        </div>

        <p className="text-sm text-gray-500">
          To grant admin access to another account, run the SQL command from
          the README under &quot;First Admin Account&quot; using the Supabase
          SQL editor. Roles can never be changed from within the app itself,
          by design.
        </p>
      </div>

      <DashboardTotalsSettings />

      <ReferralEmailSettings />
    </div>
  );
}