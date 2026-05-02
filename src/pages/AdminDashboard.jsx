import { useCallback, useEffect, useState } from "react";
import { Banknote, Loader2, Package, Search, Store, Users } from "lucide-react";
import {
  getAdminStats,
  getAdminUsers,
  getPendingStores,
  updateStoreApproval,
} from "@/lib/api";
import { useToast } from "@/components/toast-context";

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
      setStores(storesResponse.status === "fulfilled" ? storesResponse.value?.data || [] : []);
      setUsers(usersResponse.status === "fulfilled" ? usersResponse.value?.data || [] : []);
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
    <div className="min-h-screen bg-[linear-gradient(180deg,#f5f6fa_0%,#ffffff_100%)] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8a8fab]">
            Admin panel
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-[#1e1633]">
            Overview
          </h1>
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
              className="rounded-[28px] border border-[#6c5ce7]/10 bg-white p-5 shadow-[0_16px_40px_rgba(30,22,51,0.06)]"
            >
              <item.icon size={18} className="text-[#6c5ce7]" />
              <p className="mt-4 text-sm text-[#6f7291]">{item.label}</p>
              <p className="mt-2 text-3xl font-semibold text-[#1e1633]">{item.value}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <section className="rounded-[32px] border border-[#6c5ce7]/10 bg-white p-6 shadow-[0_18px_45px_rgba(30,22,51,0.08)]">
            <h2 className="text-xl font-semibold text-[#1e1633]">Store approvals</h2>
            <p className="mt-2 text-sm text-[#6f7291]">
              Review stores still waiting on onboarding approval.
            </p>
            <div className="mt-5 space-y-3">
              {loading ? (
                <div className="flex items-center gap-2 text-sm text-[#6f7291]">
                  <Loader2 size={16} className="animate-spin" />
                  Loading store approvals...
                </div>
              ) : stores.length ? (
                stores.map((store) => (
                  <div
                    key={store.id}
                    className="rounded-2xl border border-[#1e1633]/8 bg-[#faf9ff] p-4"
                  >
                    <p className="font-semibold text-[#1e1633]">{store.business_name}</p>
                    <p className="mt-1 text-sm text-[#6f7291]">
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
                        className="rounded-xl bg-[#6c5ce7] px-4 py-2 text-sm font-semibold text-white"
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
                        className="rounded-xl border border-[#1e1633]/10 px-4 py-2 text-sm font-semibold text-[#1e1633]"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-2xl border border-dashed border-[#d8dcf0] bg-[#fafbff] p-6 text-sm text-[#6f7291]">
                  No pending stores right now.
                </div>
              )}
            </div>
          </section>

          <section className="rounded-[32px] border border-[#6c5ce7]/10 bg-white p-6 shadow-[0_18px_45px_rgba(30,22,51,0.08)]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold text-[#1e1633]">Users</h2>
                <p className="mt-2 text-sm text-[#6f7291]">
                  Search every account by name, email, or role.
                </p>
              </div>
              <div className="relative w-full sm:max-w-xs">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8a8fab]" />
                <input
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search users"
                  className="w-full rounded-2xl border border-[#1e1633]/10 py-3 pl-10 pr-4 text-sm focus:border-[#6c5ce7] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 overflow-hidden rounded-2xl border border-[#1e1633]/8">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#faf9ff] text-[#6f7291]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-6 text-center text-sm text-[#6f7291]">
                        {query.trim() ? "No users match that search." : "No users found."}
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => (
                      <tr key={user.id} className="border-t border-[#1e1633]/8">
                        <td className="px-4 py-3 text-[#1e1633]">{user.full_name || "Unnamed user"}</td>
                        <td className="px-4 py-3 text-[#6f7291]">{user.email || "—"}</td>
                        <td className="px-4 py-3 text-[#6f7291]">{user.default_role || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
