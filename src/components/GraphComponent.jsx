import React, { useEffect, useState } from "react";
import { Bar, Pie, Line, Doughnut } from "react-chartjs-2";
import { supabase } from "../supabaseClient";
import { CLASS_OPTIONS } from "../utils/classOptions";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Title,
} from "chart.js";
import {
  RiBarChart2Line,
  RiLineChartLine,
  RiPieChartLine,
  RiWallet3Line,
} from "react-icons/ri";
import "../styles/AdminDashboardGraphs.css";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Title
);

// Legacy label kept ahead of the canonical Creche → Year 12 list
const gradeLabels = ["Daycare", ...CLASS_OPTIONS];
const months = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];
const methodLabels = [
  "Paid via Cash",
  "Paid via POS",
  "Paid via Bank Transfer",
  "Paid via Bank Deposit",
];

// Stored class values vary in case/spacing ("YEAR 7", "nursery1"), so match
// on a stripped-lowercase key instead of raw string equality.
const classKey = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");

const compactNumber = (value) => {
  const number = Number(value) || 0;
  if (number >= 1000000) return `₦${(number / 1000000).toFixed(1)}m`;
  if (number >= 1000) return `₦${(number / 1000).toFixed(0)}k`;
  return `₦${number.toLocaleString()}`;
};

