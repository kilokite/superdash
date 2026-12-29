import { useState, type FormEvent } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';

interface PasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authEnabled: boolean;
  authSource: 'config' | 'env' | 'none';
  onChanged: () => void;
  onLogout: () => void;
}

export function PasswordDialog({
  open,
  onOpenChange,
  authEnabled,
  authSource,
  onChanged,
  onLogout,
}: PasswordDialogProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const resetFields = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
    setMessage('');
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) resetFields();
    onOpenChange(next);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (newPassword.length < 4) {
      setError('密码长度至少为 4 位');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }

    setLoading(true);
    try {
      await api.setPassword({
        currentPassword: authEnabled ? currentPassword : undefined,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('密码已通过 scrypt 哈希保存到 config.json 并立即生效');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    setError('');
    setMessage('');
    if (!currentPassword) {
      setError('请先输入当前密码以关闭密码保护');
      return;
    }
    setLoading(true);
    try {
      const res = await api.setPassword({ currentPassword, clear: true });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      if (res.authEnabled && res.authSource === 'env') {
        setMessage('已清除 config.json 密码，当前仍受环境变量 DASH_PASSWORD 保护');
      } else {
        setMessage('已关闭密码保护，恢复免密模式');
      }
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="gap-5 rounded-2xl border border-[#EAEAEF] bg-white p-6 dialog-shadow sm:max-w-[420px]">
        <DialogHeader className="text-left">
          <div className="flex items-center gap-2.5 pr-8">
            <DialogTitle className="text-lg font-bold text-foreground">
              {authEnabled ? '访问密码保护' : '设置访问密码'}
            </DialogTitle>
            {authEnabled ? (
              <Badge
                variant="secondary"
                className="gap-1.5 border-0 bg-[#ECFDF5] px-2.5 text-[#047857]"
              >
                <ShieldCheck className="h-3 w-3" />
                <span>已启用</span>
              </Badge>
            ) : (
              <Badge variant="secondary" className="border-0 px-2.5 text-muted-foreground">
                未启用
              </Badge>
            )}
          </div>
          <DialogDescription className="text-xs leading-[18px] text-muted-foreground">
            {authEnabled
              ? `密码以 scrypt 哈希存于 config.json（来源 ${authSource === 'env' ? 'DASH_PASSWORD' : 'config.json'}），修改后旧会话自动失效`
              : '设置后将使用 scrypt 哈希写入 config.json，所有页面与脚本接口均需登录访问'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {authEnabled && (
            <Input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="当前密码"
              autoFocus
              className="border-[#EAEAEF] bg-[#F7F7F9] text-[13px] shadow-none focus-visible:bg-white"
            />
          )}

          <Input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder={authEnabled ? '新密码（至少 4 位）' : '管理密码（至少 4 位）'}
            autoFocus={!authEnabled}
            className="border-0 bg-card text-[13px] shadow-none"
          />

          <Input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="确认新密码"
            className="border-0 bg-card text-[13px] shadow-none"
          />

          {error && <span className="text-xs text-[#B91C1C]">{error}</span>}
          {message && <span className="text-xs text-[#047857]">{message}</span>}

          <Button
            type="submit"
            variant="default"
            disabled={loading || !newPassword || !confirmPassword}
            className="mt-1"
          >
            {loading ? '保存中...' : authEnabled ? '更新密码' : '启用密码保护'}
          </Button>
        </form>

        {authEnabled && (
          <DialogFooter className="flex-row items-center justify-between pt-1 sm:justify-between">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={handleClear}
              className="bg-[#FEF2F2] text-xs text-[#B91C1C] hover:bg-[#FEE2E2]"
            >
              关闭密码保护
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                handleOpenChange(false);
                onLogout();
              }}
              className="text-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>退出登录</span>
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
