import { staffLogout } from "./staffAction";
import { ChangePassword } from "./AccessForms";

/** What a team member sees instead of the full Mission Control. */
export default function PartnerHome({ staff, drafts = [] }) {
  return (
    <div className="wrap" style={{ display: "grid", gap: ".8rem", maxWidth: 560 }}>
      <h1>Welcome, {staff.name}</h1>
      <p className="hint">Team access ({staff.role}). Your visits and drafts are recorded.</p>
      {staff.mustChange ? <ChangePassword first /> : (<>
        <a className="btn publish" href="/admin/article">✍️ Write a guest article (saved as a draft)</a>
        <section className="panel">
          <strong>Drafts waiting for the owner</strong>
          {drafts.length === 0 ? <p className="hint">No drafts yet.</p> : (
            <ul style={{ listStyle: "none", padding: 0, margin: ".5rem 0 0", display: "grid", gap: ".4rem" }}>
              {drafts.map((d) => (
                <li key={d.id} style={{ display: "flex", justifyContent: "space-between", gap: ".6rem", alignItems: "center" }}>
                  <span dir="auto" style={{ flex: 1 }}>{d.title}</span>
                  <a className="btn secondary" href={`/admin/preview/${d.id}`}>Read</a>
                </li>))}
            </ul>)}
        </section>
        <a className="btn secondary" href="/admin/published">📰 What is published</a>
        <a className="btn secondary" href="/ur" target="_blank" rel="noopener">🌐 View the site</a>
        <details><summary>Change password</summary><ChangePassword /></details>
      </>)}
      <form action={staffLogout}><button className="btn secondary">Log out</button></form>
    </div>
  );
}
