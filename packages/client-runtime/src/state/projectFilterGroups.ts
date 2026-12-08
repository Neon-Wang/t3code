import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

const ProjectFilterGroup = Schema.Struct({
  id: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
  projectKeys: Schema.NonEmptyArray(Schema.NonEmptyString),
  createdAt: Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)),
});

export type ProjectFilterGroup = typeof ProjectFilterGroup.Type;
const ProjectFilterGroupsPreference = Schema.Struct({
  version: Schema.Literal(1),
  groups: Schema.Array(ProjectFilterGroup),
});

export type ProjectFilterGroupsPreference = typeof ProjectFilterGroupsPreference.Type;

const decodePreference = Schema.decodeUnknownOption(ProjectFilterGroupsPreference);

export function decodeProjectFilterGroups(value: unknown): readonly ProjectFilterGroup[] {
  return Option.match(decodePreference(value), {
    onNone: () => [],
    onSome: ({ groups }) => groups,
  });
}

export function encodeProjectFilterGroups(
  groups: readonly ProjectFilterGroup[],
): ProjectFilterGroupsPreference {
  return { version: 1, groups };
}

export function availableProjectKeys(
  keys: readonly string[],
  pickableKeys: ReadonlySet<string>,
): string[] {
  return keys.filter((key) => pickableKeys.has(key));
}

export function invertProjectSelection(
  selectedKeys: readonly string[],
  pickableKeys: ReadonlySet<string>,
): string[] {
  if (selectedKeys.length === 0) return [];
  const selected = new Set(selectedKeys);
  return [...pickableKeys].filter((key) => !selected.has(key));
}

export function toggleProjectSelection(
  selectedKeys: readonly string[],
  groupKeys: readonly string[],
): string[] {
  const selected = new Set(selectedKeys);
  if (groupKeys.every((key) => selected.has(key))) {
    const group = new Set(groupKeys);
    return selectedKeys.filter((key) => !group.has(key));
  }
  return [...new Set([...selectedKeys, ...groupKeys])];
}

export function selectProjectScope(
  selectedKeys: readonly string[],
  key: string,
  mode: "replace" | "toggle",
): string[] {
  return mode === "replace" ? [key] : toggleProjectSelection(selectedKeys, [key]);
}
