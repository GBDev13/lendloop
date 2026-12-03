import { convexQuery } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";
import { api } from "@convex/_generated/api";

// Role and name of the signed-in user. Only used to decide what the UI shows:
// the server checks the role again on every call.
export function useCurrentUser() {
  const { data } = useQuery(convexQuery(api.users.me, {}));
  return data ?? null;
}
