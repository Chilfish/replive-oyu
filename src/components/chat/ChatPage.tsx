import { ArrowLeft, Info, Search, SendIcon } from "lucide-react";
import React, { useEffect, useState } from "react";
import useChatStore from "@/stores/chat-store";
import { fetchChatData } from "@/utils/fetch-data";
import AboutDialog from "../about/AboutDialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import ChatList from "./ChatList";
import SearchBar from "./SearchBar";
import Watermark from "./Watermark";

const ChatPage = () => {
  const isLoading = useChatStore((s) => s.isLoading);
  const setChatData = useChatStore((s) => s.setChatData);
  const setLoading = useChatStore((s) => s.setLoading);
  const currentUser = useChatStore((s) => s.chatData?.user);

  // 搜索相关状态
  const isSearchMode = useChatStore((s) => s.searchQuery.length > 0);
  const clearSearch = useChatStore((s) => s.clearSearch);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAboutDialogOpen, setIsAboutDialogOpen] = useState(false);

  // 初始化数据
  useEffect(() => {
    const loadData = async () => {
      if (currentUser) return; // 避免重复加载

      setLoading(true);
      try {
        const data = await fetchChatData();
        setChatData(data);
      } catch (e) {
        console.error("Failed to load data", e);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [setChatData, setLoading, currentUser]);

  // 快捷键监听
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "f") {
        e.preventDefault();
        setIsSearchOpen(true);
      }
      if (e.key === "Escape") {
        if (isSearchOpen) setIsSearchOpen(false);
        if (isSearchMode) clearSearch();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isSearchOpen, isSearchMode, clearSearch]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-muted/60">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-muted/60 md:mx-56 md:border-l md:border-r md:border-muted/20 relative">
      <Watermark text="原内容需付费，希望订阅入会以支持声优" />

      {/* Header Area */}
      <header className="flex items-center justify-between px-4 py-3 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-8 w-8">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </div>

        <h1 className="font-bold text-sm md:text-base truncate max-w-[200px]">
          {currentUser?.name}
        </h1>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              // 切换搜索栏显隐
              setIsSearchOpen((prev) => !prev);
              // 如果关闭搜索栏，顺便清空搜索状态
              if (isSearchOpen) clearSearch();
            }}
            className={`h-8 w-8 ${isSearchOpen || isSearchMode ? "text-primary bg-primary/10" : ""}`}
          >
            <Search className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsAboutDialogOpen(true)}
            className="h-8 w-8"
          >
            <Info className="h-4 w-4" />
          </Button>
        </div>
      </header>

      {/* Search Bar Overlay */}
      <div
        className={`transition-all duration-300 ease-in-out overflow-hidden ${isSearchOpen ? "max-h-16 opacity-100" : "max-h-0 opacity-0"}`}
      >
        <SearchBar
          isOpen={isSearchOpen}
          onClose={() => {
            setIsSearchOpen(false);
            clearSearch();
          }}
        />
      </div>

      <AboutDialog
        isOpen={isAboutDialogOpen}
        onClose={() => setIsAboutDialogOpen(false)}
      />

      {/* 核心列表区域 */}
      <ChatList />

      {/* Footer Input Area */}
      <footer className="border-t bg-background px-4 py-3 sticky bottom-0 z-50 safe-area-bottom">
        <div className="flex items-center gap-2">
          <Input
            placeholder="メッセージを入力..."
            disabled
            className="flex-1 bg-muted/50"
          />
          <Button disabled size="icon" className="shrink-0">
            <SendIcon className="h-4 w-4" />
          </Button>
        </div>
      </footer>
    </div>
  );
};

export default ChatPage;
