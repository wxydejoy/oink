import { useRef, useState } from 'react';
import { api } from '../api/client';
import { toFailure } from '../api/transport';
import { problemText } from '../i18n';
import type { Device } from './types';
import { DEFAULT_PORT } from '../pairing/data';

export type AddressChange = { type: 'hint'; address: string } | { type: 'pin'; address: string | null };

export function useAddressEditor() {
  const [device, setDevice] = useState<Device | null>(null);
  const [addresses, setAddresses] = useState<string[]>([]);
  const [connectionAddress, setConnectionAddress] = useState<string | null>();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const generation = useRef(0);
  const cancel = () => { generation.current++; setDevice(null); };
  const open = async (target: Device) => {
    const current = ++generation.current;
    setDevice({...target,port:target.port || DEFAULT_PORT}); setAddresses([]); setConnectionAddress(undefined); setProblem(null); setPending(true);
    try {
      const [hints, connection] = await Promise.allSettled([
        api.memberAddresses(target.id),
        api.memberConnectionAddress(target.id),
      ]);
      if (generation.current !== current) return;
      if (hints.status === 'fulfilled') {
        setAddresses(hints.value);
        const address = hints.value.find(a => /^\d+\.\d+\.\d+\.\d+:\d+$/.test(a));
        if (address) {
          const [ip, port] = address.split(':');
          setDevice({...target, ip, port: Number(port)});
        }
      }
      if (connection.status === 'rejected') throw connection.reason;
      setConnectionAddress(connection.value);
      if (hints.status === 'rejected') throw hints.reason;
    } catch (error) {
      if (generation.current === current) setProblem(problemText(toFailure(error).problem.code));
    } finally {
      if (generation.current === current) setPending(false);
    }
  };
  const save = async (target: Device, change: AddressChange) => {
    const current = ++generation.current;
    setPending(true); setProblem(null);
    try {
      if (change.type === 'pin') {
        await api.setMemberConnectionAddress(target.id, change.address);
      } else {
        await api.setMemberAddress(target.id, change.address);
      }
      if (generation.current === current) setDevice(null);
    } catch (error) {
      if (generation.current === current) setProblem(problemText(toFailure(error).problem.code));
    } finally {
      if (generation.current === current) setPending(false);
    }
  };
  return {device, addresses, connectionAddress, pending, problem, open, cancel, save};
}
