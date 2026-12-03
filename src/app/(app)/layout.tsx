import { AppShell } from "@/components/app-shell";

// Every page under this layout is rendered in the browser from live Convex
// queries, after sign-in. There is nothing for the server to prefetch, so
// each page.tsx opts out of the instant-navigation checks with `instant = false`.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