const AdminDashboardGraphs = () => {
  const [students, setStudents] = useState([]);
  const [payments, setPayments] = useState([]);
  const [dark, setDark] = useState(false);

  // Keep chart text/grid colors in sync with the app theme toggle.
  useEffect(() => {
    const readTheme = () => {
      const attr = document.documentElement.getAttribute("data-theme");
      const systemDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      setDark(attr ? attr === "dark" : !!systemDark);
    };
    readTheme();
    const observer = new MutationObserver(readTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    media?.addEventListener?.("change", readTheme);
    return () => {
      observer.disconnect();
      media?.removeEventListener?.("change", readTheme);
    };
  }, []);

  useEffect(() => {
    // Fetch all students
    supabase
      .from("edura_student")
      .select("*")
      .then(({ data, error }) => {
        if (!error && data) setStudents(data);
      });

    // Fetch all payments
    supabase
      .from("edura_paymentsinfo")
      .select("*")
      .then(({ data, error }) => {
        if (!error && data) setPayments(data);
      });
  }, []);

  // --- Data Processing for Graphs ---

  // 1. Students by Grade (Bar)
  const studentsByGrade = gradeLabels.map(
    (label) => students.filter((s) => classKey(s.class) === classKey(label)).length
  );

  // 2. Payment Status (Pie)
  const paidCount = payments.filter((p) => Number(p.amountpaid) > 0).length;
  const unpaidCount = Math.max(0, students.length - paidCount);

  // 3. Monthly Revenue (Line)
  const revenueByMonth = months.map((month, idx) => {
    const monthPayments = payments.filter((p) => {
      const d = new Date(p.date);
      return d.getMonth() === idx;
    });
    return monthPayments.reduce((sum, p) => sum + Number(p.amountpaid || 0), 0);
  });
  const totalRevenue = revenueByMonth.reduce((sum, value) => sum + value, 0);

  // 4. Payment Methods (Doughnut)
  const methodCounts = methodLabels.map(
    (label) => payments.filter((p) => p.paymentdescription === label).length
  );

  const palette = dark
    ? {
        text: "#e6edf7",
        muted: "#9aa8bf",
        grid: "rgba(255, 255, 255, 0.08)",
        bars: ["#4a8df0", "#8ec1ff"],
        paid: "#4a8df0",
        unpaid: "#ffd166",
        line: "#8ec1ff",
        lineFill: "rgba(110, 168, 255, 0.16)",
        pointBorder: "#0b1220",
        methods: ["#012465", "#1e5aa8", "#4a8df0", "#fea919"],
        border: "#121a2a",
        tooltipBg: "#0f1726",
        tooltipBorder: "rgba(254, 169, 25, 0.6)",
      }
    : {
        text: "#0f172a",
        muted: "#64748b",
        grid: "rgba(15, 23, 42, 0.08)",
        bars: ["#012465", "#004bb5"],
        paid: "#004bb5",
        unpaid: "#fea919",
        line: "#004bb5",
        lineFill: "rgba(0, 75, 181, 0.12)",
        pointBorder: "#ffffff",
        methods: ["#012465", "#004bb5", "#4a8df0", "#fea919"],
        border: "#ffffff",
        tooltipBg: "#012465",
        tooltipBorder: "rgba(254, 169, 25, 0.6)",
      };

  const barData = {
    labels: gradeLabels,
    datasets: [
      {
        label: "Students",
        data: studentsByGrade,
        backgroundColor: studentsByGrade.map((_, index) => palette.bars[index % palette.bars.length]),
        borderRadius: 7,
        borderSkipped: false,
        maxBarThickness: 24,
      },
    ],
  };

  const pieData = {
    labels: ["Paid", "Unpaid"],
    datasets: [
      {
        label: "Payment Status",
        data: [paidCount, unpaidCount],
        backgroundColor: [palette.paid, palette.unpaid],
        borderWidth: 3,
        borderColor: palette.border,
        hoverOffset: 6,
      },
    ],
  };

  const lineData = {
    labels: months,
    datasets: [
      {
        label: "Revenue (₦)",
        data: revenueByMonth,
        fill: true,
        borderColor: palette.line,
        backgroundColor: palette.lineFill,
        tension: 0.38,
        borderWidth: 3,
        pointBackgroundColor: palette.pointBorder,
        pointBorderColor: palette.line,
        pointBorderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 6,
      },
    ],
  };

  const doughnutData = {
    labels: methodLabels,
    datasets: [
      {
        label: "Payment Methods",
        data: methodCounts,
        backgroundColor: palette.methods,
        borderWidth: 3,
        borderColor: palette.border,
        hoverOffset: 6,
      },
    ],
  };

  const baseOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 450 },
    plugins: {
      legend: {
        display: true,
        position: "bottom",
        labels: {
          color: palette.text,
          usePointStyle: true,
          pointStyle: "circle",
          boxWidth: 8,
          boxHeight: 8,
          padding: 16,
          font: { size: 12, weight: "600" },
        },
      },
      tooltip: {
        backgroundColor: palette.tooltipBg,
        titleColor: "#ffffff",
        bodyColor: "#e6edf7",
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        padding: 10,
        displayColors: true,
      },
    },
  };

  const axisOptions = {
    x: {
      grid: { display: false, drawBorder: false },
      border: { display: false },
      ticks: { color: palette.muted, font: { size: 11 } },
    },
    y: {
      beginAtZero: true,
      border: { display: false },
      grid: { color: palette.grid, drawBorder: false },
      ticks: { color: palette.muted, precision: 0, font: { size: 11 } },
    },
  };

  const barOptions = { ...baseOptions, scales: axisOptions };
  const lineOptions = {
    ...baseOptions,
    scales: {
      ...axisOptions,
      y: {
        ...axisOptions.y,
        ticks: {
          ...axisOptions.y.ticks,
          callback: (value) => (Number(value) >= 1000 ? `${Number(value) / 1000}k` : value),
        },
      },
    },
  };
  const pieOptions = {
    ...baseOptions,
    plugins: { ...baseOptions.plugins, legend: { ...baseOptions.plugins.legend, position: "bottom" } },
  };

  return (
    <section className="dash-analytics">
      <div className="dash-section-head">
        <div>
          <span className="dash-section-kicker">Insights</span>
          <h3>School Analytics</h3>
          <p>Enrolment, fees and payment health at a glance.</p>
        </div>
        <span className="dash-live-pill">
          <span className="dash-live-dot" />
          Live overview
        </span>
      </div>

      <div className="dashboard-graphs-container">
        <article className="dash-chart-card">
          <div className="dash-chart-head">
            <div className="dash-chart-heading">
              <span className="dash-chart-icon tone-navy"><RiBarChart2Line /></span>
              <div>
                <h5>Students by Grade</h5>
                <span>Enrolment across classes</span>
              </div>
            </div>
            <span className="dash-chart-value">{students.length}</span>
          </div>
          <div className="dash-chart-canvas">
            <Bar data={barData} options={barOptions} />
          </div>
        </article>

        <article className="dash-chart-card">
          <div className="dash-chart-head">
            <div className="dash-chart-heading">
              <span className="dash-chart-icon tone-blue"><RiPieChartLine /></span>
              <div>
                <h5>Payment Status</h5>
                <span>Paid vs outstanding students</span>
              </div>
            </div>
            <span className="dash-chart-value">{paidCount} paid</span>
          </div>
          <div className="dash-chart-canvas">
            <Pie data={pieData} options={pieOptions} />
          </div>
        </article>

        <article className="dash-chart-card">
          <div className="dash-chart-head">
            <div className="dash-chart-heading">
              <span className="dash-chart-icon tone-gold"><RiLineChartLine /></span>
              <div>
                <h5>Monthly Revenue Trend</h5>
                <span>Income recorded this year</span>
              </div>
            </div>
            <span className="dash-chart-value">{compactNumber(totalRevenue)}</span>
          </div>
          <div className="dash-chart-canvas">
            <Line data={lineData} options={lineOptions} />
          </div>
        </article>

        <article className="dash-chart-card">
          <div className="dash-chart-head">
            <div className="dash-chart-heading">
              <span className="dash-chart-icon tone-teal"><RiWallet3Line /></span>
              <div>
                <h5>Payment Methods</h5>
                <span>How families pay</span>
              </div>
            </div>
            <span className="dash-chart-value">{payments.length} payments</span>
          </div>
          <div className="dash-chart-canvas">
            <Doughnut data={doughnutData} options={pieOptions} />
          </div>
        </article>
      </div>
    </section>
  );
};

export default AdminDashboardGraphs;
