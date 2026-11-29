import { useEffect, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { updateUser } from '../auth/authSlice';
import { useEstimateCostMutation } from './chatApi';
import type { AttachmentKind, CostEstimate } from '../../types/chat.types';
import { attachmentKind } from './attachmentTypes';

/** Contract phase2.md §3: re-estimate 400ms after typing stops. */
export const ESTIMATE_DEBOUNCE_MS = 400;

interface EstimateInput {
  content:   string;
  files:     File[];
  model:     string;
  chatId:    string | null;
  projectId: string | null;
}

/**
 * The cost of the message being composed (F024 / G02), from `POST /api/chats/estimate`.
 * Re-asked 400ms after the text stops changing, and whenever the model or attachments
 * change. Quiet by design: a 429 (about 60/min) or any other failure keeps the last
 * estimate and shows nothing new, never a toast. A newer request always wins over a
 * slower older one.
 *
 * The response's `balance` is also written to the auth user, which is what the
 * CreditPill reads, so the pill and the hint never disagree.
 */
export function useCostEstimate({ content, files, model, chatId, projectId }: EstimateInput): CostEstimate | null {
  const dispatch = useAppDispatch();
  const token    = useAppSelector((s) => s.auth.token);
  const balance  = useAppSelector((s) => s.auth.user?.credit_balance);
  const balanceRef = useRef(balance);
  balanceRef.current = balance;
  const [estimateCost] = useEstimateCostMutation();
  const [estimate, setEstimate] = useState<CostEstimate | null>(null);
  const seq = useRef(0);

  const text = content.trim();
  // Stable across renders for the same set of files; only type and size matter to the API.
  const attachKey = files.map((f) => `${f.type || 'application/octet-stream'}:${attachmentKind(f)}:${f.size}`).join('|');

  useEffect(() => {
    if (!token || (!text && !attachKey)) return;
    const id = ++seq.current;
    const timer = setTimeout(() => {
      const attachments = attachKey
        ? attachKey.split('|').map((a) => {
          const [mime, type, size] = a.split(':');
          // Phase 2 fields (mime, size) and phase 4 ones (type, size_bytes): either API prices them.
          return { mime, size: Number(size), type: type as AttachmentKind, size_bytes: Number(size) };
        })
        : undefined;
      estimateCost({
        model,
        content: text,
        ...(chatId ? { chat_id: chatId } : {}),
        ...(projectId ? { project_id: projectId } : {}),
        ...(attachments ? { attachments } : {}),
        web_search: false,
      })
        .unwrap()
        .then((res) => {
          if (id !== seq.current) return;
          setEstimate(res);
          if (Number.isFinite(res.balance) && res.balance !== balanceRef.current) {
            dispatch(updateUser({ credit_balance: res.balance }));
          }
        })
        .catch(() => { /* keep the last estimate, say nothing (429 included) */ });
    }, ESTIMATE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [token, text, attachKey, model, chatId, projectId, estimateCost, dispatch]);

  return estimate;
}
