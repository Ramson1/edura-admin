"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
  RiAlertLine,
  RiCheckLine,
  RiCloseLine,
  RiFilePdfLine,
  RiRefreshLine,
  RiSearchLine,
  RiTimeLine,
  RiWallet3Line,
} from "react-icons/ri";
import { supabase } from "../supabaseClient";
import { fetchAuthRoles, isAdmin, isDev } from "../utils/authUtils";
import { logAction } from "../api/auditLog";
import "../styles/AdminPages.css";

const money = (value) =>
  `₦${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const when = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
};

const statusTone = { pending: "warn", approved: "ok", rejected: "danger" };

export default function PaymentRequests() {
  const [user, setUser] = useState(null);
  const [roles, setRoles] = useState({ adminEmails: [], devEmails: [], disabledEmails: [] });
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [statusFilter, setStatusFilter] = useState("pending");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState("");

  const email = user?.user_metadata?.email || user?.email || "";
  const allowed =
    isAdmin(email, roles.adminEmails, roles.disabledEmails) ||
    isDev(email, roles.devEmails, roles.disabledEmails);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!alive) return;
        setUser(data.user);
        setRoles(await fetchAuthRoles(supabase));
      } catch (error) {
        console.error("Payment requests auth:", error);
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!allowed) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("edura_payment_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      setRows(data || []);
      if (!quiet) toast.success("Payment requests refreshed.");
    } catch (error) {
      toast.error(error.message || "Could not load payment requests.");
    } finally {
      setLoading(false);
    }
  }, [allowed]);

  useEffect(() => {
    if (allowed) load({ quiet: true });
  }, [allowed, load]);

  const counts = useMemo(() => {
    const base = { pending: 0, approved: 0, rejected: 0, total: rows.length };
    rows.forEach((row) => {
      if (base[row.status] !== undefined) base[row.status] += 1;
    });
    return base;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (!q) return true;
      return [
        row.student_name,
        row.student_id,
        row.class,
        row.description,
        row.reference,
        row.session,
        row.term,
        row.submitted_by,
      ].some((value) => String(value || "").toLowerCase().includes(q));
    });
  }, [rows, statusFilter, search]);

  const approve = async (row) => {
    if (!window.confirm(
      `Confirm that the transfer of ${money(row.amount)} from ${row.student_name} has been received? This will register the payment on the child's record.`
    )) return;
    setBusyId(row.id);
    try {
      const { data, error } = await supabase.rpc("edura_approve_payment_request", {
        p_request_id: row.id,
        p_reviewer_email: email,
        p_reviewer_name: email.split("@")[0],
      });
      if (error) throw error;
      if (data && data.ok === false) throw new Error(data.error || "Approval failed.");
      await logAction(supabase, {
        email,
        role: isDev(email, roles.devEmails, roles.disabledEmails) ? "developer" : "admin",
        action: "payment_request_approved",
        targetTable: "edura_payment_requests",
        recordId: row.id,
        details: {
          student: row.student_name,
          amount: Number(row.amount),
          reference: row.reference,
          paymentId: data?.payment_id,
        },
      });
      try {
        await supabase.rpc("edura_inventory_sync_payments");
      } catch {
        // inventory migration may not be applied yet
      }
      toast.success(`Payment registered for ${row.student_name}.`);
      await load({ quiet: true });
    } catch (error) {
      toast.error(error.message || "Could not approve this payment request.");
    } finally {
      setBusyId("");
    }
  };

  const reject = async (row) => {
    const reason = window.prompt(`Why is ${row.student_name}'s transfer being rejected?`, "");
    if (reason === null) return;
    setBusyId(row.id);
    try {
      const { error } = await supabase
        .from("edura_payment_requests")
        .update({
          status: "rejected",
          reviewer_email: email,
          reviewer_name: email.split("@")[0],
          reviewed_at: new Date().toISOString(),
          rejection_reason: reason.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id)
        .eq("status", "pending");
      if (error) throw error;
      await logAction(supabase, {
        email,
        role: isDev(email, roles.devEmails, roles.disabledEmails) ? "developer" : "admin",
        action: "payment_request_rejected",
        targetTable: "edura_payment_requests",
        recordId: row.id,
        details: { student: row.student_name, amount: Number(row.amount), reason: reason.trim() },
      });
      toast.success("Payment request rejected.");
      await load({ quiet: true });
    } catch (error) {
      toast.error(error.message || "Could not reject this payment request.");
    } finally {
      setBusyId("");
    }
  };

  if (!ready) {
    return <div className="ap-loading"><span className="spinner-border" /><p>Checking payment access…</p></div>;
  }

  if (!allowed) {
    return (
      <div className="ap-denied">
        <RiAlertLine />
        <h2>Payment access only</h2>
        <p>This page is reserved for administrators and developers.</p>
      </div>
    );
  }

  return (
    <div className="ap-page">
      <ToastContainer />
      <div className="ap-head">
        <div>
          <h1 className="ap-title">
            <span className="ap-title-ic"><RiWallet3Line /></span>
            Payment Requests
          </h1>
          <p className="ap-sub">
            Confirm manual bank transfers before they are registered on a child's payment record.
          </p>
          <div className="ap-pills" style={{ marginTop: 12 }}>
            <span className="ap-pill"><RiTimeLine /> {counts.pending} pending</span>
            <span className="ap-pill blue"><RiCheckLine /> {counts.approved} approved</span>
            {counts.rejected > 0 && <span className="ap-pill amber"><RiCloseLine /> {counts.rejected} rejected</span>}
          </div>
        </div>
        <div className="ap-actions">
          <button className="ap-btn ghost" onClick={() => load()} disabled={loading}>
            <RiRefreshLine /> Refresh
          </button>
        </div>
      </div>

      <div className="ap-card" style={{ marginBottom: 16 }}>
        <div className="ap-card-body">
          <div className="inventory-toolbar-row">
            <div className="scratch-search inventory-search">
              <RiSearchLine className="scratch-search-ic" />
              <input
                className="ap-input scratch-search-input"
                placeholder="Search student, reference, class or description…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <select
              className="ap-input"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter payment request status"
            >
              <option value="pending">Pending only</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="all">All requests</option>
            </select>
          </div>
        </div>
      </div>

      <div className="ap-card">
        <div className="ap-card-head">
          <span className="ic amber"><RiWallet3Line /></span>
          Transfer requests
          <span className="ap-card-sub">{filtered.length} shown</span>
        </div>
        <div className="ap-card-body ap-tablewrap">
          <table className="ap-table">
            <thead>
              <tr>
                <th>Received</th>
                <th>Student</th>
                <th>Items</th>
                <th>Amount</th>
                <th>Reference</th>
                <th>Session / Term</th>
                <th>Proof</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => {
                const items = Array.isArray(row.items) ? row.items : [];
                return (
                  <tr key={row.id}>
                    <td className="inventory-number" style={{ whiteSpace: "nowrap" }}>{when(row.created_at)}</td>
                    <td>
                      <strong>{row.student_name || "Unknown student"}</strong>
                      <div className="ap-muted" style={{ fontSize: "0.76rem" }}>
                        {row.class || "No class"} · {row.student_id}
                      </div>
                    </td>
                    <td>
                      {items.length ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          {items.map((item, index) => (
                            <span key={`${row.id}-${index}`} style={{ fontSize: "0.78rem" }}>
                              {item.label || item.description || "Fee"} — {money(item.amount)}
                            </span>
                          ))}
                        </div>
                      ) : (
                        row.description || "—"
                      )}
                    </td>
                    <td className="inventory-number">{money(row.amount)}</td>
                    <td>{row.reference || "—"}</td>
                    <td>{[row.session, row.term].filter(Boolean).join(" · ") || "—"}</td>
                    <td>
                      {row.proof_url ? (
                        <a className="ap-btn sm ghost" href={row.proof_url} target="_blank" rel="noopener noreferrer">
                          <RiFilePdfLine /> View
                        </a>
                      ) : (
                        <span className="ap-muted">—</span>
                      )}
                    </td>
                    <td>
                      <span className={`ap-badge ${statusTone[row.status] || "warn"}`}>{row.status}</span>
                      {row.rejection_reason ? (
                        <div className="ap-muted" style={{ fontSize: "0.72rem", marginTop: 4 }}>
                          {row.rejection_reason}
                        </div>
                      ) : null}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {row.status === "pending" ? (
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <button
                            className="ap-btn sm primary"
                            onClick={() => approve(row)}
                            disabled={busyId === row.id}
                          >
                            {busyId === row.id ? <span className="spinner-border spinner-border-sm" /> : <RiCheckLine />} Approve
                          </button>
                          <button
                            className="ap-btn sm ghost"
                            onClick={() => reject(row)}
                            disabled={busyId === row.id}
                          >
                            <RiCloseLine /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="ap-muted" style={{ fontSize: "0.76rem" }}>
                          {row.reviewed_at ? when(row.reviewed_at) : "—"}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9}>
                    <div className="ap-empty"><RiCheckLine /><span>No payment requests match this filter.</span></div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
