import { staffLogout } from "./staffAction";
import { ChangePassword } from "./AccessForms";

/** What a team member sees instead of the full Mission Control. */
export default function PartnerHome({ staff }) {
  return (
    <div className="wrap" style={{ display: "grid", gap: ".8rem", maxWidth: 560 }}>
      <h1>Welcome, {staff.name}</h1>
      <p className="hint">Team access ({staff.role}). Your visits and drafts are recorded.</p>
      {staff.mustChange ? <ChangePassword first /> : (<>
        <a className="btn publish" href="/admin/article">✍️ Write a guest article (saved as a draft)</a>
        <a className="btn secondary" href="/admin/published">📰 What is published</a>
        <a className="btn secondary" href="/ur" target="_blank" rel="noopener">🌐 View the site</a>
        <details><summary>Change password</summary><ChangePassword /></details>
      </>)}
      <form action={staffLogout}><button className="btn secondary">Log out</button></form>
    </div>
  );
}
