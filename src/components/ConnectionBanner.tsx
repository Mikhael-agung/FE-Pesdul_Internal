import { Link } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import { useConnection } from '../hooks/useConnection';
import { useStrandedQueue } from '../lib/offline';
import { Icon } from './ui';

export const OFFLINE_PATH = '/kasir/darurat';

/** Antrean cabang atau usaha lain tidak bisa dikirim dengan akun ini, jadi jangan sampai terlupa. */
export function StrandedNotice({ owner }: { owner: string }) {
    const { staff } = useStaff();
    const stranded = useStrandedQueue(owner);
    if (!stranded.length) return null;
    const places = [...new Set(stranded.map((order) => {
        const [slug, code] = order.owner.split('/');
        return slug === staff?.company.slug ? `cabang ${code}` : `usaha ${slug}`;
    }))].join(', ');

    return (
        <p role="status" className="flex items-center justify-center gap-2 bg-error-container px-4 py-2 text-center text-sm font-bold text-on-error-container">
            <Icon name="cloud_upload" />
            {stranded.length} pesanan darurat {places} di perangkat ini belum terkirim. Minta kasir {places} masuk di sini.
        </p>
    );
}

/** Status koneksi untuk layar kasir dan dapur. */
export function ConnectionBanner() {
    const { isDown, isCashier, owner, queue } = useConnection();

    return (
        <>
            {isCashier && <StrandedNotice owner={owner} />}
            {(isDown || (isCashier && queue.length > 0)) && (
                <div role="status" className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-2 text-sm font-bold ${isDown ? 'bg-error-container text-on-error-container' : 'bg-surface-container text-on-surface'}`}>
                    <span className="flex items-center gap-2">
                        <Icon name={isDown ? 'cloud_off' : 'cloud_upload'} />
                        {!isDown && `${queue.length} pesanan darurat belum terkirim.`}
                        {isDown && (isCashier ? 'Server tidak bisa dihubungi.' : 'Koneksi ke server terputus. Pesanan baru tidak muncul di sini, minta catatan kertas dari kasir.')}
                    </span>
                    {isCashier && (
                        <Link to={OFFLINE_PATH} state={{ showsQueue: !isDown }} className="flex min-h-11 items-center underline">
                            {isDown ? 'Masuk mode darurat' : 'Lihat'}
                        </Link>
                    )}
                </div>
            )}
        </>
    );
}
