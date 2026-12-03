import { Suspense } from "react";
import { LandingAction } from "@/components/landing-actions";
import { LoanSlip } from "@/components/loan-slip";
import { Logo } from "@/components/logo";
import { FadeUp } from "@/components/motion";
import {
  PublicToolList,
  PublicToolListSkeleton,
} from "@/components/public-tool-list";
import { ThemeToggle } from "@/components/theme-toggle";

export default function LandingPage() {
  return (
    <>
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LandingAction size="default" />
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden">
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pt-14 pb-20 sm:px-6 sm:pt-20 lg:grid-cols-[1.15fr_1fr] lg:pb-28">
            <div>
              <FadeUp>
                <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 font-mono text-[0.68rem] tracking-widest text-muted-foreground uppercase">
                  <span className="size-1.5 rounded-full bg-marigold" />A tool
                  library for your street
                </p>
              </FadeUp>
              <FadeUp delay={0.06}>
                <h1 className="mt-5 text-5xl leading-[0.98] font-semibold text-balance sm:text-7xl">
                  Borrow what you need.{" "}
                  <span className="relative whitespace-nowrap text-primary">
                    Lend
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 200 12"
                      preserveAspectRatio="none"
                      className="absolute bottom-[0.04em] left-0 h-[0.14em] w-full text-marigold"
                    >
                      <path
                        d="M2 8 C 40 2, 80 11, 120 6 S 180 3, 198 7"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </svg>
                  </span>{" "}
                  <span className="text-primary">what you don&apos;t.</span>
                </h1>
              </FadeUp>
              <FadeUp delay={0.12}>
                <p className="mt-6 max-w-lg text-lg text-pretty text-muted-foreground">
                  The drill you need for ten minutes is sitting in a
                  neighbor&apos;s garage. LendLoop is where they list it, you
                  ask for it, and it finds its way back.
                </p>
              </FadeUp>
              <FadeUp delay={0.18} className="mt-8">
                <LandingAction size="lg" />
              </FadeUp>
            </div>

            <div className="relative mx-auto w-full max-w-sm lg:mr-4">
              {/* The logo's two rings, sitting behind the card. */}
              <svg
                aria-hidden="true"
                viewBox="0 0 640 420"
                fill="none"
                className="pointer-events-none absolute top-1/2 left-1/2 w-[150%] max-w-none -translate-x-1/2 -translate-y-1/2"
              >
                <circle
                  cx="230"
                  cy="210"
                  r="170"
                  strokeWidth="34"
                  className="stroke-primary/10"
                />
                <circle
                  cx="410"
                  cy="210"
                  r="170"
                  strokeWidth="34"
                  className="stroke-marigold/35"
                />
              </svg>
              <LoanSlip />
            </div>
          </div>
        </section>

        <section
          aria-labelledby="available-heading"
          className="mx-auto max-w-6xl px-4 pb-24 sm:px-6"
        >
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <h2 id="available-heading" className="text-xl font-semibold">
              Available right now
            </h2>
            <p className="text-sm text-muted-foreground">
              Sign in to see details and request one.
            </p>
          </div>
          {/* The list reads today's date, so it cannot be part of the prerender. */}
          <Suspense fallback={<PublicToolListSkeleton />}>
            <PublicToolList />
          </Suspense>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <span>LendLoop</span>
          <span className="font-mono text-xs tracking-wider uppercase">
            Lend · Borrow · Return
          </span>
        </div>
      </footer>
    </>
  );
}
