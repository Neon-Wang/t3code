import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { InboxItem } from "@t3tools/contracts/inbox";
import { useGT } from "gt-react-native";
import { View } from "react-native";

import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import { Sheet } from "../../components/ui/Sheet";
import { InboxQuestionPanel, InboxSourceRow } from "../inbox/InboxQuestionPanel";

/** A thread's open ask-human questions. The thread list loads it on demand: it reaches the list back. */
export function ThreadInboxSheet(props: {
  readonly items: readonly [InboxItem, ...InboxItem[]];
  readonly environmentId: EnvironmentId;
  readonly environmentLabel: string | null;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const { items, environmentId } = props;
  return (
    <Sheet title={gt`Inbox`} onClose={props.onClose}>
      <ScreenScrollView
        className="flex-1 bg-sheet-solid"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="gap-5 p-5 pb-10"
        keyboardShouldPersistTaps="handled"
      >
        <InboxSourceRow
          item={items[0]}
          environmentId={environmentId}
          environmentLabel={props.environmentLabel}
          onOpenThread={props.onClose}
        />
        {items.map((item, index) => (
          <View
            key={`${environmentId}:${item.id}`}
            className={index > 0 ? "border-t border-border-subtle pt-5" : undefined}
          >
            <InboxQuestionPanel item={item} environmentId={environmentId} />
          </View>
        ))}
      </ScreenScrollView>
    </Sheet>
  );
}
