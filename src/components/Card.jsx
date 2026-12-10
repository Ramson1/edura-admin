import React from "react";
import {
  RiCalendarLine,
  RiCheckboxCircleLine,
  RiFileTextLine,
  RiTimeLine,
} from "react-icons/ri";

const initials = (name = "") =>
  String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || "")
    .join("") || "?";

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
};

const formatAmount = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const numeric = Number(String(value).replace(/[^\d.-]/g, ""));
  if (!Number.isFinite(numeric) || numeric <= 0) return "";
  return `₦${numeric.toLocaleString()}`;
};

// A compact, scannable payment card for the dashboard's Recent Payments rail.
// All fields used by the old card are preserved: description, status, student,
// class, date and the payment reference/description.
export default function CardComponent({ payments }) {
  const status = payments?.status || (payments?.description === "School Fees" ? "Success" : "Paid");
  const paid = /paid|success/i.test(String(status));
  const amount = formatAmount(payments?.amountpaid ?? payments?.amount);
  const name = payments?.name || "Unknown student";
  const studentClass = payments?.class || "No class";
  const date = formatDate(payments?.date);
  const reference =
    payments?.paymentdescription || payments?.user_id || payments?.invoiceno || "Payment record";

  return (
    <article className="payment-tile">
      <div className="payment-tile-head">
        <div className="payment-tile-summary">
          <span className="payment-tile-kicker">{payments?.description || "Payment"}</span>
          <strong className="payment-tile-amount">{amount || "—"}</strong>
        </div>
        <span className={`payment-tile-status ${paid ? "paid" : "pending"}`}>
          {paid ? <RiCheckboxCircleLine /> : <RiTimeLine />}
          {status}
        </span>
      </div>

      <div className="payment-tile-body">
        <div className="payment-student">
          <span className="payment-avatar">{initials(name)}</span>
          <div className="payment-student-copy">
            <strong>{name}</strong>
            <span>{studentClass}</span>
          </div>
        </div>

        <div className="payment-meta">
          <span>
            <RiCalendarLine />
            {date || "Date not recorded"}
          </span>
          <span title={String(reference)}>
            <RiFileTextLine />
            {reference}
          </span>
        </div>
      </div>
    </article>
  );
}
