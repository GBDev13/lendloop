import type { Metadata } from "next";
import { AdminView } from "./view";

export const metadata: Metadata = { title: "Admin" };
export const instant = false;

export default function AdminPage() {
  return <AdminView />;
}
