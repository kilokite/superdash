import { useState, type FormEvent } from 'react';
import { BrandLockup } from '@/components/BrandMark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';

interface LoginViewProps {
  onSuccess: () => void;
}

export function LoginView({ onSuccess }: LoginViewProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.login(password);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : '密码不正确，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F7F9] px-6">
      <div className="sd-view-enter w-full max-w-[380px] rounded-2xl border border-[#EAEAEF] bg-white p-7 sd-shadow-card">
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2.5">
            <BrandLockup markSize={26} playOnMount playOnHover fast />
            <p className="text-[13px] text-[#71717A]">请输入管理密码以访问服务器控制面板</p>
          </div>

          <div className="flex flex-col gap-2">
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="管理密码"
              autoFocus
              className="h-10 rounded-xl border-[#EAEAEF] bg-[#F7F7F9] text-[13px] shadow-none focus-visible:bg-white"
            />
            {error && <span className="text-xs text-[#DC2626]">{error}</span>}
          </div>

          <Button
            type="submit"
            variant="default"
            disabled={loading || !password}
            className="sd-pressable h-10 rounded-xl bg-[#18181B] text-[13px] font-medium text-white hover:bg-[#27272A]"
          >
            {loading ? '验证中...' : '进入面板'}
          </Button>
        </form>
      </div>
    </div>
  );
}
