"use client";

import { useConvexMutation } from "@convex-dev/react-query";
import { useForm } from "@tanstack/react-form";
import { addDays, format } from "date-fns";
import { ArrowRight } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { LIMITS, type Category } from "@convex/lib/constants";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { CATEGORY_ICONS, categoryHue } from "@/lib/categories";
import { toastError } from "@/lib/errors";
import { countDays, parseIsoDate, pluralize, toIsoDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type RequestableTool = {
  _id: Id<"tools">;
  name: string;
  category: Category;
  ownerName: string;
  bookedRanges: { startDate: string; endDate: string }[];
};

function DateSlot({
  label,
  date,
  active,
}: {
  label: string;
  date: Date | undefined;
  active: boolean;
}) {
  return (
    <div
      className={cn(
        "relative px-3.5 py-2.5 transition-colors",
        active && "bg-accent/60",
      )}
    >
      <p className="font-mono text-[0.62rem] tracking-widest text-muted-foreground uppercase">
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 font-heading text-base leading-tight font-semibold",
          !date && "font-normal text-muted-foreground",
        )}
      >
        {date ? format(date, "EEE, MMM d") : "Pick a day"}
      </p>
      {active ? (
        <span className="absolute inset-x-3.5 bottom-0 h-0.5 rounded-full bg-primary" />
      ) : null}
    </div>
  );
}

function RequestForm({
  tool,
  onDone,
}: {
  tool: RequestableTool;
  onDone: () => void;
}) {
  const requestLoan = useConvexMutation(api.loans.request);
  const today = new Date();
  const booked = tool.bookedRanges.map((range) => ({
    from: parseIsoDate(range.startDate),
    to: parseIsoDate(range.endDate),
  }));

  const form = useForm({
    defaultValues: { range: undefined as DateRange | undefined },
    onSubmit: async ({ value }) => {
      const from = value.range?.from;
      if (!from) return;
      try {
        await requestLoan({
          toolId: tool._id,
          startDate: toIsoDate(from),
          endDate: toIsoDate(value.range?.to ?? from),
        });
        toast.success("Request sent", {
          description: `${tool.ownerName} has been notified.`,
        });
        onDone();
      } catch (error) {
        toastError(error);
      }
    },
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field
        name="range"
        validators={{
          onSubmit: ({ value }) =>
            value?.from ? undefined : "Pick the days you need it.",
        }}
      >
        {(field) => {
          const range = field.state.value;
          const from = range?.from;
          const to = from ? (range?.to ?? from) : undefined;
          const days =
            from && to ? countDays(toIsoDate(from), toIsoDate(to)) : 0;
          const error = field.state.meta.errors[0];

          return (
            <>
              <div className="px-5 pt-5">
                <div className="grid grid-cols-[1fr_auto_1fr] items-stretch overflow-hidden rounded-xl border">
                  <DateSlot label="Pick up" date={from} active={!from} />
                  <span className="grid place-items-center border-x bg-muted/50 px-2 text-muted-foreground">
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </span>
                  <DateSlot
                    label="Bring back"
                    date={to}
                    active={Boolean(from) && days <= 1}
                  />
                </div>

                <Calendar
                  mode="range"
                  selected={range}
                  onSelect={(next) => field.handleChange(next)}
                  disabled={[
                    { before: today },
                    { after: addDays(today, LIMITS.maxAdvanceDays) },
                    ...booked,
                  ]}
                  modifiers={{ booked }}
                  modifiersClassNames={{
                    booked:
                      "[&_button]:line-through [&_button]:decoration-destructive",
                  }}
                  // A range cannot jump over days that are already booked.
                  excludeDisabled
                  max={LIMITS.maxLoanDays}
                  startMonth={today}
                  endMonth={addDays(today, LIMITS.maxAdvanceDays)}
                  className="mt-4 w-full bg-transparent p-0 [--cell-size:--spacing(10)] [&_td]:aspect-auto [&_td]:h-(--cell-size) [&_td>button]:aspect-auto [&_td>button]:h-full"
                  classNames={{ root: "w-full" }}
                  aria-label={`Days to borrow the ${tool.name}`}
                />

                <p className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-sm text-muted-foreground/60 line-through decoration-destructive">
                      12
                    </span>
                    Already booked
                  </span>
                  <span>Up to {LIMITS.maxLoanDays} days</span>
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between gap-4 border-t bg-muted/50 px-5 py-3.5">
                <p
                  className="min-w-0 text-sm"
                  role={error ? "alert" : "status"}
                  aria-live="polite"
                >
                  {days > 0 ? (
                    <>
                      <span className="font-heading text-base font-semibold">
                        {pluralize(days, "day")}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {tool.ownerName} approves or declines
                      </span>
                    </>
                  ) : error ? (
                    <span className="text-destructive">{String(error)}</span>
                  ) : (
                    <span className="text-muted-foreground">
                      Pick the first and the last day.
                    </span>
                  )}
                </p>
                <form.Subscribe selector={(state) => state.isSubmitting}>
                  {(isSubmitting) => (
                    <Button type="submit" disabled={isSubmitting}>
                      {isSubmitting ? (
                        <Spinner data-icon="inline-start" />
                      ) : null}
                      Send request
                    </Button>
                  )}
                </form.Subscribe>
              </div>
            </>
          );
        }}
      </form.Field>
    </form>
  );
}

export function RequestDialog({
  tool,
  open,
  onOpenChange,
}: {
  tool: RequestableTool;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const Icon = CATEGORY_ICONS[tool.category];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-x-hidden overflow-y-auto p-0 sm:max-w-md">
        <div
          style={categoryHue(tool.category)}
          className="hue flex items-center gap-3.5 bg-(--hue-tint) px-5 py-4 pr-12 text-(--hue-ink)"
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-card/70">
            <Icon className="size-6" strokeWidth={1.5} aria-hidden="true" />
          </span>
          <DialogHeader className="min-w-0 gap-0 text-left">
            <p className="font-mono text-[0.62rem] tracking-widest uppercase opacity-80">
              Request to borrow
            </p>
            <DialogTitle className="truncate font-heading text-xl leading-tight font-semibold">
              {tool.name}
            </DialogTitle>
            <DialogDescription className="text-sm text-(--hue-ink) opacity-80">
              From {tool.ownerName}
            </DialogDescription>
          </DialogHeader>
        </div>
        <RequestForm tool={tool} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
