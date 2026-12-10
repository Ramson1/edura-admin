"use client";

import dynamic from "next/dynamic";

const PaymentRequests = dynamic(
  () => import("../../src/pages_components/PaymentRequests"),
  { ssr: false, loading: () => <div>Loading payment requests…</div> }
);

export default function PaymentRequestsPage() {
  return <PaymentRequests />;
}
