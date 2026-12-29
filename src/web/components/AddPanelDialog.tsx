import { PromptCard } from '@/components/PromptCard';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PanelInfo, PromptConfig, SystemInfo } from '@/lib/api';

interface AddPanelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  system: SystemInfo | null;
  activePanel?: PanelInfo | null;
  promptConfig: PromptConfig;
  onSavePromptConfig: (next: PromptConfig) => Promise<void>;
}

export function AddPanelDialog({
  open,
  onOpenChange,
  system,
  activePanel = null,
  promptConfig,
  onSavePromptConfig,
}: AddPanelDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] flex-col gap-4 overflow-y-auto rounded-2xl border border-[#EAEAEF] bg-white p-6 dialog-shadow sm:max-w-[740px]">
        <DialogHeader className="text-left">
          <DialogTitle className="text-[18px] font-bold text-[#111114]">AI 协作提示词</DialogTitle>
          <DialogDescription className="text-xs leading-[18px] text-[#71717A]">
            配置连接方式与上下文，复制发给 AI 即可处理任意运维任务（新增板块、修改现有板块、排障或自定义操作均适用）。
          </DialogDescription>
        </DialogHeader>

        <PromptCard
          system={system}
          activePanel={activePanel}
          config={promptConfig}
          onSaveConfig={onSavePromptConfig}
          defaultTask={activePanel ? `帮我修改 ${activePanel.path} 板块：` : ''}
          defaultExpanded
          compact
          title="生成并复制协作提示词"
        />
      </DialogContent>
    </Dialog>
  );
}
