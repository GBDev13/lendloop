import type { Metadata } from "next";
import { RequestsView } from "./view";

export const metadata: Metadata = { title: "My requests" };
export const instant = false;

export default function RequestsPage() {
  return <RequestsView />;
}
