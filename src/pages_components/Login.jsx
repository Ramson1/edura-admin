"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { fetchAuthRoles, isAdmin, isDev, isSecretary } from "../utils/authUtils";
import {
  RiLockPasswordLine,
  RiMailLine,
  RiEyeLine,
  RiEyeOffLine,
  RiArrowRightLine,
  RiShieldCheckLine,
  RiTeamLine,
  RiBarChart2Line,
  RiSunLine,
  RiMoonLine,
  RiCustomerService2Line,
} from "react-icons/ri";
import { getEffectiveTheme, toggleTheme } from "../utils/theme";
import "../styles/Login.css";

const logo = "/logo.jpg";

// Reject after `ms` so a stalled network/auth request can never leave the
// login form stuck on "Signing in…". The original promise is left alone.
const withTimeout = (promise, ms, message) => {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
};

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [theme, setTheme] = useState("light");

  const go = (path) => { window.location.href = path; };

  // Keep the toggle icon in sync with the theme applied by the init script.
  useEffect(() => {
    setTheme(getEffectiveTheme());
  }, []);

  // Admin dashboard lockdown: only admin / super_admin (developer) and the
  // secretary may enter. Teachers and other staff are signed back out — the
  // Staff Portal (separate project) is their home.
  //
  // IMPORTANT: never call Supabase queries inside onAuthStateChange. The auth
  // client holds its internal lock while running listeners, so an async
  // listener that awaits fetchAuthRoles() can deadlock and leave the login
  // stuck on "Signing in…". We run this check directly after signInWithPassword
  // resolves instead, when the auth lock is already released.
  const completeSignIn = async (session) => {
    const user = session?.user;
    if (!user) {
      toast.error("Sign-in did not return a session. Please try again.");
      return;
    }

    try {
      // The auth email is authoritative. user_metadata.email can be stale
      // after an admin changes their login email.
      const mail = String(user.email || user.user_metadata?.email || "")
        .trim()
        .toLowerCase();
      const evaluate = (roles) => {
        const disabled = (roles.disabledEmails || []).map((value) => String(value || "").toLowerCase());
        const suspended = !!mail && disabled.includes(mail);
        const allowedAdmin = !suspended && (
          isAdmin(mail, roles.adminEmails, disabled) ||
          isDev(mail, roles.devEmails, disabled)
        );
        const allowedSecretary = !suspended && !allowedAdmin && isSecretary(
          mail,
          roles.secretaryEmails || [],
          disabled,
        );
        return { disabled, suspended, allowedAdmin, allowedSecretary };
      };

      let roles = await withTimeout(
        fetchAuthRoles(supabase),
        10000,
        "Role check timed out. Please check your connection and try again.",
      );
      let access = evaluate(roles);
      // A newly-created admin may race a role-table read in a browser that
      // signs in immediately. Give it one short retry before rejecting.
      if (!access.allowedAdmin && !access.allowedSecretary) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        roles = await withTimeout(
          fetchAuthRoles(supabase),
          10000,
          "Role check timed out. Please check your connection and try again.",
        );
        access = evaluate(roles);
      }

      // A suspended account has every role revoked — block before routing.
      if (access.suspended) {
        await supabase.auth.signOut();
        toast.error("Your account access has been disabled. Please contact the system administrator.");
        return;
      }

      if (access.allowedAdmin) { go("/home"); return; }
      if (access.allowedSecretary) { go("/secretary"); return; }

      // Staff/teacher users: redirect to the staff portal (separate project)
      await supabase.auth.signOut();
      const staffPortalUrl = process.env.NEXT_PUBLIC_STAFF_PORTAL_URL;
      if (staffPortalUrl) {
        go(staffPortalUrl);
        return;
      }
      toast.error(
        "Admin access only. Staff and teachers please use the Staff Portal."
      );
    } catch (err) {
      console.error("Role check failed after sign-in:", err);
      await supabase.auth.signOut();
      toast.error("Could not verify your role. Please check your internet connection and try again.");
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const mail = email.trim();
    if (!mail || !password) { toast.warn("Enter your email and password."); return; }
    setSubmitting(true);

    try {
      // Never let the button sit on "Signing in…" forever if the network or
      // auth service stalls. The request gets 20 seconds, then we surface a
      // clear error and re-enable the form.
      const result = await withTimeout(
        supabase.auth.signInWithPassword({ email: mail, password }),
        20000,
        "Sign-in timed out. Check your connection and try again.",
      );

      const { data, error } = result || {};
      if (error) {
        toast.error(error.message || "Invalid email or password.");
        return;
      }
      if (!data?.session) {
        toast.error("Sign-in did not return a session. Please try again.");
        return;
      }
      await completeSignIn(data.session);
    } catch (err) {
      console.error("Sign-in failed:", err);
      toast.error(err?.message || "Could not sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="adm-login-root">
      <ToastContainer position="top-center" />

      <button
        type="button"
        className="adm-login-theme"
        onClick={() => setTheme(toggleTheme())}
        aria-label="Toggle dark mode"
        title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      >
        {theme === "dark" ? <RiSunLine /> : <RiMoonLine />}
      </button>

      <div className="adm-login-shell">
        <aside className="adm-login-showcase">
          <div className="adm-login-showcase-brand">
            <img src={logo} alt="EDURA logo" />
            <div>
              <span className="adm-login-eyebrow">EDURA International School</span>
              <h1>Admin Portal</h1>
            </div>
          </div>

          <p className="adm-login-tagline">
            Run admissions, people, fees and results from one secure workspace.
          </p>

          <ul className="adm-login-points">
            <li>
              <RiTeamLine />
              <span>Manage student and staff records with role-based access.</span>
            </li>
            <li>
              <RiBarChart2Line />
              <span>Publish results, fees and attendance from one place.</span>
            </li>
            <li>
              <RiShieldCheckLine />
              <span>Administrator, secretary and developer access only.</span>
            </li>
          </ul>

          <div className="adm-login-help">
            <RiCustomerService2Line />
            <span>Need help? Contact the system administrator for access.</span>
          </div>
        </aside>

        <main className="adm-login-main">
          <form className="adm-login-card" onSubmit={onSubmit} noValidate>
            <div className="adm-login-head">
              <img src={logo} alt="" className="adm-login-logo" />
              <h2>Sign in</h2>
              <p>Use your administrator email and password to open the dashboard.</p>
            </div>

            <label className="adm-login-field">
              <span className="adm-login-label">Email address</span>
              <div className="adm-login-control">
                <RiMailLine className="adm-login-ic" />
                <input
                  type="email"
                  autoComplete="username"
                  placeholder="you@school.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoFocus
                  required
                />
              </div>
            </label>

            <label className="adm-login-field">
              <span className="adm-login-label">Password</span>
              <div className="adm-login-control">
                <RiLockPasswordLine className="adm-login-ic" />
                <input
                  type={showPw ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="adm-login-eye"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  title={showPw ? "Hide password" : "Show password"}
                >
                  {showPw ? <RiEyeOffLine /> : <RiEyeLine />}
                </button>
              </div>
            </label>

            <button type="submit" className="adm-login-submit" disabled={submitting}>
              {submitting ? "Signing in…" : "Open dashboard"}
              {!submitting && <RiArrowRightLine />}
            </button>

            <p className="adm-login-note">
              Access is restricted to administrators, the school secretary and developers.
              Teachers and staff should use the Staff Portal.
            </p>
          </form>
        </main>
      </div>
    </div>
  );
}
