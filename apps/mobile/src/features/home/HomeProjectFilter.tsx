import {
  availableProjectKeys,
  decodeProjectFilterGroups,
  encodeProjectFilterGroups,
  invertProjectSelection,
  selectProjectScope,
  toggleProjectSelection,
  type ProjectFilterGroup,
} from "@t3tools/client-runtime/state/project-filter-groups";
import { pickableProjectGroups } from "@t3tools/client-runtime/state/project-grouping";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { useAtomValue } from "@effect/atom-react";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useGT } from "gt-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "../../components/ui/AppText";
import { SymbolView } from "../../components/ui/AppSymbol";
import { Button } from "../../components/ui/Button";
import { Chip } from "../../components/ui/Chip";
import * as Dialog from "../../components/ui/Dialog";
import { Sheet } from "../../components/ui/Sheet";
import { Toast } from "../../components/ui/Toast";
import { cn } from "../../lib/cn";
import { uuidv4 } from "../../lib/uuid";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { useAtomCommand } from "../../state/use-atom-command";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { sortHomeProjectScopes, type HomeProjectScope } from "./homeThreadList";

export function useHomeProjectFilter(input: {
  readonly scopes: readonly HomeProjectScope[];
  readonly selectedScopes: readonly HomeProjectScope[];
  readonly threads: readonly EnvironmentThreadShell[];
  readonly onChange: (keys: readonly string[]) => void;
}) {
  const gt = useGT();
  const { themeAppearance } = useAppearancePreferences();
  const [open, setOpen] = useState(false);
  const preferences = useAtomValue(mobilePreferencesAtom);
  const groups =
    (AsyncResult.isSuccess(preferences)
      ? preferences.value.projectFilterGroups?.groups
      : undefined) ?? [];
  const [first, ...rest] = input.selectedScopes;
  const label = !first
    ? gt`All projects`
    : rest.length === 0
      ? first.title
      : gt`${{ names: first.title }} and ${{ count: rest.length }} more`;
  const show = () => setOpen(true);
  const chip =
    input.scopes.some((scope) => !scope.archived) || groups.length > 0 ? (
      <Chip
        label={first && rest.length > 0 ? first.title : label}
        badge={first && rest.length > 0 ? `+${rest.length}` : undefined}
        trailingIcon="chevron.down"
        selected={first !== undefined}
        accessibilityLabel={gt`Filter threads by project: ${{ selection: label }}`}
        onPress={show}
        glass
        colorScheme={themeAppearance}
      />
    ) : null;
  const sheet = open ? (
    <HomeProjectFilterSheet
      groups={groups}
      projects={pickableProjectGroups(
        sortHomeProjectScopes({
          scopes: input.scopes,
          threads: input.threads,
          pendingTasks: [],
          projectSortOrder: "updated_at",
        }),
      )}
      selectedKeys={input.selectedScopes.map((scope) => scope.key)}
      onChange={input.onChange}
      onClose={() => setOpen(false)}
    />
  ) : null;
  return { label, onOpen: show, chip, sheet };
}

