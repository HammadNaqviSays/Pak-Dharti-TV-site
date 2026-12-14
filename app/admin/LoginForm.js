"use client";
import { useActionState } from "react";
import { loginAny } from "./staffAction";

export default function LoginForm() {
  const [state, action, pending] = useActionState(loginAny, null);
  return (
    <form action={action} className="panel" style={{ maxWidth: 380 }}>
      <div className="field">
        <label htmlFor="em">Email <span className="hint">(team members only; the owner leaves this empty)</span></label>
        <input id="em" name="email" type="email" autoComplete="username" />
      </div>
      <div className="field">
        <label htmlFor="pw">Password</label>
        <input id="pw" name="password" type="password" autoComplete="current-password" required />
      </div>
      {state?.error && <p className="error" role="alert">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Logging in…" : "Log in"}</button>
    </form>
  );
}
