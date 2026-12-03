"use client";

import { useConvexMutation } from "@convex-dev/react-query";
import { useForm } from "@tanstack/react-form";
import { toast } from "sonner";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  CONDITIONS,
  CONDITION_LABELS,
  LIMITS,
  type Category,
  type Condition,
} from "@convex/lib/constants";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toastError } from "@/lib/errors";

export type EditableTool = {
  _id: Id<"tools">;
  name: string;
  category: Category;
  condition: Condition;
  description: string;
};

type Values = {
  name: string;
  category: Category | "";
  condition: Condition | "";
  description: string;
};

// Mirrors the server limits so the form can explain a problem before
// submitting. The server validates again and has the final word.
function lengthBetween(label: string, limits: { min: number; max: number }) {
  return ({ value }: { value: string }) => {
    const length = value.trim().length;
    if (length < limits.min) {
      return `${label} needs at least ${limits.min} characters.`;
    }
    if (length > limits.max) {
      return `${label} can have at most ${limits.max} characters.`;
    }
    return undefined;
  };
}

function toFieldErrors(errors: unknown[]) {
  return errors.map((error) => ({ message: String(error) }));
}

function ToolForm({
  tool,
  onDone,
}: {
  tool?: EditableTool;
  onDone: () => void;
}) {
  const createTool = useConvexMutation(api.tools.create);
  const updateTool = useConvexMutation(api.tools.update);

  const defaultValues: Values = {
    name: tool?.name ?? "",
    category: tool?.category ?? "",
    condition: tool?.condition ?? "",
    description: tool?.description ?? "",
  };

  const form = useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      if (value.category === "" || value.condition === "") return;
      const fields = {
        name: value.name,
        category: value.category,
        condition: value.condition,
        description: value.description,
      };
      try {
        if (tool) {
          await updateTool({ toolId: tool._id, ...fields });
          toast.success("Listing updated");
        } else {
          await createTool(fields);
          toast.success(`${fields.name.trim()} is now listed`);
        }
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
      <FieldGroup>
        <form.Field
          name="name"
          validators={{ onChange: lengthBetween("The name", LIMITS.toolName) }}
        >
          {(field) => {
            const invalid =
              field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={invalid}>
                <FieldLabel htmlFor={field.name}>Name</FieldLabel>
                <Input
                  id={field.name}
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={invalid}
                  placeholder="Cordless drill"
                  data-1p-ignore
                  maxLength={LIMITS.toolName.max}
                  autoComplete="off"
                />
                {invalid ? (
                  <FieldError errors={toFieldErrors(field.state.meta.errors)} />
                ) : null}
              </Field>
            );
          }}
        </form.Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <form.Field
            name="category"
            validators={{
              onChange: ({ value }) =>
                value === "" ? "Choose a category." : undefined,
            }}
          >
            {(field) => {
              const invalid =
                field.state.meta.isTouched && !field.state.meta.isValid;
              return (
                <Field data-invalid={invalid}>
                  <FieldLabel htmlFor={field.name}>Category</FieldLabel>
                  <Select
                    name={field.name}
                    value={field.state.value}
                    onValueChange={(value) =>
                      field.handleChange(value as Category)
                    }
                  >
                    <SelectTrigger
                      id={field.name}
                      className="w-full"
                      aria-invalid={invalid}
                      onBlur={field.handleBlur}
                    >
                      <SelectValue placeholder="Choose one" />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((category) => (
                        <SelectItem key={category} value={category}>
                          {CATEGORY_LABELS[category]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {invalid ? (
                    <FieldError
                      errors={toFieldErrors(field.state.meta.errors)}
                    />
                  ) : null}
                </Field>
              );
            }}
          </form.Field>

          <form.Field
            name="condition"
            validators={{
              onChange: ({ value }) =>
                value === "" ? "Choose a condition." : undefined,
            }}
          >
            {(field) => {
              const invalid =
                field.state.meta.isTouched && !field.state.meta.isValid;
              return (
                <Field data-invalid={invalid}>
                  <FieldLabel htmlFor={field.name}>Condition</FieldLabel>
                  <Select
                    name={field.name}
                    value={field.state.value}
                    onValueChange={(value) =>
                      field.handleChange(value as Condition)
                    }
                  >
                    <SelectTrigger
                      id={field.name}
                      className="w-full"
                      aria-invalid={invalid}
                      onBlur={field.handleBlur}
                    >
                      <SelectValue placeholder="Choose one" />
                    </SelectTrigger>
                    <SelectContent>
                      {CONDITIONS.map((condition) => (
                        <SelectItem key={condition} value={condition}>
                          {CONDITION_LABELS[condition]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {invalid ? (
                    <FieldError
                      errors={toFieldErrors(field.state.meta.errors)}
                    />
                  ) : null}
                </Field>
              );
            }}
          </form.Field>
        </div>

        <form.Field
          name="description"
          validators={{
            onChange: lengthBetween("The description", LIMITS.toolDescription),
          }}
        >
          {(field) => {
            const invalid =
              field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={invalid}>
                <FieldLabel htmlFor={field.name}>Short description</FieldLabel>
                <Textarea
                  id={field.name}
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={invalid}
                  placeholder="What it is, what comes with it, anything a borrower should know."
                  maxLength={LIMITS.toolDescription.max}
                  rows={3}
                />
                <FieldDescription className="tabular-nums">
                  {field.state.value.length}/{LIMITS.toolDescription.max}
                </FieldDescription>
                {invalid ? (
                  <FieldError errors={toFieldErrors(field.state.meta.errors)} />
                ) : null}
              </Field>
            );
          }}
        </form.Field>
      </FieldGroup>

      <DialogFooter className="mt-6">
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Spinner data-icon="inline-start" /> : null}
              {tool ? "Save changes" : "List tool"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  );
}

export function ToolFormDialog({
  tool,
  open,
  onOpenChange,
}: {
  tool?: EditableTool;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tool ? "Edit listing" : "List a tool"}</DialogTitle>
          <DialogDescription>
            {tool
              ? "Changes show up for everyone right away."
              : "Neighbors will see it and can ask to borrow it."}
          </DialogDescription>
        </DialogHeader>
        <ToolForm tool={tool} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
