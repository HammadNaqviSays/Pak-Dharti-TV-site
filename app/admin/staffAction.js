"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { StaffUser } from "@/models";
import { isLoggedIn } from "@/lib/session";
import { login } from "./actions";
import { STAFF_COOKIE, staffToken, hashPassword, checkPassword, tempPassword, passwordProblem, currentStaff, logActivity, guardState, guardSet, GUARD_MAX, GUARD_MS } from "@/lib/staff";

const clean = (x, n = 120) => String(x || "").trim().slice(0, n);
const DUMMY = hashPassword("not-a-real-account");
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,200}\.[^\s@]{2,}$/;

/** One login form for everybody: with an email = team member; without = the owner's password as before. */
export async function loginAny(prev, fd) {
  const email = clean(fd.get("email"), 200).toLowerCase();
  if (!email) return login(prev, fd);
  const pw = String(fd.get("password") || "");
  const bad = { error: "Wrong email or password." };
  await connectDB();
  const st = await guardState(email);
  if (st.lockedUntil && Date.now() < st.lockedUntil) return { error: "Too many wrong tries. Try again in 15 minutes." };
  const u = await StaffUser.findOne({ email }).lean();
  const good = checkPassword(pw, u?.passHash || DUMMY);   // same work for an unknown email, so the time does not give it away
  const ok = !!(u && u.active && good);
  if (!ok) {
    const recent = st.firstAt && Date.now() - st.firstAt < GUARD_MS ? st : { fails: 0, firstAt: Date.now() };
    const fails = (recent.fails || 0) + 1;
    await guardSet(email, fails >= GUARD_MAX ? { fails: 0, lockedUntil: Date.now() + GUARD_MS } : { fails, firstAt: recent.firstAt });
    await logActivity({ email, role: "?" }, "login failed");
    return bad;
  }
  await guardSet(email, {});
  await StaffUser.updateOne({ _id: u._id }, { $set: { lastLoginAt: new Date() } });
  (await cookies()).set(STAFF_COOKIE, staffToken(u), { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 60 * 60 * 12 });
  await logActivity(u, "login");
  revalidatePath("/admin");
  return { ok: true };
}

export async function staffLogout() {
  const s = await currentStaff();
  if (s) await logActivity(s, "logout");
  (await cookies()).delete(STAFF_COOKIE);
  revalidatePath("/admin");
}

/** A team member replaces their own password (the first one is only temporary). */
export async function changeOwnPassword(_prev, fd) {
  const s = await currentStaff();
  if (!s) return { error: "Session expired. Log in again." };
  const cur = String(fd.get("current") || ""), nw = String(fd.get("next") || ""), again = String(fd.get("again") || "");
  await connectDB();
  const u = await StaffUser.findById(s.id);
  if (!u || !checkPassword(cur, u.passHash)) return { error: "The current password is wrong." };
  if (nw !== again) return { error: "The two new passwords are not the same." };
  if (nw === cur) return { error: "Choose a different password." };
  const pr = passwordProblem(nw); if (pr) return { error: pr };
  u.passHash = hashPassword(nw); u.mustChange = false; u.pv = (u.pv || 1) + 1; await u.save();
  (await cookies()).set(STAFF_COOKIE, staffToken(u), { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 60 * 60 * 12 });
  await logActivity(s, "password changed");
  revalidatePath("/admin");
  return { ok: true };
}

/* ---- owner only ---- */
export async function createStaffAction(_prev, fd) {
  if (!(await isLoggedIn())) return { error: "Only the owner can do this." };
  const name = clean(fd.get("name"), 80), email = clean(fd.get("email"), 200).toLowerCase();
  const role = fd.get("role") === "editor" ? "editor" : "partner";
  if (!name || !EMAIL.test(email)) return { error: "Write a name and a correct email." };
  await connectDB();
  if (await StaffUser.exists({ email })) return { error: "This email already has an account (use Reset password)." };
  const pw = tempPassword();
  await StaffUser.create({ email, name, role, passHash: hashPassword(pw), mustChange: true, active: true });
  await logActivity({ email: "owner", role: "owner" }, "account created", `${email} (${role})`);
  revalidatePath("/admin/access");
  return { ok: true, email, temp: pw };   // shown once on the owner's screen; only the hash is kept
}
export async function resetStaffAction(_prev, fd) {
  if (!(await isLoggedIn())) return { error: "Only the owner can do this." };
  await connectDB();
  const u = await StaffUser.findById(String(fd.get("id") || ""));
  if (!u) return { error: "Account not found." };
  const pw = tempPassword();
  u.passHash = hashPassword(pw); u.mustChange = true; u.pv = (u.pv || 1) + 1; await u.save();
  await guardSet(u.email, {});
  await logActivity({ email: "owner", role: "owner" }, "password reset", u.email);
  revalidatePath("/admin/access");
  return { temp: pw, email: u.email };
}
export async function toggleStaffAction(fd) {
  if (!(await isLoggedIn())) return;
  await connectDB();
  const u = await StaffUser.findById(String(fd.get("id") || ""));
  if (!u) return;
  u.active = !u.active; u.pv = (u.pv || 1) + 1; await u.save();
  await logActivity({ email: "owner", role: "owner" }, u.active ? "account switched on" : "account switched off", u.email);
  revalidatePath("/admin/access");
}
