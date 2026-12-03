"use client";

import { useConvexMutation } from "@convex-dev/react-query";
import { useMutation } from "@tanstack/react-query";
import type { FunctionReturnType } from "convex/server";
import { toast } from "sonner";
import { api } from "@convex/_generated/api";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { toastError } from "@/lib/errors";
import { pluralize } from "@/lib/format";

type Member = FunctionReturnType<typeof api.admin.listMembers>[number];

function MemberRow({ member }: { member: Member }) {
  const setTrusted = useMutation({
    mutationFn: useConvexMutation(api.admin.setTrustedLender),
    onError: toastError,
  });
  const toggle = (trusted: boolean) =>
    setTrusted.mutate(
      { userId: member._id, trusted },
      {
        onSuccess: () =>
          toast.success(
            trusted
              ? `${member.name} is now a Trusted Lender`
              : `${member.name} is no longer a Trusted Lender`,
          ),
      },
    );
  const switchId = `trusted-${member._id}`;

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5">
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-medium">
          <span className="truncate">{member.name}</span>
          {member.role === "admin" ? (
            <Badge variant="secondary">Admin</Badge>
          ) : null}
        </p>
        <p className="mt-0.5 truncate text-sm text-muted-foreground">
          {member.email ?? "No email on file"} ·{" "}
          {pluralize(member.listings, "listing")}
        </p>
      </div>
      <div className="flex items-center gap-2.5">
        <label htmlFor={switchId} className="text-sm text-muted-foreground">
          Trusted lender
        </label>
        <Switch
          id={switchId}
          checked={member.trustedLender}
          disabled={setTrusted.isPending}
          onCheckedChange={toggle}
        />
      </div>
    </li>
  );
}

export function MembersList({ members }: { members: Member[] }) {
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {members.map((member) => (
        <MemberRow key={member._id} member={member} />
      ))}
    </ul>
  );
}
