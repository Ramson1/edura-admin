"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Container, Row, Col, Card, Button, Form, Spinner, Modal } from "react-bootstrap";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
  RiDownloadLine,
  RiTicket2Line,
  RiRefreshLine,
  RiSearchLine,
  RiShieldCheckLine,
  RiTeamLine,
  RiErrorWarningLine,
  RiCheckboxCircleLine,
} from "react-icons/ri";
import { supabase } from "../supabaseClient.js";
import { fetchAuthRoles, isDev } from "../utils/authUtils";
import "../styles/AdminPages.css";
import "../styles/ScratchCards.css";

const SCHOOL_NAME = "EDURA";
const DEV_SUPPORT_EMAIL = "info@edura.online";
const CARD_W_MM = 85.6;
const CARD_H_MM = 54;
const CARD_W = `${CARD_W_MM}mm`;
const CARD_H = `${CARD_H_MM}mm`;
const PAGE_SIZE = 250;
const GRID_SIZE = 12;

const STUDENT_PORTAL_URL = "https://student.edura.online";

const pinOf = (student) => String(student?.token || "").trim().toUpperCase();
const fileSafe = (value) =>
  String(value || "card").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "card";

const nameSize = (value) => {
  const length = String(value || "").trim().length;
  if (length > 52) return "1.8mm";
  if (length > 44) return "1.95mm";
  if (length > 36) return "2.1mm";
  if (length > 28) return "2.3mm";
  if (length > 20) return "2.55mm";
  return "2.85mm";
};

const pinSize = (value) => {
  const length = String(value || "").length;
  if (length > 14) return "3mm";
  if (length > 10) return "4.2mm";
  if (length > 7) return "5.2mm";
  return "6.4mm";
};

