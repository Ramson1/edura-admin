"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

// Load the client-only page after mount so Supabase session checks never run
// during server rendering (matches Roles & Access and ID Cards).
const AdminAccounts = dynamic(
  () => import("../../src/pages_components/AdminAccounts"),
  {
    ssr: false,
    loading: () => <div>Loading...</div>,
  },
);

export default function AdminAccountsPage() {
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  if (!isClient) {
    return <div>Loading...</div>;
  }

  return <AdminAccounts />;
}
