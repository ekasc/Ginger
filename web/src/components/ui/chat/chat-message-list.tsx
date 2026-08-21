import * as React from "react";
import { ArrowDown } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAutoScroll } from "@/hooks/use-auto-scroll";

export interface ChatMessageListHandle {
  /** Imperatively jump to the latest output (e.g. after sending a reply). */
  scrollToBottom: () => void;
  /** The scroll container itself — lets the parent measure/anchor (e.g. "Load older" scrollback). */
  getScrollElement: () => HTMLElement | null;
}

interface ChatMessageListProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Changing this value re-pins the list to the bottom (pass your message count / latest text). */
  dep?: unknown;
  /** Fires when the user reaches / leaves the bottom — lets the parent follow or freeze content. */
  onAtBottomChange?: (atBottom: boolean) => void;
  /** Dot the "jump to latest" button when newer output arrived while you were scrolled up. */
  hasNew?: boolean;
}

// Scrollable conversation container that auto-follows new messages and shows a "jump to latest"
// affordance once the user scrolls up. Exposes `scrollToBottom` via ref so the parent can re-follow
// after an action, and reports at-bottom changes so the parent can freeze content while you read.
const ChatMessageList = React.forwardRef<ChatMessageListHandle, ChatMessageListProps>(
  function ChatMessageList(
    { className, children, dep, onAtBottomChange, hasNew, ...props },
    ref,
  ) {
    const { scrollRef, isAtBottom, scrollToBottom, onScroll } = useAutoScroll<HTMLDivElement>({
      dep,
      onAtBottomChange,
    });

    React.useImperativeHandle(
      ref,
      () => ({ scrollToBottom: () => scrollToBottom(), getScrollElement: () => scrollRef.current }),
      [scrollToBottom, scrollRef],
    );

    return (
      <div className="relative h-full min-w-0 w-full">
        <div
          ref={scrollRef}
          onScroll={onScroll}
          data-scroll-port
          style={{ WebkitOverflowScrolling: "touch" } as React.CSSProperties}
          className={cn(
            "h-full min-w-0 w-full overflow-y-auto overflow-x-hidden overscroll-contain flex flex-col [scrollbar-gutter:stable] [content-visibility:auto] [contain:layout_paint]",
            className,
          )}
          {...props}
        >
          <div className="mt-auto min-w-0 px-3 py-4">{children}</div>
        </div>

        {!isAtBottom && (
          <Button
            onClick={() => scrollToBottom()}
            size="icon"
            variant="outline"
            className="absolute bottom-3 left-1/2 z-10 size-11 -translate-x-1/2 rounded-full shadow-md max-[480px]:size-11"
            aria-label="Scroll to latest"
          >
            <ArrowDown className="size-4" />
            {hasNew && (
              <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-status-blocked ring-2 ring-background" />
            )}
          </Button>
        )}
      </div>
    );
  },
);

export { ChatMessageList };
