import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useStaff } from '../../auth/StaffAuth';
import { api, detailedError, friendlyError } from '../../lib/api';
import { limitText } from '../../lib/addons';
import { rupiah } from '../../lib/format';
import { matchesSearch } from '../../lib/search';
import type { Addon, AdminAddonGroup, AdminMenu } from '../../lib/types';
import { MenuSearch } from '../../components/MenuSearch';
import { Alert, buttonGhost, buttonPrimary, Empty, ErrorBox, Icon, inputClass, Loading, Modal, Toggle } from '../../components/ui';
import { text } from '../../lib/language';

type Row = { key: number; id?: number; name: string; price: string };
const digits = (text: string) => text.replace(/\D/g, '');
const iconButton = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40';

function GroupForm({ group, onClose }: { group: AdminAddonGroup | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(group?.name ?? '');
  const [min, setMin] = useState(String(group?.min_select ?? 0));
  const [max, setMax] = useState(String(group?.max_select ?? 1));
  const [rows, setRows] = useState<Row[]>(group ? group.addons.map((addon) => ({ key: addon.id, id: addon.id, name: addon.name, price: String(addon.price) })) : [{ key: 0, name: '', price: '' }]);
  const [menuIds, setMenuIds] = useState(group?.menu_ids ?? []);
  const [search, setSearch] = useState('');

  const menus = useQuery({
    queryKey: ['admin-menus', '', ''],
    queryFn: async () => (await api.get('/internal/menus')).data.data as AdminMenu[],
  });

  const save = useMutation({
    mutationFn: async () => {
      const body = {
        name: name.trim(),
        min_select: Number(min),
        max_select: Number(max),
        addons: rows.map((row) => ({ ...(row.id !== undefined && { id: row.id }), name: row.name.trim(), price: Number(row.price) })),
        menu_ids: menuIds,
      };
      return group ? api.put(`/internal/addon-groups/${group.id}`, body) : api.post('/internal/addon-groups', body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addon-groups'] });
      onClose();
    },
  });

  // BE menghapus pilihan yang tidak dikirim.
  const removed = group?.addons.filter((addon) => !rows.some((row) => row.id === addon.id)) ?? [];
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const names = removed.map((addon) => addon.name).join(', ');
    if (removed.length > 0 && !confirm(text.addon.confirmRemove(names))) return;
    save.mutate();
  };
  const setRow = (key: number, change: Partial<Row>) => setRows((old) => old.map((row) => (row.key === key ? { ...row, ...change } : row)));
  const labelClass = 'flex flex-col gap-1.5 text-sm font-semibold';

  return (
    <Modal title={group ? text.addon.edit : text.addon.addTitle} onClose={onClose} wide>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={labelClass}>
          {text.addon.name}
          <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={50} placeholder={text.addon.namePlaceholder} className={inputClass} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            {text.addon.minimum}
            <input inputMode="numeric" value={min} onChange={(event) => setMin(digits(event.target.value))} required className={inputClass} />
          </label>
          <label className={labelClass}>
            {text.addon.maximum}
            <input inputMode="numeric" value={max} onChange={(event) => setMax(digits(event.target.value))} required className={inputClass} />
          </label>
        </div>
        <p className="-mt-2 text-xs text-on-surface-variant">{text.addon.minimumHint}</p>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-semibold">{text.addon.options}</legend>
          {rows.map((row, index) => (
            <div key={row.key} className="flex items-center gap-2">
              <input aria-label={text.addon.optionName(index + 1)} value={row.name} onChange={(event) => setRow(row.key, { name: event.target.value })} required maxLength={50} placeholder={text.log.name} className={inputClass} />
              <div className="w-28 shrink-0">
                <input aria-label={text.addon.optionPrice(index + 1)} inputMode="numeric" value={row.price} onChange={(event) => setRow(row.key, { price: digits(event.target.value) })} required placeholder="0" className={inputClass} />
              </div>
              <button
                type="button"
                onClick={() => setRows((old) => old.filter((other) => other.key !== row.key))}
                disabled={rows.length === 1}
                aria-label={text.addon.removeOption(row.name || index + 1)}
                className={`${iconButton} text-error hover:bg-error-container`}
              >
                <Icon name="delete" />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setRows((old) => [...old, { key: Math.max(...old.map((row) => row.key)) + 1, name: '', price: '' }])} disabled={rows.length >= 30} className={buttonGhost}>
            <Icon name="add" />
            {text.addon.addOption}
          </button>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-semibold">{text.addon.usedIn}</legend>
          {menus.isLoading && <Loading />}
          {menus.isError && <ErrorBox onRetry={() => menus.refetch()} />}
          <MenuSearch value={search} onChange={setSearch} />
          <div className="grid max-h-60 gap-x-3 overflow-y-auto sm:grid-cols-2">
            {menus.data?.filter((menu) => matchesSearch(menu.name, search)).map((menu) => (
              <label key={menu.id} className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={menuIds.includes(menu.id)}
                  onChange={(event) => setMenuIds((old) => (event.target.checked ? [...old, menu.id] : old.filter((id) => id !== menu.id)))}
                  className="h-5 w-5 shrink-0 accent-primary"
                />
                {menu.name}
                {!menu.is_active && ` ${text.common.inactiveNote}`}
              </label>
            ))}
          </div>
        </fieldset>

        {save.isError && <Alert>{detailedError(save.error)}</Alert>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={buttonGhost}>
            {text.common.cancel}
          </button>
          <button type="submit" disabled={save.isPending} className={buttonPrimary}>
            {save.isPending ? text.common.saving : text.common.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Addons() {
  // Grup dipakai semua cabang, jadi hanya Super Admin yang mengubahnya. Admin mengatur yang dijual di cabangnya.
  const { staff, branch } = useStaff();
  const canManage = staff?.role === 'super_admin';
  const queryClient = useQueryClient();
  const [form, setForm] = useState<AdminAddonGroup | 'new' | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const groupsQuery = useQuery({
    queryKey: ['addon-groups'],
    queryFn: async () => (await api.get('/internal/addon-groups')).data.data as AdminAddonGroup[],
  });

  const result = {
    onSuccess: () => {
      setErrorMessage('');
      return queryClient.invalidateQueries({ queryKey: ['addon-groups'] });
    },
    onError: (error: unknown) => setErrorMessage(friendlyError(error)),
  };
  const setSold = useMutation({ mutationFn: async (addon: Addon) => api.put(`/internal/addons/${addon.id}/availability`, { is_available: !addon.is_available }), ...result });
  const deleteGroup = useMutation({ mutationFn: async (group: AdminAddonGroup) => api.delete(`/internal/addon-groups/${group.id}`), ...result });

  const list = groupsQuery.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="call-name text-4xl">{text.addon.title}</h1>
        {canManage && (
          <button onClick={() => setForm('new')} className={buttonPrimary}>
            <Icon name="add" />
            {text.addon.add}
          </button>
        )}
      </div>

      {canManage && !branch && <p className="text-xs text-on-surface-variant">{text.addon.chooseBranch}</p>}
      {errorMessage && <Alert>{errorMessage}</Alert>}
      {groupsQuery.isLoading && <Loading />}
      {groupsQuery.isError && <ErrorBox onRetry={() => groupsQuery.refetch()} />}
      {groupsQuery.isSuccess && list.length === 0 && <Empty icon="add_circle" text={text.addon.empty} />}

      <ul className="grid items-start gap-3 lg:grid-cols-2">
        {list.map((group) => (
          <li key={group.id} className="flex flex-col gap-1 rounded-2xl bg-surface-container-lowest p-4">
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <h2 className="font-headline font-bold">{group.name}</h2>
                <p className="text-xs text-on-surface-variant">
                  {text.addon.summary(limitText(group), group.menu_ids.length)}
                </p>
              </div>
              {canManage && (
                <>
                  <button onClick={() => setForm(group)} aria-label={text.common.edit(group.name)} className={`${iconButton} hover:bg-surface-container-high`}>
                    <Icon name="edit" />
                  </button>
                  <button
                    onClick={() => confirm(text.addon.confirmDelete(group.name)) && deleteGroup.mutate(group)}
                    disabled={deleteGroup.isPending}
                    aria-label={text.common.delete(group.name)}
                    className={`${iconButton} text-error hover:bg-error-container`}
                  >
                    <Icon name="delete" />
                  </button>
                </>
              )}
            </div>
            <ul className="divide-y divide-surface-container-high">
              {group.addons.map((addon) => (
                <li key={addon.id} className="flex min-h-12 items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 font-semibold">{addon.name}</span>
                  <span className="text-xs text-on-surface-variant">{addon.price > 0 ? `+${rupiah(addon.price)}` : text.common.free}</span>
                  {addon.is_available !== null && <Toggle label={text.menu.soldLabel(addon.name)} checked={addon.is_available} disabled={setSold.isPending} onChange={() => setSold.mutate(addon)} />}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>

      {form && <GroupForm group={form === 'new' ? null : form} onClose={() => setForm(null)} />}
    </div>
  );
}
