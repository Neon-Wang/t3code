import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Schema from "effect/Schema";

const ThreadListFilters = Schema.Struct({
  environmentId: Schema.NullOr(EnvironmentId),
  projectKeys: Schema.Array(Schema.NonEmptyString),
});
const LegacyThreadListFilters = Schema.Struct({
  environmentId: Schema.NullOr(EnvironmentId),
  projectKey: Schema.NullOr(Schema.NonEmptyString),
});
export type ThreadListFilters = typeof ThreadListFilters.Type;

const isThreadListFilters = Schema.is(ThreadListFilters);
const isLegacyThreadListFilters = Schema.is(LegacyThreadListFilters);

/** Reads stored filters, migrating the legacy single `projectKey` into the `projectKeys` set. */
export function readThreadListFilters(value: unknown): ThreadListFilters | undefined {
  if (isThreadListFilters(value)) return value;
  if (isLegacyThreadListFilters(value)) {
    return {
      environmentId: value.environmentId,
      projectKeys: value.projectKey === null ? [] : [value.projectKey],
    };
  }
  return undefined;
}
