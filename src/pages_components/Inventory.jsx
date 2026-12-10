"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
  RiArchiveStackLine,
  RiAddLine,
  RiAlertLine,
  RiCalendarLine,
  RiCheckboxCircleLine,
  RiDatabase2Line,
  RiDownload2Line,
  RiEditLine,
  RiFilePdf2Line,
  RiFilter3Line,
  RiHistoryLine,
  RiMoneyDollarCircleLine,
  RiRefreshLine,
  RiSearchLine,
  RiShoppingBag3Line,
  RiStore3Line,
  RiTimeLine,
  RiUserLine,
} from "react-icons/ri";
import { supabase } from "../supabaseClient";
import { fetchAuthRoles, isAdmin, isDev } from "../utils/authUtils";
import { buildExportRows, exportCsv, exportPdf } from "../utils/tableExport";
import "../styles/AdminPages.css";
import "../styles/Inventory.css";

const money = (value) =>
  `₦${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const when = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
};

const initials = (name = "") =>
  String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || "")
    .join("") || "?";

const TABS = [
  ["overview", "Overview", RiDatabase2Line],
  ["items", "Stock Items", RiStore3Line],
  ["restock", "Restock", RiArchiveStackLine],
  ["issue", "Give Out", RiShoppingBag3Line],
  ["pending", "Awaiting Collection", RiTimeLine],
  ["history", "Audit History", RiHistoryLine],
];

export default function Inventory() {
  const [user, setUser] = useState(null);
  const [roles, setRoles] = useState({ adminEmails: [], devEmails: [], disabledEmails: [] });
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [setupError, setSetupError] = useState("");
  const [tab, setTab] = useState("overview");
  const [items, setItems] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [movements, setMovements] = useState([]);
  const [settings, setSettings] = useState({ session: "", term: "" });
  const [period, setPeriod] = useState({ session: "", term: "" });
  const [staffFilter, setStaffFilter] = useState("all");
  const [exporting, setExporting] = useState("");
  const periodTouched = useRef(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [lowOnly, setLowOnly] = useState(false);
  const [itemFormOpen, setItemFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemDraft, setItemDraft] = useState({
    name: "",
    category: "General",
    unit: "pcs",
    reorder_level: 5,
    unit_price: 0,
    payment_title: "",
    description: "",
  });
  const [restock, setRestock] = useState({ itemId: "", quantity: 1, unitCost: 0, note: "" });
  const [issue, setIssue] = useState({ purchaseId: "", quantity: 1, note: "" });
  const [manualIssue, setManualIssue] = useState({ itemId: "", studentName: "", className: "", quantity: 1, note: "" });
  const [busy, setBusy] = useState("");

  const email = user?.user_metadata?.email || user?.email || "";
  const staffName = email
    ? email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
    : "Inventory staff";
  const allowed = isAdmin(email, roles.adminEmails, roles.disabledEmails) || isDev(email, roles.devEmails, roles.disabledEmails);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!alive) return;
        setUser(data.user);
        setRoles(await fetchAuthRoles(supabase));
      } catch (error) {
        console.error("Inventory auth:", error);
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("edura_settings")
          .select("session,term")
          .limit(1);
        if (!alive || error) return;
        const row = Array.isArray(data) ? data[0] : data;
        const next = { session: row?.session || "", term: row?.term || "" };
        setSettings(next);
        setPeriod((current) => (periodTouched.current ? current : next));
      } catch {
        // The inventory still works; the period simply stays blank until the
        // admin Settings page is reachable.
      }
    })();
    return () => { alive = false; };
  }, []);

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!allowed) return;
    setLoading(true);
    setSetupError("");
    try {
      // Best-effort: turn any newly recorded resource payments into collection rows.
      try {
        await supabase.rpc("edura_inventory_sync_payments");
      } catch {
        // The migration may not have been applied yet; the setup notice below
        // gives the administrator the exact next step.
      }

      const [itemsRes, purchasesRes, movementsRes] = await Promise.all([
        supabase.from("edura_inventory_items").select("*").order("name", { ascending: true }),
        supabase.from("edura_resource_purchases").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("edura_inventory_movements").select("*").order("created_at", { ascending: false }).limit(300),
      ]);

      if (itemsRes.error) throw itemsRes.error;
      if (purchasesRes.error) throw purchasesRes.error;
      if (movementsRes.error) throw movementsRes.error;

      setItems(itemsRes.data || []);
      setPurchases(purchasesRes.data || []);
      setMovements(movementsRes.data || []);
      if (!quiet) toast.success("Inventory refreshed.");
    } catch (error) {
      const message = error?.message || "Could not load inventory.";
      if (/relation|does not exist|schema cache/i.test(message)) {
        setSetupError(message);
      } else {
        toast.error(message);
      }
    } finally {
      setLoading(false);
    }
  }, [allowed]);

  useEffect(() => {
    if (allowed) load({ quiet: true });
  }, [allowed, load]);

  const itemMap = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  const recordMatchesPeriod = useCallback((row) => {
    const sessionOk = !period.session || !row.session || row.session === period.session;
    const termOk = !period.term || !row.term || row.term === period.term;
    return sessionOk && termOk;
  }, [period]);

  const recordMatchesStaff = useCallback((row) => (
    staffFilter === "all" ||
    String(row.staff_email || "") === staffFilter ||
    String(row.staff_name || "") === staffFilter ||
    String(row.issued_by || "") === staffFilter
  ), [staffFilter]);

  const visibleMovements = useMemo(
    () => movements.filter((row) => recordMatchesPeriod(row) && recordMatchesStaff(row)),
    [movements, recordMatchesPeriod, recordMatchesStaff]
  );
  const visiblePurchases = useMemo(
    () => purchases.filter((row) => recordMatchesPeriod(row) && recordMatchesStaff(row)),
    [purchases, recordMatchesPeriod, recordMatchesStaff]
  );
  const visibleItems = useMemo(() => items.filter((item) => {
    const sessionOk = !period.session || !item.session || item.session === period.session ||
      visibleMovements.some((movement) => movement.item_id === item.id);
    const termOk = !period.term || !item.term || item.term === period.term ||
      visibleMovements.some((movement) => movement.item_id === item.id);
    const staffOk = staffFilter === "all" ||
      visibleMovements.some((movement) => movement.item_id === item.id);
    return sessionOk && termOk && staffOk;
  }), [items, period, staffFilter, visibleMovements]);

  const sessionOptions = useMemo(() => [...new Set([
    settings.session,
    ...items.map((item) => item.session),
    ...movements.map((movement) => movement.session),
    ...purchases.map((purchase) => purchase.session),
  ].map((value) => String(value || "").trim()).filter(Boolean))].sort(), [settings, items, movements, purchases]);
  const termOptions = useMemo(() => [...new Set([
    settings.term,
    ...items.map((item) => item.term),
    ...movements.map((movement) => movement.term),
    ...purchases.map((purchase) => purchase.term),
  ].map((value) => String(value || "").trim()).filter(Boolean))].sort(), [settings, items, movements, purchases]);
  const staffOptions = useMemo(() => {
    const found = new Map();
    movements.forEach((movement) => {
      const value = String(movement.staff_email || movement.staff_name || "").trim();
      if (!value) return;
      const label = movement.staff_name && movement.staff_email
        ? `${movement.staff_name} (${movement.staff_email})`
        : value;
      if (!found.has(value)) found.set(value, label);
    });
    purchases.forEach((purchase) => {
      const value = String(purchase.issued_by || "").trim();
      if (value && !found.has(value)) found.set(value, value);
    });
    return [...found.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [movements, purchases]);

  const categories = useMemo(() => {
    const list = ["all", ...new Set(visibleItems.map((item) => item.category).filter(Boolean))];
    if (category !== "all" && !list.includes(category)) list.push(category);
    return list;
  }, [visibleItems, category]);
  const paidPurchases = useMemo(
    () => visiblePurchases.filter((purchase) => purchase.status === "paid"),
    [visiblePurchases]
  );
  const lowStock = useMemo(
    () => visibleItems.filter((item) => Number(item.quantity) <= Number(item.reorder_level)),
    [visibleItems]
  );
  const totalUnits = useMemo(() => visibleItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0), [visibleItems]);
  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return visibleItems.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (lowOnly && Number(item.quantity) > Number(item.reorder_level)) return false;
      if (!query) return true;
      return [item.name, item.sku, item.category, item.payment_title]
        .some((value) => String(value || "").toLowerCase().includes(query));
    });
  }, [visibleItems, search, category, lowOnly]);

  const selectedPurchase = paidPurchases.find((purchase) => purchase.id === issue.purchaseId) || null;
  const selectedPurchaseItem = selectedPurchase ? itemMap.get(selectedPurchase.item_id) : null;
  const restockItem = itemMap.get(restock.itemId) || null;
  const manualIssueItem = itemMap.get(manualIssue.itemId) || null;

  const openNewItem = () => {
    setEditingItem(null);
    setItemDraft({
      name: "",
      category: "General",
      unit: "pcs",
      reorder_level: 5,
      unit_price: 0,
      payment_title: "",
      description: "",
    });
    setItemFormOpen(true);
  };

  const openEditItem = (item) => {
    setEditingItem(item);
    setItemDraft({
      name: item.name || "",
      category: item.category || "General",
      unit: item.unit || "pcs",
      reorder_level: item.reorder_level ?? 5,
      unit_price: item.unit_price ?? 0,
      payment_title: item.payment_title || "",
      description: item.description || "",
    });
    setItemFormOpen(true);
  };

  const submitItem = async (event) => {
    event.preventDefault();
    if (!itemDraft.name.trim()) { toast.warn("Give the item a name."); return; }
    if (!settings.session || !settings.term) {
      toast.error("Set the session and term in the admin Settings page first.");
      return;
    }
    setBusy("item");
    try {
      const payload = {
        name: itemDraft.name.trim(),
        category: itemDraft.category.trim() || "General",
        unit: itemDraft.unit.trim() || "pcs",
        reorder_level: Math.max(0, Number(itemDraft.reorder_level) || 0),
        unit_price: Math.max(0, Number(itemDraft.unit_price) || 0),
        payment_title: itemDraft.payment_title.trim() || itemDraft.name.trim(),
        description: itemDraft.description.trim(),
        session: settings.session,
        term: settings.term,
        updated_by: email,
        updated_at: new Date().toISOString(),
      };
      if (editingItem) {
        const { error } = await supabase.from("edura_inventory_items").update(payload).eq("id", editingItem.id);
        if (error) throw error;
        toast.success("Item updated.");
      } else {
        const { error } = await supabase.from("edura_inventory_items").insert([{
          id: crypto.randomUUID(),
          ...payload,
          quantity: 0,
          created_by: email,
          active: true,
        }]);
        if (error) throw error;
        toast.success("Item added to inventory.");
      }
      setItemFormOpen(false);
      setEditingItem(null);
      await load({ quiet: true });
    } catch (error) {
      toast.error(error.message || "Could not save item.");
    } finally {
      setBusy("");
    }
  };

  const applyMovement = async ({ type, itemId, quantity, unitCost = 0, note = "", purchase = null, student = null }) => {
    if (!settings.session || !settings.term) {
      throw new Error("Set the session and term in the admin Settings page first.");
    }
    const item = itemMap.get(itemId);
    const qty = Math.max(1, Number(quantity) || 0);
    if (!item) { toast.warn("Choose an item."); return; }
    if (type === "issue" && Number(item.quantity) < qty) {
      toast.error(`Only ${item.quantity} ${item.unit || "pcs"} of ${item.name} available. Record a restock first.`);
      return;
    }
    const id = crypto.randomUUID();
    const { error } = await supabase.rpc("edura_inventory_apply_movement", {
      p_id: id,
      p_item_id: itemId,
      p_type: type,
      p_quantity: qty,
      p_student_id: student?.id || purchase?.student_id || null,
      p_student_name: student?.name || purchase?.student_name || null,
      p_class: student?.className || purchase?.class || null,
      p_staff_email: email,
      p_staff_name: staffName,
      p_note: note || "",
      p_unit_cost: type === "restock" ? Number(unitCost) || 0 : 0,
      p_session: settings.session,
      p_term: settings.term,
      p_purchase_id: purchase?.id || null,
      p_created_at: new Date().toISOString(),
    });
    if (error) throw error;
    await load({ quiet: true });
  };

  const submitRestock = async (event) => {
    event.preventDefault();
    if (!restock.itemId) { toast.warn("Choose an item to restock."); return; }
    setBusy("restock");
    try {
      await applyMovement({
        type: "restock",
        itemId: restock.itemId,
        quantity: restock.quantity,
        unitCost: restock.unitCost,
        note: restock.note,
      });
      toast.success("Stock recorded. Available quantity updated.");
      setRestock({ itemId: restock.itemId, quantity: 1, unitCost: 0, note: "" });
    } catch (error) {
      toast.error(error.message || "Restock failed.");
    } finally {
      setBusy("");
    }
  };

  const submitIssue = async (event) => {
    event.preventDefault();
    if (!selectedPurchase) { toast.warn("Choose a paid resource to issue."); return; }
    setBusy("issue");
    try {
      await applyMovement({
        type: "issue",
        itemId: selectedPurchase.item_id,
        quantity: issue.quantity,
        note: issue.note,
        purchase: selectedPurchase,
      });
      toast.success(`Item issued to ${selectedPurchase.student_name}.`);
      setIssue({ purchaseId: "", quantity: 1, note: "" });
      await load({ quiet: true });
    } catch (error) {
      toast.error(error.message || "Could not issue item.");
    } finally {
      setBusy("");
    }
  };

  const submitManualIssue = async (event) => {
    event.preventDefault();
    if (!manualIssue.studentName.trim()) { toast.warn("Enter the student's name."); return; }
    setBusy("manual");
    try {
      await applyMovement({
        type: "issue",
        itemId: manualIssue.itemId,
        quantity: manualIssue.quantity,
        note: manualIssue.note,
        student: {
          id: null,
          name: manualIssue.studentName.trim(),
          className: manualIssue.className.trim(),
        },
      });
      toast.success("Item issued and recorded in the audit log.");
      setManualIssue({ itemId: "", studentName: "", className: "", quantity: 1, note: "" });
      await load({ quiet: true });
    } catch (error) {
      toast.error(error.message || "Could not issue item.");
    } finally {
      setBusy("");
    }
  };

  const syncPayments = async () => {
    setBusy("sync");
    try {
      const { data, error } = await supabase.rpc("edura_inventory_sync_payments");
      if (error) throw error;
      toast.success(`${Number(data || 0)} payment record(s) synced into inventory.`);
      await load({ quiet: true });
    } catch (error) {
      toast.error(error.message || "Could not sync payments. Run db/06_inventory.sql first.");
    } finally {
      setBusy("");
    }
  };

  const startIssue = (purchase) => {
    setIssue({ purchaseId: purchase.id, quantity: purchase.quantity || 1, note: "" });
    setTab("issue");
  };

  const resetFilters = () => {
    periodTouched.current = false;
    setPeriod(settings);
    setStaffFilter("all");
    setSearch("");
    setCategory("all");
    setLowOnly(false);
  };

  const runExport = async (format) => {
    if (exporting) return;
    setExporting(format);
    try {
      const payload = buildExportRows(tab, {
        items: tab === "items" ? filteredItems : visibleItems,
        movements: visibleMovements,
        purchases: visiblePurchases,
        settings,
        itemMap,
        filters: { ...period, staff: staffFilter },
      });
      if (format === "csv") exportCsv(payload);
      else await exportPdf(payload);
      toast.success(`${format.toUpperCase()} exported.`);
    } catch (error) {
      toast.warn(error.message || "Could not export this screen.");
    } finally {
      setExporting("");
    }
  };

  if (!ready) {
    return <div className="inventory-loading"><span className="spinner-border" /><p>Checking inventory access…</p></div>;
  }

  if (!allowed) {
    return (
      <div className="ap-denied">
        <RiAlertLine />
        <h2>Inventory access only</h2>
        <p>This page is reserved for administrators and developers. The staff member in charge should sign in with an authorised account.</p>
      </div>
    );
  }

  if (setupError) {
    return (
      <div className="ap-page">
        <ToastContainer />
        <div className="inventory-setup-card">
          <span className="inventory-setup-icon"><RiDatabase2Line /></span>
          <h2>Finish inventory setup</h2>
          <p>The inventory tables are not available yet. Run <code>db/06_inventory.sql</code> in the Supabase SQL editor, then retry.</p>
          <code className="inventory-setup-error">{setupError}</code>
          <button className="ap-btn primary" onClick={() => load()} disabled={loading}>
            {loading ? <span className="spinner-border spinner-border-sm" /> : <RiRefreshLine />} Retry setup
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ap-page inventory-page">
      <ToastContainer />

      <div className="ap-head">
        <div>
          <h1 className="ap-title">
            <span className="ap-title-ic"><RiStore3Line /></span>
            Inventory &amp; Resources
          </h1>
          <p className="ap-sub">
            Manage uniforms, textbooks and materials from payment to collection, with a full staff audit trail.
          </p>
          <div className="ap-pills inventory-pills">
            <span className="ap-pill"><RiStore3Line /> {visibleItems.length} item{visibleItems.length === 1 ? "" : "s"}</span>
            <span className="ap-pill blue"><RiArchiveStackLine /> {totalUnits} units in stock</span>
            {lowStock.length > 0 && <span className="ap-pill amber"><RiAlertLine /> {lowStock.length} low stock</span>}
            {paidPurchases.length > 0 && <span className="ap-pill"><RiTimeLine /> {paidPurchases.length} awaiting collection</span>}
            <span className="ap-pill blue"><RiCalendarLine /> {settings.session || "No session"} · {settings.term || "No term"}</span>
          </div>
        </div>
        <div className="ap-actions inventory-actions">
          <button className="ap-btn ghost" onClick={() => load()} disabled={loading || !!busy}>
            <RiRefreshLine /> Refresh
          </button>
          <button className="ap-btn primary" onClick={syncPayments} disabled={busy === "sync" || loading}>
            {busy === "sync" ? <span className="spinner-border spinner-border-sm" /> : <RiMoneyDollarCircleLine />}
            Sync payments
          </button>
        </div>
      </div>

      <div className="inventory-tabs" role="tablist" aria-label="Inventory sections">
        {TABS.map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? "active" : ""}
            onClick={() => setTab(key)}
          >
            <Icon /> {label}
          </button>
        ))}
      </div>

      <div className="inventory-filterbar ap-card">
        <div className="inventory-filter-heading">
          <span><RiFilter3Line /> Filters</span>
          <small>Session and term follow the admin Settings page by default.</small>
        </div>
        <div className="inventory-filter-controls">
          <label className="inventory-filter-field">
            <span>Session</span>
            <select className="ap-input" value={period.session} onChange={(event) => { periodTouched.current = true; setPeriod({ ...period, session: event.target.value }); }}>
              <option value="">All sessions</option>
              {sessionOptions.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="inventory-filter-field">
            <span>Term</span>
            <select className="ap-input" value={period.term} onChange={(event) => { periodTouched.current = true; setPeriod({ ...period, term: event.target.value }); }}>
              <option value="">All terms</option>
              {termOptions.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="inventory-filter-field">
            <span>Performed by</span>
            <select className="ap-input" value={staffFilter} onChange={(event) => setStaffFilter(event.target.value)}>
              <option value="all">All staff</option>
              {staffOptions.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
            </select>
          </label>
          <button className="ap-btn sm ghost inventory-filter-reset" type="button" onClick={resetFilters}>
            Reset
          </button>
          <div className="inventory-export-actions">
            <button className="ap-btn sm soft" type="button" onClick={() => runExport("csv")} disabled={!!exporting}>
              <RiDownload2Line /> {exporting === "csv" ? "Exporting…" : "CSV"}
            </button>
            <button className="ap-btn sm soft" type="button" onClick={() => runExport("pdf")} disabled={!!exporting}>
              <RiFilePdf2Line /> {exporting === "pdf" ? "Exporting…" : "PDF"}
            </button>
          </div>
        </div>
        {!settings.session || !settings.term ? (
          <div className="inventory-period-warning">
            <RiAlertLine /> Set the session and term in <a href="/setting">admin Settings</a> before adding stock. The inventory filters will pick them up automatically.
          </div>
        ) : (
          <div className="inventory-period-note"><RiCalendarLine /> Admin period: <strong>{settings.session} · {settings.term}</strong></div>
        )}
      </div>

      {tab === "overview" && (
        <>
          <div className="inventory-stats">
            <div className="inventory-stat">
              <span className="inventory-stat-icon"><RiStore3Line /></span>
              <div><span>Stock items</span><strong>{visibleItems.length}</strong><small>active catalogue</small></div>
            </div>
            <div className="inventory-stat">
              <span className="inventory-stat-icon blue"><RiArchiveStackLine /></span>
              <div><span>Units available</span><strong>{totalUnits}</strong><small>across all resources</small></div>
            </div>
            <div className="inventory-stat">
              <span className="inventory-stat-icon amber"><RiAlertLine /></span>
              <div><span>Low stock</span><strong>{lowStock.length}</strong><small>at or below reorder level</small></div>
            </div>
            <div className="inventory-stat">
              <span className="inventory-stat-icon gold"><RiTimeLine /></span>
              <div><span>Awaiting collection</span><strong>{paidPurchases.length}</strong><small>paid, not yet received</small></div>
            </div>
          </div>

          <div className="inventory-overview-grid">
            <div className="ap-card">
              <div className="ap-card-head">
                <span className="ic amber"><RiAlertLine /></span> Low stock &amp; reorder list
                <span className="ap-card-sub">{lowStock.length} item(s)</span>
              </div>
              <div className="ap-card-body">
                {lowStock.length === 0 ? (
                  <div className="ap-empty"><RiCheckboxCircleLine /><span>Every item is above its reorder level.</span></div>
                ) : (
                  <div className="inventory-list">
                    {lowStock.slice(0, 8).map((item) => (
                      <div className="inventory-list-row" key={item.id}>
                        <span className="inventory-item-avatar">{initials(item.name)}</span>
                        <div className="inventory-list-copy">
                          <strong>{item.name}</strong>
                          <small>{item.category} · {item.quantity} {item.unit} left · reorder at {item.reorder_level}</small>
                        </div>
                        <button className="ap-btn sm soft" onClick={() => { setRestock({ itemId: item.id, quantity: 1, unitCost: Number(item.unit_price) || 0, note: "" }); setTab("restock"); }}>
                          Restock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="ap-card">
              <div className="ap-card-head">
                <span className="ic blue"><RiHistoryLine /></span> Recent stock activity
                <span className="ap-card-sub">last {Math.min(visibleMovements.length, 8)}</span>
              </div>
              <div className="ap-card-body">
                {visibleMovements.length === 0 ? (
                  <div className="ap-empty"><RiHistoryLine /><span>No stock movements recorded yet.</span></div>
                ) : (
                  <div className="inventory-list">
                    {visibleMovements.slice(0, 8).map((movement) => (
                      <div className="inventory-list-row" key={movement.id}>
                        <span className={`inventory-movement-icon ${movement.type}`}><RiArchiveStackLine /></span>
                        <div className="inventory-list-copy">
                          <strong>{movement.type === "restock" ? "Restocked" : movement.type === "issue" ? "Given out" : movement.type} · {movement.item_name}</strong>
                          <small>{movement.quantity} unit(s) · {movement.staff_name || movement.staff_email || "Unknown staff"} · {when(movement.created_at)}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {tab === "items" && (
        <>
          <div className="inventory-toolbar ap-card">
            <div className="inventory-toolbar-row">
              <div className="scratch-search inventory-search">
                <RiSearchLine className="scratch-search-ic" />
                <input
                  className="ap-input scratch-search-input"
                  placeholder="Search item, SKU, category or payment title…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <select className="ap-input" value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category">
                {categories.map((value) => <option key={value} value={value}>{value === "all" ? "All categories" : value}</option>)}
              </select>
              <label className="inventory-check"><input type="checkbox" checked={lowOnly} onChange={(event) => setLowOnly(event.target.checked)} /> Low stock only</label>
              <button className="ap-btn primary" onClick={openNewItem}><RiAddLine /> Add item</button>
            </div>
          </div>

          {itemFormOpen && (
            <form className="ap-card inventory-form-card" onSubmit={submitItem}>
              <div className="ap-card-head">
                <span className="ic blue"><RiStore3Line /></span>
                {editingItem ? "Edit item" : "Add inventory item"}
                <button type="button" className="ap-btn sm ghost" onClick={() => setItemFormOpen(false)}>Close</button>
              </div>
              <div className="ap-card-body">
                <div className="inventory-form-grid">
                  <label className="ap-field"><span className="ap-label">Item name</span><input className="ap-input" value={itemDraft.name} onChange={(event) => setItemDraft({ ...itemDraft, name: event.target.value })} placeholder="e.g. Primary Uniform" required /></label>
                  <label className="ap-field"><span className="ap-label">Category</span><input className="ap-input" value={itemDraft.category} onChange={(event) => setItemDraft({ ...itemDraft, category: event.target.value })} placeholder="Uniforms / Textbooks" /></label>
                  <label className="ap-field"><span className="ap-label">Unit</span><input className="ap-input" value={itemDraft.unit} onChange={(event) => setItemDraft({ ...itemDraft, unit: event.target.value })} placeholder="pcs" /></label>
                  <label className="ap-field"><span className="ap-label">Unit price (₦)</span><input type="number" min="0" className="ap-input" value={itemDraft.unit_price} onChange={(event) => setItemDraft({ ...itemDraft, unit_price: event.target.value })} /></label>
                  <label className="ap-field"><span className="ap-label">Reorder level</span><input type="number" min="0" className="ap-input" value={itemDraft.reorder_level} onChange={(event) => setItemDraft({ ...itemDraft, reorder_level: event.target.value })} /></label>
                  <label className="ap-field"><span className="ap-label">Payment title match</span><input className="ap-input" value={itemDraft.payment_title} onChange={(event) => setItemDraft({ ...itemDraft, payment_title: event.target.value })} placeholder="Defaults to item name" /></label>
                  <label className="ap-field inventory-full"><span className="ap-label">Description</span><input className="ap-input" value={itemDraft.description} onChange={(event) => setItemDraft({ ...itemDraft, description: event.target.value })} placeholder="Optional note for staff" /></label>
                </div>
                <div className="inventory-form-actions">
                  <button type="button" className="ap-btn ghost" onClick={() => setItemFormOpen(false)}>Cancel</button>
                  <button type="submit" className="ap-btn primary" disabled={busy === "item"}>
                    {busy === "item" ? <span className="spinner-border spinner-border-sm" /> : <RiCheckboxCircleLine />}
                    {editingItem ? "Save changes" : "Add item"}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="ap-card inventory-table-card">
            <div className="ap-card-head">
              <span className="ic blue"><RiArchiveStackLine /></span> Stock catalogue
              <span className="ap-card-sub">{filteredItems.length} shown</span>
            </div>
            <div className="ap-card-body ap-tablewrap">
              <table className="ap-table inventory-table">
                <thead>
                  <tr><th>Item</th><th>Category</th><th>In stock</th><th>Reorder</th><th>Unit price</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {filteredItems.map((item) => {
                    const low = Number(item.quantity) <= Number(item.reorder_level);
                    return (
                      <tr key={item.id}>
                        <td><div className="inventory-item-cell"><span className="inventory-item-avatar">{initials(item.name)}</span><div><strong>{item.name}</strong><small>{item.payment_title ? `Payment title: ${item.payment_title}` : item.sku || "No payment title"}</small></div></div></td>
                        <td>{item.category}</td>
                        <td className="inventory-number">{item.quantity} <small>{item.unit}</small></td>
                        <td className="inventory-number">{item.reorder_level}</td>
                        <td className="inventory-number">{money(item.unit_price)}</td>
                        <td><span className={`ap-badge ${low ? "warn" : "ok"}`}>{low ? "Low stock" : "In stock"}</span></td>
                        <td><div className="inventory-row-actions">
                          <button className="ap-btn sm soft" onClick={() => { setRestock({ itemId: item.id, quantity: 1, unitCost: Number(item.unit_price) || 0, note: "" }); setTab("restock"); }}>Restock</button>
                          <button className="ap-btn sm ghost" onClick={() => openEditItem(item)}><RiEditLine /> Edit</button>
                        </div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredItems.length === 0 && <div className="ap-empty"><RiSearchLine /><span>No items match this filter.</span></div>}
            </div>
          </div>
        </>
      )}

      {tab === "restock" && (
        <div className="inventory-form-layout">
          <form className="ap-card inventory-form-card" onSubmit={submitRestock}>
            <div className="ap-card-head"><span className="ic amber"><RiArchiveStackLine /></span> Record a restock</div>
            <div className="ap-card-body">
              <div className="inventory-form-grid">
                <label className="ap-field inventory-full"><span className="ap-label">Item</span>
                  <select className="ap-input" value={restock.itemId} onChange={(event) => setRestock({ ...restock, itemId: event.target.value })} required>
                    <option value="" disabled>Choose an item</option>
                    {items.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.quantity} {item.unit} available</option>)}
                  </select>
                </label>
                <label className="ap-field"><span className="ap-label">Quantity received</span><input type="number" min="1" className="ap-input" value={restock.quantity} onChange={(event) => setRestock({ ...restock, quantity: event.target.value })} required /></label>
                <label className="ap-field"><span className="ap-label">Unit cost (₦)</span><input type="number" min="0" className="ap-input" value={restock.unitCost} onChange={(event) => setRestock({ ...restock, unitCost: event.target.value })} /></label>
                <label className="ap-field inventory-full"><span className="ap-label">Note / supplier</span><input className="ap-input" value={restock.note} onChange={(event) => setRestock({ ...restock, note: event.target.value })} placeholder="e.g. September uniform delivery" /></label>
              </div>
              {restockItem && <div className="inventory-callout"><strong>{restockItem.name}</strong> currently has {restockItem.quantity} {restockItem.unit} in stock. After this restock it will have {Number(restockItem.quantity) + (Number(restock.quantity) || 0)}.</div>}
              <div className="inventory-form-actions"><button className="ap-btn primary" type="submit" disabled={busy === "restock"}>{busy === "restock" ? <span className="spinner-border spinner-border-sm" /> : <RiCheckboxCircleLine />} Save restock</button></div>
            </div>
          </form>

          <div className="ap-card">
            <div className="ap-card-head"><span className="ic blue"><RiHistoryLine /></span> Recent restocks</div>
            <div className="ap-card-body">
              <div className="inventory-list">
                {visibleMovements.filter((movement) => movement.type === "restock").slice(0, 8).map((movement) => (
                  <div className="inventory-list-row" key={movement.id}>
                    <span className="inventory-movement-icon restock"><RiArchiveStackLine /></span>
                    <div className="inventory-list-copy"><strong>{movement.item_name}</strong><small>+{movement.quantity} units · {movement.staff_name || movement.staff_email} · {when(movement.created_at)}</small></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "issue" && (
        <div className="inventory-form-layout">
          <form className="ap-card inventory-form-card" onSubmit={submitIssue}>
            <div className="ap-card-head"><span className="ic blue"><RiShoppingBag3Line /></span> Give out a paid resource</div>
            <div className="ap-card-body">
              {paidPurchases.length === 0 ? (
                <div className="ap-empty"><RiCheckboxCircleLine /><span>No paid resources are awaiting collection.</span></div>
              ) : (
                <>
                  <label className="ap-field"><span className="ap-label">Paid resource</span>
                    <select className="ap-input" value={issue.purchaseId} onChange={(event) => {
                      const purchase = paidPurchases.find((row) => row.id === event.target.value);
                      setIssue({ purchaseId: event.target.value, quantity: purchase?.quantity || 1, note: "" });
                    }} required>
                      <option value="" disabled>Choose a paid resource</option>
                      {paidPurchases.map((purchase) => {
                        const item = itemMap.get(purchase.item_id);
                        return <option key={purchase.id} value={purchase.id}>{purchase.student_name} · {item?.name || "Item"} ×{purchase.quantity} · {purchase.class || "No class"}</option>;
                      })}
                    </select>
                  </label>
                  {selectedPurchase && (
                    <div className={`inventory-callout ${selectedPurchaseItem && Number(selectedPurchaseItem.quantity) < Number(issue.quantity) ? "danger" : ""}`}>
                      <strong>{selectedPurchase.student_name}</strong> paid for {selectedPurchase.quantity} × {selectedPurchaseItem?.name}. {selectedPurchaseItem ? `${selectedPurchaseItem.quantity} available in stock.` : "Item is missing from the catalogue."}
                    </div>
                  )}
                  <label className="ap-field"><span className="ap-label">Quantity to give out</span><input type="number" min="1" className="ap-input" value={issue.quantity} onChange={(event) => setIssue({ ...issue, quantity: event.target.value })} /></label>
                  <label className="ap-field"><span className="ap-label">Note</span><input className="ap-input" value={issue.note} onChange={(event) => setIssue({ ...issue, note: event.target.value })} placeholder="Optional collection note" /></label>
                  <div className="inventory-form-actions"><button className="ap-btn primary" type="submit" disabled={busy === "issue" || !selectedPurchase}>{busy === "issue" ? <span className="spinner-border spinner-border-sm" /> : <RiShoppingBag3Line />} Confirm hand-over</button></div>
                </>
              )}
            </div>
          </form>

          <form className="ap-card inventory-form-card" onSubmit={submitManualIssue}>
            <div className="ap-card-head"><span className="ic amber"><RiUserLine /></span> Manual issue (no linked payment)</div>
            <div className="ap-card-body">
              <label className="ap-field"><span className="ap-label">Item</span>
                <select className="ap-input" value={manualIssue.itemId} onChange={(event) => setManualIssue({ ...manualIssue, itemId: event.target.value })} required>
                  <option value="" disabled>Choose an item</option>
                  {items.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.quantity} {item.unit}</option>)}
                </select>
              </label>
              <div className="inventory-form-grid">
                <label className="ap-field"><span className="ap-label">Student name</span><input className="ap-input" value={manualIssue.studentName} onChange={(event) => setManualIssue({ ...manualIssue, studentName: event.target.value })} required /></label>
                <label className="ap-field"><span className="ap-label">Class</span><input className="ap-input" value={manualIssue.className} onChange={(event) => setManualIssue({ ...manualIssue, className: event.target.value })} /></label>
                <label className="ap-field"><span className="ap-label">Quantity</span><input type="number" min="1" className="ap-input" value={manualIssue.quantity} onChange={(event) => setManualIssue({ ...manualIssue, quantity: event.target.value })} /></label>
              </div>
              <label className="ap-field"><span className="ap-label">Note</span><input className="ap-input" value={manualIssue.note} onChange={(event) => setManualIssue({ ...manualIssue, note: event.target.value })} placeholder="Why is this being given manually?" /></label>
              {manualIssueItem && <div className="inventory-callout">Available now: <strong>{manualIssueItem.quantity} {manualIssueItem.unit}</strong>.</div>}
              <div className="inventory-form-actions"><button className="ap-btn ghost" type="submit" disabled={busy === "manual"}>{busy === "manual" ? <span className="spinner-border spinner-border-sm" /> : <RiUserLine />} Record manual issue</button></div>
            </div>
          </form>
        </div>
      )}

      {tab === "pending" && (
        <div className="ap-card inventory-table-card">
          <div className="ap-card-head"><span className="ic amber"><RiTimeLine /></span> Paid but not yet collected <span className="ap-card-sub">{paidPurchases.length} pending</span></div>
          <div className="ap-card-body ap-tablewrap">
            <table className="ap-table inventory-table">
              <thead><tr><th>Student</th><th>Class</th><th>Resource</th><th>Qty</th><th>Amount paid</th><th>Stock</th><th>Action</th></tr></thead>
              <tbody>
                {paidPurchases.map((purchase) => {
                  const item = itemMap.get(purchase.item_id);
                  const ready = item && Number(item.quantity) >= Number(purchase.quantity);
                  return (
                    <tr key={purchase.id}>
                      <td><strong>{purchase.student_name}</strong></td>
                      <td>{purchase.class || "—"}</td>
                      <td>{item?.name || "Item removed"}</td>
                      <td className="inventory-number">{purchase.quantity}</td>
                      <td className="inventory-number">{money(purchase.amount_paid)}</td>
                      <td><span className={`ap-badge ${ready ? "ok" : "warn"}`}>{ready ? "Ready" : "Out of stock"}</span></td>
                      <td><button className="ap-btn sm soft" onClick={() => startIssue(purchase)}><RiShoppingBag3Line /> Give out</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {paidPurchases.length === 0 && <div className="ap-empty"><RiCheckboxCircleLine /><span>No outstanding collections.</span></div>}
          </div>
        </div>
      )}

      {tab === "history" && (
        <div className="ap-card inventory-table-card">
          <div className="ap-card-head"><span className="ic blue"><RiHistoryLine /></span> Staff audit &amp; stock history <span className="ap-card-sub">last {visibleMovements.length}</span></div>
          <div className="ap-card-body ap-tablewrap">
            <table className="ap-table inventory-table">
              <thead><tr><th>When</th><th>Action</th><th>Item</th><th>Qty</th><th>Student</th><th>Staff</th><th>Note</th></tr></thead>
              <tbody>
                {visibleMovements.map((movement) => (
                  <tr key={movement.id}>
                    <td>{when(movement.created_at)}</td>
                    <td><span className={`inventory-movement-pill ${movement.type}`}>{movement.type}</span></td>
                    <td>{movement.item_name}</td>
                    <td className="inventory-number">{movement.type === "issue" ? "−" : "+"}{movement.quantity}</td>
                    <td>{movement.student_name || "—"}</td>
                    <td>{movement.staff_name || movement.staff_email || "—"}</td>
                    <td className="inventory-note-cell">{movement.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibleMovements.length === 0 && <div className="ap-empty"><RiHistoryLine /><span>No audit history yet.</span></div>}
          </div>
        </div>
      )}
    </div>
  );
}
