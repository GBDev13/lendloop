"use client";

import Link from "next/link";
import { SignInButton } from "@clerk/nextjs";
import { AuthLoading, Authenticated, Unauthenticated } from "convex/react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

// The same slot shows "sign in" to visitors and "open the app" to members.
export function LandingAction({ size }: { size: "default" | "lg" }) {
  const signInLabel = size === "lg" ? "Sign in to lend or borrow" : "Sign in";
  return (
    <>
      <AuthLoading>
        <Skeleton className={size === "lg" ? "h-11 w-56" : "h-8 w-20"} />
      </AuthLoading>
      <Unauthenticated>
        <SignInButton mode="modal" forceRedirectUrl="/tools">
          <Button
            size={size}
            className={size === "lg" ? "h-11 px-5 text-base" : ""}
          >
            {signInLabel}
            {size === "lg" ? <ArrowRight data-icon="inline-end" /> : null}
          </Button>
        </SignInButton>
      </Unauthenticated>
      <Authenticated>
        <Button
          asChild
          size={size}
          className={size === "lg" ? "h-11 px-5 text-base" : ""}
        >
          <Link href="/tools">
            {size === "lg" ? "Browse tools" : "Open app"}
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </Authenticated>
    </>
  );
}
