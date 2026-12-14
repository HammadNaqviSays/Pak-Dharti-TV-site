// Team accounts: a partner or editor has their own email + password and their own login cookie.
// The owner's login (ADMIN_PASSWORD, lib/session.js) is unchanged and is the ONLY one that passes isLoggedIn(),
// so every existing admin action stays owner-only unless it is opened here on purpose with isStaff().
import { cookies } from "next/headers";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import mongoose from "mongoose";
import { connectDB } from "./db";
import { StaffUser, StaffLog, Setting } from "@/models";
import { isLoggedIn } from "./session";

export const STAFF_COOKIE = "pd_staff";
export const STAFF_MS = 12 * 60 * 60 * 1000;

export function hashPassword(pw) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(String(pw), salt, 64).toString("hex")}`;
}
export function checkPassword(pw, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const a = Buffer.from(scryptSync(String(pw), salt, 64).toString("hex")), b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}
/** A strong one-time password, e.g. "Kq7m-Ra2x-Vt9n-Hb4s" (no look-alike letters). */
export function tempPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789", b = randomBytes(16);
  const s = Array.from(b, (x) => abc[x % abc.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}`;
}
export function passwordProblem(pw) {
  const p = String(pw || "");
  if (p.length < 12) return "Use at least 12 characters.";
  if (!/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/\d/.test(p)) return "Use a small letter, a capital letter and a number.";
  if (/^(password|12345|qwerty)/i.test(p)) return "That password is too easy to guess.";
  return "";
}

const mac = (uid, exp, pv) => createHmac("sha256", `${process.env.SESSION_SECRET}:staff`).update(`staff:${uid}:${exp}:${pv}`).digest("hex");
export function staffToken(user) {
  const exp = Date.now() + STAFF_MS;
  return `${user._id}.${exp}.${user.pv}.${mac(String(user._id), exp, user.pv)}`;
}

/** The signed-in team member (from the cookie), or null. A switched-off account or a changed password stops working at once. */
export async function currentStaff() {
  if (!process.env.SESSION_SECRET) return null;
  const v = (await cookies()).get(STAFF_COOKIE)?.value || "";
  const [uid, exp, pv, m] = v.split(".");
  if (!mongoose.isValidObjectId(uid) || !/^\d{13}$/.test(exp || "") || Number(exp) < Date.now() || !m) return null;
  const want = mac(uid, exp, pv);
  if (m.length !== want.length || !timingSafeEqual(Buffer.from(m), Buffer.from(want))) return null;
  await connectDB();
  const u = await StaffUser.findById(uid).lean();
  if (!u || !u.active || String(u.pv) !== String(pv)) return null;
  return { id: String(u._id), name: u.name || u.email, email: u.email, role: u.role, mustChange: !!u.mustChange };
}

/** Owner, or a team member who has already replaced the first password. Use on pages/actions opened to the team. */
export async function staffOrOwner() {
  if (await isLoggedIn()) return { role: "owner", name: "Owner", email: "owner" };
  const s = await currentStaff();
  return s && !s.mustChange ? s : null;
}

export async function logActivity(who, action, detail = "") {
  try {
    await connectDB();
    await StaffLog.create({ who: who?.email || "unknown", role: who?.role || "", action: String(action).slice(0, 60), detail: String(detail).slice(0, 300) });
  } catch { /* logging must never stop the work */ }
}

export const GUARD_MAX = 5, GUARD_MS = 15 * 60e3;
export async function guardState(email) {
  await connectDB();
  return (await Setting.findOne({ key: `staffGuard:${email}` }).lean())?.value || {};
}
export async function guardSet(email, v) {
  await Setting.updateOne({ key: `staffGuard:${email}` }, { $set: { value: v } }, { upsert: true });
}
