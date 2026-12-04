import type { MenuAction } from "@react-native-menu/menu";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { ThreadColor } from "@t3tools/contracts";
import { msg, type Msg } from "gt-react-native";
import type { MessageResolver } from "../../i18n/messages";
import { threadColors } from "./thread-colors";
import { getThreadListV2NewBranchMenuTitle } from "./thread-list-v2-row-appearance";
import { buildThreadTitleRegenerationMenuItems } from "./thread-title-regeneration-menu";
import {
  layoutThreadListV2RowMenuActions,
  type resolveThreadListV2SnoozePresets,
} from "./threadListV2";

type UnresolvedMenuAction = Omit<MenuAction, "title"> & { readonly title: string | Msg };

const CARD_MENU_ACTIONS: UnresolvedMenuAction[] = [
  { id: "settle", title: msg({ context: "verb, thread action" })`Settle`, image: "checkmark" },
  {
    id: "delete",
    title: msg({ context: "verb, thread action" })`Delete`,
    image: "trash",
    attributes: { destructive: true },
  },
];

const SLIM_MENU_ACTIONS: UnresolvedMenuAction[] = [
  {
    id: "unsettle",
    title: msg({ context: "verb, thread action" })`Un-settle`,
    image: "arrow.uturn.backward",
  },
  {
    id: "delete",
    title: msg({ context: "verb, thread action" })`Delete`,
    image: "trash",
    attributes: { destructive: true },
  },
];

const SNOOZED_MENU_ACTIONS: UnresolvedMenuAction[] = [
  { id: "unsnooze", title: msg("Wake thread"), image: "clock" },
  {
    id: "delete",
    title: msg({ context: "verb, thread action" })`Delete`,
    image: "trash",
    attributes: { destructive: true },
  },
];

const LEGACY_MENU_ACTIONS: UnresolvedMenuAction[] = [
  {
    id: "archive",
    title: msg({ context: "verb, thread action" })`Archive`,
    image: "archivebox",
  },
  {
    id: "delete",
    title: msg({ context: "verb, thread action" })`Delete`,
    image: "trash",
    attributes: { destructive: true },
  },
];

const colorLabels = {
  red: msg("Red"),
  orange: msg("Orange"),
  yellow: msg("Yellow"),
  green: msg("Green"),
  teal: msg("Teal"),
  blue: msg("Blue"),
  purple: msg("Purple"),
  gray: msg("Gray"),
} satisfies Record<ThreadColor, string>;

export interface ThreadListV2MenuInput {
  readonly canMoveWorkspace: boolean;
  readonly canContinueElsewhere: boolean;
  readonly canShareWithGuest: boolean;
  readonly m: MessageResolver;
  readonly nested: boolean;
  readonly thread: Pick<
    EnvironmentThreadShell,
    "branch" | "pinnedAt" | "autoSettleDisabledAt" | "latestRun"
  >;
  readonly color: ThreadColor | null;
  readonly supportsColors: boolean;
  readonly variant: "card" | "slim";
  readonly snoozed: boolean;
  readonly settlementSupported: boolean;
  readonly pinningSupported: boolean;
  readonly autoSettleOptOutSupported: boolean;
  readonly titleRegenerationSupported: boolean;
  readonly isRegeneratingTitle: boolean;
  readonly canTurnIntoProject: boolean;
  readonly canArchive: boolean;
  readonly reorderSupported?: boolean;
  readonly canMoveUp?: boolean;
  readonly canMoveDown?: boolean;
  readonly snoozeSecondary: "snooze" | null;
  readonly snoozePresetActions: MenuAction[];
}

export function buildThreadListV2SnoozeMenu(
  snoozePresets: ReturnType<typeof resolveThreadListV2SnoozePresets>,
  m: MessageResolver,
): MenuAction[] {
  return [
    ...snoozePresets.map((preset) => ({
      id: `snooze:${preset.id}`,
      title: preset.label,
      subtitle: preset.whenLabel,
    })),
    { id: "snooze:custom", title: m(msg({ context: "custom snooze time" })`Custom…`) },
  ];
}

