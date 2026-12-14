"use client";

// AdminAccounts — developer-only management of dashboard administrators.
// A developer can create an admin with an email + password, edit the name,
// email or password, and delete the account. The service-role API performs the
// Supabase Auth work; this page never sees the service key.
//
// Developer/super-admin accounts are deliberately excluded from this list and
// from every API mutation; they are managed through the developer role.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Modal } from "react-bootstrap";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
  RiAdminLine,
  RiUserAddLine,
  RiSearchLine,
  RiRefreshLine,
  RiEditLine,
  RiDeleteBinLine,
  RiCloseLine,
  RiLoader4Line,
  RiMailLine,
  RiLockPasswordLine,
  RiEyeLine,
  RiEyeOffLine,
  RiShieldCheckLine,
  RiErrorWarningLine,
  RiInboxLine,
  RiInformationLine,
  RiTeamLine,
  RiTimeLine,
  RiCheckLine,
} from "react-icons/ri";
import { supabase } from "../supabaseClient.js";
import { fetchAuthRoles, isDev } from "../utils/authUtils";
import "../styles/AdminPages.css";

const EMPTY_FORM = { name: "", email: "", password: "" };

const initials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || "")
    .join("") || "A";

const fmtDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

const fmtDateTime = (value) => {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function AdminAccounts() {
  const [user, setUser] = useState(null);
  const [roles, setRoles] = useState({ devEmails: [] });
  const [ready, setReady] = useState(false);

  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const email = String(user?.email || user?.user_metadata?.email || "").trim().toLowerCase();
  const allowed = isDev(email, roles.devEmails);

  useEffect(() => {
    const init = async () => {
      try {
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser();
        setUser(currentUser);
        const roleData = await fetchAuthRoles(supabase);
        setRoles(roleData);
      } catch (error) {
        console.error("Admin Accounts init error:", error);
      } finally {
        setReady(true);
      }
    };
    init();
  }, []);

  const api = useCallback(async (method, body) => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const response = await fetch("/api/admin-accounts", {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token || ""}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.error || `Request failed (${response.status})`);
    }
    return json;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const json = await api("GET");
      setAdmins(json.admins || []);
    } catch (error) {
      toast.error("Could not load admins: " + error.message);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return admins;
    return admins.filter(
      (admin) =>
        admin.displayName?.toLowerCase().includes(query) ||
        admin.email?.toLowerCase().includes(query),
    );
  }, [admins, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setShowPassword(false);
    setFormOpen(true);
  };

  const openEdit = (admin) => {
    setEditing(admin);
    setForm({
      name: admin.name || admin.displayName || "",
      email: admin.email || "",
      password: "",
    });
    setFormError("");
    setShowPassword(false);
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    const cleanEmail = form.email.trim().toLowerCase();
    const password = form.password;

    if (!name) return setFormError("Enter the administrator's full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return setFormError("Enter a valid email address.");
    }
    if (!editing && password.length < 8) {
      return setFormError("Set a password of at least 8 characters.");
    }
    if (editing && password && password.length < 8) {
      return setFormError("The new password must be at least 8 characters.");
    }

    setFormError("");
    setSaving(true);
    try {
      if (editing) {
        await api("PATCH", {
          originalEmail: editing.email,
          name,
          email: cleanEmail,
          ...(password ? { password } : {}),
        });
        toast.success("Admin account updated.");
      } else {
        await api("POST", { name, email: cleanEmail, password });
        toast.success("Admin account created.");
      }
      setFormOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await load();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteAdmin = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const json = await api("DELETE", { email: deleteTarget.email });
      if (json.warning) toast.warn(json.warning);
      else toast.success("Admin account deleted.");
      setDeleteTarget(null);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDeleting(false);
    }
  };

  if (!ready) {
    return (
      <>
        <ToastContainer />
        <div className="ap-loading">
          <div className="ap-spinner" />
          <div>Verifying credentials...</div>
        </div>
      </>
    );
  }

  if (!allowed) {
    return (
      <>
        <ToastContainer />
        <div className="ap-denied">
          <RiErrorWarningLine />
          <h2>Not authorised</h2>
          <p>
            Admin Accounts is a developer-only page. Only developer/super-admin
            accounts can create or manage dashboard administrators.
          </p>
          <button className="ap-btn ghost" onClick={() => (window.location.href = "/home")}>
            Back to Dashboard
          </button>
        </div>
      </>
    );
  }

  const withLogin = admins.filter((admin) => admin.hasLogin).length;
  const linkedCount = admins.filter((admin) => admin.linkedTo).length;

  return (
    <>
      <ToastContainer />
      <div className="ap-page">
        <div className="ap-head">
          <div>
            <h1 className="ap-title">
              <span className="ap-title-ic">
                <RiAdminLine />
              </span>
              Admin Accounts
            </h1>
            <p className="ap-sub">
              Create and manage the people who can sign in to the school dashboard.
              Developer accounts are managed separately.
            </p>
          </div>
          <div className="ap-actions" style={{ marginBottom: 0 }}>
            <span className="ap-pill blue">
              <RiAdminLine />{" "}
              {loading
                ? "Loading..."
                : `${admins.length} administrator${admins.length === 1 ? "" : "s"}`}
            </span>
            <span className="ap-pill">
              <RiShieldCheckLine /> Developer only
            </span>
          </div>
        </div>

        <div className="aa-note">
          <RiInformationLine />
          <div>
            <strong>Dashboard access only.</strong> Creating an admin gives this
            email a login and full administrator access to the dashboard. Staff and
            student portal logins are managed from their own pages.
          </div>
        </div>

        <div className="ap-toolbar">
          <div className="ap-search">
            <RiSearchLine />
            <input
              className="ap-input"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search administrators by name or email"
              aria-label="Search administrators"
            />
          </div>
          <button className="ap-btn ghost" type="button" onClick={load} disabled={loading}>
            {loading ? (
              <>
                <RiLoader4Line className="spin" /> Refreshing...
              </>
            ) : (
              <>
                <RiRefreshLine /> Refresh
              </>
            )}
          </button>
          <button className="ap-btn primary" type="button" onClick={openCreate}>
            <RiUserAddLine /> New admin
          </button>
        </div>

        <div className="ap-card">
          <div className="ap-card-head">
            <span className="ic">
              <RiTeamLine />
            </span>
            Administrators
            <span className="ap-card-sub">
              <RiCheckLine /> {withLogin} with login
              {linkedCount ? ` · ${linkedCount} linked to a portal` : ""}
            </span>
          </div>

          {loading ? (
            <div className="ap-loading">
              <div className="ap-spinner" />
              <div>Loading administrators...</div>
            </div>
          ) : (
            <div className="ap-tablewrap">
              {filtered.length === 0 ? (
                <div className="ap-empty">
                  <RiInboxLine />
                  {admins.length === 0
                    ? "No administrator accounts yet. Create the first one."
                    : "No administrators match your search."}
                </div>
              ) : (
                <table className="ap-table">
                  <thead>
                    <tr>
                      <th>Administrator</th>
                      <th className="aa-col-created">Created</th>
                      <th className="aa-col-last">Last sign-in</th>
                      <th className="aa-col-status">Status</th>
                      <th style={{ minWidth: 150 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((admin) => (
                      <tr key={admin.id}>
                        <td>
                          <div className="aa-admin-cell">
                            <span className="aa-avatar">{initials(admin.displayName)}</span>
                            <div>
                              <div className="aa-name">{admin.displayName}</div>
                              <div className="aa-sub">
                                <RiMailLine /> {admin.email}
                              </div>
                              {admin.linkedTo ? (
                                <span className="ap-badge neutral" style={{ marginTop: 5 }}>
                                  {admin.linkedTo === "staff" ? "Staff portal" : "Student portal"}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="aa-col-created">
                          <span className="aa-date">{fmtDate(admin.createdAt)}</span>
                        </td>
                        <td className="aa-col-last">
                          <span className="aa-date">
                            {admin.lastSignInAt ? (
                              <>
                                <RiTimeLine /> {fmtDateTime(admin.lastSignInAt)}
                              </>
                            ) : (
                              "Never"
                            )}
                          </span>
                        </td>
                        <td className="aa-col-status">
                          <span
                            className={
                              "ap-badge " +
                              (!admin.hasLogin ? "danger" : admin.lastSignInAt ? "ok" : "info")
                            }
                          >
                            {!admin.hasLogin
                              ? "Login missing"
                              : admin.lastSignInAt
                                ? "Active"
                                : "Not signed in"}
                          </span>
                        </td>
                        <td>
                          <div className="aa-row-actions">
                            <button
                              className="ap-btn sm ghost"
                              type="button"
                              style={{ color: "var(--admin-link-strong, #0152a8)" }}
                              onClick={() => openEdit(admin)}
                              disabled={!admin.hasLogin}
                              title={
                                admin.hasLogin
                                  ? "Edit this administrator"
                                  : "This admin has no login; delete and recreate it"
                              }
                            >
                              <RiEditLine /> Edit
                            </button>
                            <button
                              className="ap-btn sm ghost"
                              type="button"
                              style={{ color: "#a13834" }}
                              onClick={() => setDeleteTarget(admin)}
                            >
                              <RiDeleteBinLine /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create / edit administrator */}
      <Modal show={formOpen} onHide={closeForm} centered contentClassName="ap-modal-content">
        <form onSubmit={submit}>
          <Modal.Header className="ap-modal-head blue" closeButton closeVariant="white">
            <Modal.Title className="t">
              {editing ? <RiEditLine /> : <RiUserAddLine />}
              {editing ? "Edit administrator" : "New administrator"}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body className="ap-modal-body">
            <p className="aa-modal-lead">
              {editing
                ? "Update the administrator's name, login email or password."
                : "This creates a Supabase login and gives the account full dashboard access."}
            </p>

            <div className="ap-field">
              <label className="ap-label" htmlFor="aa-name">
                Full name
              </label>
              <input
                id="aa-name"
                className="ap-input"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="e.g. Ada Obi"
                autoComplete="off"
                required
              />
            </div>

            <div className="ap-field">
              <label className="ap-label" htmlFor="aa-email">
                <RiMailLine /> Login email
              </label>
              <input
                id="aa-email"
                className="ap-input"
                type="email"
                value={form.email}
                onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                placeholder="admin@school.com"
                autoComplete="off"
                disabled={!!editing?.linkedTo}
                required
              />
              {editing?.linkedTo ? (
                <p className="ap-hint">
                  This email is linked to a {editing.linkedTo} portal account. Change it
                  from that account if the portal login must change too.
                </p>
              ) : null}
            </div>

            <div className="ap-field">
              <label className="ap-label" htmlFor="aa-password">
                <RiLockPasswordLine /> {editing ? "New password (optional)" : "Password"}
              </label>
              <div className="aa-password">
                <input
                  id="aa-password"
                  className="ap-input"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
                  placeholder={editing ? "Leave blank to keep current password" : "At least 8 characters"}
                  autoComplete="new-password"
                  required={!editing}
                  minLength={editing ? undefined : 8}
                />
                <button
                  type="button"
                  className="aa-password-toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <RiEyeOffLine /> : <RiEyeLine />}
                </button>
              </div>
              <p className="ap-hint">
                {editing
                  ? "Leave blank to keep the existing password."
                  : "Share the password securely. The admin can change it after signing in."}
              </p>
            </div>

            {formError ? (
              <div className="aa-form-error">
                <RiErrorWarningLine /> {formError}
              </div>
            ) : null}
          </Modal.Body>
          <Modal.Footer className="ap-modal-foot">
            <button type="button" className="ap-btn ghost" onClick={closeForm} disabled={saving}>
              <RiCloseLine /> Cancel
            </button>
            <button type="submit" className="ap-btn primary" disabled={saving}>
              {saving ? (
                <>
                  <RiLoader4Line className="spin" /> {editing ? "Saving..." : "Creating..."}
                </>
              ) : editing ? (
                <>
                  <RiCheckLine /> Save changes
                </>
              ) : (
                <>
                  <RiUserAddLine /> Create admin
                </>
              )}
            </button>
          </Modal.Footer>
        </form>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        show={!!deleteTarget}
        onHide={() => (deleting ? null : setDeleteTarget(null))}
        centered
        contentClassName="ap-modal-content"
      >
        {deleteTarget && (
          <>
            <Modal.Header className="ap-modal-head red" closeButton closeVariant="white">
              <Modal.Title className="t">
                <RiDeleteBinLine /> Delete administrator
              </Modal.Title>
            </Modal.Header>
            <Modal.Body className="ap-modal-body">
              <p className="aa-modal-lead">
                Remove dashboard access for <b>{deleteTarget.displayName}</b>{" "}
                (<b>{deleteTarget.email}</b>)?
              </p>
              <div className="aa-danger-note">
                <RiErrorWarningLine />
                <span>
                  {deleteTarget.linkedTo
                    ? `This email is linked to a ${deleteTarget.linkedTo} portal account. The dashboard role will be removed, but the portal login will be kept.`
                    : "The Supabase login will be deleted with the admin role. This cannot be undone."}
                </span>
              </div>
            </Modal.Body>
            <Modal.Footer className="ap-modal-foot">
              <button
                type="button"
                className="ap-btn ghost"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                <RiCloseLine /> Cancel
              </button>
              <button type="button" className="ap-btn red" onClick={deleteAdmin} disabled={deleting}>
                {deleting ? (
                  <>
                    <RiLoader4Line className="spin" /> Deleting...
                  </>
                ) : (
                  <>
                    <RiDeleteBinLine /> Yes, delete
                  </>
                )}
              </button>
            </Modal.Footer>
          </>
        )}
      </Modal>
    </>
  );
}
