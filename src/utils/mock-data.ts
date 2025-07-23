import type { ChatData, Message } from "../types/chat";

export async function fetchChatData(): Promise<ChatData> {
  return await fetch("/data.json")
    .then((r) => r.json())
    .then((data: ChatData) => {
      // data.messages.sort(
      //   (a, b) =>
      //     new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      // );
      // const uniquiedMessages = new Map<string, Message>();
      // data.messages.forEach((message) => {
      //   if (!uniquiedMessages.has(message.createdAt)) {
      //     uniquiedMessages.set(message.createdAt, message);
      //   }
      // });
      // data.messages = Array.from(uniquiedMessages.values());

      return data;
    });
}
