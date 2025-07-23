import { ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";

interface AboutDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

const Link = ({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline mx-1"
  >
    {children}
  </a>
);

const AboutDialog = ({ isOpen, onClose }: AboutDialogProps) => {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[90vw] md:max-w-md rounded-lg">
        <DialogHeader>
          <DialogTitle className="text-center text-xl">关于本站</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-sm text-foreground/80 py-4">
          <p>
            本站旨在作为
            <strong>
              <Link href="https://twitter.com/240y_k">西尾夕香</Link>
            </strong>
            的 replive
            存档，希望能让更多人了解她的有趣之处，并为新入会的粉丝提供一个回顾过往内容的平台。
          </p>
          <div className="space-y-2 p-3 bg-muted/50 rounded-md">
            <h4 className="font-semibold text-foreground">请支持热水</h4>
            <p>
              本站内容均来自付费平台，如果您喜欢这些内容，请务必下载官方 App
              <Link href="https://replive.jp/">replive</Link>
              并入「喝热水♨️」会以支持热水！
            </p>
            <p className="text-xs text-muted-foreground">
              * 除了要比较纯净的日本ip外，安卓用户需要有日区 Google 账号，并在
              Google Pay 绑定已预存日元的、支持海外支付的银行卡 (可用内地 Visa)
              进行订阅。
            </p>
          </div>
          <div className="space-y-2">
            <h4 className="font-semibold text-foreground">内容说明</h4>
            <p>
              所有发布内容均来自西尾夕香本人。翻译部分采用 AI
              初翻后进行人工校对，如有错漏，敬请谅解。
            </p>
          </div>
          <p className="text-center font-mono text-lg pt-4 text-foreground/90">
            We are genius!
          </p>
        </div>
        <div className="text-center text-xs text-muted-foreground border-t">
          <p>
            作者:
            <Link href="https://space.bilibili.com/259486090">@Chilfish</Link>
            <div className="my-2" />
            其他作品：
            <Link href="https://nishio.chilfish.top/zh">西尾文明暦</Link>/
            <Link href="https://tweet.chilfish.top/@240y_k/">
              女声优推特存档站
            </Link>
            /<Link href="https://oshitabi.chilfish.top/">推し旅 AR 镜头</Link>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AboutDialog;