export function buildThreadListV2Menu(props: ThreadListV2MenuInput): MenuAction[] {
  const {
    m,
    nested,
    thread,
    color,
    canShareWithGuest,
    supportsColors,
    snoozePresetActions,
    canTurnIntoProject,
    isRegeneratingTitle,
  } = props;
  const reorderMenuItems =
    props.reorderSupported === true
      ? [
          { id: "arrange", title: m(msg("Arrange threads…")), image: "line.3.horizontal" },
          {
            id: "move-up",
            title: m(msg("Move up")),
            image: "arrow.up",
            attributes: { disabled: props.canMoveUp !== true },
          } satisfies MenuAction,
          {
            id: "move-down",
            title: m(msg("Move down")),
            image: "arrow.down",
            attributes: { disabled: props.canMoveDown !== true },
          } satisfies MenuAction,
        ]
      : [];
  const pinMenuItems = props.pinningSupported
    ? [
        thread.pinnedAt != null
          ? {
              id: "unpin",
              title: m(msg({ context: "verb, thread action" })`Unpin`),
              image: "pin.slash",
            }
          : { id: "pin", title: m(msg({ context: "verb, thread action" })`Pin`), image: "pin" },
      ]
    : [];
  const autoSettleMenuItems = props.autoSettleOptOutSupported
    ? [
        {
          id: "auto-settle",
          title: m(msg("Auto-settle behavior")),
          image: "timer",
          subactions: [
            {
              id: "auto-settle:enabled",
              title: m(msg("Follow settings")),
              state: thread.autoSettleDisabledAt == null ? "on" : "off",
            },
            {
              id: "auto-settle:disabled",
              title: m(msg({ context: "never auto-settle this thread" })`Never`),
              state: thread.autoSettleDisabledAt == null ? "off" : "on",
            },
          ],
        } satisfies MenuAction,
      ]
    : [];
  const titleMenuItems = [
    {
      id: "rename",
      title: m(msg({ context: "verb, thread action" })`Rename`),
      image: "square.and.pencil",
    },
    ...buildThreadTitleRegenerationMenuItems(
      {
        supported: props.titleRegenerationSupported,
        isRegenerating: isRegeneratingTitle,
      },
      m,
    ),
    ...(thread.latestRun?.completedAt != null && props.canArchive
      ? [{ id: "mark-unread", title: m(msg("Mark unread")), image: "envelope.badge" }]
      : []),
    ...(canTurnIntoProject
      ? [
          {
            id: "turn-into-project",
            title: m(msg("Turn into project")),
            image: "folder.badge.plus",
            attributes: { disabled: !props.canArchive },
          } satisfies MenuAction,
        ]
      : []),
  ];

  const localized = (action: UnresolvedMenuAction): MenuAction => ({
    ...action,
    title: m(action.title),
  });
  const direct: MenuAction[] = [
    ...(supportsColors
      ? [
          {
            id: "color",
            title: m(msg("Color")),
            image: "circle.fill",
            subactions: [
              ...ThreadColor.literals.map((value) => ({
                id: `color:${value}`,
                title: m(colorLabels[value]),
                image: "circle.fill",
                imageColor: threadColors[value].swatch,
                state: color === value ? ("on" as const) : ("off" as const),
              })),
              {
                id: "color:clear",
                title: m(msg("Clear color")),
                state: color === null ? ("on" as const) : ("off" as const),
              },
            ],
          },
        ]
      : []),
    ...(thread.branch
      ? [
          {
            id: "new-thread-on-branch",
            title: getThreadListV2NewBranchMenuTitle(thread.branch, m),
            image: "square.and.pencil",
          },
        ]
      : []),
    { id: "copy-thread", title: m(msg("Copy thread")), image: "text.bubble" },
    { id: "copy-thread-id", title: m(msg("Copy thread ID")), image: "doc.on.doc" },
    ...(canShareWithGuest
      ? [{ id: "share-guest", title: m(msg("Share with guest")), image: "person.badge.plus" }]
      : []),
    ...(props.canMoveWorkspace
      ? [
          {
            id: "move-workspace",
            title: m(msg("Move to project…")),
            image: "folder",
            attributes: { disabled: !props.canArchive },
          },
        ]
      : []),
    ...(props.canContinueElsewhere
      ? [
          {
            id: "continue-elsewhere",
            title: m(msg("Continue on another machine")),
            image: "arrow.up.right",
            attributes: { disabled: !props.canArchive },
          },
        ]
      : []),
  ];
  if (props.snoozed) {
    return layoutThreadListV2RowMenuActions(
      {
        nested,
        direct: [...direct, localized(SNOOZED_MENU_ACTIONS[0]!)],
        reorder: [],
        pin: [],
        secondary: [
          ...titleMenuItems,
          ...autoSettleMenuItems,
          localized(LEGACY_MENU_ACTIONS[0]!),
          localized(SNOOZED_MENU_ACTIONS[1]!),
        ],
      },
      m,
    );
  }
  if (!props.settlementSupported) {
    return layoutThreadListV2RowMenuActions(
      {
        nested,
        direct: [...direct, localized(LEGACY_MENU_ACTIONS[0]!)],
        reorder: reorderMenuItems,
        pin: pinMenuItems,
        secondary: [...titleMenuItems, localized(LEGACY_MENU_ACTIONS[1]!)],
      },
      m,
    );
  }
  if (props.variant === "slim") {
    return layoutThreadListV2RowMenuActions(
      {
        nested,
        direct: [...direct, localized(SLIM_MENU_ACTIONS[0]!)],
        reorder: reorderMenuItems.filter(
          (action) => action.id !== "move-up" && action.id !== "move-down",
        ),
        pin: pinMenuItems,
        secondary: [
          ...titleMenuItems,
          ...autoSettleMenuItems,
          localized(LEGACY_MENU_ACTIONS[0]!),
          localized(SLIM_MENU_ACTIONS[1]!),
        ],
      },
      m,
    );
  }
  return layoutThreadListV2RowMenuActions(
    {
      nested,
      direct: [
        ...direct,
        localized(CARD_MENU_ACTIONS[0]!),
        ...(props.snoozeSecondary === "snooze"
          ? [
              {
                id: "snooze",
                title: m(msg({ context: "verb, thread action" })`Snooze`),
                image: "clock",
                subactions: snoozePresetActions,
              },
            ]
          : []),
      ],
      reorder: reorderMenuItems,
      pin: pinMenuItems,
      secondary: [
        ...titleMenuItems,
        ...autoSettleMenuItems,
        localized(LEGACY_MENU_ACTIONS[0]!),
        localized(CARD_MENU_ACTIONS[1]!),
      ],
    },
    m,
  );
}
