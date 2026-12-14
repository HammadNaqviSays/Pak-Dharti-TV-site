"use client";
import { useActionState } from "react";
import { createStaffAction, resetStaffAction, changeOwnPassword } from "./staffAction";

const Temp = ({ s }) => s?.error ? <p className="error" role="alert">{s.error}</p> : s?.temp ? (
  <div className="panel" style={{ border: "2px solid #126B3A" }}>
    <p><strong>One-time password for {s.email}</strong> (shown only now; it is not saved anywhere readable):</p>
    <p style={{ fontSize: "1.4rem", fontFamily: "monospace", userSelect: "all" }}>{s.temp}</p>
    <p className="hint">Send it to the person privately. At the first login they must choose their own password.</p>
  </div>) : null;

export function CreateStaff() {
  const [s, act, pending] = useActionState(createStaffAction, null);
  const f = { style: { width: "100%", padding: ".4rem" } };
  return (
    <form action={act} style={{ display: "grid", gap: ".5rem", maxWidth: 420 }}>
      <input name="name" placeholder="Name *" required {...f} />
      <input name="email" type="email" placeholder="Email (the login name) *" required {...f} />
      <select name="role" defaultValue="partner" {...f}><option value="partner">Partner (limited)</option><option value="editor">Editor (limited)</option></select>
      <button className="btn publish" disabled={pending}>{pending ? "Creating…" : "Create account"}</button>
      <Temp s={s} />
    </form>
  );
}
export function ResetStaff({ id }) {
  const [s, act, pending] = useActionState(resetStaffAction, null);
  return (<form action={act} style={{ display: "inline" }}><input type="hidden" name="id" value={id} />
    <button className="btn secondary" disabled={pending} onClick={(e) => { if (!window.confirm("Make a new one-time password? The old one stops working.")) e.preventDefault(); }}>Reset password</button><Temp s={s} /></form>);
}
export function ChangePassword({ first }) {
  const [s, act, pending] = useActionState(changeOwnPassword, null);
  const f = { style: { width: "100%", padding: ".4rem" } };
  return (
    <form action={act} className="panel" style={{ display: "grid", gap: ".5rem", maxWidth: 420 }}>
      <strong>{first ? "Choose your own password to continue" : "Change password"}</strong>
      <input name="current" type="password" placeholder={first ? "The one-time password you were given" : "Current password"} autoComplete="current-password" required {...f} />
      <input name="next" type="password" placeholder="New password (12+ characters, capital, small, number)" autoComplete="new-password" required {...f} />
      <input name="again" type="password" placeholder="New password again" autoComplete="new-password" required {...f} />
      {s?.error && <p className="error" role="alert">{s.error}</p>}
      {s?.ok && <p style={{ color: "#126B3A" }}>Password changed ✓ — reload the page.</p>}
      <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save new password"}</button>
    </form>
  );
}
