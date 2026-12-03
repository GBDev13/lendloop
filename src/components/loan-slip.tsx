"use client";

import { motion } from "motion/react";
import { Drill } from "lucide-react";
import { cn } from "@/lib/utils";

const ROWS = [
  { who: "Jonas", out: "Mar 02", due: "Mar 05", stamp: "Returned" },
  { who: "Aiko", out: "Mar 09", due: "Mar 11", stamp: "Returned" },
  { who: "Maria", out: "Mar 14", due: "Mar 16", stamp: "Out" },
] as const;

const STAMP_TILT = ["-rotate-3", "rotate-2", "-rotate-6"];

// Decorative: the paper card a library would keep in the back of a book,
// filled in for a drill. It says "things come back" faster than a paragraph.
export function LoanSlip({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("relative select-none", className)}>
      <div className="absolute inset-0 translate-x-3 translate-y-3 rotate-6 rounded-xl border bg-marigold/25" />
      <motion.div
        initial={{ opacity: 0, y: 24, rotate: -7 }}
        animate={{ opacity: 1, y: 0, rotate: -2 }}
        transition={{
          type: "spring",
          stiffness: 160,
          damping: 18,
          delay: 0.15,
        }}
        className="relative rounded-xl border bg-card p-5 shadow-xl shadow-foreground/10"
      >
        <div className="flex items-center justify-between font-mono text-[0.65rem] tracking-widest text-muted-foreground uppercase">
          <span>Loan card</span>
          <span>No. 0042</span>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-lg bg-accent text-accent-foreground">
            <Drill className="size-6" strokeWidth={1.5} />
          </span>
          <div>
            <p className="font-heading text-xl leading-tight font-semibold">
              Cordless drill
            </p>
            <p className="text-sm text-muted-foreground">Lent by Sam</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-[1fr_auto_auto_5.5rem] gap-x-4 border-t border-dashed pt-3 font-mono text-[0.65rem] tracking-wider text-muted-foreground uppercase">
          <span>Borrower</span>
          <span>Out</span>
          <span>Due</span>
          <span />
        </div>
        <ul>
          {ROWS.map((row, index) => (
            <li
              key={row.who}
              className="grid grid-cols-[1fr_auto_auto_5.5rem] items-center gap-x-4 border-b border-dashed py-2.5 text-sm last:border-b-0"
            >
              <span className="font-medium">{row.who}</span>
              <span className="font-mono text-xs">{row.out}</span>
              <span className="font-mono text-xs">{row.due}</span>
              <motion.span
                initial={{ opacity: 0, scale: 1.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{
                  type: "spring",
                  stiffness: 520,
                  damping: 22,
                  delay: 0.7 + index * 0.35,
                }}
                className="justify-self-end"
              >
                <span
                  className={cn(
                    "stamp",
                    STAMP_TILT[index],
                    row.stamp === "Out" ? "text-warning" : "text-primary",
                  )}
                >
                  {row.stamp}
                </span>
              </motion.span>
            </li>
          ))}
        </ul>
      </motion.div>
    </div>
  );
}
