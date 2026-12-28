import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useBranches } from '../../hooks/useBranches';
import { api } from '../../lib/api';
import { formErrors } from '../../lib/formErrors';
import type { Branch } from '../../lib/types';
import { Field, FormFooter } from '../../components/Field';
import { buttonGhost, buttonPrimary, ErrorBox, Icon, inputClass, Loading, Modal, Toggle } from '../../components/ui';
import { text } from '../../lib/language';

const FIELDS = ['name', 'address', 'is_active'];
const errorTexts = () => ({
  NOT_FOUND: text.branch.notFound,
  BRANCH_HAS_ACTIVE_ORDERS: text.branch.hasOrders,
});

function BranchForm({ branch, onClose }: { branch: Branch | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(branch?.name ?? '');
  const [address, setAddress] = useState(branch?.address ?? '');
  const [isActive, setIsActive] = useState(branch?.is_active ?? true);

  const save = useMutation({
    mutationFn: async () => {
      const body = { name: name.trim(), address: address.trim() || null };
      return branch ? api.patch(`/internal/branches/${branch.id}`, { ...body, is_active: isActive }) : api.post('/internal/branches', body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      onClose();
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (branch?.is_active && !isActive && !confirm(text.branch.confirmDeactivate(branch.name))) return;
    save.mutate();
  };

  const errors = formErrors(save.error, FIELDS, errorTexts());

  return (
    <Modal title={branch ? text.branch.edit : text.branch.add} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label={text.branch.name} error={errors.of('name')} hint={branch ? undefined : text.branch.codeHint}>
          {(props) => <input {...props} value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} placeholder={text.branch.namePlaceholder} className={inputClass} />}
        </Field>
        <Field label={text.branch.address} error={errors.of('address')}>
          {(props) => <textarea {...props} value={address} onChange={(event) => setAddress(event.target.value)} maxLength={255} rows={3} className={`${inputClass} h-auto py-2.5`} />}
        </Field>
        {branch && (
          <div className="flex items-center justify-between gap-4 rounded-lg bg-surface-container-low p-3">
            <div>
              <p className="text-sm font-semibold">{text.common.active}</p>
              <p className="text-sm text-on-surface-variant">{text.branch.inactiveHint}</p>
              {errors.of('is_active') && <p className="text-sm font-semibold text-error">{errors.of('is_active')}</p>}
            </div>
            <Toggle label={text.common.active} checked={isActive} onChange={setIsActive} />
          </div>
        )}
        <FormFooter error={errors.general} isBusy={save.isPending} onCancel={onClose} />
      </form>
    </Modal>
  );
}

export default function Branches() {
  const branchesQuery = useBranches();
  const [form, setForm] = useState<Branch | 'new' | null>(null);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="call-name text-4xl">{text.common.branches}</h1>
        <button onClick={() => setForm('new')} className={buttonPrimary}>
          <Icon name="add" />
          {text.branch.add}
        </button>
      </div>
      {branchesQuery.isLoading && <Loading />}
      {branchesQuery.isError && <ErrorBox onRetry={() => branchesQuery.refetch()} />}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {branchesQuery.data?.map((branch) => (
          <li key={branch.id} data-testid="branch-card" className="flex flex-col gap-4 rounded-2xl bg-surface-container-lowest p-5">
            <div className="flex items-start justify-between gap-3">
              <span className="call-name digits text-5xl text-on-surface-variant">{branch.code}</span>
              <span className={`rounded px-2 py-1 text-xs font-bold ${branch.is_active ? 'bg-ready-container text-ready' : 'bg-surface-container-high text-on-surface'}`}>{branch.is_active ? text.common.active : text.common.inactive}</span>
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-bold wrap-anywhere">{branch.name}</h2>
              <p className="mt-1 text-[15px] text-on-surface-variant wrap-anywhere">{branch.address ?? text.branch.noAddress}</p>
            </div>
            <button onClick={() => setForm(branch)} aria-label={text.common.edit(branch.name)} className={`${buttonGhost} self-start`}>
              {text.common.editShort}
            </button>
          </li>
        ))}
      </ul>
      {form && <BranchForm branch={form === 'new' ? null : form} onClose={() => setForm(null)} />}
    </div>
  );
}
