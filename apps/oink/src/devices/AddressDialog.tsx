import { tr } from '../i18n';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button, Dialog, Icon, Input, Switch } from 'oink-ui';
import type { DialogProps } from 'oink-ui';
import { isIPv4 } from '../pairing/data';
import { useShake } from '../pairing/PairDialog';
import type { Device } from './types';
import type { AddressChange } from './useAddressEditor';
export function AddressDialog({ device, container, onCancel, onConfirm, pending = false, problem = null, addresses = [], connectionAddress }: {
    device: Device | null;
    container: HTMLElement | null;
    onCancel: () => void;
    onConfirm: (device: Device, change: AddressChange) => void;
    pending?: boolean;
    problem?: string | null;
    addresses?: string[];
    connectionAddress?: string | null;
}) {
    const last = useRef<Device | null>(device);
    if (device)
        last.current = device;
    const d = last.current;
    const containedProps = { contained: true } as Partial<DialogProps>;
    return (<Dialog {...containedProps} open={!!device} onOpenChange={(o) => { if (!o)
        onCancel(); }} container={container} size={400} title={tr('更新 {0} 地址', d?.name ?? '')} actions={<>
          <Button onClick={onCancel}>{tr('取消')}</Button>
          <Button type="submit" form="addr-form" variant="accent" loading={pending} disabled={pending}>{tr('确认')}</Button>
        </>}>
      
      {d?.group === 'offline' && <p>{tr('设备已离线，仍可查看和保存地址。恢复网络后将自动重连。')}</p>}
      {addresses.length > 0 && <p>{tr('已保存的地址：{0}', addresses.join(tr('、')))}</p>}
      {problem && <p role="alert">{problem}</p>}
      {d && <AddressForm key={device ? `${d.id}:${connectionAddress === undefined ? 'loading' : connectionAddress ?? 'automatic'}` : 'closed'}
          d={d} connectionAddress={connectionAddress} pending={pending} onConfirm={(change) => onConfirm(d, change)}/>}
    </Dialog>);
}
function AddressForm({ d, connectionAddress, pending, onConfirm }: {
    d: Device;
    connectionAddress: string | null | undefined;
    pending: boolean;
    onConfirm: (change: AddressChange) => void;
}) {
    const [pinnedIp = '', pinnedPort = ''] = connectionAddress?.split(':') ?? [];
    const [pinned, setPinned] = useState(Boolean(connectionAddress));
    const [ip, setIp] = useState(pinnedIp);
    const [port, setPort] = useState(pinnedPort);
    const fallbackPort = pinnedPort ? Number(pinnedPort) : d.port;
    const clearingPin = Boolean(connectionAddress) && !pinned;
    const [error, setError] = useState<{
        text: string;
        field: 'ip' | 'port';
        n: number;
    } | null>(null);
    const shake = useShake(error ? error.n : null);
    const fail = (text: string, field: 'ip' | 'port') => setError((e) => ({ text, field, n: (e?.n ?? 0) + 1 }));
    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (pending) return;
        if (clearingPin) {
            onConfirm({type: 'pin', address: null});
            return;
        }
        const ipv = ip.trim();
        const pv = port.trim();
        if (!ipv && (pinned || !d.ip)) return fail(tr('请输入 IP 地址'), 'ip');
        if (ipv && !isIPv4(ipv))
            return fail(tr('请输入有效的 IPv4 地址，例如 192.168.1.20'), 'ip');
        const p = pv ? Number(pv) : fallbackPort;
        if (!Number.isInteger(p) || p < 1 || p > 65535)
            return fail(tr('端口应在 1–65535 之间'), 'port');
        onConfirm({type: pinned ? 'pin' : 'hint', address: `${ipv || d.ip}:${p}`});
    };
    return (<form className="manual" id="addr-form" onSubmit={submit} noValidate>
      <div className="addr__mode">
        <label htmlFor="addr-mode">{tr('仅连接指定 IP')}</label>
        <Switch id="addr-mode" aria-describedby="addr-mode-desc" checked={pinned} disabled={pending || connectionAddress === undefined}
          onChange={(enabled) => { setPinned(enabled); setError(null); }}/>
        <p id="addr-mode-desc">{clearingPin ? tr('关闭后，Oink 将自动选择可用地址。') : tr('指定地址不可达时，设备显示离线。')}</p>
      </div>
      <div className="manual__row" ref={shake}>
        <label className="manual__field manual__field--ip">
          <span className="manual__label">{tr('IP 地址')}</span>
          <Input value={ip} disabled={pending || clearingPin} onChange={(v) => {
            if (v.includes(':')) {
                fail(tr('请输入有效的 IPv4 地址'), 'ip');
                return;
            }
            setIp(v.replace(/[^\d.]/g, '').slice(0, 15));
            if (error?.field === 'ip')
                setError(null);
        }} inputMode="decimal" autoComplete="off" spellCheck={false} autoFocus invalid={error?.field === 'ip'} aria-describedby="addr-msg"/>
        </label>
        <label className="manual__field manual__field--port">
          <span className="manual__label">{tr('端口')}</span>
          <Input value={port} disabled={pending || clearingPin} onChange={(v) => { setPort(v.replace(/\D/g, '').slice(0, 5)); if (error?.field === 'port')
        setError(null); }} placeholder={String(fallbackPort)} inputMode="numeric" autoComplete="off" invalid={error?.field === 'port'} aria-describedby="addr-msg"/>
        </label>
      </div>
      <p className="manual__msg" id="addr-msg" data-shown={error ? '' : undefined} aria-live="polite">
        <span>{error && <><Icon name="alert"/>{error.text}</>}</span>
      </p>
    </form>);
}
