import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import {
  availableProjectKeys,
  invertProjectSelection,
  toggleProjectSelection,
} from "@t3tools/client-runtime/state/project-filter-groups";
import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentMachineKind } from "@t3tools/contracts/environment";
import type { ResolvedKeybindingsConfig } from "@t3tools/contracts/keybindings";
import { part, plural, T, useGT } from "gt-react";
import {
  CheckIcon,
  FolderIcon,
  FolderPlusIcon,
  FoldersIcon,
  ListFilterIcon,
  SettingsIcon,
} from "lucide-react";
import {
  Fragment,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
  useReducer,
  useRef,
  useState,
} from "react";

import { useOrderWhileOpen } from "~/hooks/useOrderWhileOpen";
import { useProjectPin } from "~/hooks/useProjectGroupUpdate";
import { shortcutLabelForCommand } from "~/keybindings";
import type { SidebarProjectSnapshot } from "~/sidebarProjectGrouping";
import { textDirection } from "~/textDirection";
import { useUiStateStore } from "~/uiStateStore";
import { SidebarEnvironmentFilter } from "./SidebarEnvironmentFilter";
import {
  ProjectFilterEditor,
  ProjectFilterMenu,
  ProjectScopeCheckbox,
  type ProjectFilterEdit,
} from "./SidebarProjectFilterControls";
import { ProjectRowActions } from "../ProjectComboboxRow";
import { ProjectEnvironmentBadge } from "../ProjectEnvironmentBadge";
import { ProjectFavicon } from "../ProjectFavicon";
import { isProjectPinShortcut, ProjectPinButton } from "../ProjectPinButton";
import { ADD_PROJECT_SCOPE_ITEM_VALUE, reduceSidebarProjectScopeMenuState } from "../Sidebar.logic";
import { useVirtualizedCombobox, VirtualizedComboboxList } from "../VirtualizedComboboxList";
import { Button } from "../ui/button";
import {
  Combobox,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxPopup,
  ComboboxSearchInput,
  ComboboxTrigger,
} from "../ui/combobox";
import { TooltipScrollDismissArea } from "../ui/tooltip";
import { cn } from "~/lib/utils";
import { SidebarHeaderIconButton } from "./SidebarThreadHeader";

const ALL_PROJECTS_SCOPE_VALUE = "all";
const PROJECT_FILTER_KEY_PREFIX = "project-filter:";

const EMPTY_PROJECT_GROUP_MAP: ReadonlyMap<string, SidebarProjectSnapshot> = new Map();
const EMPTY_STRING_SET: ReadonlySet<string> = new Set();

function identityKey(value: string) {
  return value;
}

function ProjectScopeRowIcon(props: {
  readonly isSelected: boolean;
  readonly children: ReactNode;
}) {
  return (
    <span className="relative flex shrink-0">
      {props.children}
      {props.isSelected ? (
        <span className="pointer-events-none absolute -right-1 -bottom-1 grid size-3 place-items-center rounded-full bg-primary ring-2 ring-popover">
          <CheckIcon className="size-2 text-primary-foreground" strokeWidth={4} aria-hidden />
        </span>
      ) : null}
    </span>
  );
}

export interface SidebarProjectScopeMenuProps {
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly environments: readonly { environmentId: EnvironmentId; label: string }[];
  readonly excludedEnvironmentIds: ReadonlySet<EnvironmentId>;
  readonly onChangeEnvironmentFilter: (next: ReadonlySet<EnvironmentId>) => void;
  readonly scopeGroups: readonly SidebarProjectSnapshot[];
  readonly scopedProjectGroups: readonly SidebarProjectSnapshot[];
  readonly projectScopeKeys: readonly string[];
  readonly showProjectEnvironments: boolean;
  readonly primaryEnvironmentId: EnvironmentId | null;
  readonly environmentMachineById: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>;
  readonly keybindings: ResolvedKeybindingsConfig;
  readonly onSetProjectScopeKeys: (keys: readonly string[]) => void;
  readonly onToggleProjectScopeKey: (key: string) => void;
  readonly onOpenProjectSettings: (projectGroup: SidebarProjectSnapshot) => void;
  readonly onOpenAddProject: () => void;
}

