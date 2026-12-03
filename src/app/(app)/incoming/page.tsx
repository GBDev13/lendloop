import type { Metadata } from "next";
import { IncomingView } from "./view";

export const metadata: Metadata = { title: "Incoming requests" };
export const instant = false;

export default function IncomingPage() {
  return <IncomingView />;
}
