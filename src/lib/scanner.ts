import { setZXingModuleOverrides } from '@yudiel/react-qr-scanner';
// Paket ini dibawa oleh @yudiel/react-qr-scanner, jadi versinya selalu sama dengan yang dipakai pemindai.
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

/** Bawaannya mengunduh pembaca QR dari jsDelivr. Dari server sendiri: tidak bisa diganti pihak lain. */
setZXingModuleOverrides({ locateFile: (file: string, prefix: string) => (file.endsWith('.wasm') ? wasmUrl : prefix + file) });
