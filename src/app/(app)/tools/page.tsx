import type { Metadata } from "next";
import { ToolsView } from "./view";

export const metadata: Metadata = { title: "Tools" };
export const instant = false;

export default function ToolsPage() {
  return <ToolsView />;
}
