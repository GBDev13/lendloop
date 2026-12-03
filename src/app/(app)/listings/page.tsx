import type { Metadata } from "next";
import { ListingsView } from "./view";

export const metadata: Metadata = { title: "My listings" };
export const instant = false;

export default function ListingsPage() {
  return <ListingsView />;
}
