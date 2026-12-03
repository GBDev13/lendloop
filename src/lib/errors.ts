import { ConvexError } from "convex/values";
import { toast } from "sonner";

// Expected failures arrive as ConvexError with a message written for the user.
// Anything else is a bug or a network problem and gets a generic message.
export function errorMessage(error: unknown): string {
  if (error instanceof ConvexError) {
    const data = error.data as { message?: unknown };
    if (typeof data?.message === "string") return data.message;
  }
  return "Something went wrong. Please try again.";
}

export function toastError(error: unknown): void {
  toast.error(errorMessage(error));
}
