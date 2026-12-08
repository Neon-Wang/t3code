import { msg, T, useGT } from "gt-react";
import { EllipsisIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { m } from "../../i18n/messages";
import { cn, randomUUID } from "../../lib/utils";
import { readLocalApi } from "../../localApi";
import type { ProjectFilterGroup } from "@t3tools/client-runtime/state/project-filter-groups";
import { useUiStateStore } from "../../uiStateStore";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { toastManager } from "../ui/toast";

export function ProjectScopeCheckbox(props: {
  name: string;
  checked: boolean;
  indeterminate?: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const gt = useGT();
  return (
    <span
      className="group/scope-toggle relative grid size-4.5 shrink-0 place-items-center sm:size-4"
      onClick={(event) => event.stopPropagation()}
      onMouseUp={(event) => event.stopPropagation()}
    >
      <span
        className={cn(
          "absolute inset-0 grid place-items-center",
          !props.checked &&
            !props.indeterminate &&
            "pointer-fine:opacity-0 pointer-fine:group-hover/scope-toggle:opacity-100 pointer-fine:in-data-highlighted:opacity-100",
        )}
      >
        <Checkbox
          aria-label={gt`Toggle ${{ name: props.name }} in selection`}
          checked={props.checked}
          indeterminate={props.indeterminate ?? false}
          tabIndex={-1}
          onCheckedChange={props.onToggle}
        />
      </span>
      {!props.checked && !props.indeterminate ? (
        <span className="pointer-events-none grid place-items-center group-hover/scope-toggle:invisible in-data-highlighted:invisible pointer-coarse:invisible">
          {props.children}
        </span>
      ) : null}
    </span>
  );
}

export function ProjectFilterMenu(props: {
  filter: ProjectFilterGroup;
  projectKeys: readonly string[];
  onRename: () => void;
}) {
  const gt = useGT();
  const { filter, projectKeys, onRename } = props;
  const updateFilters = useUiStateStore((state) => state.updateSidebarProjectFilters);
  const onUpdate = () => {
    const [first, ...rest] = projectKeys;
    if (first === undefined) return;
    updateFilters((filters) =>
      filters.map((candidate) =>
        candidate.id === filter.id ? { ...candidate, projectKeys: [first, ...rest] } : candidate,
      ),
    );
  };
  const onDelete = () => {
    const index = useUiStateStore
      .getState()
      .sidebarProjectFilters.findIndex((group) => group.id === filter.id);
    updateFilters((filters) => filters.filter((candidate) => candidate.id !== filter.id));
    const toastId = toastManager.add({
      title: m(msg`Deleted project group ${{ name: filter.name }}`),
      timeout: 5000,
      actionProps: {
        children: m(msg("Undo")),
        onClick: () => {
          updateFilters((filters) => [...filters.slice(0, index), filter, ...filters.slice(index)]);
          toastManager.close(toastId);
        },
      },
    });
  };
  return (
    <div className="ml-auto flex shrink-0">
      <Button
        aria-label={gt`Manage project group ${{ name: filter.name }}`}
        aria-haspopup="menu"
        size="icon-xs"
        variant="ghost-muted"
        onMouseUp={(event) => event.stopPropagation()}
        onClick={async (event) => {
          event.stopPropagation();
          const { left, bottom } = event.currentTarget.getBoundingClientRect();
          const action = await readLocalApi()!.contextMenu.show(
            [
              { id: "rename", label: gt`Rename` },
              {
                id: "update",
                label: gt`Update from current selection`,
                disabled: projectKeys.length === 0,
              },
              { id: "delete", label: gt`Delete`, destructive: true },
            ],
            { x: left, y: bottom },
            event.detail === 0 ? "keyboard" : "mouse",
          );
          if (action === "rename") onRename();
          else if (action === "update") onUpdate();
          else if (action === "delete") onDelete();
        }}
      >
        <EllipsisIcon />
      </Button>
    </div>
  );
}

export type ProjectFilterEdit =
  | { kind: "create"; projectKeys: readonly [string, ...string[]] }
  | { kind: "rename"; filter: ProjectFilterGroup };

export function ProjectFilterEditor(props: { edit: ProjectFilterEdit; onClose: () => void }) {
  const gt = useGT();
  const edit = props.edit;
  const [name, setName] = useState(edit.kind === "rename" ? edit.filter.name : "");
  const nameRef = useRef<HTMLInputElement>(null);
  const updateFilters = useUiStateStore((state) => state.updateSidebarProjectFilters);
  const title = edit.kind === "rename" ? gt`Rename project group` : gt`New project group`;
  const trimmedName = name.trim();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <DialogPopup initialFocus={nameRef} showCloseButton={false}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!trimmedName) return;
            if (edit.kind === "rename") {
              updateFilters((filters) =>
                filters.map((filter) =>
                  filter.id === edit.filter.id ? { ...filter, name: trimmedName } : filter,
                ),
              );
            } else {
              const filter = {
                id: randomUUID(),
                name: trimmedName,
                projectKeys: edit.projectKeys,
                createdAt: new Date().toISOString(),
              };
              updateFilters((filters) => [...filters, filter]);
            }
            props.onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-4">
            <Input
              ref={nameRef}
              aria-label={gt`Project group name`}
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
            />
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              <T>Cancel</T>
            </DialogClose>
            <Button type="submit" disabled={!trimmedName}>
              <T>Save</T>
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