/**
 * Isolated sidebar project scope dropdown. Keeps transient open/search state and virtualized
 * list work out of `Sidebar` so opening or filtering never re-renders thread rows.
 */
export function SidebarProjectScopeMenu({
  triggerRef,
  environments,
  excludedEnvironmentIds,
  onChangeEnvironmentFilter,
  scopeGroups,
  scopedProjectGroups,
  projectScopeKeys,
  showProjectEnvironments,
  primaryEnvironmentId,
  environmentMachineById,
  keybindings,
  onSetProjectScopeKeys,
  onToggleProjectScopeKey,
  onOpenProjectSettings,
  onOpenAddProject,
}: SidebarProjectScopeMenuProps) {
  const gt = useGT();
  const projectFilters = useUiStateStore((store) => store.sidebarProjectFilters);
  const [projectFilterEdit, setProjectFilterEdit] = useState<ProjectFilterEdit | null>(null);
  const selected = environments.filter(
    (environment) => !excludedEnvironmentIds.has(environment.environmentId),
  );
  const filtered = selected.length < environments.length;
  const showEnvironmentFilter = environments.length > 1 || filtered;
  const environmentLabel = !filtered
    ? gt`All environments`
    : selected.length === 0
      ? gt`No environments`
      : selected.length === 1
        ? selected[0]!.label
        : gt`${plural(
            { count: selected.length },
            {
              one: part`${{ count: selected.length }} environments`,
              other: part`${{ count: selected.length }} environments`,
            },
          )}`;

  const projectLabel =
    scopedProjectGroups.length > 0
      ? gt`Projects: ${{ projects: scopedProjectGroups.map((project) => project.displayName).join(", ") }}`
      : gt`Projects`;
  const [menuState, dispatchMenu] = useReducer(reduceSidebarProjectScopeMenuState, {
    open: false,
    query: "",
  });
  const [popupMounted, setPopupMounted] = useState(false);
  const hasPopupContent = menuState.open || popupMounted;
  const baseFilter = ComboboxPrimitive.useFilter();
  const { canPinProjectGroup, toggleProjectGroupPin } = useProjectPin();
  const combobox = useVirtualizedCombobox();
  // Safari may click after Ctrl+click opens settings; suppress that selection until the picker reopens.
  const suppressNextScopeChangeRef = useRef(false);

  // Keeping string keys available while closed lets Base UI track selectedIndex before open
  // without allocating row maps or search sets.
  const pickableKeys: ReadonlySet<string> = hasPopupContent
    ? new Set(scopeGroups.map((project) => project.projectKey))
    : EMPTY_STRING_SET;
  const selectedProjectKeys = availableProjectKeys(projectScopeKeys, pickableKeys);
  const projectFilterItemByKey: ReadonlyMap<
    string,
    { readonly filter: (typeof projectFilters)[number]; readonly keys: readonly string[] }
  > = hasPopupContent
    ? new Map(
        projectFilters.map((filter) => [
          `${PROJECT_FILTER_KEY_PREFIX}${filter.id}`,
          { filter, keys: availableProjectKeys(filter.projectKeys, pickableKeys) },
        ]),
      )
    : new Map();
  const baseKeys: readonly string[] = [
    ...projectFilters.map((filter) => `${PROJECT_FILTER_KEY_PREFIX}${filter.id}`),
    ADD_PROJECT_SCOPE_ITEM_VALUE,
    ALL_PROJECTS_SCOPE_VALUE,
    ...scopeGroups.map((project) => project.projectKey),
  ];
  const projectGroupByScopeKey: ReadonlyMap<string, SidebarProjectSnapshot> = hasPopupContent
    ? new Map(scopeGroups.map((project) => [project.projectKey, project] as const))
    : EMPTY_PROJECT_GROUP_MAP;

  // Pinning from a row keeps rows in place while the menu is open.
  const orderedKeys = useOrderWhileOpen(baseKeys, identityKey, hasPopupContent);

  const projectScopeKeySet: ReadonlySet<string> = hasPopupContent
    ? new Set(projectScopeKeys)
    : EMPTY_STRING_SET;

  const selectedKey =
    projectScopeKeys.length > 1
      ? null
      : (orderedKeys.find((key) => key === (projectScopeKeys[0] ?? ALL_PROJECTS_SCOPE_VALUE)) ??
        ALL_PROJECTS_SCOPE_VALUE);

  const initialSelectedIndex =
    hasPopupContent && projectScopeKeys.length > 0 ? orderedKeys.indexOf(projectScopeKeys[0]!) : -1;

  const normalizedQuery = hasPopupContent ? menuState.query.trim().normalize("NFC") : "";
  const filteredKeys: readonly string[] =
    !hasPopupContent || normalizedQuery.length === 0
      ? orderedKeys
      : orderedKeys.filter((key) => {
          if (key === ALL_PROJECTS_SCOPE_VALUE || key === ADD_PROJECT_SCOPE_ITEM_VALUE) {
            return false;
          }
          const filterItem = projectFilterItemByKey.get(key);
          if (filterItem !== undefined) {
            return baseFilter.contains(filterItem.filter.name.normalize("NFC"), normalizedQuery);
          }
          const project = projectGroupByScopeKey.get(key);
          return (
            project !== undefined &&
            baseFilter.contains(project.displayName.normalize("NFC"), normalizedQuery)
          );
        });

  const labelForKey = (key: string) => {
    if (key === ADD_PROJECT_SCOPE_ITEM_VALUE) return gt`Add project`;
    if (key === ALL_PROJECTS_SCOPE_VALUE) return gt`All projects`;
    const filterItem = projectFilterItemByKey.get(key);
    if (filterItem !== undefined) return filterItem.filter.name;
    return projectGroupByScopeKey.get(key)?.displayName ?? key;
  };

  const pinShortcutLabel = hasPopupContent
    ? shortcutLabelForCommand(keybindings, "thread.pin")
    : null;

  const handleProjectSettings = (
    event: ReactMouseEvent<HTMLElement> | ReactKeyboardEvent<HTMLInputElement>,
    projectGroup: SidebarProjectSnapshot,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    suppressNextScopeChangeRef.current = true;
    combobox.clearHighlight();
    dispatchMenu({ type: "project-settings-opened" });
    onOpenProjectSettings(projectGroup);
  };

  const openProjectFilterEditor = (edit: ProjectFilterEdit) => {
    dispatchMenu({ type: "open-changed", open: false });
    setProjectFilterEdit(edit);
  };

  const commitKeySelection = (key: string) => {
    const filterItem = projectFilterItemByKey.get(key);
    if (filterItem !== undefined) {
      if (filterItem.keys.length > 0) onSetProjectScopeKeys(filterItem.keys);
      return;
    }
    if (key === ADD_PROJECT_SCOPE_ITEM_VALUE) {
      dispatchMenu({ type: "open-changed", open: false });
      onOpenAddProject();
      return;
    }
    if (key === ALL_PROJECTS_SCOPE_VALUE) {
      onSetProjectScopeKeys([]);
    } else {
      onSetProjectScopeKeys([key]);
    }
  };

  // Labels the project rows only when saved groups are listed above them.
  const firstProjectRowKey =
    filteredKeys.some((key) => projectFilterItemByKey.has(key)) === true
      ? filteredKeys.find((key) => !projectFilterItemByKey.has(key))
      : undefined;

  const listExtraData = {
    projectScopeKeys,
    projectFilters,
    showProjectEnvironments,
    primaryEnvironmentId,
    environmentMachineById,
    pinShortcutLabel,
    scopeGroups,
  };

  return (
    <>
      {projectFilterEdit ? (
        <ProjectFilterEditor edit={projectFilterEdit} onClose={() => setProjectFilterEdit(null)} />
      ) : null}
      <Combobox
        items={orderedKeys}
        filteredItems={filteredKeys}
        autoHighlight
        virtualized
        itemToStringLabel={labelForKey}
        open={menuState.open}
        onOpenChange={(open, eventDetails) => {
          if (eventDetails.isCanceled) return;
          if (open) {
            suppressNextScopeChangeRef.current = false;
            setPopupMounted(true);
          }
          if (!open) combobox.clearHighlight();
          dispatchMenu({ type: "open-changed", open });
        }}
        onOpenChangeComplete={(open) => {
          if (!open) setPopupMounted(false);
        }}
        onItemHighlighted={(key, eventDetails) => {
          combobox.onItemHighlighted(menuState.open, key, eventDetails);
        }}
        value={selectedKey}
        onValueChange={(key, eventDetails) => {
          if (suppressNextScopeChangeRef.current) {
            suppressNextScopeChangeRef.current = false;
            return;
          }
          if (!key) return;
          const filterItem = projectFilterItemByKey.get(key);
          if (filterItem !== undefined) {
            if (filterItem.keys.length === 0) {
              eventDetails.cancel();
            } else if (eventDetails.event instanceof MouseEvent && eventDetails.event.shiftKey) {
              eventDetails.cancel();
              onSetProjectScopeKeys(toggleProjectSelection(selectedProjectKeys, filterItem.keys));
            } else {
              commitKeySelection(key);
            }
            return;
          }
          if (
            key !== ADD_PROJECT_SCOPE_ITEM_VALUE &&
            key !== ALL_PROJECTS_SCOPE_VALUE &&
            eventDetails.event instanceof MouseEvent &&
            eventDetails.event.shiftKey
          ) {
            // Canceling skips Base UI's commit, which would freeze the search query, and its close.
            eventDetails.cancel();
            onToggleProjectScopeKey(key);
            return;
          }
          commitKeySelection(key);
        }}
      >
        <ComboboxTrigger
          ref={triggerRef}
          render={
            <SidebarHeaderIconButton
              label={
                filtered
                  ? gt`${{ projects: projectLabel }} · ${{ environments: environmentLabel }}`
                  : projectLabel
              }
            />
          }
        >
          {scopedProjectGroups.length > 1 ? (
            <span className="flex shrink-0">
              {scopedProjectGroups.slice(0, 2).map((project, index) => (
                <span
                  key={project.projectKey}
                  className={
                    index === 0 ? "flex" : "-ml-1 flex rounded-[25%] bg-sidebar ring-2 ring-sidebar"
                  }
                >
                  <ProjectFavicon
                    project={project}
                    fallbackProjects={groupIconFallbacks(project.memberProjects, project)}
                    className="size-3.5"
                  />
                </span>
              ))}
            </span>
          ) : scopedProjectGroups[0] ? (
            <span className="flex shrink-0">
              <ProjectFavicon
                project={scopedProjectGroups[0]}
                fallbackProjects={groupIconFallbacks(
                  scopedProjectGroups[0].memberProjects,
                  scopedProjectGroups[0],
                )}
                className="size-4"
              />
            </span>
          ) : (
            <ListFilterIcon className="size-4" />
          )}
          {filtered ? (
            <span
              aria-hidden
              className="absolute top-1 right-1 size-1.5 rounded-full bg-warning ring-2 ring-sidebar"
            />
          ) : null}
        </ComboboxTrigger>
        {/* Refocusing the trigger after a pointer close shows its focus ring and opens its tooltip. */}
        <ComboboxPopup
          maxHeight={showEnvironmentFilter ? "available" : "default"}
          aria-label={gt`Projects`}
          align="start"
          collisionAvoidance={{ side: "flip", align: "shift" }}
          className="w-[min(18rem,var(--available-width))] overflow-hidden"
          finalFocus={(closeType) => closeType === "keyboard"}
          render={<TooltipScrollDismissArea holdPositionOnExit />}
        >
          <ComboboxSearchInput
            aria-label={gt`Search projects`}
            placeholder={gt`Search projects...`}
            value={menuState.query}
            onKeyDown={(event) => {
              if (
                event.defaultPrevented ||
                event.nativeEvent.isComposing ||
                event.keyCode === 229
              ) {
                return;
              }
              const scopeKey = combobox.getHighlightedKey();
              const project = scopeKey ? projectGroupByScopeKey.get(scopeKey) : null;
              // The thread pin shortcut pins the highlighted project here.
              if (
                project &&
                canPinProjectGroup(project) &&
                isProjectPinShortcut(event, keybindings)
              ) {
                event.preventDefault();
                event.stopPropagation();
                toggleProjectGroupPin(project);
                return;
              }
              if (event.ctrlKey || event.altKey || event.metaKey) return;
              if (event.shiftKey && event.key === "Enter") {
                const filterItem = scopeKey ? projectFilterItemByKey.get(scopeKey) : undefined;
                if (filterItem !== undefined) {
                  event.preventDefault();
                  if (filterItem.keys.length > 0) {
                    onSetProjectScopeKeys(
                      toggleProjectSelection(selectedProjectKeys, filterItem.keys),
                    );
                  }
                  return;
                }
                if (!project) return;
                event.preventDefault();
                onToggleProjectScopeKey(project.projectKey);
                return;
              }
              if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) {
                return;
              }
              if (project) handleProjectSettings(event, project);
            }}
            onChange={(event) => {
              dispatchMenu({
                type: "query-changed",
                query: event.target.value,
              });
            }}
          />
          {selectedProjectKeys.length > 0 ? (
            <div
              className="flex shrink-0 flex-wrap items-center gap-1 px-2 pt-1"
              onMouseDown={(event) => event.preventDefault()}
            >
              {selectedProjectKeys.length > 1 ? (
                <span className="mr-auto px-1 text-xs text-muted-foreground">
                  {gt`${{ count: selectedProjectKeys.length }} selected`}
                </span>
              ) : null}
              <Button
                size="compact"
                variant="ghost-muted"
                onClick={() =>
                  onSetProjectScopeKeys(invertProjectSelection(selectedProjectKeys, pickableKeys))
                }
              >
                <T>Invert selection</T>
              </Button>
              {selectedProjectKeys.length > 1 ? (
                <Button
                  size="compact"
                  variant="ghost-muted"
                  onClick={() => onSetProjectScopeKeys([])}
                >
                  <T>Clear</T>
                </Button>
              ) : null}
            </div>
          ) : null}
          <ComboboxEmpty>
            <T>No matching projects.</T>
          </ComboboxEmpty>
          <VirtualizedComboboxList
            items={filteredKeys}
            controller={combobox}
            extraData={listExtraData}
            initialSelectedIndex={initialSelectedIndex}
            searchQuery={menuState.query}
            aria-multiselectable
            aria-label={gt`Projects`}
            renderItem={(key, index) => {
              const label = labelForKey(key);
              const filterItem = projectFilterItemByKey.get(key);
              if (filterItem !== undefined) {
                const selectedCount = filterItem.keys.filter((candidate) =>
                  selectedProjectKeys.includes(candidate),
                ).length;
                const isSelected = selectedCount > 0 && selectedCount === filterItem.keys.length;
                return (
                  <Fragment key={key}>
                    {index === 0 ? (
                      <div
                        aria-hidden
                        className="px-2 py-1 text-xs font-medium text-muted-foreground"
                      >
                        {gt`Project groups`}
                      </div>
                    ) : null}
                    <ComboboxItem
                      index={index}
                      aria-posinset={index + 1}
                      aria-setsize={filteredKeys.length}
                      hideIndicator
                      value={key}
                      aria-label={label}
                      aria-selected={isSelected}
                      aria-disabled={filterItem.keys.length === 0 || undefined}
                      data-selected={undefined}
                    >
                      {filterItem.keys.length > 0 ? (
                        <ProjectScopeCheckbox
                          name={label}
                          checked={isSelected}
                          indeterminate={selectedCount > 0 && !isSelected}
                          onToggle={() =>
                            onSetProjectScopeKeys(
                              toggleProjectSelection(selectedProjectKeys, filterItem.keys),
                            )
                          }
                        >
                          <FoldersIcon className="size-4" />
                        </ProjectScopeCheckbox>
                      ) : (
                        <FoldersIcon className="size-4 opacity-50" />
                      )}
                      <span
                        className={cn(
                          "min-w-0 truncate text-sm",
                          filterItem.keys.length === 0 && "text-muted-foreground",
                        )}
                      >
                        {label}
                      </span>
                      <ProjectFilterMenu
                        filter={filterItem.filter}
                        projectKeys={selectedProjectKeys}
                        onRename={() =>
                          openProjectFilterEditor({ kind: "rename", filter: filterItem.filter })
                        }
                      />
                    </ComboboxItem>
                  </Fragment>
                );
              }
              const projectsHeader =
                key === firstProjectRowKey ? (
                  <div
                    aria-hidden
                    className="mt-1 border-t px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground"
                  >
                    {gt`Projects`}
                  </div>
                ) : null;
              if (key === ADD_PROJECT_SCOPE_ITEM_VALUE) {
                return (
                  <Fragment key={key}>
                    {projectsHeader}
                    <ComboboxItem
                      key={key}
                      index={index}
                      aria-posinset={index + 1}
                      aria-setsize={filteredKeys.length}
                      hideIndicator
                      value={key}
                    >
                      <FolderPlusIcon className="size-4 shrink-0" />
                      <span dir="auto" className="min-w-0 truncate text-sm">
                        {label}
                      </span>
                      {/* Keeps "Add project" as tall as the project rows. */}
                      <span className="ml-auto size-7 shrink-0 sm:size-6" />
                    </ComboboxItem>
                  </Fragment>
                );
              }
              const project = projectGroupByScopeKey.get(key) ?? null;
              const isSelected = project
                ? projectScopeKeySet.has(key)
                : projectScopeKeys.length === 0;
              return (
                <Fragment key={key}>
                  {projectsHeader}
                  <ComboboxItem
                    index={index}
                    aria-posinset={index + 1}
                    aria-setsize={filteredKeys.length}
                    hideIndicator
                    value={key}
                    aria-selected={isSelected}
                    // The icon badge marks selection; Base UI's single value would shade one row.
                    data-selected={undefined}
                    onContextMenu={(event) => {
                      if (project) handleProjectSettings(event, project);
                    }}
                  >
                    {project ? (
                      <ProjectScopeCheckbox
                        name={label}
                        checked={isSelected}
                        onToggle={() => onToggleProjectScopeKey(key)}
                      >
                        <ProjectFavicon
                          project={project}
                          fallbackProjects={groupIconFallbacks(project.memberProjects, project)}
                          className="size-4 shrink-0"
                          defer
                        />
                      </ProjectScopeCheckbox>
                    ) : (
                      <ProjectScopeRowIcon isSelected={isSelected}>
                        <FolderIcon className="size-4 shrink-0" />
                      </ProjectScopeRowIcon>
                    )}
                    <span
                      className="min-w-0 truncate text-sm"
                      dir={project ? textDirection(label) : undefined}
                    >
                      {label}
                    </span>
                    {project && showProjectEnvironments ? (
                      <ProjectEnvironmentBadge
                        group={project}
                        primaryEnvironmentId={primaryEnvironmentId}
                        machineByEnvironmentId={environmentMachineById}
                      />
                    ) : null}
                    {project ? (
                      <ProjectRowActions
                        pin={
                          canPinProjectGroup(project) ? (
                            <ProjectPinButton
                              name={project.displayName}
                              pinned={project.pinned}
                              shortcutLabel={pinShortcutLabel}
                              onToggle={() => toggleProjectGroupPin(project)}
                            />
                          ) : null
                        }
                        settings={
                          <Button
                            size="icon-xs"
                            variant="ghost-muted"
                            tabIndex={-1}
                            aria-hidden="true"
                            title={gt`Project settings for ${{ project: project.displayName }}`}
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                              handleProjectSettings(event, project);
                            }}
                          >
                            <SettingsIcon className="size-3.5" />
                          </Button>
                        }
                      />
                    ) : (
                      // Keeps "All projects" as tall as the project rows.
                      <span className="ml-auto size-7 shrink-0 sm:size-6" />
                    )}
                  </ComboboxItem>
                </Fragment>
              );
            }}
          />
          {selectedProjectKeys[0] ? (
            <div className="shrink-0 border-t border-border/70 p-1">
              <Button
                variant="ghost-muted"
                size="compact"
                onClick={() => {
                  const [first, ...rest] = selectedProjectKeys;
                  if (first)
                    openProjectFilterEditor({ kind: "create", projectKeys: [first, ...rest] });
                }}
              >
                <T>Save selection as a group…</T>
              </Button>
            </div>
          ) : null}
          {showEnvironmentFilter ? (
            <SidebarEnvironmentFilter
              label={environmentLabel}
              selectedCount={selected.length}
              environments={environments}
              excludedEnvironmentIds={excludedEnvironmentIds}
              machineByEnvironmentId={environmentMachineById}
              primaryEnvironmentId={primaryEnvironmentId}
              onChange={onChangeEnvironmentFilter}
            />
          ) : null}
        </ComboboxPopup>
      </Combobox>
    </>
  );
}
