import type { ChatData, Message } from "../types/chat";

const sampleTexts = [
  "Hello! How are you today?",
  "I just finished my work for the day",
  "The weather is really nice outside",
  "Did you see the news about the new update?",
  "I'm thinking about going for a walk later",
  "Thanks for your help with that project",
  "Have a great weekend!",
  "I'll be traveling next week",
  "The meeting went really well",
  "Looking forward to our next conversation",
  "Just wanted to check in with you",
  "Hope you're having a good day",
  "I found that article you mentioned",
  "The restaurant was amazing last night",
  "Can't wait for the holiday season",
  "Working from home today",
  "The new coffee shop is really good",
  "Thanks for the recommendation",
  "I'll send you the files tomorrow",
  "Have you tried the new app?",
];

const sampleImages = [
  "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=400&h=300",
  "https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=400&h=300",
  "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=400&h=300",
  "https://images.unsplash.com/photo-1472214103451-9374bd1c798e?w=400&h=300",
  "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=400&h=300",
];

const sampleVideos = [
  "https://sample-videos.com/zip/10/mp4/SampleVideo_1280x720_1mb.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
];

function getRandomTimestamp(startDate: Date, endDate: Date): number {
  return (
    startDate.getTime() +
    Math.random() * (endDate.getTime() - startDate.getTime())
  );
}

function generateMessage(id: string, timestamp: number): Message {
  const messageTypes: ("text" | "image" | "video")[] = [
    "text",
    "text",
    "text",
    "text",
    "image",
    "video",
  ];
  const type = messageTypes[Math.floor(Math.random() * messageTypes.length)];

  const baseMessage: Message = {
    id,
    content: "",
    type,
    timestamp,
  };

  switch (type) {
    case "text":
      return {
        ...baseMessage,
        content: sampleTexts[Math.floor(Math.random() * sampleTexts.length)],
      };

    case "image": {
      const imageUrl =
        sampleImages[Math.floor(Math.random() * sampleImages.length)];
      return {
        ...baseMessage,
        content: "[图片]",
        mediaUrl: imageUrl,
        mediaSize: {
          width: 400,
          height: 300,
        },
      };
    }

    case "video": {
      const videoUrl =
        sampleVideos[Math.floor(Math.random() * sampleVideos.length)];
      return {
        ...baseMessage,
        content: "[视频]",
        mediaUrl: videoUrl,
        mediaSize: {
          width: 640,
          height: 360,
        },
      };
    }

    default:
      return baseMessage;
  }
}

export function generateMockChatData(messageCount: number): ChatData {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setMonth(endDate.getMonth() - 6); // 6 months ago

  const messages: Message[] = [];

  for (let i = 0; i < messageCount; i++) {
    const timestamp = getRandomTimestamp(startDate, endDate);
    const message = generateMessage(`msg-${i}`, timestamp);
    messages.push(message);
  }

  // Sort messages by timestamp
  messages.sort((a, b) => a.timestamp - b.timestamp);

  return {
    user: {
      id: "user-1",
      name: "张三",
      avatar:
        "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&h=100&fit=crop&crop=face",
    },
    messages,
  };
}

export async function fetchChatData(): Promise<ChatData> {
  // Simulate API call delay
  await new Promise((resolve) => setTimeout(resolve, 1000));

  return generateMockChatData(200);
}
