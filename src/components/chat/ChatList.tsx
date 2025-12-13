import { Loader2 } from "lucide-react";
import type React from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import useChatStore from "@/stores/chat-store";
import DateBadge from "./DateBadge";
import MessageBubble from "./MessageBubble";

// 每次加载增加的组数
const GROUP_INCREMENT = 3;
const INITIAL_GROUPS = 3;

const ChatList = () => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Store Data
  const messageGroups = useChatStore((state) => state.messageGroups);
  const currentUser = useChatStore((state) => state.chatData?.user);
  const searchQuery = useChatStore((state) => state.searchQuery);
  const searchResults = useChatStore((state) => state.searchResults);

  // Local State
  const [renderCount, setRenderCount] = useState(INITIAL_GROUPS);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // 核心：用来记住“加载前我看的是哪条消息”
  const anchorMessageIdRef = useRef<string | null>(null);

  const isSearchMode = searchQuery.length > 0;

  // 计算可见数据
  const visibleGroups = isSearchMode ? [] : messageGroups.slice(-renderCount);

  const hasMoreHistory = !isSearchMode && renderCount < messageGroups.length;

  // 1. 初始化：首次进入滚到底部
  useEffect(() => {
    if (
      !isSearchMode &&
      scrollContainerRef.current &&
      renderCount === INITIAL_GROUPS
    ) {
      // 只有第一次初始化才直接到底
      scrollContainerRef.current.scrollTop =
        scrollContainerRef.current.scrollHeight;
    }
  }, [isSearchMode, renderCount, messageGroups]); // 注意依赖

  // 2. 滚动监听（代替 IntersectionObserver，更可控）
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;

    // 只有当：触顶 + 没在加载 + 还有更多数据时，才触发
    // scrollTop < 10 作为一个缓冲区域
    if (target.scrollTop < 10 && !isLoadingMore && hasMoreHistory) {
      triggerLoadMore(target);
    }
  };

  const triggerLoadMore = (container: HTMLDivElement) => {
    setIsLoadingMore(true);

    // 【关键步骤 A】锁定锚点
    // 找到当前可视区域的第一条消息（或者最顶部的一条）
    // 简单策略：取当前渲染列表的第一组的第一条消息 ID
    if (visibleGroups.length > 0) {
      const firstGroup = visibleGroups[0];
      if (firstGroup.messages.length > 0) {
        anchorMessageIdRef.current = firstGroup.messages[0].id;
      }
    }

    // 模拟网络请求 / 状态更新
    // 这里用 setTimeout 模拟异步，实际项目中可能是 await fetchMore()
    setTimeout(() => {
      // 增加渲染数量（即在数组头部插入数据）
      setRenderCount((prev) =>
        Math.min(prev + GROUP_INCREMENT, messageGroups.length),
      );
      // 注意：这里不设 false，在 layoutEffect 里设
    }, 500); // 增加一点延迟，防止瞬间触发导致“闪现”
  };

  // 3. 布局更新后：恢复位置
  useLayoutEffect(() => {
    if (
      isLoadingMore &&
      anchorMessageIdRef.current &&
      scrollContainerRef.current
    ) {
      const container = scrollContainerRef.current;

      // 【关键步骤 B】找回锚点
      // 在新渲染的 DOM 中找到刚才锁定的那条消息
      // 我们需要给 MessageBubble 或者它的容器加个 id 属性，格式如 `msg-${id}`
      const anchorElement = document.getElementById(
        `msg-${anchorMessageIdRef.current}`,
      );

      if (anchorElement) {
        // 计算锚点元素当前距离 offsetParent (即 container) 顶部的距离
        // 这就是我们需要设置的新 scrollTop
        // 这样该元素就会刚好出现在可视区域的最顶部（或者之前的位置）

        // 稍微减去一点 padding 留白，或者直接对齐
        container.scrollTop = anchorElement.offsetTop - 10;
      } else {
        // 降级策略：如果找不到元素（极少情况），用高度差计算
        // 但 ID 锚定通常是最稳的
      }

      // 恢复完毕，解锁状态
      setIsLoadingMore(false);
      anchorMessageIdRef.current = null;
    }
  }, [visibleGroups, isLoadingMore]); // 依赖 visibleGroups 变化

  if (!currentUser) return null;

  if (isSearchMode) {
    return (
      <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin">
        {searchResults.map((msg) => (
          <div key={msg.id} className="flex flex-col gap-1">
            <MessageBubble message={msg} user={currentUser} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={scrollContainerRef}
      onScroll={handleScroll}
      className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin px-2 relative"
      // 强制 auto，禁止 smooth 滚动，否则锚定位置会乱飘
      style={{ scrollBehavior: "auto" }}
    >
      {/* 顶部 Loading 提示区域 */}
      <div
        className={`transition-all duration-300 overflow-hidden ${isLoadingMore ? "h-10 opacity-100" : "h-0 opacity-0"}`}
      >
        <div className="w-full h-full flex justify-center items-center">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          <span className="text-xs text-muted-foreground ml-2">
            加载历史消息...
          </span>
        </div>
      </div>

      <div className="flex flex-col justify-end min-h-0">
        {!hasMoreHistory && messageGroups.length > 0 && (
          <div className="text-xs text-center text-muted-foreground py-4 opacity-50">
            没有更多历史记录了
          </div>
        )}

        {visibleGroups.map((group) => (
          <div key={group.date}>
            <div className="sticky top-0 z-10 flex justify-center mb-4 py-2 pointer-events-none">
              <span className="pointer-events-auto">
                <DateBadge date={group.date} />
              </span>
            </div>
            <div className="flex flex-col gap-1">
              {group.messages.map((msg) => (
                // 【关键步骤 C】给消息容器加 ID，方便 getElementById 查找
                <div key={msg.id} id={`msg-${msg.id}`} className="px-2 py-1">
                  <MessageBubble message={msg} user={currentUser} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ChatList;
