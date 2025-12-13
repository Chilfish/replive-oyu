import Axios from "axios";
import { buildWebStorage, setupCache } from "axios-cache-interceptor";
import type { ChatData } from "../types/chat";

const axios = Axios.create();

setupCache(axios, {
  storage: buildWebStorage(localStorage, "axios-cache:"),
});

export async function fetchChatData(): Promise<ChatData> {
  return await axios
    .get<ChatData>("https://p.chilfish.top/replive/data.json")
    .then((response) => {
      const data = response.data;

      data.messages.forEach((message) => {
        message.id = message.createdAt;
      });
      return data;
    });
  // .then((data: ChatData) => {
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
  // return data;
  // });
}
