import { useEffect, useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api, type PromptConfig, type SystemInfo } from '@/lib/api';
import { buildAgentPrompt } from '@/lib/prompt';

interface AgentDocDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  system: SystemInfo | null;
  promptConfig: PromptConfig;
}

export function AgentDocDialog({ open, onOpenChange, system, promptConfig }: AgentDocDialogProps) {
  const [doc, setDoc] = useState<{ path: string; content: string } | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedDoc, setCopiedDoc] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.getAgentDoc().then(setDoc).catch(() => {});
  }, [open]);

  const prompt = useMemo(
    () =>
      buildAgentPrompt({
        config: promptConfig,
        system: doc?.path && system ? { ...system, agentDocPath: doc.path } : system,
      }),
    [promptConfig, system, doc?.path]
  );

  const copyText = async (text: string, which: 'prompt' | 'doc') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'prompt') {
        setCopiedPrompt(true);
        setTimeout(() => setCopiedPrompt(false), 1800);
      } else {
        setCopiedDoc(true);
        setTimeout(() => setCopiedDoc(false), 1800);
      }
    } catch {
      // ignore
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[84vh] flex-col gap-4 rounded-2xl border border-[#EAEAEF] bg-white p-6 dialog-shadow sm:max-w-2xl">
        <DialogHeader className="text-left">
          <DialogTitle className="text-lg font-bold text-[#111114]">AGENT.md 接入规范</DialogTitle>
          <DialogDescription className="font-mono text-xs text-[#71717A]">
            {doc?.path || system?.agentDocPath || 'AGENT.md'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#EFEFF3] bg-[#F5F5F7] px-4 py-3">
          <span className="text-xs leading-[19px] text-[#111114]">{prompt}</span>
          <Button
            variant="default"
            size="sm"
            className="sd-pressable shrink-0 rounded-lg bg-[#18181B] text-xs text-white hover:bg-[#27272A]"
            onClick={() => copyText(prompt, 'prompt')}
          >
            {copiedPrompt ? (
              <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedPrompt ? '已复制' : '复制提示词'}</span>
          </Button>
        </div>

        <pre className="flex-1 overflow-auto whitespace-pre-wrap rounded-xl bg-[#111114] p-4.5 font-mono text-xs leading-[20px] text-[#E4E4E7]">
          {doc?.content || '加载中...'}
        </pre>

        <DialogFooter className="items-center sm:justify-between">
          <span className="text-xs text-[#71717A]">
            AI 直接按此文档在服务器上创建文件即可，无需重启面板
          </span>
          <Button
            variant="outline"
            size="sm"
            className="sd-pressable rounded-lg border-[#EAEAEF] bg-white text-xs text-[#111114] sd-shadow-xs"
            onClick={() => copyText(doc?.content || '', 'doc')}
          >
            {copiedDoc ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedDoc ? '已复制全文' : '复制 AGENT.md'}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
