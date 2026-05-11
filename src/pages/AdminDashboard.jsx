import { useCallback, useEffect, useState } from "react";
import { Banknote, Package, Search, Store, Users } from "lucide-react";
import {
  getAdminStats,
  getAdminUsers,
  getPendingStores,
  updateStoreApproval,
} from "@/lib/api";
import { useToast } from "@/components/toast-context";
import { Skeleton } from "@/components/ui/skeleton";
import BackToTop from "@/components/BackToTop";
import { getDashboardGreeting } from "@/lib/greeting";

export default function AdminDashboard() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [stores, setStores] = useState([]);
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [statsResponse, storesResponse, usersResponse] = await Promise.allSettled([
        getAdminStats("admin"),
        getPendingStores("admin"),
        getAdminUsers("admin"),
      ]);

      setStats(statsResponse.status === "fulfilled" ? statsResponse.value?.data || null : null);
      const unwrapList = (response) =>
        Array.isArray(response?.data) ? response.data : response?.data?.data || [];
      setStores(storesResponse.status === "fulfilled" ? unwrapList(storesResponse.value) : []);
      setUsers(usersResponse.status === "fulfilled" ? unwrapList(usersResponse.value) : []);
    } catch (error) {
      showToast({
        message: error.message || "Could not load the admin dashboard.",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredUsers = users.filter((user) => {
    const haystack = `${user.full_name || ""} ${user.email || ""} ${user.default_role || ""}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  const updateApproval = async (storeId, status) => {
    try {
      await updateStoreApproval(storeId, { onboardingStatus: status }, "admin");
      showToast({
        message: status === "approved" ? "Store approved." : "Store rejected.",
        type: "success",
      });
      await loadData();
    } catch (error) {
      showToast({
        message: error.message || "Could not update that store right now.",
        type: "error",
      });
    }
  };

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#faf8ff_0%,#ffffff_100%)] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777587]">
            Admin panel
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-[#131b2e]">
            {getDashboardGreeting("Admin", "admin")}
          </h1>
          <p className="mt-2 text-sm text-[#464555]">
            Overview of stores, users, approvals, and platform health.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Total users", value: users.length, icon: Users },
            { label: "Pending stores", value: stores.length, icon: Store },
            { label: "Orders", value: stats?.total_orders ?? "—", icon: Package },
            {
              label: "Revenue",
              value: stats?.total_platform_revenue != null
                ? `₹${Math.round(Number(stats.total_platform_revenue)).toLocaleString("en-IN")}`
                : "—",
              icon: Banknote,
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-[28px] border border-[#4f46e5]/10 bg-white p-5 shadow-[0_16px_40px_rgba(30,22,51,0.06)]"
            >
              {loading ? (
                <Skeleton className="h-24 w-full rounded-2xl" />
              ) : (
                <>
                  <item.icon size={18} className="text-[#4f46e5]" />
                  <p className="mt-4 text-sm text-[#464555]">{item.label}</p>
                  <p className="mt-2 text-3xl font-semibold text-[#131b2e]">{item.value}</p>
                </>
              )}
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <section className="rounded-[32px] border border-[#4f46e5]/10 bg-white p-6 shadow-[0_18px_45px_rgba(30,22,51,0.08)]">
            <h2 className="text-xl font-semibold text-[#131b2e]">Store approvals</h2>
            <p className="mt-2 text-sm text-[#464555]">
              Review stores still waiting on onboarding approval.
            </p>
            <div className="mt-5 space-y-3">
              {loading ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-28 w-full rounded-2xl" />
                ))
              ) : stores.length ? (
                stores.map((store) => (
                  <div
                    key={store.id}
                    className="rounded-2xl border border-[#131b2e]/8 bg-[#faf9ff] p-4"
                  >
                    <p className="font-semibold text-[#131b2e]">{store.business_name}</p>
                    <p className="mt-1 text-sm text-[#464555]">
                      {store.locality || store.city || "Location pending"}
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Approve "${store.business_name}"?`)) {
                            updateApproval(store.id, "approved");
                          }
                        }}
                        className="rounded-xl bg-[#4f46e5] px-4 py-2 text-sm font-semibold text-white"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Reject "${store.business_name}"? This cannot be undone.`)) {
                            updateApproval(store.id, "rejected");
                          }
                        }}
                        className="rounded-xl border border-[#131b2e]/10 px-4 py-2 text-sm font-semibold text-[#131b2e]"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-2xl border border-dashed border-[#d8dcf0] bg-[#fafbff] p-6 text-sm text-[#464555]">
                  No pending stores right now.
                </div>
              )}
            </div>
          </section>

          <section className="rounded-[32px] border border-[#4f46e5]/10 bg-white p-6 shadow-[0_18px_45px_rgba(30,22,51,0.08)]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold text-[#131b2e]">Users</h2>
                <p className="mt-2 text-sm text-[#464555]">
                  Search every account by name, email, or role.
                </p>
              </div>
              <div className="relative w-full sm:max-w-xs">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#777587]" />
                <input
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search users"
                  className="w-full rounded-2xl border border-[#131b2e]/10 py-3 pl-10 pr-4 text-sm focus:border-[#4f46e5] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 overflow-hidden rounded-2xl border border-[#131b2e]/8">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#faf9ff] text-[#464555]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 5 }).map((_, index) => (
                      <tr key={index} className="border-t border-[#131b2e]/8">
                        <td colSpan={3} className="px-4 py-3">
                          <Skeleton className="h-8 w-full rounded-xl" />
                        </td>
                      </tr>
                    ))
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-6 text-center text-sm text-[#464555]">
                        No items to display.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => (
                      <tr key={user.id} className="border-t border-[#131b2e]/8">
                        <td className="px-4 py-3 text-[#131b2e]">{user.full_name || "Unnamed user"}</td>
                        <td className="px-4 py-3 text-[#464555]">{user.email || "—"}</td>
                        <td className="px-4 py-3 text-[#464555]">{user.default_role || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
      <BackToTop />
    </div>
  );
}
