import { donationHeadline, donationStage } from '@/engine/donations/status';
import { useDonations } from '@/stores/donations';
import { DonateForm } from './DonateForm';
import { PaymentView } from './PaymentView';
import { StepList } from './StepList';

export function CryptoPanel() {
    const donation = useDonations((state) => (state.viewing ? state.donations[state.viewing] : undefined));
    const viewing = useDonations((state) => state.viewing);
    const failed = donation ? donationHeadline(donation).kind === 'dead' : false;
    const step = donation ? (failed ? 1 : donationStage(donation)) : 0;
    return (
        <>
            <StepList step={step} failed={failed} />
            {viewing ? donation && <PaymentView donation={donation} /> : <DonateForm />}
        </>
    );
}