const styles = {
  card: {
    width: CARD_W,
    height: CARD_H,
    borderRadius: "3.2mm",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    background: "linear-gradient(180deg, #ffffff 0%, #f8fbff 100%)",
    color: "#101828",
    border: "0.25mm solid #d7e2f1",
    boxShadow: "0 2mm 5mm rgba(16, 24, 40, 0.18)",
    fontFamily: "Arial, Helvetica, sans-serif",
    position: "relative",
  },
  topAccent: {
    height: "1.35mm",
    flex: "0 0 1.35mm",
    background: "linear-gradient(90deg, #012465 0%, #004bb5 48%, #fea919 100%)",
  },
  layout: {
    flex: 1,
    minHeight: 0,
    display: "flex",
  },
  main: {
    width: "60mm",
    padding: "2.4mm 3.3mm 1.8mm",
    display: "flex",
    flexDirection: "column",
    gap: "1.55mm",
    position: "relative",
    background: "linear-gradient(180deg, #ffffff 0%, #f8fbff 100%)",
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: "2.4mm",
    minHeight: "9mm",
    position: "relative",
    zIndex: 1,
  },
  logoTile: {
    width: "9mm",
    height: "9mm",
    flex: "0 0 9mm",
    borderRadius: "2.2mm",
    background: "#ffffff",
    border: "0.2mm solid #e3ebf7",
    boxShadow: "0 0.6mm 1.4mm rgba(1, 36, 101, 0.12)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  logo: {
    height: "7.2mm",
    width: "7.2mm",
    objectFit: "contain",
  },
  brandText: {
    minWidth: 0,
    flex: 1,
  },
  schoolName: {
    fontSize: "3.3mm",
    lineHeight: 1.02,
    fontWeight: 900,
    color: "#012465",
    letterSpacing: "-0.04mm",
  },
  schoolTagline: {
    marginTop: "0.3mm",
    fontSize: "1.18mm",
    lineHeight: 1.1,
    fontWeight: 700,
    letterSpacing: "0.26mm",
    color: "#667085",
    textTransform: "uppercase",
  },
  titleRow: {
    display: "flex",
    alignItems: "center",
    gap: "1.2mm",
    flexWrap: "wrap",
    marginTop: "0.9mm",
  },
  cardTitle: {
    display: "inline-flex",
    alignItems: "center",
    padding: "0.38mm 1.2mm",
    borderRadius: "999px",
    background: "#fff4dd",
    border: "0.2mm solid #f7d488",
    color: "#8a5a00",
    fontSize: "1.4mm",
    lineHeight: 1,
    fontWeight: 800,
    letterSpacing: "0.22mm",
    textTransform: "uppercase",
  },
  sessionBadge: {
    display: "inline-flex",
    alignItems: "center",
    gap: "0.6mm",
    fontSize: "1.18mm",
    lineHeight: 1.1,
    fontWeight: 700,
    letterSpacing: "0.1mm",
    color: "#012465",
    whiteSpace: "nowrap",
  },
  sessionDot: {
    width: "0.9mm",
    height: "0.9mm",
    borderRadius: "50%",
    background: "#fea919",
    display: "inline-block",
    flex: "0 0 0.9mm",
  },
  studentRow: {
    display: "grid",
    gridTemplateColumns: "2fr 1fr",
    gap: "1.6mm",
    position: "relative",
    zIndex: 1,
  },
  infoBlock: {
    minWidth: 0,
    padding: "1.05mm 1.4mm 1.15mm",
    background: "#f5f9ff",
    border: "0.18mm solid #e3ebf7",
    borderLeft: "0.85mm solid #fea919",
    borderRadius: "0 1.4mm 1.4mm 0",
  },
  infoLabel: {
    fontSize: "1.3mm",
    lineHeight: 1.2,
    fontWeight: 700,
    letterSpacing: "0.16mm",
    color: "#667085",
    textTransform: "uppercase",
  },
  infoValue: {
    marginTop: "0.35mm",
    fontSize: "2.6mm",
    lineHeight: 1.08,
    fontWeight: 800,
    color: "#012465",
    overflowWrap: "break-word",
    wordBreak: "break-word",
    whiteSpace: "normal",
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
  },
  pinPanel: {
    height: "13.4mm",
    flex: "0 0 13.4mm",
    display: "flex",
    alignItems: "center",
    gap: "2.4mm",
    padding: "1.2mm 2.2mm 1.2mm 2.4mm",
    borderRadius: "2.3mm",
    background: "linear-gradient(135deg, #012465 0%, #003a8f 58%, #004bb5 100%)",
    border: "0.2mm solid rgba(254, 169, 25, 0.5)",
    boxShadow: "0 1.2mm 2.8mm rgba(1, 36, 101, 0.24)",
    position: "relative",
    overflow: "hidden",
  },
  pinGlow: {
    position: "absolute",
    right: "-4mm",
    top: "-5mm",
    width: "16mm",
    height: "16mm",
    borderRadius: "50%",
    background: "rgba(254, 169, 25, 0.12)",
  },
  pinPanelAccent: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: "1.1mm",
    background: "#fea919",
  },
  pinMeta: {
    display: "flex",
    flexDirection: "column",
    gap: "0.5mm",
    width: "14mm",
    flex: "0 0 14mm",
    position: "relative",
    zIndex: 1,
  },
  pinLabel: {
    fontSize: "1.45mm",
    lineHeight: 1,
    fontWeight: 900,
    letterSpacing: "0.2mm",
    color: "#ffd47a",
    textTransform: "uppercase",
  },
  pinHint: {
    fontSize: "1.2mm",
    lineHeight: 1.2,
    fontWeight: 700,
    letterSpacing: "0.12mm",
    color: "#c7d2fe",
    textTransform: "uppercase",
  },
  pinValueWrap: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    justifyContent: "flex-end",
    paddingLeft: "1.2mm",
    borderLeft: "0.18mm solid rgba(255, 255, 255, 0.18)",
    position: "relative",
    zIndex: 1,
  },
  pinValue: {
    fontFamily: "'Courier New', Courier, monospace",
    lineHeight: 1,
    fontWeight: 900,
    letterSpacing: "0.45mm",
    color: "#ffffff",
    textShadow: "0 0.35mm 0.8mm rgba(0, 0, 0, 0.28)",
    whiteSpace: "nowrap",
    textAlign: "right",
  },
  pinRing: {
    position: "absolute",
    right: "0.4mm",
    bottom: "-2.4mm",
    width: "6mm",
    height: "6mm",
    borderRadius: "50%",
    border: "0.3mm solid rgba(255, 255, 255, 0.14)",
  },
  howTo: {
    position: "relative",
    zIndex: 1,
    padding: "0.1mm 0.2mm 0",
  },
  howToHead: {
    display: "flex",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: "1mm",
  },
  sectionLabel: {
    fontSize: "1.5mm",
    lineHeight: 1.2,
    fontWeight: 900,
    letterSpacing: "0.22mm",
    color: "#012465",
    textTransform: "uppercase",
  },
  howToHint: {
    fontSize: "1.15mm",
    lineHeight: 1.2,
    fontWeight: 700,
    color: "#98a2b3",
    letterSpacing: "0.1mm",
  },
  steps: {
    marginTop: "0.7mm",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "0.9mm",
    fontSize: "1.3mm",
    lineHeight: 1.25,
    color: "#475467",
  },
  step: {
    display: "flex",
    alignItems: "center",
    gap: "0.7mm",
    minWidth: 0,
  },
  stepNumber: {
    width: "3.1mm",
    height: "3.1mm",
    flex: "0 0 3.1mm",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "50%",
    background: "linear-gradient(135deg, #012465, #004bb5)",
    color: "#ffffff",
    fontSize: "1.35mm",
    fontWeight: 900,
    boxShadow: "0 0.3mm 0.8mm rgba(1, 36, 101, 0.22)",
  },
  stepText: {
    lineHeight: 1.2,
    color: "#475467",
    fontWeight: 600,
  },
  stepUrl: {
    fontSize: "1.22mm",
    lineHeight: 1.2,
    fontWeight: 700,
    color: "#004bb5",
    wordBreak: "break-all",
  },
  note: {
    marginTop: "auto",
    display: "flex",
    alignItems: "flex-start",
    gap: "0.8mm",
    paddingTop: "0.5mm",
    borderTop: "0.18mm solid #e8eef8",
    fontSize: "1.35mm",
    lineHeight: 1.3,
    color: "#667085",
    position: "relative",
    zIndex: 1,
  },
  noteDot: {
    width: "1.05mm",
    height: "1.05mm",
    flex: "0 0 1.05mm",
    borderRadius: "50%",
    background: "#fea919",
    marginTop: "0.35mm",
  },
  photoPanel: {
    flex: 1,
    minWidth: 0,
    position: "relative",
    overflow: "hidden",
    background: "#012465",
    borderLeft: "0.5mm solid rgba(254, 169, 25, 0.85)",
  },
  photo: {
    position: "absolute",
    inset: 0,
    backgroundImage: "url('/site/gallery-graduation.jpg')",
    backgroundSize: "cover",
    backgroundRepeat: "no-repeat",
    backgroundPosition: "center 28%",
  },
  photoOverlay: {
    position: "absolute",
    inset: 0,
    background:
      "linear-gradient(180deg, rgba(1, 36, 101, 0.3) 0%, rgba(1, 36, 101, 0.78) 56%, rgba(1, 36, 101, 0.97) 100%)",
  },
  photoOnly: {
    position: "absolute",
    inset: 0,
    background: "linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, transparent 34%)",
  },
  photoContent: {
    position: "absolute",
    inset: 0,
    padding: "2.4mm 1.8mm 2mm",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    color: "#ffffff",
  },
  photoBrand: {
    fontSize: "1.5mm",
    lineHeight: 1,
    fontWeight: 900,
    letterSpacing: "0.45mm",
    color: "#ffffff",
    textTransform: "uppercase",
  },
  photoBrandLine: {
    width: "7mm",
    height: "0.25mm",
    borderRadius: "999px",
    background: "#fea919",
    margin: "0.9mm 0 0.8mm",
  },
  photoBrandSub: {
    fontSize: "1.15mm",
    lineHeight: 1.2,
    fontWeight: 700,
    letterSpacing: "0.22mm",
    color: "#dbeafe",
    textTransform: "uppercase",
  },
  accessBox: {
    marginTop: "3.6mm",
    width: "100%",
    padding: "1.55mm 1.3mm",
    borderRadius: "1.6mm",
    background: "rgba(1, 24, 58, 0.5)",
    border: "0.18mm solid rgba(255, 255, 255, 0.16)",
    textAlign: "left",
  },
  accessTitle: {
    marginBottom: "1.2mm",
    fontSize: "1.3mm",
    lineHeight: 1,
    fontWeight: 900,
    letterSpacing: "0.16mm",
    color: "#ffd47a",
    textTransform: "uppercase",
  },
  accessSteps: {
    display: "flex",
    flexDirection: "column",
    gap: "1.7mm",
  },
  accessStep: {
    display: "flex",
    alignItems: "flex-start",
    gap: "1mm",
  },
  accessNum: {
    width: "3.3mm",
    height: "3.3mm",
    flex: "0 0 3.3mm",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "50%",
    background: "#fea919",
    color: "#012465",
    fontSize: "1.3mm",
    fontWeight: 900,
  },
  accessText: {
    minWidth: 0,
    fontSize: "1.48mm",
    lineHeight: 1.28,
    fontWeight: 600,
    color: "#e4edf9",
    overflowWrap: "break-word",
  },
  accessUrl: {
    display: "inline-block",
    fontSize: "1.2mm",
    lineHeight: 1.2,
    fontWeight: 700,
    color: "#ffd47a",
    wordBreak: "break-all",
  },
  accessBadge: {
    marginTop: "auto",
    padding: "0.55mm 1.4mm",
    borderRadius: "999px",
    border: "0.18mm solid rgba(254, 169, 25, 0.65)",
    color: "#ffd47a",
    fontSize: "0.98mm",
    lineHeight: 1,
    fontWeight: 800,
    letterSpacing: "0.18mm",
    textTransform: "uppercase",
  },
  footer: {
    height: "7.2mm",
    flex: "0 0 7.2mm",
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    justifyContent: "center",
    gap: "0.9mm",
    padding: "0.7mm 2.8mm",
    background: "linear-gradient(90deg, #012465 0%, #004bb5 100%)",
    borderTop: "0.25mm solid #fea919",
    color: "#dbeafe",
    fontSize: "1.42mm",
    lineHeight: 1.15,
    letterSpacing: "0.02mm",
  },
  footerRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "2mm",
    minWidth: 0,
    whiteSpace: "nowrap",
    overflow: "hidden",
  },
  footerAddress: {
    display: "inline-block",
    maxWidth: "50mm",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  footerSoft: {
    color: "#dbeafe",
    fontWeight: 600,
    whiteSpace: "nowrap",
  },
  footerBrand: {
    display: "inline-flex",
    alignItems: "center",
    gap: "0.7mm",
    flex: "0 0 auto",
    fontWeight: 700,
    color: "#ffffff",
    whiteSpace: "nowrap",
    fontSize: "1.2mm",
  },
  footerDot: {
    width: "1.1mm",
    height: "1.1mm",
    flex: "0 0 1.1mm",
    borderRadius: "50%",
    background: "#fea919",
    display: "inline-block",
  },
};

