"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignInButton, UserButton } from "@clerk/nextjs";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useConvexAuth } from "convex/react";
import {
  Inbox,
  LayoutGrid,
  LogIn,
  Package,
  Send,
  Shield,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { api } from "@convex/_generated/api";
import { Logo } from "@/components/logo";
import { EmptyState, ErrorState } from "@/components/states";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useToday } from "@/hooks/use-today";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon };

const NAV: NavItem[] = [
  { href: "/tools", label: "Tools", icon: LayoutGrid },
  { href: "/listings", label: "My listings", icon: Package },
  { href: "/requests", label: "My requests", icon: Send },
  { href: "/incoming", label: "Incoming", icon: Inbox },
];
const ADMIN_NAV: NavItem = { href: "/admin", label: "Admin", icon: Shield };

function useNav() {
  const pathname = usePathname();
  const user = useCurrentUser();
  const today = useToday();
  const { data: incoming } = useQuery(
    convexQuery(api.loans.listIncoming, { today }),
  );

  const items = user?.role === "admin" ? [...NAV, ADMIN_NAV] : NAV;
  const waiting =
    incoming?.filter((loan) => loan.status === "pending").length ?? 0;

  return items.map((item) => ({
    ...item,
    active: pathname.startsWith(item.href),
    count: item.href === "/incoming" ? waiting : 0,
  }));
}

function CountDot({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="grid h-4 min-w-4 place-items-center rounded-full bg-marigold px-1 text-[0.65rem] leading-none font-semibold text-marigold-foreground">
      {count}
      <span className="sr-only"> waiting for your answer</span>
    </span>
  );
}

function DesktopNav() {
  const items = useNav();
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={cn(
            "relative flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
            item.active
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {item.active ? (
            <motion.span
              layoutId="nav-active"
              className="absolute inset-0 rounded-md bg-secondary"
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
            />
          ) : null}
          <span className="relative">{item.label}</span>
          <span className="relative">
            <CountDot count={item.count} />
          </span>
        </Link>
      ))}
    </nav>
  );
}

function MobileNav() {
  const items = useNav();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto flex max-w-md">
        {items.map((item) => (
          <li key={item.href} className="flex-1">
            <Link
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center gap-1 px-1 py-2.5 text-[0.68rem] font-medium outline-none focus-visible:bg-secondary",
                item.active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <span className="relative">
                <item.icon className="size-5" aria-hidden="true" />
                <span className="absolute -top-1.5 -right-2.5">
                  <CountDot count={item.count} />
                </span>
              </span>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Logo href="/tools" />
        {children}
      </div>
    </header>
  );
}

function ShellSkeleton() {
  return (
    <>
      <Header>
        <div className="ml-auto flex items-center gap-3">
          <Skeleton className="hidden h-7 w-72 md:block" />
          <Skeleton className="size-7 rounded-full" />
        </div>
      </Header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <span className="sr-only" role="status">
          Loading your account
        </span>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="mt-3 h-4 w-72 max-w-full" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      </main>
    </>
  );
}

// Signed-in pages render only after Convex has accepted the session token and
// the user's row exists, so no query runs before the server knows the caller.
export function AppShell({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const {
    mutate: ensureUser,
    reset,
    isSuccess,
    error,
  } = useMutation({
    mutationFn: useConvexMutation(api.users.ensureCurrent),
  });

  useEffect(() => {
    if (isAuthenticated) ensureUser({});
    else reset();
  }, [isAuthenticated, ensureUser, reset]);

  if (error) {
    return (
      <>
        <Header />
        <main className="mx-auto w-full max-w-xl flex-1 px-4 py-16">
          <ErrorState error={error} onRetry={() => ensureUser({})} />
        </main>
      </>
    );
  }

  if (isLoading || (isAuthenticated && !isSuccess)) {
    return <ShellSkeleton />;
  }

  if (!isAuthenticated) {
    return (
      <>
        <Header />
        <main className="mx-auto w-full max-w-xl flex-1 px-4 py-16">
          <EmptyState
            icon={LogIn}
            title="You are signed out"
            description="Sign in to see tools, your listings and your requests."
            action={
              <SignInButton mode="modal">
                <Button>Sign in</Button>
              </SignInButton>
            }
          />
        </main>
      </>
    );
  }

  return (
    <>
      <Header>
        <DesktopNav />
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <UserButton />
        </div>
      </Header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-28 sm:px-6 md:pb-16">
        {children}
      </main>
      <MobileNav />
    </>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        <p className="mt-1.5 text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}
