import { format } from "date-fns";
import { useState } from "react";
import type { Message, User } from "../../types/chat";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Dialog, DialogContent, DialogTrigger } from "../ui/dialog";

interface MessageBubbleProps {
  message: Message;
  user: User;
}

const MessageBubble = ({ message, user }: MessageBubbleProps) => {
  const [isMediaDialogOpen, setIsMediaDialogOpen] = useState(false);

  const formatTime = (timestamp: number) => {
    return format(new Date(timestamp), "HH:mm:ss");
  };

  const handleMediaClick = () => {
    setIsMediaDialogOpen(true);
  };

  const handleMediaLongPress = (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    if (message.mediaUrl) {
      const link = document.createElement("a");
      link.href = message.mediaUrl;
      link.download = `${message.type}_${message.id}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const renderMediaContent = () => {
    if (!message.mediaUrl) return null;

    const commonProps = {
      className:
        "max-w-[200px] md:max-w-[300px] rounded-lg cursor-pointer transition-opacity hover:opacity-80",
      onClick: handleMediaClick,
      onContextMenu: handleMediaLongPress,
      onTouchStart: (e: React.TouchEvent) => {
        let timer: NodeJS.Timeout;
        const handleTouchEnd = () => {
          clearTimeout(timer);
          document.removeEventListener("touchend", handleTouchEnd);
        };
        timer = setTimeout(() => handleMediaLongPress(e), 800);
        document.addEventListener("touchend", handleTouchEnd);
      },
    };

    if (message.type === "image") {
      return <img src={message.mediaUrl} alt="聊天图片" {...commonProps} />;
    }

    if (message.type === "video") {
      return (
        <video
          src={message.mediaUrl}
          controls={false}
          muted
          preload="metadata"
          {...commonProps}
        />
      );
    }

    return null;
  };

  const renderFullscreenMedia = () => {
    if (!message.mediaUrl) return null;

    if (message.type === "image") {
      return (
        <img
          src={message.mediaUrl}
          alt="聊天图片"
          className="max-w-full max-h-full object-contain"
        />
      );
    }

    if (message.type === "video") {
      return (
        <video
          src={message.mediaUrl}
          controls
          autoPlay
          className="max-w-full max-h-full"
        />
      );
    }

    return null;
  };

  return (
    <div className="flex items-start space-x-3 mb-4">
      <Avatar className="w-8 h-8 md:w-10 md:h-10 flex-shrink-0">
        <AvatarImage src={user.avatar} alt={user.name} />
        <AvatarFallback>{user.name[0]}</AvatarFallback>
      </Avatar>

      <div className="flex-1 max-w-[80%] md:max-w-[70%]">
        <div className="flex items-baseline space-x-2 mb-1">
          <span className="text-sm font-medium text-foreground">
            {user.name}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatTime(message.timestamp)}
          </span>
        </div>

        <div className="bg-muted/80 rounded-2xl rounded-tl-md px-3 py-2">
          {message.type === "text" && (
            <p className="text-sm whitespace-pre-wrap break-words">
              {message.content}
            </p>
          )}

          {(message.type === "image" || message.type === "video") && (
            <div className="space-y-2">
              {renderMediaContent()}
              {message.content !==
                `[${message.type === "image" ? "图片" : "视频"}]` && (
                <p className="text-sm text-muted-foreground">
                  {message.content}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {message.mediaUrl && (
        <Dialog open={isMediaDialogOpen} onOpenChange={setIsMediaDialogOpen}>
          <DialogContent className="max-w-[95vw] max-h-[95vh] p-0 bg-black/90 border-none">
            <div className="flex items-center justify-center w-full h-full min-h-[50vh]">
              {renderFullscreenMedia()}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default MessageBubble;