function ScratchCard({ student, schoolSettings, innerRef }) {
  const pin = pinOf(student);
  const name = student?.name || "Unnamed Student";
  const studentClass = student?.class || "—";
  const contact = schoolSettings?.contact || {};
  const address = contact.address || "EDURA Learning Campus, Abuja, Nigeria.";
  const phone = contact.phone || "+2349024787192";
  const email = contact.email || "info@edura.online";

  return (
    <div style={styles.card} ref={innerRef}>
      <div style={styles.topAccent} />
      <div style={styles.layout}>
        <div style={styles.main}>
          <div style={styles.header}>
            <div style={styles.logoTile}>
              <img src="/logo.png" alt="EDURA logo" crossOrigin="anonymous" style={styles.logo} />
            </div>
            <div style={styles.brandText}>
              <div style={styles.schoolName}>{SCHOOL_NAME}</div>
              <div style={styles.schoolTagline}>A smarter education era</div>
              <div style={styles.titleRow}>
                <span style={styles.cardTitle}>Result Scratch Card</span>
              </div>
            </div>
          </div>

          <div style={styles.studentRow}>
            <div style={styles.infoBlock}>
              <div style={styles.infoLabel}>Student Name</div>
              <div style={{ ...styles.infoValue, fontSize: nameSize(name) }} title={name}>
                {name}
              </div>
            </div>
            <div style={styles.infoBlock}>
              <div style={styles.infoLabel}>Class</div>
              <div
                style={{ ...styles.infoValue, fontSize: studentClass.length > 12 ? "2.1mm" : "2.35mm" }}
                title={studentClass}
              >
                {studentClass}
              </div>
            </div>
          </div>

          <div style={styles.pinPanel}>
            <span style={styles.pinGlow} />
            <span style={styles.pinPanelAccent} />
            <span style={styles.pinRing} />
            <div style={styles.pinMeta}>
              <div style={styles.pinLabel}>Access PIN</div>
              <div style={styles.pinHint}>Keep private</div>
            </div>
            <div style={styles.pinValueWrap}>
              <div
                style={{
                  ...styles.pinValue,
                  fontSize: pin ? pinSize(pin) : "3.9mm",
                  color: pin ? "#ffffff" : "#fecaca",
                  letterSpacing: pin ? "0.45mm" : "0.18mm",
                }}
              >
                {pin || "NOT ASSIGNED"}
              </div>
            </div>
          </div>

          <div style={styles.note}>
            <span style={styles.noteDot} />
            <span>Keep this card safe. It is for the named student only — never share your PIN.</span>
          </div>
        </div>

        <div style={styles.photoPanel}>
          <div style={styles.photo} role="img" aria-label="EDURA pupils" />
          <div style={styles.photoOverlay} />
          <div style={styles.photoOnly} />
          <div style={styles.photoContent}>
            <div style={styles.photoBrand}>EDURA</div>
            <div style={styles.photoBrandLine} />
            <div style={styles.photoBrandSub}>A smarter education era</div>

            <div style={styles.accessBox}>
              <div style={styles.accessTitle}>How to access</div>
              <div style={styles.accessSteps}>
                <div style={styles.accessStep}>
                  <span style={styles.accessNum}>1</span>
                  <span style={styles.accessText}>
                    Visit <span style={styles.accessUrl}>student.edura.online</span>
                  </span>
                </div>
                <div style={styles.accessStep}>
                  <span style={styles.accessNum}>2</span>
                  <span style={styles.accessText}>Select <strong>Result</strong></span>
                </div>
                <div style={styles.accessStep}>
                  <span style={styles.accessNum}>3</span>
                  <span style={styles.accessText}>Enter your <strong>PIN</strong></span>
                </div>
              </div>
            </div>

            <div style={styles.accessBadge}>Result Portal</div>
          </div>
        </div>
      </div>

      <div style={styles.footer}>
        <div style={styles.footerRow}>
          <span style={styles.footerAddress} title={address}>{address}</span>
          <span style={styles.footerBrand}>
            <span style={styles.footerDot} />
            Powered by EDURA
          </span>
        </div>
        <div style={styles.footerRow}>
          <span style={styles.footerSoft}>Tel: {phone}</span>
          <span style={styles.footerSoft}>{email}</span>
        </div>
      </div>
    </div>
  );
}

