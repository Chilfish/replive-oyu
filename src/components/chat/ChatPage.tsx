import { useVirtualizer } from "@tanstack/react-virtual";
import { Calendar, Search } from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import useChatStore from "../../stores/chat-store";
import { fetchChatData } from "../../utils/mock-data";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import DateBadge from "./DateBadge";
import MessageBubble from "./MessageBubble";
import SearchBar from "./SearchBar";
import StatsDialog from "./StatsDialog";

const ChatPage = () => {
  const {
    chatData,
    messageGroups,
    searchQuery,
    searchResults,
    isLoading,
    error,
    setChatData,
    setLoading,
    setError,
  } = useChatStore();

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [virtualItems, setVirtualItems] = useState<any[]>([]);

  // 创建虚拟化项目列表
  const createVirtualItems = useCallback(() => {
    if (!messageGroups.length) return [];

    const items: any[] = [];
    messageGroups.forEach((group, groupIndex) => {
      // 添加日期标记
      items.push({
        id: `date-${group.date}`,
        type: "date",
        data: group.date,
        groupIndex,
      });

      // 添加消息
      group.messages.forEach((message, messageIndex) => {
        items.push({
          id: message.id,
          type: "message",
          data: message,
          groupIndex,
          messageIndex,
        });
      });
    });

    return items;
  }, [messageGroups]);

  useEffect(() => {
    setVirtualItems(createVirtualItems());
  }, [createVirtualItems]);

  // 处理搜索结果的虚拟化
  const createSearchVirtualItems = useCallback(() => {
    if (!searchResults.length) return [];

    return searchResults.map((message) => ({
      id: message.id,
      type: "message",
      data: message,
    }));
  }, [searchResults]);

  const currentVirtualItems = searchQuery
    ? createSearchVirtualItems()
    : virtualItems;

  // 虚拟滚动配置
  const parentRef = React.useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: currentVirtualItems.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => {
      const item = currentVirtualItems[index];
      if (item?.type === "date") {
        return 56; // Corresponds to my-4 (32px) + badge height
      }
      if (item?.data?.type === "image" || item?.data?.type === "video") {
        return 220; // Accounts for media + potential padding/margins
      }
      // For text messages, estimate based on content length
      if (item?.data?.type === "text") {
        const charCount = item.data.content.length;
        // Base height (for avatar, name etc) + lines of text.
        // Assumes ~50 chars per line and ~20px per line height.
        return 70 + Math.floor(charCount / 50) * 20;
      }
      return 80; // Fallback
    },
    overscan: 5,
  });

  // 初始化数据
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const data = await fetchChatData();
        setChatData(data);
      } catch (err) {
        setError("加载聊天数据失败");
      } finally {
        setLoading(false);
      }
    };

    if (!chatData) {
      loadData();
    }
  }, [chatData, setChatData, setLoading, setError]);

  // 监听Ctrl+F快捷键
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "f") {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const renderVirtualItem = (item: any) => {
    if (item.type === "date") {
      return <DateBadge date={item.data} />;
    }

    if (item.type === "message" && chatData) {
      return <MessageBubble message={item.data} user={chatData.user} />;
    }

    return null;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto" />
          <p className="text-muted-foreground">加载聊天记录中...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <p className="text-destructive">{error}</p>
          <Button onClick={() => window.location.reload()}>重新加载</Button>
        </div>
      </div>
    );
  }

  if (!chatData) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-muted-foreground">暂无聊天数据</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* 顶部工具栏 */}
      <div className="flex items-center justify-between p-4 border-b bg-background/95 backdrop-blur-sm sticky top-0 z-40">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-400 to-purple-500 rounded-full flex items-center justify-center text-white text-sm font-medium">
            {chatData.user.name[0]}
          </div>
          <div>
            <h1 className="font-medium text-sm">{chatData.user.name}</h1>
            <p className="text-xs text-muted-foreground">
              {searchQuery ? `搜索: ${searchQuery}` : "聊天记录存档"}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsSearchOpen(true)}
            className="h-8 w-8 p-0"
          >
            <Search className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsStatsOpen(true)}
            className="h-8 w-8 p-0"
          >
            <Calendar className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* 搜索栏 */}
      <SearchBar isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />

      {/* 聊天内容区域 */}
      <div
        ref={parentRef}
        className="flex-1 overflow-auto"
        style={{
          contain: "strict", // Optimization for virtualization
          paddingTop: isSearchOpen ? "60px" : "0",
        }}
      >
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: "100%",
            position: "relative",
          }}
        >
          {virtualizer.getVirtualItems().map((virtualItem) => {
            const item = currentVirtualItems[virtualItem.index];
            return (
              <div
                key={virtualItem.key}
                data-index={virtualItem.index}
                ref={virtualizer.measureElement}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  transform: `translateY(${virtualItem.start}px)`,
                }}
              >
                <div className="px-4">{renderVirtualItem(item)}</div>
              </div>
            );
          })}
        </div>

        {/* 空状态 */}
        {currentVirtualItems.length === 0 && searchQuery && (
          <div className="flex items-center justify-center h-32">
            <p className="text-muted-foreground">未找到相关消息</p>
          </div>
        )}
      </div>

      {/* 底部输入区域（禁用状态） */}
      <div className="border-t bg-background/95 backdrop-blur-sm p-4">
        <div className="flex items-center space-x-3">
          <Input
            placeholder="此聊天记录为存档状态，无法发送消息"
            disabled
            className="flex-1"
          />
          <Button disabled size="sm">
            发送
          </Button>
        </div>
      </div>

      {/* 统计对话框 */}
      <StatsDialog isOpen={isStatsOpen} onClose={() => setIsStatsOpen(false)} />
    </div>
  );
};

export default ChatPage;
