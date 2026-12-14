import { redirect } from "next/navigation";
import { isLoggedIn } from "@/lib/session";
import { connectDB, freshDB } from "@/lib/db";
import { StaffUser, StaffLog } from "@/models";
import { toggleStaffAction } from "../staffAction";
import { CreateStaff, ResetStaff } from "../AccessForms";

export const dynamic = "force-dynamic";
const fmt = (d) => d ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" }).format(new Date(d)) + " PKT" : "never";

export default async function AccessPage() {
  if (!(await isLoggedIn())) redirect("/admin");
  await connectDB();
  const [users, log] = await Promise.all([StaffUser.find({}).sort({ createdAt: 1 }).lean(), StaffLog.find({}).sort({ at: -1 }).limit(200).lean()]);
  return (
    <main className="admin"><div className="wrap">
      <p><a href="/admin">← Mission Control</a></p>
      <h1>Team access &amp; activity</h1>
      <p className="hint">Team members have their own email + password. They only see the Team home page (write a draft, view a draft, see what is published). Publishing, social posts, deleting and settings stay with the owner.</p>
      <h2>Accounts</h2>
      {users.length === 0 && <p className="hint">No team accounts yet.</p>}
      {users.map((u) => (
        <div key={String(u._id)} className="panel" style={{ margin: ".5rem 0" }}>
          <strong>{u.name}</strong> · {u.email} · {u.role} · {u.active ? "active" : <b style={{ color: "#a00" }}>switched off</b>}{u.mustChange ? " · has not chosen a password yet" : ""}
          <div className="hint">Last login: {fmt(u.lastLoginAt)}</div>
          <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap", marginTop: ".4rem" }}>
            <ResetStaff id={String(u._id)} />
            <form action={toggleStaffAction}><input type="hidden" name="id" value={String(u._id)} /><button className="btn secondary">{u.active ? "Switch off" : "Switch on"}</button></form>
          </div>
        </div>
      ))}
      <h2>New account</h2>
      <CreateStaff />
      <h2>Activity (latest 200, kept 180 days)</h2>
      <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%", fontSize: ".9rem" }}>
        <thead><tr><th align="left">When</th><th align="left">Who</th><th align="left">What</th><th align="left">Details</th></tr></thead>
        <tbody>{log.map((l) => <tr key={String(l._id)} style={{ borderTop: "1px solid #ddd" }}><td>{fmt(l.at)}</td><td>{l.who}</td><td>{l.action}</td><td>{l.detail}</td></tr>)}</tbody>
      </table></div>
    </div></main>
  );
}
