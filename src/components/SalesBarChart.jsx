import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export default function SalesBarChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e6e8f3" />
        <XAxis dataKey="day" stroke="#6f7291" tick={{ fontSize: 12 }} />
        <YAxis stroke="#6f7291" tick={{ fontSize: 12 }} width={36} />
        <Tooltip
          cursor={{ fill: "rgba(108, 92, 231, 0.08)" }}
          contentStyle={{
            backgroundColor: "#fff",
            border: "1px solid rgba(30, 22, 51, 0.1)",
            borderRadius: 14,
            color: "#1e1633",
            boxShadow: "0 18px 40px rgba(30, 22, 51, 0.12)",
          }}
        />
        <Bar dataKey="sales" fill="#6c5ce7" radius={[8, 8, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