const ScratchCards = () => {
  const [user, setUser] = useState(null);
  const [roles, setRoles] = useState({ devEmails: [], disabledEmails: [] });
  const [ready, setReady] = useState(false);
  const [students, setStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [schoolSettings, setSchoolSettings] = useState({ session: "", contact: {} });
  const [searchTerm, setSearchTerm] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [pinFilter, setPinFilter] = useState("all");
  const [selected, setSelected] = useState({});
  const [gridPage, setGridPage] = useState(0);
  const [preview, setPreview] = useState(null);
  const [busyPdf, setBusyPdf] = useState(false);
  const exportRefs = useRef({});

  const email = user?.user_metadata?.email || user?.email;
  const allowed = isDev(email, roles.devEmails, roles.disabledEmails);

  useEffect(() => {
    const init = async () => {
      try {
        const { data: { user: currentUser } } = await supabase.auth.getUser();
        setUser(currentUser);
        setRoles(await fetchAuthRoles(supabase));
      } catch (error) {
        console.error(error);
      } finally {
        setReady(true);
      }
    };
    init();
  }, []);

  const loadSettings = useCallback(async () => {
    const { data, error } = await supabase
      .from("edura_settings")
      .select("session, contactContent")
      .limit(1);
    if (error) throw error;
    const row = (data && data[0]) || {};
    setSchoolSettings({
      session: row.session || "",
      contact: row.contactContent && typeof row.contactContent === "object" ? row.contactContent : {},
    });
  }, []);

  const loadStudents = useCallback(async () => {
    setLoadingStudents(true);
    try {
      const allRows = [];
      let from = 0;
      while (true) {
        const { data, error } = await supabase
          .from("edura_student")
          .select("id, name, class, token, admission_number")
          .order("id")
          .range(from, from + PAGE_SIZE - 1);
        if (error) throw error;
        const rows = data || [];
        allRows.push(...rows);
        if (rows.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
      }
      setStudents(allRows);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load students: " + error.message);
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    Promise.all([loadSettings(), loadStudents()]).catch((error) => {
      console.error(error);
      toast.error("Failed to load scratch card data: " + error.message);
    });
  }, [allowed, loadSettings, loadStudents]);

  const classOptions = useMemo(
    () =>
      [...new Set(students.map((student) => student.class).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
      ),
    [students]
  );

  const filteredStudents = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return students.filter((student) => {
      const pin = pinOf(student);
      if (classFilter !== "all" && student.class !== classFilter) return false;
      if (pinFilter === "with" && !pin) return false;
      if (pinFilter === "missing" && pin) return false;
      if (!query) return true;
      return [student.name, student.class, student.admission_number, pin]
        .some((value) => String(value || "").toLowerCase().includes(query));
    });
  }, [students, searchTerm, classFilter, pinFilter]);

  const hasActiveFilters = Boolean(searchTerm.trim() || classFilter !== "all" || pinFilter !== "all");
  const selectedList = filteredStudents.filter((student) => selected[student.id]);
  const allChecked = filteredStudents.length > 0 && filteredStudents.every((student) => selected[student.id]);
  const missingPinCount = students.filter((student) => !pinOf(student)).length;
  const pageCount = Math.max(1, Math.ceil(filteredStudents.length / GRID_SIZE));
  const activePage = Math.min(gridPage, pageCount - 1);
  const pagedList = filteredStudents.slice(activePage * GRID_SIZE, activePage * GRID_SIZE + GRID_SIZE);

  const resetFilters = () => {
    setSearchTerm("");
    setClassFilter("all");
    setPinFilter("all");
    setGridPage(0);
    setSelected({});
  };

  const toggle = (id) => setSelected((previous) => ({ ...previous, [id]: !previous[id] }));

  const toggleAll = () => {
    setSelected((previous) => {
      const next = { ...previous };
      if (allChecked) filteredStudents.forEach((student) => delete next[student.id]);
      else filteredStudents.forEach((student) => { next[student.id] = true; });
      return next;
    });
  };

  const goGridPage = (page) => {
    setGridPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const downloadPdf = async (list, label) => {
    if (list.length === 0) {
      toast.warn("No scratch cards selected");
      return;
    }
    const missing = list.filter((student) => !pinOf(student));
    if (missing.length > 0) {
      toast.error(`${missing.length} student(s) have no token. Assign a PIN before exporting scratch cards.`);
      return;
    }

    setBusyPdf(true);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas"),
        import("jspdf"),
      ]);
      const doc = new jsPDF({ unit: "mm", format: [CARD_W_MM, CARD_H_MM], orientation: "landscape" });
      let exported = 0;
      for (let index = 0; index < list.length; index++) {
        const student = list[index];
        const node = exportRefs.current[String(student.id)];
        if (!node) continue;
        const canvas = await html2canvas(node, { scale: 4, useCORS: true, backgroundColor: "#ffffff" });
        if (exported > 0) doc.addPage([CARD_W_MM, CARD_H_MM], "landscape");
        doc.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, CARD_W_MM, CARD_H_MM);
        exported++;
      }
      if (exported === 0) throw new Error("No printable scratch cards were found.");
      const filename = list.length === 1 ? `ScratchCard-${fileSafe(list[0].name)}.pdf` : `scratch-cards-${fileSafe(label)}.pdf`;
      doc.save(filename);
      toast.success(`${exported} scratch card${exported === 1 ? "" : "s"} downloaded`);
    } catch (error) {
      console.error(error);
      toast.error("PDF generation failed: " + error.message);
    } finally {
      setBusyPdf(false);
    }
  };

  if (!ready) return <div className="p-5 text-center"><Spinner animation="border" /></div>;
  if (!allowed) {
    return (
      <div className="p-5 text-center">
        <h4>Access denied</h4>
        <p className="text-muted mb-0">This page is reserved for the super administrator (developer) account.</p>
      </div>
    );
  }

  return (
    <div className="ap-page scratch-page">
      <ToastContainer />

      <div className="ap-head">
        <div className="scratch-head-copy">
          <h1 className="ap-title">
            <span className="ap-title-ic"><RiTicket2Line /></span>
            Student Scratch Cards
          </h1>
          <p className="ap-sub">
            Generate, preview and print result access cards for every student.
          </p>
          <div className="ap-pills scratch-pills">
            <span className="ap-pill">
              <RiTeamLine /> {students.length} student{students.length === 1 ? "" : "s"} loaded
            </span>
            <span className={`ap-pill ${missingPinCount > 0 ? "amber" : "blue"}`}>
              <RiShieldCheckLine />
              {missingPinCount > 0
                ? `${missingPinCount} missing PIN${missingPinCount === 1 ? "" : "s"}`
                : "All PINs assigned"}
            </span>
            <span className="ap-pill blue">
              <RiCheckboxCircleLine /> {filteredStudents.length} shown
            </span>
          </div>
        </div>

        <div className="ap-actions scratch-actions">
          <Button variant="outline-secondary" size="sm" onClick={() => Promise.all([loadSettings(), loadStudents()])} disabled={loadingStudents}>
            {loadingStudents ? <Spinner size="sm" animation="border" /> : <RiRefreshLine />} Refresh
          </Button>
          <Button variant="outline-primary" size="sm" onClick={toggleAll} disabled={filteredStudents.length === 0}>
            {allChecked ? "Deselect Filtered" : "Select Filtered"}
          </Button>
          <Button
            variant="success"
            size="sm"
            disabled={busyPdf || selectedList.length === 0}
            onClick={() => downloadPdf(selectedList, "selected")}
          >
            {busyPdf ? <Spinner size="sm" animation="border" /> : <RiDownloadLine />} Download Selected ({selectedList.length})
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={busyPdf || filteredStudents.length === 0}
            onClick={() => downloadPdf(filteredStudents, hasActiveFilters ? "filtered" : "all")}
          >
            {busyPdf ? <Spinner size="sm" animation="border" /> : <RiDownloadLine />}
            {hasActiveFilters ? "Download Filtered" : "Download All"} ({filteredStudents.length})
          </Button>
        </div>
      </div>

      <div className="ap-card scratch-filters">
        <div className="ap-card-body">
          <div className="scratch-filter-grid">
            <label className="ap-field scratch-search-field">
              <span className="ap-label">Search</span>
              <div className="scratch-search">
                <RiSearchLine className="scratch-search-ic" />
                <Form.Control
                  size="sm"
                  className="ap-input scratch-search-input"
                  placeholder="Name, class, admission number or PIN..."
                  value={searchTerm}
                  onChange={(event) => {
                    setSearchTerm(event.target.value);
                    setGridPage(0);
                    setSelected({});
                  }}
                />
              </div>
            </label>

            <label className="ap-field">
              <span className="ap-label">Class</span>
              <Form.Select
                size="sm"
                className="ap-input"
                value={classFilter}
                onChange={(event) => {
                  setClassFilter(event.target.value);
                  setGridPage(0);
                  setSelected({});
                }}
              >
                <option value="all">All classes</option>
                {classOptions.map((className) => <option key={className} value={className}>{className}</option>)}
              </Form.Select>
            </label>

            <label className="ap-field">
              <span className="ap-label">PIN status</span>
              <Form.Select
                size="sm"
                className="ap-input"
                value={pinFilter}
                onChange={(event) => {
                  setPinFilter(event.target.value);
                  setGridPage(0);
                  setSelected({});
                }}
              >
                <option value="all">All students</option>
                <option value="with">With PIN</option>
                <option value="missing">Missing PIN</option>
              </Form.Select>
            </label>

            <div className="ap-field scratch-clear">
              <span className="ap-label">&nbsp;</span>
              <button type="button" className="ap-btn ghost scratch-clear-btn" onClick={resetFilters} disabled={!hasActiveFilters}>
                Clear filters
              </button>
            </div>
          </div>

          <div className="scratch-filter-foot">
            <span>Showing {filteredStudents.length} matching student{filteredStudents.length === 1 ? "" : "s"}</span>
            <span className="scratch-print-note">
              <RiShieldCheckLine /> Single-sided card · PINs print in uppercase
            </span>
          </div>
        </div>
      </div>

      {loadingStudents && students.length === 0 ? (
        <div className="scratch-loading">
          <Spinner animation="border" />
          <span>Loading students…</span>
        </div>
      ) : (
        <>
          <Row xs={1} sm={2} lg={3} className="g-3 scratch-grid">
            {pagedList.map((student) => (
              <Col key={student.id}>
                <div className={`scratch-tile${selected[student.id] ? " is-selected" : ""}`}>
                  <div className="scratch-preview" onClick={() => setPreview(student)}>
                    <div className="scratch-preview-frame">
                      <div className="scratch-preview-scale">
                        <ScratchCard student={student} schoolSettings={schoolSettings} />
                      </div>
                    </div>
                    <Form.Check
                      type="checkbox"
                      className={"idcard-select-check" + (selected[student.id] ? " checked" : "")}
                      checked={!!selected[student.id]}
                      onClick={(event) => event.stopPropagation()}
                      onChange={() => toggle(student.id)}
                      label="Select"
                    />
                  </div>

                  <div className="scratch-tile-foot">
                    <div className="scratch-student-meta">
                      <span className="scratch-student-class">{student.class || "No class"}</span>
                      <span className="scratch-student-name">{student.name}</span>
                      {student.admission_number && (
                        <span className="scratch-student-adm">{student.admission_number}</span>
                      )}
                    </div>
                    {pinOf(student) ? (
                      <span className="scratch-pin-status ready"><RiCheckboxCircleLine /> PIN ready</span>
                    ) : (
                      <span className="scratch-pin-status missing"><RiErrorWarningLine /> PIN missing</span>
                    )}
                  </div>
                </div>
              </Col>
            ))}
          </Row>

          {filteredStudents.length === 0 && (
            <div className="scratch-empty">
              <RiSearchLine />
              <strong>No students match these filters</strong>
              <span>Try a different search, class or PIN status.</span>
            </div>
          )}

          {pageCount > 1 && (
            <div className="scratch-pagination">
              <Button size="sm" variant="outline-secondary" disabled={activePage === 0} onClick={() => goGridPage(activePage - 1)}>
                Previous
              </Button>
              <span>Page {activePage + 1} of {pageCount}</span>
              <Button size="sm" variant="outline-secondary" disabled={activePage >= pageCount - 1} onClick={() => goGridPage(activePage + 1)}>
                Next
              </Button>
            </div>
          )}
        </>
      )}

      <Modal show={!!preview} onHide={() => setPreview(null)} size="lg" centered>
        {preview && (
          <>
            <Modal.Header closeButton>
              <Modal.Title style={{ fontSize: 18 }}>Scratch Card Preview — {preview.name}</Modal.Title>
            </Modal.Header>
            <Modal.Body className="d-flex justify-content-center" style={{ background: "var(--container-bg, #f2f4f7)", overflowX: "auto" }}>
              <ScratchCard student={preview} schoolSettings={schoolSettings} />
            </Modal.Body>
            <Modal.Footer className="justify-content-between">
              <span className="text-muted small">Front only · actual print size</span>
              <Button
                variant="success"
                size="sm"
                disabled={busyPdf || !pinOf(preview)}
                onClick={() => downloadPdf([preview], preview.name)}
              >
                {busyPdf ? <Spinner size="sm" animation="border" /> : <RiDownloadLine />} Download PDF
              </Button>
            </Modal.Footer>
          </>
        )}
      </Modal>

      <div style={{ position: "fixed", left: -9999, top: 0 }} aria-hidden="true">
        {students.map((student) => (
          <ScratchCard
            key={student.id}
            student={student}
            schoolSettings={schoolSettings}
            innerRef={(element) => { exportRefs.current[String(student.id)] = element; }}
          />
        ))}
      </div>
    </div>
  );

};


export default ScratchCards;
