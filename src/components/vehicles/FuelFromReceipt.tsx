import LazyMount from '@/components/design/LazyMount';
import { closeFuelEditor, useFuelEditor } from '@/services/fuelEditor';
import FuelSheet from './FuelSheet';

/** Globalny formularz tankowania po paragonie ze stacji; zamontowany tylko, gdy otwarty. */
export default function FuelFromReceipt() {
  const req = useFuelEditor((st) => st.req);
  return <LazyMount visible={!!req}><FuelSheet vehicle={req?.vehicle ?? null} prefill={req?.prefill} onClose={closeFuelEditor} /></LazyMount>;
}
