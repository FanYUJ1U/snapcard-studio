import { useState } from 'react';
import { CheckCircle2, KeyRound, X } from 'lucide-react';
import {
  clearStoredLicense,
  saveStoredLicense,
  verifyLicenseKey,
  type LicenseStatus
} from '../lib/license';

interface ProModalProps {
  open: boolean;
  onClose: () => void;
  locale: 'zh' | 'en';
  licenseStatus: LicenseStatus;
  onLicenseChange: () => void;
}

export function ProModal({
  open,
  onClose,
  locale,
  licenseStatus,
  onLicenseChange
}: ProModalProps) {
  const [inputKey, setInputKey] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const isZh = locale === 'zh';

  function handleActivate(e: React.FormEvent) {
    e.preventDefault();
    const res = verifyLicenseKey(inputKey);
    if (!res.valid) {
      setErrorMsg(isZh ? '激活码无效，请核对 SCARD- 开头的完整密钥。' : 'Invalid SCARD- license key.');
      return;
    }
    if (!saveStoredLicense(inputKey.trim())) {
      setErrorMsg(
        isZh
          ? '浏览器禁止写入本地存储，无法保存激活状态。'
          : 'Browser blocked local storage access.'
      );
      return;
    }
    setErrorMsg(null);
    setInputKey('');
    onLicenseChange();
  }

  function handleDeactivate() {
    if (!clearStoredLicense()) {
      setErrorMsg(isZh ? '无法清除本地授权缓存。' : 'Unable to clear stored license.');
      return;
    }
    setErrorMsg(null);
    onLicenseChange();
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 17 }}>
              {isZh ? '激活 SnapCard Pro 永久版' : 'Activate SnapCard Pro'}
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: 12.5, color: '#64748B' }}>
              {isZh
                ? '解锁无限页长图、全部 8 套高点击主题配色与单文件离线永久版'
                : 'Unlock unlimited slides, all 8 commercial themes, and offline export.'}
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        {licenseStatus.active ? (
          <div className="banner banner-ok">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                <CheckCircle2 size={16} />
                <span>
                  {isZh ? '离线数字签名验证通过，全部主题与页数已解锁' : 'Pro License Verified Offline'}
                </span>
              </div>
              {licenseStatus.payload && (
                <div style={{ fontSize: 12, marginTop: 4 }}>
                  {licenseStatus.payload.buyer} ({licenseStatus.payload.id})
                </div>
              )}
            </div>
            {!licenseStatus.preset && (
              <button type="button" className="btn btn-sm" onClick={handleDeactivate}>
                {isZh ? '移除授权' : 'Remove'}
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleActivate} className="control-stack">
            <div>
              <label htmlFor="scard-key-input" className="field-label">
                {isZh ? '输入激活码（格式 SCARD-...）' : 'Enter License Key (SCARD-...)'}
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="scard-key-input"
                  type="text"
                  className="input"
                  style={{ fontFamily: 'Consolas, monospace' }}
                  placeholder="SCARD-..."
                  value={inputKey}
                  onChange={(e) => setInputKey(e.target.value)}
                />
                <button type="submit" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }}>
                  <KeyRound size={15} />
                  <span>{isZh ? '离线激活' : 'Activate'}</span>
                </button>
              </div>
            </div>
            {errorMsg && <div className="banner banner-err">{errorMsg}</div>}
          </form>
        )}
      </div>
    </div>
  );
}
