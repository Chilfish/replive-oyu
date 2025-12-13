export interface User {
  id: string;
  name: string;
  avatar?: string;
}

export interface Message {
  id: string;
  content: string;
  type: "text" | "image" | "video";
  createdAt: string;
  mediaUrl?: string;
  translation?: string;
}

export interface ChatData {
  user: User;
  messages: Message[];
}

export interface MessageGroup {
  date: string;
  messages: Message[];
}

export interface ChatStats {
  totalMessages: number;
  messagesByDate: Record<string, number>;
  mediaCount: {
    images: number;
    videos: number;
  };
  firstMessageDate: string;
  lastMessageDate: string;
}