function HomeProjectFilterSheet(props: {
  readonly groups: readonly ProjectFilterGroup[];
  readonly projects: readonly HomeProjectScope[];
  readonly selectedKeys: readonly string[];
  readonly onChange: (keys: readonly string[]) => void;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const insets = useSafeAreaInsets();
  const savePreferences = useAtomCommand(saveMobilePreferences);
  const { groups } = props;
  const [managedGroupId, setManagedGroupId] = useState<string>();
  const [deleted, setDeleted] = useState<{ group: ProjectFilterGroup; index: number }>();
  const pickableKeys = new Set(props.projects.map((project) => project.key));
  const selected = new Set(props.selectedKeys);
  const [first, ...rest] = props.selectedKeys;
  const updateGroups = (
    transform: (groups: readonly ProjectFilterGroup[]) => readonly ProjectFilterGroup[],
  ) =>
    savePreferences({
      transform: (current) => ({
        projectFilterGroups: encodeProjectFilterGroups(
          transform(decodeProjectFilterGroups(current.projectFilterGroups)),
        ),
      }),
    });
  const editGroup = (group?: ProjectFilterGroup) => {
    Dialog.prompt({
      title: group ? gt`Rename project group` : gt`New project group`,
      placeholder: gt`Project group name`,
      initialValue: group?.name ?? "",
      confirmText: gt`Save`,
      onConfirm: (value) => {
        const name = value.trim();
        if (!name) return;
        if (group) {
          void updateGroups((current) =>
            current.map((candidate) =>
              candidate.id === group.id ? { ...candidate, name } : candidate,
            ),
          );
        } else if (first !== undefined) {
          const created = {
            id: uuidv4(),
            name,
            projectKeys: [first, ...rest] as const,
            createdAt: new Date().toISOString(),
          };
          void updateGroups((current) => [...current, created]);
        }
      },
    });
  };
  const applySelection = (keys: readonly string[]) => {
    props.onChange(keys);
    props.onClose();
  };

  return (
    <Sheet title={gt`Filter threads by project`} onClose={props.onClose}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) }}
        className="flex-1"
      >
        <View className="gap-3 px-4 py-3">
          {/* Above the list: the half-height sheet hides anything below the scroll view. */}
          {deleted ? (
            <Toast
              message={gt`Deleted project group ${{ name: deleted.group.name }}`}
              action={{
                label: gt`Undo`,
                onPress: () => {
                  void updateGroups((current) =>
                    current.some((group) => group.id === deleted.group.id)
                      ? current
                      : [
                          ...current.slice(0, deleted.index),
                          deleted.group,
                          ...current.slice(deleted.index),
                        ],
                  ).then((result) => {
                    if (result._tag === "Success") {
                      setDeleted((notice) => (notice === deleted ? undefined : notice));
                    }
                  });
                },
              }}
              onDismiss={() => setDeleted(undefined)}
            />
          ) : null}
          {first !== undefined ? (
            <>
              <View className="flex-row flex-wrap items-center gap-2">
                <AppText textRole="footnote" className="mr-auto font-t3-semibold">
                  {gt`${{ count: selected.size }} selected`}
                </AppText>
                <Button size="compact" label={gt`Clear`} onPress={() => props.onChange([])} />
                <Button
                  size="compact"
                  label={gt`Invert selection`}
                  onPress={() =>
                    props.onChange(invertProjectSelection(props.selectedKeys, pickableKeys))
                  }
                />
              </View>
              <Button
                size="compact"
                label={gt`Save selection as a group…`}
                onPress={() => editGroup()}
              />
            </>
          ) : null}
          {groups.length > 0 ? (
            <View className="gap-1">
              <AppText textRole="footnote" className="px-3 font-t3-semibold text-foreground-muted">
                {gt`Project groups`}
              </AppText>
              <View className="rounded-2xl bg-grouped-card">
                {groups.map((group, index) => {
                  const keys = availableProjectKeys(group.projectKeys, pickableKeys);
                  const disabled = keys.length === 0;
                  const checked =
                    !disabled && keys.every((key) => selected.has(key))
                      ? true
                      : keys.some((key) => selected.has(key))
                        ? "mixed"
                        : false;
                  const toggleManagement = () =>
                    setManagedGroupId((current) => (current === group.id ? undefined : group.id));
                  return (
                    <View key={group.id}>
                      <View className="flex-row items-center">
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ expanded: managedGroupId === group.id }}
                          accessibilityActions={[
                            { name: "longpress", label: gt`Touch and hold to manage this group` },
                          ]}
                          onAccessibilityAction={({ nativeEvent }) => {
                            if (nativeEvent.actionName === "longpress") toggleManagement();
                          }}
                          className="min-h-12 flex-1 justify-center px-3 active:bg-subtle"
                          onPress={disabled ? undefined : () => applySelection(keys)}
                          onLongPress={toggleManagement}
                        >
                          <AppText
                            numberOfLines={1}
                            className={disabled ? "text-foreground-muted opacity-50" : undefined}
                          >
                            {group.name}
                          </AppText>
                        </Pressable>
                        <ProjectFilterCheckbox
                          name={group.name}
                          checked={checked}
                          disabled={disabled}
                          onPress={() =>
                            props.onChange(toggleProjectSelection(props.selectedKeys, keys))
                          }
                        />
                      </View>
                      {managedGroupId === group.id ? (
                        <View className="gap-1 border-t border-border-subtle px-2 pb-2">
                          <Button
                            size="compact"
                            tone="text"
                            label={gt`Rename`}
                            onPress={() => {
                              setManagedGroupId(undefined);
                              editGroup(group);
                            }}
                          />
                          <Button
                            size="compact"
                            tone="text"
                            label={gt`Update from current selection`}
                            disabled={first === undefined}
                            onPress={() => {
                              if (first === undefined) return;
                              void updateGroups((current) =>
                                current.map((candidate) =>
                                  candidate.id === group.id
                                    ? { ...candidate, projectKeys: [first, ...rest] }
                                    : candidate,
                                ),
                              );
                              setManagedGroupId(undefined);
                            }}
                          />
                          <Button
                            size="compact"
                            tone="danger"
                            label={gt`Delete`}
                            onPress={() => {
                              setManagedGroupId(undefined);
                              void updateGroups((current) =>
                                current.filter((candidate) => candidate.id !== group.id),
                              ).then((result) => {
                                if (result._tag === "Success") setDeleted({ group, index });
                              });
                            }}
                          />
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}
          <View className="gap-1">
            <AppText textRole="footnote" className="px-3 font-t3-semibold text-foreground-muted">
              {gt`Projects`}
            </AppText>
            <View className="rounded-2xl bg-grouped-card">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: first === undefined }}
                className="min-h-12 flex-row items-center justify-between px-3 active:bg-subtle"
                onPress={() => applySelection([])}
              >
                <AppText>{gt`All projects`}</AppText>
                {first === undefined ? (
                  <SymbolView name="checkmark" size={16} tintColorClassName="accent-focus" />
                ) : null}
              </Pressable>
              {props.projects.map((project) => (
                <View className="flex-row items-center" key={project.key}>
                  <Pressable
                    accessibilityRole="button"
                    className="min-h-12 flex-1 justify-center px-3 active:bg-subtle"
                    onPress={() =>
                      applySelection(selectProjectScope(props.selectedKeys, project.key, "replace"))
                    }
                  >
                    <AppText numberOfLines={1}>{project.title}</AppText>
                  </Pressable>
                  <ProjectFilterCheckbox
                    name={project.title}
                    checked={selected.has(project.key)}
                    onPress={() =>
                      props.onChange(selectProjectScope(props.selectedKeys, project.key, "toggle"))
                    }
                  />
                </View>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
    </Sheet>
  );
}

function ProjectFilterCheckbox(props: {
  readonly name: string;
  readonly checked: boolean | "mixed";
  readonly disabled?: boolean;
  readonly onPress: () => void;
}) {
  const gt = useGT();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={gt`Toggle ${{ name: props.name }} in selection`}
      accessibilityState={{ checked: props.checked, disabled: props.disabled ?? false }}
      disabled={props.disabled}
      onPress={props.onPress}
      className="h-12 w-12 items-center justify-center active:bg-subtle disabled:opacity-50"
    >
      <View
        className={cn(
          "size-5 items-center justify-center rounded border",
          props.checked ? "border-primary bg-primary" : "border-foreground-muted",
        )}
      >
        {props.checked ? (
          <SymbolView
            name={props.checked === "mixed" ? "minus" : "checkmark"}
            size={14}
            tintColorClassName="accent-primary-foreground"
          />
        ) : null}
      </View>
    </Pressable>
  );
}
