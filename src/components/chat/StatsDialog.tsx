import { format } from "date-fns";
import { BarChart3, Calendar, Image, MessageSquare, Video } from "lucide-react";
import useChatStore from "../../stores/chat-store";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { ScrollArea } from "../ui/scroll-area";

interface StatsDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

const StatsDialog = ({ isOpen, onClose }: StatsDialogProps) => {
  const { stats, chatData } = useChatStore();

  if (!stats || !chatData) return null;

  const topDates = Object.entries(stats.messagesByDate)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md mx-auto h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <BarChart3 className="h-5 w-5" />
            <span>聊天统计</span>
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="flex-1 pr-4">
          <div className="space-y-6">
            {/* 基础统计 */}
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-muted-foreground">
                基础统计
              </h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center space-x-2 p-3 bg-muted/50 rounded-lg">
                  <MessageSquare className="h-4 w-4 text-blue-500" />
                  <div className="flex-1">
                    <p className="text-xs text-muted-foreground">总消息数</p>
                    <p className="text-lg font-semibold">
                      {stats.totalMessages.toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2 p-3 bg-muted/50 rounded-lg">
                  <Image className="h-4 w-4 text-green-500" />
                  <div className="flex-1">
                    <p className="text-xs text-muted-foreground">图片数量</p>
                    <p className="text-lg font-semibold">
                      {stats.mediaCount.images.toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2 p-3 bg-muted/50 rounded-lg">
                  <Video className="h-4 w-4 text-purple-500" />
                  <div className="flex-1">
                    <p className="text-xs text-muted-foreground">视频数量</p>
                    <p className="text-lg font-semibold">
                      {stats.mediaCount.videos.toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2 p-3 bg-muted/50 rounded-lg">
                  <Calendar className="h-4 w-4 text-orange-500" />
                  <div className="flex-1">
                    <p className="text-xs text-muted-foreground">活跃天数</p>
                    <p className="text-lg font-semibold">
                      {Object.keys(stats.messagesByDate).length}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 时间范围 */}
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-muted-foreground">
                时间范围
              </h3>

              <div className="space-y-2">
                <div className="flex justify-between items-center p-2 bg-muted/30 rounded">
                  <span className="text-sm text-muted-foreground">
                    首条消息
                  </span>
                  <span className="text-sm font-medium">
                    {format(new Date(stats.firstMessageDate), "yyyy年M月d日")}
                  </span>
                </div>

                <div className="flex justify-between items-center p-2 bg-muted/30 rounded">
                  <span className="text-sm text-muted-foreground">
                    最新消息
                  </span>
                  <span className="text-sm font-medium">
                    {format(new Date(stats.lastMessageDate), "yyyy年M月d日")}
                  </span>
                </div>
              </div>
            </div>

            {/* 最活跃的日期 */}
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-muted-foreground">
                最活跃的日期
              </h3>

              <div className="space-y-2">
                {topDates.map(([date, count], index) => (
                  <div
                    key={date}
                    className="flex items-center justify-between p-2 bg-muted/30 rounded"
                  >
                    <div className="flex items-center space-x-2">
                      <Badge
                        variant="outline"
                        className="text-xs px-1.5 py-0.5"
                      >
                        #{index + 1}
                      </Badge>
                      <span className="text-sm">
                        {format(new Date(date), "M月d日")}
                      </span>
                    </div>
                    <span className="text-sm font-medium text-muted-foreground">
                      {count} 条
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 联系人信息 */}
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-muted-foreground">
                联系人信息
              </h3>

              <div className="flex items-center space-x-3 p-3 bg-muted/50 rounded-lg">
                <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-purple-500 rounded-full flex items-center justify-center text-white font-medium">
                  {chatData.user.name[0]}
                </div>
                <div className="flex-1">
                  <p className="font-medium">{chatData.user.name}</p>
                  <p className="text-xs text-muted-foreground">
                    ID: {chatData.user.id}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};

export default StatsDialog;
