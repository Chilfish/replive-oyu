/** biome-ignore-all lint/a11y/useMediaCaption: <explanation> */
import { format } from "date-fns";
import { Languages } from "lucide-react";
import { useState } from "react";
import type { Message, User } from "../../types/chat";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Dialog, DialogContent } from "../ui/dialog";

interface MessageBubbleProps {
  message: Message;
  user: User;
}

const MessageBubble = ({ message, user }: MessageBubbleProps) => {
  const [isMediaDialogOpen, setIsMediaDialogOpen] = useState(false);
  const [isTranslationVisible, setIsTranslationVisible] = useState(false);

  const formatTime = (date: string) => {
    return format(new Date(date), "HH:mm:ss");
  };

  const handleMediaClick = () => {
    setIsMediaDialogOpen(true);
  };

  const handleMediaLongPress = (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    if (message.mediaUrl) {
      const link = document.createElement("a");
      link.href = message.mediaUrl;
      link.download = `${message.type}_${message.createdAt}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const renderMediaContent = () => {
    if (!message.mediaUrl) return null;

    const commonProps = {
      className:
        "max-h-[160px] rounded-md cursor-pointer transition-opacity hover:opacity-80",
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

      <div className="flex-1 max-w-[90%] md:max-w-[70%]">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">
            {user.name}
          </span>
          <span className="text-xs text-muted-foreground/70">
            {formatTime(message.createdAt)}
          </span>
          {message.type === "text" && message.translation && (
            <button
              type="button"
              onClick={() => setIsTranslationVisible(!isTranslationVisible)}
              className="text-muted-foreground/70 hover:text-foreground transition-colors"
              title="翻译"
            >
              <Languages className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="w-fit bg-card rounded mt-2">
          {message.type === "text" && (
            <div className="px-3 py-2">
              <p className="text-sm whitespace-pre-wrap break-words">
                {message.content}
              </p>
              <div
                className={`transition-all duration-300 ease-in-out overflow-hidden ${
                  isTranslationVisible
                    ? "max-h-96 mt-2 border-t border-border/20"
                    : "max-h-0"
                }`}
              >
                <div className="w-full my-2 h-[1px] bg-muted-foreground/20">
                  {" "}
                </div>
                <div className="text-xs text-muted-foreground/70 mb-1">
                  翻译仅供参考：
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words">
                  {message.translation}
                </p>
              </div>
            </div>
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
          <DialogContent className="max-w-[95vw] p-0 bg-transparent border-none">
            <div className="flex items-center justify-center w-full">
              {renderFullscreenMedia()}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default MessageBubble;
