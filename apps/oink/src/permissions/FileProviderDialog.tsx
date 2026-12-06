import { useRef, useState } from 'react';
import { Button, Dialog } from 'oink-ui';
import type { DialogProps } from 'oink-ui';
import { tr } from '../i18n';

const contained = { contained: true } as Partial<DialogProps>;

/**
 * Enabling the File Provider is an explicit user grant. The native helper flips
 * the hidden domain's enabled flag; macOS 14 does not expose a Finder control
 * for it. `ask()` resolves true on OK and false on Cancel/close, and only OK
 * goes on to enable the domain. Settings and onboarding share this one step.
 */
export function useFileProviderExplainer() {
  const [open, setOpen] = useState(false);
  const resolve = useRef<((ok: boolean) => void) | null>(null);
  const answer = (ok: boolean) => { resolve.current?.(ok); resolve.current = null; setOpen(false); };
  return {
    ask: () => new Promise<boolean>(r => { resolve.current?.(false); resolve.current = r; setOpen(true); }),
    dialog: { open, onAnswer: answer },
  };
}

export function FileProviderDialog({ open, onAnswer, container }: { open: boolean; onAnswer: (ok: boolean) => void; container: HTMLElement | null }) {
  return <Dialog {...contained} open={open} onOpenChange={o => { if (!o) onAnswer(false); }} container={container} size={360}
    title={tr('启用文件提供服务')} description={tr('点击“确定”后，Oink 将启用文件提供服务。')}
    actions={<>
      <Button onClick={() => onAnswer(false)}>{tr('取消')}</Button>
      <Button variant="accent" onClick={() => onAnswer(true)}>{tr('确定')}</Button>
    </>}/>;
}
