import { format } from "date-fns";
import { create } from "zustand";
import type { ChatData, ChatStats, Message, MessageGroup } from "../types/chat";

interface ChatState {
  chatData: ChatData | null;
  messageGroups: MessageGroup[]; // 全量分组数据
  searchQuery: string;
  searchResults: Message[];
  selectedDate: Date | null;
  isLoading: boolean;
  error: string | null;
  stats: ChatStats | null;

  // Actions
  setChatData: (data: ChatData) => void;
  setSearchQuery: (query: string) => void;
  setSelectedDate: (date: Date | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  searchMessages: (query: string) => void;
  generateStats: () => void;
  groupMessagesByDate: () => void;
  clearSearch: () => void;
}

const useChatStore = create<ChatState>((set, get) => ({
  chatData: null,
  messageGroups: [],
  searchQuery: "",
  searchResults: [],
  selectedDate: null,
  isLoading: false,
  error: null,
  stats: null,

  setChatData: (data) => {
    data.messages.sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );

    set({ chatData: data });
    get().groupMessagesByDate();
    get().generateStats();
  },

  setSearchQuery: (query) => {
    set({ searchQuery: query });
    if (query.trim()) {
      get().searchMessages(query);
    } else {
      get().clearSearch();
    }
  },

  setSelectedDate: (date) => set({ selectedDate: date }),
  setLoading: (loading) => set({ isLoading: loading }),
  setError: (error) => set({ error }),

  searchMessages: (query) => {
    const { chatData } = get();
    if (!chatData) return;

    const lowerQuery = query.toLowerCase();
    const results = chatData.messages.filter((message) =>
      message.content.toLowerCase().includes(lowerQuery),
    );

    set({ searchResults: results });
  },

  clearSearch: () => {
    set({ searchQuery: "", searchResults: [] });
  },

  groupMessagesByDate: () => {
    const { chatData } = get();
    if (!chatData) return;

    const groups: MessageGroup[] = [];
    let currentGroup: MessageGroup | null = null;

    chatData.messages.forEach((message) => {
      const messageDate = format(new Date(message.createdAt), "yyyy-MM-dd");

      if (!currentGroup || currentGroup.date !== messageDate) {
        if (currentGroup) {
          groups.push(currentGroup);
        }
        currentGroup = {
          date: messageDate,
          messages: [message],
        };
      } else {
        currentGroup.messages.push(message);
      }
    });

    if (currentGroup) {
      groups.push(currentGroup);
    }

    set({ messageGroups: groups });
  },

  generateStats: () => {
    const { chatData } = get();
    if (!chatData || chatData.messages.length === 0) return;

    const messagesByDate: Record<string, number> = {};
    let imageCount = 0;
    let videoCount = 0;

    chatData.messages.forEach((message) => {
      const date = format(new Date(message.createdAt), "yyyy-MM-dd");
      messagesByDate[date] = (messagesByDate[date] || 0) + 1;

      if (message.type === "image") imageCount++;
      if (message.type === "video") videoCount++;
    });

    const timestamps = chatData.messages.map((m) =>
      new Date(m.createdAt).getTime(),
    );
    // 处理空数据情况的防御
    const firstMessageDate = timestamps.length
      ? format(new Date(Math.min(...timestamps)), "yyyy-MM-dd")
      : "";
    const lastMessageDate = timestamps.length
      ? format(new Date(Math.max(...timestamps)), "yyyy-MM-dd")
      : "";

    const stats: ChatStats = {
      totalMessages: chatData.messages.length,
      messagesByDate,
      mediaCount: {
        images: imageCount,
        videos: videoCount,
      },
      firstMessageDate,
      lastMessageDate,
    };

    set({ stats });
  },
}));

export default useChatStore;
